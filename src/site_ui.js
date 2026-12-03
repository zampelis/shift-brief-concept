// ===================== Shared pieces for the pages under Site and Plan and ask =====================
const SITEV=new Set(["locations","racks","coverage","trends","ask","watch","planning","safety","counts","signal","floormap","steel"]);
const NAVOF={watch:"ask"};
const PEOPLE=["Priya","Marek","Dan","Tom","Sam","Nadia"];
Object.assign(S,{stasks:[],tn:0,clkm:441,whole:true,
 L:{f:{state:"need"},sel:new Set(),cur:null,act:0,top:0,define:false,def:null,tab:"scan"},
 R:{aisle:null,loc:null,view:"results"},Q:{q:""},T:{period:14,step:"night"},
 A:{turns:[],watch:null},P:{tool:"fast",sel:new Set(),open:null},F:{sel:null,kind:"all",st:{}},K:{tab:"pick",client:"",q:{}}});
const siteClock=()=>hhmm(++S.clkm); // the site clock moves on a minute each time Sam sends something
const n0=n=>Number(n).toLocaleString("en-GB");
const pct=(a,b,d)=>b?(Math.round(a/b*Math.pow(10,(d||0)+2))/Math.pow(10,d||0)):0;
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const low=s=>s.charAt(0).toLowerCase()+s.slice(1);
const aisleIdOf=c=>String(c).replace(/-\d+-[A-Z]$/,"");
const aisleRec=id=>Site.layout().aisles.find(a=>a.id===id);
function hiTxt(t,at,len){t=String(t);if(at==null||at<0)return esc(t);return esc(t.slice(0,at))+"<mark>"+esc(t.slice(at,at+len))+"</mark>"+esc(t.slice(at+len))}

function siteTop(){return S.sc==="live"?liveTop():""}
function siteHead(h1,lede,search){return siteTop()+(search?searchBar():"")+`<h1>${h1}</h1>${lede?`<p class="lede">${lede}</p>`:""}`}

// ---------- F3. Search: a location, a pallet label or a product ----------
function searchBar(){return `<form class="sbar" role="search" onsubmit="return false" aria-label="Find on the site"><label for="q">${isLive()?"Find a location or a pallet label":"Find a location, a pallet label or a product"}</label>
 <input id="q" type="search" autocomplete="off" spellcheck="false" value="${esc(S.Q.q)}" aria-controls="sres" aria-expanded="false" aria-describedby="qhint" placeholder="${isLive()?"For example B-14-06-C or 00417":"For example B-14-06-C, 00417 or oat drink"}">
 <span id="qhint" class="sr">Results appear below as you type. Press the down arrow to move into them.</span>
 <div id="sres" class="panel sres" hidden></div></form>`}
let QT=null;
function mountSearch(){const q=$("#q");if(!q)return;
 q.addEventListener("input",()=>{clearTimeout(QT);QT=setTimeout(runSearch,120)});
 q.addEventListener("keydown",e=>{if(e.key==="ArrowDown"){const b=$("#sres:not([hidden]) li button");if(b){e.preventDefault();b.focus()}}else if(e.key==="Escape"){closeSearch(true)}});
 $("#sres").addEventListener("keydown",e=>{const bs=[...document.querySelectorAll("#sres li button")],i=bs.indexOf(document.activeElement);if(i<0)return;
  if(e.key==="ArrowDown"&&i<bs.length-1){e.preventDefault();bs[i+1].focus()}else if(e.key==="ArrowUp"){e.preventDefault();i?bs[i-1].focus():q.focus()}else if(e.key==="Escape"){closeSearch(true)}});
 if(S.Q.q&&S.Q.open)runSearch()}
document.addEventListener("click",e=>searchOutside(e));
function searchOutside(e){const f=$(".sbar");if(f&&!f.contains(e.target))closeSearch(false)}
function closeSearch(focus){const b=$("#sres");if(b)b.hidden=true;S.Q.open=false;const q=$("#q");if(q){q.setAttribute("aria-expanded","false");if(focus)q.focus()}}
function runSearch(){const q=$("#q");if(!q)return;S.Q.q=q.value;const box=$("#sres");
 if(q.value.trim().length<2){box.hidden=true;q.setAttribute("aria-expanded","false");S.Q.open=false;return}
 const r=Site.search(q.value,20);
 box.innerHTML=`<p class="sh" role="status">${r.total?`${n0(r.total)} match${r.total>1?"es":""}${r.total>r.rows.length?`, showing the first ${r.rows.length}`:""}`:"Nothing on the site matches that"}</p>
  <ol>${r.rows.map(x=>{const L=Site.location(x.code);
   return `<li>${x.kind==="location"?`<span class="plate">${hiTxt(x.code,x.at,x.len)}</span><span class="what">${srWhat(L)}</span>`:`${plate(x.code)}<span class="what">${hiTxt(x.text,x.at,x.len)}</span>`}
    <button class="btn sm" type="button" onclick="openFound('${x.code}')" aria-label="Open ${x.code}">Open</button>${smk(L.show,true)}</li>`}).join("")}</ol>`;
 box.hidden=false;S.Q.open=true;q.setAttribute("aria-expanded","true");say(r.total?`${r.total} matches`:"No matches")}
function srWhat(L){const saw=L.cov==="rule"?"not scanned, by rule":L.cov==="blocked"?"the scan could not see in":!L.reading?"not scanned yet":L.reading.saw==="Empty"?"the scan found it empty":"the scan saw "+low(L.reading.saw);
 return esc(`WMS lists ${low(L.wms.text)}, ${saw}${L.stale?` on ${dayShort(L.reading.seen.o)}`:""}`)}
function openFound(cd){S.Q.open=false;rkOpenLoc(cd)}

// ---------- The record of one location: the existing record, with tabs, a note and an owner ----------
function locRecord(cd,from){const r=Site.location(cd);if(!r)return `<p>That location does not exist on this site.</p>`;
 const rd=r.reading,old=r.stale||r.cov==="blocked",lay=Site.layout(),T=S.L.tab;
 // when the robot recorded it: seen, or passed when it could not see in, or nothing at all; and when it arrived, if later
 const robotWhen=r.cov==="rule"||!rd||!rd.seen?"not scanned":r.cov==="blocked"?`passed ${whenTxt(r.attempt.seen)}`:`${r.stale?"last seen":"seen"} ${whenTxt(rd.seen)}`;
 const robotAlso=r.cov!=="blocked"&&r.cov!=="rule"&&rd&&rd.seen&&rd.recv&&rd.recv.m!==rd.seen.m?"arrived "+hhmm(rd.recv.m):"";
 const sawNow=r.cov==="rule"?"No reading":r.cov==="blocked"?"Could not see":!rd?"Not scanned yet":rd.saw;
 const title=r.cov==="scanned"&&rd.label?`Pallet ${rd.label}`:r.cov==="scanned"&&rd.state==="person"?"Label not read":r.cov==="blocked"?"Not seen":r.cov==="rule"?"Not scanned":"";
 const h=r.hist,hg=h.groups;
 return `<div class="rec">
  <h2 tabindex="-1" id="recH">${title?`<span>${title}</span>`:""}${plate(r.code)}${from==="list"?`<button class="link close" onclick="locClose()">Close</button>`:""}</h2>
  <p class="out">${smk(r.show)}${r.stale?`<span class="muted">From the reading of ${dayLong(rd.seen.o)}</span>`:""}</p>
  ${evCmp([{src:"Robot",val:sawNow,when:robotWhen,also:robotAlso},{src:"WMS",val:r.wms.text,when:r.live?(r.wms.text==="Not sent yet"?"no data yet":`as it stands at ${hhmm(lay.wmsRead.m)}`):`read ${hhmm(lay.wmsRead.m)} today`}])}
  <p class="sent">${esc(r.sentence)}</p>
  <dl class="facts"><dt>How old this reading is</dt><dd>${r.age}${r.cov==="blocked"&&rd?`, from ${whenTxt(rd.seen)}`:""}</dd>
   <dt>Occupancy</dt><dd>${r.occ==="Not known"?mk("m-unk","Not known"):esc(r.occ)}${r.fill!=null?`, about ${r.fill}% of the space`:""}</dd>
   ${r.product&&(r.occ!=="Empty"||r.wms.label)?`<dt>Product</dt><dd>Line ${r.product.no}, ${esc(r.product.name)}. ${esc(r.product.client)}.</dd>`:""}
   ${r.put?`<dt>Put away</dt><dd>${r.put}${r.state==="none"?", not booked in":""}</dd>`:""}
   ${r.cases&&r.cases.wms?`<dt>Cases</dt><dd>WMS ${r.cases.wms}${r.cases.seen!=null?`, scan about ${r.cases.seen}`:""}</dd>`:""}</dl>
  <div class="tabs" role="tablist" aria-label="Evidence">
   <button role="tab" id="tb-scan" aria-controls="tp-scan" aria-selected="${T==="scan"}" tabindex="${T==="scan"?0:-1}" onclick="recTab('scan')">This scan</button>
   <button role="tab" id="tb-hist" aria-controls="tp-hist" aria-selected="${T==="hist"}" tabindex="${T==="hist"?0:-1}" onclick="recTab('hist')">History</button></div>
  <div role="tabpanel" id="tp-scan" aria-labelledby="tb-scan"${T==="scan"?"":" hidden"}>
   ${r.cov==="rule"||!rd?`<p class="muted" style="margin:0">${esc(r.why)}. There is no scan to show.</p>`
    :`<dl class="facts" style="margin-top:0"><dt>Seen</dt><dd>${whenTxt(rd.seen)}${old?` <span class="muted">(${r.cov==="blocked"?"the last time it could be seen":"not scanned since"})</span>`:""}</dd>
     <dt>Arrived</dt><dd>${whenTxt(rd.recv)}</dd><dt>By</dt><dd>${rd.robot}</dd><dt>Label</dt><dd>${rd.label?"Read: "+rd.label:rd.state==="person"?"Not read":"No pallet"}</dd>
     ${r.cov==="blocked"?`<dt>${cap(tnS())}</dt><dd>${esc(r.why)}</dd>`:""}${r.ptype?`<dt>Pallet type</dt><dd>${esc(r.ptype)}</dd>`:""}</dl>
     <div class="photo">Scan photo not included in this concept</div>`}</div>
  <div role="tabpanel" id="tp-hist" aria-labelledby="tb-hist"${T==="hist"?"":" hidden"}>
   ${hg.length?`<p class="meta">The last ${h.rows.length} readings, newest first. Repeated results are grouped.</p><ul class="hgroups" tabindex="0" aria-label="History of ${r.code}">${hg.map(g=>`<li><span>${smk(g.state)}</span><span class="n num">${plural(g.n,"scan")}</span>
     <span class="d num">${g.n>1?`${dayNum(g.from.o)} to ${dayNum(g.to.o)}`:whenTxt(g.to)}. ${g.occ}${g.label?", pallet "+g.label:""}</span></li>`).join("")}</ul>`:`<p class="muted">${r.live?`No history: the simulator sends ${tnP()} scan only.`:"No readings: this location is left out by rule."}</p>`}</div>
  <div class="f"><label for="nNote">Note</label><textarea id="nNote" data-code="${r.code}" oninput="locNote(this)">${esc(r.note)}</textarea></div>
  <div class="f"><label for="nOwner">Owner</label><input id="nOwner" type="text" list="people" data-code="${r.code}" value="${esc(r.owner)}" oninput="locOwner(this)" placeholder="No owner"></div>
  <datalist id="people">${PEOPLE.map(p=>`<option value="${p}">`).join("")}</datalist>
  <p class="savedn" id="savedn" aria-live="polite"></p>
  <div class="acts">${from==="pin"?`<button class="btn sm" onclick="locShow({aisle:'${r.aisle}',state:'all'},'${r.code}')">See ${r.aisle} in Locations</button><button class="btn sm" onclick="rkAisleGo('${r.aisle}')">Open the aisle from the front</button>`
   :`${from!=="rack"?`<button class="btn sm" onclick="rkOpenLoc('${r.code}')">See it on the rack</button>`:`<button class="btn sm" onclick="locShow({aisle:'${r.aisle}',state:'all'},'${r.code}')">See ${r.aisle} in Locations</button>`}<button class="btn sm" onclick="rk3Show('${r.code}')">Show in 3D</button>`}</div></div>`}
function recTab(t){S.L.tab=t;["scan","hist"].forEach(k=>{const b=$("#tb-"+k),p=$("#tp-"+k);if(!b)return;b.setAttribute("aria-selected",k===t);b.tabIndex=k===t?0:-1;p.hidden=k!==t});const b=$("#tb-"+t);if(b)b.focus()}
document.addEventListener("keydown",e=>{const t=e.target;if(!t||t.getAttribute("role")!=="tab"||!t.closest(".tabs"))return;
 if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();const tabs=[...t.closest(".tabs").querySelectorAll('[role="tab"]')],i=tabs.indexOf(t),n=tabs[(i+(e.key==="ArrowRight"?1:tabs.length-1))%tabs.length];n.click()}});
// Note and owner are saved as they are typed, each on its own timer, and at once when the field is left
const NT={};
function saveField(el,k){clearTimeout(NT[k]);NT[k]=null;const v=k==="owner"?el.value.trim():el.value;Site.annotate(el.dataset.code,{[k]:v});
 const s=$("#savedn");if(s)s.textContent=k==="note"?"Note saved":v?"Owner saved: "+v:"Owner cleared"}
function locNote(el){clearTimeout(NT.note);NT.note=setTimeout(()=>saveField(el,"note"),300)}
function locOwner(el){clearTimeout(NT.owner);NT.owner=setTimeout(()=>saveField(el,"owner"),300)}
document.addEventListener("focusout",e=>{const t=e.target;if(t&&(t.id==="nNote"||t.id==="nOwner")&&NT[t.id==="nNote"?"note":"owner"])saveField(t,t.id==="nNote"?"note":"owner")});

// ---------- Tasks made from site pages. They go to the Tasks page and to the handheld like any other task. ----------
const DO={book:"Book it in",read:"Read the label",look:"Go and look",move:"Move it",fix:"Fix the record in the WMS"};
function taskFrom(d){const r=Site.location(d.code),lb=(r.reading&&r.reading.label)||r.wms.label,p=lb?"pallet "+lb:"the pallet";
 const T={book:[`Book in ${p} at ${d.code}`,`1. Check the pallet's label against the delivery note.\n2. Book it in at this location.\n3. Tell Sam if it is not on a delivery note.`,"The pallet is booked in at its location. Checked by the next scan of its aisle."],
  read:[`Read the label at ${d.code}`,`1. Go to the location and read the pallet's label.\n2. Record the label on the handheld.\n3. If the label is torn, ask for a reprint.`,"The label is recorded. The next scan reads it too."],
  look:[`Look at ${d.code}`,`1. Go to the location and look.\n2. Report what is there.`,"Someone has looked and reported what is there."],
  move:[`Move ${p} from ${d.code} to ${d.to}`,`1. Move ${p} to ${d.to}.\n2. Confirm the move on the handheld.`,`The next scan finds ${p} at ${d.to} and ${d.code} empty.`],
  fix:[`Fix the WMS record for ${d.code}`,`1. Check what is in the location.\n2. Correct the WMS record so it matches the rack.`,"The next scan matches the WMS."]}[d.what];
 return {title:d.title||T[0],steps:d.steps||T[1],fixed:d.fixed||T[2],stop:d.stop||(lb?`Pallet ${lb}, ${low(DO[d.what])}`:cap(DO[d.what]))}}
function makeTasks(list,src){const made=[];
 list.forEach(d=>{const t=taskFrom(d),id="T"+(++S.tn),at=siteClock(),a=aisleIdOf(d.code);
  const task={id,site:true,src:src||"Locations",status:"wait",name:t.title,sentTitle:t.title,sentAt:at,owner:d.who,due:d.when,steps:t.steps,fixed:t.fixed,aisle:a,where:"Zone "+a.charAt(0)+", aisle "+a.slice(2),
   list:[{loc:d.code,what:t.stop}].concat(d.to?[{loc:d.to,what:"Destination, leave it free"}]:[]),look:[]};
  S.stasks.push(task);made.push(task);
  S.log.unshift({fid:id,title:t.title,where:d.code,by:"Sam",when:"today "+at,owner:d.who,rep:null,ver:null,fixed:t.fixed,site:true,groups:[[a,1]],part:false,leftOff:[]})});
 return made}

// ---------- F6. The short list of tasks at the top of Handheld ----------
function hhTasks(out,f){const more=out.length>6&&!S.hhAll,shown=more?out.slice(0,6):out;
 return `<section class="panel hhl" aria-label="Tasks on handhelds"><p class="meta">${out.length} tasks on handhelds. Choose one to see it as the owner does.</p>
  <ul class="hhlist">${shown.map(x=>`<li><button class="hhb" aria-pressed="${x.id===f.id}" onclick="S.task='${x.id}';render();say('Showing ${esc(first(x.owner))}\\'s task')">
   <span class="tt">${esc(x.sentTitle||taskT(x))}</span><span class="muted">${esc(first(x.owner))}, due ${esc(x.due)}${x.site?"":`, ${x.list?x.list.length:0} stops`}</span></button></li>`).join("")}</ul>
  ${more?`<button class="link" onclick="S.hhAll=true;render()">Show all ${out.length}</button>`:""}</section>`}

// ---------- F9. Since you were last here: closed by default, filled in when opened ----------
function sinceSection(){if(S.sc==="live"||S.sc==="empty")return "";
 return `<details class="panel since2" id="since2" ontoggle="sinceFill()"${S.sinceOpen?" open":""}><summary><span><b>Since you were last here</b> <span class="muted">yesterday at 16:40</span></span></summary><div id="sinceBody">${S.sinceOpen?sinceBody():""}</div></details>`}
function sinceFill(){const d=$("#since2");S.sinceOpen=d.open;if(d.open&&!$("#sinceBody").innerHTML)$("#sinceBody").innerHTML=sinceBody()}
// A floor or rack movement task is verified by what a later pass finds there, not by the rack matching the WMS
function verTxt(ver){const vr=ver.filter(l=>!OKW[l.prop]),vp=ver.filter(l=>OKW[l.prop]);if(!ver.length)return "No task was checked by a scan.";
 return (vr.length?`${vr.length} task${vr.length>1?"s were":" was"} checked by last night's scan and the rack matched: ${andJoin(vr.map(l=>esc(low(l.title))))}.`:"")+vp.map(l=>`${vr.length?" ":""}${OKW[l.prop]}: ${esc(low(String(l.title).split(": ")[0]))}.`).join(" ")}
function sinceBody(){const stale=S.sc==="stale",c=Site.counts({rule:true}),closed=S.log.filter(l=>l.rep==="done"&&l.ver==="ok"),ver=S.log.filter(l=>l.ver==="ok"),back=S.log.filter(l=>l.ver==="bad");
 const b7=Site.daily(7,"B"),bNone=Site.counts({zone:"B",state:"none",night:"last"}).n,all=c.st.none,rise=b7.slice(1).filter((x,i)=>x.errors>b7[i].errors).length;
 return `<dl class="kv sincekv">
  <dt>Scanned</dt><dd>${stale?"11,960 locations before the robot stopped at 03:05. Zone B was not scanned.":`${n0(c.n-c.st.blocked-c.st.noscan-c.st.rule)} of ${n0(c.n)} locations, from 22:30 to 06:30. ${c.st.blocked} could not be scanned and ${c.st.noscan} were not scanned at all.`}</dd>
  <dt>Resolved</dt><dd>${closed.length?`${closed.length} task${closed.length>1?"s":""} closed: ${andJoin(closed.map(l=>esc(low(l.title))))}.`:"No task was closed."}${back.length?` ${back.length} came back: ${andJoin(back.map(l=>esc(low(l.title))))}.`:""}</dd>
  <dt>Verified</dt><dd>${verTxt(ver)}</dd></dl>
 <h2 class="h3l" style="margin:1rem 0 .3rem">Today's main problem</h2>
 <p>${stale?"Zone B rests on yesterday's scan, so today's main problem cannot be confirmed. Yesterday it was put-away running ahead of booking in.":`Put-away is running ahead of booking in. Last night the robot saw ${all} pallets in locations the WMS lists as empty, ${bNone} of them in Zone B and ${S.findings.find(f=>f.id==="F1")?"11 in aisles B-12 and B-14":"some in aisles B-12 and B-14"}. In Zone B, the errors per scan went up on ${rise} of the last six nights.`}${isConf(S.findings[0]||{})?" Since the scan, receiving has booked in two of the eleven.":""}</p>
 <button class="link" onclick="askRun('zoneb')">How this is worked out</button>`}

// After every render: attach what a page needs once its HTML is in place.
// The four pages with the model use the width of the window, up to about 1760 px; reading pages keep 1200
const v3Wide=()=>(S.view==="racks"&&!S.R.aisle&&!S.R.loc)||S.view==="signal"||S.view==="floormap"||(S.view==="steel"&&!S.ST.aisle);
function afterRender(){const app=$("#app");if(app)app.classList.toggle("wide",v3Wide());if(SITEV.has(S.view))mountSearch();
 if(S.view==="locations"&&!S.L.define)mountList();if(S.view==="racks")mountRacks();
 if(S.view==="trends"&&typeof mountTrends==="function")mountTrends();if((S.view==="ask"||S.view==="watch")&&typeof mountAsk==="function")mountAsk();if(typeof PROPV!=="undefined"&&PROPV.has(S.view))mountProp()}
