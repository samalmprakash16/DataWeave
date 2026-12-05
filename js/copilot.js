function numericColumns(rows) {
  return rows.length?Object.keys(rows[0]).filter(key=>rows.some(row=>row[key]!==""&&row[key]!=null&&!Number.isNaN(Number(row[key])))):[];
}
function correlations(rows) {
  const columns=numericColumns(rows), result=[];
  for(let i=0;i<columns.length;i++)for(let j=i+1;j<columns.length;j++){
    const pairs=rows.map(row=>[Number(row[columns[i]]),Number(row[columns[j]])]).filter(pair=>pair.every(Number.isFinite));
    if(pairs.length<2)continue;
    const xs=pairs.map(p=>p[0]),ys=pairs.map(p=>p[1]);
    const xm=xs.reduce((a,b)=>a+b,0)/xs.length,ym=ys.reduce((a,b)=>a+b,0)/ys.length;
    const numerator=pairs.reduce((sum,[x,y])=>sum+(x-xm)*(y-ym),0);
    const denominator=Math.sqrt(pairs.reduce((sum,x)=>sum+(x-xm)**2,0)*pairs.reduce((sum,y)=>sum+(y-ym)**2,0));
    result.push({a:columns[i],b:columns[j],value:denominator?numerator/denominator:0});
  }
  return result.sort((a,b)=>Math.abs(b.value)-Math.abs(a.value));
}
function analyze(rows,persona="Individual") {
  const numeric=numericColumns(rows),cats=rows[0]?Object.keys(rows[0]).filter(key=>!numeric.includes(key)):[],corr=correlations(rows);
  const missing=rows.reduce((sum,row)=>sum+Object.values(row).filter(v=>v===""||v==null).length,0);
  const quality=Math.max(0,Math.round(100-missing/(rows.length*Math.max(Object.keys(rows[0]||{}).length,1))*100));
  const recommendations=[];
  if(corr[0])recommendations.push(`Investigate ${corr[0].a} and ${corr[0].b}: correlation is ${corr[0].value.toFixed(2)}.`);
  if(numeric[0]){
    const values=rows.map(row=>Number(row[numeric[0]])||0),min=Math.min(...values),max=Math.max(...values);
    recommendations.push(`${numeric[0]} ranges from ${min.toLocaleString()} to ${max.toLocaleString()}; compare the top and bottom segments.`);
  }
  if(missing)recommendations.push(`Resolve ${missing} missing values before treating the dashboard as executive-grade.`);
  if(persona==="Business Owner")recommendations.push("Prioritize high-margin segments and run a 30-day action plan for declining accounts.");
  else if(persona==="Teacher"||persona==="Student")recommendations.push("Segment performance by category and give targeted support to the lowest-performing groups.");
  else if(persona==="Government Official")recommendations.push("Allocate resources by the highest-impact, highest-need segments.");
  else recommendations.push("Review the strongest category drivers and validate them with a follow-up dataset.");
  return {numeric,categorical:cats,correlations:corr,missing,quality,recommendations:recommendations.slice(0,5)};
}
async function ask(question,rows,persona) {
  const insight=analyze(rows,persona);
  const key=localStorage.getItem("dataweave_api_key");
  if(key){
    try{
      const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4o-mini",messages:[{role:"system",content:`Analyze this dataset for a ${persona}.`},{role:"user",content:`${question}\nContext: ${JSON.stringify(insight)}`} ]})});
      if(response.ok){const data=await response.json();return data.choices?.[0]?.message?.content||"No answer was generated."; }
    }catch(error){}
  }
  const lower=question.toLowerCase();
  if(lower.includes("trend"))return insight.correlations[0]?`The strongest relationship is ${insight.correlations[0].a} versus ${insight.correlations[0].b} (${insight.correlations[0].value.toFixed(2)}).`:"Use the dashboard trend chart to compare this data over time.";
  if(lower.includes("risk"))return `${insight.missing} missing values were detected. This data quality gap should be resolved before high-impact decisions.`;
  if(lower.includes("revenue")||lower.includes("profit"))return insight.numeric[0]?`Start by analyzing ${insight.numeric[0]} across categories and top/bottom segments.`:"No clearly numeric profit field was detected.";
  return `Your active dataset has ${rows.length} records, ${insight.numeric.length} numeric fields, and ${insight.quality}% estimated data quality. ${insight.recommendations[0]||""}`;
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{copilot:{analyze,ask,numericColumns,correlations}});
