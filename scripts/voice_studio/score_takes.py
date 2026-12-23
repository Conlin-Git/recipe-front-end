# /// script
# requires-python = ">=3.11"
# dependencies = ["httpx", "imageio-ffmpeg", "numpy", "pyyaml", "pypinyin", "ToJyutping"]
# ///
"""第二步：给每个候选打分、选出默认版本，并写出审核页要用的数据。

uv run score_takes.py            转写没转写过的候选，打分，更新 takes/report.*
uv run score_takes.py --offline  不调接口，只用已有转写重新打分
uv run score_takes.py --recheck 40  最多单独复核多少个听不清的候选（默认 20）

程序只能判断「字念全没有、长短是否正常、有没有截断、音高有没有起伏」，判断不了好不好笑、像不像本地人。
默认版本只是起点，最终请在 review.html 里试听后决定。

打分（满分 100）：转写吻合 55 + 首尾完整 15 + 时长 10（2.6 秒内满分）+ 音高起伏 15 + 音质 5
合格线：吻合度 普通话/英语 0.80、四川/东北 0.75、粤语 0.70（方言被转写成普通话写法是常态，
      同音、近音字不算错，语气词只算三成）；首尾没有切掉字；裁剪后 0.8–4.2 秒。
"""
import argparse
import hashlib
import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import ToJyutping
from pypinyin import lazy_pinyin

from common import MAX_CALLS, RATE, READY, REPORT, SELECTION, TAKES, calls, load, loudness, master, script, transcribe, trim, wav_bytes

STUDIO = Path(__file__).with_name('common.py')  # 处理规则改了就重做成品
PASS = {'sichuan': .75, 'dongbei': .75, 'cantonese': .70, 'mandarin': .80, 'english': .80}
BATCH, RECHECK = 3, .85  # 每段拼 3 句；拼接转写低于这个吻合度的再单独转写一次

PARTICLES = {**dict.fromkeys('了咯啦喇嘞啰咧喽', '了'), **dict.fromkeys('嘛吗么嘞', '嘛'), **dict.fromkeys('啊呀哎哟呦诶欸哇喔哦哗喂', '啊'),
             **dict.fromkeys('㗎架嘎', '架'), **dict.fromkeys('撒嗦喎咋啫添呢吧嘅哈', '')}
FOLD = [(r'^zh', 'z'), (r'^ch', 'c'), (r'^sh', 's'), (r'^n(?!g)', 'l'), (r'^h(?=u)', 'f'), (r'ng$', 'n')]


def tokens(text: str, lang: str) -> list[tuple[str, str, float]]:
    """拆成（原字、读音、权重），去掉标记、标点与儿化，连续重复只留一个（哈哈哈、no no no）"""
    text = re.sub(r'\[[^\]]*\]|<[^>]*>', '', text)
    out = []
    if lang == 'en':
        for w in re.findall(r"[a-z']+", text.lower().replace('’', "'")):
            out.append((w, w.replace("'", ''), .4 if re.fullmatch(r'a+h*|o+h*|a+w+|ha+h*|hey|whoa', w) else 1.))
    else:
        for w in re.findall(r'[a-zA-Z]+|[㐀-鿿]', text):
            if w == '儿' and out:
                continue
            if lang == 'yue':
                sound = re.sub(r'\d', '', (ToJyutping.get_jyutping_list(w)[0][1] or w).split()[0])
                sound = re.sub(r'^(gw|kw)', lambda m: m[1][0], re.sub(r'^ng', '', sound))
            else:
                sound = lazy_pinyin(w)[0]
            for pattern, to in FOLD:
                sound = re.sub(pattern, to, sound)
            out.append((w, PARTICLES.get(w) or sound, .3 if w in PARTICLES else 1.))
    return [t for i, t in enumerate(out) if not i or t[1] != out[i - 1][1]]


def differ(a: str, b: str, lang: str) -> float:
    if a == b:
        return 0
    if lang == 'en':
        same = sum(1 for x, y in zip(a, b) if x == y) / max(len(a), len(b))
        return 1 - same if same > .5 else 1
    split = lambda s: re.match(r'([^aeiouv]*)(.*)', s).groups()
    (i, f), (j, g) = split(a), split(b)
    return .5 if f == g or (i == j and i and f[:1] == g[:1]) else 1


def align(refs: list[str], heard: str, lang: str) -> list[dict]:
    """把一段转写对回若干句已知台词，得到每句的漏字、错字、多字"""
    ref = [(*t, k) for k, r in enumerate(refs) for t in tokens(r, lang)]
    hyp = tokens(heard, lang)
    n, m = len(ref), len(hyp)
    cost = np.zeros((n + 1, m + 1))
    cost[1:, 0] = np.cumsum([r[2] for r in ref])
    cost[0, 1:] = np.cumsum([h[2] for h in hyp])
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            swap = differ(ref[i - 1][1], hyp[j - 1][1], lang) * max(ref[i - 1][2], hyp[j - 1][2])
            cost[i, j] = min(cost[i - 1, j - 1] + swap, cost[i - 1, j] + ref[i - 1][2], cost[i, j - 1] + hyp[j - 1][2])
    out = [{'missing': [], 'wrong': [], 'extra': [], 'heard': [], 'loss': 0., 'weight': 0., 'ok': []} for _ in refs]
    for r in ref:
        out[r[3]]['weight'] += r[2]
    i, j = n, m
    while i or j:
        seg = out[ref[min(i, n) - 1][3]] if i else out[0]
        if i and j:
            swap = differ(ref[i - 1][1], hyp[j - 1][1], lang) * max(ref[i - 1][2], hyp[j - 1][2])
            if np.isclose(cost[i, j], cost[i - 1, j - 1] + swap):
                if swap >= 1:
                    seg['wrong'].append(f'{ref[i - 1][0]}→{hyp[j - 1][0]}')
                seg['loss'] += swap
                seg['heard'].append(hyp[j - 1][0])
                seg['ok'].append(swap < 1)
                i, j = i - 1, j - 1
                continue
        if i and np.isclose(cost[i, j], cost[i - 1, j] + ref[i - 1][2]):
            if ref[i - 1][2] >= 1:
                seg['missing'].append(ref[i - 1][0])
            seg['loss'] += ref[i - 1][2]
            seg['ok'].append(ref[i - 1][2] < 1)
            i -= 1
        else:
            if hyp[j - 1][2] >= 1:
                seg['extra'].append(hyp[j - 1][0])
            seg['loss'] += hyp[j - 1][2]
            seg['heard'].append(hyp[j - 1][0])
            j -= 1
    sep = ' ' if lang == 'en' else ''
    return [{'match': round(max(0., 1 - s['loss'] / s['weight']), 3), 'heard': sep.join(s['heard'][::-1]), 'first': bool(s['ok'] and s['ok'][-1]), 'last': bool(s['ok'] and s['ok'][0]), **{k: s[k][::-1] for k in ('missing', 'wrong', 'extra')}} for s in out]


def result(hit: dict | None, t: dict) -> dict:
    if not hit:
        return {'match': 0, 'heard': '（未转写）', 'first': False, 'last': False, 'missing': [], 'wrong': [], 'extra': []}
    # 只存转写原文，每次重新比对，改了比对规则不必再调接口
    return align([t['text']], hit['text'], t['lang'])[0]


def melody(x: np.ndarray) -> float:
    """音高起伏：有声段音高的标准差（半音）。念稿一般 2 左右，情绪饱满时 4 以上。只作参考。"""
    y = x[::3]  # 16kHz
    size, hop = 640, 160
    if len(y) < size * 2:
        return 0.
    f = np.lib.stride_tricks.sliding_window_view(y, size)[::hop] * np.hanning(size)
    power = (f ** 2).sum(1)
    spec = np.fft.rfft(f, 2 * size)
    ac = np.fft.irfft(np.abs(spec) ** 2)[:, :size]
    lo, hi = 16000 // 450, 16000 // 75
    lag = ac[:, lo:hi].argmax(1) + lo
    clear = ac[np.arange(len(ac)), lag] / (ac[:, 0] + 1e-12)
    voiced = (clear > .5) & (power > np.percentile(power, 90) * .02)
    if voiced.sum() < 15:
        return 0.
    tone = 12 * np.log2(16000 / lag[voiced])
    tone = tone[np.abs(tone - np.median(tone)) < 13]
    return round(float(tone.std()), 2)


def main():
    opt = argparse.ArgumentParser()
    opt.add_argument('--offline', action='store_true')
    opt.add_argument('--recheck', type=int, default=20)
    args = opt.parse_args()
    offline, recheck = args.offline, args.recheck
    cache_file = TAKES / 'asr.json'
    cache = json.loads(cache_file.read_text(encoding='utf-8')) if cache_file.exists() else {}
    save = lambda: cache_file.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding='utf-8')

    takes = []
    for line in script():
        for path in sorted((TAKES / line['pack']).glob(f"{line['id']}-*.wav"), key=lambda p: int(p.stem.rsplit('-', 1)[1])):
            raw = load(path)
            clip, info = trim(raw)
            ready = READY / line['pack'] / path.name
            if len(clip) and not (ready.exists() and ready.stat().st_mtime > max(path.stat().st_mtime, STUDIO.stat().st_mtime)):
                ready.parent.mkdir(parents=True, exist_ok=True)
                ready.write_bytes(wav_bytes(master(clip)))
            takes.append({**line, **info, 'take': int(path.stem.rsplit('-', 1)[1]), 'file': f"{line['pack']}/{path.name}", 'key': hashlib.sha1(path.read_bytes()).hexdigest()[:16],
                          'clip': clip, 'sec': round(len(clip) / RATE, 2), 'lufs': round(loudness(clip)[0], 1) if len(clip) else -99,
                          'clipped': int((np.abs(raw) > .999).sum()), 'melody': melody(clip)})

    try:
        if not offline:
            gap = np.zeros(RATE // 2, np.float32)
            queue = defaultdict(list)
            for t in sorted(takes, key=lambda t: t['take']):
                if t['key'] not in cache:
                    queue[t['pack']].append(t)
            parts = [group[k:k + BATCH] for group in queue.values() for k in range(0, len(group), BATCH)]

            def listen(part):
                note = {'pack': part[0]['pack'], 'id': '+'.join(f"{t['id']}-{t['take']}" for t in part)}
                heard = transcribe(wav_bytes(np.concatenate([y for t in part for y in (t['clip'], gap)])), note)
                if len(part) == 1:
                    return [(part[0]['key'], {'alone': True, 'text': heard})]
                rows = align([t['text'] for t in part], heard, part[0]['lang'])
                return [(t['key'], {'alone': False, 'text': r['heard']}) for t, r in zip(part, rows)]

            def run(parts):
                with ThreadPoolExecutor(3) as pool:
                    for done in pool.map(listen, parts):
                        cache.update(done)
                        save()

            run(parts)
            # 拼接转写偶尔会丢字。一句台词已有两个清楚的候选就不复核，省调用次数
            clear = lambda t: result(cache[t['key']], t)['match'] >= RECHECK
            by_line = defaultdict(list)
            for t in takes:
                by_line[t['pack'], t['id']].append(t)
            run([[t] for group in by_line.values() if sum(map(clear, group)) < 2 for t in group if not cache[t['key']]['alone'] and not clear(t)][:recheck])
    finally:
        save()

    lines = {}
    for t in takes:
        t.pop('clip')
        hit = cache.get(t.pop('key'))
        r = result(hit, t)
        t.update(r, heard=hit['text'] if hit else r['heard'])
        why = []
        if r['match'] < PASS[t['pack']]:
            why.append('转写对不上')
        # 有些候选一上来就出声，首字转写正确就说明没有真的切掉字，只扣分不判不合格
        if t['cut_head'] and not r.get('first'):
            why.append('开头被截')
        if t['cut_tail'] and not r.get('last'):
            why.append('结尾被截')
        if not .8 <= t['sec'] <= 4.2:
            why.append('时长异常')
        if t['pause'] > .9:
            why.append('中间停顿过长')
        if t['clipped'] > 50:
            why.append('爆音')
        if t['lufs'] < -38:
            why.append('音量过低')
        fit = 1 - min(1, max(0, .8 - t['sec'], (t['sec'] - 2.6) / 1.6))
        t['score'] = round(55 * r['match'] + 15 * (1 - .6 * t['cut_tail'] - .4 * t['cut_head']) + 10 * fit * (t['pause'] <= .9)
                           + 15 * min(1, max(0, (t['melody'] - 1.5) / 3.5)) + 5 * (t['clipped'] <= 50 and t['lufs'] > -38), 1)
        t['issues'] = why
        line = lines.setdefault(f"{t['pack']}/{t['id']}", {k: t[k] for k in ('pack', 'id', 'text', 'say', 'act')} | {'takes': []})
        line['takes'].append({k: t[k] for k in ('take', 'file', 'sec', 'lufs', 'melody', 'match', 'heard', 'missing', 'wrong', 'extra', 'issues', 'score')})
    for line in lines.values():
        best = max(line['takes'], key=lambda t: (not t['issues'], t['score']))
        line['pick'] = best['take']
        line['weak'] = bool(best['issues']) or best['match'] < .85
        line['hint'] = [why for why, hit in {
            '没有合格候选，建议重录': bool(best['issues']),
            '转写和台词有出入，听听有没有念错': best['match'] < .9,
            '音高起伏小，可能念得偏平': best['melody'] < 2.5,
            '合格候选不到两个，可选余地小': sum(not t['issues'] for t in line['takes']) < 2,
        }.items() if hit]
    chosen = json.loads(SELECTION.read_text(encoding='utf-8'))['picks'] if SELECTION.exists() else {}
    report = {'lines': list(lines.values()), 'pass': PASS, 'chosen': chosen}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    (TAKES / 'report.js').write_text(f'window.REPORT = {json.dumps(report, ensure_ascii=False)}\n', encoding='utf-8')

    for pack in dict.fromkeys(t['pack'] for t in takes):
        rows = [x for x in lines.values() if x['pack'] == pack]
        good = sum(not t['issues'] for x in rows for t in x['takes'])
        print(f"{pack}: {len(rows)} 句，合格候选 {good}/{sum(len(x['takes']) for x in rows)}，没有理想候选：{[x['id'] for x in rows if x['weak']] or '无'}")
    print(f'累计调用 {len(calls())}/{MAX_CALLS}')


main()
