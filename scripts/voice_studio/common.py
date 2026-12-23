"""语音工作室公共部分：路径、密钥、接口调用（带次数上限）、音频读写。全程不播放声音。"""
import json
import subprocess
import threading
import time
from pathlib import Path

import httpx
import imageio_ffmpeg
import numpy as np
import yaml

ROOT = Path(__file__).resolve().parent
FRONT = ROOT.parents[1]
TAKES = ROOT / 'takes'
LEDGER = TAKES / 'ledger.jsonl'
REPORT = TAKES / 'report.json'
READY = TAKES / 'ready'  # 裁剪、压缩、统一响度后的成品，审核页试听和打包都用它
SELECTION = ROOT / 'selection.json'
ENV = FRONT.parent / 'recipe-back-end' / '.env'

API = 'https://api.siliconflow.cn/v1'
TTS_MODEL = 'FunAudioLLM/CosyVoice2-0.5B'
ASR_MODEL = 'FunAudioLLM/SenseVoiceSmall'
MAX_CALLS = 500  # 合成与识别合计，写在账本里，跨次累计
RATE = 48000
LUFS = -16.  # 成品响度；mp3 编码后会低约 0.4，仍在 ±1 以内
LIMIT = -3.  # 限幅比 -1.5 的要求低一些：有损编码会让峰值再冒出来一点
PAUSE = .22  # 句内停顿最多留这么久（秒），快捷语音要干脆
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


class Stop(SystemExit):
    """余额不足、限流、超出次数：立即停下，已生成的候选都保留，下次接着跑。"""


def script() -> list[dict]:
    """台词表展开成一句一条"""
    doc = yaml.safe_load((ROOT / 'phrases.yaml').read_text(encoding='utf-8'))
    out = []
    for pack, p in doc['packs'].items():
        for pid, mood in doc['moods'].items():
            line = p['lines'][pid]
            act = line.get('act') or p['act'].format(mood=mood['en' if p['lang'] == 'en' else 'zh'])
            out.append({'pack': pack, 'id': pid, 'lang': p['lang'], 'voice': p['voice'], 'act': act, 'text': line['text'], 'say': line.get('say', line['text'])})
    return out


def _key() -> str:
    for line in ENV.read_text(encoding='utf-8').splitlines():
        name, _, value = line.partition('=')
        if name.strip() == 'SILICONFLOW_API_KEY':
            return value.strip().strip('"\'')
    raise Stop('后端 .env 里没有 SILICONFLOW_API_KEY')


_gate, _halt = threading.Lock(), threading.Event()


def calls() -> list[dict]:
    return [json.loads(x) for x in LEDGER.read_text(encoding='utf-8').splitlines()] if LEDGER.exists() else []


def _post(kind: str, path: str, note: dict, **kw) -> httpx.Response:
    for attempt in (1, 2):
        # 先记账再请求：并发时也不会超出上限，失败的请求同样计数
        with _gate:
            if _halt.is_set():
                raise Stop('前面的请求已被拒绝，停止')
            used = len(calls())
            if used >= MAX_CALLS:
                raise Stop(f'已用 {used} 次接口调用，达到上限 {MAX_CALLS}，停止')
            LEDGER.parent.mkdir(parents=True, exist_ok=True)
            with LEDGER.open('a', encoding='utf-8') as f:
                f.write(json.dumps({'at': time.strftime('%F %T'), 'kind': kind, **note}, ensure_ascii=False) + '\n')
        try:
            res = httpx.post(API + path, headers={'Authorization': f'Bearer {_key()}'}, timeout=90, **kw)
        except httpx.HTTPError as err:
            res, reason = None, type(err).__name__
        if res is not None and res.status_code == 200:
            return res
        if res is not None:
            reason = f'{res.status_code} {res.text[:200]}'
            if res.status_code < 500:
                _halt.set()
                raise Stop(f'接口拒绝（{reason}），停止')
        if attempt == 1:
            time.sleep(3)
    raise Stop(f'接口连续失败（{reason}），停止')


def synth(voice: str, text: str, note: dict, speed: float = 1.0) -> bytes:
    body = {'model': TTS_MODEL, 'input': text, 'voice': f'{TTS_MODEL}:{voice}', 'response_format': 'wav', 'sample_rate': 44100, 'speed': speed, 'stream': False}
    return _post('tts', '/audio/speech', {'bytes': len(text.encode()), **note}, json=body).content


def transcribe(wav: bytes, note: dict) -> str:
    res = _post('asr', '/audio/transcriptions', note, data={'model': ASR_MODEL}, files={'file': ('take.wav', wav, 'audio/wav')})
    return res.json().get('text', '')


def ffmpeg(*args: str, stdin: bytes | None = None) -> subprocess.CompletedProcess:
    done = subprocess.run([FFMPEG, '-hide_banner', '-nostdin' if stdin is None else '-y', *args], input=stdin, capture_output=True)
    if done.returncode:
        raise RuntimeError(done.stderr.decode(errors='replace')[-800:])
    return done


def load(path: Path) -> np.ndarray:
    """任意格式 → 48kHz 单声道 float32"""
    out = ffmpeg('-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-').stdout
    return np.frombuffer(out, np.float32).copy()


def wav_bytes(x: np.ndarray, rate: int = RATE) -> bytes:
    return ffmpeg('-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', '-f', 'wav', '-', stdin=x.astype(np.float32).tobytes()).stdout


def loudness(x: np.ndarray) -> tuple[float, float]:
    """EBU R128 综合响度（LUFS）与真峰值（dBTP）。短于 0.4 秒的门限块不够，前后补静音不影响门限后的结果。"""
    pad = np.zeros(RATE // 2, np.float32)
    raw = np.concatenate([pad, x, pad]).astype(np.float32).tobytes()
    log = ffmpeg('-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-', stdin=raw).stderr.decode(errors='replace')
    tail = log[log.rindex('Summary:'):]
    pick = lambda name: float(tail.split(name)[1].split()[0].replace('-inf', '-99'))
    return pick('I:'), pick('Peak:')


def frames_db(x: np.ndarray, hop: int = RATE // 100) -> np.ndarray:
    """每 10 毫秒一格的音量（dB）"""
    n = len(x) // hop
    return 20 * np.log10(np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-9)


def trim(x: np.ndarray) -> tuple[np.ndarray, dict]:
    """切掉首尾空白，前留 40 毫秒、后留 90 毫秒的气口，收紧过长的句内停顿，并判断首尾是否被截断。"""
    db = frames_db(x)
    loud = np.percentile(db, 95)
    on = db > max(loud - 36, -55)
    # 至少 3 格里有 2 格有声才算开口，避免被单个爆点带偏
    solid = np.where(np.convolve(on, [1, 1, 1], 'same') >= 2)[0]
    if not len(solid):
        return x[:0], {'lead': 0, 'tail': 0, 'cut_head': True, 'cut_tail': True, 'pause': 0}
    a, b = solid[0], solid[-1] + 1
    inner = on[a:b]
    pause = run = 0
    for v in inner:
        run = 0 if v else run + 1
        pause = max(pause, run)
    info = {
        'lead': a / 100, 'tail': (len(db) - b) / 100, 'pause': pause / 100,
        # 声音还很大就到了文件边缘：多半是字头或字尾被切掉
        'cut_head': bool(a <= 1 and db[:3].max() > loud - 18),
        'cut_tail': bool(len(db) - b <= 1 and db[-3:].max() > loud - 24),
    }
    hop = RATE // 100
    lo, hi = max(0, a * hop - RATE * 40 // 1000), min(len(x), b * hop + RATE * 90 // 1000)
    # 停顿超出的部分从正中间剪掉，接缝处 5 毫秒交叉淡化
    pieces, start, fade = [], lo, RATE // 200
    keep, run = int(PAUSE * 100), 0
    for k in range(a, b + 1):
        if k < b and not on[k]:
            run += 1
            continue
        if run > keep:
            pieces.append(x[start:(k - run + keep // 2) * hop + fade])
            start = (k - keep // 2) * hop
        run = 0
    y = np.array(pieces[0] if pieces else x[lo:hi])
    ramp = np.linspace(0, 1, fade, dtype=np.float32)
    for piece in [*pieces[1:], x[start:hi]] if pieces else []:
        y = np.concatenate([y[:-fade], y[-fade:] * (1 - ramp) + piece[:fade] * ramp, piece[fade:]])
    n_in, n_out = RATE * 6 // 1000, RATE * 50 // 1000
    y[:n_in] *= np.linspace(0, 1, n_in)
    y[-n_out:] *= np.linspace(1, 0, n_out) ** 1.5
    return y, info


def master(x: np.ndarray) -> np.ndarray:
    """统一到 -16 LUFS。先轻压缩把忽大忽小收拢，再加增益，峰值由限幅器压住；限幅会吃掉一点响度，所以逼近几次"""
    pre, gain = -20 - loudness(x)[0], 4.
    for _ in range(10):
        chain = (f'volume={pre:.2f}dB,acompressor=threshold=-20dB:ratio=3:attack=4:release=90:knee=6:makeup=1,volume={gain:.2f}dB,'
                 f'aresample=192000,alimiter=limit={10 ** (LIMIT / 20):.4f}:attack=2:release=60:level=0:latency=1,aresample={RATE}')
        raw = ffmpeg('-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', chain, '-f', 'f32le', '-', stdin=x.tobytes()).stdout
        y = np.frombuffer(raw, np.float32)
        off = LUFS - loudness(y)[0]
        if abs(off) < .15:
            break
        gain += off * 1.2
    return y
