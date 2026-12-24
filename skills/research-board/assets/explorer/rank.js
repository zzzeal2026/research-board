const {root,data,on,emit}=board;
const models=new Map(data.map(r=>[r.id,r]));
function cell(value,cls='') {
  const n=document.createElement('span');n.textContent=value;n.className=cls;return n;
}
function bar(score, chosen){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 8');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
  for(const [width,color] of [[100,'#e6e9f3'],[score,chosen?'#6556e5':'#a29af3']]){
    const rect=document.createElementNS(ns,'rect');
    for(const [k,v] of Object.entries({width,height:8,rx:3,fill:color}))rect.setAttribute(k,v);
    svg.append(rect);
  }
  return svg;
}
on('selection',({ids,id,budget})=>{
  const focus=document.activeElement?.dataset?.id;
  const head=document.createElement('div');head.className='top';
  head.append(cell('编号'),cell('系列'),cell(''),cell('P95 延迟','right'),cell('准确率','right'));
  root.replaceChildren(head);
  if (!ids.length) {root.append(cell('当前条件下没有候选，请调高延迟上限或打开模型系列。','empty'));return;}
  const visible=ids.slice(0,6);
  if(!visible.includes(id)) visible[5]=id;
  for (const code of visible){
    const r=models.get(code),chosen=r.id===id;
    const row=document.createElement('button');row.dataset.id=code;
    row.setAttribute('aria-pressed',String(chosen));row.title='排名 '+(ids.indexOf(code)+1)+' / '+ids.length+' · 上限 '+budget+' ms';
    row.append(cell(r.id,'code'),cell(r.family),bar(r.score,chosen),cell(r.latency+' ms','right'),cell(r.score.toFixed(2)+'%','right'));
    row.onclick=()=>emit('pick',r.id);root.append(row);
    if(focus===code) row.focus({preventScroll:true});
  }
});
