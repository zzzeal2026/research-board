(() => {
'use strict';
const $ = selector => document.querySelector(selector);
const journal = JSON.parse($('#journal').textContent), updates = journal.updates;
const stampNode = $('meta[name="board-version"]'), stamp = stampNode.content;
stampNode.content = '';
const original = '<!doctype html>\n' + document.documentElement.outerHTML;
const svgNS = 'http://www.w3.org/2000/svg';
const colors = ['#6556ea','#12ac91','#fa9745','#4888eb','#d2578a','#7890ab','#9c69e1'];
const statuses = {running:'进行中',paused:'已暂停',blocked:'受阻',done:'已完成',failed:'失败'};
const icons = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  graph:'M3 3v18h18M6 15l5-6 4 3 6-8',
  time:'M3 12a9 9 0 1 0 2.7-6.4L3 8m0-5v5h5m4-1v5l3 2',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  down:'M6 9l6 6 6-6', right:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6 6 18',
  file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h5',
  braces:'M9 3H7a2 2 0 0 0-2 2v5l-2 2 2 2v5a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v5l2 2-2 2v5a2 2 0 0 1-2 2h-2',
  printer:'M6 9V3h12v6M6 17H3v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7h-3M6 14h12v7H6zM17 11h1',
  bot:'M12 8V4H9M4 11a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 13v3m20-3v3M9 13v2m6-2v2',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  label:'M3 3h9l9 9-9 9-9-9zM8 8h.01',
  done:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  pulse:'M2 12h5l3-9 4 18 3-9h5',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  table:'M3 5h18v14H3zM3 10h18M3 15h18M10 10v9',
  db:'M4 6a8 3 0 1 1 16 0 8 3 0 1 1-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
};
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function svg(tag, attrs) {
  const n = document.createElementNS(svgNS, tag);
  for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  return n;
}
function icon(name, size=17) {
  const n = svg('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
  n.append(svg('path',{d:icons[name]})); return n;
}
function button(cls, label, fn, ico, show=true) {
  const b = el('button',cls); b.onclick = fn;
  if (ico) b.append(icon(ico));
  if (show) b.append(label);
  else { b.title = label; b.setAttribute('aria-label',label); }
  return b;
}
document.querySelectorAll('[data-icon]').forEach(n => n.replaceWith(icon(n.dataset.icon)));
const pad = v => String(v).padStart(2,'0');
function dateTime(at, full=false) {
  const d = new Date(at), ymd = d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
  return full ? ymd + ' ' + hm + ':' + pad(d.getSeconds()) : hm;
}
function snapshot(index) {
  const blocks = new Map(), state = {status:'running',metrics:[]};
  for (const {patch} of updates.slice(0,index+1)) {
    for (const key of ['title','agent','label','progress','status','metrics']) {
      if (Object.hasOwn(patch,key)) state[key] = patch[key];
    }
    for (const id of patch.remove || []) blocks.delete(id);
    for (const block of patch.blocks || []) blocks.set(block.id,block);
  }
  return {...state, blocks:[...blocks.values()], at:updates[index].at};
}
function spark(data, i) {
  const canvas = svg('svg',{viewBox:'0 0 120 48',class:'spark','aria-hidden':'true',preserveAspectRatio:'none'});
  const color = colors[i%colors.length];
  let lo = Infinity, hi = -Infinity;
  for (const v of data) { lo=Math.min(lo,v);hi=Math.max(hi,v); }
  const points = data.map((v,n) => (n*118/(data.length-1)+1).toFixed(2)+','+(hi===lo ? 23 : 41-(v-lo)*35/(hi-lo)).toFixed(2));
  const g = svg('linearGradient',{id:'fill'+i,x1:'0',x2:'0',y1:'0',y2:'1'});
  g.append(svg('stop',{offset:'0%','stop-color':color,'stop-opacity':.21}),svg('stop',{offset:'100%','stop-color':color,'stop-opacity':0}));
  const d = 'M'+points.join(' L');
  canvas.append(g,svg('path',{d:d+'L119,48 L1,48 Z',fill:'url(#fill'+i+')'}),svg('path',{d,fill:'none',stroke:color,'stroke-width':2.1,'stroke-linejoin':'round','stroke-linecap':'round'}));
  return canvas;
}
function metrics(data) {
  const panel=el('section','metrics');
  data.forEach((m,i) => {
    const cell=el('div','metric'), main=el('div'), value=el('div','value',m.value);
    if (m.unit) value.append(el('span','unit',m.unit));
    main.append(el('div','metric-top',m.label),value);
    if (m.hint) main.append(el('small','',m.hint));
    cell.append(main); if (m.trend) cell.append(spark(m.trend,i)); panel.append(cell);
  });
  return panel;
}
function heading(s) {
  const row=el('div','heading'),main=el('div'),title=el('div','headline'),meta=el('div','meta');
  const status=el('span','status '+s.status,statuses[s.status]);
  status.prepend(icon(s.status==='done'?'done':s.status==='running'?'pulse':'clock',14));
  title.append(el('h1','',s.title),status);
  for (const [k,v] of [['bot',s.agent],['clock',dateTime(s.at,true)+' 更新'],['label',s.label]]) {
    if (v) {const n = el('span','',v); n.prepend(icon(k,16)); meta.append(n);}
  }
  main.append(title,meta);row.append(main);
  if (s.progress) {
    const {current,total,unit}=s.progress;
    const progress=el('div','progress'),label=el('div','progress-label'),track=el('div','track'),bar=el('div');
    label.append('实验进度',el('strong','',current+' / '+total+(unit?' '+unit:'')));
    bar.style.width=(current*100/total)+'%';track.append(bar);progress.append(label,track);row.append(progress);
  }
  return row;
}
function source(text) {
  const node=el('div','source',text);node.prepend(icon('db',14));return node;
}
function table(columns, rows) {
  const frame=el('div','table-scroll'), table=el('table'), head=table.createTHead().insertRow(), body=table.createTBody();
  columns.forEach(c => head.append(el('th','',c)));
  for (const row of rows) {
    const line=body.insertRow();row.forEach(v => line.append(el('td','',v===null?'—':String(v))));
  }
  frame.append(table);return frame;
}
const isPlot = b => ['line','bar','scatter','chart'].includes(b.type);
const isFigure = b => isPlot(b) || b.type==='image' || b.type==='component';
function options(b, w) {
  const small=w<490;
  const base={animation:false,color:colors,textStyle:{fontFamily:'Segoe UI, Microsoft YaHei UI, sans-serif',color:'#717b92'},
    tooltip:{trigger:'item',renderMode:'richText',confine:true,backgroundColor:'#fff',borderColor:'#e1e5ee',padding:12,textStyle:{fontSize:13,color:'#363c55'}}};
  if (b.type==='chart') {
    const opt=structuredClone(b.option);
    // Rich-text tooltips are drawn on canvas; never interpret agent content as DOM.
    const mergeTooltip = obj => ({...base.tooltip,...obj,renderMode:'richText',confine:true});
    if (opt.tooltip) opt.tooltip=Array.isArray(opt.tooltip)?opt.tooltip.map(mergeTooltip):mergeTooltip(opt.tooltip);
    return {...base,...opt};
  }
  const scatter=b.type==='scatter',bar=b.type==='bar';
  const axis={axisLine:{show:false},axisTick:{show:false},axisLabel:{fontSize:small?11:12,margin:12,color:'#788197',hideOverlap:true},splitLine:{lineStyle:{color:'#e6e9f1',type:'dashed'}}};
  const series=Object.entries(b.series).map(([name,data],i)=>({name,type:b.type,data,
    symbol:'circle',symbolSize:scatter?7:6,showSymbol:!bar && !scatter && data.length<=14,
    itemStyle:bar?{borderRadius:[5,5,0,0]}:scatter?{opacity:.8}:{},barMaxWidth:42,
    lineStyle:{width:small?2:2.6,join:'round',cap:'round'},emphasis:{focus:'series'},
    z:10+Object.keys(b.series).length-i}));
  return {...base,series,tooltip:{...base.tooltip,trigger:scatter?'item':'axis',axisPointer:{lineStyle:{color:'#949cb1',type:'dashed'}}},
    legend:{show:true,type:'scroll',top:3,left:small?3:8,right:4,itemGap:small?12:23,itemWidth:small?14:19,itemHeight:8,
      textStyle:{fontSize:small?11:13,color:'#545d73'},pageIconSize:11},
    grid:{top:55,bottom:31,left:small?6:12,right:small?13:24,outerBoundsMode:'same',outerBoundsContain:'axisLabel',containLabel:true},
    xAxis:{...axis,type:scatter?'value':'category',data:scatter?undefined:b.x,boundaryGap:bar,scale:scatter,splitLine:{show:false},
      axisLine:{show:true,lineStyle:{color:'#e4e7f0'}},axisLabel:{...axis.axisLabel,showMinLabel:true,showMaxLabel:true,
        interval:scatter?undefined:Math.max(0,Math.ceil((b.x.length-1)/(small?5:10))-1)}},
    yAxis:{...axis,type:'value',scale:!bar,splitNumber:5,axisLabel:{...axis.axisLabel,formatter:v=>v+(b.unit||'')}}};
}
const live=new Map();
const observer = new ResizeObserver(entries => {
  for (const {target} of entries) {
    const chart=live.get(target);
    if (chart && target.clientWidth && target.clientHeight) chart.resize();
  }
});
// A transfer port belongs to exactly one iframe. There is no global message handler
// or command surface for reading the journal, opening URLs or modifying the host.
const components=new Map(), channelState=new Map();
function stopComponent(frame) {
  const entry=components.get(frame);
  if (!entry) return;
  components.delete(frame);
  clearTimeout(entry.timer);
  entry.port.close();
  frame.remove();
}
function childDocument(withCharts) {
  // srcdoc inherits the report's script hashes and network policy. Narrow it further.
  // Only bundled, trusted assets go into this string. Even the title travels via the port.
  const script=id=>'<script>'+$(id).textContent+'<\/script>';
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; frame-src \'none\'; font-src \'none\'; form-action \'none\'; object-src \'none\'; worker-src \'none\'; base-uri \'none\'">'+
    '<meta name="referrer" content="no-referrer"><meta http-equiv="x-dns-prefetch-control" content="off">'+
    '<style>*{box-sizing:border-box}html,body,#root{margin:0;width:100%;height:100%}body{font:14px/1.5 system-ui,Microsoft YaHei,sans-serif;color:#343b50}button,input,select{font:inherit}button{cursor:pointer}</style>'+
    '</head><body><div id="root"></div>'+(withCharts?script('#rb-echarts'):'')+script('#rb-runner')+'</body></html>';
}
function linkEvent(sender, msg) {
  if (!sender.channel || typeof msg.name!=='string' || !/^[a-zA-Z0-9_.:-]{1,64}$/.test(msg.name) ||
      typeof msg.json!=='string' || msg.json.length>16384) return;
  try { JSON.parse(msg.json); } catch { return; }
  const now=performance.now();
  if (now-sender.start>=1000) { sender.start=now; sender.count=0; }
  if (++sender.count>120) return;
  const event={kind:'event',name:msg.name,json:msg.json,from:sender.id};
  // Retained selections are replayed to newly ready or reset peers in this view.
  if (msg.retain===true) {
    if (!channelState.has(sender.channel)) channelState.set(sender.channel,new Map());
    const state=channelState.get(sender.channel);
    state.delete(msg.name);state.set(msg.name,event);
    if (state.size>16) state.delete(state.keys().next().value);
  }
  for (const peer of components.values()) {
    if (peer!==sender && peer.ready && peer.channel===sender.channel) peer.port.postMessage(event);
  }
}
function mountComponent(slot,b) {
  for (const old of slot.querySelectorAll('iframe')) stopComponent(old);
  const frame=el('iframe','component-frame'), wait=el('div','component-wait','正在加载组件…');
  frame.title=b.title;
  frame.setAttribute('sandbox','allow-scripts');
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'; fullscreen 'none'");
  frame.style.height=(b.height||360)+'px';
  const {port1:port,port2}=new MessageChannel();
  const entry={port,id:b.id,channel:b.channel,ready:false,start:performance.now(),count:0};
  components.set(frame,entry);
  function fail(text) {
    if (!components.has(frame)) return;
    stopComponent(frame);
    const box=el('div','component-error');
    box.append(el('strong','','组件运行失败'),el('p','',text),button('all','重新加载',()=>mountComponent(slot,b)));
    slot.replaceChildren(box);
  }
  entry.timer=setTimeout(()=>fail('组件未能在 10 秒内启动。请检查浏览器策略和脚本。'),10000);
  port.onmessage=({data:m})=>{
    if (!components.has(frame) || !m || typeof m!=='object') return;
    if (m.kind==='ready' && !entry.ready) {
      clearTimeout(entry.timer);entry.ready=true;wait.remove();frame.dataset.ready='true';
      for (const event of channelState.get(entry.channel)?.values() || []) {
        if (event.from!==entry.id) port.postMessage(event);
      }
    } else if (m.kind==='error' && typeof m.text==='string') fail(m.text.slice(0,480));
    else if (m.kind==='height' && Number.isInteger(m.px)) frame.style.height=Math.max(160,Math.min(1600,m.px))+'px';
    else if (m.kind==='event') linkEvent(entry,m);
    else if (m.kind==='dismiss' && expanded?.card.contains(frame)) expanded.close();
  };
  frame.addEventListener('load',()=>{
    if (!components.has(frame)) return;
    // Opaque sandbox origins require '*'. The target is this exact WindowProxy,
    // before any component code runs; the child accepts a single init from parent.
    const {id,title,channel,html,css,js,data}=b;
    frame.contentWindow.postMessage({kind:'rb:init',block:{id,title,channel,html,css,js,data}},'*',[port2]);
  },{once:true});
  frame.srcdoc=childDocument(b.echarts);
  slot.replaceChildren(frame,wait);
}
// Zoom in place: re-parenting an iframe can restart it and reset other charts.
let expanded=null;
function expandComponent(card,toggle) {
  if (expanded) { expanded.close(); return; }
  const spacer=el('div',card.className), shade=el('div','component-shade');
  spacer.style.height=card.getBoundingClientRect().height+'px';
  spacer.setAttribute('aria-hidden','true');card.before(spacer);
  function label(title,ico) {
    toggle.title=title;toggle.setAttribute('aria-label',title);toggle.replaceChildren(icon(ico));
  }
  const hidden=[];
  for (let node=card;node!==document.body;node=node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling!==node && !sibling.inert && sibling.matches('header,nav,main,footer,section,article,div')) {
        sibling.inert=true;hidden.push(sibling);
      }
    }
  }
  function close() {
    for (const node of hidden) node.inert=false;
    card.classList.remove('component-expanded');spacer.remove();shade.remove();
    label('放大查看','expand');expanded=null;toggle.focus({preventScroll:true});
  }
  expanded={card,close};shade.onclick=close;document.body.append(shade);
  card.classList.add('component-expanded');label('关闭放大','close');toggle.focus({preventScroll:true});
}
function inspectComponent(body,b) {
  const tabs=el('div','code-tabs'), pre=el('pre','component-code');
  const parts=[['JavaScript',b.js],['HTML',b.html],['CSS',b.css],['数据',JSON.stringify(b.data,null,2)],['完整配置',JSON.stringify(b,null,2)]];
  for (const [name,source] of parts) if (source!==undefined) {
    const tab=button('',name,()=>{
      for (const item of tabs.children) item.setAttribute('aria-pressed',String(item===tab));
      pre.textContent=source;pre.scrollTop=0;
    });
    tabs.append(tab);
  }
  body.append(tabs,pre);tabs.firstChild.click();
}
function dispose(root) {
  for (const frame of components.keys()) if (root.contains(frame)) stopComponent(frame);
  for (const [node,chart] of live) if (root.contains(node)) {
    observer.unobserve(node);live.delete(node);chart.dispose();
  }
}
function plot(host, b) {
  const node=el('div','plot');node.setAttribute('role','img');node.setAttribute('aria-label',b.title);
  host.append(node);
  requestAnimationFrame(() => {
    if (!node.isConnected || !node.clientWidth) return;
    let chart;
    try {
      chart=echarts.init(node,null,{renderer:'canvas',devicePixelRatio:Math.max(1.5,window.devicePixelRatio)});
      chart.setOption(options(b,node.clientWidth));
      live.set(node,chart);observer.observe(node);
    } catch(e) {
      if (chart) chart.dispose();
      node.classList.add('failed');node.textContent='图表配置有误：'+e.message;
    }
  });
  return node;
}
function addContent(host,b) {
  let node;
  if (isFigure(b)) {
    const frame=el('div','figure'); host.append(frame);
    if (b.type==='component') mountComponent(frame,b);
    else if (isPlot(b)) node=plot(frame,b);
    else {
      const img=el('img');img.alt=b.title;img.src=b.data;
      img.onerror=()=>frame.replaceChildren(el('p','empty','图片解码失败，请检查文件类型与内容。'));
      frame.append(img);
    }
  } else if (b.type==='table') host.append(table(b.columns,b.rows));
  else host.append(el('p','note',b.text));
  if (b.caption) host.append(el('p','caption',b.caption));
  if (b.source) host.append(source(b.source));
  return node;
}
function modal(b, inspect=false) {
  const body=$('#zoom-body');dispose(body);body.replaceChildren();
  $('#zoom-title').textContent=b.title+(inspect?(b.type==='component'?' · 组件源码':' · 数据'):'');
  $('#zoom').showModal();
  if (!inspect) addContent(body,b);
  else if (b.type==='component') inspectComponent(body,b);
  else if (['line','bar'].includes(b.type)) {
    const series=Object.values(b.series);
    body.append(table(['X',...Object.keys(b.series)],b.x.map((v,i)=>[v,...series.map(s=>s[i])])));
  } else if (b.type==='scatter') {
    body.append(table(['序列','X','Y'],Object.entries(b.series).flatMap(([name,pts])=>pts.map(p=>[name,...p]))));
  } else body.append(el('pre','',JSON.stringify(b.option,null,2)));
  if (inspect && b.source) body.append(source(b.source));
}
function download(url,name) {
  const link=el('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
}
function block(b) {
  const card=el('article','panel block '+(b.width||'full')),head=el('div','panel-head'),actions=el('div','actions');
  head.append(el('h2','',b.title),actions);card.append(head);
  const node=addContent(card,b);
  if (node) {
    actions.append(button('icon',b.type==='chart'?'查看图表配置':'查看数据',()=>modal(b,true),b.type==='chart'?'braces':'table',false));
    actions.append(button('icon','下载 PNG',()=>{
      const chart=live.get(node);
      if (chart) download(chart.getDataURL({pixelRatio:2,backgroundColor:'#fff'}),b.id+'.png');
      else notify('图表尚未成功渲染');
    },'download',false));
  }
  if (b.type==='component') {
    actions.append(el('span','component-tag','交互组件'),
      button('icon','查看组件源码',()=>modal(b,true),'braces',false),
      button('icon','重置组件',()=>mountComponent(card.querySelector('.figure'),b),'time',false),
      button('icon','放大查看',e=>expandComponent(card,e.currentTarget),'expand',false));
  } else if (b.type!=='note') actions.append(button('icon','放大查看',()=>modal(b),'expand',false));
  return card;
}
function timeline(compact, end) {
  const panel=el('section','panel '+(compact?'recent':'history'));
  const head=el('div','panel-head timeline-head'),list=el('div','timeline-list'),title=el('h2','',compact?'实验进展':'全部进展');
  title.prepend(icon('pulse',19));head.append(title);
  if (compact) {
    const all=button('all','查看全部',()=>navigate('history'));all.append(icon('right',14));head.append(all);
  }
  panel.append(head,list);
  const start=compact?Math.max(0,end-3):0;
  const sameMinute = dateTime(updates[start].at,true).slice(0,16)===dateTime(updates[end].at,true).slice(0,16);
  for (let i=end;i>=start;i--) {
    const {at,patch:p}=updates[i];
    const event=el(compact?'button':'article','event');
    const line=el('div','timeline-title');
    const brief = sameMinute ? 'V'+pad(i+1) : dateTime(at,true).slice(5,16);
    const date=el('time','',compact?brief:dateTime(at,true));date.dateTime=at;date.title=dateTime(at,true);
    line.append(el('strong','',p.message),date);event.append(line);
    if (p.detail) event.append(el('p','',p.detail));
    if (p.next && (!compact || i===end)) event.append(el('p','next','下一步：'+p.next));
    if (compact) {
      event.title='查看第 '+(i+1)+' 次更新的报告';
      event.onclick=()=>i===end?navigate('history'):navigate('overview',i);
    } else {
      if (p.source) event.append(source(p.source));
      const restore=el('div','restore');
      const n=p.blocks?.length || 0;
      restore.append(el('span','','版本 '+(i+1)+(n?' · 更新 '+n+' 个区块':'')));
      const action=button('',i===updates.length-1?'查看最新报告':'回看此版本',()=>navigate('overview',i));
      action.append(icon('right',14));restore.append(action);event.append(restore);
    }
    list.append(event);
  }
  return panel;
}
let current='overview', revision=updates.length-1;
function navigate(view, index=updates.length-1) {
  expanded?.close();
  current=view;revision=index;channelState.clear();
  const s=snapshot(index), history=index<updates.length-1, figures=s.blocks.filter(isFigure);
  document.title=s.title+' · Research Board';
  $('#back').hidden=!history;$('#version').textContent='正在回看版本 '+(index+1)+' / '+updates.length+' · '+dateTime(s.at,true);
  document.querySelectorAll('[data-view]').forEach(tab=>{
    if (tab.dataset.view===view) tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
  });
  $('#fig-count').textContent=figures.length;$('#history-count').textContent=updates.length;
  $('#intro').replaceChildren(heading(s));
  const content=$('#content');dispose(content);content.replaceChildren();
  const gallery=el('div','gallery');
  if (view==='overview') {
    if (s.metrics.length) content.append(metrics(s.metrics));
    if (s.blocks.length) {
      const duo=el('div','duo');duo.append(block(s.blocks[0]),timeline(true,index));content.append(duo);
      s.blocks.slice(1).forEach(b=>gallery.append(block(b)));
    } else content.append(timeline(false,index));
  } else if (view==='charts') {
    if (!figures.length) content.append(el('div','panel empty','此版本暂无图表。'));
    figures.forEach(b=>gallery.append(block(b)));
  } else content.append(timeline(false,index));
  if (gallery.childElementCount) content.append(gallery);
  $('#footer-meta').textContent='版本 '+(index+1)+' / '+updates.length+'　·　'+figures.length+' 张图表';
  window.scrollTo(0,0);
}
function notify(msg, reload=false) {
  const snack=$('#snack');snack.hidden=false;snack.replaceChildren(msg);
  if (reload) snack.append(button('','载入更新',()=>location.reload()));
  else setTimeout(()=>{snack.hidden=true},2600);
}
function setMenu(open) {
  $('#menu').hidden=!open;$('#export').setAttribute('aria-expanded',String(open));
}
$('#export').onclick=()=>setMenu($('#menu').hidden);
$('#close').onclick=()=>$('#zoom').close();
$('#zoom').onclose=()=>{dispose($('#zoom-body'));$('#zoom-body').replaceChildren()};
$('#zoom').onclick=e=>{if (e.target===$('#zoom')) { const r=e.target.getBoundingClientRect();if (e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom) e.target.close(); }};
$('#latest').onclick=()=>navigate('overview');
document.querySelectorAll('[data-view]').forEach(tab=>tab.onclick=()=>navigate(tab.dataset.view,tab.dataset.view==='history'?updates.length-1:revision));
document.addEventListener('click',e=>{if (!e.target.closest('.export')) setMenu(false)});
document.addEventListener('keydown',e=>{if (e.key==='Escape') {
  if (!$('#zoom').open) expanded?.close();
  setMenu(false);
}});
document.querySelectorAll('[data-action]').forEach(item=>item.onclick=()=>{
  setMenu(false);
  const type=item.dataset.action;
  if (type==='print') { window.print();return; }
  const blob=new Blob([type==='json'?JSON.stringify(journal,null,2):original],{type:type==='json'?'application/json':'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  download(url,type==='json'?'board.json':'index.html');setTimeout(()=>URL.revokeObjectURL(url),5000);
});
window.addEventListener('beforeprint',()=>live.forEach(c=>c.resize()));
window.addEventListener('afterprint',()=>live.forEach(c=>c.resize()));
navigate('overview');
if (stamp && location.protocol==='http:') {
  const conn=$('#connection');conn.hidden=false;conn.textContent='实时同步';
  async function poll() {
    try {
      const response=await fetch('/version',{cache:'no-store',signal:AbortSignal.timeout(4300)});
      if (!response.ok) throw Error();
      conn.textContent='实时同步';conn.className='';
      if ((await response.text())!==stamp) {
        if (revision===updates.length-1 && current==='overview' && !$('#zoom').open && $('#menu').hidden && window.scrollY<40 && components.size===0) location.reload();
        else notify('Agent 已提交新进展',true);
        return;
      }
    } catch { conn.textContent='已断开';conn.className='off'; }
    setTimeout(poll,2000);
  }
  setTimeout(poll,2000);
}
})();
