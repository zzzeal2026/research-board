# L3 · 可编程图表

用 `component` 实现自定义绘制、参数控件、点选下钻和跨图联动。组件直接使用 DOM、SVG、Canvas 或内置 ECharts 的 JavaScript API。单图仅需图例、阈值线、区间带或缩放时，优先使用 [L2 声明式图表](protocol.md)，无需执行新脚本。

## 最小可运行示例

把下面的 JSON 保存为 `step.json`。数据为演示值，滑块控制筛选阈值：

```json
{
  "title": "延迟预算分析", "label": "模拟数据", "message": "加入预算筛选器",
  "blocks": [{
    "type": "component", "id": "budget", "title": "符合预算的配置数", "height": 180,
    "data": [12, 18, 24, 38, 60, 74],
    "html": "<label>延迟上限 <input type='range' min='10' max='80' value='30'></label><p></p>",
    "css": "#root{padding:16px}input{accent-color:#6054df}p{font-size:20px}",
    "js": "const {root,data}=board; const slider=root.querySelector('input'); function draw(){const ms=+slider.value; root.querySelector('p').textContent=ms+' ms 内有 '+data.filter(x=>x<=ms).length+' 组';} slider.oninput=draw; draw();"
  }]
}
```

```sh
py -X utf8 "<skill>/scripts/board.py" update reports/budget step.json --allow-components
```

先核对组件源代码与用途。仅对自己编写或已审查的可信代码使用 `--allow-components`。只要**历史版本中**含组件，后续 `update` 和 `render` 都要加此开关，Python API 则传 `allow_components=True`。`inspect` 输出 `has_components`，不执行组件。生成的网页打开后自动运行当前视图中的组件。

## 将源码拆成文件

交互较多时，把下面的区块放入 `blocks`。用 `--assets figures --allow-components` 打包，路径相对 `figures/`，仅允许该根目录中的本地文件。`files` 的四种字段可按需使用，也能和其他内联字段混用。不要为同一字段同时提供内联内容和文件。

```json
{
  "type": "component", "id": "projection", "title": "超参数投影", "width": "half",
  "height": 420, "channel": "sweep", "echarts": true,
  "files": {"html":"plot.html", "css":"plot.css", "js":"plot.js", "data":"runs.json"}
}
```

- `js` 必填，是普通浏览器脚本的源码，不含 `<script>` 标签。异步工作请使用 async 函数。无需自己调用初始化接口。每个组件使用独立的 JS 全局作用域。
- `html` 为可选的 `#root` 内部片段；`css` 是组件独享样式。使用 `addEventListener` 或 JS 属性绑定事件，不写内联事件、外链资源或嵌套 iframe。每个源文件最多 512 KiB。
- `data` 是该区块的 JSON 值，文件版最大 8 MiB。以数据值传入实验输出，禁止把日志、用户文本或数据拼成代码。动态文本用 `textContent` 赋值。
- `height` 为 160–1600 的整数像素，默认 360。`width`、`source`、`caption` 沿用通用区块协议。`echarts:true` 才把内置 ECharts 加载到该组件。
- 更新同一 `id` 时提交完整区块。源码和数据会打包进对应版本；移动原始文件不影响已经发布的网页。网页的 `{ }` 按钮可查看脚本、结构、样式、数据与完整配置。

## 组件接口

全局对象 `board` 在脚本运行前已就绪。组件只获得当前区块的数据，不会自动获得其他实验记录。

| 接口 | 用法 |
|---|---|
| `board.root` | 组件的根元素，默认宽高为 iframe 的 100%。 |
| `board.data`、`board.id`、`board.title` | 当前数据副本、区块 ID 和标题。 |
| `board.echarts` | 设置 `echarts:true` 后可用。可以用函数做 tooltip、视觉编码或 `renderItem`。 |
| `board.onResize((w,h) => …)` | 首次布局及尺寸变化时回调，返回取消监听函数。Canvas 按设备像素比绘制，ECharts 调用 `chart.resize()`。 |
| `board.setHeight(px)` | 调整 iframe 高度，限制为 160–1600 px。避免在每次 resize 回调中无条件增高。 |
| `board.emit(name, payload, {retain:true})` | 向同一 `channel` 的其他已就绪组件发送 JSON。第三个参数可省略，默认不保留。 |
| `board.on(name, (payload, fromId) => …)` | 订阅事件，返回取消订阅函数。回调不要把收到的事件原样广播回去。 |

### 联动示例

两张图指定相同的 `channel`，例如 `sweep`。图 A 在用户点击时发送候选编号；图 B 用自己的数据查询该编号并更新显示。`retain:true` 适用于筛选条件等持续状态，较慢启动或重置后的接收组件也能获得最新值。一次性指令无需保留。

```js
// A：echarts:true；data 为 [{id, ms, score}, ...]
const chart = board.echarts.init(board.root);
chart.setOption({
  xAxis: {type:'value', name:'ms'}, yAxis: {type:'value', scale:true},
  series: [{type:'scatter', data:board.data.map(r => [r.ms,r.score])}]
});
chart.on('click', p => board.emit('select', board.data[p.dataIndex].id, {retain:true}));
board.onResize(() => chart.resize());
```

```js
// B：data 为 [{id, description}, ...]
board.root.textContent = '点击散点查看对应实验';
board.on('select', id => {
  const row = board.data.find(r => r.id === id);
  board.root.textContent = row ? row.description : '当前版本没有该实验';
});
```

事件名限 1–64 个英文字母、数字、点、下划线、冒号或连字符；每条 JSON 最多 16384 个字符，每组件每秒最多转发 120 条。每个通道至多暂存 16 个事件名的最新值。只发送索引或小型筛选条件，完整数据留在接收方。切换视图、历史版本和刷新页面均会重新初始化；原位放大保留选择。导出网页保存源代码和实验版本，不保存临时交互状态。

## 可复制的完整示例

```sh
py -X utf8 "<skill>/scripts/demo_components.py" reports/interactive-demo
```

打开 `reports/interactive-demo/index.html`。示例用模拟数据串联 [Canvas 预算筛选](../assets/explorer/frontier.js)、[SVG 候选排名](../assets/explorer/rank.js) 和 [ECharts 复验曲线](../assets/explorer/curves.js)。数据生成、`files` 映射和三次提交见 [demo_components.py](../scripts/demo_components.py)。

## 边界与检查

- Python 只校验并打包。每个组件运行在仅有 `allow-scripts` 权限的 iframe 中。主文档限制脚本哈希；子页额外禁用常规网络连接、表单提交、Worker 等。组件间只使用框架提供的通道事件。没有远程依赖、主页面 API 或磁盘写入接口。
- 这是浏览器内的隔离措施，无法提供不可信代码的完整安全保证，也没有独立 CPU 或内存配额。避免无限循环或大规模计算。不要运行来源不明的脚本，不要打包敏感信息。接收方应知道页面含主动执行的代码。
- 交付前确认初始状态、关键交互、数据为空、窄屏和放大后布局。报错可在卡片中查看并重试，修改后用新事件更新同一 ID。内置图可直接下载 PNG，任意自定义 DOM 没有统一的 PNG 导出按钮。需要静态版本时另附图片。
