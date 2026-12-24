// Serve no third-party assets. All external test targets are blocked by the test harness as a backstop.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const scripts=path.resolve(__dirname,'../skills/research-board/scripts');
const py=process.platform==='win32'?'py':'python3';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rb-components-'));
function run(script,args,input){
  return execFileSync(py,['-S','-X','utf8',path.join(scripts,script),...args],{input,windowsHide:true,encoding:'utf-8'});
}
const file=name=>pathToFileURL(path.join(temp,name)).href;

async function explore(page){
  run('demo_components.py',[temp]);
  await page.goto(file('index.html'));
  const frames=page.frameLocator('iframe'), main=frames.nth(0), rank=frames.nth(1), curves=frames.nth(2);
  const ready=()=>page.waitForSelector('iframe[data-ready] >> nth=2');
  await ready();
  await curves.getByText('R-07',{exact:true}).waitFor();
  assert.equal(await rank.locator('svg').count(),6);
  await main.locator('#budget').press('Home');
  await curves.getByText('C-01',{exact:true}).waitFor();
  assert.equal(await rank.locator('button').count(),1);
  await main.getByText('轻量卷积',{exact:true}).click();
  await rank.locator('.empty').waitFor();
  await main.getByText('轻量卷积',{exact:true}).click();
  await main.locator('#budget').press('End');
  await rank.locator('button').nth(5).waitFor();
  const second=rank.locator('button').nth(1), target=await second.getAttribute('data-id');
  await second.click();await curves.getByText(target,{exact:true}).waitFor();
  assert.match(await main.locator('#match').innerText(),new RegExp(target));
  const first=page.locator('.block').first();
  await first.getByLabel('放大查看').click();await page.waitForSelector('.component-expanded');
  assert.equal(await main.locator('#budget').inputValue(),'110');
  await main.locator('#budget').press('Escape');await page.waitForSelector('.component-expanded',{state:'detached'});
  await curves.getByText(target,{exact:true}).waitFor();
  await page.locator('.block').nth(1).getByLabel('重置组件').click();
  await rank.locator('button[aria-pressed=true]').waitFor();
  assert.equal(await rank.locator('button[aria-pressed=true]').getAttribute('data-id'),target);
  await first.getByLabel('查看组件源码').click();
  assert.match(await page.locator('.component-code').innerText(),/getContext/);
  await page.locator('.code-tabs').getByText('数据',{exact:true}).click();
  assert.equal(JSON.parse(await page.locator('.component-code').innerText()).rows.length,36);
  await page.locator('#close').click();
  await page.locator('[data-view=history]').click();
  assert.equal(await page.locator('iframe').count(),0);
  await page.locator('.restore button').last().click();await ready();
  assert.equal(await main.locator('#root').evaluate(()=>window.board.data.rows.length),12);
  await page.locator('#latest').click();await ready();
  await page.locator('[data-view=charts]').click();await ready();
  await page.locator('#export').click();const downloaded=page.waitForEvent('download');
  await page.locator('[data-action=html]').click();await (await downloaded).saveAs(path.join(temp,'snapshot.html'));
  await page.goto(file('snapshot.html'));await ready();await curves.getByText('R-07',{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:840});
  await page.locator('iframe').nth(1).scrollIntoViewIfNeeded();
  await rank.locator('button').nth(1).click();
  await curves.getByText('R-06',{exact:true}).waitFor();
  for (const f of page.frames()) assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile overflow');
  assert.equal(await page.locator('.component-error').count(),0);
  console.log('OK: Canvas ↔ SVG ↔ ECharts, selection, empty states, reset, zoom, source, history, mobile, offline export.');
}

async function boundaries(page){
  const danger='</script><script>parent.unexpected=true</script>';
  const probe={id:'probe',type:'component',title:'probe',channel:'alpha',data:{label:danger},
    js:[
      'const flags={opaque:origin==="null"};',
      'try{void parent.document.body}catch(e){flags.dom=e.name}',
      'try{void localStorage.length}catch(e){flags.storage=e.name}',
      'board.setHeight(211);board.root.textContent=board.data.label;',
      'board.emit("selection",42,{retain:true});',
      'const image=new Image();image.onerror=()=>{flags.image=true};image.src="https://example.invalid/asset.png";',
      'fetch("https://example.invalid/blocked").catch(()=>{flags.fetch=true});',
      'window.flags=flags;'
    ].join('\r\n')};
  const listen={id:'listen',type:'component',title:'listen',channel:'alpha',js:'board.root.textContent="none";board.on("selection",v=>board.root.textContent=v)'};
  const patch={title:'安全边界',message:'本地测试',blocks:[probe,listen,{...listen,id:'unrelated',channel:'beta'},
    {id:'bad',type:'component',title:'bad',js:'throw Error("expected error")'},
    {id:'old',type:'line',title:'对照图',x:[1,2],series:{A:[.3,.5]}}]};
  run('board.py',['update',path.join(temp,'probe'),'--allow-components'],JSON.stringify(patch));
  await page.goto(file('probe/index.html'));
  await page.locator('.component-error').getByText('expected error',{exact:false}).waitFor();
  const frame=page.frameLocator('iframe').first();
  await page.waitForSelector('.plot canvas');
  assert.equal(await page.locator('iframe').first().getAttribute('sandbox'),'allow-scripts');
  await page.frameLocator('iframe').nth(1).getByText('42',{exact:true}).waitFor();
  assert.equal(await page.frameLocator('iframe').nth(2).locator('#root').innerText(),'none');
  assert.equal(await frame.locator('#root').innerText(),danger);
  assert.equal(await page.evaluate(()=>window.unexpected),undefined);
  const child=page.frames().find(f=>f!==page.mainFrame());
  await child.waitForFunction(()=>window.flags?.fetch && window.flags?.image,null,{polling:100});
  assert.deepEqual(await child.evaluate(()=>window.flags),{opaque:true,dom:'SecurityError',storage:'SecurityError',fetch:true,image:true});
  assert.equal(await page.locator('iframe').first().evaluate(f=>f.clientHeight),211);
  console.log('OK: opaque frame, blocked parent DOM/storage/network, isolated channels, crash containment, inert data, dynamic height.');
}
(async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1366,height:1000}}), outbound=[], errors=[];
    page.setDefaultTimeout(7000);
    await page.route('**/*',async route=>{
      const url=route.request().url();
      if(/^https?:/i.test(url)){outbound.push(url);return route.abort()}
      return route.continue();
    });
    page.on('pageerror',e=>errors.push(e.message));
    await explore(page);await boundaries(page);
    assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
    for (const dir of [path.join(temp,'probe'),temp]) if (fs.existsSync(dir)) {
      for(const f of ['index.html','board.json','.board.lock','snapshot.html']) fs.rmSync(path.join(dir,f),{force:true});
      fs.rmdirSync(dir);
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1});
