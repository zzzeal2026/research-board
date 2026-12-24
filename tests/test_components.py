import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills/research-board/scripts'))
import board


class ComponentTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / 'report'
        self.block = dict(type='component', id='custom', title='交互', js='board.root.textContent=board.data;')
        self.patch = dict(title='L3', message='测试', blocks=[self.block])

    def test_opt_in_including_history(self):
        with self.assertRaisesRegex(ValueError, 'allow-components'):
            board.publish(self.out, self.patch)
        self.assertFalse((self.out / 'board.json').exists())
        board.publish(self.out, self.patch, allow_components=True)
        result = board.publish(self.out, {'message':'隐藏','remove':['custom']}, allow_components=True)
        self.assertTrue(result['has_components'])
        self.assertFalse(result['blocks'])
        before = (self.out / 'board.json').read_bytes()
        with self.assertRaisesRegex(ValueError, 'allow-components'):
            board.publish(self.out, {'message':'进展'})
        with self.assertRaisesRegex(ValueError, 'allow-components'):
            board.render(self.out)
        self.assertEqual((self.out / 'board.json').read_bytes(), before)
        board.render(self.out, allow_components=True)

    def test_scoped_files_embedded_once(self):
        assets = self.root / 'assets'
        assets.mkdir()
        for name, contents in [('app.js',self.block['js']),('app.html','<b>测试</b>'),
                               ('app.css','b{color:red}'),('rows.json','[1,2,3]')]:
            (assets / name).write_text(contents,'utf-8-sig')
        self.block.pop('js')
        self.block['files'] = dict(js='app.js',html='app.html',css='app.css',data='rows.json')
        with self.assertRaises(ValueError):
            board.publish(self.out,self.patch,allow_components=True)
        board.publish(self.out,self.patch,assets=assets,allow_components=True)
        record = board.load(self.out)['updates'][0]['patch']['blocks'][0]
        self.assertNotIn('files',record)
        self.assertEqual(record['data'],[1,2,3])
        self.assertEqual(record['html'],'<b>测试</b>')
        (assets / 'app.js').unlink()
        page = (self.out / 'index.html').read_bytes()
        board.render(self.out,allow_components=True)
        self.assertEqual(page,(self.out / 'index.html').read_bytes())

    def test_invalid_components_and_files(self):
        (self.root / 'items.json').write_text('{"n":1,"n":2}','utf-8')
        for patch in [dict(js=''),dict(js='x'*524289),dict(height=100),dict(height=1601),
                      dict(height=True),dict(channel='bad id'),dict(css=5),dict(echarts=1),
                      dict(html='<script>alert(1)</script>'),dict(html='<a onclick="test()">'),
                      dict(files={'foo':'x'}),dict(files={'js':'abc.js'}),
                      dict(files={'css':'../x.css'}),dict(files={'css':'items.json'}),
                      dict(files={'data':'items.json'}),dict(files={'html':str(self.root/'a.html')})]:
            data = dict(self.patch,blocks=[dict(self.block,**patch)])
            with self.subTest(patch=list(patch.keys())), self.assertRaises(ValueError):
                board.publish(self.out,data,assets=self.root,allow_components=True)
        self.assertFalse((self.out / 'index.html').exists())

    def test_html_has_no_executable_component_in_top_document(self):
        self.block['js'] = 'board.root.textContent="</script><script>top.unexpected=true</script>";'
        self.block['data'] = '<img src="unexpected">'
        board.publish(self.out,self.patch,allow_components=True)
        html = (self.out / 'index.html').read_text('utf-8')
        self.assertNotIn(self.block['js'],html)
        self.assertNotIn(self.block['data'],html)
        self.assertNotIn("'unsafe-eval'",html)
        policy = html.split('Content-Security-Policy" content="',1)[1].split('"',1)[0]
        scripts = policy.split('script-src ',1)[1].split(';')[0].split()
        self.assertTrue(all(s.startswith("'sha256-") for s in scripts))

    def test_cli_does_not_run_scripts(self):
        f = self.root / 'bad.json'
        self.block['js'] = 'throw Error("browser-only")'
        f.write_text(json.dumps(self.patch),'utf-8')
        args = [sys.executable, '-X','utf8','-S',str(ROOT/'skills/research-board/scripts/board.py'),
                'update',str(self.out),str(f)]
        reject = subprocess.run(args, capture_output=True, encoding='utf-8')
        self.assertEqual(reject.returncode,2)
        self.assertIn('allow-components', reject.stderr)
        result = subprocess.check_output(args+['--allow-components'])
        self.assertTrue(json.loads(result)['has_components'])


if __name__ == '__main__':
    unittest.main()
