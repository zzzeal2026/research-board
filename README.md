# Research Board

**English** · [简体中文](README.zh-CN.md)

Research Board turns experiment updates into a **single interactive HTML report** you can open offline. Use it as a portable agent skill or a command-line tool. Each update adds a revision, so you can revisit the charts, metrics, and reasoning behind an earlier decision.

Start with the data your experiments already produce. You don't need to change your training code, set up a database, or keep a server running.

![A simulated experiment comparing three learning rate schedules, with accuracy curves, key metrics, and a progress timeline](docs/demo-overview.png)

## Quick start

You'll need **Python 3.10+** and a modern browser. The Python runtime uses only the standard library. Run the commands below from the repository root. On macOS and Linux, replace `py -X utf8` with `python3 -X utf8`.

```sh
py -X utf8 examples/demo.py
```

Open `out/demo/index.html` in your browser. The demo uses a fixed random seed to simulate three learning rate schedules. Select **进展记录** (History) → **回看此版本** (View revision) to see the report at an earlier stage. You can download built-in charts as PNGs or export the full report as HTML or JSON.

The viewer controls and detailed reference guides are currently in Chinese. You can write report titles, labels, and observations in English or Chinese.

To explore the standalone [task event timeline](examples/long-task-progress.html), open the HTML file locally and select **模拟下一事件** (Simulate next event). The Chinese-language demo shows simulated events newest first and runs entirely in the browser.

## Use it with an agent

Copy the entire [`skills/research-board`](skills/research-board) directory into your agent's skills directory. Alternatively, ask the agent to read [`SKILL.md`](skills/research-board/SKILL.md) directly. Try this prompt:

> Use research-board to track this ablation study in `reports/ablation`. After each run, update the same comparison chart. Record the hypothesis, result, evidence source, and next step. If measurements aren't available yet, log progress only.

## Publish an update from the CLI

Save this simulated example as `step.json` in UTF-8:

```json
{
  "key": "run-1",
  "title": "Feature ablation",
  "label": "Simulated data",
  "message": "Completed the first comparison",
  "blocks": [{
    "id": "scores",
    "type": "bar",
    "title": "Validation accuracy",
    "unit": "%",
    "x": ["Baseline", "Without feature A"],
    "series": {"Validation set": [86.2, 84.1]}
  }]
}
```

```sh
py -X utf8 skills/research-board/scripts/board.py update out/study step.json
py -X utf8 skills/research-board/scripts/board.py inspect out/study
```

Open `out/study/index.html`. For the next run, change the event `key` and keep the block ID `scores` to replace the chart. If you retry the same update, reuse its key and identical contents to avoid a duplicate revision. Blocks you omit stay in the report.

For a live preview, run the following command, open `http://127.0.0.1:8765/`, and press Ctrl+C when you're done:

```sh
py -X utf8 skills/research-board/scripts/board.py serve out/study --port 8765
```

Use one directory per report. Both `board.json` and the HTML generated from it contain **the full revision history**. Check every revision for sensitive data and local paths before sharing. The journal has a 32 MiB limit, so aggregate high-frequency measurements before publishing milestones.

## Customize charts

| If you need… | Use |
| --- | --- |
| A quick comparison or training curve | `line`, `bar`, or `scatter` with named data series |
| Multiple axes, heatmaps, annotations, or zoom | `chart` with a declarative ECharts `option` |
| Custom controls, drawing code, or linked views | `component` with HTML, CSS, JavaScript, and data |
| A figure from an existing plotting tool | `image` with a local PNG, JPEG, WebP, or SVG |

Try the linked components demo:

```sh
py -X utf8 skills/research-board/scripts/demo_components.py out/interactive
```

Open `out/interactive/index.html`. Adjust the latency budget or select a point in the Canvas plot. The SVG ranking and ECharts curves update together. The demo uses simulated data from a fixed seed.

**Run only trusted components.** Python validates and packages the inputs. The browser runs the JavaScript when it displays a component. Set `--assets` to the directory containing your local files. Pass `--allow-components` to `update` and `render` only after reviewing the code. This flag remains required if any prior revision contains a component.

Each component runs in a sandboxed iframe and can exchange events over an explicit channel. The sandbox does not impose separate CPU or memory limits. Tell recipients when a report contains executable code.

[Input format and chart examples](skills/research-board/references/protocol.md) · [Component API and security boundaries](skills/research-board/references/components.md)

## Test and package

```sh
py -X utf8 -m unittest discover -s tests -v
py -X utf8 package_skill.py
py -X utf8 -m zipfile -t dist/research-board.zip
```

GitHub Actions runs the standard-library tests on Python 3.10 and verifies the archive. To test browser interactions, install Playwright and Chromium for Node.js, run the quick-start demo, then run:

```sh
node tests/viewer.cjs
node tests/live.cjs
node tests/components.cjs
```

Extract `dist/research-board.zip` into your agent's skills directory. The archive contains the skill and its licenses. Keep generated reports, archives, and local research inputs out of Git.

## License

Original Research Board code is available under the [MIT License](LICENSE). The bundled `dist/echarts.min.js` from `echarts@6.1.0` is licensed under Apache 2.0 and includes d3 code under BSD 3-Clause. The source, skill archive, and exported HTML retain the relevant notices.

[ECharts license](skills/research-board/assets/ECHARTS-LICENSE.txt) · [ECharts NOTICE](skills/research-board/assets/ECHARTS-NOTICE.txt) · [d3 license](skills/research-board/assets/LICENSE-d3.txt)
