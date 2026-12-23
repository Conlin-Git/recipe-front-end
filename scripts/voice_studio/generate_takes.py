# /// script
# requires-python = ">=3.11"
# dependencies = ["httpx", "imageio-ffmpeg", "numpy", "pyyaml"]
# ///
"""第一步：为每句台词生成候选。已有的候选会跳过，可以随时中断再接着跑。

uv run generate_takes.py                       补齐全部，每句 4 个候选
uv run generate_takes.py --pack sichuan        只做一套
uv run generate_takes.py --more sichuan/laugh  某一句再多录 2 个候选（--count 改个数）
改了台词或指令要先删掉 takes/ 里这一句的旧候选再重录。
"""
import argparse
from concurrent.futures import ThreadPoolExecutor

from common import MAX_CALLS, TAKES, calls, script, synth

args = argparse.ArgumentParser()
args.add_argument('--pack')
args.add_argument('--more', nargs='*', default=[])
args.add_argument('--takes', type=int, default=4)
args.add_argument('--count', type=int, default=2)
opt = args.parse_args()

jobs = []
for line in script():
    if opt.pack and line['pack'] != opt.pack:
        continue
    have = len(list((TAKES / line['pack']).glob(f"{line['id']}-*.wav")))
    if opt.more:
        want = have + opt.count if f"{line['pack']}/{line['id']}" in opt.more else have
    else:
        want = opt.takes
    jobs += [(line, n) for n in range(have + 1, want + 1)]


def record(job):
    line, n = job
    wav = synth(line['voice'], f"{line['act']}<|endofprompt|>{line['say']}", {'pack': line['pack'], 'id': line['id'], 'take': n})
    path = TAKES / line['pack'] / f"{line['id']}-{n}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(wav)


print(f'要生成 {len(jobs)} 个候选，已用调用 {len(calls())}/{MAX_CALLS}')
with ThreadPoolExecutor(3) as pool:
    try:
        list(pool.map(record, jobs))
    finally:
        pool.shutdown(cancel_futures=True)
print(f'完成，累计调用 {len(calls())}/{MAX_CALLS}')
