// ===================== Logbook: Findings. Every finding from the last 30 days, and what became of it =====================
// Stage 2 of "the brief, then the logbook" (2 December). A row is one finding, from the scan that first saw it until a scan
// no longer sees it; its later sightings are folded inside it. A problem that appears again after it was gone is a new
// row, marked as come back and linked to the earlier one. The history is invented and fixed: the same at every load, the
// 30 days that end on the scenario's own day. Today's rows come from the brief's findings, the tasks from S.log, and the
// rows of the three building kinds from Floor, Signal and Rack movement, so this page and those cannot disagree.
Object.assign(S,{LG:{per:7,where:"",kind:"",what:"all",cur:null}});

const LGK={empty:"Pallets in locations listed as empty",cages:"Roll cages in front of pick faces",merge:"Part pallets to merge",far:"Busy lines stored far from the front",
 wrap:"Torn wrap on a pallet at height",wrong:"Wrong pallet in a reserved location",mixed:"Mixed lines in one pick face",loose:"Loose load in a top bay",
 floormap:"Floor",signal:"Signal",steel:"Rack movement"};
const LGBLD=["floormap","signal","steel"];
const LGW=["no","one","two","three","four","five","six","seven","eight","nine","ten"];
// The headline, written as the brief writes them
function lgHead(k,n,aisle){const no=aisle.slice(2);switch(k){
 case "empty":return n===1?"1 pallet was scanned in a location the WMS lists as empty":`${n} pallets were scanned in locations the WMS lists as empty`;
 case "cages":return `Roll cages are standing in front of ${LGW[n]||n} pick faces in aisle ${no}`;
 case "merge":return `${n*2} locations hold part pallets of the same slow lines`;
 case "far":return `${cap(LGW[n]||String(n))} of the 20 most-picked lines are stored at the far end of Zone ${aisle[0]}`;
 case "wrap":return "Wrap is torn on a pallet at height";
 case "wrong":return "A reserved location holds a different pallet";
 case "mixed":return "Two lines share one pick face";
 case "loose":return "A load in a top bay looks loose"}}
const LGOWN={empty:"Priya",cages:"Dan",merge:"Tom",far:"Tom",wrap:"Marek",wrong:"Priya",mixed:"Tom",loose:"Marek"};
const LGWHY={empty:"Receiving books these in after 07:00.",cages:"Cages parked for an inbound trailer, moved by 09:00.",merge:"No room to merge before the delivery.",far:"Waiting for the new slotting plan.",
 wrap:"Known damage, already claimed from the carrier.",wrong:"Swapped on purpose for a customer order.",mixed:"Agreed with the client for the promotion.",loose:"Checked from the ground, the load is secure."};
const lgT=m=>hhmm(m);

// The fixed history: hand-written rows that the page already tells (the five tasks of yesterday, the roll cages, put-away
// running ahead of booking in), and the rest drawn from a seeded generator, so every load is the same.
let LGH=null;
function lgHistory(){if(LGH)return LGH;const H=[];let id=0;
 const add=o=>{o.id=o.id||"H"+(++id);o.place=o.place||o.aisle;o.head=o.head||lgHead(o.k,o.n||1,o.aisle);o.seen=o.seen||[[o.d,o.t]];H.push(o);return o};
 // the roll cages in A-07: cleared, confirmed clear, back. Today's row is the brief's finding 2.
 add({id:"HC1",k:"cages",aisle:"A-07",n:4,d:-17,t:"04:40",dec:{k:"sent",who:"Dan",by:"Sam",d:-17,t:"07:55"},task:{rep:"done",ver:"ok",vd:-16},next:{k:"back",d:-3}});
 add({id:"HC2",k:"cages",aisle:"A-07",n:5,d:-3,t:"04:52",back:"HC1",dec:{k:"sent",who:"Dan",by:"Sam",d:-3,t:"07:40"},task:{rep:"done",rd:-2,ver:"ok",vd:-1},next:{k:"back",d:0}});
 // put-away running ahead of booking in: Zone B, more each night this week
 add({k:"empty",aisle:"B-14",n:4,d:-9,t:"05:35",dec:{k:"sent",who:"Priya",by:"Sam",d:-9,t:"07:30"},task:{rep:"done",ver:"ok",vd:-8},next:{k:"ok",d:-8}});
 add({k:"empty",aisle:"B-12",n:3,d:-6,t:"05:20",dec:{k:"none"},next:{k:"self",d:-6,t:"07:40"}});
 add({k:"empty",aisle:"B-14",n:5,d:-5,t:"05:48",dec:{k:"dis",by:"Sam",d:-5,t:"07:35",why:LGWHY.empty},next:{k:"gone",d:-4,t:"05:40"}});
 add({k:"empty",aisle:"B-10",n:6,d:-4,t:"05:05",seen:[[-4,"05:05"],[-3,"05:12"]],dec:{k:"none"},next:{k:"gone",d:-2,t:"05:09"}});
 add({k:"empty",aisle:"B-12",n:7,d:-3,t:"05:26",dec:{k:"none"},next:{k:"self",d:-3,t:"07:15"}});
 add({k:"empty",aisle:"B-14",n:8,d:-2,t:"05:44",dec:{k:"none"},next:{k:"self",d:-2,t:"07:20"}});
 add({k:"empty",aisle:"B-10",n:9,d:-1,t:"05:15",dec:{k:"none"},next:{k:"self",d:-1,t:"07:25"}});
 // yesterday's five tasks, as the Tasks page has them: the same place, owner, approval and outcome
 add({k:"wrap",aisle:"D-21",place:"D-21, level E",d:-1,t:"04:48",dec:{k:"sent",who:"Marek",by:"Sam",d:-1,t:"08:12"},log:"Torn wrap on a pallet at height"});
 add({k:"wrong",aisle:"B-03",place:"B-03-05-D",d:-1,t:"05:20",seen:[[-1,"05:20"],[0,"05:31"]],dec:{k:"sent",who:"Priya",by:"Sam",d:-1,t:"08:20"},log:"Wrong pallet in a reserved location"});
 add({k:"mixed",aisle:"D-04",place:"D-04-02-A",d:-1,t:"05:55",dec:{k:"sent",who:"Tom",by:"Tom",d:-1,t:"11:30"},log:"Mixed lines in one pick face"});
 add({k:"merge",aisle:"C-02",n:12,d:-1,t:"06:05",dec:{k:"sent",who:"Tom",by:"Tom",d:-1,t:"14:40"},log:"Part pallets to merge"});
 add({k:"loose",aisle:"A-11",place:"A-11, level F",d:-1,t:"04:20",dec:{k:"sent",who:"Marek",by:"Sam",d:-1,t:"09:05"},log:"Loose load in a top bay"});
 // busy lines in Zone E, set aside until the new slotting plan moved them
 add({k:"far",aisle:"E-22",n:5,d:-24,t:"06:18",seen:[[-24,"06:18"],[-23,"06:02"],[-22,"06:11"]],dec:{k:"dis",by:"Tom",d:-24,t:"09:10",why:LGWHY.far},next:{k:"gone",d:-21,t:"05:58"}});
 // the rest: three to five a day across the zones, from a seeded generator
 let seed=20261126;const R=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296};
 const lay=Site.layout(),aisles=lay.aisles.filter(a=>!a.missed).map(a=>a.id),kinds=["empty","empty","cages","merge","wrap","wrong","mixed","loose","far"];
 const taken=new Set(["A-07|cages","B-14|empty","B-12|empty","B-10|empty","D-22|far"]);
 for(let d=-29;d<=-2;d++){const have=H.filter(x=>x.d===d).length,want=3+Math.floor(R()*3);
  for(let i=have;i<want;i++){let k,a,g=0;do{k=kinds[Math.floor(R()*kinds.length)];a=aisles[Math.floor(R()*aisles.length)];g++}while(taken.has(a+"|"+k)&&g<20);
   const t=lgT(230+Math.floor(R()*170)),r=R(),rec=k==="empty"||k==="wrong"||k==="mixed",n=k==="empty"?2+Math.floor(R()*5):k==="cages"?2+Math.floor(R()*4):k==="merge"?4+Math.floor(R()*8):k==="far"?3+Math.floor(R()*4):1;
   const seen=[[d,t]];const extra=Math.floor(R()*3);for(let j=1;j<=extra&&d+j<0;j++)seen.push([d+j,lgT(230+Math.floor(R()*170))]);
   const last=seen[seen.length-1][0],by=R()<.75?"Sam":"Tom",at=lgT(430+Math.floor(R()*240));
   let o={k,aisle:a,n,d,t,seen};
   if(r<.52)Object.assign(o,{seen:[[d,t]],dec:{k:"sent",who:LGOWN[k],by,d,t:at},task:{rep:R()<.7?"done":null,ver:"ok",vd:d+1},next:{k:"ok",d:d+1}});
   else if(r<.66)Object.assign(o,{dec:{k:"dis",by,d,t:at,why:LGWHY[k]},next:{k:"gone",d:Math.min(-1,last+1),t:lgT(230+Math.floor(R()*170))}});
   else if(r<.82&&rec)Object.assign(o,{dec:{k:"none"},next:{k:"self",d:last,t:lgT(420+Math.floor(R()*120))}});
   else Object.assign(o,{dec:{k:"none"},next:{k:"gone",d:Math.min(-1,last+1),t:lgT(230+Math.floor(R()*170))}});
   add(o)}}
 LGH=H;return H}

// Today's findings, from the brief. The decision follows the session: sent, dismissed, or still to decide.
const LGDIS={};
$("#scenario").addEventListener("change",()=>{for(const k in LGDIS)delete LGDIS[k];S.LG.cur=null});
function lgToday(){if(S.sc==="empty")return [];const ids=base().map(f=>f.id);
 const fs=S.findings.filter(f=>!f.hidden||f.status==="wait").concat(Object.keys(LGDIS).filter(id=>!S.findings.some(f=>f.id===id)).map(id=>LGDIS[id].f)).sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
 return fs.map((f,i)=>{const l=S.log.find(x=>x.fid===f.id),stale=isStale(f);
  const t=f.live?(f.scanT||LIVE.clock||""):stale?"00:15":f.scanT,d=stale&&!f.live?-1:0,kind=f.id==="F2"?"cages":f.id==="F3"?"merge":f.id==="F4"?"far":"empty";
  return {id:"T"+f.id,fid:f.id,k:f.live?"empty":kind,aisle:f.aisle,place:f.where||f.aisle,head:titleOf(f),d,t,seen:[[d,t]],today:true,ord:i,stale,
   back:f.status==="rec"?"HC2":null,dec:l?{k:"sent",who:l.owner,by:l.by,d:0,t:f.sentAt}:{k:"need"},task:l?null:undefined,logRef:l||null,next:{k:"still"}}});}
// The rows of the three building kinds: what Floor, Signal and Rack movement hold, and what has gone. Built from what each
// page states; nothing more is made up for them.
function lgBuilding(){const out=[];
 // Where the brief has no building block (the old scan, and nothing to decide), the logbook leaves these rows out too,
 // so its "need a decision" always agrees with the brief
 if(S.sc==="stale"||S.sc==="empty")return out;
 Site.floor().forEach(m=>{if(m.st.k==="unk")return;const f=fmFacts(m),l=propSent("floor",m.id),seen=[];if(f.first!=null)for(let n=f.first;n<=f.last;n++)if(n===0?!!(m.seen||(m.tonight&&m.tonight.state==="seen")):m.seenN.includes(n))seen.push([n,""]);
  const d=f.first!=null?f.first:0;out.push({id:"F:"+m.id,k:"floormap",bk:m.id,aisle:m.aisle,place:fmWhere(m),head:`${FLK[m.kind].w} at ${fmWhere(m)}`,d,t:"",seen:seen.length?seen:[[d,""]],
   bstate:m.st,back:m.st.k==="back",dec:l?{k:"sent",who:l.owner,by:l.by,d:0,t:l.when.replace(/^today /,"")}:{k:m.st.on?"need":"none"},logRef:l||null,next:m.st.on?{k:"still"}:{k:"gonew",w:m.st.w}})});
 Site.signal({per:1}).runs.forEach(r=>{const l=propSent("signal",r.key);if(r.level!=="none"&&!l)return;const f=r.fig,bays=baysTxt(rng(r.b0,r.b1)),d=f.since!=null?f.since:0;
  out.push({id:"G:"+r.key,k:"signal",bk:r.key,aisle:r.aisle,place:`${r.aisle}, ${bays}`,head:`No signal in ${r.aisle}, ${bays}`,d,t:"",seen:[[d,""]],nseen:f.nights,
   dec:l?{k:"sent",who:l.owner,by:l.by,d:0,t:l.when.replace(/^today /,"")}:{k:r.level==="none"?"need":"none"},logRef:l||null,next:r.level==="none"?{k:"still"}:{k:"gonew",w:SIGW[r.level]}})});
 Site.steel({from:-1,to:0}).list.forEach(x=>{const k=x.k,m=x.m,lc=propSent("steel",m.id),lu=propSent("steel",m.id+"|unload"),l=lc||lu;
  if(!(k==="movedover"||k==="over"||k==="moved")&&!l)return;const lim=x.B.lim||x.A.lim||LIM_DEF;let d=0,nseen=0;
  for(const n of stNights().slice().sort((a,b)=>b-a)){const r=stRead(m,n);if(r.known&&(k==="moved"?n===0:r.mm>lim)){d=n;nseen++}else if(n<0)break}
  const name=m.kind==="beam"?`Beam under ${m.id}`:`Upright ${m.id}`;
  out.push({id:"R:"+m.id,k:"steel",bk:m.id,aisle:m.aisle,place:m.id,head:k==="moved"?`${name} moved`:`${name} is past the limit`,d,t:"",seen:[[d,""]],nseen:Math.max(1,nseen),
   dec:l?{k:"sent",who:l.owner,by:l.by,d:0,t:l.when.replace(/^today /,""),what:lc&&lu?"Check and unload":lc?"Check":"Unload"}:{k:"need"},logRef:l||null,next:{k:"still"}})});
 return out}

// Every row for the scenario, with its repeat count and its earlier and later rows of the same place and kind
function lgRows(){const live=S.sc==="live",rows=(live?[]:lgHistory().map(x=>Object.assign({},x))).concat(lgToday(),lgBuilding());
 const by=new Map();rows.forEach(r=>{const key=r.k+"|"+(r.bk||r.aisle);if(!by.has(key))by.set(key,[]);by.get(key).push(r)});
 by.forEach(list=>{list.sort((a,b)=>a.d-b.d||(a.t||"").localeCompare(b.t||""));list.forEach((r,i)=>{r.nth=i+1;r.of=list.length;r.prev=i?list[i-1].id:null;r.later=list[i+1]?list[i+1].id:null})});
 // "The scan is old": Zone B was not scanned at the latest scan, so a row there that rests on it rests on yesterday's, and says so
 if(S.sc==="stale")rows.forEach(r=>{if(r.today||LGBLD.includes(r.k)||!r.aisle.startsWith("B-"))return;const had=r.seen.some(s=>s[0]===0);
  if(had)r.seen=r.seen.filter(s=>s[0]!==0);if(had||(r.next&&r.next.k==="still"))r.stale=true});
 // a session's own dismissals
 rows.forEach(r=>{if(r.fid&&LGDIS[r.fid])r.dec={k:"dis",by:"Sam",d:0,t:LGDIS[r.fid].t,why:LGDIS[r.fid].why}});
 return rows}

// The two facts of a row: what a person decided, and what the floor and the scans said afterwards
const lgDay=d=>d===0?"today":d===-1?"yesterday":dayShort(d);
function lgDec(r){const x=r.dec;return x.k==="need"?mk("m-new","Needs a decision"):x.k==="sent"?mk("m-sent",`Sent to ${esc(first(x.who))}`):x.k==="dis"?mk("m-dis",`Dismissed by ${esc(x.by)}`):mk("m-rule","Not decided")}
function lgNext(r){const l=r.logRef||(r.log?S.log.find(x=>x.title===r.log&&!x.fresh):null),n=r.next||{};
 if(l)return taskState(l);
 if(n.k==="back")return mk("m-rec",`Came back ${lgDay(n.d)}`);
 if(n.k==="ok")return mk("m-ok","Verified by scan");
 if(n.k==="self")return mk("m-ok","Cleared by itself");
 if(n.k==="gone")return mk("m-ok",`Gone, as seen ${lgDay(n.d)}, ${n.t}`);
 if(n.k==="gonew")return mk("m-ok",esc(n.w));
 return mk(r.k==="floormap"||r.k==="signal"||r.k==="steel"?"m-red":"m-new","Still there at the latest scan")}
// Every row is in exactly one state, the one its own two columns show: needs a decision (still there, nobody decided,
// the building rows with no task included, as on the brief), sent and still open, fixed and verified, came back (fixed,
// and the same problem returned later), dismissed, or not decided (it ended with nobody deciding, cleared or gone).
// The row of numbers counts these, so the six add up to all findings, and the list shows the state chosen.
const lgTaskOf=r=>r.logRef||(r.log?S.log.find(x=>x.title===r.log&&!x.fresh):null);
const lgFixed=r=>{const l=lgTaskOf(r);return l?l.ver==="ok":!!(r.next&&r.next.k==="ok")};
const lgState=r=>{const x=r.dec.k,n=r.next||{};return x==="need"?"need":x==="dis"?"dismissed":x==="sent"?(n.k==="back"?"back":lgFixed(r)?"fixed":"open"):n.k==="still"?"need":"none"};
const lgIs=(r,k)=>k==="all"||lgState(r)===k;
// [state, its mark in the table, its short label, its accessible name where the label is shorter than the meaning]
const LGST=[["need","m-new",n=>n===1?"needs a decision":"need a decision"],["open","m-sent",()=>"sent, still open"],["fixed","m-ok",()=>"fixed",n=>`${n} fixed and verified by a scan`],
 ["back","m-rec",()=>"came back"],["dismissed","m-dis",()=>"dismissed"],["none","m-rule",()=>"no decision",n=>`${n} closed with no decision`]];

// A row belongs to a period when something happened to it in the period: a scan saw it, a person decided, or a later
// scan or the floor answered. A finding still there at the latest scan, or a task that today's scan answered, is today's.
const lgAct=r=>Math.max(...r.seen.map(s=>s[0]),r.dec&&r.dec.d!=null?r.dec.d:-99,r.next&&r.next.d!=null?r.next.d:-99,(r.next&&r.next.k==="still")||r.today||r.log||r.logRef||r.k==="floormap"||r.k==="signal"||r.k==="steel"?0:-99);
function lgFiltered(rows,f=S.LG){const per=S.sc==="live"?0:f.per===1?0:-(f.per-1);
 return rows.filter(r=>lgAct(r)>=per&&(!f.where||(f.where.startsWith("z:")?r.aisle.startsWith(f.where.slice(2)+"-"):r.aisle===f.where.slice(2)))&&(!f.kind||(f.kind==="bld"?LGBLD.includes(r.k):r.k===f.kind)))}
// The brief's two links say how many rows this page shows for Today, with all kinds or the three of the building,
// counted by the same function the page uses, so the two always agree
function lgTodayN(kind){return lgFiltered(lgRows(),{per:1,where:"",kind:kind||""}).length}
function logbook(){const live=S.sc==="live",f=S.LG,all=lgRows(),inPer=lgFiltered(all),rows=inPer.filter(r=>lgIs(r,f.what));
 const lay=Site.layout(),kinds=[...new Set(all.map(r=>r.k))],stock=kinds.filter(k=>!LGBLD.includes(k)),bld=kinds.filter(k=>LGBLD.includes(k));
 const c=k=>inPer.filter(r=>lgIs(r,k)).length;
 // The panel: its title is the count for Period, Where and Kind; under it two named groups of tiles, Open and Closed,
 // built like Decisions and Tasks on the brief. A tile filters the list; pressed again, or "Show all", it lets go.
 const tot=inPer.length,perW=live?"in this run":f.per===1?"today":`in the last ${f.per} days`;
 const tile=k=>{const [,mc,w,nm]=LGST.find(x=>x[0]===k),n=c(k);
  return `<button class="bbtn" id="lgs-${k}" aria-pressed="${f.what===k}" onclick="lgPick('${k}')"${nm?` aria-label="${nm(n)}"`:""}><b class="num ln-${k}">${n}</b><span><span class="mark ${mc}" aria-hidden="true"><i></i></span>${w(n)}</span></button>`};
 const sel=(id,lab,val,opts,fn)=>`<div class="fsel"><label for="${id}">${lab}</label><select id="${id}" onchange="${fn}">${opts}</select></div>`;
 const o=(v,t,cur)=>`<option value="${v}"${cur===v?" selected":""}>${esc(t)}</option>`;
 const where=o("","All aisles",f.where)+lay.zones.map(z=>`<optgroup label="${z.name}, ${low(z.what)}">${o("z:"+z.id,"All of "+z.name,f.where)}${lay.aisles.filter(a=>a.zone===z.id).map(a=>o("a:"+a.id,a.id,f.where)).join("")}</optgroup>`).join("");
 const kind=o("","All kinds",f.kind)+(stock.length?`<optgroup label="Found by the scan">${stock.map(k=>o(k,LGK[k],f.kind)).join("")}</optgroup>`:"")+(bld.length?`<optgroup label="Found in the building">${bld.length>1?o("bld","Floor, Signal and Rack movement",f.kind):""}${bld.map(k=>o(k,LGK[k],f.kind)).join("")}</optgroup>`:"");
 const days=[...new Set(rows.map(r=>r.d))].sort((a,b)=>b-a);
 const why=dayRun()?"today's":"tonight's";
 return `<h1>All findings</h1><p class="lede">Every finding from the last 30 days, and what became of it.</p>
 ${live?`<p class="livenote">There is no history here: the simulator sends ${why} scan only. This lists what it has sent in this run. For Floor, Signal and Rack movement that includes the earlier scans it sent.</p>`:""}
 ${S.sc==="stale"?`<div class="strip"><b>Zone B rests on yesterday's scan</b>Rows in Zone B that read the latest scan read yesterday's, and say so.</div>`:""}
 <div class="toolbar lgbar">${live?"":sel("lgPer","Period",f.per,[[1,"Today"],[7,"Last 7 days"],[30,"Last 30 days"]].map(([v,t])=>`<option value="${v}"${f.per===v?" selected":""}>${t}</option>`).join(""),"S.LG.per=+this.value;lgRe('lgPer')")}
  ${sel("lgWhere","Where",f.where,where,"S.LG.where=this.value;lgRe('lgWhere')")}${sel("lgKind","Kind",f.kind,kind,"S.LG.kind=this.value;lgRe('lgKind')")}</div>
 <div class="panel tally btop lgtop lgt"><div class="bcov"><p class="bcovh"><b class="num">${tot}</b> <span>${tot===1?"finding":"findings"} ${perW}</span></p>${f.what!=="all"?`<button class="link bcovl" onclick="lgAll()">Show all ${tot}</button>`:""}</div>
  <div class="bgroups"><div class="bgset"><span class="bglab" id="lggOpen">Open</span><div class="bgrp" role="group" aria-labelledby="lggOpen">${tile("need")}${tile("open")}</div></div>
   <div class="bgset lgcl"><span class="bglab" id="lggClosed">Closed</span><div class="bgrp" role="group" aria-labelledby="lggClosed">${tile("fixed")}${tile("back")}${tile("dismissed")}${tile("none")}</div></div></div></div>
 <div class="lsplit lgsplit${f.cur?" recopen":""}" id="lsplit"><section class="panel lpanel lgpanel" aria-label="Findings">
  ${rows.length?`<div class="lgh" aria-hidden="true"><span>Finding</span><span>Decision</span><span>What happened next</span><span></span></div>`:""}
  ${rows.length?days.map(d=>{const rs=rows.filter(r=>r.d===d).sort((a,b)=>a.today&&b.today?a.ord-b.ord:a.today?-1:b.today?1:(b.t||"").localeCompare(a.t||""));
   return `<h2 class="lgd">${d===0?"Today":dayLong(d)}<span>${plural(rs.length,"finding")}</span></h2><ul class="lgl">${rs.map(lgRow).join("")}</ul>`}).join("")
  :`<div class="emptyl"><h2>Nothing to show</h2><p>No finding matches these filters in the period.</p><button class="btn" onclick="lgClear()">Clear filters</button></div>`}
 </section>${lgPanel(all)}</div>`}
function lgRow(r){const on=S.LG.cur===r.id,ns=r.nseen||r.seen.length,lt=r.seen[r.seen.length-1];
 return `<li class="lgr${on?" on":""}" data-id="${esc(r.id)}"><div class="lgm"><button class="lgo" onclick="lgOpen('${esc(r.id)}')" aria-label="${esc(r.head)}">${esc(r.head)}</button>
  <span class="lbs">${plate(r.aisle)}${r.back?mk("m-rec","Came back"):""}${r.stale?`<span class="stale">From an older scan</span>`:""}<span>First seen ${r.t?`${lgDay(r.d)}, ${r.t}`:lgDay(r.d)}</span><span>${plural(ns,"scan")}${lt[1]&&(ns>1||lt[0]!==r.d)?`, latest ${lgDay(lt[0])} ${lt[1]}`:lt[1]?"":""}</span>
  ${r.nth>1?`<button class="link lgrep" onclick="lgRepeat('${esc(r.id)}')">${ordinal(r.nth)} time in 30 days</button>`:""}</span></div>
  <div class="lgc"><span class="lgk">Decision</span>${lgDec(r)}</div><div class="lgc"><span class="lgk">What happened next</span>${lgNext(r)}</div>
  <span class="op" aria-hidden="true"><svg class="chev" viewBox="0 0 16 16"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg></span></li>`}
const ordinal=n=>n+(n%100>=11&&n%100<=13?"th":n%10===1?"st":n%10===2?"nd":n%10===3?"rd":"th");

// The record of one row, in the panel beside the list. The list and its filters stay as they are.
function lgPanel(all){const r=S.LG.cur&&all.find(x=>x.id===S.LG.cur);
 return `${r?`<div class="sheetbg" onclick="lgClose()"></div>`:""}<aside class="panel lrec${r?"":" closed"}" id="lrec" aria-label="Finding record">${r?lgRecord(r,all):`<p class="muted" style="margin:0">Choose a finding to see its record: when it was seen, what was decided, and what happened next.</p>`}</aside>`}
function lgRecord(r,all){const l=r.logRef||(r.log?S.log.find(x=>x.title===r.log&&!x.fresh):null),x=r.dec,prev=r.prev&&all.find(y=>y.id===r.prev),later=r.later&&all.find(y=>y.id===r.later);
 const at=(d,t)=>t?`${lgDay(d)}, ${t}`:cap(lgDay(d)),bp={floormap:"Floor",signal:"Signal",steel:"Rack movement"}[r.k];
 const ti=l?S.log.indexOf(l):-1;
 return `<div class="rec lgrec"><h2 tabindex="-1" id="recH"><span>${esc(r.head)}</span><button class="link close" onclick="lgClose()">Close</button></h2>
  <p class="lgpl">${plate(r.aisle)} ${esc(r.place!==r.aisle?r.place:"")} <span class="muted">${esc(LGK[r.k])}</span></p>
  <dl class="facts"><dt>First seen</dt><dd>${at(r.d,r.t)}</dd>
   <dt>Seen by</dt><dd>${plural(r.nseen||r.seen.length,"scan")}${r.seen.length>1?`: ${r.seen.map(s=>at(s[0],s[1])).join("; ")}`:""}</dd>
   <dt>Decision</dt><dd>${lgDec(r)}${x.k==="sent"?`<br><span class="muted">Approved by ${esc(x.by)}, ${at(x.d,x.t)}${x.what?`. ${esc(x.what)}`:""}</span>`:x.k==="dis"?`<br><span class="muted">${at(x.d,x.t)}. Reason given: ${esc(x.why)}</span>`:""}</dd>
   <dt>What happened next</dt><dd>${lgNext(r)}</dd></dl>
  ${l?`<div class="rail3 lgrail"><div class="on"><div class="nd"></div>Approved</div><div class="${l.rep==="done"?"on":l.rep?"v-could":""}"><div class="nd"></div>${l.rep==="done"?"Floor: done":l.rep?"Floor: could not":"No report yet"}</div><div class="${scanClass(l)}"><div class="nd"></div>${scanLabel(l)}</div></div>
   ${ti>=0?`<p class="seef"><button class="link" onclick="lgTask(${ti})">See the task</button></p>`:""}`
  :x.k==="sent"&&r.task?`<div class="rail3 lgrail"><div class="on"><div class="nd"></div>Approved</div><div class="${r.task.rep==="done"?"on":""}"><div class="nd"></div>${r.task.rep==="done"?`Floor: done${r.task.rd!=null?` ${lgDay(r.task.rd)}`:""}`:"No report yet"}</div><div class="${r.task.ver==="ok"?"v-ok":""}"><div class="nd"></div>${r.task.ver==="ok"?`Scan: verified ${lgDay(r.task.vd)}`:"Scan: not yet"}</div></div><p class="meta">This task has left the Tasks page.</p>`:""}
  ${prev||later?`<p class="lgnav">${prev?`<button class="link" onclick="lgOpen('${esc(prev.id)}')">Earlier here: ${cap(lgDay(prev.d))}</button>`:""}${later?`<button class="link" onclick="lgOpen('${esc(later.id)}')">Later here: ${cap(lgDay(later.d))}</button>`:""}</p>`:""}
  ${r.fid&&r.today&&r.dec.k!=="dis"?`<div class="acts"><button class="btn go sm" onclick="go('finding','${r.fid}')">Open the finding</button></div>`:""}
  ${bp?`<p class="seef"><button class="link" onclick="bfOpen('${r.k}','${esc(r.bk)}')">See it on ${bp}</button></p>`:""}
  ${!r.today&&!bp?`<p class="meta">Scan evidence older than today is not part of this concept.</p>`:""}</div>`}

// Opening a row: only the panel changes, so the list stays where it is
function lgOpen(id){S.LG.cur=id;const all=lgRows(),p=$("#lrec"),r=all.find(x=>x.id===id);if(!p||!r)return render();
 lsDock(true);const y=scrollY;if(!document.querySelector(".sheetbg"))p.insertAdjacentHTML("beforebegin",`<div class="sheetbg" onclick="lgClose()"></div>`);
 p.classList.remove("closed");p.innerHTML=lgRecord(r,all);document.querySelectorAll(".lgr").forEach(li=>li.classList.toggle("on",li.dataset.id===id));
 say(r.head);$("#recH").focus({preventScroll:true});window.scrollTo(0,y)}
function lgClose(){const id=S.LG.cur;S.LG.cur=null;lsDock(false);const p=$("#lrec");if(p){p.classList.add("closed");p.innerHTML=`<p class="muted" style="margin:0">Choose a finding to see its record: when it was seen, what was decided, and what happened next.</p>`}
 const bg=document.querySelector(".sheetbg");if(bg)bg.remove();document.querySelectorAll(".lgr.on").forEach(li=>li.classList.remove("on"));
 const b=id&&document.querySelector(`.lgr[data-id="${CSS.escape(id)}"] .lgo`);if(b)b.focus({preventScroll:true})}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&S.view==="log"&&S.LG.cur&&$("#lrec")&&$("#lrec").contains(e.target))lgClose()});
addEventListener("resize",()=>{if(S.view==="log")lsDock()});
function lgRe(id){S.LG.cur=null;render();const el=document.getElementById(id);if(el)el.focus({preventScroll:true});say(`${$(".lgt b").textContent} found`)}
// The row of numbers: a number shows the findings in that state; All findings shows them all
function lgPick(k){S.LG.what=S.LG.what===k?"all":k;S.LG.cur=null;render();const b=document.getElementById("lgs-"+k);if(b)b.focus({preventScroll:true});say(`${plural(document.querySelectorAll(".lgr").length,"finding")} shown`)}
// "Show all N" lets go of the pressed tile; focus goes back to that tile
function lgAll(){const k=S.LG.what;S.LG.what="all";S.LG.cur=null;render();const b=document.getElementById("lgs-"+k);if(b)b.focus({preventScroll:true});say(`All ${plural(document.querySelectorAll(".lgr").length,"finding")} shown`)}
function lgClear(){Object.assign(S.LG,{per:7,where:"",kind:"",what:"all",cur:null});render();say("Filters cleared")}
// The repeat marker: that place and kind, across 30 days
function lgRepeat(id){const r=lgRows().find(x=>x.id===id);if(!r)return;Object.assign(S.LG,{per:30,where:"a:"+r.aisle,kind:r.k,what:"all",cur:null});render();
 const h=$("#app h1");if(h){h.tabIndex=-1;h.focus({preventScroll:true})}say(`${LGK[r.k]} in ${r.aisle}, last 30 days`)}
// From elsewhere: Findings opened with a filter set (the finding page's line, the brief's links)
function lgShow(o){Object.assign(S.LG,{per:7,where:"",kind:"",what:"all",cur:null},o,{keep:true});go("log")}
function lgTask(i){go("follow");const li=document.querySelector(`.tracks li[data-ti="${i}"]`);if(li){li.tabIndex=-1;li.focus({preventScroll:true});li.scrollIntoView({block:"center"})}}
// The finding page: how often this place and kind was flagged in 30 days
function lgFlag(f){if(S.sc==="live"||S.sc==="empty")return "";const r=lgRows().find(x=>x.fid===f.id);if(!r||r.of<2)return "";
 return `<button class="link lgflag" onclick="lgShow({per:30,where:'a:${r.aisle}',kind:'${r.k}'})">Flagged here ${r.of} times in 30 days</button>`}
