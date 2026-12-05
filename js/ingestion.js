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
  let module;
  try{module=await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs");}
  catch(error){throw new Error(`PDF parser could not load: ${error.message}`);}
  module.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
  const pdf=await module.getDocument({data:await file.arrayBuffer()}).promise;
  const rows=[];
  for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
    const page=await pdf.getPage(pageNumber);
    const content=await page.getTextContent();
    rows.push({Page:pageNumber,Text:content.items.map(item=>item.str).join(" ")});
  }
  return rows;
}
async function parseDOCX(file) {
  if(!window.mammoth)throw new Error("DOCX parser library is unavailable.");
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return result.value.split(/\n+/).filter(Boolean).map((text,index)=>({Paragraph:index+1,Text:text}));
}
async function loadTesseract(){
  if(window.Tesseract)return window.Tesseract;
  if(!window.tesseractLoadPromise){
    window.tesseractLoadPromise=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      script.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(new Error("OCR library did not initialize."));
      script.onerror=()=>reject(new Error("OCR library could not load. Check your connection and try again."));
      document.head.appendChild(script);
    });
  }
  return window.tesseractLoadPromise;
}
async function parseImage(file){
  const Tesseract=await loadTesseract();
  const result=await Tesseract.recognize(file,"eng");
  const lines=result.data.lines.map((line,index)=>({Line:index+1,Text:line.text.trim()})).filter(line=>line.Text);
  if(lines.length)return lines;
  const text=result.data.text.trim();
  return text?text.split(/\r?\n/).filter(Boolean).map((line,index)=>({Line:index+1,Text:line.trim()})):[{Line:1,Text:"No readable text was detected in this image."}];
}
async function parseXML(file){
  const text=await file.text();
  const document=new DOMParser().parseFromString(text,"application/xml");
  if(document.querySelector("parsererror"))throw new Error("The XML file is not well-formed.");
  const elementChildren=element=>[...element.children];
  let records=[...document.querySelectorAll("row, record, item")].filter(element=>elementChildren(element).length);
  if(!records.length){
    const root=document.documentElement;
    const children=elementChildren(root);
    if(children.length>1&&children.every(element=>element.tagName===children[0].tagName&&elementChildren(element).length))records=children;
  }
  if(!records.length)throw new Error("No repeated row or record elements were found in this XML file.");
  return records.map(record=>{
    const values=Object.fromEntries(elementChildren(record).map(element=>[element.getAttribute("name")||element.tagName,element.textContent.trim()]));
    for(const attribute of record.attributes)values[`@${attribute.name}`]=attribute.value;
    return values;
  });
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
    else if(lower.endsWith(".xml")){rows=await parseXML(file);category="Structured";}
    else if(file.type.startsWith("image/")||/\.(png|jpe?g|webp|bmp|tiff?)$/i.test(lower)){rows=await parseImage(file);category="Unstructured";}
    else throw new Error(`Unsupported file type: ${file.name}`);
    rows=normalizeRows(rows);
    datasets.push(await window.DataWeave.storage.saveDataset({userId,name:file.name.replace(/\.[^.]+$/,""),originalName:file.name,category,type:file.type,size:file.size,createdAt:new Date().toISOString(),rows,columns:inferColumns(rows)}));
  }
  return datasets;
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{ingestion:{ingestFiles,parseCSV,parseExcel,parsePDF,parseDOCX,parseXML,parseImage,inferColumns,normalizeRows}});
