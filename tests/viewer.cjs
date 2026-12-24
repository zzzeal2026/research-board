// Optional UI smoke test. Run after examples/demo.py with Playwright available to Node.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const dir = path.resolve(__dirname,'../out');
const url = pathToFileURL(path.join(dir,'demo/index.html')).href;
(async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:980}});
    page.setDefaultTimeout(4500);
    const errors=[], requests=[];
    page.on('pageerror',e=>{console.log('Error:',e.message); errors.push(e.message)});
    page.on('console',m=>{if(['warning','error'].includes(m.type())) console.log(m.type(),m.text().slice(0,300)); if(m.type()==='error') errors.push(m.text().slice(0,300))});
    page.on('request',r=>{if(!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url().slice(0,100))});
    await page.goto(url);
    await page.waitForTimeout(550);
    console.log(await page.locator('body').innerText().then(s=>s.slice(0,840)));
    await page.screenshot({path:path.join(dir,'desktop.png')});
    const count=async(q,n)=>assert.equal(await page.locator(q).count(),n,q);
    await count('.plot canvas',3);
    await count('.failed',0);
    const chart=page.locator('.duo .plot canvas');
    await chart.hover();await page.waitForTimeout(200);
    await page.locator('.duo [aria-label="查看数据"]').click();
    await count('dialog tbody tr',81);await page.keyboard.press('Escape');
    await page.locator('.duo [aria-label="放大查看"]').click();
    await page.waitForSelector('dialog canvas');await page.locator('#close').click();
    const getFile=async (sel)=>{
      const download=page.waitForEvent('download');await page.locator(sel).click();return await download;
    };
    assert.equal((await getFile('.duo [aria-label="下载 PNG"]')).suggestedFilename(),'accuracy.png');
    await page.locator('[data-view=history]').click();await count('.event',6);
    await page.locator('.restore button').nth(2).click();await page.waitForSelector('#back');
    assert.match(await page.locator('.progress-label').innerText(),/54 \/ 80/);
    await page.locator('#latest').click();await page.locator('[data-view=charts]').click();
    await page.waitForSelector('.plot canvas');await count('.plot canvas',3);await count('table',0);
    await page.locator('[data-view=overview]').click();
    await page.locator('#export').click();
    const html = await getFile('[data-action=html]');await html.saveAs(path.join(dir,'export.html'));
    const exported = fs.readFileSync(path.join(dir,'export.html'),'utf8');
    const skill = path.resolve(__dirname,'../skills/research-board');
    for (const file of ['LICENSE','assets/ECHARTS-LICENSE.txt','assets/ECHARTS-NOTICE.txt','assets/LICENSE-d3.txt']) {
      const license = fs.readFileSync(path.join(skill,file),'utf8').replace(/\r\n/g,'\n').trim();
      assert.ok(exported.includes(license),`HTML export retains ${file}`);
    }
    await page.goto(pathToFileURL(path.join(dir,'export.html')).href);
    await page.waitForSelector('.plot canvas');await count('.plot canvas',3);
    for (const [width,height] of [[1280,820],[768,1000],[390,880],[340,860]]) {
      await page.setViewportSize({width,height}); await page.reload();
      await page.waitForSelector('.plot canvas');await page.waitForTimeout(160);
      await page.screenshot({path:path.join(dir,width+'.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log('OK: offline charts, data, zoom, PNG, history, HTML export, four additional widths.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
