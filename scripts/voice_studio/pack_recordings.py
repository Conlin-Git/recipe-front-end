# /// script
# requires-python = ">=3.11"
# dependencies = ["httpx", "imageio-ffmpeg", "numpy", "pyyaml"]
# ///
"""将 Sound 干声离线打包，沿用 common 的裁切和响度处理，不调用任何在线接口。"""
import argparse
import hashlib
import json
import wave
from pathlib import Path

import numpy as np
import yaml

from common import FRONT, ROOT, RATE, LUFS, ffmpeg, frames_db, load, loudness, master, trim

TAGS = ['-metadata', 'AIGC={"Label":"1","ContentProducer":"OpenAI"}',
        '-metadata', 'comment=AI-generated speech, OpenAI Sound']
GAP = round(0.18 * RATE)


def render(pack, wav, cues):
    raw = load(wav)
    cuts = [0, *(round(t * RATE) for t in cues['cuts']), len(raw)]
    ids = list(cues['lines']) if pack == 'doudizhu' else cues['lines']
    if len(cuts) != len(ids) + 1 or cuts != sorted(cuts):
        raise ValueError(f'{pack} 的时间表不完整')
    spans, parts, cursor = {}, [np.zeros(GAP)], GAP
    for key, left, right in zip(ids, cuts, cuts[1:]):
        y, info = trim(raw[left:right])
        if info['cut_head'] or info['cut_tail'] or len(y) < 0.2 * RATE:
            raise ValueError(f'{pack}/{key} 需要检查切点 {info}')
        y = master(y)
        spans[key] = [round(cursor / RATE, 4), round((cursor + len(y)) / RATE, 4)]
        parts.extend([y, np.zeros(GAP)])
        cursor += len(y) + GAP
    return np.concatenate(parts), spans


def check(path, spans):
    signal = load(path)
    levels = []
    for key, (a, b) in spans.items():
        y = signal[round(a * RATE):round(b * RATE)]
        level = loudness(y)[0]
        levels.append(level)
        quiet = signal[round((b + 0.035) * RATE):round((b + 0.145) * RATE)]
        if abs(level - LUFS) > 1 or frames_db(quiet).max() > -45:
            raise ValueError(f'{path.name}/{key} 响度或间隔异常 {level}')
    peak = loudness(signal)[1]
    if peak > -1.5:
        raise ValueError(f'{path.name} 解码后真峰值 {peak}')
    print(f'{path.name}  {len(spans)} 段  {len(signal) / RATE:.2f} 秒  {min(levels)} … {max(levels)} LUFS  {peak} dBTP')


def encode(pack, data, spans, work, dest):
    dest.mkdir(exist_ok=True, parents=True)
    wav = work / (pack + '.wav')
    with wave.open(str(wav), 'wb') as f:
        f.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        f.writeframes(np.rint(np.clip(data, -1., 1.) * 32767).astype('<i2').tobytes())
    entry = {}
    for ext, codec in [('webm', ['libopus', '-b:a', '48k', '-vbr', 'constrained']),
                       ('mp3', ['libmp3lame', '-b:a', '96k'])]:
        path = work / (pack + '.' + ext)
        ffmpeg('-y', '-i', str(wav), '-map_metadata', '-1', '-c:a', *codec, *TAGS, '-fflags', '+bitexact', str(path))
        check(path, spans)
        contents = path.read_bytes()
        name = pack + '.' + hashlib.sha1(contents).hexdigest()[:8] + '.' + ext
        (dest / name).write_bytes(contents)
        entry[ext] = '/game-assets/' + dest.name + '/' + name
    return {**entry, 'phrases': spans}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('originals', type=Path, help='按语种命名的 WAV 所在目录')
    args = parser.parse_args()
    work = ROOT / 'takes/rendered'
    work.mkdir(exist_ok=True, parents=True)
    cues = json.loads((ROOT / 'sound-cues.json').read_text())
    scripts = yaml.safe_load((ROOT / 'phrases.yaml').read_text())['packs']
    packs = {}
    for pack in [*scripts, 'doudizhu']:
        if pack != 'doudizhu' and list(scripts[pack]['lines']) != cues[pack]['lines']:
            raise ValueError(f'{pack} 台词编号或顺序变化，请更新录音和时间表')
        src = (args.originals / (pack + '.wav')).resolve()
        if src == (work / src.name).resolve():
            raise ValueError('原始录音和成品目录必须分开')
        data, spans = render(pack, src, cues[pack])
        folder = 'doudizhu' if pack == 'doudizhu' else 'voice'
        packs[pack] = encode(pack, data, spans, work, FRONT / 'public/game-assets' / folder)
    cards = packs.pop('doudizhu')
    games = FRONT / 'src/games'
    (games / 'doudizhu/calls.json').write_text(json.dumps(cards, indent=2) + '\n')
    lines = [f'  "{p}": {json.dumps(m)}' for p, m in packs.items()]
    (games / 'social/voice-manifest.json').write_text('{ "packs": {\n' + ',\n'.join(lines) + '\n} }\n')


if __name__ == '__main__':
    main()
