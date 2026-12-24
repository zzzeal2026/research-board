const {root, data, on, emit, onResize} = board;
const q = s => root.querySelector(s);
const palette = ['#6257df', '#08a38c', '#f19a36'];
const colors = new Map([...new Set(data.rows.map(d=>d.family))].map((f,i)=>[f,palette[i%palette.length]]));
const active = new Set(colors.keys());
const canvas = q('canvas'), pen = canvas.getContext('2d'), slider = q('#budget');
slider.value = data.budget;
let rows, eligible, selected, marks = [], budget;
for (const [family, color] of colors) {
  const button = document.createElement('button'), dot = document.createElement('i');
  dot.style.background = color;
  button.append(dot, family); button.setAttribute('aria-pressed','true');
  button.onclick = () => {
    if (active.has(family)) active.delete(family); else active.add(family);
    button.setAttribute('aria-pressed', String(active.has(family)));
    update();
  };
  q('#families').append(button);
}
function update(id) {
  budget = Number(slider.value); q('#ms').textContent = budget;
  rows = data.rows.filter(m => active.has(m.family)).sort((a,b)=>a.latency-b.latency);
  eligible = rows.filter(m=>m.latency<=budget).sort((a,b)=>b.score-a.score || a.latency-b.latency);
  selected = eligible.find(m=>m.id===id) || eligible[0];
  q('#match').textContent = eligible.length+' 组可选';
  if (selected) {
    const summary = document.createElement('b');
    summary.textContent = selected.id+' · '+selected.score.toFixed(2)+'%';
    q('#match').append('　当前 ',summary);
  }
  q('#best').disabled = !selected; q('#tip').hidden = true;
  draw();
  emit('selection',{ids:eligible.map(m=>m.id),id:selected?.id || null,budget},{retain:true});
}
function draw() {
  const w=canvas.clientWidth, h=canvas.clientHeight, ratio=Math.min(3,devicePixelRatio||1);
  if (!w || !h) return;
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);pen.scale(ratio,ratio);
  const left=40,right=w-12,top=20,bottom=h-29;
  const x=v=>left+(right-left)*v/115, y=v=>bottom-(v-80)*(bottom-top)/16;
  function line(points,color,width=1,dash=[]) {
    pen.beginPath();pen.strokeStyle=color;pen.lineWidth=width;pen.setLineDash(dash);
    points.forEach(([a,b],i)=>i?pen.lineTo(a,b):pen.moveTo(a,b));pen.stroke();pen.setLineDash([]);
  }
  function label(text,a,b,align='center',color='#788199') {
    pen.font='12px system-ui';pen.textAlign=align;pen.fillStyle=color;pen.fillText(text,a,b);
  }
  pen.fillStyle='#f6f7fb';pen.fillRect(x(budget),top,right-x(budget),bottom-top);
  for (let v=80;v<=96;v+=4) {
    line([[left,y(v)],[right,y(v)]],'#dce1ed',1,[3,4]);label(v+'%',left-8,y(v)+4,'right');
  }
  for (let v=0;v<=100;v+=20) label(v+(v===100?' ms':''),x(v),bottom+20);
  line([[x(budget),top],[x(budget),bottom]],'#8680da',1.4,[5,3]);
  label(budget+' ms',Math.min(right-22,x(budget)),top-7,'center','#584cd2');
  let best=-Infinity;
  const edge=[];
  for(const m of rows) if(m.score>best){edge.push([x(m.latency),y(m.score)]);best=m.score;}
  line(edge,'#9394c4',1.4,[5,4]);
  marks=rows.map(m=>({...m,x:x(m.latency),y:y(m.score)}));
  function dot(m,selected=false) {
    const color=m.latency>budget?'#bbc2d2':colors.get(m.family);
    pen.beginPath();pen.arc(m.x,m.y,selected?6.5:4.9,0,Math.PI*2);pen.fillStyle=color;pen.fill();
    pen.strokeStyle='#fff';pen.lineWidth=1.1;pen.stroke();
    if(selected){
      pen.beginPath();pen.arc(m.x,m.y,10,0,Math.PI*2);pen.strokeStyle=color;pen.lineWidth=2;pen.stroke();
      const w=49, leftSide=m.x>right-56, px=leftSide?m.x-63:m.x+14, py=Math.max(top,m.y-33);
      pen.fillStyle='#222943';pen.beginPath();pen.roundRect(px,py,w,22,5);pen.fill();
      label(m.id,px+w/2,py+15,'center','#fff');
    }
  }
  marks.forEach(m=>dot(m));
  if(selected) dot(marks.find(m=>m.id===selected.id),true);
  if(!marks.length) label('请至少选择一种模型',(left+right)/2,h/2);
}
function closest(e){
  let best, radius=13;
  for(const mark of marks){const d=Math.hypot(e.offsetX-mark.x,e.offsetY-mark.y);if(d<radius){radius=d;best=mark;}}
  return best;
}
canvas.onpointermove=e=>{
  const m=closest(e),tip=q('#tip');tip.hidden=!m;
  canvas.style.cursor=m && m.latency<=budget?'pointer':'default';
  if(!m) return;
  tip.textContent=m.id+' · '+m.family+'\n'+m.latency+' ms　'+m.score.toFixed(2)+'%'+(m.latency>budget?'\n超出当前预算':'');
  tip.style.left=Math.max(0,Math.min(canvas.clientWidth-tip.offsetWidth,m.x+13))+'px';
  tip.style.top=Math.max(0,m.y-tip.offsetHeight-9)+'px';
};
canvas.onpointerleave=()=>q('#tip').hidden=true;
canvas.onclick=e=>{const m=closest(e);if(m && m.latency<=budget) update(m.id);};
slider.oninput=()=>update();q('#best').onclick=()=>update();
on('pick',id=>update(id));onResize(draw);update();
