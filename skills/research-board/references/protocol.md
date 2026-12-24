# v1 输入协议

要编写自定义 JavaScript、交互控件或跨图联动，请使用 [L3 组件接口](components.md)。下文的 JSON 限制针对声明式 `chart`；L3 脚本只在隔离组件中运行。

## 目录与命令

`update OUT [FILE|-] [--assets DIR]` 追加一次更新并重建单文件网页。`OUT/board.json` 是完整记录，`OUT/index.html` 可独立传阅。`.board.lock` 是写锁占位文件，无需分发。脚本退出 0 时标准输出为 JSON（`serve` 除外），输入或文件错误退出 2。输入在写锁内合并，HTML 写入中断后可运行 `render OUT` 恢复。`inspect OUT` 只返回当前版本、状态、最新指标与进展和区块索引。`serve OUT [--port 8765]` 仅监听 127.0.0.1，浏览器约每 2 秒检查文件版本；阅读历史、向下滚动或查看大图时只提示更新，Ctrl+C 结束服务。

所有命令都用同一个 `scripts/board.py`。也可以将 Skill 的 `scripts` 目录加到 Python 模块搜索路径后执行 `from board import publish`，调用 `publish(out_dir, patch_dict, assets=optional_path)`，无需 HTTP 服务。脚本不扫描运行目录，也不自动采集日志。

## 更新示例

下列数据为演示值。首次提交：

```json
{
  "title": "特征消融", "agent": "Ranking Agent", "label": "模拟数据",
  "key": "seed42-run1", "status": "running", "progress": {"current": 1, "total": 3, "unit": "组"},
  "message": "完成第一组对照", "detail": "验证集准确率提高 2 个百分点。单次运行不足以判断稳定性。",
  "next": "更换种子复验", "source": "run-1/metrics.json",
  "metrics": [{"label": "验证准确率", "value": 82, "unit": "%", "hint": "候选模型", "trend": [75, 79, 82]}],
  "blocks": [
    {"id":"val", "type":"line", "title":"各轮验证准确率", "unit":"%", "x":[1,2,3],
     "series":{"基线":[74,78,80],"候选":[75,79,82]}, "source":"run-1/metrics.json"},
    {"id":"timing", "type":"bar", "title":"推理耗时", "width":"half", "unit":"ms",
     "x":["基线","候选"], "series":{"P95":[22,26]}},
    {"id":"cost", "type":"scatter", "title":"延迟与准确率", "width":"half",
     "series":{"基线":[[22,80]],"候选":[[26,82]]}, "caption":"横轴为 P95 延迟（ms），纵轴为准确率（%）。"}
  ]
}
```

下一份更新：

```json
{
  "key":"seed43-blocked", "status":"blocked", "message":"复验因输入缺失而暂停",
  "detail":"第二组缺少验证集，当前报告保留第一组结果。", "next":"恢复验证集后重跑。",
  "blocks":[{"id":"checks","type":"table","title":"数据检查","columns":["种子","样本数"],"rows":[[42,1000],[43,null]]},
            {"id":"caveat","type":"note","title":"适用范围","text":"只有第一组完成评估。\n未验证跨种子稳定性。"}]
}
```

## 字段与更新语义

- `key` 可选，同一报告内唯一。重复提交相同内容不会增加版本，内容不同会报错。`key` 和区块 `id` 均为 1–96 位 ASCII 字母、数字、下划线、连字符或点，首字符不能是点。
- `message` 必填；`detail`、`next`、`source` 只描述这一次进展。时间由写入端自动记录，界面按浏览器本地时间显示。离线导入历史数据时在描述中标出原实验时间。
- `title` 首次必填；`agent`、`label`、`status`、`progress`、`metrics` 省略则沿用。`status` 初始为 `running`，也可为 `paused`、`blocked`、`done`、`failed`。`progress` 需要 `0 ≤ current ≤ total` 且 `total > 0`；设为 `null` 隐藏。`metrics` 整组替换，`[]` 清空；`trend` 需至少两个有限数值。更新阶段时一起刷新过期指标。
- `blocks` 按 id 整块替换，缺席的区块保留。`"remove":["timing"]` 表示移除指定区块（字段名为 `remove`），同次不能再提交同名区块。每块需要 `id/type/title`，可加 `caption`、`source` 和 `width`（`full` 默认，`half` 可并排）。文本按纯文本展示，`source` 是可追踪的来源标识，不会读取对应路径。
- `line/bar` 的 `x` 为类别轴，技术上等距。`series` 是序列名到数值数组的映射，每列与 `x` 等长，缺失用 `null`。`unit` 只添加纵轴后缀，不换算数值。`scatter` 直接传数值坐标对。非等距时间轴或数值轴请用自定义 `chart`。
- 报告历史上限 32 MiB。密集时间序列先聚合或保留极值后降采样，按里程碑更新，说明采样规则；原始数据放在项目中。

## 自定义图形

`chart.option` 接受本地 Apache ECharts 6.1.0 的声明式 JSON，可用热力图、箱线图、关系图、桑基图、多坐标轴、标线、缩放等。示例区块：

```json
{
  "id":"grid", "type":"chart", "title":"参数组合得分",
  "option":{
    "tooltip":{"trigger":"item"},
    "grid":{"top":12,"bottom":78,"left":65,"right":28},
    "xAxis":{"type":"category","data":["深度 4","深度 8"]},
    "yAxis":{"type":"category","data":["0.001","0.01"]},
    "visualMap":{"min":0.7,"max":0.9,"orient":"horizontal","left":"center","bottom":0},
    "series":[{"type":"heatmap","label":{"show":true},"data":[[0,0,0.72],[1,0,0.81],[0,1,0.76],[1,1,0.87]]}]
  },
  "caption":"纵轴为学习率。得分为模拟数据。"
}
```

`chart.option` 仅传 JSON，提示框使用 `richText`。不支持 JavaScript 回调、HTML、外部资源、toolbox、链接或插件。需要编程交互时选 [`component`](components.md)。需要静态图时，可用任意本地绘图库生成图片，提交 `{"id":"custom","type":"image","title":"误差分布","file":"errors.svg"}` 并追加命令参数 `--assets figures`。`file` 相对于授权根目录；也可用 `data` 直接传 base64 图片数据 URI。支持 PNG/JPEG/WebP/SVG，单张 ≤ 5 MiB。图片嵌入 HTML，SVG 仅在图片标签中显示。
