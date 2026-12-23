# /// script
# requires-python = ">=3.11"
# dependencies = ["httpx", "imageio-ffmpeg", "numpy", "pyyaml"]
# ///
"""第三步：把选中的候选打包成每套一条音频，并逐段核对。不调接口，不花钱。

uv run pack_sprites.py                                  用 selection.json（没有就用自动选择）
uv run pack_sprites.py ~/Downloads/voice-selection.json  用审核页导出的选择，并存成 selection.json
"""
import argparse
import hashlib
import json
import shutil
import sys
import tempfile
from pathlib import Path

import numpy as np

from common import FRONT, LUFS, RATE, READY, REPORT, SELECTION, ffmpeg, frames_db, load, loudness, script, wav_bytes

PEAK = -1.5
GAP, HEAD = .14, .08  # 句间静音、开头留白（秒）
MAX_KB, KBPS, MIN_KBPS = 250, 48, 40  # 48kbps 超出目标体积时小幅降码率，最低 40（单声道人声仍听不出差别）
OUT = FRONT / 'public/game-assets/voice'
MANIFEST = FRONT / 'src/games/social/voice-manifest.json'
# 平台要求保留「人工智能生成」标识，转码会丢掉原文件里的元数据，这里重新写回去
TAGS = ['-metadata', 'AIGC={"Label":"1","ContentProducer":"Siliconflow"}', '-metadata', 'comment=AI-generated speech, FunAudioLLM/CosyVoice2-0.5B via SiliconFlow']


def encode(wav: Path, to: Path, kbps: int):
    codec = ['-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'constrained', '-application', 'audio'] if to.suffix == '.webm' else ['-c:a', 'libmp3lame', '-b:a', '96k']
    ffmpeg('-y', '-i', str(wav), '-map_metadata', '-1', '-ac', '1', *codec, *TAGS, '-fflags', '+bitexact', str(to))


def check(pack: str, files: dict[str, Path], spans: dict[str, list[float]]) -> list[str]:
    bad = []
    order = list(spans.items())
    for kind, path in files.items():
        x = load(path)
        peak = loudness(x)[1]
        if peak > PEAK:
            bad.append(f'{pack}.{kind} 真峰值 {peak:.1f} dB，超过 {PEAK}')
        for i, (pid, (a, b)) in enumerate(order):
            seg = x[int(a * RATE):int(b * RATE)]
            lufs = loudness(seg)[0]
            if abs(lufs - LUFS) > 1:
                bad.append(f'{pack}.{kind} {pid} 响度 {lufs:.1f} LUFS')
            if frames_db(seg).max() < -30:
                bad.append(f'{pack}.{kind} {pid} 区间里没有声音')
            end = order[i + 1][1][0] if i + 1 < len(order) else len(x) / RATE
            quiet = x[int((b + .02) * RATE):int((end - .02) * RATE)]  # 编码会把声音边缘抹开几毫秒
            if i + 1 < len(order) and end - b < .12:
                bad.append(f'{pack} {pid} 之后的静音不足 120 毫秒')
            if len(quiet) > RATE // 100 and frames_db(quiet).max() > -45:
                bad.append(f'{pack}.{kind} {pid} 之后不安静（{frames_db(quiet).max():.0f} dB）')
    return bad


def main():
    opt = argparse.ArgumentParser()
    opt.add_argument('selection', nargs='?', type=Path)
    given = opt.parse_args().selection
    if given:
        json.loads(given.read_text(encoding='utf-8'))['picks']  # 先确认是审核页导出的文件再覆盖
        if given.resolve() != SELECTION:
            shutil.copy(given, SELECTION)
    report = {f"{x['pack']}/{x['id']}": x for x in json.loads(REPORT.read_text(encoding='utf-8'))['lines']}
    chosen = json.loads(SELECTION.read_text(encoding='utf-8'))['picks'] if SELECTION.exists() else {}

    packs: dict[str, dict] = {}
    for line in script():
        key = f"{line['pack']}/{line['id']}"
        take = chosen.get(key, report[key]['pick'])
        path = READY / line['pack'] / f"{line['id']}-{take}.wav"
        if not path.exists():
            sys.exit(f'找不到候选 {path}，先跑一遍 score_takes.py --offline')
        packs.setdefault(line['pack'], {})[line['id']] = path

    OUT.mkdir(parents=True, exist_ok=True)
    manifest, bad = {'packs': {}}, []
    with tempfile.TemporaryDirectory() as tmp:
        for pack, lines in packs.items():
            parts, spans, at = [np.zeros(int(HEAD * RATE), np.float32)], {}, int(HEAD * RATE)
            for pid, path in lines.items():
                y = load(path)
                spans[pid] = [round(at / RATE, 3), round((at + len(y)) / RATE, 3)]
                parts += [y, np.zeros(int(GAP * RATE), np.float32)]
                at += len(y) + int(GAP * RATE)
            wav = Path(tmp) / f'{pack}.wav'
            wav.write_bytes(wav_bytes(np.concatenate(parts)))
            files = {}
            kbps = KBPS
            for kind in ('webm', 'mp3'):
                made = Path(tmp) / f'{pack}.{kind}'
                encode(wav, made, kbps)
                while kind == 'webm' and kbps > MIN_KBPS and made.stat().st_size > MAX_KB * 1024:
                    kbps -= 1
                    encode(wav, made, kbps)
                files[kind] = OUT / f'{pack}.{hashlib.sha1(made.read_bytes()).hexdigest()[:8]}.{kind}'
                for old in OUT.glob(f'{pack}.*.{kind}'):
                    old.unlink()
                shutil.copy(made, files[kind])
            wrong = check(pack, files, spans)
            bad += wrong
            manifest['packs'][pack] = {k: f'/game-assets/voice/{f.name}' for k, f in files.items()} | {'phrases': spans}
            kb = files['webm'].stat().st_size / 1024
            print(f"{pack}: 总长 {at / RATE:.1f}s，webm {kb:.0f}KB（{kbps}kbps{'，仍超过目标体积' if kb > MAX_KB else ''}），mp3 {files['mp3'].stat().st_size / 1024:.0f}KB，{'核对通过' if not wrong else f'{len(wrong)} 处不达标'}")
    lines = [f'  "{p}": {json.dumps(m)}' for p, m in manifest['packs'].items()]
    MANIFEST.write_text('{ "packs": {\n' + ',\n'.join(lines) + '\n} }\n', encoding='utf-8')
    print('\n'.join(bad) if bad else '全部核对通过')
    sys.exit(1 if bad else 0)


main()
