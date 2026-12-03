// ===================== Tier 2: Trends, Ask and the page that watches Zone B =====================
// Everything is read through Site.*. Answers on the Ask page are scripted and say so.
const REDUCED=matchMedia("(prefers-reduced-motion: reduce)").matches;
Object.assign(S,{SEL:{},TPW:{},MADE:new Set(),DONE:{}});
Object.assign(S.A,{n:0,ps:12});

// ---------- A line chart drawn as inline SVG. A night with no reading is a gap, never a zero. ----------
const CH={};
function niceStep(x){const p=Math.pow(10,Math.floor(Math.log10(x||1))),m=x/p;return (m<=1?1:m<=2?2:m<=2.5&&p>=1?2.5:m<=5?5:10)*p}
function lineChart(id,pts,o){o=o||{};const W=520,H=190,L=50,R=12,T=12,B=26,n=pts.length,fmt=o.pct?v=>(Math.round(v*10)/10).toFixed(1)+"%":v=>n0(Math.round(v));
 const vs=pts.filter(p=>p.v!=null).map(p=>p.v);
 if(!vs.length)return `<div class="chart"><p class="muted" style="margin:.5rem 0">No readings in this period. Nothing is drawn rather than a zero.</p></div>`;
 let lo=Math.min(...vs),hi=Math.max(...vs);const pad=(hi-lo)*.2||Math.max(1,Math.abs(hi)*.05);lo=Math.max(0,lo-pad);hi=hi+pad;if(o.pct)hi=Math.min(100,hi);if(o.ref!=null){hi=Math.max(hi,o.ref*1.2);lo=Math.min(lo,0)}
 const st=niceStep((hi-lo)/3);lo=Math.floor(lo/st)*st;hi=Math.ceil(hi/st)*st;if(hi===lo)hi=lo+st;
 const X=i=>L+(n>1?i*(W-L-R)/(n-1):(W-L-R)/2),Y=v=>T+(hi-v)*(H-T-B)/(hi-lo);
 let g="";for(let v=lo;v<=hi+st/1e6;v+=st)g+=`<line class="gl" x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L-7}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${o.pct?Math.round(v*10)/10+"%":n0(v)}</text>`;
 const ticks=n<=1?[0]:n<=4?pts.map((p,i)=>i):[0,Math.round((n-1)/3),Math.round(2*(n-1)/3),n-1];
 ticks.forEach(i=>{g+=`<text class="ax" x="${X(i).toFixed(1)}" y="${H-7}" text-anchor="${i===0&&n>1?"start":i===n-1&&n>1?"end":"middle"}">${esc(pts[i].t)}</text>`});
 if(o.ref!=null)g+=`<line class="refl" x1="${L}" x2="${W-R}" y1="${Y(o.ref).toFixed(1)}" y2="${Y(o.ref).toFixed(1)}"/><text class="ax" x="${W-R}" y="${(Y(o.ref)-5).toFixed(1)}" text-anchor="end">${esc(o.refLabel||"")}</text>`;
 const segs=[];let cur=null;pts.forEach((p,i)=>{if(p.v==null){cur=null;return}if(!cur)segs.push(cur=[]);cur.push([X(i),Y(p.v)])});
 segs.forEach(s=>{const d=s.map((q,j)=>(j?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)).join(" ");
  if(s.length>1)g+=`<path class="ar" d="${d} L${s[s.length-1][0].toFixed(1)} ${Y(lo).toFixed(1)} L${s[0][0].toFixed(1)} ${Y(lo).toFixed(1)} Z"/>`;g+=`<path class="ln" d="${d}"/>`});
 if(n<=31)pts.forEach((p,i)=>{if(p.v!=null)g+=`<circle class="pt${p.part?" part":""}" cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${p.part?3.5:3}"/>`});
 else pts.forEach((p,i)=>{if(p.v!=null&&p.part)g+=`<circle class="pt part" cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3.5"/>`});
 g+=`<line class="cur" x1="0" x2="0" y1="${T}" y2="${H-B}" visibility="hidden"/><circle class="pt on" r="4.5" cx="0" cy="0" visibility="hidden"/>`;
 const w=(W-L-R)/Math.max(1,n-1);pts.forEach((p,i)=>{g+=`<rect class="hit" data-i="${i}" x="${(X(i)-w/2).toFixed(1)}" y="${T}" width="${w.toFixed(1)}" height="${H-T-B}"/>`});
 const known=pts.filter(p=>p.v!=null),lastK=known[known.length-1];
 CH[id]={pts,fmt,X,Y,W,H,label:o.label||"",i:pts.lastIndexOf(lastK)};
 return `<div class="chart" id="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(o.label||"")}. ${n} ${o.unit||"points"} from ${esc(pts[0].t)} to ${esc(pts[n-1].t)}. Lowest ${fmt(Math.min(...vs))}, highest ${fmt(Math.max(...vs))}, latest ${fmt(lastK.v)}. Use the left and right arrows to read each value.">${g}</svg><div class="tip" hidden></div></div>`}
function chartAt(id,i,speak){const c=CH[id],box=document.getElementById(id);if(!c||!box)return;i=Math.max(0,Math.min(c.pts.length-1,i));c.i=i;
 const p=c.pts[i],svg=box.querySelector("svg"),tip=box.querySelector(".tip"),sx=svg.clientWidth/c.W,sy=svg.clientHeight/c.H,cur=svg.querySelector(".cur"),dot=svg.querySelector(".pt.on");
 const x=c.X(i);cur.setAttribute("x1",x);cur.setAttribute("x2",x);cur.setAttribute("visibility","visible");
 const txt=p.v==null?`${p.t}: not known`:`${p.t}: ${c.fmt(p.v)}`;
 if(p.v!=null){dot.setAttribute("cx",x);dot.setAttribute("cy",c.Y(p.v));dot.setAttribute("visibility","visible")}else dot.setAttribute("visibility","hidden");
 tip.innerHTML=`${esc(p.t)}: <b>${p.v==null?"not known":c.fmt(p.v)}</b>${p.note?`<br>${esc(p.note)}`:""}`;tip.hidden=false;
 tip.style.left=Math.max(60,Math.min(svg.clientWidth-60,x*sx))+"px";tip.style.top=((p.v==null?c.H/2:c.Y(p.v))*sy-4)+"px";
 if(speak)say(`${c.label}, ${txt}${p.note?". "+p.note:""}`)}
function chartOff(id){const box=document.getElementById(id);if(!box)return;box.querySelector(".tip").hidden=true;box.querySelectorAll(".cur,.pt.on").forEach(e=>e.setAttribute("visibility","hidden"))}
function mountCharts(){document.querySelectorAll(".chart[id]").forEach(box=>{const id=box.id,svg=box.querySelector("svg");if(!svg||svg.dataset.m)return;svg.dataset.m=1;
 svg.addEventListener("pointermove",e=>{const c=CH[id],r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/(r.width/c.W);let best=0,bd=1e9;c.pts.forEach((p,i)=>{const d=Math.abs(c.X(i)-x);if(d<bd){bd=d;best=i}});chartAt(id,best,false)});
 svg.addEventListener("pointerleave",()=>{if(document.activeElement!==svg)chartOff(id)});
 svg.addEventListener("focus",()=>chartAt(id,CH[id].i,true));svg.addEventListener("blur",()=>chartOff(id));
 svg.addEventListener("keydown",e=>{const c=CH[id];const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(k){e.preventDefault();chartAt(id,c.i+k,true)}else if(e.key==="Home"||e.key==="End"){e.preventDefault();chartAt(id,e.key==="Home"?0:c.pts.length-1,true)}})})}

// ---------- F7. Trends ----------
const TRM=[
 {g:"Space",id:"occ",h:"Occupied locations",v:d=>d.occupied},
 {g:"Space",id:"occp",h:"Occupancy",pct:1,v:d=>d.scanned?d.occupied/d.scanned*100:null,sub:"Share of the scanned locations that held a pallet"},
 {g:"Space",id:"space",h:"Space used",pct:1,v:d=>d.scanned?d.space:null,sub:"How full the scanned locations looked, on average"},
 {g:"Space",id:"empty",h:"Empty locations",v:d=>d.empty},
 {g:"Inventory",id:"person",h:"Labels not read",v:d=>d.person,sub:"Locations where a person needs to read the label"},
 {g:"Inventory",id:"mism",h:"Do not match the WMS",v:d=>d.none+d.gone+d.other},
 {g:"Inventory",id:"newl",h:"New labels seen",v:d=>d.newl},
 {g:"Inventory",id:"put",h:"Put away since the previous scan",v:d=>d.put},
 {g:"Accuracy",id:"acc",h:"Put-away accuracy",pct:1,v:d=>d.putOk+d.putBad?d.putAcc:null,sub:"Pallets put away whose label was read, found where the WMS lists them"},
 {g:"Accuracy",id:"match",h:"Matches the WMS",pct:1,v:d=>d.scanned?d.matchPct:null,sub:"Share of the scanned locations"}];
const TGW={Space:"Space and occupancy",Inventory:"Inventory",Accuracy:"Accuracy"};
function trendPts(m,days,step){const v=d=>d.scanned?m.v(d):null,part=d=>d.noscan>0,note=d=>d.scanned?(d.noscan?`${n0(d.noscan)} locations not scanned that night`:""):"No scan that night";
 if(step==="night")return days.map(d=>({t:d.day,v:v(d),part:part(d),note:note(d)}));
 const out=[];for(let e=days.length;e>0;e-=7){const w=days.slice(Math.max(0,e-7),e),vs=w.map(v).filter(x=>x!=null),np=w.filter(part).length;
  out.unshift({t:"Week to "+w[w.length-1].day.replace(/^\w+ /,""),v:vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:null,part:np>0,note:`Average of ${plural(vs.length,"night")}${np?`. ${np} of them partly scanned`:""}`})}
 return out}
function trends(){const T=S.T,days=Site.daily(T.period),step=T.period<14?"night":T.step,last=days[days.length-1],missed=Site.layout().aisles.filter(a=>a.missed);
 const anyPart=days.some(d=>d.noscan>0),known=days.filter(d=>d.scanned).length;
 const ctl=`<div class="tctl"><div class="fsel"><label for="tPer">Period</label><select id="tPer" onchange="trSet('period',+this.value)">${[7,14,30,90].map(p=>`<option value="${p}"${T.period===p?" selected":""}>Last ${p} days</option>`).join("")}</select></div>
  <div class="fsel"><span class="flab" id="tStepL">Interval</span><div class="seg" role="group" aria-labelledby="tStepL">${[["night","Each day"],["week","Each week"]].map(([k,t])=>`<button aria-pressed="${step===k}"${k==="week"&&T.period<14?` disabled title="Choose 14 days or more to see weeks"`:""} onclick="trSet('step','${k}')">${t}</button>`).join("")}</div></div>
  <p class="hint" style="margin:0 0 .45rem">${step==="week"?"Each point is the average of one week's nights.":"Each point is one night's scan."} Point at a chart or move along it with the arrow keys to read a value.</p></div>`;
 if(!known)return siteHead("Trends","",true)+ctl+`<div class="panel none"><h2>No scans in this period</h2><p>Nothing is drawn until a scan arrives. An empty chart would read as zero.</p></div>`;
 let h=siteHead("Trends",`Site figures from each night's scan, ${days[0].day} to ${last.day}. Every night's figures are worked out from the same location records as the Locations list.`,true)+ctl;
 if(last.noscan)h+=`<div class="strip"><b>Last night leaves out ${n0(last.noscan)} locations</b>${missed.length?`${andJoin(missed.map(a=>a.id))} ${missed.length>1?"were":"was"} not scanned. `:""}Those locations are not counted as occupied or empty, so last night's counts cover less of the site than a full night.</div>`;
 let g0="";TRM.forEach(m=>{if(m.g!==g0){if(g0)h+=`</div>`;g0=m.g;h+=`<h2 class="trh">${TGW[m.g]}</h2><div class="charts">`}
  const pts=trendPts(m,days,step),fmt=m.pct?v=>(Math.round(v*10)/10).toFixed(1)+"%":v=>n0(Math.round(v)),kn=pts.filter(p=>p.v!=null),a=kn[0],z=kn[kn.length-1];
  h+=`<section class="panel chartp" aria-labelledby="th-${m.id}"><h3 id="th-${m.id}">${m.h}</h3>${m.sub?`<p class="meta" style="margin:0">${m.sub}</p>`:""}
   <p class="cv">${z?`<b class="num">${fmt(z.v)}</b> ${step==="week"?"in the latest week":"last night"}${a&&a!==z?`. ${esc(a.t)}: <span class="num">${fmt(a.v)}</span>`:""}`:"Not known"}</p>${lineChart("ch-"+m.id,pts,{pct:m.pct,label:m.h,unit:step==="week"?"weeks":"nights"})}</section>`});
 h+=`</div>${anyPart?`<p class="hint">A dashed, hollow point marks a night when part of the site was not scanned. Its figure counts only what was seen.</p>`:""}`;
 return h}
function trSet(k,v){S.T[k]=v;rerender(k==="period"?"tPer":null);if(k==="step"){const b=[...document.querySelectorAll(".tctl .seg button")].find(x=>x.getAttribute("aria-pressed")==="true");if(b)b.focus()}
 say(k==="period"?`Showing the last ${v} days`:v==="week"?"Showing one point a week":"Showing one point a day")}
function mountTrends(){mountCharts()}

// ---------- A task panel over a list: the ticked rows, who does them, by when, and create ----------
// Used by Ask, the monitoring page, Planning and Counts. Each list registers what its rows turn into.
const TPS={};
function tpItems(key){const all=TPS[key]?TPS[key]():[],sel=S.SEL[key]||new Set();return all.filter(x=>sel.has(x.code))}
function tpTick(key,cd,on){const s=S.SEL[key]||(S.SEL[key]=new Set());if(on)s.add(cd);else s.delete(cd);const box=document.getElementById("tpw-"+key);
 if(box)box.innerHTML=tpanel(key);const row=document.querySelector(`[data-tp="${key}"][data-code="${cd}"]`);if(row)row.classList.toggle("ticked",on);say(`${s.size} selected`)}
function tpanel(key){const it=tpItems(key),w=S.TPW[key]||(S.TPW[key]={who:"",when:"14:00 today"}),n=it.length,ok=!!(w.who&&w.when.trim());
 if(!n)return S.DONE[key]?`<p class="done-note" role="status">${S.DONE[key]} <button class="link" onclick="go('follow')">See them on the Tasks page</button></p>`:"";
 return `<div class="panel tpanel" role="region" aria-labelledby="tph-${key}"><h3 id="tph-${key}">Create ${plural(n,"task")}</h3>
  <ul>${it.map(x=>`<li>${plate(x.code)}<span style="flex:1;min-width:10rem">${esc(x.title)}</span><button class="link" onclick="tpTick('${key}','${x.code}',false);tpBox('${key}','${x.code}')" aria-label="Remove ${x.code} from the selection">Remove</button></li>`).join("")}</ul>
  <div class="f"><label for="tpw-who-${key}">Who does ${n>1?"them":"it"}</label><select id="tpw-who-${key}" onchange="tpSet('${key}','who',this.value)"><option value="">Choose</option>${PEOPLE.map(p=>`<option${w.who===p?" selected":""}>${p}</option>`).join("")}</select></div>
  <div class="f"><label for="tpw-when-${key}">By when</label><input id="tpw-when-${key}" type="text" value="${esc(w.when)}" oninput="tpSet('${key}','when',this.value)"></div>
  <p class="defcount" id="tpc-${key}" aria-live="polite">${ok?`${n} of ${n} defined`:`0 of ${n} defined: choose who does ${n>1?"them":"it"}`}</p>
  <div class="acts"><button class="btn sm" onclick="tpClear('${key}')">Cancel</button><button class="btn go sm" id="tpgo-${key}" onclick="tpCreate('${key}')"${ok?"":" disabled"}>Create ${plural(n,"task")}</button></div></div>`}
function tpBox(key,cd){const c=document.querySelector(`input[data-tp="${key}"][value="${cd}"]`);if(c)c.checked=false}
function tpSet(key,k,v){const w=S.TPW[key];w[k]=v;const n=tpItems(key).length,ok=!!(w.who&&w.when.trim());$("#tpc-"+key).textContent=ok?`${n} of ${n} defined`:`0 of ${n} defined: choose who does ${n>1?"them":"it"}`;$("#tpgo-"+key).disabled=!ok}
function tpClear(key){(S.SEL[key]||new Set()).clear();document.querySelectorAll(`input[data-tp="${key}"]`).forEach(c=>{c.checked=false});document.querySelectorAll(`.ticked[data-tp="${key}"]`).forEach(r=>r.classList.remove("ticked"));
 const b=document.getElementById("tpw-"+key);if(b)b.innerHTML=tpanel(key);say("Selection cleared")}
function tpCreate(key){const it=tpItems(key),w=S.TPW[key];if(!it.length||!w.who)return;
 const made=makeTasks(it.map(x=>({code:x.code,what:x.what,to:x.to,who:w.who,when:w.when,title:x.title,steps:x.steps,fixed:x.fixed,stop:x.stop})),x0(it).src);
 it.forEach(x=>S.MADE.add(x.mk||x.code));S.SEL[key].clear();S.DONE[key]=`${plural(made.length,"task")} created for ${w.who}, due ${w.when}.`;say(S.DONE[key]+" They are on the Tasks page.");render();
 const d=document.querySelector(`#tpw-${key} .done-note`);if(d){d.tabIndex=-1;d.focus({preventScroll:false})}}
const x0=a=>a[0]||{};
function tickCell(key,x,label){return S.MADE.has(x.mk||x.code)?`<span class="mark m-wait"><i aria-hidden="true"></i>Task made</span>`:`<input type="checkbox" data-tp="${key}" value="${x.code}"${(S.SEL[key]||new Set()).has(x.code)?" checked":""} onchange="tpTick('${key}','${x.code}',this.checked)" aria-label="${esc(label)}">`}

// ---------- F10. Ask: three scripted conversations ----------
const ASKS={
 reslot:{q:"Re-slot my fast and slow movers",steps:["Read four weeks of picks for every line","Compared how often each line is picked with where it is stored","Found fast lines at the back of their aisle and slow lines in the front faces","Paired them into moves, nearest free face first"]},
 review:{q:"Prepare tomorrow's operations review",steps:["Gathered last night's scan figures","Checked every task that went out yesterday and today","Picked out what needs a manager's decision"]},
 zoneb:{q:"Why are issues rising in Zone B?",steps:["Counted the errors in each of the last seven scans of Zone B","Compared each error with when its pallet was put away and booked in","Checked the other zones for the same pattern"]},
 watch:{q:"Watch this every day and get the work ready for the team",steps:["Set a check that runs each morning after the scan arrives","Chose who is told","Prepared the locations for the receiving team"]}};
function askMatch(t){t=t.toLowerCase();if(/slot|fast|slow|mover/.test(t))return "reslot";if(/review|operations|meeting|manager/.test(t))return "review";
 if(/watch|monitor|every day|daily/.test(t))return S.A.turns.some(x=>x.key==="zoneb")?"watch":null;if(/zone b|rising|issue|error/.test(t))return "zoneb";return null}
function askStart(key,q){const T={key,q:q||ASKS[key].q,shown:REDUCED?ASKS[key].steps.length:0,id:++S.A.n,done:REDUCED};S.A.turns.push(T);if(T.done)askDone(T);else askTick(T);return T}
function askTick(T){setTimeout(()=>{T.shown++;const done=T.shown>=ASKS[T.key].steps.length;if(done){T.done=true;askDone(T)}if(S.view==="ask")askUpd(T);if(!done)askTick(T)},420)}
function askDone(T){if(T.key==="watch"&&!S.A.watch)S.A.watch={at:siteClock(),by:"Sam"};say(T.key==="watch"?"Zone B is now watched every morning":"The answer is ready: "+T.q)}
function askUpd(T){const el=document.getElementById("turn-"+T.id);if(!el)return;el.outerHTML=turnHTML(T);mountCharts()}
function askGo(key){if(key!=="watch")S.A.turns=[];const T=askStart(key);if(S.view!=="ask")go("ask");else{render();const el=document.getElementById("turn-"+T.id);if(el)el.scrollIntoView({block:"nearest"})}}
function askRun(key){S.A.turns=[];askStart(key);go("ask")}
function askSubmit(e){e.preventDefault();const i=$("#askq"),v=i.value.trim();if(!v)return false;const k=askMatch(v);
 if(k){if(k!=="watch")S.A.turns=[];askStart(k,v)}else{S.A.turns.push({key:"none",q:v,id:++S.A.n,done:true,shown:0});say("This concept answers three scripted questions only")}
 i.value="";render();$("#askq").focus();return false}
function ask(){const t=S.A.turns;
 return siteHead("Ask","Ask about the site in plain language. The answer is built up in steps under your question.",false)+`<div class="conv">
 <section class="panel askbox" aria-label="Ask a question"><form class="askrow" onsubmit="return askSubmit(event)"><label class="sr" for="askq">Your question</label><input id="askq" type="text" autocomplete="off" placeholder="Ask about stock, locations, tasks or trends"><button class="btn go" type="submit">Ask</button></form>
  <div class="sugg" role="group" aria-label="Scripted examples"><span class="scripted" style="align-self:center">Scripted example</span>${["reslot","review","zoneb"].map(k=>`<button class="btn sm" onclick="askGo('${k}')">${esc(ASKS[k].q)}</button>`).join("")}</div></section>
 ${t.length?t.map(turnHTML).join(""):`<p class="muted">Answers appear here. This concept has three scripted conversations: choose one above or type one of them.</p>`}
 ${t.length?`<p><button class="link" onclick="S.A.turns=[];render();$('#askq').focus()">Start a new conversation</button></p>`:""}</div>`}
function turnHTML(T){const A=ASKS[T.key];
 const body=T.key==="none"?`<p style="margin:0"><b>This concept does not know how to answer that.</b> It answers three scripted questions only, so it will not guess. Choose one of the examples above.</p>`
  :`<ol class="steplist" aria-label="How the answer is worked out">${A.steps.slice(0,Math.min(T.shown+1,A.steps.length)).map((s,i)=>`<li class="${i<T.shown?"":"run"}">${esc(s)}${i<T.shown?"":"…"}</li>`).join("")}</ol>${T.done?ansBody(T):`<p class="muted" style="margin:0" aria-hidden="true">Working it out</p>`}`;
 return `<article class="turn" id="turn-${T.id}" aria-label="${esc(T.q)}"><p class="qrow"><span class="qb">${esc(T.q)}</span></p>
 <section class="panel ans"><p class="meta"><span class="scripted">Scripted example</span> ${T.key==="none"?"":`Answered at ${hhmm(S.clkm)} from last night's scan and the WMS as read at ${hhmm(Site.layout().wmsRead.m)}`}</p>${body}</section></article>`}
function ansBody(T){return T.key==="reslot"?ansReslot():T.key==="review"?ansReview():T.key==="zoneb"?ansZoneB(T):ansWatch()}

// The fast and slow movers: one analysis, shared by Ask and by Planning. Read through Site.* and kept once worked out.
let FPLAN=null;
const BAYM=2.15; // metres from one bay to the next, for the walking forecast
function fastPlan(){if(FPLAN)return FPLAN;const codes=Site.find({face:true,state:"all"}),byA={};
 codes.forEach(c=>{const r=Site.location(c);(byA[r.aisle]||(byA[r.aisle]=[])).push(r)});
 const rows=[];let fastFront=0,fastBack=0,slowFront=0,freeFront=0,front=0;
 Object.keys(byA).forEach(a=>{const fs=byA[a],line=r=>r.wms.label||r.occ==="Occupied"?r.product:null;
  const isFree=r=>r.occ==="Empty"&&!r.wms.label&&r.cov==="scanned";
  fs.forEach(r=>{const p=line(r);if(r.bay<=3){front++;if(isFree(r))freeFront++;else if(p&&p.vel>=15)fastFront++;else if(p&&p.vel<1)slowFront++}else if(r.bay>=6&&p&&p.vel>=15)fastBack++});
  const fast=fs.filter(r=>r.bay>=6&&line(r)&&line(r).vel>=15&&r.cov==="scanned").sort((x,y)=>line(y).vel-line(x).vel);
  const free=fs.filter(r=>r.bay<=3&&isFree(r)).sort((x,y)=>x.bay-y.bay||x.level.localeCompare(y.level));
  const slow=fs.filter(r=>r.bay<=3&&line(r)&&line(r).vel<1&&r.cov==="scanned"&&r.show==="match").sort((x,y)=>line(x).vel-line(y).vel);
  fast.forEach(r=>{const p=line(r),to=free.shift()||slow.shift();if(!to)return;const sw=to.occ==="Occupied"||to.wms.label?line(to):null,save=p.vel*(r.bay-to.bay)*2*BAYM-(sw?sw.vel*(r.bay-to.bay)*2*BAYM:0);
   rows.push({code:r.code,mk:"mv:"+r.code,to:to.code,line:p.no,name:p.name,vel:p.vel,sw:sw?{line:sw.no,name:sw.name,vel:sw.vel}:null,save,what:"move",src:"Planning",
    title:sw?`Swap lines ${p.no} and ${sw.no} between ${r.code} and ${to.code}`:`Move line ${p.no} from ${r.code} to ${to.code}`,
    steps:sw?`1. Move line ${p.no} from ${r.code} to ${to.code}.\n2. Move line ${sw.no} from ${to.code} to ${r.code}.\n3. Update both pick locations in the WMS.`:`1. Move line ${p.no} from ${r.code} to the free face ${to.code}.\n2. Update its pick location in the WMS.`,
    fixed:`The next scan and the WMS agree on ${sw?"both faces":to.code}.`,stop:sw?`Swap with line ${sw.no}`:`Line ${p.no}, move to ${to.code}`})})});
 rows.sort((x,y)=>y.save-x.save);
 FPLAN={rows,fastFront,fastBack,slowFront,freeFront,front,km:rows.reduce((s,x)=>s+x.save,0)/3/1000};return FPLAN}
const velTxt=v=>v>=1?`${v} times a day`:v>=.15?`about ${Math.round(v*7)} times a week`:"less than once a week";
const kmTxt=k=>k>=10?Math.round(k)+" km":(Math.round(k*10)/10)+" km";
function moveTable(key,rows,shown,src){const vis=rows.slice(0,shown);TPS[key]=()=>rows.map(r=>Object.assign({},r,{src}));
 return `<div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Line</th><th>Now in</th><th class="num">Picks a day</th><th>Move to</th><th>Why</th></tr></thead><tbody>
 ${vis.map(r=>`<tr data-tp="${key}" data-code="${r.code}" class="${(S.SEL[key]||new Set()).has(r.code)?"ticked":""}"><td>${tickCell(key,r,`Choose the move of line ${r.line} from ${r.code}`)}</td><td><b class="num">${r.line}</b><br><span class="muted">${esc(r.name)}</span></td><td>${plate(r.code)}</td><td class="num">${r.vel}</td><td>${plate(r.to)}</td>
  <td>${r.sw?`Swap with slow line ${r.sw.line}, picked ${velTxt(r.sw.vel)}`:"The face is free"}. Saves about ${n0(Math.round(r.save/3))} m a shift.</td></tr>`).join("")}</tbody></table></div>`}
function ansReslot(){const P=fastPlan(),n=P.rows.length,sh=Math.min(S.A.ps,n);
 return `<p>${n0(P.fastBack)} fast lines, picked 15 times a day or more, are stored in bay 06 or further back. ${n0(P.slowFront)} slow lines, picked less than once a day, hold front faces in bays 01 to 03, and ${n0(P.freeFront)} front faces are free.</p>
 <p>Moving the fast lines forward, into a free face or in a swap with a slow line in the same aisle, would save about <b>${kmTxt(P.km)}</b> of walking a shift. That is a forecast from four weeks of picks, not a measurement.</p>
 <h3 style="margin:1rem 0 .2rem">The plan: ${plural(n,"move")}</h3><p class="meta">Showing ${sh} of ${n}, the largest savings first. Tick the moves to make into tasks.</p>
 <div class="panelover">${moveTable("askplan",P.rows,sh,"Ask")}<div id="tpw-askplan">${tpanel("askplan")}</div></div>
 ${sh<n?`<p><button class="btn sm" onclick="S.A.ps+=12;render()">Show 12 more</button> <button class="link" onclick="S.P.tool='fast';go('planning')">See the whole plan under Planning</button></p>`:""}`}
function ansReview(){const c=Site.counts({rule:true}),sc=c.n-c.st.blocked-c.st.noscan-c.st.rule,mis=c.st.none+c.st.gone+c.st.other,missed=Site.layout().aisles.filter(a=>a.missed);
 const out=S.log.length,ver=S.log.filter(l=>l.ver==="ok").length,back=S.log.filter(l=>l.ver==="bad"),fs=S.findings,f1=fs.find(f=>f.id==="F1"),f2=fs.find(f=>f.id==="F2");
 const rule=Site.counts({state:"rule",rule:true}).n,nB=Site.counts({zone:"B",state:"none",night:"last"}).n;
 return `<h3 style="margin:.2rem 0 0">Operations review, ${dayLong(1)}</h3><p class="meta">A briefing to read before the meeting. Figures from last night's scan and today's task log.</p>
 <div class="bfig"><div><b class="num">${n0(sc)}</b><span>of ${n0(c.n)} locations scanned</span></div><div><b class="num">${pct(c.st.match,sc,1)}%</b><span>of the scanned match the WMS</span></div>
  <div><b class="num">${n0(c.st.person+mis)}</b><span>need a person or do not match</span></div><div><b class="num">${ver} of ${out}</b><span>tasks checked by a scan and right</span></div></div>
 <h4 style="margin:.4rem 0 0">Needs a manager</h4><ul class="mgr">
  <li><b>Put-away is running ahead of booking in</b>${n0(c.st.none)} pallets sit in locations the WMS lists as empty, ${nB} of them in Zone B. Decide whether put-away waits for booking in on nights.${f1?` <button class="link" onclick="go('finding','F1')">Finding F1</button>`:""}</li>
  ${f2?`<li><b>Roll cages are back in front of six pick faces in A-07</b>Cleared on Tuesday and back today. The cages from the evening trailer need a fixed place. <button class="link" onclick="go('finding','F2')">Finding F2</button></li>`:""}
  ${back.map(l=>`<li><b>A task came back after it was reported done</b>${esc(l.title)} at ${esc(l.where)}: the floor reported it done and the next scan disagreed.</li>`).join("")}
  ${missed.length?`<li><b>${andJoin(missed.map(a=>a.id))} ${missed.length>1?"were":"was"} not scanned</b>${esc(missed[0].missed)}. ${n0(c.st.noscan)} locations are unknown until the next scan. Decide whether cleaning can avoid the robot's hours.</li>`:""}
  <li><b>${n0(rule)} locations are never scanned, by rule</b>They are counted by hand or not at all. Decide whether each rule is still needed.</li></ul>`}
function ansZoneB(T){const d=Site.daily(7,"B"),nB=Site.counts({zone:"B",state:"none",night:"last"}),all=Site.counts({state:"none",night:"last"}),oth=all.n-nB.n,othPut=all.put-nB.put;
 const zB=Site.counts({zone:"B",state:"scanned"}).n,zA=Site.counts({state:"scanned"}).n-zB,per=(a,b)=>b?Math.round(a/b*1000*10)/10:0;
 const up=d.slice(1).filter((x,i)=>x.errors>d[i].errors).length,hasW=S.A.turns.some(x=>x.key==="watch");
 return `<p>Errors in Zone B went up on ${up} of the last six nights, from ${d[0].errors} to ${d[d.length-1].errors} a scan.</p>
 <div class="panel chartp" style="margin:.3rem 0 .9rem"><h3 id="zbh">Errors per scan, Zone B</h3><p class="meta" style="margin:0">Locations that need a person or do not match the WMS, in each night's scan of the zone</p>${lineChart("ch-zb-"+T.id,d.map(x=>({t:x.day,v:x.errors})),{label:"Errors per scan, Zone B",unit:"nights"})}</div>
 <p><b>The likely cause is put-away running ahead of booking in.</b> Last night the robot saw ${nB.n} pallets in Zone B where the WMS lists none: about ${per(nB.n,zB)} in every 1,000 locations it scanned there. ${nB.put} of them were put away during the night, before receiving had booked them in. Across the other five zones it saw ${oth}, about ${per(oth,zA)} in every 1,000, and ${othPut} of those were put away overnight.</p>
 <p>If that is right, moving the pallets would not fix it: they are in the right place and the record is late. The fix is in how the night shift works.</p>
 <p><button class="btn sm" onclick="go('finding','F1')">See finding F1: the same story on the Morning brief</button></p>
 ${hasW?"":`<div class="sugg" role="group" aria-label="Next question"><button class="btn sm" onclick="askGo('watch')">Watch this every day and get the work ready for the team</button></div>`}`}
function ansWatch(){return `<p style="margin:0">Zone B is now watched every morning when the scan arrives. You and Priya are told when it crosses the threshold, and the locations are ready for the receiving team.</p><p><button class="btn go sm" onclick="go('watch')">Open the monitoring page</button></p>`}

// ---------- The monitoring page that a watched question opens ----------
const WATCHK="watchb";
function watch(){const W=S.A.watch;
 if(!W)return siteHead("Watching","",false)+`<p class="crumb"><button class="link" onclick="go('ask')">Ask</button> / Watching</p><div class="panel none"><h2>Nothing is being watched</h2><p>Ask why issues are rising in Zone B, then choose to watch it every day.</p><button class="btn" onclick="askRun('zoneb')">Ask about Zone B</button></div>`;
 const codes=Site.find({zone:"B",state:"none",night:"last"}),rs=codes.map(c=>Site.location(c)),d=Site.daily(4,"B"),up3=d[3].errors>d[2].errors&&d[2].errors>d[1].errors&&d[1].errors>d[0].errors,over=rs.length>10||up3;
 TPS[WATCHK]=()=>rs.map(r=>({code:r.code,what:"book",src:"Watching Zone B",title:`Book in pallet ${r.reading.label} at ${r.code}`}));
 return siteHead("Watching Zone B",`Set up from Ask at ${W.at} today, by ${W.by}.`,false)+`<p class="crumb"><button class="link" onclick="go('ask')">Ask</button> / Watching Zone B</p>
 <section class="panel rulebox" aria-labelledby="ruleH"><h2 id="ruleH" style="margin:0">The rule</h2><dl>
  <dt>What is watched</dt><dd>Pallets in Zone B in locations the WMS lists as empty</dd>
  <dt>When</dt><dd>Every morning, when the night's scan of Zone B has arrived</dd>
  <dt>Threshold</dt><dd>More than 10 such pallets in one night, or errors per scan up three nights in a row</dd>
  <dt>Who is told</dt><dd>Sam (you), and Priya, receiving lead (nights)</dd>
  <dt>What is prepared</dt><dd>A booking-in task for each location, ready for the receiving team to send</dd>
  <dt>This morning</dt><dd>${over?mk("m-new","Above the threshold"):mk("m-ok","Below the threshold")} <span class="num">${rs.length} pallets last night${up3?", and errors per scan up three nights in a row":""}</span></dd></dl>
  <p class="hint">This is the same story as <button class="link" onclick="go('finding','F1')">finding F1</button> on the Morning brief.</p>
  <div class="acts" style="margin-top:.6rem"><button class="btn sm" onclick="S.A.watch=null;S.A.turns=S.A.turns.filter(t=>t.key!=='watch');say('Zone B is no longer watched');render()">Stop watching</button></div></section>
 <section class="panel" aria-labelledby="readyH"><div class="pad" style="padding-bottom:0"><h2 id="readyH" style="margin:0">Locations ready for the team</h2><p class="meta">${rs.length} locations from last night's scan. Tick the ones to send as booking-in tasks.</p></div>
  <div class="panelover" style="padding:0 1.15rem 1rem"><div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Location</th><th>Pallet seen</th><th>Put away</th><th>How old this reading is</th></tr></thead><tbody>
  ${rs.map(r=>`<tr data-tp="${WATCHK}" data-code="${r.code}"><td>${tickCell(WATCHK,{code:r.code},"Choose "+r.code)}</td><td><button class="lopen" onclick="rkOpenLoc('${r.code}')" aria-label="Open ${r.code}">${plate(r.code)}</button></td><td class="num">${esc(r.reading.label||"")}</td><td class="num">${r.put||"Before last night"}</td><td>${r.age}</td></tr>`).join("")}</tbody></table></div>
  <div id="tpw-${WATCHK}">${tpanel(WATCHK)}</div></div></section>`}
function mountAsk(){mountCharts();if(S.view==="ask"&&!S.A.turns.length){const i=$("#askq");if(i&&document.activeElement===$("#app"))i.focus({preventScroll:true})}}
