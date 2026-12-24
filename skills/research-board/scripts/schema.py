"""Validate the reporting format without evaluating any user-supplied code in Python."""
from __future__ import annotations

import base64
import math
import re
from pathlib import Path

STATUSES = ('running', 'paused', 'blocked', 'done', 'failed')
MEDIA = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
         '.webp': 'image/webp', '.svg': 'image/svg+xml'}
BLOCK_FIELDS = {
    'line': 'x series unit', 'bar': 'x series unit', 'scatter': 'series unit',
    'chart': 'option', 'table': 'columns rows', 'note': 'text', 'image': 'data',
    'component': 'html css js data height channel echarts',
}
# JSON-only ECharts: disable HTML tooltips, link actions, DOM hooks and the toolbox.
DISALLOWED = {'__proto__', 'prototype', 'constructor', 'toolbox', 'link', 'sublink',
              'extraCssText', 'appendTo', 'appendToBody', 'renderItem', 'valueFormatter'}


def check(ok, why):
    if not ok:
        raise ValueError(why)


def fields(obj, allowed, required='', where='update'):
    check(isinstance(obj, dict), f'{where} 必须为对象')
    extra = set(obj).difference(allowed.split())
    missing = set(required.split()).difference(obj)
    check(not extra, f'{where} 有未知字段：{sorted(extra)}')
    check(not missing, f'{where} 缺少字段：{sorted(missing)}')


def text(s, field):
    check(isinstance(s, str) and s.strip(), f'{field} 必须为非空字符串')


def number(n):
    return type(n) in (int, float) and math.isfinite(n) and abs(n) <= 2**53 - 1


def cell(v):
    return v is None or isinstance(v, (str, bool)) or number(v)


def identifier(s):
    check(isinstance(s, str) and re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9._-]{0,95}', s),
          'id/key 需为 1–96 位字母、数字、点、下划线或连字符，不能以点开头')


def check_option(value):
    if isinstance(value, dict):
        for k, v in value.items():
            check(k not in DISALLOWED and not k.lower().startswith('on'), f'不支持 option.{k}')
            if k == 'renderMode':
                check(v == 'richText', 'tooltip.renderMode 只允许 richText')
            check_option(v)
    elif isinstance(value, list):
        for item in value:
            check_option(item)
    elif isinstance(value, str):
        check(not value.lstrip().lower().startswith(('http:', 'https:', '//', 'javascript:', 'file:', 'image://http')),
              '图表不可引用外部资源')
    else:
        check(cell(value), 'option 中有无效数值')


def asset_file(root, name, suffixes, limit):
    check(root is not None, '引用本地文件需指定 --assets 根目录')
    text(name, '文件名')
    root = Path(root).resolve(strict=True)
    relative = Path(name)
    check(not relative.anchor and '..' not in relative.parts, '请输入授权目录内的相对路径')
    path = (root / relative).resolve(strict=True)
    check(path.is_relative_to(root) and path.is_file(), '文件越界或不存在')
    check(path.suffix.lower() in suffixes, f'文件类型不匹配：{name}')
    check(path.stat().st_size <= limit, f'文件过大：{name}，上限 {limit} 字节')
    return path


COMPONENT_FILES = {'js': '.js', 'html': '.html', 'css': '.css', 'data': '.json'}
CODE_LIMIT = 512 * 1024


def embed_assets(patch, asset_root, parse_json):
    """Resolve file references once. Stored revisions never depend on loose assets."""
    if not isinstance(patch, dict) or not isinstance(patch.get('blocks'), list):
        return
    for b in patch['blocks']:
        if not isinstance(b, dict):
            continue
        if b.get('type') == 'component' and 'files' in b:
            files = b.pop('files')
            fields(files, ' '.join(COMPONENT_FILES), where='component.files')
            for field, name in files.items():
                check(field not in b, f'不能同时提供 {field} 和 files.{field}')
                limit = 8 * 1024**2 if field == 'data' else CODE_LIMIT
                path = asset_file(asset_root, name, (COMPONENT_FILES[field],), limit)
                b[field] = parse_json(path.read_bytes()) if field == 'data' else path.read_text('utf-8-sig')
        if b.get('type') == 'image' and 'file' in b:
            check('data' not in b, 'file 和 data 只能选一个')
            path = asset_file(asset_root, b.pop('file'), MEDIA, 5 * 1024**2)
            mime = MEDIA[path.suffix.lower()]
            b['data'] = f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode('ascii')


def validate_component(b):
    text(b.get('js'), 'component.js')
    for key in ('js', 'html', 'css'):
        value = b.get(key, '')
        check(isinstance(value, str) and len(value.encode('utf-8')) <= CODE_LIMIT,
              f'component.{key} 必须是 ≤ 512 KiB 的文本')
    check(type(b.get('height', 360)) is int and 160 <= b.get('height', 360) <= 1600,
          'component.height 需要 160–1600 的整数（像素）')
    check(isinstance(b.get('echarts', False), bool), 'component.echarts 必须为布尔值')
    if 'channel' in b:
        identifier(b['channel'])
    # Catch common authoring mistakes. The security boundary is the sandbox and CSP.
    check(not re.search(r'<\s*(script|iframe|frame|embed|object|base|meta|link)\b|\son\w+\s*=',
                        b.get('html', ''), re.I), 'html 仅支持片段，脚本和事件请写在 js 中')


def validate_block(b):
    check(isinstance(b, dict) and isinstance(b.get('type'), str) and b['type'] in BLOCK_FIELDS,
          f'block.type 必须为 {list(BLOCK_FIELDS)} 之一')
    kind = b['type']
    fields(b, 'id type title caption source width ' + BLOCK_FIELDS[kind], 'id type title', 'block')
    identifier(b['id'])
    for k in ('title', 'source', 'caption', 'unit'):
        if k in b:
            text(b[k], k)
    check(b.get('width', 'full') in ('half', 'full'), 'width 必须为 half 或 full')
    if kind in ('line', 'bar', 'scatter'):
        groups = b.get('series')
        check(isinstance(groups, dict) and groups, 'series 需要至少一个命名序列')
        if kind != 'scatter':
            x = b.get('x')
            check(isinstance(x, list) and x and all(isinstance(i, str) or number(i) for i in x),
                  'x 需要非空的类别数组')
        for label, values in groups.items():
            text(label, '序列名')
            check(isinstance(values, list) and values, f'{label} 需要非空数组')
            if kind == 'scatter':
                check(all(isinstance(p, list) and len(p) == 2 and all(map(number, p)) for p in values),
                      '散点坐标应为 [x, y] 数值对')
            else:
                check(len(x) == len(values) and all(v is None or number(v) for v in values),
                      f'{label} 必须与 x 等长且仅含数值或 null')
    elif kind == 'component':
        validate_component(b)
    elif kind == 'chart':
        opt = b.get('option')
        check(isinstance(opt, dict) and any(opt.get(k) for k in ('series', 'graphic', 'baseOption')),
              'chart.option 需要 series、graphic 或 baseOption')
        check_option(opt)
    elif kind == 'table':
        cols, rows = b.get('columns'), b.get('rows')
        check(isinstance(cols, list) and cols and all(isinstance(s, str) and s for s in cols),
              'columns 需要列名数组')
        check(isinstance(rows, list) and all(isinstance(row, list) and len(row) == len(cols)
                                            and all(map(cell, row)) for row in rows), 'rows 列数或值无效')
    elif kind == 'note':
        text(b.get('text'), 'text')
    elif kind == 'image':
        data = b.get('data', '')
        check(isinstance(data, str) and data.startswith(tuple(f'data:{m};base64,' for m in MEDIA.values())),
              'image 需要 file 或 base64 图片 data URI')
        raw = base64.b64decode(data.split(',', 1)[1], validate=True)
        check(0 < len(raw) <= 5 * 1024**2, '图片为空或超过 5 MiB')


def validate(patch, first=False):
    fields(patch, 'key title agent label status progress metrics message detail next source blocks remove',
           'title message' if first else 'message')
    for key in ('title', 'agent', 'label', 'message', 'detail', 'next', 'source'):
        if key in patch:
            text(patch[key], key)
    if 'key' in patch:
        identifier(patch['key'])
    check(patch.get('status', 'running') in STATUSES, f'status 应为 {STATUSES} 之一')
    if patch.get('progress') is not None:
        p = patch['progress']
        fields(p, 'current total unit', 'current total', 'progress')
        check(number(p['current']) and number(p['total']) and 0 <= p['current'] <= p['total'] and p['total'] > 0,
              '需要 0 ≤ current ≤ total 且 total > 0')
        if 'unit' in p:
            text(p['unit'], 'progress.unit')
    metrics = patch.get('metrics', [])
    check(isinstance(metrics, list), 'metrics 应为数组')
    for m in metrics:
        fields(m, 'label value unit hint trend', 'label value', 'metric')
        for key in ('label', 'unit', 'hint'):
            if key in m:
                text(m[key], key)
        check(isinstance(m['value'], str) or number(m['value']), 'metric.value 需要字符串或数值')
        if 'trend' in m:
            tr = m['trend']
            check(isinstance(tr, list) and len(tr) >= 2 and all(map(number, tr)), 'trend 至少需要两个数值')
    seen = set()
    for k in ('remove', 'blocks'):
        check(isinstance(patch.get(k, []), list), f'{k} 应为数组')
        for item in patch.get(k, []):
            if k == 'blocks':
                validate_block(item)
                item = item['id']
            identifier(item)
            check(item not in seen, f'重复的区块 id：{item}')
            seen.add(item)
