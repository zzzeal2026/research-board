// Verify the actual CLI, localhost polling and the chart examples in the skill reference.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'), fs=require('node:fs'), os=require('node:os');
const {execFileSync,spawn}=require('node:child_process');
const skill=path.resolve(__dirname,'../skills/research-board');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'research-board-'));
const py=process.platform==='win32'?'py':'python3';
const cli=['-X','utf8',path.join(skill,'scripts/board.py')];
function update(patch, flags=[]) {
  execFileSync(py,[...cli,'update',out,'--assets',out,...flags],{input:JSON.stringify(patch)});
}
(async()=>{
  const [first,change,chart]=Array.from(fs.readFileSync(path.join(skill,'references/protocol.md'),'utf8').matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g),m=>JSON.parse(m[1]));
  const text='</script><script>window.leaked=true</script>';
  first.detail=text;update(first);
  const runtime=execFileSync(py,['-X','utf8','-c','import sys;print(sys.executable)'],{encoding:'utf8'}).trim();
  const server=spawn(runtime,[...cli,'serve',out,'--port','0'],{windowsHide:true});
  let browser;
  try {
    const address=await new Promise((resolve,reject)=>{
      server.stdout.once('data',x=>resolve(x.toString().split(' ')[0]));
      server.once('error',reject);server.once('exit',code=>reject(Error('server exited '+code)));
    });
    browser=await chromium.launch({headless:true});const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.setDefaultTimeout(8000);
    await page.goto(address);await page.waitForSelector('.plot canvas');
    assert.equal(await page.locator('.plot canvas').count(),3);
    assert.equal(await page.evaluate(()=>window.leaked),undefined);
    assert.equal(await page.locator('.event p').first().textContent(),text);
    fs.writeFileSync(path.join(out,'test.svg'),'<svg viewBox="0 0 100 40" xmlns="http://www.w3.org/2000/svg"><circle r="10" cx="50" cy="20"/></svg>');
    update({...change,blocks:[...change.blocks,chart,{id:'image',title:'SVG',type:'image',file:'test.svg'}]});
    await page.waitForSelector('.status.blocked');await page.waitForSelector('.figure img');
    await page.waitForSelector('.plot:has(canvas) >> nth=3');
    const rendered=await page.locator('.plot').evaluateAll(nodes=>nodes.map(n=>echarts.getInstanceByDom(n)?.getOption().series[0].type));
    assert.deepEqual(rendered,['line','bar','scatter','heatmap']);
    assert.ok(await page.locator('img').evaluate(el=>el.naturalWidth>0));
    assert.equal(await page.locator('.plot.failed').count(),0);
    assert.equal(await page.locator('.history .event').count(),0);
    await page.locator('[data-view=history]').click();
    update({message:'验证完成',status:'done'});
    await page.waitForSelector('#snack button');
    assert.equal(await page.locator('.history .event').count(),2);
    await page.locator('#snack button').click();await page.waitForSelector('.status.done');
    const auth=['--allow-components'];
    update({message:'编程组件',blocks:[{id:'live',type:'component',title:'预览',
      js:'board.root.innerHTML="<input value=before>";'}]},auth);
    await page.waitForSelector('iframe[data-ready]');
    const input=page.frameLocator('iframe').locator('input');
    await page.locator('iframe').scrollIntoViewIfNeeded();
    await input.fill('unsaved');
    await page.evaluate(()=>window.scrollTo(0,0));
    update({message:'保留用户选择',status:'paused'},auth);
    await page.waitForSelector('#snack button');
    assert.equal(await input.inputValue(),'unsaved');
    await page.locator('#snack button').click();await page.waitForSelector('.status.paused');
    assert.equal(await input.inputValue(),'before');
    assert.deepEqual(errors,[]);
    console.log('OK: live refresh, history reading mode, inert text, custom heatmap, line/bar/scatter, SVG and opt-in refresh for active components.');
  } finally {
    if(browser) await browser.close();
    // Terminate the test server, then remove only this test's known generated files.
    if(server.exitCode===null) await new Promise(resolve=>{server.once('exit',resolve);server.kill()});
    for(const f of ['index.html','.board.lock','board.json','test.svg'])fs.rmSync(path.join(out,f),{force:true});
    fs.rmdirSync(out);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
