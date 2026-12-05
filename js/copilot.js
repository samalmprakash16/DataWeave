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
function isPresent(value){
  return value!==null&&value!==undefined&&String(value).trim()!=="";
}
function normalizeFieldName(value){
  return String(value??"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function getRowsAndColumns(rows,declaredColumns=[]){
  const records=Array.isArray(rows)?rows.filter(row=>row&&typeof row==="object"&&!Array.isArray(row)):[];
  const columns=[...new Set([
    ...(Array.isArray(declaredColumns)?declaredColumns:[]).map(column=>String(column)),
    ...records.flatMap(row=>Object.keys(row))
  ])];
  return {records,columns};
}
function classifyDataset(rows,declaredColumns=[]){
  const {records,columns}=getRowsAndColumns(rows,declaredColumns);
  const scores={sales:0,inventory:0,customers:0};
  for(const column of columns){
    const name=normalizeFieldName(column);
    if(/\b(sales|revenue|order|transaction|invoice|purchase|payment|profit)\b/.test(name))scores.sales+=3;
    else if(/\b(discount|subtotal|amount|price|total)\b/.test(name))scores.sales+=2;
    if(/\b(inventory|stock|sku|product|warehouse|reorder|supplier)\b/.test(name))scores.inventory+=3;
    if(/\b(customer|client|contact|email|phone|address|first name|last name|loyalty)\b/.test(name))scores.customers+=2;
    if(/\b(quantity|qty|units|available)\b/.test(name)){scores.inventory+=1;scores.sales+=1;}
    const values=records.slice(0,1000).map(row=>row[column]).filter(isPresent).map(value=>String(value).trim());
    if(/\bemail\b/.test(name)||values.some(value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)))scores.customers+=1;
    if(values.some(value=>/^(ord|order|txn|trans|inv|invoice)[-_ ]?[a-z0-9]{3,}$/i.test(value)))scores.sales+=1;
  }
  const key=["sales","inventory","customers"].sort((left,right)=>scores[right]-scores[left])[0];
  if(scores[key]<2)return {key:"general",label:"General Tabular Dataset"};
  const labels={sales:"Sales & Transactions",inventory:"Inventory & Products",customers:"Customer & Contact Records"};
  return {key,label:labels[key]};
}
function numericValue(value){
  if(!isPresent(value))return null;
  const text=String(value).trim();
  const normalized=text.replace(/[$€£,\s]/g,"").replace(/^\((.*)\)$/,"-$1");
  const number=Number(normalized);
  return Number.isFinite(number)?number:null;
}
function formatNumber(value){
  return Number(value).toLocaleString(undefined,{maximumFractionDigits:2});
}
function aggregateByCategory(rows,categoryColumn,metricColumn){
  const groups=new Map();
  for(const row of rows){
    const label=String(row[categoryColumn]??"").trim();
    if(!label)continue;
    const value=metricColumn?numericValue(row[metricColumn]):1;
    if(value===null)continue;
    const group=groups.get(label)||{label,value:0,count:0};
    group.value+=value;
    group.count+=1;
    groups.set(label,group);
  }
  return [...groups.values()].sort((left,right)=>right.value-left.value);
}
function buildDecisionBrief(rows,declaredColumns=[]){
  const {records,columns}=getRowsAndColumns(rows,declaredColumns);
  const classification=classifyDataset(records,columns);
  const totalCells=records.length*columns.length;
  const missingCells=records.reduce((total,row)=>total+columns.filter(column=>!isPresent(row[column])).length,0);
  const seenRows=new Set();
  let duplicateRows=0;
  if(columns.length){
    for(const row of records){
      const signature=JSON.stringify(columns.map(column=>row[column]??null));
      if(seenRows.has(signature))duplicateRows+=1;
      else seenRows.add(signature);
    }
  }
  const numericFields=columns.flatMap(column=>{
    const name=normalizeFieldName(column);
    if(/\b(id|sku|code|zip|postal|phone|date|time)\b/.test(name))return [];
    const values=records.map(row=>row[column]).filter(isPresent);
    const numbers=values.map(numericValue).filter(value=>value!==null);
    if(!numbers.length||numbers.length/values.length<.8)return [];
    const sum=numbers.reduce((total,value)=>total+value,0);
    const minimum=Math.min(...numbers),maximum=Math.max(...numbers);
    return [{name:column,count:numbers.length,mean:sum/numbers.length,min:minimum,max:maximum,sum}];
  });
  const numericNames=new Set(numericFields.map(field=>field.name));
  const textColumns=columns.filter(column=>!numericNames.has(column));
  const missingRate=totalCells?missingCells/totalCells:0;
  const profile={
    rowCount:records.length,
    columnCount:columns.length,
    totalCells,
    missingCells,
    missingRate,
    duplicateRows,
    numericFields,
    textColumns
  };
  const policies=[
    {
      title:"Completeness guard",
      description:missingCells
        ?`${missingCells.toLocaleString()} missing cell(s) (${(missingRate*100).toFixed(1)}%). Review affected fields before decisions that depend on them.`
        :"No missing cells detected. Keep the completeness check active on future imports."
    },
    {
      title:"Duplicate-row control",
      description:duplicateRows
        ?`${duplicateRows.toLocaleString()} duplicate row(s) detected. Deduplicate before totals, counts, or segment comparisons.`
        :"No exact duplicate rows detected. Continue checking uniqueness when new data is added."
    }
  ];
  const domainPolicies={
    sales:[
      {title:"Transaction reconciliation",description:"Compare transaction amounts and quantities with source totals before acting on revenue or profit."},
      {title:"Segment performance review",description:"Use available category fields to compare transaction value across customer, product, or channel segments."}
    ],
    inventory:[
      {title:"Stock-level review",description:"Review the lowest available stock or quantity values against your approved reorder thresholds."},
      {title:"Product identity check",description:"Verify product, SKU, and supplier identifiers before combining or replenishing inventory records."}
    ],
    customers:[
      {title:"Contact completeness",description:"Check email and phone coverage before outreach, and avoid treating blank contact fields as valid."},
      {title:"Customer identity control",description:"Resolve duplicate customer records before measuring retention, reach, or segment size."}
    ],
    general:[
      {title:"Field-type validation",description:"Confirm numeric and category fields have consistent types before aggregation or comparison."},
      {title:"Source-preserving review",description:"Validate unusually high or low values against the original source before taking action."}
    ]
  };
  policies.push(...domainPolicies[classification.key]);
  const decisions=[{
    priority:"INFO",
    title:"Dataset profile",
    detail:`${records.length.toLocaleString()} row(s) across ${columns.length.toLocaleString()} column(s), classified as ${classification.label}. Found ${numericFields.length} numeric and ${textColumns.length} text/category field(s).`
  }];
  if(missingCells){
    decisions.push({
      priority:missingRate>=.1?"HIGH":"REVIEW",
      title:"Address incomplete fields",
      detail:`${missingCells.toLocaleString()} of ${totalCells.toLocaleString()} cells are missing (${(missingRate*100).toFixed(1)}%). Review these fields before relying on segment-level results.`
    });
  }else{
    decisions.push({priority:"CLEAR",title:"Completeness check passed",detail:"No missing values were found in the available rows and columns."});
  }
  if(duplicateRows){
    decisions.push({priority:"HIGH",title:"Remove duplicate records",detail:`${duplicateRows.toLocaleString()} exact duplicate row(s) may inflate totals and counts. Deduplicate before reporting.`});
  }else{
    decisions.push({priority:"CLEAR",title:"No duplicate rows detected",detail:"Exact-row duplicate check found no repeated records."});
  }
  const metricPatterns={
    sales:/sales|revenue|amount|total|price|profit/,
    inventory:/stock|inventory|quantity|qty|units|available/,
    customers:/spend|value|orders|purchases|age/,
    general:null
  };
  const metric=numericFields.find(field=>metricPatterns[classification.key]?.test(normalizeFieldName(field.name)))||numericFields[0];
  const category=textColumns.find(column=>/\b(category|region|segment|channel|product|type|group)\b/.test(normalizeFieldName(column)))
    ||textColumns.find(column=>!/\b(id|sku|code|email|phone|date|time)\b/.test(normalizeFieldName(column)));
  if(classification.key==="sales"){
    const groups=metric&&category?aggregateByCategory(records,category,metric.name):[];
    decisions.push(groups.length
      ?{priority:"ACTION",title:"Review the leading transaction segment",detail:`${groups[0].label} leads ${category} by ${metric.name} at ${formatNumber(groups[0].value)}. Compare it with the next segment before reallocating effort.`}
      :metric
        ?{priority:"REVIEW",title:"Review transaction value range",detail:`${metric.name} averages ${formatNumber(metric.mean)} and ranges from ${formatNumber(metric.min)} to ${formatNumber(metric.max)}. Validate outliers against source records.`}
        :{priority:"REVIEW",title:"Add a numeric transaction measure",detail:"No consistent numeric sales measure was detected. Review transaction amount, price, or quantity columns."});
  }else if(classification.key==="inventory"){
    const stockMetric=numericFields.find(field=>/stock|inventory|quantity|qty|units|available/i.test(field.name))||metric;
    const itemColumn=textColumns.find(column=>/\b(sku|product|item|name)\b/.test(normalizeFieldName(column)));
    const lowest=stockMetric?records.map(row=>({row,value:numericValue(row[stockMetric.name])})).filter(item=>item.value!==null).sort((left,right)=>left.value-right.value)[0]:null;
    const itemLabel=lowest&&itemColumn&&isPresent(lowest.row[itemColumn])?` for ${String(lowest.row[itemColumn])}`:"";
    decisions.push(lowest
      ?{priority:"ACTION",title:"Review the lowest stock record",detail:`${stockMetric.name} is lowest at ${formatNumber(lowest.value)}${itemLabel}. Compare it with the approved reorder threshold.`}
      :{priority:"REVIEW",title:"Validate inventory quantity fields",detail:"No consistent stock or quantity measure was detected. Confirm the inventory field types before replenishment decisions."});
  }else if(classification.key==="customers"){
    const contactColumns=columns.filter(column=>/\b(email|phone|mobile|contact)\b/.test(normalizeFieldName(column)));
    const contactMissing=records.reduce((total,row)=>total+contactColumns.filter(column=>!isPresent(row[column])).length,0);
    decisions.push(contactColumns.length
      ?contactMissing
        ?{priority:"ACTION",title:"Complete contact coverage",detail:`${contactMissing.toLocaleString()} email/phone value(s) are missing across ${contactColumns.join(", ")}. Verify records before outreach.`}
        :{priority:"CLEAR",title:"Contact fields are populated",detail:`All available values in ${contactColumns.join(", ")} are present. Validate formats before outreach.`}
      :{priority:"REVIEW",title:"Validate customer contact fields",detail:"No email or phone column was detected. Confirm whether contact details are stored under another field name."});
  }else{
    const categoryCount=category?new Set(records.map(row=>String(row[category]??"").trim()).filter(Boolean)).size:0;
    decisions.push(metric
      ?{priority:"REVIEW",title:"Inspect numeric distribution",detail:`${metric.name} averages ${formatNumber(metric.mean)} and ranges from ${formatNumber(metric.min)} to ${formatNumber(metric.max)}. Validate the highest and lowest records.`}
      :category
        ?{priority:"INFO",title:"Use category field for segmentation",detail:`${category} contains ${categoryCount.toLocaleString()} distinct non-empty value(s) for local grouping.`}
        :{priority:"REVIEW",title:"Confirm usable analysis fields",detail:"No consistent numeric or category field was detected. Review the source column names and values."});
  }
  if(!records.length)decisions.unshift({priority:"HIGH",title:"Dataset has no rows",detail:"Confirm the uploaded file contains readable records before using these policies."});
  return {
    classification,
    profile,
    policies,
    decisions:decisions.slice(0,5),
    summary:`${profile.rowCount.toLocaleString()} rows, ${profile.columnCount.toLocaleString()} columns, ${(missingRate*100).toFixed(1)}% missing`
  };
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{copilot:{analyze,numericColumns,correlations,classifyDataset,buildDecisionBrief}});
