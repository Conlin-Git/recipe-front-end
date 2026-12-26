# 语音工作室

## 当前版本 · 快捷话术与斗地主报牌

本版包含 5 套快捷话术和 1 套斗地主报牌。全部台词由 OpenAI Sound 合成。四川话由同一位女声分两次录制，选句后在本地按参考音调调整基频，保留原音色，再拼成打包用的干声。原始录音与续作文件留在本机，切分表见 `sound-cues.json`。

把每套干声按 `sichuan.wav`、`dongbei.wav`、`cantonese.wav`、`mandarin.wav`、`english.wav` 和 `doudizhu.wav` 命名，放在同一个本机目录。在前端根目录执行以下命令即可离线重建。

```sh
uv run scripts/voice_studio/pack_recordings.py /path/to/wavs
```

脚本会按相邻句子之间的静音切分，统一为单声道、48 kHz、约 -16 LUFS，解码检查两种格式并更新播放器清单。核对清单后移走不再引用的旧指纹文件。试听 WAV 位于 `scripts/voice_studio/takes/rendered`，不进仓库。

更换录音时同步更新切点。话术文字在 `phrases.yaml` 和 `src/games/social/phrases.ts`，报牌文字在切分表的 `doudizhu.lines` 中。改版后在小游戏工程重新构建，分包会读取两份最新清单。

## 历史制作流程 · CosyVoice2

下面的候选和选择文件对应旧录音，不能用它们重新打包当前版本。

离线制作快捷语音，不进线上运行环境，过程中不会播放声音（只有在审核页点「试听」才出声）。需要 `uv`，其余依赖自动下载；下载慢时在命令前加 `UV_DEFAULT_INDEX=https://pypi.tuna.tsinghua.edu.cn/simple`。

| 步骤 | 命令（在前端仓库目录运行） | 花钱 |
| :-- | :-- | :-- |
| 1. 录候选 | `uv run scripts/voice_studio/generate_takes.py` | 是 |
| 2. 转写打分 | `uv run scripts/voice_studio/score_takes.py` | 识别免费，计入次数 |
| 3. 试听挑选 | `open scripts/voice_studio/review.html`，选好后点「导出选择」 | 否 |
| 4. 重新打包 | `uv run scripts/voice_studio/pack_sprites.py ~/Downloads/voice-selection.json` | 否 |

- 某一句不满意：`generate_takes.py --more cantonese/oops` 再录 2 版，然后重跑第 2 步。
- 改台词：同时改 `phrases.yaml` 和 `src/games/social/phrases.ts`，删掉 `takes/<方言>/<编号>-*.wav` 后重录，单测会核对两处文字一致。
- 接口次数累计上限写在 `common.py` 的 `MAX_CALLS`，账本是 `takes/ledger.jsonl`。首次制作使用 496 次，四川话重录使用 32 次，临时额度已用完。遇到余额不足或限流会立即停下，已录的都保留。
- 候选录音在 `takes/`（约 200MB，不进 git）。删掉它就只能重录，不能再改选。
- 表演指令别写太长：非方言的长指令会被模型当台词念出来，自动筛选能发现，但会浪费次数。
