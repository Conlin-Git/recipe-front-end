# 语音工作室

离线制作快捷语音，不进线上运行环境，过程中不会播放声音（只有在审核页点「试听」才出声）。需要 `uv`，其余依赖自动下载；下载慢时在命令前加 `UV_DEFAULT_INDEX=https://pypi.tuna.tsinghua.edu.cn/simple`。

| 步骤 | 命令（在前端仓库目录运行） | 花钱 |
| :-- | :-- | :-- |
| 1. 录候选 | `uv run scripts/voice_studio/generate_takes.py` | 是 |
| 2. 转写打分 | `uv run scripts/voice_studio/score_takes.py` | 识别免费，计入次数 |
| 3. 试听挑选 | `open scripts/voice_studio/review.html`，选好后点「导出选择」 | 否 |
| 4. 重新打包 | `uv run scripts/voice_studio/pack_sprites.py ~/Downloads/voice-selection.json` | 否 |

- 某一句不满意：`generate_takes.py --more cantonese/oops` 再录 2 版，然后重跑第 2 步。
- 改台词：同时改 `phrases.yaml` 和 `src/games/social/phrases.ts`，删掉 `takes/<方言>/<编号>-*.wav` 后重录，单测会核对两处文字一致。
- 接口次数累计上限写在 `common.py` 的 `MAX_CALLS`，账本是 `takes/ledger.jsonl`。首次制作已用 496 次，要再录需先把上限调高。遇到余额不足或限流会立即停下，已录的都保留。
- 候选录音在 `takes/`（约 200MB，不进 git）。删掉它就只能重录，不能再改选。
- 表演指令别写太长：非方言的长指令会被模型当台词念出来，自动筛选能发现，但会浪费次数。
