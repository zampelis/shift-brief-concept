// ---------- Floor: what the robot found on the floor between the racks ----------
Object.assign(S,{FM:{sel:null}});
const FLK={wet:{w:"Wet patch",how:"Seen by the camera"},leak:{w:"Leak from above",how:"Seen by the camera"},slip:{w:"Slippery",how:"Felt by the wheels"}};
const FLSHAPE={wet:`<circle cx="5" cy="5.4" r="3.7"/>`,leak:`<path d="M1 1.6H9L5 9.2Z"/>`,slip:`<path d="M5 .7L9.3 5 5 9.3.7 5Z"/>`};
const flIcon=(kind,st)=>`<svg class="fli ${st}" viewBox="0 0 10 10" aria-hidden="true">${FLSHAPE[kind]}</svg>`;
const FL_ASSUME="That a camera sees the floor of the aisle. That the robot can compare the turning of its wheels with its measured position, and so notice a slip. It cannot measure grip. 'Slippery' means that its own wheels slipped here. A thermal camera would make wet patches easier to find.";
// Sample marks, in aisles other than B-12 and B-14. Night 0 is last night, -1 the night before.
const FLS=[
 {id:"L1",kind:"leak",aisle:"C-07",bays:[4],from:"C-07-04-C",sizes:{"-2":.3,"-1":.5,"0":.9},seenN:[-2,-1],tonight:{state:"seen"}},
 {id:"S1",kind:"slip",aisle:"D-24",bays:[1,2],sizes:{},seenN:[-5],tonight:{state:"seen"},note:"Both nights were wet: rain blew in at dock door 4, at the front of D-24."},
 {id:"W1",kind:"wet",aisle:"E-09",bays:[12],sizes:{"-1":.4},seenN:[-1],tonight:{state:"gone"},note:"Cleaned by Tom yesterday at 08:30, and gone on last night's scan: the clean-up is confirmed by the scan."},
 {id:"W2",kind:"wet",aisle:"C-01",bays:[7],sizes:{"-1":.2},seenN:[-1],tonight:null}];
// m.tonight is tonight's latest report, seen or gone: the state line reads it. m.seen is tonight's latest sighting, kept
// when a later pass reports the patch gone: First seen, Last seen and Nights seen read it.
function floorLive(){const by=new Map();
 LIVE.prop.floor.forEach(e=>{let m=by.get(e.id);if(!m)by.set(e.id,m={id:e.id,kind:e.kind,aisle:e.aisle,bays:[],from:null,sizes:{},seenN:new Set(),tonight:null,seen:null});
  m.kind=e.kind;m.aisle=e.aisle;m.bays=e.bays?rng(e.bays[0],e.bays[1]):[e.bay];if(e.from)m.from=e.from;
  (e.nights?rng(e.nights[0],e.nights[1]):[e.night||0]).forEach(n=>{if(n<0){if(e.state==="seen"){m.seenN.add(n);if(e.size!=null)m.sizes[n]=e.size}return}
   if(e.state==="seen"&&(!m.seen||mns(e.t)>=mns(m.seen.t)))m.seen={t:e.t,recv:e.recv||e.t};
   if(!m.tonight||mns(e.t)>=mns(m.tonight.t)){m.tonight={state:e.state,t:e.t,recv:e.recv||e.t};if(e.size!=null&&e.state==="seen")m.sizes[0]=e.size}})});
 const P=livePassed().s;return [...by.values()].map(m=>Object.assign(m,{seenN:[...m.seenN].sort((x,y)=>x-y),passed:m.bays.every(b=>P.has(m.aisle+"|"+b))}))}
function fmState(m){const tn=tnW();
 if(m.tonight&&m.tonight.state==="seen"){let run=1;while(m.seenN.includes(-run))run++;
  return !m.seenN.length?{k:"new",w:`New ${tn}`,on:1}:run>1?{k:"still",w:`Still there, ${run} nights running`,on:1}:{k:"back",w:`Back ${tn}, seen on ${plural(m.seenN.length,"earlier night")}`,on:1}}
 if(m.tonight&&m.tonight.state==="gone")return {k:"gone",w:`Gone${m.tonight.t?`, as seen at ${m.tonight.t}`:""}`};
 return {k:"unk",w:`Not checked ${tn}`,why:m.passed?"The robot passed these bays and reported neither seen nor gone.":isLive()?`No robot has passed it yet ${tnW()}.`:"The robot did not pass: the aisle was not scanned last night."}}
const fmMark=s=>s.on?mk("m-red",s.w):s.k==="gone"?mk("m-ok",s.w):mk("m-unk",s.w);
Object.assign(Site,{floor(){const ms=(isLive()?floorLive():FLS.map(m=>Object.assign({},m,{passed:Site.scannedOn(m.aisle,0)})));
 const O={new:0,still:1,back:2,unk:3,gone:4};return ms.map(m=>Object.assign(m,{st:fmState(m)})).sort((x,y)=>O[x.st.k]-O[y.st.k]||x.id.localeCompare(y.id))}});
function fmWhen(m,n){const s=m.seen||m.tonight;if(isLive())return n===0?`${tnW()}${s&&s.t?` at ${s.t}`:""}${s&&s.recv&&s.recv!==s.t?`, arrived ${s.recv}`:""}`:sinceTxt(n);
 const a=aisleRec(m.aisle),t=n===0&&a&&a.scan?`, ${hhmm(a.scan.m)}`:"";return (n===0?"last night":dayLong(n))+t}
function fmFacts(m){const seenTonight=!!m.seen||!!(m.tonight&&m.tonight.state==="seen"),ns=m.seenN.concat(seenTonight?[0]:[]),sz=Object.keys(m.sizes).map(Number).sort((x,y)=>x-y).map(n=>m.sizes[n]);
 return {first:ns.length?Math.min(...ns):null,last:ns.length?Math.max(...ns):null,nights:ns.length,size:sz.length?sz[sz.length-1]:null,grow:sz.length>1&&sz[sz.length-1]>sz[0]?sz:null}}
const fmWhere=m=>`${m.aisle}, ${baysTxt(m.bays)}`;
function floormap(){const live=isLive(),A=propAisles(),ms=Site.floor(),sel=S.FM.sel&&ms.find(m=>m.id===S.FM.sel),cnt=k=>ms.filter(m=>m.st.k===k).length,on=ms.filter(m=>m.st.on).length;
 const at=new Map();ms.forEach(m=>m.bays.forEach(b=>{const k=m.aisle+"|"+b;if(!at.has(k))at.set(k,m)}));
 let h=propHead("Floor","What the robot found on the floor between the racks, to deal with before the shift.");
 if(live&&!A.length)return h+`<div class="panel none"><h2>No layout from the simulator yet</h2><p>The plan appears when the simulator sends its layout.</p></div>`+assume(FL_ASSUME);
 const list=tsum([[on,`on the floor ${tnW()}`],[cnt("new"),`new ${tnW()}`],[cnt("unk"),`not checked ${tnW()}`],[cnt("gone"),"gone"]])+`
 <h2 class="trh">What was found</h2>
 ${ms.length?`<ul class="flags fmlist">${ms.map(m=>{const f=fmFacts(m);return `<li><button class="flagb" data-fm="${m.id}" aria-pressed="false" onclick="fmOpen('${m.id}')"><span><span class="tt">${flIcon(m.kind,m.st.on?"fm-on":m.st.k==="gone"?"fm-gone":"fm-unk")} ${FLK[m.kind].w}, ${m.id}</span><span class="sub">${plate(m.aisle)}<span>${baysTxt(m.bays)}</span>${f.size!=null?`<span class="num">about ${f.size} m²</span>`:""}${m.from?`<span>probably from ${m.from}</span>`:""}</span></span><span class="muted">${FLK[m.kind].how}</span>${fmMark(m.st)}</button></li>`}).join("")}</ul>`
  :`<div class="none"><h2>Nothing found on the floor</h2><p>${live?`No robot has reported anything on the floor yet ${tnW()}.`:"The robot found nothing on the floor last night."} Bays it did not pass are not known.</p></div>`}`;
 // A mark that is open takes the place of the list, with the way back above it
 const col=sel?recBack("fmBack()","fmBack")+fmRecord(sel):list;
 h+=v3Work("floormap",{zones:v3Zones(A),key:fm3Key(ms),chosen:!!sel,colLabel:"What was found",col,
  plan:`<section class="panel pad" aria-labelledby="fmMH"><h2 id="fmMH" style="margin:0 0 .2rem;font-size:1rem">The site from above</h2><p class="meta">One row per aisle, one square per bay: the floor in front of it. A shape marks what was found. Choose one to see it.</p>
  ${planMap(A,(a,b)=>{const m=at.get(a.id+"|"+b);if(!m)return {c:"fl-floor"};const s=m.st;return {c:`fl-floor fl-mark${sel&&sel.id===m.id?" on":""}`,h:flIcon(m.kind,s.on?"fm-on":s.k==="gone"?"fm-gone":"fm-unk"),t:`${FLK[m.kind].w} ${m.id}: ${s.w}`}},`Floor plan with ${ms.length} marks. The same marks are in the list beside it.`,"fmMap")}
  <div class="key"><span>${flIcon("wet","fm-on")}Wet patch</span><span>${flIcon("leak","fm-on")}Leak from above</span><span>${flIcon("slip","fm-on")}Slippery</span>
   <span>${flIcon("wet","fm-on")}Filled: on the floor ${tnW()}</span><span>${flIcon("wet","fm-gone")}Hollow: gone</span><span>${flIcon("wet","fm-unk")}Dashed: not checked</span></div></section>`})+assume(FL_ASSUME);
 return h}
// The record: its title, its state line and then its actions, so that all three are in view when it opens
function fmRecord(m){const f=fmFacts(m),s=m.st,l=propSent("floor",m.id),leak=m.kind==="leak";
 return `<section class="fmrec" id="fmRec" aria-labelledby="fmH"><h2 id="fmH" tabindex="-1">${FLK[m.kind].w} at ${plate(m.aisle)} ${baysTxt(m.bays)}</h2>
  <p class="out">${fmMark(s)}${s.why?` <span class="muted">${esc(s.why)}</span>`:""}</p>
  ${l?sentLine(l):s.k==="gone"?`<p class="hint">Nothing to send: it is gone.</p>`:`<h3 class="rech">${leak?"Deal with the pallet, then clean up and cone off":"Clean up and cone off"}</h3>${whoWhen("fmf",PEOPLE[2],"before the shift, 08:00")}<div class="acts" style="margin-top:.5rem"><button class="btn go sm" onclick="fmSend('${m.id}')">Send as a task</button></div>`}
  <div class="photo">Scan photo not included in this concept</div>
  <dl class="facts"><dt>Where</dt><dd>${esc(fmWhere(m))}, the floor in front of ${m.bays.length>1?"these bays":"this bay"}</dd>
   ${leak&&m.from?`<dt>Probably from</dt><dd>${isLive()?plate(m.from):`<button class="link" onclick="rkOpenLoc('${m.from}')">${m.from}</button>`}, the location above it</dd>`:""}
   <dt>Size</dt><dd>${f.size!=null?`About ${f.size} square metres${f.grow?`, growing: ${f.grow.join(", then ")}`:""}`:"Not measured"}</dd>
   <dt>First seen</dt><dd>${f.first!=null?fmWhen(m,f.first):"Not known"}</dd><dt>Last seen</dt><dd>${f.last!=null?fmWhen(m,f.last):"Not known"}</dd>
   <dt>Nights seen</dt><dd>${plural(f.nights,"night")}</dd><dt>How it was found</dt><dd>${FLK[m.kind].how}</dd>${m.note?`<dt>Note</dt><dd>${esc(m.note)}</dd>`:""}</dl></section>`}
function fmOpen(id){S.FM.sel=S.FM.sel===id?null:id;S.FM.bring=S.FM.sel;render();const h=$("#fmH");if(h&&S.FM.sel){recShow("fmH","fmBack");say(h.textContent)}}
function fmBack(){const id=S.FM.sel;S.FM.sel=null;S.FM.bring=null;render();const b=document.querySelector(`.fmlist [data-fm="${id}"]`);if(b)b.focus();say("Back to the list")}
function fmSend(id){const m=Site.floor().find(x=>x.id===id);if(!m)return;const who=$("#fmfW").value,when=$("#fmfD").value.trim()||"08:00",leak=m.kind==="leak",where=fmWhere(m),f=fmFacts(m);
 propTask({prop:"floor",key:m.id,who,when,aisle:m.aisle,where:`${m.aisle} ${baysTxt(m.bays)}`,src:"Floor",
  title:`${FLK[m.kind].w} ${m.id} at ${m.aisle} ${baysTxt(m.bays)}: ${leak?`deal with the pallet at ${m.from}, then clean up`:"clean up and cone off"}`,
  steps:leak?`1. Cone off the floor at ${where}.\n2. Find the leaking pallet at ${m.from} and deal with it: move it to the returns bay or re-wrap it.\n3. Clean the floor and remove the cones when it is dry.`:`1. Cone off the floor at ${where}.\n2. ${m.kind==="slip"?"Find out why the floor is slippery and clean it.":"Clean up the liquid."}\n3. Remove the cones when the floor is dry.`,
  fixed:"A later pass of the robot no longer finds it on the floor.",list:[{loc:`${m.aisle} ${baysTxt(m.bays)}`,what:`${FLK[m.kind].w} ${m.id}${f.size!=null?`, about ${f.size} m²`:""}${m.from?`, probably from ${m.from}`:""}`}]});
 say(`Sent to ${who}. It is on the Tasks page.`);render()}
// A later pass decides the task: gone means verified; still seen after the floor said done means it needs Sam again
function floorVerdicts(){const ev=LIVE.prop.floor;S.log.forEach(l=>{if(l.prop!=="floor")return;
 const after=ev.filter(e=>e.id===l.key&&e.seq>l.sentSeq&&!e.nights&&!(e.night<0));if(!after.length)return;
 const last=after.reduce((a,e)=>!a||mns(e.t)>=mns(a.t)?e:a,null);
 if(last.state==="gone"){l.ver="ok";return}
 if(l.rep==="done"&&l.repSeq!=null&&after.some(e=>e.state==="seen"&&e.seq>l.repSeq&&(!l.sentT||mns(e.t)>=mns(l.sentT))))l.ver="bad"})}
function mountFloor(){mapClick("fmMap",(a,b)=>{const m=Site.floor().find(x=>x.aisle===a&&x.bays.includes(b));if(m)fmOpen(m.id)});if($("#v3host"))v3Mount(fm3())}
