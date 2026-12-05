function downloadBlob(blob,filename) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function rowsToCSV(rows) {
  if(!rows.length)return "";
  const columns=Object.keys(rows[0]);
  const escape=value=>`"${String(value??"").replace(/"/g,'""')}"`;
  return [columns.map(escape).join(","),...rows.map(row=>columns.map(column=>escape(row[column])).join(","))].join("\n");
}
function exportCSV(rows,name="dataweave-data") {
  downloadBlob(new Blob([rowsToCSV(rows)],{type:"text/csv;charset=utf-8"}),`${name}.csv`);
}
function exportXML(rows,name="dataweave-data"){
  const escape=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row||{})))];
  const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<dataweave>\n${rows.map(row=>`  <row>${columns.map(column=>`<column name="${escape(column)}">${escape(row[column])}</column>`).join("")}</row>`).join("\n")}\n</dataweave>`;
  downloadBlob(new Blob([xml],{type:"application/xml;charset=utf-8"}),`${name}.xml`);
}
function exportExcel(rows,name="dataweave-data") {
  if(!window.XLSX)throw new Error("Excel export library unavailable.");
  const sheet=XLSX.utils.json_to_sheet(rows);
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,sheet,"Data");
  XLSX.writeFile(workbook,`${name}.xlsx`);
}
function exportPDF(rows,insights,name="DataWeave-Executive-Report") {
  if(!window.jspdf)throw new Error("PDF export library unavailable.");
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF();
  doc.setFillColor(108,92,231);doc.rect(0,0,210,28,"F");
  doc.setTextColor(255,255,255);doc.setFontSize(20);doc.text("DataWeave Executive Report",14,18);
  doc.setTextColor(30,41,59);doc.setFontSize(11);doc.text(`Generated ${new Date().toLocaleString()}`,14,38);
  doc.text(`Records: ${rows.length}`,14,46);
  doc.text("AI and Data Insights",14,58);
  (insights||[]).forEach((text,index)=>doc.text(`${index+1}. ${text}`,14,66+index*8,{maxWidth:180}));
  const columns=rows[0]?Object.keys(rows[0]).slice(0,8):[];
  if(columns.length&&doc.autoTable)doc.autoTable({startY:112,head:[columns],body:rows.slice(0,100).map(row=>columns.map(column=>String(row[column]??""))),styles:{fontSize:7},headStyles:{fillColor:[108,92,231]}});
  doc.save(`${name}.pdf`);
}
async function exportDOCX(rows,insights,name="DataWeave-Executive-Report") {
  if(!window.docx)throw new Error("Word export library unavailable.");
  const {Document,Packer,Paragraph,HeadingLevel,Table,TableRow,TableCell,TextRun}=window.docx;
  const columns=rows[0]?Object.keys(rows[0]).slice(0,8):[];
  const table=new Table({rows:[new TableRow({children:columns.map(column=>new TableCell({children:[new Paragraph(column)]}))}),...rows.slice(0,100).map(row=>new TableRow({children:columns.map(column=>new TableCell({children:[new Paragraph(String(row[column]??""))]}))}))]});
  const document=new Document({sections:[{children:[
    new Paragraph({text:"DataWeave Executive Report",heading:HeadingLevel.TITLE}),
    new Paragraph(`Generated ${new Date().toLocaleString()}`),
    new Paragraph({text:"AI and Data Insights",heading:HeadingLevel.HEADING_1}),
    ...(insights||[]).map(text=>new Paragraph({text,bullet:{level:0}})),
    new Paragraph({text:"Data Preview",heading:HeadingLevel.HEADING_1}),table
  ]}]});
  const blob=await Packer.toBlob(document);
  downloadBlob(blob,`${name}.docx`);
}
window.DataWeave=window.DataWeave||{};
Object.assign(window.DataWeave,{exporter:{downloadBlob,rowsToCSV,exportCSV,exportXML,exportExcel,exportPDF,exportDOCX}});
