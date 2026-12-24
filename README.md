# Research Board

Research Board 是一套可单独复制的实验报告 Skill，也可以作为命令行工具使用。Agent 提交阶段指标、图表和解释，工具保存每次更新，并生成可以离线打开、回看历史的交互网页。用已有的实验输出即可开始，无需接入训练代码或数据库。

Research Board is a portable agent skill and CLI for turning experiment updates into interactive, offline reports with version history.

## 运行示例

需要 Python 3.10+ 和现代浏览器。运行时只用 Python 标准库。下列命令适用于 Windows，macOS 和 Linux 将 `py -X utf8` 换成 `python3 -X utf8`。

```sh
py -X utf8 examples/demo.py
```

用浏览器打开 `out/demo/index.html`。示例用固定随机种子生成三种学习率策略的模拟曲线。在「进展记录」中点击「回看此版本」，查看当时的指标、图表和解释。页面支持下载内置图表，以及导出完整网页或 JSON。

![模拟学习率实验报告，展示三种策略的准确率曲线、关键指标和进展记录](docs/demo-overview.png)

## 在自己的项目里使用

**作为 Skill**，把 [`skills/research-board`](skills/research-board) 整个目录复制到 Agent 的技能目录，也可以让 Agent 直接读取 [`SKILL.md`](skills/research-board/SKILL.md) 并按其中的命令更新报告。

> 用 research-board 跟踪这次消融实验，把报告放到 reports/ablation。每轮结束更新同一张对照图，写清假设、结果、证据出处和下一步。没有真实数据时只记录进展。

**作为 CLI**，先将下面的演示数据保存到 `step.json`。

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

打开 `out/study/index.html`。再次更新时为新事件换一个 `key`，沿用 `scores` 更新同一张图。需要实时预览时，执行 `py -X utf8 skills/research-board/scripts/board.py serve out/study --port 8765`，打开 `http://127.0.0.1:8765/`，用 Ctrl+C 停止。

每个报告使用独立目录。`board.json` 和可重新生成的 `index.html` 都保存完整历史，分享前请核对所有版本中的数据和路径。工具按单机、阶段性更新设计，报告数据上限为 32 MiB。[输入协议和图表示例](skills/research-board/references/protocol.md)

## 自定义交互组件

```sh
py -X utf8 skills/research-board/scripts/demo_components.py out/interactive
```

打开 `out/interactive/index.html`，拖动延迟预算或点选散点，查看 Canvas 前沿图、SVG 候选排名和 ECharts 复验曲线的联动。示例全程使用固定种子生成的模拟数据。

`component` 接受 HTML、CSS、JavaScript 和数据。`--assets` 指定引用组件文件的本地根目录。只有对自己编写或审查过的可信脚本，才为 `update` 和 `render` 加上 `--allow-components`。只要历史含组件，后续更新或重建仍需显式授权。

Python 负责校验输入和打包，浏览器打开报告时会执行组件。组件运行在独立的沙箱 iframe 中，通过显式通道交换联动事件。浏览器隔离没有单独的 CPU 或内存配额。请只打开来源可信的组件报告，分享时告知接收方页面会执行脚本。[组件接口、信任边界与示例](skills/research-board/references/components.md)

## 验证与打包

```sh
py -X utf8 -m unittest discover -s tests -v
py -X utf8 package_skill.py
py -X utf8 -m zipfile -t dist/research-board.zip
```

GitHub Actions 使用 Python 3.10 运行标准库测试并验证 Skill ZIP。若要检查离线交互、实时预览和组件联动，请在 Node.js 能加载 Playwright 且已安装 Chromium 的环境中先运行基础示例，再分别运行 `node tests/viewer.cjs`、`node tests/live.cjs` 和 `node tests/components.cjs`。

`dist/research-board.zip` 只打包 Skill 及其许可证，可解压到 Agent 的技能目录。生成的报告、ZIP 和本地研究输入应保留在 Git 提交之外。

## 许可证

Research Board 原创代码采用 [MIT 许可证](LICENSE)。内置的 Apache ECharts 6.1.0 来自 `echarts@6.1.0` 的 `dist/echarts.min.js`，采用 Apache License 2.0。ECharts 包含按 BSD 3-Clause 授权的 d3 代码。源码、Skill ZIP 和离线报告均保留对应的第三方声明。[ECharts 许可证](skills/research-board/assets/ECHARTS-LICENSE.txt) · [ECharts NOTICE](skills/research-board/assets/ECHARTS-NOTICE.txt) · [d3 许可证](skills/research-board/assets/LICENSE-d3.txt)
