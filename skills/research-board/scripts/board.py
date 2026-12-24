"""Publish incremental, portable experiment reports. Python 3.10+, standard library only."""
from __future__ import annotations

import argparse
import base64
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import sys
import tempfile

from schema import check, embed_assets, validate

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
LIMIT = 32 * 1024**2


def dump(obj):
    return json.dumps(obj, allow_nan=False, ensure_ascii=False, separators=(',', ':'))


def unique_keys(pairs):
    obj = dict(pairs)
    check(len(obj) == len(pairs), 'JSON 中有重复字段')
    return obj


def parse(raw):
    check(len(raw) <= LIMIT, '报告数据超过 32 MiB，请减少采样或拆分实验')
    return json.loads(raw.decode('utf-8-sig'), object_pairs_hook=unique_keys)


def load(folder):
    data = parse((folder / 'board.json').read_bytes())
    check(isinstance(data, dict) and data.get('version') == 1 and
          isinstance(data.get('updates'), list) and data['updates'], '需要 v1 board.json')
    for i, rec in enumerate(data['updates']):
        check(isinstance(rec, dict) and set(rec) == {'at', 'patch'} and isinstance(rec['at'], str),
              f'第 {i+1} 条记录损坏')
        datetime.fromisoformat(rec['at'])
        validate(rec['patch'], first=(i == 0))
    return data


def iter_components(data):
    for rec in data['updates']:
        for block in rec['patch'].get('blocks', []):
            if block['type'] == 'component':
                yield block


def summary(data):
    state, blocks = {'status': 'running'}, {}
    for rec in data['updates']:
        patch = rec['patch']
        for field in ('title', 'agent', 'label', 'status', 'progress'):
            if field in patch:
                state[field] = patch[field]
        if 'metrics' in patch:
            state['metrics'] = [{k: v for k, v in m.items() if k != 'trend'} for m in patch['metrics']]
        for key in patch.get('remove', []):
            blocks.pop(key, None)
        for block in patch.get('blocks', []):
            blocks[block['id']] = {k: block[k] for k in ('id', 'type', 'title')}
    return dict(state, revision=len(data['updates']), message=patch['message'],
                has_components=any(iter_components(data)),
                detail=patch.get('detail'), next=patch.get('next'), blocks=list(blocks.values()))


def document(data, *, allow_components=False):
    def asset(name):
        return (ASSETS / name).read_text('utf-8')

    def script_hash(code):
        return "'sha256-" + base64.b64encode(hashlib.sha256(code.encode()).digest()).decode() + "'"

    lib, app = asset('echarts.min.js'), asset('viewer.js')
    project_license = (ASSETS.parent / 'LICENSE').read_text('utf-8')
    third_party_licenses = (asset(n) for n in ('ECHARTS-NOTICE.txt', 'ECHARTS-LICENSE.txt', 'LICENSE-d3.txt'))
    licenses = '\n\n'.join((project_license.strip(), *third_party_licenses))
    hashes = [script_hash(lib), script_hash(app)]
    components = list(iter_components(data))
    runner = ''
    if components:
        check(allow_components, '报告历史中含可执行组件。确认代码可信后使用 --allow-components')
        runner = asset('component.js')
        hashes.append(script_hash(runner))
        # Only authorize these exact sources. No eval, wildcard, CDN, or blob script permission.
        hashes.extend(dict.fromkeys(script_hash(block['js']) for block in components))
    # Use a single substitution pass: a user label must never become a template directive.
    parts = {'HASHES': ' '.join(hashes), 'STYLE': asset('viewer.css'), 'RUNNER': runner,
             'DATA': dump(data).replace('<', r'\u003c'), 'ECHARTS': lib, 'APP': app,
             'LICENSES': licenses.replace('-->', '-- >')}
    return re.sub(r'@@([A-Z]+)@@', lambda m: parts[m[1]], asset('viewer.html')).encode('utf-8')


@contextmanager
def writer(folder):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / '.board.lock').open('a+b') as f:
        if os.name == 'nt':
            import msvcrt
            if not f.tell():
                f.write(b'0')
                f.flush()
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX)
        yield  # The OS releases the lock on close, including on exceptions.


def atomic(path, content):
    f = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    tmp = Path(f.name)
    try:
        with f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def publish(folder, patch, *, assets=None, allow_components=False):
    """Append one milestone and refresh index.html. Stable keys make retries safe."""
    folder = Path(folder).resolve()
    patch = parse(dump(patch).encode('utf-8'))
    embed_assets(patch, assets, parse)
    validate(patch)
    with writer(folder):
        metadata, page = folder / 'board.json', folder / 'index.html'
        if metadata.exists():
            data = load(folder)
        else:
            check(not page.exists(), '已有 index.html，缺少 board.json；请使用独立输出目录')
            validate(patch, first=True)
            data = {'version': 1, 'updates': []}
        updates = data['updates']
        previous = next((r for r in updates if 'key' in patch and r['patch'].get('key') == patch['key']), None)
        if previous:
            check(json.dumps(previous['patch'], sort_keys=True) == json.dumps(patch, sort_keys=True),
                  '同一个 key 已用于不同内容；请改用新 key')
        else:
            updates.append({'at': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'patch': patch})
        raw = (dump(data) + '\n').encode('utf-8')
        check(len(raw) <= LIMIT, '报告历史超过 32 MiB，请减少采样或拆分实验')
        html = document(data, allow_components=allow_components)
        if not previous:
            atomic(metadata, raw)  # Canonical journal. The HTML can be rebuilt with render.
        if not previous or not page.exists() or page.is_symlink() or page.read_bytes() != html:
            atomic(page, html)
        return dict(summary(data), html=str(page), appended=not previous)


def render(folder, *, allow_components=False):
    folder = Path(folder).resolve()
    with writer(folder):
        data = load(folder)
        atomic(folder / 'index.html', document(data, allow_components=allow_components))
        return dict(summary(data), html=str(folder / 'index.html'))


def make_server(folder, port=8765):
    """Only expose the generated page and its version, never a directory tree."""
    page = Path(folder).resolve() / 'index.html'
    check(page.is_file() and not page.is_symlink(), '请先 update 或 render 生成报告')

    class Viewer(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.headers.get('Host') not in {f'127.0.0.1:{self.server.server_port}',
                                                 f'localhost:{self.server.server_port}'}:
                return self.send_error(403)
            route = self.path.split('?')[0]
            if route not in ('/', '/index.html', '/version') or page.is_symlink():
                return self.send_error(404)
            try:
                with page.open('rb') as fp:
                    # The page and polling version always describe the same open file.
                    stamp = str(os.fstat(fp.fileno()).st_mtime_ns).encode()
                    if route == '/version':
                        raw, mime = stamp, 'text/plain'
                    else:
                        raw = fp.read().replace(b'name="board-version" content=""',
                                                b'name="board-version" content="' + stamp + b'"', 1)
                        mime = 'text/html'
            except OSError:
                return self.send_error(503)
            self.send_response(200)
            self.send_header('Content-Type', mime + '; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def log_message(self, *args):
            pass

    return ThreadingHTTPServer(('127.0.0.1', port), Viewer)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest='cmd')
    for name, desc in [('update', '提交 JSON；首次自动创建报告'), ('inspect', '读取当前状态和区块 ID'),
                       ('render', '从 board.json 重建单文件网页'), ('serve', '只读实时预览，Ctrl+C 停止')]:
        sub = commands.add_parser(name, help=desc)
        sub.add_argument('folder', type=Path, help='独立报告输出目录')
        if name in ('update', 'render'):
            sub.add_argument('--allow-components', action='store_true',
                             help='允许为可信报告打包隔离运行的 JavaScript 组件（含历史版本）')
        if name == 'update':
            sub.add_argument('patch', nargs='?', default='-', help='UTF-8 JSON 文件，默认从标准输入读取')
            sub.add_argument('--assets', type=Path, help='允许读取的图片和组件文件根目录')
        if name == 'serve':
            sub.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    try:
        if args.cmd == 'update':
            raw = sys.stdin.buffer.read(LIMIT + 1) if args.patch == '-' else Path(args.patch).read_bytes()
            result = publish(args.folder, parse(raw), assets=args.assets, allow_components=args.allow_components)
        elif args.cmd == 'inspect':
            result = summary(load(args.folder))
        elif args.cmd == 'render':
            result = render(args.folder, allow_components=args.allow_components)
        else:
            with make_server(args.folder, args.port) as server:
                print(f'http://127.0.0.1:{server.server_port}/  (Ctrl+C 停止)', flush=True)
                server.serve_forever()
            return 0
        print(dump(result))
        return 0
    except (OSError, ValueError, OverflowError, RecursionError) as exc:
        print(dump({'error': str(exc)}), file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 0


if __name__ == '__main__':
    sys.exit(main())
