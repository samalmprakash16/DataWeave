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
function trimWhitespace(rows){return rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key.normalize("NFKC").trim().replace(/\s+/g," "),typeof value==="string"?value.normalize("NFKC").trim().replace(/\s+/g," "):value])));}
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
function valueKey(value){
  return String(value??"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
}
function isMissing(value){
  return value==null||(typeof value==="string"&&value.trim()==="");
}
function levenshteinOne(a,b){
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0,j=0,differences=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;continue;}
    differences++;
    if(differences>1)return false;
    if(a.length>b.length)i++;
    else if(b.length>a.length)j++;
    else{i++;j++;}
  }
  if(i<a.length||j<b.length)differences++;
  return differences<=1;
}
function findSpellingVariants(rows){
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row||{})))];
  const variants=[];
  for(const column of columns){
    const counts=new Map();
    for(const row of rows){
      const value=row[column];
      if(typeof value!=="string"||isMissing(value))continue;
      const spelling=value.trim().replace(/\s+/g," ");
      counts.set(spelling,(counts.get(spelling)||0)+1);
    }
    const spellings=[...counts.keys()];
    for(let i=0;i<spellings.length;i++){
      const left=spellings[i],leftKey=left.replace(/\s+/g,"").toLowerCase();
      if(leftKey.length<5||/\d/.test(leftKey))continue;
      for(let j=i+1;j<spellings.length;j++){
        const right=spellings[j],rightKey=right.replace(/\s+/g,"").toLowerCase();
        if(rightKey.length<5||/\d/.test(rightKey)||valueKey(left)===valueKey(right))continue;
        if(levenshteinOne(leftKey,rightKey))variants.push({column,left,right,leftCount:counts.get(left),rightCount:counts.get(right)});
      }
    }
  }
  return variants;
}
function auditRows(rows){
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row||{})))];
  const duplicateCount=removeDuplicates(rows).removed;
  let missingCount=0,whitespaceCount=0,casingInconsistencies=0;
  for(const row of rows){
    for(const [column,value] of Object.entries(row||{})){
      if(isMissing(value))missingCount++;
      if(typeof value==="string"&&(value!==value.trim()||/\s{2,}/.test(value)))whitespaceCount++;
    }
  }
  for(const column of columns){
    const variants=new Map();
    for(const row of rows){
      const value=row[column];
      if(typeof value!=="string"||isMissing(value))continue;
      const normalized=value.trim().replace(/\s+/g," ").toLowerCase();
      const original=value.trim().replace(/\s+/g," ");
      if(!variants.has(normalized))variants.set(normalized,new Set());
      variants.get(normalized).add(original);
    }
    for(const values of variants.values())if(values.size>1)casingInconsistencies+=values.size-1;
  }
  const spellingVariants=findSpellingVariants(rows);
  return {rowCount:rows.length,columnCount:columns.length,duplicateCount,missingCount,whitespaceCount,casingInconsistencies,spellingCount:spellingVariants.length,spellingVariants};
}
function standardizeText(rows,normalizeWhitespace=true){
  let normalizedValues=0;
  const normalized=rows.map(row=>{
    const result={};
    for(const [column,value] of Object.entries(row||{})){
      const key=normalizeWhitespace?column.normalize("NFKC").trim().replace(/\s+/g," "):column;
      const next=typeof value==="string"?(normalizeWhitespace?value.normalize("NFKC").trim().replace(/\s+/g," "):value.normalize("NFKC")):value;
      if(key!==column||next!==value)normalizedValues++;
      result[key]=next;
    }
    return result;
  });
  const columns=[...new Set(normalized.flatMap(row=>Object.keys(row)))];
  const spellingByColumn=new Map();
  for(const column of columns){
    const counts=new Map();
    for(const row of normalized){
      const value=row[column];
      if(typeof value!=="string"||isMissing(value))continue;
      counts.set(valueKey(value),(counts.get(valueKey(value))||0)+1);
    }
    const candidates=[...counts.entries()];
    for(const [variant,count] of candidates){
      const matches=candidates.filter(([candidate,candidateCount])=>candidate!==variant&&candidateCount>=Math.max(3,count*3)&&candidate.length>=5&&variant.length>=5&&!/\d/.test(candidate+variant)&&levenshteinOne(candidate.replace(/\s+/g,""),variant.replace(/\s+/g,"")));
      if(matches.length){
        const bestCount=Math.max(...matches.map(([,candidateCount])=>candidateCount));
        const best=matches.filter(([,candidateCount])=>candidateCount===bestCount);
        if(best.length===1)spellingByColumn.set(`${column}\u0000${variant}`,best[0][0]);
      }
    }
  }
  const canonicalByColumn=new Map();
  for(const column of columns){
    const counts=new Map();
    for(const row of normalized){
      const value=row[column];
      if(typeof value!=="string"||isMissing(value))continue;
      const key=valueKey(value);
      if(!counts.has(key))counts.set(key,new Map());
      const spellings=counts.get(key);
      spellings.set(value,(spellings.get(value)||0)+1);
    }
    const canonical=new Map();
    for(const [key,spellings] of counts){
      const mostCommon=[...spellings.entries()].sort((a,b)=>b[1]-a[1])[0][0];
      canonical.set(key,mostCommon);
    }
    canonicalByColumn.set(column,canonical);
  }
  for(const row of normalized){
    for(const column of columns){
      const value=row[column];
      if(typeof value!=="string"||isMissing(value))continue;
      const key=valueKey(value);
      const corrected=spellingByColumn.get(`${column}\u0000${key}`);
      const canonical=corrected?canonicalByColumn.get(column).get(corrected):canonicalByColumn.get(column).get(key);
      if(canonical!==undefined&&canonical!==value){row[column]=canonical;normalizedValues++;}
    }
  }
  return {rows:normalized,normalizedValues};
}
function autoClean(rows){
  const standardized=standardizeText(rows);
  const normalized=standardized.rows;
  let normalizedValues=standardized.normalizedValues,filledValues=0;
  const columns=[...new Set(normalized.flatMap(row=>Object.keys(row)))];
  for(const column of columns){
    const values=normalized.map(row=>row[column]).filter(value=>!isMissing(value));
    const numeric=values.length>0&&values.every(value=>typeof value==="number"||(String(value).trim()!==""&&Number.isFinite(Number(value))));
    let fillValue="Unknown";
    if(numeric)fillValue=values.reduce((sum,value)=>sum+Number(value),0)/values.length;
    else if(values.length){
      const counts=new Map();
      values.forEach(value=>counts.set(value,(counts.get(value)||0)+1));
      fillValue=[...counts.entries()].sort((a,b)=>b[1]-a[1])[0][0];
    }
    for(const row of normalized){
      if(isMissing(row[column])){row[column]=fillValue;filledValues++;}
    }
  }
  const unique=removeDuplicates(normalized);
  return {rows:unique.rows,removedDuplicates:unique.removed,filledValues,normalizedValues};
}
function joinMany(datasets,key,mode="inner"){
  if(datasets.length<2)throw new Error("Select at least two datasets to join.");
  if(mode==="append"){
    const columns=[...new Set(datasets.flatMap(dataset=>dataset.columns||Object.keys(dataset.rows[0]||{})))];
    return datasets.flatMap(dataset=>(dataset.rows||[]).map(row=>Object.fromEntries(columns.map(column=>[column,row[column]??""]))));
  }
  const columnMappings=[];
  const usedColumns=new Set();
  datasets.forEach((dataset,index)=>{
    const columns=dataset.columns||Object.keys(dataset.rows?.[0]||{});
    const mapping={};
    for(const column of columns){
      if(index>0&&column===key){mapping[column]=key;continue;}
      let output=column;
      if(usedColumns.has(output))output=`${String(dataset.name||`Dataset ${index+1}`).replace(/[^\w-]+/g,"_")}_${column}`;
      let suffix=2,unique=output;
      while(usedColumns.has(unique)){unique=`${output}_${suffix++}`;}
      mapping[column]=unique;
      usedColumns.add(unique);
    }
    if(index===0)usedColumns.add(key);
    columnMappings.push(mapping);
  });
  const mapRow=(row,mapping)=>Object.fromEntries(Object.entries(mapping).map(([column,output])=>[output,row[column]??""]));
  let joined=(datasets[0].rows||[]).map(row=>mapRow(row,columnMappings[0]));
  const leftColumns=Object.values(columnMappings[0]);
  for(let index=1;index<datasets.length;index++){
    const rightRows=datasets[index].rows||[];
    const rightMapping=columnMappings[index];
    const rightColumns=Object.values(rightMapping).filter(column=>column!==key||!leftColumns.includes(column));
    const matchedRight=new Set();
    const next=[];
    for(const left of joined){
      const joinValue=left[key];
      const matches=isMissing(joinValue)?[]:rightRows.map((row,rowIndex)=>({row,rowIndex})).filter(({row})=>String(row[key]??"")===String(joinValue));
      if(matches.length){
        for(const match of matches){
          matchedRight.add(match.rowIndex);
          next.push({...left,...mapRow(match.row,rightMapping)});
        }
      }else if(mode==="left"||mode==="full"){
        next.push({...left,...Object.fromEntries(rightColumns.map(column=>[column,""]))});
      }
    }
    if(mode==="full"){
      rightRows.forEach((row,rowIndex)=>{
        if(matchedRight.has(rowIndex))return;
        const leftEmpty=Object.fromEntries(leftColumns.map(column=>[column,""]));
        next.push({...leftEmpty,...mapRow(row,rightMapping)});
      });
    }
    joined=next;
    leftColumns.push(...rightColumns);
  }
  return joined;
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{etl:{removeDuplicates,inferTypes,handleMissing,trimWhitespace,standardizeCase,standardizeText,filterRows,joinRows,auditRows,autoClean,joinMany}});
