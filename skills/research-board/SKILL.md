---
name: research-board
description: 为研究 Agent 创建和持续更新离线交互式实验报告。用户希望在网页中跟踪研究进展、按实验轮次绘图、编写可联动的 HTML/JavaScript 实验组件、展示对照与失败、回看历史版本，或明确要求使用 research-board 时使用。适用于任意项目已有的实验数据；无需接入特定调度器。单次论文制图、运行实验或分析日志本身不触发。
---

# Research Board

把项目的实验结果整理成一份可持续更新的网页。报告脚本只处理展示和记录，不启动实验、不替 Agent 作出结论。

## 使用

以本文件所在目录为 `<skill>`，命令从用户项目目录运行。为每个课题选择独立的 `<out>`，例如 `reports/ablation`，不要写到 Skill 内。Windows 使用 `py -X utf8`；其他系统可用 `python3`，要求 Python 3.10+，只需标准库。

1. 若 `<out>/board.json` 已存在，先执行 `py -X utf8 "<skill>/scripts/board.py" inspect "<out>"`，复用既有区块 ID。需要旧数据时从项目原始证据或该文件的 `updates` 读取。
2. 每次有新观测、关键失败、决策变化或阶段完成时，生成一份 UTF-8 JSON 并执行 `py -X utf8 "<skill>/scripts/board.py" update "<out>" update.json`。也可从标准输入提交。首次含 `title` 和 `message`；之后只需 `message` 和变更字段。同一事件重试用相同 `key`。避免按每个训练 step 重写整个报告。
   若需要 L3 交互组件，先读 [可编程图表接口](references/components.md)。仅对自己编写或审查过的可信组件使用 `--allow-components`；只要历史中含组件，后续更新与重建也需要该参数。
3. 用稳定的区块 `id` 更新同一张图，每次传该区块的完整新数据。未提交的图保留；区块按首次出现顺序排列，第一块与进展并排展示。自选视图和布局，优先展示影响下一步决策的证据。
4. 读取命令返回的版本和 HTML 路径。交付 `<out>/index.html`；保留 `board.json` 供下一次更新。需要边跑边看时再执行 `py -X utf8 "<skill>/scripts/board.py" serve "<out>" --port 8765`，告知实际地址及停止方式。静态 HTML 重新打开即可看最新版本。

首次只有进展时可提交：

```json
{"key":"start","title":"特征消融","status":"running","message":"准备基线评估","next":"核对数据划分与评估口径"}
```

图表、图片、表格、指标和后续更新的完整示例见 [输入协议](references/protocol.md)。常用图选 `line`、`bar`、`scatter`；多轴、热力图等选 `chart` 的 ECharts JSON；静态自绘图选 `image`。需要交互控件、函数回调、Canvas/SVG 绘制或跨图联动时，用 [L3 `component`](references/components.md)。脚本、样式和实验数据分开传递。

## 报告约定

- 从源数据计算指标，写明单位、口径与出处。演示或模拟数据要在 `label` 中明示；缺失值保留 `null`，不推算未运行结果。预算未知可省略 `progress`。
- `message` 用一句话说明变化，`detail` 区分观测、解释及限制，`next` 写下一步。受阻时记录原因；结束时按实际结果标记 `done` 或 `failed`。如果最新结论很重要，单独用 `note` 写入报告。
- 网页和 JSON 都包含完整历史，移除区块不会抹去旧版本。写入前排除密钥、敏感样本和不应公开的路径。外部分享前核对所有版本。
- 自定义配置首次使用时，若能运行浏览器，检查实际图形、图例、单位和窄屏布局；校验器只检查协议，不验证图意和所有图表参数。不要把展示状态当作实验成功的证据。
