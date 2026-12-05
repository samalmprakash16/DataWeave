function inferColumns(rows) {
  if (!rows.length) return [];
  const keys = new Set();
  rows.forEach(row => Object.keys(row || {}).forEach(key => keys.add(key)));
  return [...keys];
}
function normalizeRows(rows) {
  return (rows || []).map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [String(key).trim(), value])));
}
async function parseCSV(file) {
  const text = await file.text();
  if (window.XLSX) {
    const workbook = XLSX.read(text, {type:"string"});
    return XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], {defval:""});
  }
  const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(Boolean);
  const headers=lines.shift()?.split(",").map(value=>value.trim())||[];
  return lines.map(line=>Object.fromEntries(headers.map((header,index)=>[header,line.split(",")[index]?.replace(/^"|"$/g,"").trim()??""])));
}
async function parseExcel(file) {
  const buffer=await file.arrayBuffer();
  const workbook=XLSX.read(buffer,{type:"array"});
  return normalizeRows(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{defval:""}));
}
async function parsePDF(file) {
  try {
    const module=await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs");
    module.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
    const pdf=await module.getDocument({data:await file.arrayBuffer()}).promise;
    const rows=[];
    for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
      const page=await pdf.getPage(pageNumber);
      const content=await page.getTextContent();
      rows.push({Page:pageNumber,Text:content.items.map(item=>item.str).join(" ")});
    }
    return rows;
  } catch(error){ return [{Page:1,Text:`PDF text extraction could not run: ${error.message}`}]; }
}
async function parseDOCX(file) {
  if(!window.mammoth)return [{Text:"DOCX parser library unavailable."}];
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return result.value.split(/\n+/).filter(Boolean).map((text,index)=>({Paragraph:index+1,Text:text}));
}
async function ingestFiles(files,userId) {
  const datasets=[];
  for(const file of files){
    const lower=file.name.toLowerCase();
    let rows,category;
    if(lower.endsWith(".csv")){rows=await parseCSV(file);category="Structured";}
    else if(lower.endsWith(".xlsx")||lower.endsWith(".xls")){rows=await parseExcel(file);category="Structured";}
    else if(lower.endsWith(".pdf")){rows=await parsePDF(file);category="Unstructured";}
    else if(lower.endsWith(".docx")){rows=await parseDOCX(file);category="Unstructured";}
    else throw new Error(`Unsupported file type: ${file.name}`);
    rows=normalizeRows(rows);
    datasets.push(await window.DataWeave.storage.saveDataset({userId,name:file.name.replace(/\.[^.]+$/,""),originalName:file.name,category,type:file.type,size:file.size,createdAt:new Date().toISOString(),rows,columns:inferColumns(rows)}));
  }
  return datasets;
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{ingestion:{ingestFiles,parseCSV,parseExcel,parsePDF,parseDOCX,inferColumns,normalizeRows}});
