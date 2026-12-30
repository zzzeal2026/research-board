# Research Board

[English](README.md) · **简体中文**

Research Board 把每轮实验的指标、图表和分析整理成**一个可离线打开的交互式 HTML 报告**。你可以把它作为 Skill 交给 Agent，也可以直接用命令行更新报告。每次更新都会保留一个版本，方便回看当时的实验结果和判断依据。

你可以直接使用已有的实验数据，无需修改训练代码、配置数据库或让服务器一直运行。

![模拟实验对比三种学习率策略，展示准确率曲线、关键指标和进展时间线](docs/demo-overview.png)

## 快速开始

准备 **Python 3.10+** 和现代浏览器。运行时只需要 Python 标准库。请在仓库根目录执行以下命令。macOS 和 Linux 用户将 `py -X utf8` 换成 `python3 -X utf8`。

```sh
py -X utf8 examples/demo.py
```

用浏览器打开 `out/demo/index.html`。示例使用固定随机种子，模拟三种学习率策略的训练过程。点击 **进展记录 → 回看此版本**，即可查看任一阶段的报告。你还可以把内置图表下载为 PNG，或将完整报告导出为 HTML 或 JSON。

用浏览器打开独立的[任务事件流示例](examples/long-task-progress.html)，点击 **模拟下一事件**。最新事件出现在顶部，示例数据和交互均在浏览器中运行。

目前报告界面和详细参考文档使用中文。报告标题、图表标签和实验记录都可以用中文或英文撰写。

## 让 Agent 更新报告

把 [`skills/research-board`](skills/research-board) 整个目录复制到 Agent 的技能目录，也可以让 Agent 直接读取 [`SKILL.md`](skills/research-board/SKILL.md)。例如：

> 用 research-board 跟踪这次消融实验，把报告放到 `reports/ablation`。每轮实验结束后更新同一张对照图，写清假设、结果、证据出处和下一步。尚未取得测量数据时，只记录进展。

## 用命令行提交更新

将以下模拟数据以 UTF-8 编码保存为 `step.json`：

```json
{
  "key": "run-1",
  "title": "特征消融",
  "label": "模拟数据",
  "message": "完成首轮对照",
  "blocks": [{
    "id": "scores",
    "type": "bar",
    "title": "验证准确率",
    "unit": "%",
    "x": ["基线", "去掉特征 A"],
    "series": {"验证集": [86.2, 84.1]}
  }]
}
```

```sh
py -X utf8 skills/research-board/scripts/board.py update out/study step.json
py -X utf8 skills/research-board/scripts/board.py inspect out/study
```

打开 `out/study/index.html` 查看结果。下一轮实验请更换事件 `key`，沿用区块 ID `scores` 来更新同一张图。重试时提交相同的 `key` 和内容，工具不会重复创建版本。未提交的区块会保留在报告中。

需要实时预览时，执行以下命令并打开 `http://127.0.0.1:8765/`。按 Ctrl+C 停止服务。

```sh
py -X utf8 skills/research-board/scripts/board.py serve out/study --port 8765
```

每份报告使用独立目录。`board.json` 和由它生成的 HTML 都包含**完整的版本历史**。分享前请检查所有版本中的敏感数据和本地路径。报告记录上限为 32 MiB，建议先汇总高频指标，再按实验阶段提交更新。

## 自定义图表

| 需求 | 推荐方式 |
| --- | --- |
| 快速对比实验或绘制训练曲线 | 用 `line`、`bar` 或 `scatter` 提交命名数据序列 |
| 多坐标轴、热力图、标注或缩放 | 用 `chart` 提交 ECharts 的声明式 `option` 配置 |
| 自定义控件、自由绘制或多图联动 | 用 `component` 提交 HTML、CSS、JavaScript 和数据 |
| 插入已有绘图工具生成的图片 | 用 `image` 嵌入本地 PNG、JPEG、WebP 或 SVG |

运行三图联动示例：

```sh
py -X utf8 skills/research-board/scripts/demo_components.py out/interactive
```

打开 `out/interactive/index.html`。拖动延迟上限，或在 Canvas 散点图中选中一个模型，SVG 候选排名和 ECharts 复验曲线会同步更新。示例使用固定随机种子生成模拟数据。

**只运行可信组件。** Python 负责校验和打包，浏览器在显示组件时执行 JavaScript。用 `--assets` 指定本地文件根目录。审查代码后，再为 `update` 和 `render` 加上 `--allow-components`。只要历史版本中包含组件，后续更新和重建仍需显式授权。

每个组件在独立的沙箱 iframe 中运行，通过指定的通道交换事件。沙箱没有独立的 CPU 或内存配额。分享带有可执行代码的报告时，请告知接收方。

[输入协议和图表示例](skills/research-board/references/protocol.md) · [组件接口与安全边界](skills/research-board/references/components.md)

## 验证与打包

```sh
py -X utf8 -m unittest discover -s tests -v
py -X utf8 package_skill.py
py -X utf8 -m zipfile -t dist/research-board.zip
```

GitHub Actions 使用 Python 3.10 运行标准库测试并验证压缩包。要测试浏览器交互，请在 Node.js 环境中安装 Playwright 和 Chromium，先运行快速开始中的示例，再执行：

```sh
node tests/viewer.cjs
node tests/live.cjs
node tests/components.cjs
```

把 `dist/research-board.zip` 解压到 Agent 的技能目录即可使用。压缩包包含 Skill 及其许可证。请勿将生成的报告、压缩包和本地研究数据提交到 Git。

## 许可证

Research Board 原创代码采用 [MIT 许可证](LICENSE)。内置的 `dist/echarts.min.js` 来自 `echarts@6.1.0`，采用 Apache License 2.0，包含按 BSD 3-Clause 授权的 d3 代码。源码、Skill 压缩包和导出的 HTML 均保留相应声明。

[ECharts 许可证](skills/research-board/assets/ECHARTS-LICENSE.txt) · [ECharts NOTICE](skills/research-board/assets/ECHARTS-NOTICE.txt) · [d3 许可证](skills/research-board/assets/LICENSE-d3.txt)
