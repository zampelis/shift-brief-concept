// ===================== Site: Locations, Racks, Coverage =====================
// Every figure and row comes through Site.*. Nothing here assumes the number of aisles, bays, levels or robots.

// ---------- F1. Locations: the list, grouped by aisle, with the record beside it ----------
const RESF=[["need","Needs someone"],["all","All results"],["match","Matches"],["person",STATES.person.w],
 ["g:Does not match the WMS",[["mismatch","Any kind of mismatch"],["none",STATES.none.w],["gone",STATES.gone.w],["other",STATES.other.w]]],
 ["g:Not known",[["blocked",STATES.blocked.w],["noscan",STATES.noscan.w]]],["rule",STATES.rule.w],
 ["g:From the scan figures",[["scanned","Scanned last night"],["occupied","Occupied"],["empty","Empty"],["put","Put away since the previous scan"],["newl","New labels seen"]]]];
const FWORD={need:"need someone",all:"",match:"match",person:"need a person to read the label",mismatch:"do not match the WMS",none:"hold a pallet where the WMS lists none",gone:"are missing the listed pallet",other:"hold a different pallet from the one listed",
 blocked:"could not be scanned",noscan:"were not scanned last night",rule:"are left out by rule",scanned:"were scanned last night",occupied:"were occupied",empty:"were empty",put:"had a pallet put away since the previous scan",newl:"had a label the robot had not seen before"};
let LCODES=null; // the codes for the current filter, kept until the filter changes
const fkey=f=>JSON.stringify([f.state,f.zone,f.aisle,f.rule,f.night]);
function locCodes(){const f=S.L.f,k=fkey(f);if(!LCODES||LCODES.k!==k)LCODES={k,codes:Site.find(f)};return LCODES.codes}
function locShow(f,cur){S.L.f=Object.assign({state:"need"},f);S.L.top=0;S.L.act=0;S.L.define=false;if(cur!==undefined)S.L.cur=cur;go("locations");
 if(cur&&LCODES){const i=LCODES.codes.indexOf(cur);if(i>=0)setTimeout(()=>focusRow(i,"open"),0)}}
function locSet(k,v){const f=S.L.f;
 if(k==="aisle"){delete f.zone;delete f.aisle;if(v.startsWith("z:"))f.zone=v.slice(2);else if(v.startsWith("a:"))f.aisle=v.slice(2)}
 else if(k==="state"){f.state=v}else if(k==="rule")f.rule=v;else if(k==="night"){if(v)f.night=v;else delete f.night}
 S.L.top=0;S.L.act=0;rerender(k==="aisle"?"fAisle":k==="state"?"fRes":k==="rule"?"fRule":"fRes");say(locCount().replace(/<[^>]+>/g,""))}
function rerender(id){render();const el=id&&document.getElementById(id);if(el)el.focus({preventScroll:true})}
function locCount(){const f=S.L.f,codes=locCodes(),n=codes.length,a=new Set(codes.map(aisleIdOf)).size,c=Site.counts(f),w=(FWORD[f.state]||"").replace("scanned last night","scanned "+tnS());
 return `<b>${n0(n)}</b> location${n===1?"":"s"}${w?" "+(n===1?w.replace(/^need /,"needs ").replace(/^were /,"was ").replace(/^are /,"is ").replace(/^hold /,"holds ").replace(/^had /,"has had "):w):""}${f.night==="last"?` on ${tnP()} scan`:""}, in ${n0(a)} aisle${a===1?"":"s"}.${c.stale&&f.state!=="noscan"?` ${c.stale} of them ${c.stale>1?"are":"is"} from an older scan, because ${c.stale>1?"their aisles were":"its aisle was"} not scanned last night.`:""}`}
function locations(){
 if(S.L.define)return locDefineView();
 const f=S.L.f,lay=Site.layout(),codes=locCodes(),sel=f.zone?"z:"+f.zone:f.aisle?"a:"+f.aisle:"";
 const opt=(v,t)=>`<option value="${v}"${f.state===v?" selected":""}>${esc(t)}</option>`;
 const unknown=f.state==="blocked"||f.state==="noscan"||f.state==="rule";
 return siteHead("Locations",lay.example?"The example's locations. They fill in from the simulator once it sends its layout and starts scanning.":lay.live?`The robot's scans so far ${tnS()}, compared with the WMS as it stands at ${hhmm(lay.wmsRead.m)}. Each aisle shows when it was scanned.`:`Last night's scan, compared with the WMS as read at ${hhmm(lay.wmsRead.m)}. Each aisle shows its own scan time.`,true)+`
 <div class="toolbar">
  <div class="fsel"><label for="fAisle">Aisle</label><select id="fAisle" onchange="locSet('aisle',this.value)"><option value="">All aisles</option>
   ${lay.zones.map(z=>`<optgroup label="${z.name}, ${low(z.what)}"><option value="z:${z.id}"${sel==="z:"+z.id?" selected":""}>All of ${z.name}</option>${lay.aisles.filter(a=>a.zone===z.id).map(a=>`<option value="a:${a.id}"${sel==="a:"+a.id?" selected":""}>${a.id}</option>`).join("")}</optgroup>`).join("")}</select></div>
  <div class="fsel"><label for="fRes">Result</label><select id="fRes" onchange="locSet('state',this.value)">${RESF.map(o=>String(o[0]).startsWith("g:")?`<optgroup label="${o[0].slice(2)}">${o[1].filter(x=>!(isLive()&&x[0]==="newl")).map(x=>opt(x[0],x[0]==="scanned"?"Scanned "+tnS():x[1])).join("")}</optgroup>`:isLive()&&o[0]==="rule"?"":opt(o[0],o[1])).join("")}</select></div>
  ${isLive()?"":`<label class="sw light"><input type="checkbox" role="switch" id="fRule"${f.rule||f.state==="rule"?" checked":""}${f.state==="rule"?" disabled":""} onchange="locSet('rule',this.checked)"> Show locations left out by rule</label>`}
  <div class="tb-acts"><button class="btn sm" onclick="locCSV()">Download CSV</button><button class="btn sm" onclick="locPrint()">Print</button></div></div>
 ${f.night==="last"?`<div class="chips"><span class="chip">${tnPC()} scan only<button aria-label="Remove: ${tnP()} scan only" onclick="locSet('night','')">×</button></span></div>`:""}
 ${unknown?`<div class="strip"><b>${f.state==="rule"?"Left out by rule is not the same as clear":"Unknown, not clear"}</b>${f.state==="rule"?"The robot is told not to scan these. What is in them is not known.":isLive()?`Nothing in this list has been seen ${tnS()}, so what is in these locations is not known.`:"Nothing in this list has been seen last night. Each row shows the most recent reading the site has."}</div>`:""}
 <div class="lsplit${S.L.cur||LSTACK?" recopen":""}" id="lsplit"><section class="panel lpanel" aria-label="Locations">
  <div class="lhead"><div class="countline${S.L.sel.size?" sel":""}" id="lcount">${countLine()}</div>
  ${codes.length?`<div class="vl-h" aria-hidden="true"><span></span><span>Location</span><span>Occupancy</span><span>WMS lists</span><span>Scan saw</span><span>Result</span><span></span></div>`:""}</div>
  ${codes.length?`<div class="vl" id="vl" role="grid" tabindex="0" aria-label="Locations, ${n0(codes.length)} rows. Use the up and down arrows to move between rows." aria-rowcount="${codes.length+1}"><div class="lgs" id="lgs" aria-hidden="true"></div><div class="vl-in" id="vlin"></div></div>`
  :`<div class="emptyl"><h2>Nothing to show</h2><p>No location matches these filters.</p><button class="btn" onclick="locShow({state:'need'})">Show the locations that need someone</button></div>`}</section>
  ${recPanel()}</div>
 <div class="printarea" id="printarea"></div>`}
// The panel beside the list: the record of the location open, the short summaries of the ticked ones, or, with nothing
// open, what it is for. With nothing open it is narrow, so that the list has the room.
let LSTACK=null;
const recEmpty=()=>`<p class="muted" style="margin:0">Choose a location to see its record: the evidence, the result in one sentence, its history, a note and an owner.</p><p class="muted" style="margin:.6rem 0 0">Tick several locations to create tasks for them together.</p>`;
function recPanel(){const c=S.L.cur,st=!c&&LSTACK;return `${c||st?`<div class="sheetbg" onclick="locClose()"></div>`:""}<aside class="panel lrec${c||st?"":" closed"}" id="lrec" aria-label="Location record">${c?locRecord(c,"list"):st?stackHTML(LSTACK):recEmpty()}</aside>`}
// The count line above the list: how many locations the filter shows, or, with some ticked, how many and what to do
function countLine(){const n=S.L.sel.size;if(!n)return `<p>${locCount()}</p>`;
 return `<p><b>${n0(n)} selected</b> of ${n0(locCodes().length)}</p><div class="acts"><button class="btn sm" onclick="locOpenSel()">Open</button><button class="btn go sm" onclick="locDefine()">Create task</button><button class="btn sm" onclick="locClearSel()">Clear</button></div>`}
// The line keeps its height when it turns into the selection, so the list under it does not move
function lcSync(){const lc=$("#lcount");if(!lc)return;const n=S.L.sel.size;if(n&&!lc.style.minHeight)lc.style.minHeight=lc.getBoundingClientRect().height+"px";lc.innerHTML=countLine();lc.classList.toggle("sel",n>0)}
// Open with several ticked: a short summary of each, beside the list. Each one opens to its full record.
function stackHTML(codes){return `<div class="lstack"><h2 tabindex="-1" id="recH">${n0(codes.length)} locations<button class="link close" onclick="locClose()">Close</button></h2>
 <ul class="lsums">${codes.map(c=>{const r=Site.location(c);if(!r)return "";const rd=r.reading,saw=r.cov==="rule"?"No reading":r.cov==="blocked"?"Could not see":!rd?"Not scanned yet":rd.saw;
  const when=r.cov==="rule"||!rd||!rd.seen?"Not scanned":r.cov==="blocked"?`Passed ${whenTxt(r.attempt.seen)}`:`${r.stale?"Last seen":"Seen"} ${whenTxt(rd.seen)}`;
  return `<li><button class="lsum" onclick="locOpen('${c}','stack')" aria-label="Open ${c}"><span class="lsh">${plate(c)}${smk(r.show,true)}</span><span class="lss">${esc(r.sentence)}</span><span class="lsv">Robot: ${esc(saw)}. WMS: ${esc(r.wms.text)}.</span><span class="lst">${esc(when)}</span></button></li>`}).join("")}</ul></div>`}
function locOpenSel(quiet){const codes=[...S.L.sel];if(!codes.length)return;if(codes.length===1){locOpen(codes[0]);return}
 const p=$("#lrec");if(!p)return;LSTACK=codes;S.L.cur=null;lsDock(true);if(!document.querySelector(".sheetbg"))p.insertAdjacentHTML("beforebegin",`<div class="sheetbg" onclick="locClose()"></div>`);
 p.classList.remove("closed");p.innerHTML=stackHTML(codes);drawWin();if(quiet)return;say(`${codes.length} locations open`);$("#recH").focus({preventScroll:true})}
// Beside the list where there is room, otherwise from the right over the list (desktop, 1000 px and wider)
function lsDock(open){const sp=$("#lsplit");if(!sp)return;if(open!==undefined)sp.classList.toggle("recopen",open);
 sp.classList.toggle("drawer",!document.documentElement.classList.contains("tab")&&innerWidth>1000&&sp.clientWidth<945)}
addEventListener("resize",()=>{if(S.view==="locations")lsDock()});
// The windowed list: only the rows in view are drawn, so 18,000 rows open as fast as 18.
let VLS=null;
// Tablet mode (the class tab on <html>) uses the phone's two-line rows at every width, so a row has room for 44 px controls.
const VLH=()=>innerWidth<=760||document.documentElement.classList.contains("tab")?{g:44,go:88,r:74}:{g:40,go:62,r:46};
function mountList(){lsDock();const box=$("#vl");VLS=null;if(!box)return;const codes=locCodes(),H=VLH(),items=[],rows=[];let g=null;
 const lay=Site.layout(),byA={};lay.aisles.forEach(a=>{byA[a.id]=a});
 codes.forEach(c=>{const a=aisleIdOf(c);if(!g||g.a.id!==a){g={t:"g",a:byA[a],n:0,old:!!byA[a].missed};items.push(g)}g.n++;const x={t:"r",code:c,ri:rows.length};items.push(x);rows.push(x)});
 let y=0;items.forEach(x=>{x.y=y;y+=x.t==="g"?(x.old?H.go:H.g):H.r});
 VLS={items,rows,H,total:y};$("#vlin").style.height=y+"px";
 if(S.L.act>=rows.length)S.L.act=0;box.scrollTop=S.L.top||0;drawWin();
 box.addEventListener("scroll",()=>{S.L.top=box.scrollTop;if(!VLS.raf)VLS.raf=requestAnimationFrame(()=>{if(VLS){VLS.raf=0;drawWin()}})});
 box.addEventListener("keydown",listKey);box.addEventListener("click",listClick);box.addEventListener("change",listChange);
 // Tabbing into the list lands on the active row. Shift and Tab from the row's first control leaves the list,
 // instead of landing on the list itself, which would send focus straight back into the row.
 box.addEventListener("focus",e=>{if(e.target===box)focusRow(S.L.act,"open")});
 box.addEventListener("keydown",e=>{if(e.key!=="Tab"||!e.shiftKey||e.target===box)return;const first=box.querySelector('.lr [tabindex="0"]');if(e.target===first){e.preventDefault();focusBefore(box)}})}
function focusBefore(el){const all=[...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]')]
 .filter(x=>x.tabIndex>=0&&x.getClientRects().length&&!el.contains(x)&&(x.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING));const t=all[all.length-1];if(t)t.focus()}
function drawWin(){const box=$("#vl");if(!box||!VLS)return;const top=box.scrollTop,h=box.clientHeight||600,lo=top-400,hi=top+h+400,fe=document.activeElement;
 const keep=fe&&box.contains(fe)&&fe.closest(".lr")?[fe.closest(".lr").dataset.code,fe.dataset.k]:null;let html="";
 for(const x of VLS.items){const b=x.y+(x.t==="g"?(x.old?VLS.H.go:VLS.H.g):VLS.H.r);if(b<lo)continue;if(x.y>hi)break;html+=x.t==="g"?grpHTML(x):rowHTML(x)}
 $("#vlin").innerHTML=html;if(keep){const el=box.querySelector(`.lr[data-code="${keep[0]}"] [data-k="${keep[1]}"]`);if(el)el.focus({preventScroll:true})}stickAisle()}
// The aisle row of the rows at the top of the list stays there, directly under the column header, until the next
// aisle's row pushes it up. It is a copy, hidden from assistive technology: the real row is in the list.
function stickAisle(){const box=$("#vl"),g=$("#lgs");if(!box||!g||!VLS)return;const top=box.scrollTop;let cur=null,next=null;
 for(const x of VLS.items){if(x.t!=="g")continue;if(x.y<=top)cur=x;else{next=x;break}}
 if(!cur||cur.y>=top){g.hidden=true;return}const gh=cur.old?VLS.H.go:VLS.H.g;
 if(g.dataset.a!==cur.a.id||g.hidden){g.innerHTML=grpHTML(Object.assign({},cur,{y:0}));g.dataset.a=cur.a.id}g.hidden=false;
 g.style.transform=`translateY(${next?Math.min(0,next.y-top-gh):0}px)`}
function grpHTML(x){const a=x.a,r=x.old?Site.location(Site.find({aisle:a.id,state:"all"})[0]):null;
 return `<div class="lg${x.old?" old":""}" role="row" style="top:${x.y}px"><span role="gridcell" style="display:contents">${plate(a.id)}<b class="num">${plural(x.n,"location")}</b><span class="num">${a.scan?`Scanned ${whenTxt(a.scan)}`:a.missed?"Not scanned last night":isLive()?(a.pending?"No signal, scans not arrived yet":"Not scanned yet"):"Left out by rule"}</span>${x.old?`<span class="why">${esc(a.missed)}. Showing the most recent reading, from ${whenTxt(r.reading.seen)}.</span>`:""}</span></div>`}
function rowHTML(x){const r=Site.location(x.code),act=x.ri===S.L.act,ti=act?0:-1,on=S.L.cur===x.code,tk=S.L.sel.has(x.code);
 const saw=r.cov==="rule"?"No reading":r.cov==="blocked"?"Could not see":r.reading?r.reading.saw:"Not scanned yet";
 return `<div class="lr${on?" on":""}${tk?" ticked":""}" role="row" aria-rowindex="${x.ri+2}" aria-selected="${on}" data-code="${x.code}" data-ri="${x.ri}" style="top:${x.y}px">
 <span role="gridcell"><label class="tick"><input type="checkbox" data-k="chk" tabindex="${ti}"${tk?" checked":""} aria-label="Select ${x.code}"></label></span>
 <span role="gridcell" class="loc"><button class="lopen" data-k="open" tabindex="${ti}" aria-label="Open ${x.code}">${plate(x.code)}</button></span>
 <span role="gridcell" class="c-occ">${r.occ==="Not known"?`<span class="muted">Not known</span>`:r.occ}</span><span role="gridcell" class="c-wms">${esc(r.wms.text)}</span><span role="gridcell" class="c-saw">${esc(saw)}</span>
 <span role="gridcell" class="c-res">${smk(r.show,true)}${r.stale?` <span class="stale">from ${dayShort(r.reading.seen.o)}</span>`:""}<span class="sm2">${esc(r.wms.text)}, ${r.reading||r.cov!=="noscan"?"saw "+esc(low(saw)):"not scanned yet"}</span></span>
 <span class="op" aria-hidden="true"><svg class="chev" viewBox="0 0 16 16"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg></span></div>`}
function listKey(e){const k=e.key;if(!["ArrowDown","ArrowUp","Home","End","PageDown","PageUp"].includes(k)||!VLS)return;
 if(e.target.closest&&!e.target.closest(".lr")&&e.target.id!=="vl")return;e.preventDefault();
 const n=VLS.rows.length,page=Math.max(1,Math.floor(($("#vl").clientHeight||500)/VLS.H.r)-1);let ri=S.L.act;
 ri=k==="ArrowDown"?ri+1:k==="ArrowUp"?ri-1:k==="Home"?0:k==="End"?n-1:k==="PageDown"?ri+page:ri-page;
 focusRow(Math.max(0,Math.min(n-1,ri)),e.target.dataset&&e.target.dataset.k==="chk"?"chk":"open")}
function focusRow(ri,col){const box=$("#vl");if(!VLS||!VLS.rows.length||!box)return;S.L.act=ri;const x=VLS.rows[ri],H=VLS.H.r;
 if(x.y<box.scrollTop+4)box.scrollTop=Math.max(0,x.y-VLS.H.g);else if(x.y+H>box.scrollTop+box.clientHeight)box.scrollTop=x.y+H-box.clientHeight;
 S.L.top=box.scrollTop;drawWin();const el=box.querySelector(`.lr[data-ri="${ri}"] [data-k="${col==="chk"?"chk":"open"}"]`);if(el)el.focus({preventScroll:true})}
// A press anywhere on a row opens its record, except on its tick box: ticking never opens it
function listClick(e){const row=e.target.closest(".lr");if(!row||e.target.closest(".tick"))return;S.L.act=+row.dataset.ri;locOpen(row.dataset.code)}
function listChange(e){const t=e.target;if(t.dataset.k!=="chk")return;const row=t.closest(".lr"),c=row.dataset.code;S.L.act=+row.dataset.ri;
 if(t.checked)S.L.sel.add(c);else S.L.sel.delete(c);row.classList.toggle("ticked",t.checked);lcSync();if(LSTACK){if(S.L.sel.size>1)locOpenSel(true);else locClose(true)}say(`${S.L.sel.size} location${S.L.sel.size===1?"":"s"} selected`)}
function locClearSel(){S.L.sel.clear();if(LSTACK)locClose(true);drawWin();lcSync();say("Selection cleared");const b=$("#vl");if(b)focusRow(S.L.act,"chk")}
function locOpen(c,via){S.L.cur=c;const p=$("#lrec");if(!p)return render();lsDock(true);
 const bg=document.querySelector(".sheetbg");if(!bg)p.insertAdjacentHTML("beforebegin",`<div class="sheetbg" onclick="locClose()"></div>`);
 if(via!=="stack")LSTACK=null;p.classList.remove("closed");p.innerHTML=(LSTACK?`<p class="recback"><button class="link" onclick="locOpenSel()">Back to the ${n0(LSTACK.length)} ticked</button></p>`:"")+locRecord(c,"list");drawWin();const r=Site.location(c);say(`${c}: ${STATES[r.show].w}`);$("#recH").focus({preventScroll:innerWidth>1000})}
function locClose(keep){const c=S.L.cur;S.L.cur=null;LSTACK=null;lsDock(false);const p=$("#lrec");if(p){p.classList.add("closed");p.innerHTML=recEmpty()}
 const bg=document.querySelector(".sheetbg");if(bg)bg.remove();drawWin();if(c&&VLS&&!keep){const x=VLS.rows.find(r=>r.code===c);if(x)focusRow(x.ri,"open")}}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&S.view==="locations"&&S.L.cur&&$("#lrec")&&$("#lrec").contains(e.target))locClose()});
// Download and print what the filter shows
function locRows(){return locCodes().map(c=>Site.location(c))}
function locCSV(){const rs=locRows(),q=v=>`"${String(v==null?"":v).replace(/"/g,'""')}"`;
 const lines=[["Location","Aisle","Occupancy","WMS lists","Scan saw","Result","From an older scan","Seen","How old","Note","Owner"].map(q).join(",")]
  .concat(rs.map(r=>[r.code,r.aisle,r.occ,r.wms.text,r.cov==="rule"?"No reading":r.cov==="blocked"?"Could not see":r.reading?r.reading.saw:"Not scanned yet",STATES[r.show].w,r.stale?"Yes":"No",r.cov==="rule"?"":r.cov==="blocked"?whenTxt(r.attempt.seen):r.reading?whenTxt(r.reading.seen):"",r.age,r.note,r.owner].map(q).join(",")));
 const blob=new Blob([lines.join("\r\n")+"\r\n"],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);
 a.download=`locations-${S.L.f.state}${S.L.f.aisle?"-"+S.L.f.aisle:S.L.f.zone?"-zone-"+S.L.f.zone:""}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);say(`Downloaded ${rs.length} rows as CSV`)}
function locPrint(){const rs=locRows(),el=$("#printarea");
 el.innerHTML=`<h1>Locations</h1><p>${locCount().replace(/<[^>]+>/g,"")} ${isLive()?`Printed from the simulator's data, site time ${LIVE.clock||"not started"}.`:"Printed from sample data, site time Thursday 07:20."}</p><table><thead><tr><th>Location</th><th>Occupancy</th><th>WMS lists</th><th>Scan saw</th><th>Result</th><th>Note</th><th>Owner</th></tr></thead><tbody>${rs.map(r=>`<tr><td>${r.code}</td><td>${r.occ}</td><td>${esc(r.wms.text)}</td><td>${esc(r.cov==="rule"?"No reading":r.cov==="blocked"?"Could not see":r.reading?r.reading.saw:"Not scanned yet")}</td><td>${STATES[r.show].w}${r.stale?" (older scan)":""}</td><td>${esc(r.note)}</td><td>${esc(r.owner)}</td></tr>`).join("")}</tbody></table>`;
 say("Opening the print dialog");window.print()}

// ---------- F5. Make tasks from a selection ----------
function locDefine(){const codes=[...S.L.sel];if(!codes.length)return;S.L.define=true;S.L.def={codes,d:{}};codes.forEach(c=>{S.L.def.d[c]={code:c,what:"",to:"",who:"",when:"14:00 today"}});render();const h=$("#defH");if(h)h.focus()}
const defOk=d=>!!(d.what&&d.who&&d.when.trim()&&(d.what!=="move"||(Site.location(d.to)&&d.to!==d.code)));
function locDefineView(){const D=S.L.def,n=D.codes.length;
 return siteHead("Locations","",false)+`<p class="crumb"><button class="link" onclick="defCancel()">Locations</button> / Create tasks</p>
 <section class="panel" aria-labelledby="defH"><div class="pad"><h2 id="defH" tabindex="-1">Create a task for each location</h2><p class="muted" style="margin:0">One line per location you selected. A task is defined when it says what to do, who does it and by when, and where to, for a move.</p></div>
 <div class="tabwrap"><table class="deft"><thead><tr><th>Location</th><th>What to do</th><th>Move it to</th><th>Who does it</th><th>By when</th><th></th><th><span class="sr">Remove</span></th></tr></thead><tbody>
 ${D.codes.map((c,j)=>{const d=D.d[c],r=Site.location(c);return `<tr data-code="${c}"><td>${plate(c)}<br>${smk(r.show,true)}</td>
  <td class="c-what"><label class="sr" for="dw${j}">What to do at ${c}</label><select id="dw${j}" onchange="defSet('${c}','what',this.value)"><option value="">Choose</option>${Object.entries(DO).map(([k,t])=>`<option value="${k}"${d.what===k?" selected":""}>${t}</option>`).join("")}</select></td>
  <td class="c-to"><label class="sr" for="dt${j}">Move ${c} to</label><input type="text" id="dt${j}" size="11" value="${esc(d.to)}" placeholder="${d.what==="move"?"Location code":"Only for a move"}"${d.what==="move"?"":" disabled"} oninput="defSet('${c}','to',this.value.toUpperCase())"></td>
  <td class="c-who"><label class="sr" for="dp${j}">Who does it at ${c}</label><select id="dp${j}" onchange="defSet('${c}','who',this.value)"><option value="">Choose</option>${PEOPLE.map(p=>`<option${d.who===p?" selected":""}>${p}</option>`).join("")}</select></td>
  <td class="c-when"><label class="sr" for="dd${j}">By when, ${c}</label><input type="text" id="dd${j}" size="11" value="${esc(d.when)}" oninput="defSet('${c}','when',this.value)"></td>
  <td><span id="ds${j}" class="${defOk(d)?"ok":"no"}">${defOk(d)?"Defined":"Not yet"}</span></td>
  <td><button class="link" onclick="defRemove('${c}')" aria-label="Remove ${c} from the selection">Remove</button></td></tr>`}).join("")}</tbody></table></div>
 <div class="deffoot"><span class="defcount" id="defcount" aria-live="polite">${defCount()}</span><div class="acts"><button class="btn" onclick="defCancel()">Cancel</button><button class="btn go" id="defGo" onclick="defCreate()"${D.codes.every(c=>defOk(D.d[c]))?"":" disabled"}>Create ${n} task${n>1?"s":""}</button></div></div></section>`}
function defCount(){const D=S.L.def,n=D.codes.length,k=D.codes.filter(c=>defOk(D.d[c])).length;return `${k} of ${n} task${n>1?"s":""} defined`}
function defSet(c,k,v){const D=S.L.def,d=D.d[c];d[k]=v;const j=D.codes.indexOf(c);
 if(k==="what"){const t=$("#dt"+j);t.disabled=v!=="move";t.placeholder=v==="move"?"Location code":"Only for a move";if(v!=="move"){d.to="";t.value=""}}
 const ok=defOk(d),s=$("#ds"+j);s.textContent=ok?"Defined":"Not yet";s.className=ok?"ok":"no";$("#defcount").textContent=defCount();$("#defGo").disabled=!D.codes.every(x=>defOk(D.d[x]))}
function defRemove(c){const D=S.L.def,j=D.codes.indexOf(c);D.codes.splice(j,1);delete D.d[c];S.L.sel.delete(c);say(c+" removed");
 if(!D.codes.length){defCancel();return}render();const n=$("#dw"+Math.min(j,D.codes.length-1));if(n)n.focus()}
function defCancel(){S.L.define=false;S.L.def=null;render();const b=$("#vl");if(b)b.focus()}
function defCreate(){const D=S.L.def;if(!D.codes.every(c=>defOk(D.d[c])))return;const made=makeTasks(D.codes.map(c=>D.d[c]),"Locations");
 S.L.sel.clear();S.L.define=false;S.L.def=null;say(`${made.length} task${made.length>1?"s":""} created and sent`);go("follow")}

// ---------- F2 and F8. Racks: the site plan, one aisle from the front, one location with its neighbours ----------
function rkOpenLoc(cd){const r=Site.location(cd);if(!r)return;S.R.aisle=r.aisle;S.R.loc=r.code;S.R.from=S.view;go("racks")}
function racks(){const R=S.R;if(R.loc)return rkLoc();if(R.aisle)return rkAisle();return rkPlan()}
function tileClass(c){const bad=c.st.none+c.st.gone+c.st.other;
 return bad?"has-flag":c.st.person?"has-person":c.st.noscan+c.st.blocked>c.n/2?"has-unk":c.st.rule===c.n?"has-rule":c.st.blocked||c.st.noscan?"has-unk":""}
function tileLabel(a,c){const bad=c.st.none+c.st.gone+c.st.other,p=[];if(bad)p.push(`${bad} do${bad===1?"es":""} not match the WMS`);if(c.st.person)p.push(`${c.st.person} need${c.st.person===1?"s":""} a person`);
 if(c.st.blocked)p.push(`${c.st.blocked} could not be scanned`);if(c.st.noscan)p.push(`${c.st.noscan} not scanned ${isLive()?"yet":"last night"}`);if(c.st.rule)p.push(`${c.st.rule} left out by rule`);
 return `Aisle ${a.id}. ${p.length?p.join(", "):"Everything scanned matches"}. ${a.scan?"Scanned "+whenTxt(a.scan):a.missed?"Not scanned last night":isLive()?(a.pending?"No signal, scans not arrived yet":"Not scanned yet"):"Not on the route"}.`}
function breakdown(c,title){const scanned=c.n-c.st.blocked-c.st.noscan-c.st.rule,o=c.occupied,e=c.empty,u=c.n-o-e;
 return `<h2>${title}</h2><p class="meta num">${n0(c.n)} locations</p>
 <div class="occbar" role="img" aria-label="Occupancy: ${o} occupied, ${e} empty, ${u} not known"><i class="o1" style="width:${pct(o,c.n,1)}%"></i><i class="o2" style="width:${pct(e,c.n,1)}%"></i><i class="o3" style="width:${pct(u,c.n,1)}%"></i></div>
 <ul class="brk"><li><span>Occupied</span><b class="num">${n0(o)}</b></li><li><span>Empty</span><b class="num">${n0(e)}</b></li><li><span>Not known</span><b class="num">${n0(u)}</b></li></ul>
 <ul class="brk">${["match","person","none","gone","other","blocked","noscan","rule"].map(k=>`<li>${smk(k)}<b class="num">${n0(c.st[k])}</b></li>`).join("")}</ul>
 <p class="hint" style="margin:0">Occupancy counts what was seen ${tnS()}. ${n0(scanned)} locations were scanned.</p>`}
// The simulator's aisles need not all be the same length: "of 10 bays", or "of 4 to 6 bays"
const bayRange=as=>{const b=as.map(a=>a.bays),lo=Math.min(...b),hi=Math.max(...b);return lo===hi?String(lo):`${lo} to ${hi}`};
function rkPlan(){const lay=Site.layout(),c=Site.counts({rule:true,by:"aisle"}),in3d=v3On("racks"),pin=S.R.pin,pinA=pin&&(pin.code?Site.location(pin.code).aisle:pin.aisle);
 return siteHead("Racks",(lay.live?tnPC()+" results so far":"Last night's results")+(in3d?", rack by rack. Choose a location to see its record beside the model.":", aisle by aisle. Choose an aisle to see its face from the front."),true)+
 v3Work("racks",{zones:lay.zones.map(z=>z.id),key:rk3Key(),chosen:!!(pin||S.R.hl),colLabel:pin?"Pinned location":"Breakdown",
  col:pin?(pin.code?rk3PinCol(pin.code):rk3BayCol(pin.aisle,pin.bay)):breakdown(c,lay.example?"The example":"The whole site"),
  plan:`<section class="panel plan" aria-label="Site plan">
  ${lay.zones.map(z=>{const as=lay.aisles.filter(a=>a.zone===z.id);return `<div class="zn"><h2>${z.name}<span>${esc(z.what)}, ${as.length} ${z.kind==="block"?"lanes":"aisles"} of ${bayRange(as)} bays</span></h2>
   <div class="ztiles" role="group" aria-label="${z.name}">${as.map(a=>{const k=c.by[a.id];return `<button class="at ${tileClass(k)}${a.id===pinA?" pinned":""}" data-aisle="${a.id}" onclick="rkAisleGo('${a.id}')" aria-label="${esc(tileLabel(a,k))}${a.id===pinA?" Pinned.":""}"><span class="num">${a.id.replace(/^[A-Z]+-/,"")}</span>${k.need?`<small class="num" aria-hidden="true">${k.need}</small>`:""}</button>`}).join("")}</div></div>`}).join("")}
  <div class="key" style="margin-top:.6rem"><span><i class="kc cell flag"></i>Something does not match the WMS</span><span><i class="kc cell person"></i>Needs a person</span><span><i class="kc cell blocked"></i>Not known in part or whole</span><span><i class="kc cell rule"></i>Left out by rule</span><span><i class="kc cell"></i>Everything matches</span></div>
  <p class="hint" style="margin:.4rem 0 0">The small number in a tile is how many of its locations need someone. A long aisle almost always has one, so read the number as well as the colour.</p></section>`,
  after:in3d?`<section class="panel pad v3list" aria-label="Aisles">${rk3Chips()}</section>`:""})}
function rkAisleGo(id){S.R.aisle=id;S.R.loc=null;go("racks");const h=$("#aisleH");if(h)h.focus({preventScroll:true})}
// In tablet mode (the class tab on <html>) a bay is at least 44 px wide, so that it is easy to touch: fewer bays to a row.
// How many bays go on one row of a face, so that every cell is at least 44 px wide in tablet mode, and on the desktop
// 38.4 px wide, so that at its shape (1.6 to 1) it is 24 px tall. It is worked out from the face's width when it was last drawn (FACEW): the window and the menu, full or rail,
// both change it. Before the first drawing it is estimated from the window.
let FACEW=0;
function faceCols(a){const tab=document.documentElement.classList.contains("tab");
 if(FACEW){const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16,min=tab?44:38.4,gap=tab?4:3;return Math.max(1,Math.min(a.bays,Math.floor((FACEW-1.4*rem)/(min+gap))))}
 if(tab)return Math.max(5,Math.min(a.bays,Math.floor((innerWidth-(innerWidth>=1000?723:202))/48)));
 const w=Math.min(innerWidth,1440)-(innerWidth>1000?560:80);return Math.max(5,Math.min(a.bays,Math.floor(w/30)))}
// After a face is drawn: if its width changed enough to change how many bays fit on a row, it is drawn once more
function faceFit(){const f=document.querySelector("#app .face.site[class*='v-']");if(!f||!S.R.aisle)return;const w=f.clientWidth,a=Site.layout().aisles.find(x=>x.id===S.R.aisle);if(!a||Math.abs(w-FACEW)<2)return;
 const before=FACEW?faceCols(a):-1;FACEW=w;if(faceCols(a)!==before)queueMicrotask(render)}
addEventListener("resize",()=>{if(S.view==="racks")requestAnimationFrame(faceFit)});
// The simulator does not send the shape of what the robot saw, so in live mode the face shows results only
const rkViewNow=()=>isLive()&&S.R.view==="shape"?"results":S.R.view;
function siteFace(a,opt){opt=opt||{};const lv=a.levels.split("").reverse(),view=rkViewNow(),b0=opt.from||1,b1=opt.to||a.bays,max=opt.cols||Math.min(b1-b0+1,faceCols(a)),per=Math.ceil((b1-b0+1)/Math.ceil((b1-b0+1)/max));
 const sel=opt.sel;let h="";
 for(let s=b0;s<=b1;s+=per){const e=Math.min(b1,s+per-1),nb=e-s+1;
  h+=`<div class="face site ${opt.mini?"":"v-"+view}" role="grid" aria-label="Aisle ${a.id}, bays ${pad(s)} to ${pad(e)}" style="grid-template-columns:1.4rem repeat(${nb},minmax(0,1fr))${opt.mini?"":""}">`;
  lv.forEach(l=>{h+=`<div class="lv" role="rowheader">${l}</div>`;for(let b=s;b<=e;b++){const cd=code(a.id,b,l),r=Site.location(cd),st=STATES[r.show],empty=r.show==="match"&&r.occ==="Empty";
    const cls=(r.stale?"unscan":st.cell)+(empty&&!r.stale?" empty":""),vol=r.fill!=null?`<span class="vol" style="height:${Math.max(6,r.fill*.9)}%"></span>`:r.occ==="Not known"||r.stale?`<span class="vol unk"></span>`:`<span class="vol none"></span>`;
    h+=`<button class="cell ${cls}" role="gridcell" data-code="${cd}" tabindex="${(sel?cd===sel:b===b0&&l===lv[lv.length-1])?0:-1}" aria-pressed="${cd===sel}" aria-label="${cd}, ${low(st.w)}${empty?", empty":""}${r.stale?", not scanned last night":""}">${vol}</button>`}
   h+=`<div></div><div class="beam"></div>`});
  h+=`<div></div>`;for(let b=s;b<=e;b++)h+=`<div class="by num">${pad(b)}</div>`;h+=`</div>`}
 return h}
function faceKey(a){const seen=new Set(Site.find({aisle:a.id,rule:true,state:"all"}).map(c=>{const r=Site.location(c);return r.stale?"stale":r.show==="match"&&r.occ==="Empty"?"empty":r.show}));
 const it=[["none","flag",STATES.none.w],["gone","flag",STATES.gone.w],["other","flag",STATES.other.w],["person","person",STATES.person.w],["blocked","blocked",STATES.blocked.w],["stale","unscan","Not scanned last night"],["noscan","unscan","Not scanned yet"],["rule","rule",STATES.rule.w],["match","","Matches"],["empty","empty","Empty, as expected"]];
 return `<div class="key">${it.filter(x=>seen.has(x[0])).map(x=>`<span><i class="kc cell ${x[1]}"></i>${x[2]}</span>`).join("")}<span><i class="kc cell" style="box-shadow:inset 0 0 0 2px var(--violet);background:#fff"></i>Selected</span></div>`}
function rkAisle(){const lay=Site.layout(),a=lay.aisles.find(x=>x.id===S.R.aisle),i=lay.aisles.indexOf(a),c=Site.counts({aisle:a.id,rule:true}),prev=lay.aisles[i-1],next=lay.aisles[i+1];
 return siteHead("Racks","",true)+`<p class="crumb"><button class="link" onclick="S.R.aisle=null;go('racks')">Racks</button> / Zone ${a.zone} / Aisle ${a.id}</p>
 <div class="rsplit"><section class="panel aface" aria-label="Aisle ${a.id}"><div class="ahead"><div><h2 style="margin:0" id="aisleH" tabindex="-1">Aisle ${a.id}, seen from the front</h2>
  <p class="meta num">${a.scan?`Scanned ${whenTxt(a.scan)}`:a.missed?`Not scanned last night. ${esc(a.missed)}.`:isLive()?(a.pending?`${quietBot(a.id)} has no signal, so its scans of this aisle may not have arrived yet`:"Not scanned yet"):"Not on the robot's route"}. ${a.bays} bays, levels ${a.levels.charAt(0)} to ${a.levels.slice(-1)}.</p></div>${viewSeg()}</div>
  ${a.missed?`<div class="strip" style="margin:.6rem 0 0"><b>Not scanned last night</b>Every location here is drawn as not known. Choose one to see its most recent reading and its date.</div>`:""}
  <div class="fwrap" id="fwrap">${siteFace(a)}${S.R.view==="photo"?`<div class="photoveil"><span>Scan photo not included in this concept</span></div>`:""}<div class="panel peek" id="peek" hidden></div></div>
  ${faceKey(a)}<p class="hint">Point at a location or move to it with the arrow keys to see a summary. Choose it to open its record.</p>
  <div class="anav">${prev?`<button class="btn sm" onclick="rkAisleGo('${prev.id}')">Previous aisle, ${prev.id}</button>`:""}${next?`<button class="btn sm" onclick="rkAisleGo('${next.id}')">Next aisle, ${next.id}</button>`:""}<button class="btn sm" onclick="locShow({aisle:'${a.id}',state:'all'})">See ${a.id} in Locations</button></div></section>
  <aside class="panel side2" aria-label="Breakdown">${breakdown(c,"Aisle "+a.id)}</aside></div>`}
function viewSeg(){const v=rkViewNow();return `<div class="seg" role="group" aria-label="How the aisle is drawn">${[["results","Results"],["shape","Scan shape"],["photo","Photo"]].filter(x=>!(isLive()&&x[0]==="shape")).map(([k,t])=>`<button aria-pressed="${v===k}" onclick="rkView('${k}')">${t}</button>`).join("")}</div>`}
function rkView(v){S.R.view=v;const f=document.activeElement&&document.activeElement.closest(".seg");render();if(f){const b=[...document.querySelectorAll(".seg button")].find(x=>x.getAttribute("aria-pressed")==="true");if(b)b.focus()}say(v==="results"?"Showing results":v==="shape"?"Showing the scan shape":"Showing photos")}
function rkLoc(){const r=Site.location(S.R.loc),a=aisleRec(r.aisle),b0=Math.max(1,r.bay-3),b1=Math.min(a.bays,r.bay+3);
 return siteHead("Racks","",true)+`<p class="crumb"><button class="link" onclick="S.R.aisle=null;S.R.loc=null;go('racks')">Racks</button> / <button class="link" onclick="S.R.loc=null;go('racks')">Aisle ${a.id}</button> / ${r.code}</p>
 <section class="panel aface nbr" aria-label="Neighbours of ${r.code}"><div class="ahead"><h2 style="margin:0">${r.code} and its neighbours</h2>${viewSeg()}</div>
  <div class="fwrap" id="fwrap">${siteFace(a,{from:b0,to:b1,sel:r.code,cols:b1-b0+1})}${S.R.view==="photo"?`<div class="photoveil"><span>Scan photo not included in this concept</span></div>`:""}<div class="panel peek" id="peek" hidden></div></div>
  <p class="hint" style="margin:.3rem 0 0">Bays ${pad(b0)} to ${pad(b1)}. Choose a neighbour to move to it.</p></section>
 <section class="panel lrec rkrec" aria-label="Location record">${locRecord(r.code,"rack")}</section>`}
function peekHTML(cd){const r=Site.location(cd),rd=r.reading;return `<h4>${plate(cd)}</h4>${S.R.view==="photo"?`<div class="photo" style="margin:.1rem 0 .4rem">Scan photo not included in this concept</div>`:""}${smk(r.show)}<p class="num">${r.cov==="rule"?"Not scanned, by rule":r.cov==="blocked"?`Could not see, ${hhmm(r.attempt.seen.m)}`:!rd?"Not scanned yet":`${r.stale?"Last seen ":""}${whenTxt(rd.seen)}`}</p><p>${r.cov==="rule"||r.cov==="blocked"||!rd?`WMS lists ${esc(low(r.wms.text))}`:esc(rd.saw)+(r.wms.label&&rd.label!==r.wms.label?`. WMS lists ${esc(low(r.wms.text))}`:"")}</p>`}
function mountRacks(){if($("#v3host"))v3Mount(rk3());mountPinFace();faceFit();const w=$("#fwrap");if(!w)return;const pk=$("#peek");
 const show=el=>{const cd=el.dataset.code;pk.innerHTML=peekHTML(cd);pk.hidden=false;const wr=w.getBoundingClientRect(),cr=el.getBoundingClientRect();
  let x=cr.left-wr.left+cr.width/2-124,y=cr.top-wr.top-pk.offsetHeight-8;x=Math.max(0,Math.min(x,wr.width-pk.offsetWidth));if(y<0)y=cr.bottom-wr.top+8;pk.style.left=x+"px";pk.style.top=y+"px"};
 w.addEventListener("mouseover",e=>{const c=e.target.closest(".cell");if(c)show(c)});w.addEventListener("mouseleave",()=>{pk.hidden=true});
 w.addEventListener("focusin",e=>{const c=e.target.closest(".cell");if(c)show(c)});w.addEventListener("focusout",()=>{pk.hidden=true});
 w.addEventListener("click",e=>{const c=e.target.closest(".cell");if(!c)return;S.R.loc=c.dataset.code;go("racks");const s=$('.cell[aria-pressed="true"]');if(s)s.focus({preventScroll:true})});
 w.addEventListener("keydown",e=>{const c=e.target.closest(".cell");if(!c||!/^Arrow/.test(e.key))return;e.preventDefault();
  const all=[...w.querySelectorAll(".cell")],r=Site.location(c.dataset.code),a=aisleRec(r.aisle),lv=a.levels;let b=r.bay,l=lv.indexOf(r.level);
  if(e.key==="ArrowRight")b++;else if(e.key==="ArrowLeft")b--;else if(e.key==="ArrowUp")l++;else l--;
  const n=all.find(x=>x.dataset.code===code(a.id,b,lv[l]));if(n){all.forEach(x=>{x.tabIndex=-1});n.tabIndex=0;n.focus()}})}
document.addEventListener("keydown",e=>{const t=e.target;if(!t||!t.classList||!t.classList.contains("at")||!/^Arrow/.test(e.key))return;e.preventDefault();
 const all=[...document.querySelectorAll(".at")],i=all.indexOf(t),g=t.parentElement,cols=getComputedStyle(g).gridTemplateColumns.split(" ").length;
 const n=e.key==="ArrowRight"?i+1:e.key==="ArrowLeft"?i-1:e.key==="ArrowDown"?i+cols:i-cols;if(all[n])all[n].focus()});

// In live mode, an aisle whose scans may not have arrived because the robot has no signal, said the way the brief says it
function covPend(lay){const pend=lay.aisles.filter(a=>a.pending);if(!pend.length)return "";const n=pend.reduce((t,a)=>t+a.bays*a.levels.length,0),who=quietBot(pend[0].id);
  return `<div class="strip"><b>${andJoin(pend.map(a=>a.id))}: ${/ robot$/.test(who)?low(who):who} has no signal</b>It may already have scanned ${pend.length>1?"these aisles":"this aisle"}: it keeps what it sees and sends it when it reconnects. Until then, ${pend.length>1?"their":"its"} ${n0(n)} locations are counted as not scanned yet.</div>`}
// ---------- F4. Coverage: last night in figures. Every figure opens the list of the locations behind it. ----------
function coverage(){const c=Site.counts({rule:true}),lay=Site.layout(),scanned=c.n-c.st.blocked-c.st.noscan-c.st.rule,mis=c.st.none+c.st.gone+c.st.other,missed=lay.aisles.filter(a=>a.missed);
 const sp=Math.round(c.fill/scanned),acc=pct(c.putOk,c.putOk+c.putBad,1);
 const fig=(n,label,f,sub,mkk)=>`<button class="fig" onclick='locShow(${JSON.stringify(f)})'><b class="num">${n}</b>${mkk?smk(mkk):`<span>${label}</span>`}${sub?`<small>${sub}</small>`:""}<span class="go" aria-hidden="true">See the locations</span></button>`;
 const w=(n,t)=>`<i style="width:${pct(n,t,2)}%"`;
 if(!scanned)return siteHead("Coverage","",true)+`<div class="panel none"><h2>${lay.example?"No scans: this is an example":lay.live?"No scans yet "+tnS():"No scan has arrived for last night"}</h2><p>${lay.example?`The simulator has not sent its layout yet, so an example of ${n0(c.n)} locations stands in until it does.`:"Until a scan arrives, every location is unknown, not clear."}${lay.live&&!lay.example?` The simulator's ${plural(lay.aisles.length,"aisle")} hold ${n0(c.n)} locations.`:""}</p></div>`;
 return siteHead("Coverage",lay.live?`The robot's scans so far ${tnS()}, ${hhmm(lay.night.from.m)} to ${hhmm(lay.night.to.m)}. ${n0(c.n)} locations in the simulator's ${plural(lay.aisles.length,"aisle")}.`:`Last night's scan, ${hhmm(lay.night.from.m)} to ${hhmm(lay.night.to.m)}. ${n0(c.n)} locations on the site.`,true)+`
 ${covPend(lay)}${missed.length?`<div class="strip"><b>${andJoin(missed.map(a=>a.id))} ${missed.length>1?"were":"was"} not scanned last night</b>${esc(missed[0].missed)}. Their ${n0(c.st.noscan)} locations are counted as not scanned yet, and they are unknown, not clear.</div>`:""}
 <section class="figsec" aria-labelledby="cv1"><h2 id="cv1">What the robot covered</h2>
  <div class="covbar" role="img" aria-label="${n0(scanned)} scanned, ${c.st.blocked} could not scan, ${c.st.noscan} not scanned yet, ${c.st.rule} left out by rule">${w(scanned,c.n)} class="cb-scan"></i>${w(c.st.blocked,c.n)} class="cb-blk"></i>${w(c.st.noscan,c.n)} class="cb-nos"></i>${w(c.st.rule,c.n)} class="cb-rule"></i></div>
  <div class="figs">${fig(n0(scanned),"Scanned",{state:"scanned"},`${pct(scanned,c.n,1)}% of the site`)}${fig(n0(c.st.blocked),"",{state:"blocked"},"Unknown, not clear","blocked")}${fig(n0(c.st.noscan),"",{state:"noscan"},"Unknown, not clear","noscan")}${lay.live?"":fig(n0(c.st.rule),"",{state:"rule",rule:true},"The robot is told to skip these","rule")}</div></section>
 <section class="figsec" aria-labelledby="cv2"><h2 id="cv2">Of the ${n0(scanned)} scanned</h2>
  <div class="covbar" role="img" aria-label="${c.st.match} match, ${c.st.person} need a person, ${mis} do not match the WMS">${w(c.st.match,scanned)} class="cb-ok"></i>${w(c.st.person,scanned)} class="cb-per"></i>${w(mis,scanned)} class="cb-bad"></i></div>
  <div class="figs three">${fig(n0(c.st.match),"",{state:"match",night:"last"},`${pct(c.st.match,scanned,1)}%`,"match")}${fig(n0(c.st.person),"",{state:"person",night:"last"},`${pct(c.st.person,scanned,1)}%`,"person")}${fig(n0(mis),"Does not match the WMS",{state:"mismatch",night:"last"},`${pct(mis,scanned,1)}%`)}</div></section>
 <section class="figsec" aria-labelledby="cv3"><h2 id="cv3">The ${n0(mis)} that do not match the WMS</h2>
  <div class="figs three">${fig(n0(c.st.none),"",{state:"none",night:"last"},"Often put away before it was booked in","none")}${fig(n0(c.st.gone),"",{state:"gone",night:"last"},"Picked or moved without a record","gone")}${fig(n0(c.st.other),"",{state:"other",night:"last"},"Put away in the wrong place","other")}</div></section>
 <section class="figsec" aria-labelledby="cv4"><h2 id="cv4">Other figures from the scan</h2>
  <div class="figs five">${fig(n0(c.occupied),"Occupied",{state:"occupied"},`${pct(c.occupied,scanned,1)}% of the scanned`)}${fig(n0(c.empty),"Empty",{state:"empty"},`${pct(c.empty,scanned,1)}% of the scanned`)}
   ${lay.live?"":fig(sp+"%","Space used",{state:"occupied"},"Of the space in the scanned locations")}${fig(acc+"%","Put-away accuracy",{state:"put"},`${c.putOk} of ${c.putOk+c.putBad} read pallets put away ${lay.live?tnS():"since the previous scan"}`)}${lay.live?"":fig(n0(c.newl),"New labels seen",{state:"newl"},"Pallets the robot had not seen before")}</div>
  <p class="hint">${lay.live?`How these are worked out: occupied and empty count only locations scanned ${tnS()}. Put-away accuracy counts pallets put away ${tnS()} before the robot passed whose label it read, and the share found where the WMS lists them. The simulator does not send how full a location is, or which labels the robot has seen before.`:"How these are worked out: occupied and empty count only locations scanned last night. Space used adds up how full each scanned location looked. Put-away accuracy counts pallets put away since the previous scan whose label the robot read, and the share found where the WMS lists them."}</p></section>`}
