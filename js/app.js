const app=window.DataWeave;
const state={page:"dashboard",activeDataset:null,datasets:[],operations:0,activeChart:null};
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
  document.getElementById("auth-view").hidden=true;
  document.getElementById("welcome-view").hidden=true;
  document.getElementById("app-shell").hidden=false;
  document.getElementById("header-name").textContent=user.name;
  document.getElementById("header-email").textContent=user.email;
  document.querySelector(".avatar").textContent=user.name.charAt(0).toUpperCase();
  state.datasets=await app.storage.seedDemoDatasets(user.id);
  state.activeDataset=state.datasets[0];
  renderPage("dashboard");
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
    sidebarUpload.click();
  });
  sidebarUpload.onchange=async event=>{
    const files=event.target.files;
    if(!files.length)return;
    const session=app.auth.getSession();
    if(!session){toast("Sign in before uploading files.");return;}
    try{
      const uploaded=await app.ingestion.ingestFiles(files,session.id);
      if(!uploaded.length){toast("No supported files were imported.");return;}
      state.datasets.push(...uploaded);
      state.activeDataset=uploaded[uploaded.length-1];
      state.operations++;
      renderPage("dashboard");
      toast(`${uploaded.length} dataset(s) ingested.`);
    }catch(error){toast(error.message);}
    finally{sidebarUpload.value="";}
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

function renderDashboard(main) {
  const dataset=state.activeDataset;
  const monthly=[["Jan",18,12,8],["Feb",23,14,10],["Mar",20,18,12],["Apr",31,18,12],["May",28,21,14],["Jun",36,22,14],["Jul",33,26,17],["Aug",43,27,18],["Sep",48,30,18]];
  const countries=[
    {flag:"🇺🇸",name:"United States",channel:"Organic",percent:"32.87%",total:"24,250"},
    {flag:"🇬🇧",name:"United Kingdom",channel:"Referral",percent:"18.42%",total:"13,580"},
    {flag:"🇧🇩",name:"Bangladesh",channel:"Direct",percent:"14.19%",total:"10,402"},
    {flag:"🇩🇪",name:"Germany",channel:"Invalid",percent:"9.66%",total:"7,089"},
    {flag:"🇮🇳",name:"India",channel:"Organic",percent:"8.92%",total:"6,540"},
    {flag:"🇦🇺",name:"Australia",channel:"Referral",percent:"6.14%",total:"4,508"}
  ];
  const channelRows=[
    {icon:"S",name:"Search",percent:"48.36%",total:"35,642",color:"indigo"},
    {icon:"D",name:"Direct",percent:"32.87%",total:"24,250",color:"amber"},
    {icon:"R",name:"Referral",percent:"28.30%",total:"20,871",color:"lavender"}
  ];
  const mapSvg=`<svg id="dashboard-map-svg" viewBox="0 0 760 330" role="img" aria-label="World map showing traffic by region">
    <path class="map-lavender" d="m66 85 34-28 33 4 24-16 37 10 24 20 24 4 21 24-13 18 12 16-23 13-9 24-21 8-11 24-20-5-14-26-19-9-13-24-20-9-16-23-24-9-6-21Zm154 9 14-9 10 9-11 10Zm27 29 22 5 10 16-9 19-17-2-8-17Z"/>
    <path class="map-amber" d="m219 204 21 10 14 20-7 19 10 21-9 24-14 17-11-18-4-25-14-18 4-25-12-15Z"/>
    <path class="map-indigo" d="m329 91 28-17 31 5 18-13 28 8 21-9 34 8 17-8 39 12 16-4 30 18 35-2 23 14-15 17-27 4-13 16-25-4-21 12-24-8-15 10-29-9-17 11-27-8-15 15-27-9-11-19-25-5-14-19-29-3Zm64 62 25-8 22 11-3 15-24 5-18-9Zm107 47 20-6 21 7 12 18-17 12-21-9-17-12Z"/>
    <path class="map-lavender" d="m357 163 29-8 25 12 9 24-10 21-8 24-17 31-16-8-9-27-15-23-6-26 13-20Z"/>
    <path class="map-amber" d="m619 250 26-9 26 9 17 20-13 18-30 3-25-15Z"/>
    <path class="map-lavender" d="m705 116 11-6 8 8-7 9-12-3Z"/>
  </svg>`;
  const metrics=[
    {label:"Conversion Rate",value:"82.33%",change:"+8.73%",kind:"positive",caption:"Compared with previous period",icon:"M4 17l5-5 4 3 7-8M14 7h6v6"},
    {label:"Invalid Traffic",value:"13.96%",change:"-7.32%",kind:"negative",caption:"Compared with previous period",icon:"M4 7l5 5 4-3 7 8M14 17h6v-6"},
    {label:"Estimated Savings",value:"$45,562",change:"+9.72%",kind:"positive",caption:"Value protected this period",icon:"M12 3v18m5-14H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"}
  ];
  const bars=monthly.map(([month,indigo,amber,gold])=>`<div class="month-column"><div class="bar-stack"><i class="bar-indigo" style="height:${indigo}%"></i><i class="bar-amber" style="height:${amber}%"></i><i class="bar-gold" style="height:${gold}%"></i></div><span>${month}</span></div>`).join("");
  main.innerHTML=`
    <section class="dashboard-view">
      <header class="dashboard-subheader">
        <div><h1>Dashboard</h1><p>${dataset?`Workspace overview · ${escapeHTML(dataset.name)}`:"Your traffic and performance at a glance"}</p></div>
        <div class="dashboard-controls">
          <label class="dashboard-range">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
            <select id="date-filter" aria-label="Date range"><option>10 Feb - 21 Nov 2026</option><option>Last 30 days</option><option>Last 7 days</option></select>
            <span aria-hidden="true">⌄</span>
          </label>
          <button class="btn primary dashboard-export" id="dashboard-export" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></svg>Export Data</button>
        </div>
      </header>
      <section class="dashboard-kpis" aria-label="Performance summary">
        ${metrics.map(metric=>`<article class="metric-card"><div class="metric-top"><span>${metric.label}</span><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${metric.icon}"/></svg></span></div><div class="metric-reading"><strong>${metric.value}</strong><span class="metric-change ${metric.kind}">${metric.kind==="positive"?"↑":"↓"} ${metric.change}</span></div><small class="metric-caption">${metric.caption}</small></article>`).join("")}
      </section>
      <section class="dashboard-middle-grid">
        <article class="dashboard-card analytics-card">
          <header class="dashboard-card-head"><div><h2>Analytics</h2><p>Performance overview</p></div><select id="analytics-period" aria-label="Analytics period"><option>Monthly</option><option>Quarterly</option><option>Yearly</option></select></header>
          <div class="analytics-summaries">
            <div><small>Total Sessions</small><strong>12,125</strong><span class="summary-change">↑ 8.7%</span></div>
            <div><small>New Visitors</small><strong>4,125</strong><span class="summary-change">↑ 4.7%</span></div>
            <div class="chart-legend"><span><i class="legend-indigo"></i>Sessions</span><span><i class="legend-amber"></i>Returning</span><span><i class="legend-gold"></i>Other</span></div>
          </div>
          <div class="stacked-chart" role="img" aria-label="Stacked monthly traffic bars from January to September with a scale from zero to 500 thousand">
            <div class="chart-y-labels"><span>500k</span><span>375k</span><span>250k</span><span>125k</span><span>0k</span></div>
            <div class="chart-plot"><div class="chart-guides"><i></i><i></i><i></i><i></i><i></i></div><div class="chart-bars">${bars}</div></div>
          </div>
        </article>
        <article class="dashboard-card channels-card">
          <header class="dashboard-card-head"><div><h2>Traffic by Top Channels</h2><p>Source performance</p></div><button class="panel-menu" type="button" aria-label="Channel options">•••</button></header>
          <div class="channel-callouts">${channelRows.map(row=>`<div><strong>${row.percent}</strong><small>${row.name}</small></div>`).join("")}</div>
          <div class="channel-detail">
            <div class="channel-meter" aria-hidden="true"><i class="meter-indigo"></i><i class="meter-amber"></i><i class="meter-lavender"></i></div>
            <div class="channel-table-wrap"><table class="dashboard-table"><thead><tr><th>Channels</th><th>Percent</th><th>Totals</th></tr></thead><tbody>${channelRows.map(row=>`<tr><td><span class="channel-badge ${row.color}">${row.icon}</span>${row.name}</td><td>${row.percent}</td><td>${row.total}</td></tr>`).join("")}</tbody></table></div>
          </div>
        </article>
      </section>
      <section class="dashboard-lower-grid">
        <article class="dashboard-card countries-card">
          <header class="dashboard-card-head country-heading"><div><h2>Traffic by Top Countries</h2><p>Where your visitors come from</p></div><label class="country-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input id="country-search" type="search" placeholder="Search"></label></header>
          <div class="country-tabs" id="dashboard-country-tabs"><button class="active" data-channel="All">All</button><button data-channel="Organic">Organic</button><button data-channel="Referral">Referral</button><button data-channel="Invalid">Invalid</button><button data-channel="Direct">Direct</button></div>
          <div class="country-table-wrap"><table class="dashboard-table country-table"><thead><tr><th>Countries</th><th>Percent</th><th>Totals</th></tr></thead><tbody id="dashboard-country-rows"></tbody></table></div>
        </article>
        <article class="dashboard-card map-card">
          <header class="dashboard-card-head"><div><h2>Countries <span class="map-count">(124)</span></h2><p>Global traffic distribution</p></div><button class="panel-menu" type="button" aria-label="Map options">•••</button></header>
          <div class="dashboard-map">${mapSvg}</div>
          <div class="map-legend"><span><i class="map-legend-indigo"></i>High traffic</span><span><i class="map-legend-amber"></i>Growing</span><span><i class="map-legend-lavender"></i>Other</span></div>
          <div class="map-zoom"><button type="button" data-zoom="in" aria-label="Zoom in">+</button><button type="button" data-zoom="out" aria-label="Zoom out">−</button></div>
        </article>
      </section>
    </section>`;
  document.getElementById("dashboard-export").onclick=openExportModal;
  const countryRows=document.getElementById("dashboard-country-rows");
  let activeChannel="All";
  const renderCountries=()=>{
    const query=document.getElementById("country-search").value.trim().toLowerCase();
    const filtered=countries.filter(country=>(activeChannel==="All"||country.channel===activeChannel)&&country.name.toLowerCase().includes(query));
    countryRows.innerHTML=filtered.length?filtered.map(country=>`<tr><td><span class="country-flag">${country.flag}</span>${country.name}</td><td>${country.percent}</td><td>${country.total}</td></tr>`).join(""):`<tr><td colspan="3" class="country-empty">No countries match this filter.</td></tr>`;
  };
  document.getElementById("country-search").oninput=renderCountries;
  document.querySelectorAll("#dashboard-country-tabs button").forEach(button=>button.onclick=()=>{
    activeChannel=button.dataset.channel;
    document.querySelectorAll("#dashboard-country-tabs button").forEach(tab=>tab.classList.toggle("active",tab===button));
    renderCountries();
  });
  renderCountries();
  let mapZoom=1;
  document.querySelectorAll(".map-zoom button").forEach(button=>button.onclick=()=>{
    mapZoom=Math.max(.85,Math.min(1.3,mapZoom+(button.dataset.zoom==="in"?.1:-.1)));
    document.getElementById("dashboard-map-svg").style.transform=`scale(${mapZoom})`;
  });
}

async function refreshDatasets() {
  const session=app.auth.getSession();
  state.datasets=await app.storage.getAllForUser(session.id);
  if(!state.activeDataset&&state.datasets.length)state.activeDataset=state.datasets[0];
}

async function renderVault(main) {
  await refreshDatasets();
  main.innerHTML=pageHead("Data Storage Vault","All datasets stored locally in your browser")+`
    <label class="upload-zone" id="vault-upload" style="min-height:145px"><input type="file" accept=".csv,.xlsx,.xls,.pdf,.docx" multiple><div><h3>Upload new datasets</h3><p>Drag and drop or browse files</p></div></label>
    <div class="vault-toolbar" style="margin-top:16px"><input id="vault-search" type="search" placeholder="Search datasets" style="flex:1"><select id="vault-sort"><option value="latest">Latest</option><option value="name">Name</option><option value="size">Size</option></select></div>
    <div class="tabs" id="vault-tabs"><button class="tab active" data-category="All">All Datasets</button><button class="tab" data-category="Raw">Raw</button><button class="tab" data-category="Unstructured">Unstructured</button><button class="tab" data-category="Structured">Structured / Cleaned</button></div>
    <div class="dataset-grid" id="dataset-grid"></div>`;

  let category="All";
  function renderCards(){
    const query=document.getElementById("vault-search").value.toLowerCase();
    let items=state.datasets.filter(item=>(category==="All"||item.category===category)&&item.name.toLowerCase().includes(query));
    const sort=document.getElementById("vault-sort").value;
    items.sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="size"?b.size-a.size:String(b.createdAt).localeCompare(String(a.createdAt)));
    document.getElementById("dataset-grid").innerHTML=items.length?items.map(item=>`<article class="dataset-card"><small class="meta">${escapeHTML(item.category)} · ${new Date(item.createdAt).toLocaleDateString()}</small><h3>${escapeHTML(item.name)}</h3><div class="meta">${(item.rows||[]).length} rows · ${(item.columns||[]).length} columns · ${Math.round((item.size||0)/1024)} KB</div><div class="dataset-actions"><button data-action="visualize" data-id="${item.id}">Visualize</button><button data-action="etl" data-id="${item.id}">Open in ETL</button><button data-action="rename" data-id="${item.id}">Rename</button><button data-action="delete" data-id="${item.id}">Delete</button></div></article>`).join(""):`<div class="card">No datasets match this filter.</div>`;
  }
  document.querySelectorAll("#vault-tabs .tab").forEach(tab=>tab.onclick=()=>{document.querySelectorAll("#vault-tabs .tab").forEach(item=>item.classList.remove("active"));tab.classList.add("active");category=tab.dataset.category;renderCards();});
  document.getElementById("vault-search").oninput=renderCards;
  document.getElementById("vault-sort").onchange=renderCards;
  renderCards();

  document.getElementById("dataset-grid").onclick=async event=>{
    const button=event.target.closest("button[data-action]");
    if(!button)return;
    const item=state.datasets.find(dataset=>dataset.id===button.dataset.id);
    if(button.dataset.action==="visualize"){state.activeDataset=item;renderPage("dashboard");}
    if(button.dataset.action==="etl"){state.activeDataset=item;renderPage("etl");}
    if(button.dataset.action==="rename"){
      openModal("Rename dataset",`<div class="field"><label>Dataset name</label><input id="rename-name" value="${escapeHTML(item.name)}"></div>`,`<button class="btn" data-close>Cancel</button><button class="btn primary" id="confirm-rename">Save name</button>`);
      document.getElementById("confirm-rename").onclick=async()=>{item.name=document.getElementById("rename-name").value.trim()||item.name;await app.storage.saveDataset(item);closeModal();renderVault(main);toast("Dataset renamed.");};
    }
    if(button.dataset.action==="delete"){
      openModal("Delete dataset","This removes the dataset from your browser vault.",`<button class="btn" data-close>Cancel</button><button class="btn primary" id="confirm-delete">Delete</button>`);
      document.getElementById("confirm-delete").onclick=async()=>{await app.storage.deleteDataset(item.id);if(state.activeDataset?.id===item.id)state.activeDataset=null;closeModal();await renderVault(main);toast("Dataset deleted.");};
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
    try{const uploaded=await app.ingestion.ingestFiles(files,app.auth.getSession().id);state.datasets.push(...uploaded);state.activeDataset=uploaded.at(-1);await renderVault(main);toast(`${uploaded.length} dataset(s) uploaded.`);}catch(error){toast(error.message);}
  }
}

function renderETL(main) {
  const dataset=state.activeDataset;
  if(!dataset)return renderDashboard(main);
  let working=(dataset.rows||[]).map(row=>({...row}));
  const columns=dataset.columns||Object.keys(working[0]||{});
  main.innerHTML=pageHead("ETL & Join Studio","Clean, filter, and merge datasets without code")+`
    <div class="etl-grid">
      <aside class="card control-card">
        <h3>Cleaning controls</h3>
        <label class="field"><span>Missing values</span><select id="missing-strategy"><option>Drop</option><option>Mean</option><option>Median</option><option>Mode</option><option>Custom</option></select></label>
        <label class="field"><span>Custom value</span><input id="custom-value" placeholder="e.g. 0 or Unknown"></label>
        <label class="field"><span>Column for missing values</span><select id="missing-column">${columns.map(column=>`<option>${escapeHTML(column)}</option>`).join("")}</select></label>
        <button class="btn primary full-width" id="remove-duplicates">Remove duplicates</button>
        <div class="stat-row"><article><b id="before-count">${working.length}</b><small>Before</small></article><article><b id="after-count">${working.length}</b><small>After</small></article><article><b id="removed-count">0</b><small>Removed</small></article></div>
        <button class="btn full-width" id="trim-values" style="margin-bottom:8px">Trim whitespace</button>
        <button class="btn full-width" id="apply-missing">Handle missing</button>
        <h3 style="margin-top:22px">Filter rows</h3>
        <label class="field"><span>Column</span><select id="filter-column">${columns.map(column=>`<option>${escapeHTML(column)}</option>`).join("")}</select></label>
        <label class="field"><span>Operator</span><select id="filter-operator"><option>==</option><option>!=</option><option>&gt;</option><option>&lt;</option><option>&gt;=</option><option>&lt;=</option><option>contains</option></select></label>
        <label class="field"><span>Value</span><input id="filter-value"></label>
        <button class="btn full-width" id="apply-filter">Apply filter</button>
      </aside>
      <article class="card"><div class="card-head"><h3>Dataset preview</h3><button class="btn" id="save-cleaned">Save cleaned dataset</button></div><div class="preview-table">${tableHTML(working,50)}</div></article>
    </div>
    <div class="card" style="margin-top:20px"><div class="card-head"><h3>Visual join studio</h3></div><div class="toolbar"><select id="join-b"><option value="">Dataset B</option></select><select id="join-a-key"></select><select id="join-b-key"></select><select id="join-mode"><option value="inner">Inner Join</option><option value="left">Left Join</option><option value="right">Right Join</option><option value="full">Full Outer Join</option><option value="append">Append Rows</option></select><button class="btn primary" id="run-join">Run merge</button></div></div>`;

  refreshJoinOptions();
  async function refreshJoinOptions(){
    await refreshDatasets();
    const joinB=document.getElementById("join-b");
    joinB.innerHTML=`<option value="">Dataset B</option>${state.datasets.filter(item=>item.id!==dataset.id).map(item=>`<option value="${item.id}">${escapeHTML(item.name)}</option>`).join("")}`;
  }
  const refreshPreview=()=>{document.querySelector(".preview-table").innerHTML=tableHTML(working,50);document.getElementById("after-count").textContent=working.length;};
  document.getElementById("remove-duplicates").onclick=()=>{const result=app.etl.removeDuplicates(working);working=result.rows;document.getElementById("removed-count").textContent=result.removed;refreshPreview();state.operations++;toast(`${result.removed} duplicate rows removed.`);};
  document.getElementById("trim-values").onclick=()=>{working=app.etl.trimWhitespace(working);refreshPreview();toast("Whitespace trimmed.");};
  document.getElementById("apply-missing").onclick=()=>{const strategy=document.getElementById("missing-strategy").value,column=document.getElementById("missing-column").value,custom=document.getElementById("custom-value").value;working=app.etl.handleMissing(working,[column],strategy,custom);refreshPreview();state.operations++;toast("Missing values handled.");};
  document.getElementById("apply-filter").onclick=()=>{const conditions=[{column:document.getElementById("filter-column").value,operator:document.getElementById("filter-operator").value,value:document.getElementById("filter-value").value}];working=app.etl.filterRows(working,conditions);refreshPreview();toast(`${working.length} matching rows.`);};
  document.getElementById("save-cleaned").onclick=async()=>{
    const cleaned={userId:app.auth.getSession().id,name:`${dataset.name} - Cleaned`,originalName:`${dataset.name}-cleaned.csv`,category:"Structured",type:"text/csv",size:JSON.stringify(working).length,createdAt:new Date().toISOString(),rows:working,columns:Object.keys(working[0]||{})};
    await app.storage.saveDataset(cleaned);state.activeDataset=cleaned;state.operations++;toast("Cleaned dataset saved to the vault.");
  };
  const joinB=document.getElementById("join-b"),aKey=document.getElementById("join-a-key"),bKey=document.getElementById("join-b-key");
  aKey.innerHTML=columns.map(column=>`<option>${escapeHTML(column)}</option>`).join("");
  joinB.onchange=()=>{const item=state.datasets.find(dataset=>dataset.id===joinB.value);bKey.innerHTML=(item?.columns||Object.keys(item?.rows?.[0]||{})).map(column=>`<option>${escapeHTML(column)}</option>`).join("");};
  document.getElementById("run-join").onclick=async()=>{
    const other=state.datasets.find(item=>item.id===joinB.value);
    if(!other)return toast("Select Dataset B.");
    const mode=document.getElementById("join-mode").value;
    const merged=mode==="append"?[...working,...(other.rows||[])]:app.etl.joinRows(working,other.rows||[],aKey.value,bKey.value,mode);
    const joined={userId:app.auth.getSession().id,name:`${dataset.name} + ${other.name}`,originalName:"joined-dataset.csv",category:"Structured",type:"text/csv",size:JSON.stringify(merged).length,createdAt:new Date().toISOString(),rows:merged,columns:Object.keys(merged[0]||{})};
    await app.storage.saveDataset(joined);state.activeDataset=joined;state.operations++;renderDashboard(document.getElementById("main-content"));toast("Merge complete and saved.");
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
  main.innerHTML=pageHead("Exports & Reports","Download the active or cleaned dataset")+`<div class="card"><div class="modal-actions"><button class="export-option" data-format="csv"><strong>CSV</strong><br><small>Clean comma-separated file</small></button><button class="export-option" data-format="xlsx"><strong>Excel</strong><br><small>Formatted workbook</small></button><button class="export-option" data-format="pdf"><strong>PDF Report</strong><br><small>KPI and insight report</small></button><button class="export-option" data-format="docx"><strong>Word Report</strong><br><small>Editable analysis document</small></button></div></div>`;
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
  openModal("Export Data","Choose a format for the active dataset.","<button class=\"export-option\" data-modal-format=\"csv\"><strong>CSV</strong></button><button class=\"export-option\" data-modal-format=\"xlsx\"><strong>Excel</strong></button><button class=\"export-option\" data-modal-format=\"pdf\"><strong>PDF</strong></button><button class=\"export-option\" data-modal-format=\"docx\"><strong>Word</strong></button>");
  document.querySelectorAll("[data-modal-format]").forEach(button=>button.onclick=()=>{exportDataset(button.dataset.modalFormat);closeModal();});
}

function exportDataset(format){
  const dataset=state.activeDataset;if(!dataset)return toast("No active dataset.");
  const rows=dataset.rows||[],name=(dataset.name||"dataweave").replace(/[^a-z0-9-_]+/gi,"-");
  const insights=app.copilot.analyze(rows,app.auth.getSession()?.persona).recommendations;
  try{
    if(format==="csv")app.exporter.exportCSV(rows,name);
    if(format==="xlsx")app.exporter.exportExcel(rows,name);
    if(format==="pdf")app.exporter.exportPDF(rows,insights,name);
    if(format==="docx")app.exporter.exportDOCX(rows,insights,name);
    toast(`Preparing ${format.toUpperCase()} export.`);
  }catch(error){toast(error.message);}
}

start().catch(error=>{
  console.error("Could not start DataWeave:",error);
  toast("DataWeave could not start. Check the browser console for details.");
});
