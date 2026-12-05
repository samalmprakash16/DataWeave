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

function hasUploadedDataset(){
  const session=app.auth.getSession();
  return Boolean(session&&state.datasets.some(dataset=>dataset.userId===session.id));
}
window.hasUploadedDataset=hasUploadedDataset;
function refreshAiDecisionRoomLock(){
  const locked=!hasUploadedDataset();
  const banner=document.getElementById("ai-upload-banner");
  const badge=document.getElementById("ai-lock-badge");
  const input=document.getElementById("copilot-question");
  const sendButton=document.getElementById("copilot-send");
  if(!badge||!input||!sendButton)return !locked;
  if(banner)banner.hidden=!locked;
  badge.textContent=locked?"Locked":"Ready";
  badge.classList.toggle("is-locked",locked);
  badge.classList.toggle("is-ready",!locked);
  input.disabled=locked;
  input.placeholder=locked?"Upload a dataset on Dashboard to unlock prompts":"Ask a question about this data";
  sendButton.disabled=locked;
  document.querySelectorAll("[data-ai-prompt]").forEach(button=>{button.disabled=locked;});
  const dataset=state.activeDataset||state.datasets.find(item=>item.userId===app.auth.getSession()?.id);
  const recommendations=document.getElementById("copilot-recommendations");
  const session=app.auth.getSession();
  if(recommendations){
    recommendations.innerHTML=dataset
      ?app.copilot.analyze(dataset.rows||[],session?.persona).recommendations.map((text,index)=>`<article class="recommendation"><i>${index+1}</i><span>${escapeHTML(text)}</span></article>`).join("")
      :`<p class="muted-copy">Upload a dataset to generate recommendations.</p>`;
  }
  return !locked;
}
window.refreshAiDecisionRoomLock=refreshAiDecisionRoomLock;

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
  window.refreshAiDecisionRoomLock();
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
  list.innerHTML=`<button class="sidebar-folder${state.folderFilterId?"":" active"}" type="button" data-clear-folder><span class="sidebar-folder-icon" aria-hidden="true">▤</span><span class="sidebar-label">All datasets</span></button>${state.workspacePrefs.folders.map(folder=>`<button class="sidebar-folder${state.folderFilterId===folder.id?" active":""}" type="button" data-folder-id="${escapeHTML(folder.id)}"><span class="sidebar-folder-icon" aria-hidden="true">▰</span><span class="sidebar-label">${escapeHTML(folder.name)}</span></button>`).join("")}${state.workspacePrefs.folders.length?"":`<p class="sidebar-folder-empty">No folders yet</p>`}`;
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
    window.refreshAiDecisionRoomLock();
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
  const sidebar=document.getElementById("sidebar");
  const menuButton=document.getElementById("dwHamburgerOpenBtn");
  const closeButton=document.getElementById("dwPanelBackArrowBtn");
  const backdrop=document.getElementById("sidebar-backdrop");
  const toggleSidebar=open=>setSidebarOpen(open);
  menuButton.onclick=()=>toggleSidebar(!sidebar.classList.contains("open"));
  closeButton.onclick=()=>toggleSidebar(false);
  backdrop.onclick=()=>toggleSidebar(false);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&sidebar.classList.contains("open")){
      event.preventDefault();
      toggleSidebar(false);
    }
  });
  setSidebarOpen(false,false);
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

function setSidebarOpen(open,restoreFocus=true){
  const sidebar=document.getElementById("sidebar");
  const menuButton=document.getElementById("dwHamburgerOpenBtn");
  const closeButton=document.getElementById("dwPanelBackArrowBtn");
  const backdrop=document.getElementById("sidebar-backdrop");
  sidebar.classList.toggle("open",open);
  sidebar.setAttribute("aria-hidden",String(!open));
  sidebar.inert=!open;
  backdrop.classList.toggle("is-visible",open);
  backdrop.setAttribute("aria-hidden",String(!open));
  backdrop.inert=!open;
  menuButton.setAttribute("aria-expanded",String(open));
  menuButton.setAttribute("aria-label",open?"Close navigation":"Open navigation");
  document.body.classList.toggle("sidebar-open",open);
  if(open)closeButton.focus();
  else if(restoreFocus)menuButton.focus();
}

async function renderPage(page) {
  state.page=page;
  document.querySelectorAll(".nav-item[data-page]").forEach(button=>button.classList.toggle("active",button.dataset.page===page));
  const sidebarWasOpen=document.getElementById("sidebar").classList.contains("open");
  setSidebarOpen(false,false);
  const main=document.getElementById("main-content");
  if(page==="dashboard")renderDashboard(main);
  if(page==="vault")await renderVault(main);
  if(page==="etl")renderETL(main);
  if(page==="copilot")renderCopilot(main);
  if(page==="exports")renderExports(main);
  if(page==="settings")renderSettings(main);
  main.className="page-enter";
  main.scrollTop=0;
  if(sidebarWasOpen)main.focus();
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
      <div class="empty-upload-card">
        <div class="import-mode" role="group" aria-label="Import mode">
          <button type="button" class="${state.importMode==="single"?"active":""}" data-import-mode="single" aria-pressed="${state.importMode==="single"}">1 Dataset</button>
          <button type="button" class="${state.importMode==="join"?"active":""}" data-import-mode="join" aria-pressed="${state.importMode==="join"}">2+ Datasets Join</button>
        </div>
        <button class="empty-upload-button" id="empty-upload-button" type="button"><span class="upload-plus" aria-hidden="true">+</span><span>Upload Dataset</span></button>
        <p class="upload-formats-caption">CSV · XLSX · PDF · DOCX · XML · screenshots &amp; photos</p>
        <input id="dashboard-upload-input" type="file" accept=".csv,.xlsx,.xls,.pdf,.docx,.xml,image/*" ${state.importMode==="join"?"multiple":""} hidden>
      </div>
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

function getDatasetKind(dataset){
  if(dataset.kind==="joined"||dataset.originalName==="joined-dataset.csv")return "joined";
  if(dataset.kind==="cleaned"||/-cleaned(?:\.[^.]+)?$/i.test(dataset.originalName||"")||/\s-\sCleaned$/i.test(dataset.name||""))return "cleaned";
  return "source";
}

async function renderVault(main) {
  await refreshDatasets();
  const activeFolder=state.workspacePrefs?.folders.find(folder=>folder.id===state.folderFilterId);
  const totalStorage=state.datasets.reduce((total,dataset)=>total+(Number(dataset.size)||0),0);
  main.innerHTML=`<section class="storage-vault">
    <header class="vault-header">
      <div class="vault-heading"><h1>Data Storage Vault</h1><p>Manage your locally stored datasets and folders.</p></div>
      <div class="vault-stats" aria-label="Vault summary">
        <article class="vault-stat"><small>Stored Datasets</small><strong>${state.datasets.length.toLocaleString()}</strong></article>
        <article class="vault-stat"><small>Total Storage</small><strong>${formatBytes(totalStorage)}</strong></article>
        <article class="vault-stat"><small>Active Folder</small><strong title="${escapeHTML(activeFolder?.name||"All folders")}">${escapeHTML(activeFolder?.name||"All folders")}</strong></article>
      </div>
    </header>
    <section class="vault-toolbar" aria-label="Dataset filters">
      <label class="vault-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input id="vault-search" type="search" placeholder="Search datasets" aria-label="Search datasets"></label>
      <div class="vault-filter-pills" id="vault-filters" role="group" aria-label="Dataset category">
        <button type="button" class="active" data-kind="all" aria-pressed="true">All</button>
        <button type="button" data-kind="cleaned" aria-pressed="false">Cleaned</button>
        <button type="button" data-kind="joined" aria-pressed="false">Joined</button>
      </div>
      <select id="vault-sort" class="vault-sort" aria-label="Sort datasets"><option value="latest">Latest</option><option value="name">Name</option><option value="largest">Largest</option></select>
    </section>
    <div class="vault-grid" id="vault-grid"></div>
  </section>`;

  let activeKind="all";
  function renderCards(){
    const query=document.getElementById("vault-search").value.trim().toLowerCase();
    const items=state.datasets.filter(item=>{
      const matchesKind=activeKind==="all"||getDatasetKind(item)===activeKind;
      const matchesFolder=!state.folderFilterId||item.folderId===state.folderFilterId;
      const matchesQuery=`${item.name||""} ${item.originalName||""}`.toLowerCase().includes(query);
      return matchesKind&&matchesFolder&&matchesQuery;
    });
    const sort=document.getElementById("vault-sort").value;
    items.sort((a,b)=>sort==="name"?String(a.name).localeCompare(String(b.name)):sort==="largest"?(Number(b.size)||0)-(Number(a.size)||0):String(b.createdAt).localeCompare(String(a.createdAt)));
    const grid=document.getElementById("vault-grid");
    if(!items.length){
      const emptyTitle=state.datasets.length?"No datasets match these filters":"Your vault is ready";
      const emptyCopy=state.datasets.length?"Try a different search, category, or folder.":"Upload a dataset from the Dashboard to see it here.";
      grid.innerHTML=`<section class="vault-empty"><span class="vault-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h8"/></svg></span><h2>${emptyTitle}</h2><p>${emptyCopy}</p><button class="btn primary vault-dashboard-button" id="vault-go-dashboard" type="button">Go to Dashboard</button></section>`;
      document.getElementById("vault-go-dashboard").onclick=()=>renderPage("dashboard");
      return;
    }
    grid.innerHTML=items.map(item=>{
      const folder=state.workspacePrefs?.folders.find(entry=>entry.id===item.folderId);
      const kind=getDatasetKind(item);
      const kindLabel=kind==="source"?"Dataset":kind==="cleaned"?"Cleaned":"Joined";
      return `<article class="vault-dataset-card">
        <header class="vault-dataset-heading"><div><span class="vault-kind-tag ${kind}">${kindLabel}</span><h2 title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</h2></div><span class="vault-folder-tag" title="${escapeHTML(folder?.name||"Unfiled")}">${escapeHTML(folder?.name||"Unfiled")}</span></header>
        <div class="vault-dataset-meta"><span>${(item.rows||[]).length.toLocaleString()} rows <i>×</i> ${(item.columns||[]).length.toLocaleString()} columns</span><span>${formatBytes(Number(item.size)||0)}</span></div>
        <div class="vault-card-actions"><button class="vault-load-button" data-action="load" data-id="${escapeHTML(item.id)}" type="button">Load</button><button data-action="move-folder" data-id="${escapeHTML(item.id)}" type="button">Move to Folder</button><button class="vault-delete-button" data-action="delete" data-id="${escapeHTML(item.id)}" type="button">Delete</button></div>
      </article>`;
    }).join("");
  }
  document.querySelectorAll("#vault-filters button").forEach(button=>button.onclick=()=>{
    activeKind=button.dataset.kind;
    document.querySelectorAll("#vault-filters button").forEach(filter=>{
      const selected=filter===button;
      filter.classList.toggle("active",selected);
      filter.setAttribute("aria-pressed",String(selected));
    });
    renderCards();
  });
  document.getElementById("vault-search").oninput=renderCards;
  document.getElementById("vault-sort").onchange=renderCards;
  renderCards();

  document.getElementById("vault-grid").onclick=async event=>{
    const button=event.target.closest("button[data-action]");
    if(!button)return;
    const item=state.datasets.find(dataset=>dataset.id===button.dataset.id);
    if(!item)return;
    if(button.dataset.action==="load"){
      state.activeDataset=item;
      renderPage("dashboard");
      return;
    }
    if(button.dataset.action==="move-folder"){
      openModal("Move dataset to folder",`<div class="field"><label for="move-folder-select">Destination folder</label><select class="folder-select" id="move-folder-select">${folderOptions(item.folderId||"")}</select></div>`,`<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" id="confirm-move-folder" type="button">Move to Folder</button>`);
      document.getElementById("confirm-move-folder").onclick=async()=>{
        item.folderId=document.getElementById("move-folder-select").value||"";
        await app.storage.saveDataset(item);
        state.datasets=await app.storage.getAllForUser(app.auth.getSession().id);
        closeModal();await renderVault(main);
        toast(item.folderId?"Dataset moved to folder.":"Dataset moved to Unfiled.");
      };
      return;
    }
    if(button.dataset.action==="delete"){
      openModal("Delete dataset","This removes the dataset from your browser vault.",`<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" id="confirm-delete">Delete</button>`);
      document.getElementById("confirm-delete").onclick=async()=>{
        await app.storage.deleteDataset(item.id);
        state.datasets=state.datasets.filter(dataset=>dataset.id!==item.id);
        if(state.activeDataset?.id===item.id)state.activeDataset=state.datasets[0]||null;
        closeModal();await renderVault(main);toast("Dataset deleted.");
      };
    }
  };
}

function renderETL(main){
  const dataset=state.activeDataset||state.datasets[0]||null;
  if(!dataset){
    main.innerHTML=`<section class="studio-empty-state"><span class="studio-empty-icon" aria-hidden="true">⌘</span><h1>Your cleaning studio is ready</h1><p>Upload datasets on the Dashboard to clean, filter, and join them here.</p><button class="btn primary" id="studio-go-dashboard" type="button">Go to Dashboard</button></section>`;
    document.getElementById("studio-go-dashboard").onclick=()=>renderPage("dashboard");
    return;
  }
  state.activeDataset=dataset;
  const beforeRows=(dataset.rows||[]).map(row=>({...row}));
  let working=beforeRows.map(row=>({...row}));
  const columns=dataset.columns||app.ingestion.inferColumns(working);
  const columnOptions=`<option value="">Select column</option>${columns.map(column=>`<option value="${escapeHTML(column)}">${escapeHTML(column)}</option>`).join("")}`;
  const datasets=state.datasets;
  const sourceAId=state.joinDatasetIds[0]&&datasets.some(item=>item.id===state.joinDatasetIds[0])?state.joinDatasetIds[0]:dataset.id;
  const sourceBId=state.joinDatasetIds.find(id=>id!==sourceAId&&datasets.some(item=>item.id===id))||datasets.find(item=>item.id!==sourceAId)?.id||"";
  const datasetOptions=selectedId=>datasets.map(item=>`<option value="${escapeHTML(item.id)}" ${item.id===selectedId?"selected":""}>${escapeHTML(item.name)}</option>`).join("");
  let removedDuplicates=0,standardizedCells=0;
  main.innerHTML=pageHead("Clean &amp; Join Studio",`${escapeHTML(dataset.name)} · clean and combine your local datasets`)+`
    <section class="studio-workbench" aria-label="Clean and join workbench">
      <article class="studio-panel studio-cleaning-panel">
        <header class="studio-panel-heading"><div><span class="studio-eyebrow">CLEANING RULES</span><h2>Refine your data</h2><p>Choose the rules to apply to the active dataset.</p></div><span class="studio-source-badge">${escapeHTML(dataset.name)}</span></header>
        <div class="studio-rule-list">
          <label class="studio-rule-card"><input id="rule-deduplicate" type="checkbox" checked><span class="studio-rule-copy"><strong>Deduplicate Rows</strong><small>Keep one copy of each identical row.</small></span></label>
          <label class="studio-rule-card"><input id="rule-whitespace" type="checkbox" checked><span class="studio-rule-copy"><strong>Normalize Whitespace</strong><small>Trim edges and collapse repeated spaces.</small></span></label>
          <label class="studio-rule-card"><input id="rule-standardize" type="checkbox" checked><span class="studio-rule-copy"><strong>Spell &amp; Casing Standardization</strong><small>Unify text casing and likely spelling variants.</small></span></label>
          <div class="studio-rule-card studio-rule-field"><span class="studio-rule-copy"><strong>Missing Value Strategy</strong><small>Choose how blank cells are handled.</small></span><select id="missing-strategy" aria-label="Missing Value Strategy"><option value="na">N/A</option><option value="drop">Drop Empty</option><option value="mean">Mean</option></select></div>
          <div class="studio-rule-card studio-filter-rule"><span class="studio-rule-copy"><strong>Row Filter</strong><small>Keep rows matching a value in one column.</small></span><div class="studio-filter-controls"><select id="filter-column" aria-label="Filter column">${columnOptions}</select><input id="filter-text" type="search" placeholder="Search text" aria-label="Row filter search text"></div></div>
        </div>
        <button class="btn primary studio-apply-button" id="apply-cleaning" type="button">Apply Cleaning</button>
      </article>
      <article class="studio-panel studio-join-panel">
        <header class="studio-panel-heading"><div><span class="studio-eyebrow">DATASET JOINER</span><h2>Build a join</h2><p>Select two workspace datasets and how their rows should combine.</p></div><span class="studio-join-icon" aria-hidden="true">⇄</span></header>
        <div class="studio-join-builder">
          <label class="studio-control"><span>Source A</span><select id="join-source-a" aria-label="Source A">${datasetOptions(sourceAId)}</select></label>
          <label class="studio-control"><span>Join Mode</span><select id="join-mode" aria-label="Join Mode"><option value="inner">Inner Join</option><option value="left">Left Join</option><option value="full">Full Outer Join</option><option value="append">Append Rows</option></select></label>
          <label class="studio-control"><span>Source B</span><select id="join-source-b" aria-label="Source B"><option value="">Select a second dataset</option>${datasetOptions(sourceBId)}</select></label>
          <label class="studio-control"><span>Key Column</span><select id="join-key" aria-label="Key Column"><option value="">Select a shared key</option></select></label>
        </div>
        <div class="studio-join-footer"><p class="muted-copy" id="join-hint" aria-live="polite"></p><button class="btn primary" id="run-join" type="button">Join Datasets</button></div>
        <label class="studio-control studio-folder-control"><span>Save joined dataset in</span><select class="folder-select" id="join-folder">${folderOptions(dataset.folderId||"")}</select></label>
      </article>
    </section>
    <section class="studio-comparison" aria-label="Before and after cleaning comparison">
      <header class="studio-comparison-heading"><div><span class="studio-eyebrow">CLEANING PREVIEW</span><h2>Before Cleaning vs. After Cleaning</h2><p>Previewing up to 12 rows from the active dataset.</p></div><button class="btn" id="save-cleaned" type="button">Save Cleaned Dataset</button></header>
      <div class="studio-summary-pills"><span><strong id="removed-duplicates-count">0</strong> duplicates removed</span><span><strong id="standardized-cells-count">0</strong> standardized cells</span><span><strong id="output-rows-count">${working.length.toLocaleString()}</strong> total output rows</span></div>
      <div class="studio-comparison-grid"><article class="studio-preview-card"><h3>Before Cleaning</h3><div class="studio-table-wrap" id="before-preview">${tableHTML(beforeRows,12)}</div></article><article class="studio-preview-card"><h3>After Cleaning</h3><div class="studio-table-wrap" id="after-preview">${tableHTML(working,12)}</div></article></div>
    </section>`;
  const refreshComparison=()=>{
    document.getElementById("after-preview").innerHTML=tableHTML(working,12);
    document.getElementById("removed-duplicates-count").textContent=removedDuplicates.toLocaleString();
    document.getElementById("standardized-cells-count").textContent=standardizedCells.toLocaleString();
    document.getElementById("output-rows-count").textContent=working.length.toLocaleString();
  };
  const countChangedCells=(before,after)=>{
    let count=0;
    for(let index=0;index<Math.min(before.length,after.length);index++){
      const keys=new Set([...Object.keys(before[index]),...Object.keys(after[index])]);
      for(const key of keys)if(!Object.is(before[index][key],after[index][key]))count++;
    }
    return count;
  };
  document.getElementById("apply-cleaning").onclick=()=>{
    const filterColumn=document.getElementById("filter-column").value;
    const filterText=document.getElementById("filter-text").value.trim();
    if(filterText&&!filterColumn){toast("Choose a column for the row filter.");return;}
    working=beforeRows.map(row=>({...row}));
    removedDuplicates=0;standardizedCells=0;
    if(document.getElementById("rule-whitespace").checked){
      const normalized=app.etl.trimWhitespace(working);
      standardizedCells+=countChangedCells(working,normalized);
      working=normalized;
    }
    if(document.getElementById("rule-standardize").checked){
      const standardized=app.etl.standardizeText(working,false);
      standardizedCells+=standardized.normalizedValues;
      working=standardized.rows;
    }
    if(document.getElementById("rule-deduplicate").checked){
      const unique=app.etl.removeDuplicates(working);
      working=unique.rows;removedDuplicates=unique.removed;
    }
    const strategy=document.getElementById("missing-strategy").value;
    const currentColumns=[...new Set(working.flatMap(row=>Object.keys(row||{})))];
    if(strategy==="na")working=app.etl.handleMissing(working,currentColumns,"Custom","N/A");
    if(strategy==="drop")working=app.etl.handleMissing(working,currentColumns,"Drop");
    if(strategy==="mean"){
      for(const column of currentColumns){
        const values=working.map(row=>row[column]).filter(value=>value!=null&&String(value).trim()!=="");
        const numeric=values.length>0&&values.every(value=>Number.isFinite(Number(value)));
        working=app.etl.handleMissing(working,[column],numeric?"Mean":"Custom","N/A");
      }
    }
    if(filterText)working=app.etl.filterRows(working,[{column:filterColumn,operator:"contains",value:filterText}]);
    refreshComparison();state.operations++;
    toast(`Cleaning applied: ${removedDuplicates} duplicates removed; ${standardizedCells} cells standardized.`);
  };
  document.getElementById("save-cleaned").onclick=()=>{
    openModal("Save cleaned dataset",`<div class="field"><label for="cleaned-name">Dataset name</label><input id="cleaned-name" maxlength="80" value="${escapeHTML(`${dataset.name} - Cleaned`)}"></div><div class="field" style="margin-top:12px"><label for="cleaned-folder">Folder</label><select class="folder-select" id="cleaned-folder">${folderOptions(dataset.folderId||"")}</select></div>`,`<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" id="confirm-save-cleaned" type="button">Save dataset</button>`);
    document.getElementById("confirm-save-cleaned").onclick=async()=>{
      const name=document.getElementById("cleaned-name").value.trim();
      if(!name){toast("Enter a dataset name.");return;}
      const cleaned={userId:app.auth.getSession().id,name,originalName:`${name}.csv`,category:"Structured",kind:"cleaned",type:"text/csv",size:new Blob([JSON.stringify(working)]).size,folderId:document.getElementById("cleaned-folder").value,createdAt:new Date().toISOString(),rows:working.map(row=>({...row})),columns:app.ingestion.inferColumns(working)};
      await app.storage.saveDataset(cleaned);state.datasets=await app.storage.getAllForUser(cleaned.userId);state.activeDataset=cleaned;closeModal();renderPage("dashboard");toast("Cleaned dataset saved.");
    };
  };
  const sourceASelect=document.getElementById("join-source-a");
  const sourceBSelect=document.getElementById("join-source-b");
  const joinKeySelect=document.getElementById("join-key");
  const joinModeSelect=document.getElementById("join-mode");
  const joinButton=document.getElementById("run-join");
  const updateJoinKeys=()=>{
    if(sourceASelect.value===sourceBSelect.value&&sourceBSelect.value){
      sourceBSelect.value=datasets.find(item=>item.id!==sourceASelect.value)?.id||"";
    }
    [...sourceBSelect.options].forEach(option=>{option.disabled=Boolean(option.value)&&option.value===sourceASelect.value;});
    const first=datasets.find(item=>item.id===sourceASelect.value);
    const second=datasets.find(item=>item.id===sourceBSelect.value);
    const firstColumns=first?.columns||app.ingestion.inferColumns(first?.rows||[]);
    const secondColumns=second?.columns||app.ingestion.inferColumns(second?.rows||[]);
    const shared=firstColumns.filter(column=>secondColumns.includes(column));
    const mode=joinModeSelect.value;
    const selectedKey=joinKeySelect.value;
    joinKeySelect.innerHTML=`<option value="">Select a shared key</option>${shared.map(column=>`<option value="${escapeHTML(column)}">${escapeHTML(column)}</option>`).join("")}`;
    joinKeySelect.value=shared.includes(selectedKey)?selectedKey:(shared[0]||"");
    joinKeySelect.disabled=mode==="append"||!shared.length;
    joinButton.disabled=!first||!second||first.id===second.id||(mode!=="append"&&!shared.length);
    document.getElementById("join-hint").textContent=datasets.length<2?"Upload at least two datasets on the Dashboard to join them here.":!second?"Choose a second dataset.":mode==="append"?"Append mode combines rows without a shared key.":shared.length?`${shared.length} shared key column(s) available.`:"No shared key columns. Choose Append Rows to combine these datasets.";
  };
  sourceASelect.onchange=updateJoinKeys;sourceBSelect.onchange=updateJoinKeys;joinModeSelect.onchange=updateJoinKeys;updateJoinKeys();
  joinButton.onclick=async()=>{
    const selected=[datasets.find(item=>item.id===sourceASelect.value),datasets.find(item=>item.id===sourceBSelect.value)].filter(Boolean);
    const mode=joinModeSelect.value;
    if(selected.length<2||selected[0].id===selected[1].id){toast("Choose two different workspace datasets.");return;}
    if(mode!=="append"&&!joinKeySelect.value){toast("Choose a shared key column or use Append Rows.");return;}
    try{
      const merged=app.etl.joinMany(selected,joinKeySelect.value,mode);
      const name=selected.map(item=>item.name).join(" + ");
      const joined={userId:app.auth.getSession().id,name,originalName:"joined-dataset.csv",category:"Structured",kind:"joined",type:"text/csv",size:new Blob([JSON.stringify(merged)]).size,folderId:document.getElementById("join-folder").value,createdAt:new Date().toISOString(),rows:merged,columns:app.ingestion.inferColumns(merged)};
      await app.storage.saveDataset(joined);state.datasets=await app.storage.getAllForUser(joined.userId);state.activeDataset=joined;state.joinDatasetIds=[];state.operations++;await renderETL(main);toast(`Joined ${selected.length} datasets into ${merged.length} rows.`);
    }catch(error){toast(error.message);}
  };
}

function renderCopilot(main) {
  if(!state.activeDataset&&state.datasets.length)state.activeDataset=state.datasets[0];
  const dataset=state.activeDataset||null;
  const locked=!hasUploadedDataset();
  const session=app.auth.getSession();
  main.innerHTML=pageHead("AI Decision Co-Pilot","Persona-aware insights based on your active dataset")+`
    <div class="ai-upload-banner" id="ai-upload-banner" ${locked?"":"hidden"}>
      <div><strong>First upload your dataset on Dashboard</strong><span>Your chat room will unlock as soon as your data is ready.</span></div>
      <button class="btn primary" id="ai-go-dashboard" type="button">Go to Dashboard</button>
    </div>
    <div class="chat-layout">
      <section class="card chat-box">
        <div class="card-head"><h3>Interactive data chat</h3><div class="ai-chat-header-actions"><button class="btn" id="copilot-key" type="button">API key</button><span class="ai-lock-badge ${locked?"is-locked":"is-ready"}" id="ai-lock-badge">${locked?"Locked":"Ready"}</span></div></div>
        <div class="quick-prompts" role="group" aria-label="Quick prompts">
          <button type="button" data-ai-prompt="Summarize this dataset" ${locked?"disabled":""}>Summarize data</button>
          <button type="button" data-ai-prompt="What trends should I review?" ${locked?"disabled":""}>Find trends</button>
          <button type="button" data-ai-prompt="What are the data quality risks?" ${locked?"disabled":""}>Data quality risks</button>
          <button type="button" data-ai-prompt="Suggest next actions from this data" ${locked?"disabled":""}>Suggest actions</button>
        </div>
        <div class="messages" id="copilot-messages"><div class="message">${locked?"Your chat room is ready when you upload a dataset.":"Ask me about trends, risks, revenue, or next actions."}</div></div>
        <div class="chat-input"><input id="copilot-question" placeholder="${locked?"Upload a dataset on Dashboard to unlock prompts":"Ask a question about this data"}" ${locked?"disabled":""}><button class="btn primary" id="copilot-send" type="button" ${locked?"disabled":""}>Send</button></div>
      </section>
      <aside><h3>Prioritized recommendations</h3><div class="recommendations" id="copilot-recommendations">${dataset?app.copilot.analyze(dataset.rows||[],session.persona).recommendations.map((text,index)=>`<article class="recommendation"><i>${index+1}</i><span>${escapeHTML(text)}</span></article>`).join(""):`<p class="muted-copy">Upload a dataset to generate recommendations.</p>`}</div></aside>
    </div>`;
  document.getElementById("ai-go-dashboard").onclick=()=>renderPage("dashboard");
  document.getElementById("copilot-key").onclick=()=>openModal("Optional LLM API","Your key is stored only in this browser.","<button class=\"btn\" data-close>Cancel</button><button class=\"btn primary\" id=\"save-api-key\">Save key</button><div class=\"field\" style=\"grid-column:1/-1;margin-top:12px\"><label>OpenAI API key</label><input id=\"api-key-input\" type=\"password\" value=\""+escapeHTML(localStorage.getItem("dataweave_api_key")||"")+"\"</div>");
  const send=async()=>{
    if(!hasUploadedDataset())return;
    const activeDataset=state.activeDataset||state.datasets.find(item=>item.userId===session.id);
    if(!activeDataset)return;
    const input=document.getElementById("copilot-question"),question=input.value.trim();if(!question)return;
    const messages=document.getElementById("copilot-messages");
    messages.insertAdjacentHTML("beforeend",`<div class="message user">${escapeHTML(question)}</div>`);
    input.value="";
    const answer=await app.copilot.ask(question,activeDataset.rows||[],session.persona);
    messages.insertAdjacentHTML("beforeend",`<div class="message">${escapeHTML(answer)}</div>`);
    messages.scrollTop=messages.scrollHeight;
  };
  document.getElementById("copilot-send").onclick=send;
  document.getElementById("copilot-question").onkeydown=e=>{if(e.key==="Enter")send();};
  document.querySelectorAll("[data-ai-prompt]").forEach(button=>button.onclick=()=>{
    if(button.disabled||!hasUploadedDataset())return;
    document.getElementById("copilot-question").value=button.dataset.aiPrompt;
    send();
  });
  window.refreshAiDecisionRoomLock();
}

function exportHistoryKey(userId){return `dataweave_recent_exports_${userId}`;}
function getExportableDatasets(){
  return state.datasets.filter(dataset=>getDatasetKind(dataset)!=="source"||Boolean(dataset.folderId));
}
function getRecentExports(){
  const session=app.auth.getSession();
  if(!session)return [];
  const entries=JSON.parse(localStorage.getItem(exportHistoryKey(session.id))||"[]");
  return Array.isArray(entries)?entries:[];
}
function renderRecentExports(){
  const list=document.getElementById("recent-exports");
  if(!list)return;
  const entries=getRecentExports().slice(0,8);
  if(!entries.length){
    list.innerHTML=`<div class="export-history-empty">Your completed downloads will appear here.</div>`;
    return;
  }
  const labels={xlsx:"Excel",csv:"CSV",pdf:"PDF Report",docx:"Word",xml:"XML"};
  list.innerHTML=entries.map(entry=>`<article class="export-history-row"><span class="export-history-format">${escapeHTML((entry.format||"").toUpperCase())}</span><div class="export-history-name"><strong>${escapeHTML(entry.datasetName||"Dataset")}</strong><small>${escapeHTML(entry.folderName||"Unfiled")} · ${(Number(entry.rows)||0).toLocaleString()} rows</small></div><div class="export-history-meta"><strong>${escapeHTML(labels[entry.format]||String(entry.format||"Export"))} · .${escapeHTML(entry.format||"")}</strong><small>${escapeHTML(new Date(entry.createdAt).toLocaleString())}</small></div></article>`).join("");
}
function renderExports(main){
  const exportableDatasets=getExportableDatasets();
  if(!exportableDatasets.length){
    main.innerHTML=`<section class="export-empty-state"><span class="export-empty-icon" aria-hidden="true">⇧</span><p class="export-eyebrow">FINAL WORKFLOW STAGE</p><h1>Your exports are waiting</h1><p>Upload a dataset on the Dashboard, complete the cleaning workflow, then save a cleaned dataset or move a dataset into a folder before exporting.</p><button class="btn primary" id="exports-go-dashboard" type="button">Go to Dashboard</button></section>`;
    document.getElementById("exports-go-dashboard").onclick=()=>renderPage("dashboard");
    return;
  }
  const activeExportable=exportableDatasets.find(dataset=>dataset.id===state.activeDataset?.id)||exportableDatasets[0];
  const folderName=folderId=>state.workspacePrefs?.folders.find(folder=>folder.id===folderId)?.name||"Unfiled";
  const availableFolderIds=new Set(exportableDatasets.map(dataset=>dataset.folderId).filter(Boolean));
  const folders=(state.workspacePrefs?.folders||[]).filter(folder=>availableFolderIds.has(folder.id));
  const initialFolder=activeExportable.folderId||"unfiled";
  const folderOptions=`<option value="all">All folders</option>${exportableDatasets.some(dataset=>!dataset.folderId)?`<option value="unfiled" ${initialFolder==="unfiled"?"selected":""}>Unfiled</option>`:""}${folders.map(folder=>`<option value="${escapeHTML(folder.id)}" ${folder.id===initialFolder?"selected":""}>${escapeHTML(folder.name)}</option>`).join("")}`;
  main.innerHTML=pageHead("Exports & Reports","Prepare cleaned and saved datasets for download")+`
    <section class="exports-studio">
      <nav class="export-workflow-strip" aria-label="Data workflow">
        <span>01 <b>Dashboard Upload</b></span><i aria-hidden="true">›</i><span>02 <b>4-Step Cleaning</b></span><i aria-hidden="true">›</i><span>03 <b>Folders / Vault</b></span><i aria-hidden="true">›</i><span>04 <b>AI Decision Co-Pilot</b></span><i aria-hidden="true">›</i><span class="current">05 <b>Exports &amp; Reports</b></span>
      </nav>
      <section class="export-source-panel">
        <div class="export-section-heading"><div><span class="export-eyebrow">EXPORT SOURCE</span><h2>Choose a dataset</h2><p>Select a cleaned, joined, or folder-saved dataset to export.</p></div><span class="export-source-count">${exportableDatasets.length.toLocaleString()} available</span></div>
        <div class="export-source-controls">
          <label><span>Folder</span><select id="export-folder">${folderOptions}</select></label>
          <label><span>Source dataset</span><select id="export-source"></select></label>
          <div class="export-source-summary" id="export-source-summary"></div>
        </div>
      </section>
      <section class="export-formats-section" aria-labelledby="export-formats-heading">
        <header class="export-section-heading"><div><span class="export-eyebrow">DOWNLOAD FORMAT</span><h2 id="export-formats-heading">Export your data</h2><p>Choose the format that fits your next step.</p></div></header>
        <div class="export-format-grid">
          <button class="export-format-card" data-format="xlsx" type="button"><span class="export-format-badge">XLSX</span><strong>Excel</strong><small>Spreadsheet workbook</small><b>.xlsx</b></button>
          <button class="export-format-card" data-format="csv" type="button"><span class="export-format-badge">CSV</span><strong>CSV</strong><small>Universal data table</small><b>.csv</b></button>
          <button class="export-format-card" data-format="pdf" type="button"><span class="export-format-badge">PDF</span><strong>PDF Report</strong><small>Insights and data preview</small><b>.pdf</b></button>
          <button class="export-format-card" data-format="docx" type="button"><span class="export-format-badge">DOCX</span><strong>Word</strong><small>Editable report document</small><b>.docx</b></button>
          <button class="export-format-card" data-format="xml" type="button"><span class="export-format-badge">XML</span><strong>XML</strong><small>Structured data format</small><b>.xml</b></button>
        </div>
      </section>
      <section class="export-recent-panel" aria-labelledby="recent-exports-heading"><header class="export-section-heading"><div><span class="export-eyebrow">DOWNLOAD HISTORY</span><h2 id="recent-exports-heading">Recent Exports</h2><p>Latest exports saved in this browser.</p></div></header><div class="export-history-list" id="recent-exports"></div></section>
    </section>`;
  const folderSelect=document.getElementById("export-folder");
  const sourceSelect=document.getElementById("export-source");
  const updateSourcePicker=preferredId=>{
    const folderId=folderSelect.value;
    const matches=exportableDatasets.filter(dataset=>folderId==="all"||(folderId==="unfiled"?!dataset.folderId:dataset.folderId===folderId));
    sourceSelect.innerHTML=matches.map(dataset=>`<option value="${escapeHTML(dataset.id)}">${escapeHTML(dataset.name)} · ${escapeHTML(folderName(dataset.folderId))}</option>`).join("")||`<option value="">No export-ready datasets in this folder</option>`;
    sourceSelect.value=matches.some(dataset=>dataset.id===preferredId)?preferredId:(matches[0]?.id||"");
    updateSourceSummary();
  };
  const updateSourceSummary=()=>{
    const selected=exportableDatasets.find(dataset=>dataset.id===sourceSelect.value);
    const summary=document.getElementById("export-source-summary");
    if(!selected){summary.innerHTML=`<span>No dataset available in this folder.</span>`;return;}
    summary.innerHTML=`<strong>${escapeHTML(selected.name)}</strong><span>${(selected.rows||[]).length.toLocaleString()} rows · ${(selected.columns||app.ingestion.inferColumns(selected.rows||[])).length.toLocaleString()} columns</span><small>${escapeHTML(folderName(selected.folderId))}</small>`;
  };
  folderSelect.onchange=()=>updateSourcePicker();
  sourceSelect.onchange=updateSourceSummary;
  updateSourcePicker(activeExportable.id);
  document.querySelectorAll(".export-format-card").forEach(button=>button.onclick=()=>{
    const selected=exportableDatasets.find(dataset=>dataset.id===sourceSelect.value);
    if(!selected){toast("Choose an export-ready dataset first.");return;}
    exportDataset(button.dataset.format,selected);
  });
  renderRecentExports();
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
      accountsToRemove.forEach(user=>{
        localStorage.removeItem(workspacePrefsKey(user.id));
        localStorage.removeItem(exportHistoryKey(user.id));
      });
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

async function exportDataset(format,dataset=state.activeDataset){
  if(!dataset)return toast("No active dataset.");
  const session=app.auth.getSession();
  if(!session)return toast("Sign in before exporting a dataset.");
  const rows=dataset.rows||[],name=(dataset.name||"dataweave").replace(/[^a-z0-9-_]+/gi,"-");
  const insights=app.copilot.analyze(rows,session.persona).recommendations;
  const exporters={
    csv:()=>app.exporter.exportCSV(rows,name),
    xml:()=>app.exporter.exportXML(rows,name),
    xlsx:()=>app.exporter.exportExcel(rows,name),
    pdf:()=>app.exporter.exportPDF(rows,insights,name),
    docx:()=>app.exporter.exportDOCX(rows,insights,name)
  };
  if(!exporters[format])return toast(`Unsupported export format: ${format}.`);
  try{
    await exporters[format]();
    const key=exportHistoryKey(session.id);
    const savedHistory=JSON.parse(localStorage.getItem(key)||"[]");
    const history=Array.isArray(savedHistory)?savedHistory:[];
    const folder=state.workspacePrefs?.folders.find(item=>item.id===dataset.folderId);
    history.unshift({
      datasetName:dataset.name||"Dataset",
      folderName:folder?.name||"Unfiled",
      format,
      rows:rows.length,
      createdAt:new Date().toISOString()
    });
    localStorage.setItem(key,JSON.stringify(history.slice(0,8)));
    renderRecentExports();
    toast(`Preparing ${format.toUpperCase()} export.`);
  }catch(error){toast(error.message);}
}

start().catch(error=>{
  console.error("Could not start DataWeave:",error);
  toast("DataWeave could not start. Check the browser console for details.");
});
