const {root, data, echarts, on, onResize}=board;
const chart=echarts.init(root.querySelector('#plot'),null,{renderer:'canvas'});
const colors=['#6556e7','#0fa588','#f3a348'];
on('selection',({id})=>{
  chart.clear();
  root.querySelector('#run').textContent=id || '';
  const summary=root.querySelector('#summary');
  if(!id || !data[id]){summary.textContent='请选择预算内的配置';return;}
  const runs=data[id], final=runs.map(run=>run.at(-1));
  const avg=final.reduce((a,b)=>a+b,0)/runs.length;
  summary.textContent='末轮均值 '+avg.toFixed(2)+'%　极差 '+(Math.max(...final)-Math.min(...final)).toFixed(2)+' pp';
  chart.setOption({animation:false,color:colors,
    grid:{left:48,right:23,top:52,bottom:32},
    legend:{left:4,top:5,itemWidth:17,itemHeight:8,itemGap:14,textStyle:{color:'#626e87',fontSize:12}},
    tooltip:{trigger:'axis',confine:true,renderMode:'richText',formatter:items=>['第 '+items[0].axisValue+' 轮', ...items.map(p=>p.seriesName+'　'+Number(p.value).toFixed(2)+'%')].join('\n')},
    xAxis:{type:'category',data:runs[0].map((_,i)=>i),boundaryGap:false,axisTick:{show:false},axisLine:{lineStyle:{color:'#e0e5ee'}},axisLabel:{color:'#74819b',fontSize:11,interval:4}},
    yAxis:{type:'value',min:50,max:100,interval:10,axisLabel:{color:'#74819b',fontSize:11,formatter:'{value}%'},splitLine:{lineStyle:{type:'dashed',color:'#e5e8f0'}}},
    series:runs.map((values,i)=>({name:'复验 '+(i+1),type:'line',showSymbol:false,data:values,lineStyle:{width:2.2},emphasis:{focus:'series'}}))
  });
});
onResize(()=>chart.resize());
