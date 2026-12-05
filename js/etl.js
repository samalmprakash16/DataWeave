function removeDuplicates(rows){
  const seen=new Set(),cleaned=[];let removed=0;
  rows.forEach(row=>{const key=JSON.stringify(row);if(seen.has(key))removed++;else{seen.add(key);cleaned.push(row);}});
  return {rows:cleaned,removed};
}
function inferTypes(rows){
  const columns=rows[0]?Object.keys(rows[0]):[];
  return Object.fromEntries(columns.map(column=>{
    const value=rows.map(row=>row[column]).find(value=>value!==""&&value!=null);
    if(typeof value==="number"||(!Number.isNaN(Number(value))&&String(value).trim()!==""))return [column,"number"];
    if(!Number.isNaN(Date.parse(value))&&/^\d{4}[-/]\d/.test(String(value)))return [column,"date"];
    return [column,"text"];
  }));
}
function handleMissing(rows,columns,strategy,customValue=""){
  const result=rows.map(row=>({...row}));
  if(strategy==="Drop")return result.filter(row=>columns.every(column=>row[column]!=null&&String(row[column]).trim()!==""));
  columns.forEach(column=>{
    let fillValue=customValue;
    if(["Mean","Median","Mode"].includes(strategy)){
      const values=result.map(row=>row[column]).filter(value=>value!=null&&value!==""&&!Number.isNaN(Number(value))).map(Number);
      if(strategy==="Mean")fillValue=values.length?values.reduce((a,b)=>a+b,0)/values.length:customValue;
      if(strategy==="Median"){values.sort((a,b)=>a-b);fillValue=values.length?(values.length%2?values[Math.floor(values.length/2)]:(values[values.length/2-1]+values[values.length/2])/2):customValue;}
      if(strategy==="Mode"){const counts={};result.map(row=>row[column]).filter(v=>v!=null&&v!=="").forEach(v=>counts[v]=(counts[v]||0)+1);fillValue=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]??customValue;}
    }
    result.forEach(row=>{if(row[column]==null||String(row[column]).trim()==="")row[column]=fillValue;});
  });
  return result;
}
function trimWhitespace(rows){return rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key.trim(),typeof value==="string"?value.trim():value])));}
function standardizeCase(rows,column,mode){return rows.map(row=>({...row,[column]:typeof row[column]==="string"?(mode==="Upper"?row[column].toUpperCase():mode==="Lower"?row[column].toLowerCase():row[column].replace(/\b\w/g,c=>c.toUpperCase())):row[column]}));}
function filterRows(rows,conditions){
  return rows.filter(row=>conditions.every(({column,operator,value})=>{
    const left=row[column],right=Number(value);
    if(operator==="==")return String(left).toLowerCase()===String(value).toLowerCase();
    if(operator==="!=")return String(left).toLowerCase()!==String(value).toLowerCase();
    if(operator==="contains")return String(left).toLowerCase().includes(String(value).toLowerCase());
    if(operator==="startsWith")return String(left).toLowerCase().startsWith(String(value).toLowerCase());
    if(operator==="===")return String(left)===String(value);
    if(operator===">")return Number(left)>right;
    if(operator==="<")return Number(left)<right;
    if(operator=== ">=")return Number(left)>=right;
    if(operator==="<=")return Number(left)<=right;
    return true;
  }));
}
function joinRows(a,b,aKey,bKey,mode){
  const matchedB=new Map(),result=[],matchedA=new Set();
  b.forEach(row=>{const key=String(row[bKey]);if(!matchedB.has(key))matchedB.set(key,[]);matchedB.get(key).push(row);});
  a.forEach(left=>{const rightRows=matchedB.get(String(left[aKey]))||[];if(rightRows.length)matchedA.add(String(left[aKey]));
    if(rightRows.length)rightRows.forEach(right=>result.push({...left,...Object.fromEntries(Object.entries(right).map(([k,v])=>[k in left?`B_${k}`:k,v]))}));
    else if(mode==="left"||mode==="full")result.push({...left});
  });
  if(mode==="right"||mode==="full")b.forEach(right=>{if(!matchedA.has(String(right[bKey])))result.push({...right});});
  return result;
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{etl:{removeDuplicates,inferTypes,handleMissing,trimWhitespace,standardizeCase,filterRows,joinRows}});
