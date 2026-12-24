import concurrent.futures
import http.client
import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1] / 'skills/research-board'
sys.path.insert(0, str(SKILL / 'scripts'))
import board


class ReportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folder = self.root / '独立输出'
        self.block = dict(id='dev', type='line', title='验证', x=[1, 4], series={'A': [1.0, None]})
        self.start = dict(title='独立实验', message='建立对照', key='baseline', blocks=[self.block])

    def test_portable_copy_without_site_packages(self):
        other = self.root / '拷贝的 skill'
        shutil.copytree(SKILL, other, ignore=shutil.ignore_patterns('__pycache__'))
        cmd = [sys.executable, '-S', '-X', 'utf8', str(other / 'scripts/board.py')]
        def run(*args, payload=None):
            result = subprocess.run([*cmd, *args], cwd=self.root, input=payload,
                                    capture_output=True, encoding='utf-8')
            self.assertEqual(result.returncode, 0, result.stderr)
            return json.loads(result.stdout)
        run('update', self.folder, payload=json.dumps(self.start, ensure_ascii=False))
        (self.root / 'step.json').write_text('{"message":"完成","status":"done"}', 'utf-8-sig')
        run('update', self.folder, 'step.json')
        info = run('inspect', self.folder)
        self.assertEqual((info['revision'], info['blocks'][0]['id'], info['status']), (2, 'dev', 'done'))
        html = self.folder / 'index.html'
        before = html.read_bytes()
        html.unlink()
        run('render', self.folder)
        self.assertEqual(before, html.read_bytes())

    def test_immutable_history_retry_and_removal(self):
        a = board.publish(self.folder, self.start)
        b = board.publish(self.folder, dict(reversed(self.start.items())))
        self.assertEqual(a['revision'], b['revision'])
        self.assertFalse(b['appended'])
        with self.assertRaises(ValueError):
            board.publish(self.folder, dict(self.start, message='不同的提交'))
        board.publish(self.folder, dict(message='更新曲线', blocks=[dict(self.block, title='更新')]))
        info = board.publish(self.folder, dict(message='更正', remove=['dev']))
        self.assertEqual(info['blocks'], [])
        patches = [e['patch'] for e in board.load(self.folder)['updates']]
        self.assertEqual(patches[0], self.start)
        self.assertEqual(patches[1]['blocks'][0]['title'], '更新')
        self.assertEqual(len(patches), 3)

    def test_invalid_data_keeps_last_good_page(self):
        page = Path(board.publish(self.folder, self.start)['html'])
        before = page.read_bytes()
        for patch in [dict(blocks=[dict(self.block, x=[1])]), dict(progress={'current':3,'total':2}),
                      dict(blocks=[self.block, self.block]), dict(blocks=[self.block],remove=['dev']),
                      dict(metrics=[{'label':'', 'value':1}]), dict(stats=2),
                      dict(blocks=[dict(id='e', title='E', type='chart', option={
                          'series':[{'type':'pie'}], 'tooltip':{'renderMode':'html'}})]),
                      dict(metrics=[{'label':'M', 'value':float('nan')}])]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                board.publish(self.folder, dict(message='bad', **patch))
        self.assertEqual(len(board.load(self.folder)['updates']), 1)
        self.assertEqual(page.read_bytes(), before)
        with self.assertRaises(ValueError):
            board.parse(b'{"title":"a", "title":"b"}')

    def test_data_is_inert_and_images_are_scoped(self):
        text = '</script><script>window.x=1</script>@@APP@@'
        source = self.root / 'images'
        source.mkdir()
        svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="3"/></svg>'
        (source / 'a.svg').write_text(svg, encoding='utf-8')
        (self.root / 'no.svg').write_text(svg, encoding='utf-8')
        image = dict(type='image', id='png', title='图片', file='a.svg')
        with self.assertRaises(ValueError):
            board.publish(self.folder, dict(self.start, blocks=[image]))
        with self.assertRaises(ValueError):
            board.publish(self.folder, dict(self.start, blocks=[dict(image, file='../no.svg')]), assets=source)
        result = board.publish(self.folder, dict(self.start, blocks=[image], detail=text), assets=source)
        html = Path(result['html']).read_text('utf-8')
        self.assertNotIn(text, html)
        self.assertIn(r'\u003c/script>', html)
        self.assertIn('data:image/svg+xml;base64,', html)
        self.assertNotIn(str(source), html)
        self.assertEqual(image['file'], 'a.svg')

    def test_documented_input(self):
        examples = re.findall(r'```json\n([\s\S]*?)\n```', (SKILL / 'references/protocol.md').read_text('utf-8'))
        initial, change, heatmap = map(json.loads, examples)
        board.publish(self.folder, initial)
        board.publish(self.folder, change)
        state = board.publish(self.folder, {'message':'参数热图','blocks':[heatmap]})
        self.assertEqual((state['revision'], len(state['blocks']), state['status']), (3, 6, 'blocked'))

    def test_concurrent_writers(self):
        board.publish(self.folder, self.start)
        def append(n):
            return board.publish(self.folder, {'message':f'完成 {n}', 'key':f'event-{n}'})
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(append, range(5)))
        data = board.load(self.folder)
        self.assertEqual(len(data['updates']),6)
        self.assertEqual(board.document(data), (self.folder / 'index.html').read_bytes())

    def test_read_only_preview(self):
        board.publish(self.folder, self.start)
        with board.make_server(self.folder, 0) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            def get(route, expected, **extra):
                conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=3)
                try:
                    conn.request('GET', route, headers=extra)
                    r = conn.getresponse()
                    self.assertEqual(r.status, expected)
                    return r.read()
                finally:
                    conn.close()
            try:
                stamp = get('/version', 200)
                self.assertIn(b'name="board-version" content="'+stamp+b'"', get('/', 200))
                get('/board.json', 404)
                get('/../other', 404)
                get('/', 403, Host='example.org')
                board.publish(self.folder, {'message':'新结果'})
                self.assertNotEqual(stamp, get('/version', 200))
            finally:
                server.shutdown()
                t.join()

    def test_does_not_overwrite_an_existing_site(self):
        self.folder.mkdir()
        page = self.folder / 'index.html'
        page.write_text('original', encoding='utf-8')
        with self.assertRaises(ValueError):
            board.publish(self.folder, self.start)
        self.assertEqual(page.read_text('utf-8'), 'original')


if __name__ == '__main__':
    unittest.main()
