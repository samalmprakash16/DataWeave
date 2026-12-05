const chartInstances = new Map();

function destroyChart(id) {
  if(chartInstances.has(id)){ chartInstances.get(id).destroy(); chartInstances.delete(id); }
}

function aggregateRows(rows, xColumn, yColumn, aggregation="Count") {
  const groups=new Map();
  rows.forEach(row=>{
    const key=String(row[xColumn]??"Unknown");
    const value=yColumn&&yColumn!=="Count"?Number(row[yColumn])||0:1;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(value);
  });
  return [...groups.entries()].map(([label,values])=>{
    let value=values.length;
    if(aggregation==="Sum")value=values.reduce((a,b)=>a+b,0);
    if(aggregation==="Average")value=values.reduce((a,b)=>a+b,0)/values.length;
    return {label,value};
  });
}

function createChart(canvasId, rows, options={}) {
  const canvas=document.getElementById(canvasId);
  if(!canvas||!window.Chart)return null;
  destroyChart(canvasId);
  const x=options.x||Object.keys(rows[0]||{})[0]||"Item";
  const y=options.y||"Count";
  const aggregation=options.aggregation||"Count";
  const type=options.type||"bar";
  const aggregated=aggregateRows(rows,x,y,aggregation);
  const theme=document.documentElement.dataset.theme;
  const text=theme==="light"?"#1E293B":"#F8FAFC";
  const chart=new Chart(canvas,{type:type==="donut"?"doughnut":type==="pie"?"pie":type==="scatter"?"scatter":type==="line"?"line":"bar",
    data:{labels:aggregated.map(item=>item.label),datasets:[{label:y==="Count"?`Count by ${x}`:`${aggregation} ${y}`,data:type==="scatter"?aggregated.map((item,index)=>({x:index,y:item.value})) : aggregated.map(item=>item.value),backgroundColor:["#6C5CE7","#F59E0B","#FBBF24","#10B981","#8B5CF6","#38BDF8"],borderColor:"#6C5CE7",borderWidth:type==="line"?2:0,borderRadius:type==="bar"?8:0,fill:type==="line"}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:["pie","doughnut"].includes(type),labels:{color:text}},tooltip:{mode:"index",intersect:false}},scales:["pie","doughnut"].includes(type)?{}:{x:{ticks:{color:text},grid:{color:"rgba(148,163,184,.10)"}},y:{ticks:{color:text},grid:{color:"rgba(148,163,184,.10)"},beginAtZero:true}}}
  });
  chartInstances.set(canvasId,chart);
  return chart;
}

function setTheme(theme) {
  if(!window.Chart)return;
  const text=theme==="light"?"#1E293B":"#F8FAFC";
  const grid=theme==="light"?"rgba(30,41,59,.12)":"rgba(148,163,184,.10)";
  Object.values(Chart.instances).forEach(chart=>{
    const labels=chart.options.plugins?.legend?.labels;
    if(labels)labels.color=text;
    Object.values(chart.options.scales||{}).forEach(scale=>{
      if(scale.ticks)scale.ticks.color=text;
      if(scale.grid)scale.grid.color=grid;
    });
    chart.update("none");
  });
}

window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{charts:{createChart,aggregateRows,destroyChart,setTheme}});
