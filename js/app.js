const app=window.DataWeave;
const state={page:"dashboard",activeDataset:null,datasets:[],operations:0,activeChart:null,importMode:"single",workspacePrefs:null,joinDatasetIds:[],folderFilterId:null};
let previewFrame=0;
const previewLine=document.querySelector(".chart-line");
const previewArea=document.querySelector(".chart-area");
const finalTrendLine=previewLine?.getAttribute("d")||"";

function toast(message) {
  const root=document.getElementById("toast-root");
  const node=document.createElement("div");
  node.className="toast";node.textContent=message;root.appendChild(node);
  setTimeout(()=>node.remove(),3500);
}
app.toast=toast;

function animatePreview() {
  const counters=[...document.querySelectorAll("[data-preview-counter]")].map(node=>({
    node,
    target:Number(node.dataset.target),
    format:node.dataset.format
  }));
  const gauge=document.querySelector(".preview-gauge");
  const bars=[...document.querySelectorAll(".preview-bars i")];
  if(!counters.length||!gauge||!bars.length||!previewLine||!previewArea)return;

  cancelAnimationFrame(previewFrame);
  const started=performance.now();
  const duration=10000;
  const trendXs=[4,30,50,78,96,120,140,169,186,205,218];
  const trendYs=[71,64,61,39,48,34,42,17,29,10,14];
  let lastBarUpdate=0;
  let lastTrendUpdate=0;

  const renderCounter=(counter,value)=>{
    counter.node.textContent=counter.format==="decimal"?value.toFixed(1):Math.round(value).toLocaleString("en-US");
  };
  const update=now=>{
    const elapsed=now-started;
    const progress=Math.min(elapsed/duration,1);
    const settleProgress=Math.max(0,Math.min(1,(progress-.9)/.1));
    const easedSettle=settleProgress*settleProgress*(3-2*settleProgress);
    const activity=1-easedSettle;
    let gaugeValue=820;

    counters.forEach((counter,index)=>{
      const value=counter.target*(1+.075*Math.sin(elapsed/1000*2.35+index*1.1)*activity);
      renderCounter(counter,value);
      if(counter.node.closest(".preview-gauge"))gaugeValue=value;
    });

    const gaugeProgress=gaugeValue/1000*300;
    gauge.style.setProperty("--gauge-progress",`${gaugeProgress}deg`);
    gauge.style.setProperty("--gauge-primary-end",`${gaugeProgress*.68}deg`);

    if(now-lastBarUpdate>=80){
      bars.forEach((bar,index)=>{
        const base=Number(bar.dataset.finalHeight);
        const height=Math.max(10,Math.min(98,base+18*Math.sin(elapsed/1000*2.2+index*.9)*activity));
        bar.style.height=`${height}%`;
      });
      lastBarUpdate=now;
    }

    if(now-lastTrendUpdate>=50){
      const points=trendXs.map((x,index)=>({
        x,
        y:Math.max(8,Math.min(84,trendYs[index]+8*Math.sin(elapsed/1000*2.5+index*.85)*activity))
      }));
      let path=`M${points[0].x} ${points[0].y}`;
      for(let index=0;index<points.length-1;index+=1){
        const previous=points[Math.max(0,index-1)];
        const current=points[index];
        const next=points[index+1];
        const afterNext=points[Math.min(points.length-1,index+2)];
        const control1={x:current.x+(next.x-previous.x)/6,y:current.y+(next.y-previous.y)/6};
        const control2={x:next.x-(afterNext.x-current.x)/6,y:next.y-(afterNext.y-current.y)/6};
        path+=` C${control1.x} ${control1.y} ${control2.x} ${control2.y} ${next.x} ${next.y}`;
      }
      previewLine.setAttribute("d",path);
      previewArea.setAttribute("d",`${path} L218 92 L4 92 Z`);
      lastTrendUpdate=now;
    }

    if(progress>=1){
      counters.forEach(counter=>renderCounter(counter,counter.target));
      gauge.style.removeProperty("--gauge-progress");
      gauge.style.removeProperty("--gauge-primary-end");
      bars.forEach(bar=>bar.style.removeProperty("height"));
      previewLine.setAttribute("d",finalTrendLine);
      previewArea.setAttribute("d",`${finalTrendLine} V92 H4 Z`);
      previewFrame=0;
      return;
    }
    previewFrame=requestAnimationFrame(update);
  };
  previewFrame=requestAnimationFrame(update);
}
app.animatePreview=animatePreview;

function escapeHTML(value) {
  return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[ch]));
}
function tableHTML(rows,limit=100) {
  if(!rows?.length)return `<div class="card">No rows to preview.</div>`;
  const columns=Object.keys(rows[0]).slice(0,12);
  return `<div class="data-table-wrap"><table class="data-table"><thead><tr>${columns.map(column=>`<th>${escapeHTML(column)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0,limit).map(row=>`<tr>${columns.map(column=>`<td>${escapeHTML(row[column])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

async function start() {
  app.auth.renderAuth();
  bindGlobalEvents();
  const cachedSession=app.auth.getSession();
  if(cachedSession){
    loginComplete(cachedSession);
    return;
  }
  app.animatePreview();
}

function loginComplete(user) {
  enterWorkspace(user);
}
app.loginComplete=loginComplete;

function setTheme(theme) {
  const activeTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = activeTheme;
  localStorage.setItem("dataweave_theme", activeTheme);
  app.charts.setTheme(activeTheme);
  const isDark = activeTheme === "dark";
  document.querySelectorAll(".theme-switch").forEach(toggle => {
    toggle.setAttribute("aria-checked", String(isDark));
    toggle.setAttribute("aria-label", `Switch to ${isDark ? "Daymode" : "Nightmode"}`);
    toggle.title = `${isDark ? "Nightmode" : "Daymode"} active`;
    toggle.querySelector(".theme-switch-label").textContent = isDark ? "NIGHTMODE" : "DAYMODE";
  });
}

async function enterWorkspace(user) {
  state.folderFilterId=null;
  state.joinDatasetIds=[];
  state.importMode="single";
  document.getElementById("auth-view").hidden=true;
  document.getElementById("welcome-view").hidden=true;
  document.getElementById("app-shell").hidden=false;
  document.getElementById("header-name").textContent=user.name;
  document.getElementById("header-email").textContent=user.email;
  document.querySelector(".avatar").textContent=user.name.charAt(0).toUpperCase();
  state.workspacePrefs=loadWorkspacePrefs(user.id);
  state.datasets=await app.storage.getAllForUser(user.id);
  const legacyDemo=state.datasets.find(dataset=>dataset.id===`demo_${user.id}`);
  if(legacyDemo){
    await app.storage.deleteDataset(legacyDemo.id);
    state.datasets=state.datasets.filter(dataset=>dataset.id!==legacyDemo.id);
  }
  state.activeDataset=state.datasets[0]||null;
  renderSidebarFolders();
  renderPage("dashboard");
}

function workspacePrefsKey(userId){return `dataweave_workspace_${userId}`;}
function loadWorkspacePrefs(userId){
  const saved=JSON.parse(localStorage.getItem(workspacePrefsKey(userId))||"{}");
  const folders=Array.isArray(saved?.folders)?saved.folders.filter(folder=>folder&&typeof folder.id==="string"&&typeof folder.name==="string"):[];
  return {name:typeof saved?.name==="string"&&saved.name.trim()?saved.name.trim():"My Dashboard",folders};
}
function saveWorkspacePrefs(){
  const session=app.auth.getSession();
  if(!session||!state.workspacePrefs)return;
  localStorage.setItem(workspacePrefsKey(session.id),JSON.stringify(state.workspacePrefs));
}
function folderOptions(selectedId=""){
  return `<option value="">Unfiled</option>${(state.workspacePrefs?.folders||[]).map(folder=>`<option value="${escapeHTML(folder.id)}" ${folder.id===selectedId?"selected":""}>${escapeHTML(folder.name)}</option>`).join("")}`;
}
function renderSidebarFolders(){
  const input=document.getElementById("dashboard-name-input");
  const list=document.getElementById("sidebar-folders");
  if(!input||!list||!state.workspacePrefs)return;
  input.value=state.workspacePrefs.name;
  list.innerHTML=`<button class="sidebar-folder${state.folderFilterId?"":" active"}" type="button" data-clear-folder><span aria-hidden="true">▤</span>All datasets</button>${state.workspacePrefs.folders.map(folder=>`<button class="sidebar-folder${state.folderFilterId===folder.id?" active":""}" type="button" data-folder-id="${escapeHTML(folder.id)}"><span aria-hidden="true">▰</span>${escapeHTML(folder.name)}</button>`).join("")}${state.workspacePrefs.folders.length?"":`<p class="sidebar-folder-empty">No folders yet</p>`}`;
  list.querySelector("[data-clear-folder]").onclick=()=>{state.folderFilterId=null;renderSidebarFolders();renderPage("vault");};
  list.querySelectorAll("[data-folder-id]").forEach(button=>button.onclick=()=>{
    state.folderFilterId=button.dataset.folderId;
    renderSidebarFolders();
    renderPage("vault");
  });
}
async function uploadFiles(files){
  if(!files?.length)return;
  const session=app.auth.getSession();
  if(!session){toast("Sign in before uploading files.");return;}
  try{
    const uploaded=await app.ingestion.ingestFiles(files,session.id);
    if(!uploaded.length){toast("No supported files were imported.");return;}
    state.datasets=await app.storage.getAllForUser(session.id);
    state.activeDataset=uploaded[uploaded.length-1];
    if(state.importMode==="join"){
      state.joinDatasetIds=uploaded.map(dataset=>dataset.id);
      renderPage("etl");
      if(uploaded.length<2)toast("Select another dataset in Join Studio to complete a multi-dataset join.");
    }else renderPage("dashboard");
    toast(`${uploaded.length} dataset(s) ingested.`);
  }catch(error){toast(error.message);}
}

function bindGlobalEvents() {
  document.querySelectorAll(".nav-item[data-page]").forEach(button=>button.onclick=()=>renderPage(button.dataset.page));
  document.getElementById("logout-button").onclick=async()=>{
    try{
      await app.auth.signOut();
      location.reload();
    }catch(error){toast(error.message);}
  };
  document.querySelectorAll(".theme-switch").forEach(toggle=>{
    toggle.onclick=()=>setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
  });
  setTheme(localStorage.getItem("dataweave_theme") || "light");
  document.getElementById("mobile-menu").onclick=()=>document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("notifications-button").onclick=()=>toast("You are all caught up.");
  document.getElementById("messages-button").onclick=()=>toast("No new messages.");
  document.getElementById("upgrade-plan").onclick=()=>toast("Plan options are coming soon.");
  const sidebarUpload=document.getElementById("sidebar-upload-input");
  document.querySelectorAll(".source-item").forEach(button=>button.onclick=()=>{
    sidebarUpload.accept=button.dataset.uploadAccept;
    sidebarUpload.multiple=true;
    sidebarUpload.click();
  });
  sidebarUpload.onchange=async event=>{await uploadFiles(event.target.files);sidebarUpload.value="";};
  document.getElementById("save-dashboard-name").onclick=()=>{
    const input=document.getElementById("dashboard-name-input");
    const name=input.value.trim();
    if(!name){toast("Enter a dashboard name first.");input.focus();return;}
    state.workspacePrefs.name=name.slice(0,48);
    saveWorkspacePrefs();renderSidebarFolders();renderPage("dashboard");toast("Dashboard name saved.");
  };
  document.getElementById("new-folder-button").onclick=()=>{
    openModal("Create folder",`<div class="field"><label for="new-folder-name">Folder name</label><input id="new-folder-name" maxlength="48" placeholder="e.g. Monthly reports"></div>`,`<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" id="create-folder-confirm" type="button">Create folder</button>`);
    document.getElementById("create-folder-confirm").onclick=()=>{
      const name=document.getElementById("new-folder-name").value.trim();
      if(!name){toast("Enter a folder name.");return;}
      const normalized=name.toLowerCase();
      if(state.workspacePrefs.folders.some(folder=>folder.name.toLowerCase()===normalized)){toast("A folder with that name already exists.");return;}
      state.workspacePrefs.folders.push({id:`folder_${Date.now()}_${Math.random().toString(36).slice(2,8)}`,name:name.slice(0,48)});
      saveWorkspacePrefs();closeModal();renderSidebarFolders();toast("Folder created.");
    };
  };
  document.getElementById("global-search").oninput=event=>{
    if(event.target.value.length>2) toast(`Searching workspace for “${event.target.value}”`);
  };
  document.getElementById("profile-pill").onclick=()=>renderPage("settings");
}

async function renderPage(page) {
  state.page=page;
  document.querySelectorAll(".nav-item[data-page]").forEach(button=>button.classList.toggle("active",button.dataset.page===page));
  document.getElementById("sidebar").classList.remove("open");
  const main=document.getElementById("main-content");
  if(page==="dashboard")renderDashboard(main);
  if(page==="vault")await renderVault(main);
  if(page==="etl")renderETL(main);
  if(page==="copilot")renderCopilot(main);
  if(page==="crm")renderCRM(main);
  if(page==="exports")renderExports(main);
  if(page==="settings")renderSettings(main);
  main.className="page-enter";
  main.scrollTop=0;
}

function pageHead(title,subtitle,action="") {
  return `<div class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}

function formatBytes(bytes){
  if(!Number.isFinite(bytes)||bytes<=0)return "0 B";
  const units=["B","KB","MB","GB"];
  const index=Math.min(Math.floor(Math.log(bytes)/Math.log(1024)),units.length-1);
  const value=bytes/Math.pow(1024,index);
  return `${value.toFixed(index===0?0:2)} ${units[index]}`;
}
function numericColumnStats(rows,columns){
  return columns.map(column=>{
    const values=rows.map(row=>row[column]).filter(value=>value!==null&&value!==undefined&&String(value).trim()!=="");
    const numbers=values.map(Number);
    if(!numbers.length||numbers.some(value=>!Number.isFinite(value)))return null;
    const summary=numbers.reduce((result,value)=>({sum:result.sum+value,min:Math.min(result.min,value),max:Math.max(result.max,value)}),{sum:0,min:Infinity,max:-Infinity});
    return {column,count:numbers.length,mean:summary.sum/numbers.length,min:summary.min,max:summary.max};
  }).filter(Boolean);
}
function columnType(values){
  const present=values.filter(value=>value!==null&&value!==undefined&&String(value).trim()!=="");
  if(!present.length)return "Empty";
  if(present.every(value=>Number.isFinite(Number(value))))return "Numeric";
  if(present.every(value=>typeof value==="string"&&!Number.isNaN(Date.parse(value))&&/[/-]/.test(value)))return "Date / time";
  if(present.every(value=>typeof value==="boolean"||["true","false"].includes(String(value).toLowerCase())))return "Boolean";
  return "Text";
}
function renderDashboard(main){
  if(!state.activeDataset&&state.datasets.length)state.activeDataset=state.datasets[0];
  if(!state.datasets.length||!state.activeDataset){
    main.innerHTML=`<section class="empty-workspace" aria-label="Empty data workspace">
      <div class="import-mode" role="group" aria-label="Import mode">
        <button type="button" class="${state.importMode==="single"?"active":""}" data-import-mode="single" aria-pressed="${state.importMode==="single"}">1 Dataset</button>
        <button type="button" class="${state.importMode==="join"?"active":""}" data-import-mode="join" aria-pressed="${state.importMode==="join"}">2+ Datasets Join</button>
      </div>
      <button class="empty-upload-button" id="empty-upload-button" type="button"><span aria-hidden="true">+</span> Upload</button>
      <input id="dashboard-upload-input" type="file" accept=".csv,.xlsx,.xls,.pdf,.docx,.xml,image/*" ${state.importMode==="join"?"multiple":""} hidden>
    </section>`;
    main.querySelectorAll("[data-import-mode]").forEach(button=>button.onclick=()=>{
      state.importMode=button.dataset.importMode;
      renderDashboard(main);
    });
    document.getElementById("empty-upload-button").onclick=()=>document.getElementById("dashboard-upload-input").click();
    document.getElementById("dashboard-upload-input").onchange=async event=>{
      await uploadFiles(event.target.files);
      event.target.value="";
    };
    return;
  }
  const dataset=state.activeDataset;
  const rows=dataset.rows||[];
  const columns=dataset.columns||app.ingestion.inferColumns(rows);
  const profileSize=new Blob([JSON.stringify(rows)]).size;
  const audit=app.etl.auditRows(rows);
  const categories=columns.map(column=>({column,values:rows.map(row=>row[column]).filter(value=>value!==null&&value!==undefined&&String(value).trim()!=="")})).find(item=>item.values.length&&columnType(item.values)!=="Numeric");
  const categoryCounts=categories?categories.values.reduce((counts,value)=>{
    const label=String(value);
    counts.set(label,(counts.get(label)||0)+1);
    return counts;
  },new Map()):new Map();
  const distribution=[...categoryCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);
  const colors=["#6C5CE7","#9B8AFB","#C4B5FD","#38BDF8","#34D399","#F59E0B"];
  const totalDistribution=distribution.reduce((sum,item)=>sum+item[1],0)||1;
  const numericStats=numericColumnStats(rows,columns);
  const columnRows=columns.map(column=>({column,type:columnType(rows.map(row=>row[column])),present:rows.filter(row=>row[column]!==null&&row[column]!==undefined&&String(row[column]).trim()!=="").length}));
  const title=state.workspacePrefs?.name||"My Dashboard";
  main.innerHTML=`<section class="dataset-dashboard">
    <header class="data-dashboard-head">
      <div><p class="eyebrow">DATAWEAVE WORKSPACE</p><h1>${escapeHTML(title)}</h1><p>${escapeHTML(dataset.name)} · ${escapeHTML(dataset.originalName||"Imported dataset")}</p></div>
      <div class="data-dashboard-actions"><button class="btn" id="open-clean-studio" type="button">Audit &amp; clean</button><button class="btn primary" id="dashboard-export" type="button">Export Data</button></div>
    </header>
    <section class="dashboard-kpis" aria-label="Dataset profile">
      <article class="metric-card"><div class="metric-top"><span>Total rows</span><span class="metric-icon">▤</span></div><div class="metric-reading"><strong>${rows.length.toLocaleString()}</strong></div><small class="metric-caption">Records in active dataset</small></article>
      <article class="metric-card"><div class="metric-top"><span>Total columns</span><span class="metric-icon">▦</span></div><div class="metric-reading"><strong>${columns.length.toLocaleString()}</strong></div><small class="metric-caption">Fields available to analyze</small></article>
      <article class="metric-card"><div class="metric-top"><span>Storage size</span><span class="metric-icon">◫</span></div><div class="metric-reading"><strong>${formatBytes(profileSize)}</strong></div><small class="metric-caption">Estimated structured data size</small></article>
    </section>
    <section class="data-dashboard-grid">
      <article class="dashboard-card">
        <header class="dashboard-card-head"><div><h2>Data distribution</h2><p>${categories?`Top values in ${escapeHTML(categories.column)}`:"No categorical column available"}</p></div></header>
        ${distribution.length?`<div class="distribution-track" role="img" aria-label="Segmented distribution chart">${distribution.map(([label,count],index)=>`<span title="${escapeHTML(label)}: ${count}" style="width:${count/totalDistribution*100}%;background:${colors[index%colors.length]}"></span>`).join("")}</div><div class="distribution-legend">${distribution.map(([label,count],index)=>`<span><i style="background:${colors[index%colors.length]}"></i><b>${escapeHTML(label)}</b><small>${(count/totalDistribution*100).toFixed(1)}%</small></span>`).join("")}</div>`:`<p class="muted-copy">Import a dataset with categorical values to see its distribution.</p>`}
      </article>
      <article class="dashboard-card">
        <header class="dashboard-card-head"><div><h2>Column breakdown</h2><p>Detected field types and populated cells</p></div></header>
        <div class="compact-table-wrap"><table class="dashboard-table"><thead><tr><th>Column</th><th>Type</th><th>Filled</th></tr></thead><tbody>${columnRows.slice(0,12).map(item=>`<tr><td>${escapeHTML(item.column)}</td><td>${item.type}</td><td>${item.present.toLocaleString()} / ${rows.length.toLocaleString()}</td></tr>`).join("")||`<tr><td colspan="3">No columns found.</td></tr>`}</tbody></table></div>
      </article>
    </section>
    <section class="data-dashboard-grid">
      <article class="dashboard-card">
        <header class="dashboard-card-head"><div><h2>Numeric summary</h2><p>Count, mean, minimum, and maximum</p></div></header>
        <div class="compact-table-wrap"><table class="dashboard-table"><thead><tr><th>Column</th><th>Count</th><th>Mean</th><th>Min</th><th>Max</th></tr></thead><tbody>${numericStats.slice(0,12).map(item=>`<tr><td>${escapeHTML(item.column)}</td><td>${item.count.toLocaleString()}</td><td>${item.mean.toLocaleString(undefined,{maximumFractionDigits:2})}</td><td>${item.min.toLocaleString()}</td><td>${item.max.toLocaleString()}</td></tr>`).join("")||`<tr><td colspan="5">No numeric columns detected.</td></tr>`}</tbody></table></div>
      </article>
      <article class="dashboard-card audit-summary">
        <header class="dashboard-card-head"><div><h2>Data quality audit</h2><p>Issues detected before cleaning</p></div><button class="text-button" id="audit-open-etl" type="button">Review steps →</button></header>
        <div class="audit-counts"><div><strong>${audit.duplicateCount}</strong><small>Duplicate rows</small></div><div><strong>${audit.missingCount}</strong><small>Missing cells</small></div><div><strong>${audit.whitespaceCount}</strong><small>Whitespace</small></div><div><strong>${audit.casingInconsistencies+audit.spellingCount}</strong><small>Casing / spelling</small></div></div>
        <div class="guidance-list"><b>Suggested workflow</b><span>1. Profile dimensions and storage.</span><span>2. Review duplicates, blanks, spacing, and inconsistent text.</span><span>3. Auto-clean, then filter by keyword.</span><span>4. Join two or more datasets on a shared column.</span></div>
      </article>
    </section>
    <article class="dashboard-card dashboard-preview-table"><header class="dashboard-card-head"><div><h2>Dataset preview</h2><p>First 20 records from ${escapeHTML(dataset.name)}</p></div><button class="btn" id="open-join-studio" type="button">Transform &amp; join</button></header>${tableHTML(rows,20)}</article>
  </section>`;
  document.getElementById("open-clean-studio").onclick=()=>renderPage("etl");
  document.getElementById("audit-open-etl").onclick=()=>renderPage("etl");
  document.getElementById("open-join-studio").onclick=()=>renderPage("etl");
  document.getElementById("dashboard-export").onclick=openExportModal;
}

async function refreshDatasets() {
  const session=app.auth.getSession();
  state.datasets=await app.storage.getAllForUser(session.id);
  if(!state.activeDataset||!state.datasets.some(item=>item.id===state.activeDataset.id))state.activeDataset=state.datasets[0]||null;
}

async function renderVault(main) {
  await refreshDatasets();
  const activeFolder=state.workspacePrefs?.folders.find(folder=>folder.id===state.folderFilterId);
  main.innerHTML=pageHead("Data Storage Vault",activeFolder?`Folder: ${escapeHTML(activeFolder.name)}`:"All datasets stored locally in your browser")+`
    <label class="upload-zone" id="vault-upload" style="min-height:145px"><input type="file" accept=".csv,.xlsx,.xls,.pdf,.docx,.xml,image/*" multiple><div><h3>Upload new datasets</h3><p>CSV, XLSX, PDF, DOCX, XML, and screenshots / photos</p></div></label>
    <div class="vault-toolbar" style="margin-top:16px"><input id="vault-search" type="search" placeholder="Search datasets" style="flex:1"><select id="vault-sort"><option value="latest">Latest</option><option value="name">Name</option><option value="size">Size</option></select></div>
    <div class="tabs" id="vault-tabs"><button class="tab active" data-category="All">All Datasets</button><button class="tab" data-category="Raw">Raw</button><button class="tab" data-category="Unstructured">Unstructured</button><button class="tab" data-category="Structured">Structured / Cleaned</button></div>
    <div class="dataset-grid" id="dataset-grid"></div>`;

  let category="All";
  function renderCards(){
    const query=document.getElementById("vault-search").value.toLowerCase();
    let items=state.datasets.filter(item=>(category==="All"||item.category===category)&&item.name.toLowerCase().includes(query)&&(!state.folderFilterId||item.folderId===state.folderFilterId));
    const sort=document.getElementById("vault-sort").value;
    items.sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="size"?b.size-a.size:String(b.createdAt).localeCompare(String(a.createdAt)));
    document.getElementById("dataset-grid").innerHTML=items.length?items.map(item=>`<article class="dataset-card"><small class="meta">${escapeHTML(item.category)} · ${new Date(item.createdAt).toLocaleDateString()}</small><h3>${escapeHTML(item.name)}</h3><div class="meta">${(item.rows||[]).length} rows · ${(item.columns||[]).length} columns · ${formatBytes(item.size||0)}</div><div class="dataset-actions"><button data-action="visualize" data-id="${escapeHTML(item.id)}">Visualize</button><button data-action="etl" data-id="${escapeHTML(item.id)}">Open in ETL</button><button data-action="rename" data-id="${escapeHTML(item.id)}">Rename</button><button data-action="delete" data-id="${escapeHTML(item.id)}">Delete</button><select class="folder-select" data-folder-select="${escapeHTML(item.id)}" aria-label="Move ${escapeHTML(item.name)} to folder">${folderOptions(item.folderId||"")}</select><button data-action="move-folder" data-id="${escapeHTML(item.id)}">Move to folder</button></div></article>`).join(""):`<div class="card">No datasets match this filter.</div>`;
  }
  document.querySelectorAll("#vault-tabs .tab").forEach(tab=>tab.onclick=()=>{document.querySelectorAll("#vault-tabs .tab").forEach(item=>item.classList.remove("active"));tab.classList.add("active");category=tab.dataset.category;renderCards();});
  document.getElementById("vault-search").oninput=renderCards;
  document.getElementById("vault-sort").onchange=renderCards;
  renderCards();

  document.getElementById("dataset-grid").onclick=async event=>{
    const button=event.target.closest("button[data-action]");
    if(!button)return;
    const item=state.datasets.find(dataset=>dataset.id===button.dataset.id);
    if(!item)return;
    if(button.dataset.action==="visualize"){state.activeDataset=item;renderPage("dashboard");}
    if(button.dataset.action==="etl"){state.activeDataset=item;renderPage("etl");}
    if(button.dataset.action==="move-folder"){
      item.folderId=document.querySelector(`[data-folder-select="${CSS.escape(item.id)}"]`).value||"";
      await app.storage.saveDataset(item);
      state.datasets=await app.storage.getAllForUser(app.auth.getSession().id);
      await renderVault(main);
      toast(item.folderId?"Dataset moved to folder.":"Dataset moved to Unfiled.");
    }
    if(button.dataset.action==="rename"){
      openModal("Rename dataset",`<div class="field"><label>Dataset name</label><input id="rename-name" value="${escapeHTML(item.name)}"></div>`,`<button class="btn" data-close>Cancel</button><button class="btn primary" id="confirm-rename">Save name</button>`);
      document.getElementById("confirm-rename").onclick=async()=>{item.name=document.getElementById("rename-name").value.trim()||item.name;await app.storage.saveDataset(item);closeModal();renderVault(main);toast("Dataset renamed.");};
    }
    if(button.dataset.action==="delete"){
      openModal("Delete dataset","This removes the dataset from your browser vault.",`<button class="btn" data-close>Cancel</button><button class="btn primary" id="confirm-delete">Delete</button>`);
      document.getElementById("confirm-delete").onclick=async()=>{await app.storage.deleteDataset(item.id);state.datasets=state.datasets.filter(dataset=>dataset.id!==item.id);if(state.activeDataset?.id===item.id)state.activeDataset=state.datasets[0]||null;closeModal();await renderVault(main);toast("Dataset deleted.");};
    }
  };
  const zone=document.getElementById("vault-upload");
  const input=zone.querySelector("input");
  input.onchange=async()=>{await uploadVaultFiles(input.files);};
  zone.ondragover=e=>{e.preventPreventDefault?.();e.preventDefault();zone.classList.add("dragover");};
  zone.ondragleave=()=>zone.classList.remove("dragover");
  zone.ondrop=async e=>{e.preventDefault();zone.classList.remove("dragover");await uploadVaultFiles(e.dataTransfer.files);};
  async function uploadVaultFiles(files){
    if(!files.length)return;
    try{const uploaded=await app.ingestion.ingestFiles(files,app.auth.getSession().id);state.datasets=await app.storage.getAllForUser(app.auth.getSession().id);state.activeDataset=uploaded[uploaded.length-1]||state.activeDataset;await renderVault(main);toast(`${uploaded.length} dataset(s) uploaded.`);}catch(error){toast(error.message);}
  }
}

function renderETL(main){
  const dataset=state.activeDataset;
  if(!dataset)return renderDashboard(main);
  const beforeRows=(dataset.rows||[]).map(row=>({...row}));
  let working=beforeRows.map(row=>({...row}));
  const columns=dataset.columns||app.ingestion.inferColumns(working);
  const audit=app.etl.auditRows(beforeRows);
  const size=new Blob([JSON.stringify(beforeRows)]).size;
  const columnOptions=columns.map(column=>`<option value="${escapeHTML(column)}">${escapeHTML(column)}</option>`).join("");
  main.innerHTML=pageHead("4-Step Data Engineering Cycle","Profile, audit, clean, filter, transform, and join your local datasets")+`
    <section class="engineering-steps" aria-label="Data engineering steps">
      <article class="engineering-step"><strong>Step 1 · Profile</strong><span>${beforeRows.length.toLocaleString()} rows · ${columns.length} columns · ${formatBytes(size)}</span></article>
      <article class="engineering-step"><strong>Step 2 · Audit</strong><span>${audit.duplicateCount} duplicates · ${audit.missingCount} missing · ${audit.whitespaceCount} whitespace issues</span></article>
      <article class="engineering-step"><strong>Step 3 · Clean &amp; filter</strong><span>Normalize values, fill missing cells, remove duplicates, and filter by keyword.</span></article>
      <article class="engineering-step"><strong>Step 4 · Transform &amp; join</strong><span>Join two or more datasets and compare before / after records.</span></article>
    </section>
    <section class="etl-audit-grid" aria-label="Audit findings">
      <article><b>${audit.duplicateCount}</b><small>Duplicate rows</small></article>
      <article><b>${audit.missingCount}</b><small>Missing values</small></article>
      <article><b>${audit.whitespaceCount}</b><small>Extra whitespace</small></article>
      <article><b>${audit.casingInconsistencies}</b><small>Casing variants</small></article>
      <article><b>${audit.spellingCount}</b><small>Likely spelling variants</small></article>
      <article><b>${formatBytes(size)}</b><small>Estimated size</small></article>
    </section>
    <div class="etl-grid">
      <aside class="card control-card">
        <h3>Step 3 · Clean &amp; filter</h3>
        <div class="stat-row"><article><b id="before-count">${beforeRows.length}</b><small>Before</small></article><article><b id="after-count">${working.length}</b><small>After</small></article><article><b id="removed-count">0</b><small>Removed</small></article></div>
        <button class="btn primary full-width" id="auto-clean" type="button">Auto-clean dataset</button>
        <button class="btn full-width" id="remove-duplicates" type="button" style="margin-top:8px">Remove duplicates</button>
        <button class="btn full-width" id="trim-values" type="button" style="margin-top:8px">Normalize whitespace</button>
        <label class="field" style="margin-top:14px"><span>Missing values</span><select id="missing-strategy"><option value="Mode">Fill with most common</option><option value="Mean">Fill with mean</option><option value="Median">Fill with median</option><option value="Custom">Fill with custom value</option><option value="Drop">Drop rows</option></select></label>
        <label class="field"><span>Column</span><select id="missing-column">${columnOptions}</select></label>
        <label class="field"><span>Custom value</span><input id="custom-value" placeholder="e.g. 0 or Unknown"></label>
        <button class="btn full-width" id="apply-missing" type="button">Handle missing values</button>
        <h3 style="margin-top:20px">Keyword filter</h3>
        <label class="field"><span>Search all columns</span><input id="keyword-filter" type="search" placeholder="Enter a keyword"></label>
        <button class="btn full-width" id="apply-keyword-filter" type="button">Filter rows</button>
        <button class="text-button full-width" id="reset-working-data" type="button" style="margin-top:8px">Reset to original data</button>
      </aside>
      <article class="card">
        <div class="card-head"><div><h3>Before vs. after cleaning</h3><small class="meta">Previewing up to 12 rows on each side</small></div><button class="btn primary" id="save-cleaned" type="button">Save cleaned dataset</button></div>
        <div class="comparison-grid"><section><h4>Before cleaning</h4><div class="preview-table" id="before-preview">${tableHTML(beforeRows,12)}</div></section><section><h4>After cleaning</h4><div class="preview-table" id="after-preview">${tableHTML(working,12)}</div></section></div>
      </article>
    </div>
    <article class="card" style="margin-top:16px">
      <div class="card-head"><div><h3>Step 4 · Transform &amp; join</h3><small class="meta">Select any two or more datasets. Join fields must have matching column names.</small></div></div>
      <div class="toolbar"><select id="join-datasets" multiple size="4" aria-label="Datasets to join">${state.datasets.map(item=>`<option value="${escapeHTML(item.id)}" ${(state.joinDatasetIds.length?state.joinDatasetIds.includes(item.id):item.id===dataset.id)?"selected":""}>${escapeHTML(item.name)}</option>`).join("")}</select><select id="join-key" aria-label="Shared join column"></select><select id="join-mode" aria-label="Join type"><option value="inner">Inner Join</option><option value="left">Left Join</option><option value="full">Full Outer Join</option><option value="append">Append Rows</option></select><button class="btn primary" id="run-join" type="button">Run merge</button></div>
      <label class="field" style="max-width:280px"><span>Save joined dataset in</span><select class="folder-select" id="join-folder">${folderOptions(dataset.folderId||"")}</select></label>
      <p class="muted-copy" id="join-hint">Hold Ctrl (Windows) or Command (Mac) to select multiple datasets.</p>
    </article>`;
  const refreshComparison=()=>{
    document.getElementById("after-preview").innerHTML=tableHTML(working,12);
    document.getElementById("after-count").textContent=working.length;
  };
  document.getElementById("auto-clean").onclick=()=>{
    const result=app.etl.autoClean(working);
    working=result.rows;
    document.getElementById("removed-count").textContent=result.removedDuplicates;
    refreshComparison();state.operations++;
    toast(`Cleaned data: ${result.removedDuplicates} duplicates removed, ${result.filledValues} values filled, ${result.normalizedValues} text values normalized.`);
  };
  document.getElementById("remove-duplicates").onclick=()=>{
    const result=app.etl.removeDuplicates(working);working=result.rows;
    document.getElementById("removed-count").textContent=Number(document.getElementById("removed-count").textContent)+result.removed;
    refreshComparison();state.operations++;toast(`${result.removed} duplicate rows removed.`);
  };
  document.getElementById("trim-values").onclick=()=>{working=app.etl.trimWhitespace(working);refreshComparison();toast("Whitespace trimmed.");};
  document.getElementById("apply-missing").onclick=()=>{
    const strategy=document.getElementById("missing-strategy").value,column=document.getElementById("missing-column").value,custom=document.getElementById("custom-value").value;
    working=app.etl.handleMissing(working,[column],strategy,custom);refreshComparison();state.operations++;toast("Missing values handled.");
  };
  document.getElementById("apply-keyword-filter").onclick=()=>{
    const keyword=document.getElementById("keyword-filter").value.trim().toLowerCase();
    if(!keyword){toast("Enter a keyword to filter rows.");return;}
    working=working.filter(row=>Object.values(row).some(value=>String(value??"").toLowerCase().includes(keyword)));
    refreshComparison();toast(`${working.length} matching rows.`);
  };
  document.getElementById("reset-working-data").onclick=()=>{
    working=beforeRows.map(row=>({...row}));document.getElementById("removed-count").textContent="0";refreshComparison();toast("Working data reset to the original dataset.");
  };
  document.getElementById("save-cleaned").onclick=()=>{
    openModal("Save cleaned dataset",`<div class="field"><label for="cleaned-name">Dataset name</label><input id="cleaned-name" maxlength="80" value="${escapeHTML(`${dataset.name} - Cleaned`)}"></div><div class="field" style="margin-top:12px"><label for="cleaned-folder">Folder</label><select class="folder-select" id="cleaned-folder">${folderOptions(dataset.folderId||"")}</select></div>`,`<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" id="confirm-save-cleaned" type="button">Save dataset</button>`);
    document.getElementById("confirm-save-cleaned").onclick=async()=>{
      const name=document.getElementById("cleaned-name").value.trim();
      if(!name){toast("Enter a dataset name.");return;}
      const cleaned={userId:app.auth.getSession().id,name,originalName:`${name}.csv`,category:"Structured",type:"text/csv",size:new Blob([JSON.stringify(working)]).size,folderId:document.getElementById("cleaned-folder").value,createdAt:new Date().toISOString(),rows:working.map(row=>({...row})),columns:app.ingestion.inferColumns(working)};
      await app.storage.saveDataset(cleaned);state.datasets=await app.storage.getAllForUser(cleaned.userId);state.activeDataset=cleaned;closeModal();renderPage("dashboard");toast("Cleaned dataset saved.");
    };
  };
  const joinSelect=document.getElementById("join-datasets");
  const keySelect=document.getElementById("join-key");
  const modeSelect=document.getElementById("join-mode");
  const updateJoinKeys=()=>{
    const selected=[...joinSelect.selectedOptions].map(option=>state.datasets.find(item=>item.id===option.value)).filter(Boolean);
    const shared=selected.length?selected[0].columns||app.ingestion.inferColumns(selected[0].rows||[]):[];
    const keys=shared.filter(key=>selected.every(item=>(item.columns||app.ingestion.inferColumns(item.rows||[])).includes(key)));
    keySelect.innerHTML=keys.map(key=>`<option value="${escapeHTML(key)}">${escapeHTML(key)}</option>`).join("");
    keySelect.disabled=modeSelect.value==="append"||keys.length===0;
    document.getElementById("join-hint").textContent=selected.length<2?"Select at least two datasets to join.":modeSelect.value==="append"?"Append mode combines rows without a shared key.":keys.length?`${keys.length} shared column(s) available as join keys.`:"No shared column names. Rename matching columns or use Append Rows.";
  };
  joinSelect.onchange=updateJoinKeys;modeSelect.onchange=updateJoinKeys;updateJoinKeys();
  document.getElementById("run-join").onclick=async()=>{
    const selected=[...joinSelect.selectedOptions].map(option=>state.datasets.find(item=>item.id===option.value)).filter(Boolean);
    if(selected.length<2){toast("Select at least two datasets.");return;}
    const mode=modeSelect.value;
    if(mode!=="append"&&!keySelect.value){toast("Choose a shared join column.");return;}
    try{
      const merged=app.etl.joinMany(selected,keySelect.value,mode);
      const name=selected.map(item=>item.name).join(" + ");
      const joined={userId:app.auth.getSession().id,name,originalName:"joined-dataset.csv",category:"Structured",type:"text/csv",size:new Blob([JSON.stringify(merged)]).size,folderId:document.getElementById("join-folder").value,createdAt:new Date().toISOString(),rows:merged,columns:app.ingestion.inferColumns(merged)};
      await app.storage.saveDataset(joined);state.datasets=await app.storage.getAllForUser(joined.userId);state.activeDataset=joined;state.operations++;renderPage("dashboard");toast(`Joined ${selected.length} datasets into ${merged.length} rows.`);
    }catch(error){toast(error.message);}
  };
}

function renderCopilot(main) {
  const dataset=state.activeDataset;
  if(!dataset)return renderDashboard(main);
  const session=app.auth.getSession();
  const insight=app.copilot.analyze(dataset.rows,session.persona);
  main.innerHTML=pageHead("AI Decision Co-Pilot","Persona-aware insights based on your active dataset")+`
    <div class="chat-layout">
      <section class="card chat-box"><div class="card-head"><h3>Interactive data chat</h3><button class="btn" id="copilot-key">API key</button></div><div class="messages" id="copilot-messages"><div class="message">Ask me about trends, risks, revenue, or next actions.</div></div><div class="chat-input"><input id="copilot-question" placeholder="Ask a question about this data"><button class="btn primary" id="copilot-send">Send</button></div></section>
      <aside><h3>Prioritized recommendations</h3><div class="recommendations">${insight.recommendations.map((text,index)=>`<article class="recommendation"><i>${index+1}</i><span>${escapeHTML(text)}</span></article>`).join("")}</div></aside>
    </div>`;
  document.getElementById("copilot-key").onclick=()=>openModal("Optional LLM API","Your key is stored only in this browser.","<button class=\"btn\" data-close>Cancel</button><button class=\"btn primary\" id=\"save-api-key\">Save key</button><div class=\"field\" style=\"grid-column:1/-1;margin-top:12px\"><label>OpenAI API key</label><input id=\"api-key-input\" type=\"password\" value=\""+escapeHTML(localStorage.getItem("dataweave_api_key")||"")+"\"</div>");
  const send=async()=>{
    const input=document.getElementById("copilot-question"),question=input.value.trim();if(!question)return;
    const messages=document.getElementById("copilot-messages");
    messages.insertAdjacentHTML("beforeend",`<div class="message user">${escapeHTML(question)}</div>`);
    input.value="";
    const answer=await app.copilot.ask(question,dataset.rows,session.persona);
    messages.insertAdjacentHTML("beforeend",`<div class="message">${escapeHTML(answer)}</div>`);
    messages.scrollTop=messages.scrollHeight;
  };
  document.getElementById("copilot-send").onclick=send;
  document.getElementById("copilot-question").onkeydown=e=>{if(e.key==="Enter")send();};
}

function renderCRM(main) {
  const session=app.auth.getSession();
  const metrics=app.crm.getMetrics(session,state.datasets,state.operations);
  const channelFilter=`All`;
  main.innerHTML=pageHead("CRM & Global Traffic","User engagement and customer acquisition intelligence")+`
    <section class="crm-cards">
      <article class="kpi-card"><small>Persona</small><h2>${escapeHTML(metrics.persona)}</h2></article>
      <article class="kpi-card"><small>Datasets managed</small><h2>${metrics.datasets}</h2></article>
      <article class="kpi-card"><small>Cleaning operations</small><h2>${metrics.operations}</h2></article>
      <article class="kpi-card"><small>Engagement</small><h2>${metrics.engagement}%</h2><span class="delta up">Active</span></article>
    </section>
    <section class="traffic-layout">
      <article class="card"><div class="card-head"><h3>Traffic by country</h3></div><div id="world-map">${app.charts.getCountryMapSvg()}</div></article>
      <article class="card"><div class="tabs" id="traffic-tabs"><button class="tab active" data-channel="All">All</button><button class="tab" data-channel="Organic">Organic</button><button class="tab" data-channel="Referral">Referral</button><button class="tab" data-channel="Direct">Direct</button><button class="tab" data-channel="Invalid">Invalid</button></div><input id="country-search" class="full-width" style="height:42px;border:1px solid var(--border);border-radius:10px;background:var(--bg-elevated);color:var(--text-primary);padding:0 12px" placeholder="Search country"><div id="country-list"></div></article>
    </section>`;
  let channel=channelFilter;
  function renderCountries(){
    let items=app.crm.traffic.filter(item=>(channel==="All"||channel==="Invalid" && item.channel==="Invalid"||item.channel===channel)&&item.country.toLowerCase().includes(document.getElementById("country-search").value.toLowerCase()));
    const max=Math.max(...items.map(item=>item.sessions),1);
    document.getElementById("country-list").innerHTML=items.map(item=>`<div class="country-row"><div class="country-label"><span>${item.flag} ${escapeHTML(item.country)}</span><strong>${item.sessions.toLocaleString()}</strong></div><div class="country-bar"><i style="width:${item.sessions/max*100}%"></i></div><small>${item.duration} · ${item.channel}</small></div>`).join("")||"<p>No countries match.</p>";
  }
  document.querySelectorAll("#traffic-tabs .tab").forEach(tab=>tab.onclick=()=>{document.querySelectorAll("#traffic-tabs .tab").forEach(item=>item.classList.remove("active"));tab.classList.add("active");channel=tab.dataset.channel;renderCountries();});
  document.getElementById("country-search").oninput=renderCountries;renderCountries();
}

function renderExports(main) {
  const dataset=state.activeDataset;
  if(!dataset)return renderDashboard(main);
  main.innerHTML=pageHead("Exports & Reports","Download the active or cleaned dataset")+`<div class="card"><div class="modal-actions"><button class="export-option" data-format="csv"><strong>CSV</strong><br><small>Comma-separated data</small></button><button class="export-option" data-format="xlsx"><strong>XLSX</strong><br><small>Excel workbook</small></button><button class="export-option" data-format="pdf"><strong>PDF Report</strong><br><small>KPI and insight report</small></button><button class="export-option" data-format="docx"><strong>DOCX Report</strong><br><small>Editable analysis document</small></button><button class="export-option" data-format="xml"><strong>XML</strong><br><small>Structured XML data</small></button></div></div>`;
  document.querySelectorAll("[data-format]").forEach(button=>button.onclick=()=>exportDataset(button.dataset.format));
}

function renderSettings(main) {
  const session=app.auth.getSession();
  const users=JSON.parse(localStorage.getItem("dataweave_users_db")||"[]");
  main.innerHTML=pageHead("Settings","Workspace and application preferences")+`
    <div class="card" style="max-width:720px">
      <div class="field"><label>Workspace name</label><input value="DataWeave Personal Workspace"></div>
      <div class="field" style="margin-top:14px"><label>Theme</label><select id="settings-theme"><option value="dark">Dark Futuristic</option><option value="light">Light SaaS</option></select></div>
      <div class="field" style="margin-top:14px"><label>Registered persona</label><input value="${escapeHTML(session.persona)}" readonly></div>
      <div class="field" style="margin-top:14px"><label>OpenAI API key</label><input id="settings-key" type="password" placeholder="Optional"></div>
      <button class="btn primary" id="save-settings" style="margin-top:16px">Save preferences</button>
    </div>
    <section class="account-manager card" aria-labelledby="account-manager-title">
      <div class="account-manager-heading"><div><h2 id="account-manager-title">Account &amp; Local Storage Manager</h2><p>Review browser accounts and remove accounts with their saved datasets and files.</p></div></div>
      <div class="account-list">${users.length?users.map(user=>`<label class="account-row"><input class="account-select" type="checkbox" value="${escapeHTML(user.id)}" aria-label="Select ${escapeHTML(user.name)} (${escapeHTML(user.email)})"><span class="account-avatar" aria-hidden="true">${escapeHTML((user.name||user.email||"?").charAt(0).toUpperCase())}</span><span class="account-details"><strong>${escapeHTML(user.name||"Unnamed account")}</strong><small>${escapeHTML(user.email||"No email")}</small></span><span class="account-persona">${escapeHTML(user.persona||"")}</span></label>`).join(""):`<p class="account-empty">No saved accounts found in this browser.</p>`}</div>
      <div class="account-manager-actions"><small id="account-selection-count">0 accounts selected</small><button id="review-account-removal" class="btn" type="button" disabled>Review removal</button></div>
    </section>`;
  document.getElementById("settings-theme").value=document.documentElement.dataset.theme;
  const accountList=main.querySelector(".account-list");
  const reviewRemoval=main.querySelector("#review-account-removal");
  const selectionCount=main.querySelector("#account-selection-count");
  const selectedIds=()=>[...accountList.querySelectorAll(".account-select:checked")].map(input=>input.value);
  accountList.querySelectorAll(".account-select").forEach(input=>input.addEventListener("change",()=>{
    const count=selectedIds().length;
    reviewRemoval.disabled=count===0;
    selectionCount.textContent=`${count} account${count===1?"":"s"} selected`;
  }));
  reviewRemoval.onclick=()=>{
    const ids=selectedIds();
    if(ids.length)openAccountRemovalApproval(ids);
  };
  document.getElementById("save-settings").onclick=()=>{
    setTheme(document.getElementById("settings-theme").value);
    const key=document.getElementById("settings-key").value.trim();if(key)localStorage.setItem("dataweave_api_key",key);
    toast("Preferences saved.");
  };
}

function openAccountRemovalApproval(userIds) {
  const users=JSON.parse(localStorage.getItem("dataweave_users_db")||"[]");
  const selectedUsers=users.filter(user=>userIds.includes(user.id));
  if(!selectedUsers.length)return;
  const selectedIds=selectedUsers.map(user=>user.id);
  const label=selectedIds.length===1?"account":"accounts";
  openModal(
    `Remove ${selectedIds.length===1?"account":"accounts"} permanently?`,
    `<div class="account-removal-warning"><strong>This action cannot be undone.</strong><p>Removing the selected ${label} will permanently delete them from localStorage along with all datasets and files saved under them. Those saved datasets and files cannot be recovered or found again. If you return later, you must create an account first and then sign in.</p></div><label class="account-removal-approval"><input id="approve-account-removal" type="checkbox"><span>I understand and approve permanently removing these account(s) and their saved data.</span></label>`,
    `<button class="btn" type="button" data-close>Cancel</button><button class="btn account-removal-confirm" id="remove-account-confirm" type="button" disabled>Remove ${selectedIds.length===1?"Account":"Accounts"}</button>`
  );
  const approval=document.getElementById("approve-account-removal");
  const confirm=document.getElementById("remove-account-confirm");
  approval.onchange=()=>{confirm.disabled=!approval.checked;};
  confirm.onclick=async()=>{
    if(!approval.checked)return;
    confirm.disabled=true;
    confirm.textContent="Removing...";
    try{
      const currentSession=app.auth.getSession();
      const usersRaw=localStorage.getItem("dataweave_users_db");
      const currentUsers=JSON.parse(usersRaw||"[]");
      const accountsToRemove=currentUsers.filter(user=>selectedIds.includes(user.id));
      if(!accountsToRemove.length){closeModal();toast("The selected accounts are no longer available.");return;}
      const removedIds=new Set(accountsToRemove.map(user=>user.id));
      localStorage.setItem("dataweave_users_db",JSON.stringify(currentUsers.filter(user=>!removedIds.has(user.id))));
      try{
        await app.storage.deleteForUsers(accountsToRemove.map(user=>user.id));
      }catch(error){
        if(usersRaw===null)localStorage.removeItem("dataweave_users_db");
        else localStorage.setItem("dataweave_users_db",usersRaw);
        throw error;
      }
      const removesCurrentSession=Boolean(currentSession&&removedIds.has(currentSession.id));
      const removedEmails=new Set(accountsToRemove.map(user=>String(user.email||"").trim().toLowerCase()));
      if(removedEmails.has(String(localStorage.getItem("dataweave_last_email")||"").trim().toLowerCase()))localStorage.removeItem("dataweave_last_email");
      accountsToRemove.forEach(user=>localStorage.removeItem(workspacePrefsKey(user.id)));
      if(removesCurrentSession)app.auth.clearSession();
      closeModal();
      if(removesCurrentSession){
        location.reload();
        return;
      }
      renderSettings(document.getElementById("main-content"));
      toast(`Removed ${accountsToRemove.length} account${accountsToRemove.length===1?"":"s"} and associated saved data.`);
    }catch(error){
      console.error("Could not remove selected accounts:",error);
      confirm.disabled=false;
      confirm.textContent=`Remove ${selectedIds.length===1?"Account":"Accounts"}`;
      toast(`Could not remove account data: ${error.message}`);
    }
  };
}

function openModal(title,body,actions) {
  document.getElementById("modal-root").innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h2>${escapeHTML(title)}</h2><button class="icon-button" data-close>×</button></div><div style="margin-top:16px">${body}</div><div class="modal-actions">${actions}</div></div></div>`;
  document.querySelectorAll("[data-close]").forEach(button=>button.onclick=closeModal);
  const saveKey=document.getElementById("save-api-key");
  if(saveKey)saveKey.onclick=()=>{const key=document.getElementById("api-key-input").value.trim();if(key)localStorage.setItem("dataweave_api_key",key);else localStorage.removeItem("dataweave_api_key");closeModal();toast("API key preferences saved.");};
}
function closeModal(){document.getElementById("modal-root").innerHTML="";}

function openExportModal(){
  if(!state.activeDataset)return toast("Load or upload a dataset first.");
  openModal("Export Data","Choose a format for the active dataset.","<button class=\"export-option\" data-modal-format=\"csv\"><strong>CSV</strong></button><button class=\"export-option\" data-modal-format=\"xlsx\"><strong>XLSX</strong></button><button class=\"export-option\" data-modal-format=\"pdf\"><strong>PDF</strong></button><button class=\"export-option\" data-modal-format=\"docx\"><strong>DOCX</strong></button><button class=\"export-option\" data-modal-format=\"xml\"><strong>XML</strong></button>");
  document.querySelectorAll("[data-modal-format]").forEach(button=>button.onclick=()=>{exportDataset(button.dataset.modalFormat);closeModal();});
}

async function exportDataset(format){
  const dataset=state.activeDataset;if(!dataset)return toast("No active dataset.");
  const rows=dataset.rows||[],name=(dataset.name||"dataweave").replace(/[^a-z0-9-_]+/gi,"-");
  const insights=app.copilot.analyze(rows,app.auth.getSession()?.persona).recommendations;
  try{
    if(format==="csv")app.exporter.exportCSV(rows,name);
    if(format==="xml")app.exporter.exportXML(rows,name);
    if(format==="xlsx")app.exporter.exportExcel(rows,name);
    if(format==="pdf")app.exporter.exportPDF(rows,insights,name);
    if(format==="docx")await app.exporter.exportDOCX(rows,insights,name);
    toast(`Preparing ${format.toUpperCase()} export.`);
  }catch(error){toast(error.message);}
}

start().catch(error=>{
  console.error("Could not start DataWeave:",error);
  toast("DataWeave could not start. Check the browser console for details.");
});
