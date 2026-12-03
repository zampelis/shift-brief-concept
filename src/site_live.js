// ===================== The site in live mode: the simulator's layout, its WMS and the robot's scans =====================
// Locations, Racks and Coverage read everything through Site.*. In live mode those calls are answered from what the
// simulator has sent: its layout, the WMS as it stands, the robot's scans and the locations it could not see into.
// Until the simulator sends its layout, an example of two aisles stands in, and the pages say so. The pages that need
// nights of history, products or case counts, which the simulator does not send, say that instead of showing the
// sample site. Without the simulator nothing here changes a thing.

const SITE_EX={site:"Zone B",aisles:[{id:"B-12",bays:10,levels:"ABCDE"},{id:"B-14",bays:10,levels:"ABCDE"}]};
const LIVESITE=new Set(["locations","racks","coverage"]); // the site pages that follow the simulator
const tnS=()=>dayRun()?"today":tnW(); // the site pages' word for the scan: tonight, last night, or today in a run outside the night
const tnP=()=>tnS()+"'s";            // tonight's, last night's or today's
const tnPC=()=>cap(tnS())+"'s";      // Tonight's, Last night's or Today's
// The robot with no signal whose scans of an aisle may not have arrived yet, worded the way the morning brief words it
const quietBot=a=>{if(!LIVE.general)return "The robot";const n=Object.keys(LIVE.rb||{}).find(k=>{const r=LIVE.rb[k];if(r.online)return false;const z=(r.offs[r.offs.length-1]||{}).zone;return !z||z===a});return n||"A robot"};
// A site time as {o,m}. In the night, a time from noon on is the evening before. In a run outside the night, a time
// not later than the live clock is today, and a later one is yesterday.
const omOf=t=>{if(!t)return null;const [h,m]=String(t).split(":").map(Number),c=dayRun()&&LIVE.clock?String(LIVE.clock).split(":").map(Number):null;
 return {o:c?(h*60+m>c[0]*60+c[1]?-1:0):h>=12?-1:0,m:h*60+m}};

const LiveSite=(()=>{
 let M=null;const notes=new Map();
 const zoneOf=id=>{const m=/^([A-Za-z]+)-/.exec(id);return m?m[1].toUpperCase():"S"};
 const wmsHas=loc=>Object.prototype.hasOwnProperty.call(LIVE.wms0,loc)||!!LIVE.booked[loc];
 function age(r){if(!r)return "No reading";const n=omOf(LIVE.clock)||r,d=Math.max(0,(n.o-r.o)*1440+n.m-r.m);
  if(d<60)return plural(d,"minute");const h=Math.floor(d/60),m=d%60;return plural(h,"hour")+(m?" "+plural(m,"minute"):"")}
 // One location, worked out the way the morning brief works out finding F1, so that the two always agree
 function rec(a,b,l){
  const cd=code(a.id,b,l),s=LIVE.scans[cd],bl=LIVE.blocked[cd],p=LIVE.puts[cd],bk=LIVE.booked[cd],known=wmsHas(cd);
  const nowW=wmsAt(cd,LIVE.clock||(s&&s.t)||"07:20"),wms=!known?{label:null,text:"Not sent yet"}:nowW?{label:nowW,text:"Pallet "+nowW}:{label:null,text:"Empty"};
  const blocked=LIVE.general?!!bl&&(!s||tm(bl.t)>=tm(s.t)):!!bl; // the same rule as cellState
  let cov,res=null,why=null,reading=null,attempt=null,how="";
  if(blocked){cov="blocked";why=bl.reason;attempt={seen:omOf(bl.t),why:bl.reason}}
  else if(!s){cov="noscan";how=!LIVE.lay?"example":aislePending(LIVE.general?aisleOf(cd):cd.slice(0,4))?"pending":"unscan"; // aislePending answers for either event format
   why=how==="example"?"An example location: the simulator has not sent its layout yet":how==="pending"?`${quietBot(a.id)} has no signal and may already have scanned here`:`Not scanned yet ${tnS()}`}
  else{cov="scanned";const was=wmsAt(cd,s.t),pal=s.saw==="pallet";
   if(pal&&!s.label)res="person";
   else if(pal){if(was===s.label)res="match";else if(nowW===s.label){res="match";how="cleared"}else res=nowW?"other":"none"}
   else{if(was==null)res="match";else if(nowW==null){res="match";how="cleared"}else res="gone"}
   reading={seen:omOf(s.t),recv:omOf(s.recv||s.t),robot:s.robot||robotNames()[0],state:res,saw:pal?(s.label?"Pallet "+s.label:"A pallet, label not read"):"Empty",
    label:pal?s.label:null,fill:null,occ:pal?"Occupied":"Empty",was}}
  const state=cov==="scanned"?res:cov,put=p&&s&&cov==="scanned"&&tm(p.t)<=tm(s.t)?p.t:null;
  const r={code:cd,aisle:a.id,zone:a.zone,bay:b,level:l,kind:"pick",face:false,state,show:state,stale:false,cov,why,how,wms,reading,attempt,
   age:reading?age(reading.seen):"No reading",ageMin:0,occ:reading?reading.occ:"Not known",fill:null,wfill:null,product:null,put,newLabel:false,
   ptype:null,batch:null,expiry:null,cases:null,stack:null,booked:bk||null,live:true};
  r.sentence=sentence(r);
  Object.defineProperty(r,"hist",{get(){return {rows:[],groups:[]}}});
  Object.defineProperty(r,"note",{get(){return (notes.get(cd)||{}).note||""}});
  Object.defineProperty(r,"owner",{get(){return (notes.get(cd)||{}).owner||""}});
  return r}
 function sentence(r){const rd=r.reading,t=rd?hhmm(rd.seen.m):"",w=r.wms;
  if(r.cov==="blocked")return `The robot could not see into this location at ${hhmm(r.attempt.seen.m)}: ${low(r.why)}. What is here now is not known.`;
  if(r.how==="example")return "An example location. The simulator has not sent its layout yet, so nothing here is real.";
  if(r.how==="pending")return `${quietBot(r.aisle)} has no signal. It may already have scanned this location: it keeps what it sees and sends it when it reconnects. Until then, what is here is not known.`;
  if(r.cov==="noscan")return `Not scanned yet ${tnS()}. What is here is not known until the robot reports it.`;
  const was=rd.was==null?"the WMS listed this location as empty":`the WMS listed pallet ${rd.was}`;
  if(r.how==="cleared")return rd.occ==="Occupied"?`The robot read pallet ${rd.label} here at ${t}, when ${was}. ${r.booked?`It was booked in at ${r.booked.t}, so`:"The WMS has changed since, so"} it matches now.`
   :`The robot found this location empty at ${t}, when ${was}. The WMS lists it as empty now.`;
  const st=rd.state,put=r.put?` It was put away at ${r.put} and not booked in.`:"";
  return st==="match"?(rd.occ==="Occupied"?`The robot read pallet ${rd.label} here at ${t}, the pallet the WMS lists.`:`The robot found this location empty at ${t}, as the WMS lists.`)
   :st==="person"?`The robot found a pallet here at ${t} but could not read its label. ${w.label?`The WMS lists pallet ${w.label}.`:"The WMS lists this location as empty."} A person needs to read the label.`
   :st==="none"?`The robot saw pallet ${rd.label} here at ${t}. The WMS lists this location as empty.${put}`
   :st==="gone"?`The WMS lists pallet ${w.label} here, but the robot found the location empty at ${t}.`
   :`The robot read pallet ${rd.label} here at ${t}. The WMS lists pallet ${w.label}.`}
 // Everything is worked out again when an event arrives: a hundred locations take well under a millisecond
 // A reset from the simulator starts a new LIVE object, so a count that happens to repeat is never taken for the old night
 function build(){const v=[LIVE.n,LIVE.lay?1:0,LIVE.clock].join("|");if(M&&M.v===v&&M.L===LIVE)return M;
  const L=LIVE.lay||SITE_EX,A=[],byId=new Map(),R=[],I=new Map(),zs=new Map();
  (L.aisles||[]).forEach(x=>{const a={id:String(x.id),zone:zoneOf(String(x.id)),bays:+x.bays,levels:String(x.levels||"ABCDE"),kind:"pick",start:R.length};
   if(!zs.has(a.zone))zs.set(a.zone,{id:a.zone,kind:"pick",what:LIVE.lay?"From the simulator":"An example",name:a.zone==="S"?"The site":"Zone "+a.zone});
   for(let b=1;b<=a.bays;b++)for(const l of a.levels){const r=rec(a,b,l);I.set(r.code,R.length);R.push(r)}
   const seen=R.slice(a.start).filter(r=>r.reading).map(r=>r.reading.seen).sort((p,q)=>(p.o-q.o)*1440+p.m-q.m);
   Object.assign(a,{scan:seen[0]||null,missed:null,usual:null,pending:!!LIVE.lay&&!seen.length&&aislePending(a.id)});A.push(a);byId.set(a.id,a)});
  const ts=R.filter(r=>r.reading).map(r=>r.reading.seen).sort((p,q)=>(p.o-q.o)*1440+p.m-q.m),now=omOf(LIVE.clock)||{o:0,m:440};
  const lay={zones:[...zs.values()],robots:robotNames(),now,wmsRead:now,night:{from:ts[0]||now,to:ts[ts.length-1]||now},
   aisles:A.map(a=>({id:a.id,zone:a.zone,bays:a.bays,levels:a.levels,kind:a.kind,scan:a.scan,missed:null,usual:null,pending:a.pending})),jobs:L.jobs||[],live:true,example:!LIVE.lay};
  return M={v,L:LIVE,lay,A,byId,R,I}}
 function pass(r,f){
  if(f.zone&&r.zone!==f.zone)return false;if(f.aisle&&r.aisle!==f.aisle)return false;
  if(f.state==="rule")return false;if(f.night==="last"&&r.cov!=="scanned")return false;
  if(f.face||f.kind&&f.kind!=="pick"||f.line!=null||f.client||f.ptype!=null||f.batch||f.exp!=null||f.part)return false; // no products from the simulator
  if(f.held&&!(r.occ==="Occupied"||r.wms.label))return false;
  const s=f.state||"all",sc=r.cov==="scanned";
  switch(s){
   case "all":return true;case "need":return sc&&!!STATES[r.state].need;case "scanned":return sc;case "blocked":return r.cov==="blocked";case "noscan":return r.cov==="noscan";
   case "mismatch":return sc&&STATES[r.state].grp==="mismatch";case "occupied":return sc&&r.occ==="Occupied";case "empty":return sc&&r.occ==="Empty";
   case "put":return sc&&!!r.put;case "newl":return false;default:return sc&&r.state===s}}
 const blank=()=>({n:0,st:{match:0,person:0,none:0,gone:0,other:0,blocked:0,noscan:0,rule:0},need:0,occupied:0,empty:0,unknown:0,fill:0,put:0,putOk:0,putBad:0,newl:0,stale:0});
 function addC(o,r){o.n++;o.st[r.state]++;
  if(r.cov==="scanned"){if(STATES[r.state].need)o.need++;if(r.occ==="Occupied")o.occupied++;else o.empty++;
   if(r.put){o.put++;if(r.state==="match")o.putOk++;else if(r.state==="none"||r.state==="other")o.putBad++}}else o.unknown++}
 const FC={match:0,person:2,none:3,gone:3,other:3,blocked:4,noscan:5};
 return {
  layout(){return build().lay},
  scannedOn(id,k){const a=build().byId.get(id);return !!a&&k===0&&!!a.scan},
  rows(f){f=f||{};return build().R.filter(r=>pass(r,f)).map(r=>({code:r.code,aisle:r.aisle,zone:r.zone,kind:r.kind,bay:r.bay,level:r.level,li:build().byId.get(r.aisle).levels.indexOf(r.level),
   top:r.level===build().byId.get(r.aisle).levels.slice(-1),line:null,occ:r.occ==="Occupied",listed:!!r.wms.label,cov:r.cov,show:r.show,fill:null}))},
  location(cd){const m=build(),i=m.I.get(String(cd||"").toUpperCase());return i==null?null:m.R[i]},
  faces(){const m=build();if(m.faces)return m.faces;const codes=new Uint8Array(m.R.length),start=new Map(m.A.map(a=>[a.id,a.start]));
   m.R.forEach((r,i)=>{codes[i]=r.state==="match"&&r.occ==="Empty"?1:FC[r.state]});return m.faces={codes,start}},
  find(f){f=f||{};return build().R.filter(r=>pass(r,f)).map(r=>r.code)},
  counts(f){f=f||{};const tot=blank(),by=f.by?{}:null;build().R.forEach(r=>{if(!pass(r,f))return;addC(tot,r);if(by){const k=f.by==="zone"?r.zone:r.aisle;addC(by[k]||(by[k]=blank()),r)}});
   return by?Object.assign(tot,{by}):tot},
  // A location code, or a pallet label the robot read or the WMS lists. The simulator sends no products.
  search(q,limit){q=String(q||"").trim();if(q.length<2)return {total:0,rows:[],q};const rows=[];let total=0;
   const push=(r,kind,text,at,len)=>{total++;if(rows.length<limit)rows.push({code:r.code,kind,text,at,len})};
   const up=q.toUpperCase().replace(/\s+/g,""),norm=up.replace(/^([A-Z]+)(\d)/,"$1-$2"),padd=norm.replace(/^([A-Z]+-)(\d)(?=-|$)/,"$10$2").replace(/^([A-Z]+-\d+-)(\d)(?=-|$)/,"$10$2");
   build().R.forEach(r=>{if(r.code.startsWith(padd))push(r,"location",r.code,0,padd.length);else if(r.code.startsWith(norm))push(r,"location",r.code,0,norm.length)});
   if(/^\d{3,5}$/.test(q))build().R.forEach(r=>{const L1=r.reading&&r.reading.label||"",L2=r.wms.label||"",p1=L1.indexOf(q),p2=L2.indexOf(q);
    if(p1>=0)push(r,"pallet","Pallet "+L1,7+p1,q.length);else if(p2>=0)push(r,"pallet","Listed: pallet "+L2,16+p2,q.length)});
   return {total,rows,q}},
  clock(){return build().lay.now},
  annotate(cd,p){const k=String(cd).toUpperCase();notes.set(k,Object.assign({},notes.get(k)||{},p))}
 }})();

// In live mode Site.* answers from the simulator. The site pages need nothing else to follow it.
(()=>{const S0={};["layout","scannedOn","rows","location","faces","find","counts","search","clock","annotate"].forEach(k=>{S0[k]=Site[k];
 Site[k]=function(){return isLive()?LiveSite[k].apply(null,arguments):S0[k].apply(Site,arguments)}})})();

// Called at the start of every render: when the data or the mode has changed, what the pages keep is worked out again,
// and a pin, an aisle or a record that does not exist on the site now shown is let go.
let SITEV0=null,SITEL=null,SITEEP=0; // SITEEP counts the simulator's resets, so a version never repeats across them
function siteSync(){if(SITEL!==LIVE){SITEL=LIVE;SITEEP++}const v=isLive()?["live",SITEEP,LIVE.n,LIVE.lay?1:0,LIVE.clock].join("|"):"sample";if(v===SITEV0)return;SITEV0=v;
 LCODES=null;RK3=null;const has=cd=>!!Site.location(cd),lay=Site.layout(),ai=id=>lay.aisles.some(a=>a.id===id);
 const R=S.R;if(R.pin&&!(R.pin.code?has(R.pin.code):ai(R.pin.aisle)))R.pin=null;if(R.loc&&!has(R.loc))R.loc=null;if(R.aisle&&!ai(R.aisle))R.aisle=null;
 if(R.hl&&!ai(R.hl))R.hl=null;const L=S.L;if(L.cur&&!has(L.cur))L.cur=null;[...L.sel].forEach(c=>{if(!has(c))L.sel.delete(c)});
 if(L.f.aisle&&!ai(L.f.aisle))delete L.f.aisle;if(L.f.zone&&!lay.zones.some(z=>z.id===L.f.zone))delete L.f.zone;if(L.define&&!L.sel.size)L.define=false}

// The line at the top of the site pages in live mode
function liveTop(){
 if(LIVENOT[S.view])return ""; // the page itself says why it is not shown
 if(!LIVESITE.has(S.view))return `<p class="livenote">Live from the simulator. This page needs nights of history, products or case counts, which the simulator does not send.</p>`;
 if(!LIVE.lay)return `<p class="livenote">An example of two aisles, until the simulator sends its own layout.${Object.keys(LIVE.scans).length+Object.keys(LIVE.blocked).length?"":" Nothing has been scanned."}</p>`;
 const n=Object.keys(LIVE.scans).length+Object.keys(LIVE.blocked).length,a=(LIVE.lay.aisles||[]).length;
 return `<p class="livenote">Live from the simulator: its ${plural(a,"aisle")}, its WMS and ${n?`the robot's scans so far ${tnS()}`:`no scans yet ${tnS()}. Each location fills in as the robot reports it`}.</p>`}

// The pages that need what the simulator does not send say so in live mode, and point to the pages that follow it
const LIVENOT={trends:["Trends","Trends need two weeks of scans. The simulator sends tonight's scan only."],
 ask:["Ask","Ask answers from two weeks of scans and the site's products. The simulator sends tonight's scan and the WMS for its own aisles only."],
 watch:["Watching","A watch rule needs two weeks of scans to compare with. The simulator sends tonight's scan only."],
 planning:["Planning","Planning works from products, how often each is picked and the site's slotting rules. The simulator does not send those."],
 safety:["Safety checks","Safety checks list what the scan flagged for a person to look at, such as a bent upright or a leaning load. The simulator does not send safety flags."],
 counts:["Counts","Counts compare the cases the robot counted with the WMS. The simulator sends pallets and labels, not case counts."]};
function liveNot(v){const [h,w]=LIVENOT[v],why=dayRun()?w.replace(/tonight's/g,"today's"):w; // a run outside the night sends today's scan
 return siteHead(h,"",false)+`<div class="panel none"><h2>Not shown with live data</h2><p>${why}</p>
  <p>The pages under Today and On the floor follow the simulator, and so do Locations, Racks and Coverage. To see this page with sample data, choose another demo scenario.</p>
  <div class="acts"><button class="btn sm" onclick="go('locations')">Open Locations</button><button class="btn sm" onclick="go('racks')">Open Racks</button><button class="btn sm" onclick="go('coverage')">Open Coverage</button></div></div>`}
Object.keys(LIVENOT).forEach(v=>{const f=window[v];if(typeof f==="function")window[v]=function(){return isLive()?liveNot(v):f.apply(this,arguments)}});
