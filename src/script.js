const MK={new:["m-new","Needs a decision"],rec:["m-rec","Came back"],wait:["m-wait","With the owner"]};
const mk=(c,t)=>`<span class="mark ${c}"><i aria-hidden="true"></i>${t}</span>`;
const mark=k=>mk(MK[k][0],MK[k][1]);
const plate=s=>`<span class="plate">${s}</span>`;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// The two readings compared, wherever they appear: where each came from, what it recorded, and when.
// rows: [{src, val, when, also}], also being a second, quieter line under the time, such as when a reading arrived.
function evCmp(rows){return `<table class="cmp"><thead><tr><th scope="col">Source</th><th scope="col">Recorded</th><th scope="col">When</th></tr></thead><tbody>${rows.map(x=>`<tr><th scope="row">${esc(x.src)}</th><td class="v">${esc(x.val)}</td><td class="w">${esc(x.when)}${x.also?`<span>${esc(x.also)}</span>`:""}</td></tr>`).join("")}</tbody></table>`}
const LV=["E","D","C","B","A"];
const pad=n=>String(n).padStart(2,"0");
const code=(a,b,l)=>`${a}-${pad(b)}-${l}`;
const W=["No","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve"];
const hOf=t=>{const [h,m]=t.split(":").map(Number);return (h-22+24)%24+m/60}; // hours after 22:00

// Every flagged location has its own record: what the WMS says, what the robot saw, and one more fact.
const base=()=>[
 {id:"F1",status:"new",name:"Pallets in locations listed as empty",where:"Zone B, aisle 14",cost:"38 picks at risk today",order:"First because today's picks are exposed.",scanT:"05:42",aisle:"B-14",
  seen:"Robot saw 11 pallets",wms:"WMS read: 11 still listed empty",flagLabel:"Does not match the WMS",
  title:"11 pallets were scanned in locations the WMS lists as empty",
  cause:"Possible cause: night-shift put-away is running ahead of booking in. 9 of the 11 are in aisle 14 and all 11 were put away between 22:00 and 06:00. If that is right, moving the pallets would not fix it.",
  recs:[[6,"C","00417","04:12"],[7,"C","00418","04:54"],[9,"B","00422","05:30"],[3,"B","00391","22:42"],[4,"D","00402","01:54"],[5,"D","00405","02:24"],[6,"D","00409","03:06"],[8,"A","00413","03:36"],[10,"C","00420","05:12"]]
    .map(r=>({b:r[0],l:r[1],says:"Empty",saw:"Pallet "+r[2],extra:"Put away at "+r[3],label:r[2],put:r[3]})),
  other:[{loc:"B-12-03-A",label:"00388",put:"23:24"},{loc:"B-12-07-B",label:"00396",put:"00:48"}],empties:[[1,"E"],[2,"E"],[9,"E"]],
  owner:"Priya, receiving lead (nights)",due:"14:00 today",
  steps:"1. Book in each pallet on the list, checking its label against the delivery note.\n2. Agree with the night team that put-away starts only after booking in.\n3. Tell me about any pallet that is not on a delivery note.",
  fixed:"Every pallet on the list is booked in at its location. Each one is checked by the next scan of its own aisle."},
 {id:"F2",status:"rec",name:"Roll cages in front of pick faces",where:"Zone A, aisle 07",cost:"6 pick faces out of reach",order:"Second because it came back after a confirmed fix.",scanT:"04:55",aisle:"A-07",
  seen:"Robot saw cages at 6 faces",wms:"WMS read: aisle listed clear",flagLabel:"Pick face blocked",task:"Clear the cages from 6 pick faces in A-07",
  title:"Roll cages are standing in front of six pick faces in aisle 07",
  cause:"Possible cause: cages from the evening trailer have no fixed place. Cleared on Tuesday, confirmed clear on Wednesday, back today.",
  recs:[[2,"A"],[3,"A"],[4,"A"],[2,"B"],[3,"B"],[4,"B"]].map((r,i)=>({b:r[0],l:r[1],says:"Aisle clear",saw:i<3?"Cage in front, floor level":"Reach blocked by cage below",extra:"Last clear on Wednesday's scan"})),
  empties:[],owner:"Dan, yard and returns",due:"10:00 today",
  steps:"1. Move the cages to the returns bay now.\n2. Find out why cages from the evening trailer end up in aisle 07.\n3. Propose a fixed place for them.",
  fixed:"Aisle 07 is clear on three scans in a row."},
 {id:"F3",status:"new",name:"Part pallets to merge",where:"Zone C, aisle 03",cost:"14 locations could be freed",order:"Third because it only matters before Friday's delivery.",scanT:"06:10",aisle:"C-03",
  seen:"Robot measured 14 part pallets",wms:"WMS read: no change",flagLabel:"Part pallet to merge",task:"Merge 28 part pallets into 14 locations",goes:"The 28 locations in merge order, each with its scan photo.",
  title:"28 locations hold part pallets of the same slow lines",
  cause:"Suggestion: merge them into 14 and free the other 14 before Friday's delivery. No picks are planned on these lines for 72 hours. This aisle shows 14 of the 28.",
  recs:[[1,"A",40],[2,"A",35],[3,"A",25],[4,"A",30],[5,"B",45],[6,"B",20],[7,"B",35],[8,"B",30],[1,"C",25],[2,"C",40],[5,"C",30],[6,"C",35],[9,"A",20],[10,"A",45]]
    .map(r=>({b:r[0],l:r[1],says:r[2]+"% full",saw:(r[2]-2)+"% full",extra:"Expiry band "+(r[0]%2?"March":"April")})),
  empties:[[9,"E"],[10,"E"]],owner:"Tom, shift lead (days)",due:"15:30 today",
  steps:"1. Merge the 28 part pallets into 14 locations in the listed order.\n2. Keep each expiry band together.\n3. Leave the 14 freed locations empty for Friday's delivery.",
  fixed:"The next scan finds the 14 freed locations empty and the 14 merged locations occupied."},
 {id:"F4",status:"new",name:"Busy lines stored far from the front",where:"Zone D, aisle 22",cost:"About 1.9 km of walking per shift",order:"Last because it is a saving, not a risk.",scanT:"06:21",aisle:"D-22",
  seen:"Robot saw the 6 lines",wms:"WMS read: no change",flagLabel:"Line to move",task:"Move 6 lines to the nearest free pick faces",
  title:"Six of the 20 most-picked lines are stored at the far end of Zone D",
  cause:"Suggestion: move them to the six nearest free pick faces. The walking figure is a forecast from four weeks of picks, not a measurement.",
  recs:[[8,"A",5512,41],[9,"A",5530,37],[10,"A",5547,33],[8,"B",5561,29],[9,"B",5570,26],[10,"B",5588,24]].map(r=>({b:r[0],l:r[1],says:"Line "+r[2],saw:"Line "+r[2],extra:r[3]+" picks a day, 4-week average"})),
  empties:[[1,"A"],[2,"A"],[3,"A"]],owner:"Tom, shift lead (days)",due:"12:00 tomorrow",
  steps:"1. Move the six lines to the listed pick faces.\n2. Update their pick locations in the WMS.",
  fixed:"The next scan finds the six lines in their new locations. Walking saved is checked after one week of picks."}
];
// A fix has two independent facts: what the floor reported, and what the robot then saw.
let S={view:"brief",sc:"normal",sel:"F1",cell:null,task:null,edit:false,pulsed:false,findings:base(),log:[
 {title:"Torn wrap on a pallet at height",where:"D-21, level E",by:"Sam",when:"yesterday 08:12",owner:"Marek",rep:"done",ver:"ok",fixed:"Wrap intact on the next scan."},
 {title:"Wrong pallet in a reserved location",where:"B-03-05-D",by:"Sam",when:"yesterday 08:20",owner:"Priya",rep:"done",ver:"bad",fixed:"The reserved location holds the right pallet."},
 {title:"Mixed lines in one pick face",where:"D-04-02-A",by:"Tom",when:"yesterday 11:30",owner:"Tom",rep:null,ver:"ok",fixed:"One line in the pick face on the next scan."},
 {title:"Part pallets to merge",where:"C-02",by:"Tom",when:"yesterday 14:40",owner:"Tom",rep:"done",ver:null,fixed:"Freed locations empty on the next scan."},
 {title:"Loose load in a top bay",where:"A-11, level F",by:"Sam",when:"yesterday 09:05",owner:"Marek",rep:"done",ver:"blind",fixed:"Load secure on the next scan."}]};
const $=s=>document.querySelector(s);
const cur=()=>S.findings.find(f=>f.id===S.sel)||S.findings[0];
const say=t=>{$("#live").textContent=t};
// The row of numbers on Tasks is its filter (TF): a number shows only the tasks in its state when it was pressed, and the
// set stays while Tasks stays open, whatever their state does. The brief's task segments open Tasks with their number
// chosen; any other way to Tasks shows them all, with "All tasks" chosen.
let TF=null;
function go(v,id){if(TF){if(TF.arm&&v==="follow")TF.arm=false;else TF=null}
 // All findings opens with no tile pressed, unless a link (lgShow) chose one
 if(v==="log"&&S.LG){if(!S.LG.keep)S.LG.what="all";S.LG.keep=false}S.askRep=false;S.view=v;if(id){S.sel=id;S.cell=null}S.edit=false;render();$("#app").focus({preventScroll:true});window.scrollTo(0,0)}
const first=n=>String(n).split(",")[0].trim();
const isStale=f=>S.sc==="stale"&&f.id==="F1", isConf=f=>f.live?f.cleared>0:S.sc==="conflict"&&f.id==="F1";
const reconciled=(f,r)=>f.live?r.state==="cleared":isConf(f)&&(r.label==="00417"||r.label==="00418");
function titleOf(f){return f.live?f.title:isStale(f)?"Yesterday's scan showed 11 pallets in locations listed as empty":isConf(f)?"Two pallets now match. Nine still need checking.":f.title}
const andJoin=a=>a.length<3?a.join(" and "):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const aisles=list=>{const m=[];list.forEach(x=>{const a=aisleOf(x.loc);let g=m.find(y=>y[0]===a);if(!g)m.push(g=[a,0]);g[1]++});return m};
const isOff=(f,loc)=>!!(f.off&&f.off[loc]);
const offKey=(f,stale)=>offLocs(f).some(l=>aisleOf(l)===f.aisle)?`<span><i style="opacity:.4;${stale?"background:repeating-linear-gradient(135deg,var(--unk) 0 2px,#fff 2px 5px);box-shadow:inset 0 0 0 1px var(--unk)":"background:var(--amber)"}"></i>Left off the task</span>`:"";
const offLocs=f=>allOut(f).filter(x=>isOff(f,x.loc)).map(x=>x.loc);
const needsYou=l=>l.ver==="bad"||(l.rep&&l.rep!=="done"&&!l.ver)||(((l.fid&&S.findings.find(x=>x.id===l.fid))||{}).list||[]).some(x=>x.ans==="gone");
function outstanding(f){return allOut(f).filter(x=>!isOff(f,x.loc))} // what goes on the task: everything outstanding, minus what Sam left off
function offTask(loc,from){const f=cur();f.off=f.off||{};if(f.off[loc])delete f.off[loc];else f.off[loc]=true;say(loc+(f.off[loc]?" left off the task":" back on the task"));render();
 const el=from==="ed"?document.getElementById("lo-"+loc):$(".rec .out button.link");if(el)el.focus({preventScroll:true})}
function backOn(){cur().off={};say("All locations back on the task");render()}
function allOut(f){ // every location that still needs a person
 if(f.id!=="F1")return f.recs.map(r=>({loc:code(f.aisle,r.b,r.l),what:r.saw}));
 if(f.live)return f.recs.filter(r=>r.state==="flag").map(r=>({loc:code(f.aisle,r.b,r.l),what:r.saw})).concat(f.other.map(o=>({loc:o.loc,what:"Pallet "+o.label})));
 return f.recs.filter(r=>!reconciled(f,r)).map(r=>({loc:code(f.aisle,r.b,r.l),what:"Pallet "+r.label})).concat(f.other.map(o=>({loc:o.loc,what:"Pallet "+o.label})));
}
function prep(f){if(isStale(f)&&!f.prepped){f.prepped=true;
 f.steps="1. Walk to each location on the list and check whether the pallet is still there.\n2. Report back before anything is moved or booked in.";
 f.fixed="Each listed location has been looked at by a person, or by the next scan of its aisle, and reported back."}}
function taskT(f){
 if(f.id!=="F1")return f.task;
 const o=outstanding(f),g=aisles(o);
 if(!o.length)return "No task yet";
 return (isStale(f)?`Check ${o.length} locations`:`Check and book in ${o.length} pallets`)+(g.length>1?` across ${g.length} aisles`:` in ${g[0][0]}`);
}
function goes(f){
 if(f.goes)return f.goes;
 const o=outstanding(f),g=aisles(o),n=o.length,ph=isStale(f)?"each with its scan photo from yesterday 00:15":"each with its scan photo";
 return g.length>1?`${n} locations (${g.map(x=>`${x[1]} in ${x[0]}`).join(", ")}), ${ph}.`:`${n} location${n>1?"s":""} in ${g[0][0]}, ${ph}.`;
}

function brief(){
 const live=S.sc==="live",hdr=`<p class="meta num">Thursday, ${live?(LIVE.clock||"before the run"):"07:20"}</p>`;
 if(S.sc==="empty")return hdr+`<h1>Nothing needs a decision from you this morning</h1>
 <p class="lede">Last night's scan covered 18,420 of 18,700 locations and found nothing above your thresholds.</p>
 <div class="strip" style="margin-top:1.25rem"><b>This is not a full all-clear</b>280 locations in aisles 31 and 32 were not scanned because the aisle was closed. They are unknown, not clear, and they are first on tonight's route.</div>
 <button class="btn" onclick="go('follow')">See what is still open from earlier</button>`;
 const open=S.findings.filter(f=>(f.status==="new"||f.status==="rec")&&!f.hidden),stale=S.sc==="stale",n=open.length;
 const sentN=S.log.filter(l=>l.fresh).length;
 // What was found in the building (Floor, Signal, Rack movement), on every brief but the old scan's
 const bld=stale?null:bldItems(),nb=bld?bld.filter(x=>!x.tasks.length).length:0,N=n+nb;
 // The title counts every open decision: the stock findings to decide and the building rows with no task yet
 return hdr+`<h1>${N?`${W[N]||N} decision${N>1?"s":""} ${dayRun()?"from the latest scan":"before the day shift"}`:"You have decided everything on today's list"}</h1>
 <p class="lede">Good ${dayRun()?greeting():"morning"}, Sam. ${live?liveLede():`The robot ${stale?"stopped at 03:05, so Zone B was not scanned":"finished at 06:30"}.`} This is what ${live&&multiBots()?"they have seen so far":live?"it has seen so far":"it saw"}${bld?": stock first, in the order it will cost you today, then the building.":", in the order it will cost you today."}</p>
 <section class="panel tally btop" aria-label="The scan and what waits for you">${bfCover()}${bfNums(n,nb)}</section>
 ${stale?`<div class="strip"><b>Zone B rests on yesterday's scan</b>Anything below about Zone B is 31 hours old and says so.</div>`:""}${live?liveStrips():""}
 ${n?`<div class="panel bfinds"><div class="fhead" aria-hidden="true"><span></span><span>Finding</span><span>Impact</span><span>Status</span></div>
 <ol class="finds">${open.map((f,i)=>`<li><button class="find" onclick="go('finding','${f.id}')">
   <span class="rk num">${S.findings.indexOf(f)+1}</span>
   <span><span class="tt">${esc(titleOf(f))}</span><span class="wh${f.live&&LIVE.general?" whg":""}">${f.live&&!f.pending&&allOut(f).length?livePlates(aisles(allOut(f))):plate(f.aisle)}<span class="num">${f.live?liveWhen(f):`Scanned ${isStale(f)?"yesterday 00:15":f.scanT}`}</span>${f.live?`<span class="livetag">Live</span>`:""}</span></span>
   <span class="im"><b>${esc(f.cost)}</b><span>${esc(f.order)}</span></span>
   <span class="st">${f.live&&(f.pending||!f.nflag)?mk("m-unk","Not known"):mark(f.status)}</span></button></li>`).join("")}</ol>${typeof lgTodayN==="function"?(c=>`<p class="pfoot"><button class="link" onclick="lgShow({per:1})" aria-label="See all ${c} of today's findings in the logbook">See all ${c} today</button></p>`)(lgTodayN("")):""}</div>`
 :`<button class="btn" onclick="go('follow')">Go to tasks</button>`}${live?sigLink():""}${sentN&&n?`<p class="hint">${sentN} of today's findings ${sentN>1?"are":"is"} out as ${sentN>1?"tasks":"a task"}. <button class="link" onclick="go('follow')">See tasks</button></p>`:""}${bld?bfBlock(bld):""}${live&&LIVE.general?liveJobs():""}${sinceSection()}`;
}

// One event on the timeline: a dot on the axis, a leader line and a label beside it.
function ev(x,t,txt,side,anc,tone,cls){
 const up=side==="up";
 return `<div class="dot ${tone} ${cls||""}" style="left:${x}%"></div>
 <div class="ld ${tone}" style="left:${x}%;${up?"top:4px;height:80px":side==="down2"?"top:86px;height:116px":"top:86px;height:72px"}"></div>
 <div class="ev ${side} ${anc} ${tone}" style="left:${x}%"><b class="num">${t}</b><span>${esc(txt)}</span></div>`;
}
function timeline(f){
 if(f.live)return liveTimeline(f);
 if(isStale(f)){const e=[["Yesterday 00:15","Robot saw 11 pallets"],["07:01 today","WMS read: 11 still listed empty"]];
  return `<section class="panel tl"><h2>The scan and the WMS read are 31 hours apart</h2>
  <div class="axis stale" role="img" aria-label="Robot last saw this aisle yesterday at 00:15. The WMS was read today at 07:01. Two full shifts worked the aisle in between.">
   <div class="unk" style="left:4%;width:74%"></div><div class="line" style="width:86%"></div>
   ${ev(4,e[0][0],e[0][1],"up","l","navy")}${ev(78,e[1][0],e[1][1],"up","r","amber")}
   <div class="mid" style="left:41%">Two full shifts have worked this aisle since</div></div>
  <ol class="evlist">${e.map(x=>`<li><b class="num">${x[0]}</b> ${esc(x[1])}</li>`).join("")}</ol>
  <p class="verdict">This is a reason to go and look, not proof. The task has been changed to a check.</p></section>`}
 const X=h=>+(h/10*82).toFixed(2),conf=isConf(f);
 const evs=[[X(hOf(f.scanT)),f.scanT,f.seen,"up","r","navy"]];
 if(conf){evs.push([X(hOf("06:58")),"06:58","2 pallets booked in","down","r","ok",S.pulsed?"":"pulse"]);S.pulsed=true}
 evs.push([X(hOf("07:01")),"07:01",conf?"WMS read: 9 still listed empty":f.wms,"up","l",f.id==="F1"?"amber":"navy"]);
 const puts=f.id==="F1"?f.recs.map(r=>r.put).concat(f.other.map(o=>o.put)):[];
 const label="Timeline from 22:00 to 08:00. Night shift from 22:00 to 06:00. "+evs.map(e=>e[1]+", "+e[2]).join(". ")+".";
 return `<section class="panel tl"><h2>${conf?"Why the count changed":"Between the scan and the WMS read"}</h2>
 <div class="axis${conf?"":" nodown"}" role="img" aria-label="${esc(label)}">
  <div class="band" style="left:0;width:${X(8)}%"><span>Night shift${puts.length?". Each faint mark is a put-away.":""}</span></div>
  <div class="line"></div>
  ${puts.map(p=>`<div class="tick" style="left:${X(hOf(p))}%"></div>`).join("")}
  ${[0,2,4,6,8,10].map(h=>`<div class="hr num${h?"":" first"}" style="left:${X(h)}%">${pad((22+h)%24)}:00</div>`).join("")}
  ${evs.map(e=>ev(...e)).join("")}</div>
 <ol class="evlist">${evs.map(e=>`<li class="${e[5]}"><b class="num">${e[1]}</b> ${esc(e[2])}</li>`).join("")}</ol>
 <p class="verdict">${conf?"Pallets 00417 and 00418 were booked in at 06:58, after the robot passed. Those two now match. The task covers the other nine."
  :`Nothing was booked or moved in ${f.aisle} between ${f.scanT} and 07:01, so the scan still stands.${f.id==="F1"?" All eleven put-aways fall inside the night shift.":""}`}</p></section>`;
}

function rack(f){
 const conf=isConf(f),stale=isStale(f),by={};f.recs.forEach(r=>by[r.b+r.l]=r);const em=new Set(f.empties.map(x=>x.join("")));
 const d=(f.live&&f.recs.find(r=>r.state==="cleared"))||f.recs[0];
 const sel=S.cell&&by[S.cell.replace("-","")]?S.cell:d?d.b+"-"+d.l:null;
 let h=`<div class="face" style="grid-template-columns:1.4rem repeat(${rackBays(f)},minmax(var(--cmin,0px),1fr))">`;
 rackLevels(f).forEach(l=>{h+=`<div class="lv">${l}</div>`;for(let b=1;b<=rackBays(f);b++){const r=by[b+l],cd=code(f.aisle,b,l);
   const c=f.live?LC[f.cells[b+l]]||"":r?(reconciled(f,r)?"cleared":stale?"stalef":"flag"):em.has(b+l)?"empty":"";
   h+=`<button class="cell ${c}${r&&isOff(f,cd)?" off":""}" ${r?`aria-pressed="${sel===b+"-"+l}" onclick="pick('${b}-${l}')"`:`tabindex="-1" aria-hidden="true"`} aria-label="${cd}${c==="flag"?", "+low(f.flagLabel):f.live?LAB[f.cells[b+l]]||"":c==="cleared"?", matches now":c==="stalef"?", did not match yesterday, not known now":""}${r&&isOff(f,cd)?", left off the task":""}"></button>`}
   h+=`<div></div><div class="beam"></div>`});
 h+=`<div></div>`;for(let b=1;b<=rackBays(f);b++)h+=`<div class="by num">${pad(b)}</div>`;h+=`</div>`;
 if(!d)return `<h2>Aisle ${esc(f.aisle)}, seen from the aisle</h2>${h}${liveKey(f)}
  <div class="rec"><p class="out">${f.pending?`${mk("m-unk","No data yet")}<span>${multiBots()&&f.quietBot?f.quietBot+"'s":"The robot's"} data for this aisle has not arrived.</span>`:`${mk("m-unk","Not scanned yet")}<span>${multiBots()?"No robot has":"The robot has not"} reached this aisle ${dayRun()?"today":"tonight"}.</span>`}</p></div>
  ${f.other.length?`<p class="hint">${wn(f.other.length)} location${f.other.length>1?"s":""} in ${otherWhere(f)} do${f.other.length>1?"":"es"} not match the WMS.</p>`:""}`;
 const r=by[sel.replace("-","")],cd=code(f.aisle,r.b,r.l),rc=reconciled(f,r),who=esc(first(f.owner)||"the owner");
 const off=isOff(f,cd),lst=t=>off?`You left this one off ${who}'s list.`:`On ${who}'s list${t}.`,lnk=`<button class="link" onclick="offTask('${cd}')">${off?"Put it back":"Leave it off the task"}</button>`;
 const out=f.id!=="F1"?`<span class="muted">${esc(r.extra)}.</span>`
  :f.live&&r.state==="blocked"?`${mk("m-unk","Could not scan")}<span>${esc(r.extra)}. Unknown, not clear. ${f.nflag?`On ${who}'s list to look at.`:`First on ${dayRun()?"the next":"tonight's"} route.`}</span>`
  :stale?`${mk("m-unk","Not known")}<span>Last seen here yesterday at 00:15, not scanned since. ${lst(" to check")} ${lnk}</span>`
  :rc?`${mk("m-ok","Matches now")}<span>Booked in after ${f.live&&multiBots()&&r.robot?r.robot:"the robot"} passed. Not on ${who}'s list.</span>`
  :`${mk(off?"m-wait":"m-new",off?"Left off the task":"Still not booked in")}<span>${lst("")} <span class="muted">${esc(r.extra)}.</span> ${lnk}</span>`;
 return `<h2>Aisle ${esc(f.aisle)}, seen from the aisle</h2>
  ${h}${f.live?liveKey(f):`<div class="key">${stale?`<span><i style="background:repeating-linear-gradient(135deg,var(--unk) 0 2px,#fff 2px 5px);box-shadow:inset 0 0 0 1px var(--unk)"></i>Did not match yesterday, not known now</span>`:`<span><i style="background:var(--amber)"></i>${esc(f.flagLabel)}</span>`}${conf?`<span><i style="background:var(--ok)"></i>Matches now</span>`:""}<span><i style="background:#DDE1E9"></i>Matches</span><span><i style="background:#fff;box-shadow:inset 0 0 0 1px var(--line-2)"></i>Empty, as expected</span>${offKey(f,stale)}<span><i style="box-shadow:inset 0 0 0 2px var(--violet)"></i>Selected</span></div>`}
  <div class="rec" aria-live="polite">
   <h3>${f.id==="F1"?(r.state==="blocked"?"Not seen":`Pallet ${r.label}`):""} ${plate(cd)}</h3>
   ${evCmp([{src:f.live?robotLabel(r):"Robot",val:r.saw,when:f.live?(r.state==="blocked"?"passed ":"seen ")+r.t:stale?"last seen yesterday 00:15":"seen "+f.scanT+" today",also:f.live&&r.recv&&r.recv!==r.t?"arrived "+r.recv:""},
    {src:"WMS",val:f.live?r.says:rc?"Booked in at 06:58":r.says,when:f.live?"read "+LIVE.clock:"read 07:01 today"}])}
   <p class="out">${out}</p>${hist(f)}
   <div class="photo">Scan photo not included in this concept</div></div>
  <p class="hint">Select any marked location to see its own record.${f.live?(f.other.length?` ${wn(f.other.length)} more ${f.other.length>1?"are":"is"} in ${otherWhere(f)}.`:""):f.id==="F1"?" Two more are in aisle B-12. What would change this reading: a delivery note booked against a different location.":""}</p>`;
}
function hist(f){ // the last seven scans of the selected location, oldest first
 if(f.live)return "";let p,t;
 if(f.id==="F1"){if(isStale(f)){p=["ok","ok","ok","ok","ok","flag","none"];t="First mismatch yesterday. Not scanned today."}else{p=["ok","ok","ok","ok","ok","ok","flag"];t="First mismatch today."}}
 else if(f.id==="F2"){p=["ok","ok","flag","flag","flag","ok","flag"];t="Blocked for three days, clear on Wednesday, back today."}
 else return "";
 const d=["Friday","Saturday","Sunday","Monday","Tuesday","Wednesday","Today"];
 return `<div class="hist" role="img" aria-label="Last seven scans of this location. ${t}"><span class="muted">Last 7 scans</span><span class="hs">${p.map((x,i)=>`<i class="h ${x}" title="${d[i]}"></i>`).join("")}</span><span>${t}</span></div>`}
function pick(c){S.cell=c;render();const b=$('.cell[aria-pressed="true"]');if(b)b.focus({preventScroll:true})}

function taskCard(f){
 if(f.live&&f.pending)return liveNoTask(f);
 if(!outstanding(f).length&&allOut(f).length)return `<aside class="panel task" aria-label="Proposed task"><p class="meta">Proposed task</p><h2>No task yet</h2><p>You left every location off this task. Nothing is sent until one is back on it.</p><div class="acts"><button class="btn" onclick="backOn()">Put them all back</button></div></aside>`;
 if(f.live&&!outstanding(f).length)return liveNoTask(f);
 const stale=isStale(f),g=aisles(outstanding(f)),who=esc(first(f.owner)||"the owner"),offs=offLocs(f),all=allOut(f);
 return `<aside class="panel task${S.edit?" editing":""}" aria-label="Proposed task">
  <p class="meta">Proposed task</p>
  <h2>${esc(taskT(f))}</h2>
  ${f.live&&f.unseen.length?`<p class="also">${mk("m-unk","Not known")}<span>Plus ${f.unseen.length} location${f.unseen.length>1?"s":""} to look at, because ${multiBots()?"the robots":"the robot"} could not scan ${f.unseen.length>1?"them":"it"}.</span></p>`:""}
  ${offs.length?`<p class="also">${mk("m-wait","Left off by you")}<span>${andJoin(offs.map(plate))}</span></p>`:""}
  <p class="who-l"><b id="ownTxt">${esc(f.owner||"No owner yet")}</b><br><span>Due <span id="dueTxt">${esc(f.due)}</span></span></p>
  <button class="link" id="edBtn" aria-expanded="${S.edit}" onclick="toggleEdit()">${S.edit?"Close editing":"Edit task"}</button>
  ${S.edit?`<div class="ed" id="ed">
   <div class="f"><label for="own">Who does it</label><input id="own" type="text" value="${esc(f.owner)}" oninput="upd('owner',this.value)"></div>
   <div class="f"><label for="due">By when</label><input id="due" type="text" value="${esc(f.due)}" oninput="upd('due',this.value)"></div>
   <div class="f"><label for="steps">What they are asked to do</label><textarea id="steps" oninput="upd('steps',this.value)">${esc(f.steps)}</textarea></div>
   ${f.id==="F1"&&all.length>1?`<fieldset class="f locs"><legend>Locations on this task</legend><div class="lgrid">${all.map(x=>`<label><input type="checkbox" id="lo-${x.loc}"${isOff(f,x.loc)?"":" checked"} onchange="offTask('${x.loc}','ed')">${plate(x.loc)}<span>${esc(x.what)}</span></label>`).join("")}</div></fieldset>`:""}</div>`:""}
  <div class="acts"><button class="btn go" onclick="approve()">${stale?"Send as a check":"Approve and assign"}</button><button class="btn" onclick="dismiss()">Dismiss</button></div>
  <div id="dz"></div>
  <div class="means"><b>Approving</b><ul>
   <li>Sends one task to <span class="ownEcho">${who}</span>'s handheld, with this evidence.</li>
   <li>Changes nothing in the WMS. Booking in stays with a person.</li>
   <li>Records your name and the time.</li>
   <li>Asks the next scan${g.length>1?"s":""} of ${andJoin(g.map(x=>x[0]))} to check ${f.id==="F1"?"each pallet":"the result"}.</li></ul></div>
  <dl class="kv"><dt>Goes with it</dt><dd>${esc(goes(f))}</dd>${f.live&&f.unseen.length?`<dt>Also on the task</dt><dd>Look at ${andJoin(f.unseen.map(x=>plate(x.loc)))} and report what is there. ${f.unseen.length>1?"They need":"It needs"} a clear view, not a booking.</dd>`:""}<dt>Counts as fixed when</dt><dd>${esc(f.fixed)}</dd></dl>
  </aside>`;
}
function toggleEdit(){S.edit=!S.edit;render();$("#edBtn").focus({preventScroll:true})}
function upd(k,v){const f=cur();f[k]=v;
 if(k==="owner"){$("#ownTxt").textContent=v||"No owner yet";document.querySelectorAll(".ownEcho").forEach(e=>e.textContent=first(v)||"the owner")}
 if(k==="due")$("#dueTxt").textContent=v}

// The brief's order for the scenario: every finding it has, in the order the brief lists them, whatever its state.
const fPos=()=>{if(S.sc==="empty"||!S.findings.length)return null;const f=cur();return {i:S.findings.indexOf(f),n:S.findings.length}};
// The task that has gone out to a handheld, chosen as the handheld page chooses it, with no side effects. Before anything
// is approved the page shows only a preview and names no one, so there is no task to show and the menu says Handheld.
const hhTask=()=>{const out=S.findings.filter(x=>x.status==="wait").concat(S.stasks);return out.find(x=>x.id===S.task)||out[0]||null};
// Every decision still open, the number the brief's title counts: the stock findings to decide, and the building block's
// rows with no task yet. The old scan has no block, so it counts the stock only; "Nothing needs a decision" counts none.
const openN=()=>S.sc==="empty"?0:S.findings.filter(f=>(f.status==="new"||f.status==="rec")&&!f.hidden).length+(S.sc==="stale"||typeof bldItems!=="function"?0:bldItems().filter(x=>!x.tasks.length).length);
// The menu follows the page. Morning brief is lit while one of its findings is open (aria-current="true", set in render)
// and carries the count of decisions open; the handheld says whose it is. The finding item shows only in the phone bar.
function navSync(){const q=v=>document.querySelector(`.nav button[data-v="${v}"]`),fb=q("finding"),bb=q("brief"),hb=q("floor"),p=fPos();
 if(fb){fb.hidden=!p;if(p)fb.querySelector(".nlab").innerHTML=`Finding <span class="nw">${p.i+1} of ${p.n}</span>`} // "1 of 4" stays on one line in a narrow menu
 if(bb){const n=openN(),c=bb.querySelector(".ncount"),nl=bb.querySelector(".nlab"),lab=briefName();if(nl.textContent!==lab)nl.textContent=lab;if(c){c.hidden=!n;c.textContent=n||""}
  if(n)bb.setAttribute("aria-label",`${lab}, ${n} decision${n>1?"s":""} open`);else bb.removeAttribute("aria-label")}
 if(hb){const f=hhTask();hb.querySelector(".nlab").textContent=f?`${first(f.owner)}'s handheld`:"Handheld"}}
// On the breadcrumb line: which finding this is, and Previous and Next in the brief's order. They are disabled at either end.
function fNav(){const p=fPos();if(!p)return "";
 return `<div class="fnav"><span class="num">Finding ${p.i+1} of ${p.n}</span><button class="btn sm" aria-label="Previous finding" onclick="fStep(-1)"${p.i>0?"":" disabled"}>Previous</button><button class="btn sm" aria-label="Next finding" onclick="fStep(1)"${p.i<p.n-1?"":" disabled"}>Next</button></div>`}
function fStep(d){const p=fPos();if(!p)return;const i=p.i+d;if(i<0||i>=p.n)return;
 go("finding",S.findings[i].id);const h=$("#app h1");if(h){h.tabIndex=-1;h.focus({preventScroll:true})}window.scrollTo(0,0)}
function finding(){
 if(S.sc==="empty"||!S.findings.length)return `<h1>No open findings</h1><p class="lede">Choose a different demo scenario in the demo controls to see one.</p>`;
 const f=cur();prep(f);const stale=isStale(f);
 if(f.live&&f.hidden)return `<div class="crumbrow"><p class="crumb"><button class="link" onclick="go('brief')">${briefName()}</button> / ${esc(f.where)}</p>${fNav()}</div><h1>Nothing in Zone B disagrees with the WMS yet</h1><p class="lede">${liveLede()} When ${multiBots()?"a robot":"the robot"} reports something that does not match, it appears here.</p>`;
 const crumb=`<div class="crumbrow"><p class="crumb"><button class="link" onclick="go('brief')">${briefName()}</button> / ${esc(f.where)}</p>${fNav()}</div>`;
 if(f.status==="wait")return crumb+`<h1>${esc(titleOf(f))}</h1><p class="lede">You sent this to ${esc(first(f.owner))} at ${f.sentAt} as "${esc(f.sentTitle)}".</p>${since(f)}<div class="acts"><button class="btn go" onclick="S.task='${f.id}';go('floor')">See what ${esc(first(f.owner))} sees</button><button class="btn" onclick="go('follow')">Go to tasks</button></div>`;
 return crumb+`<h1>${esc(titleOf(f))}</h1>
 <p class="fsub">${f.live&&(f.pending||!f.nflag)?mk("m-unk","Not known"):mark(f.status)}<span>${esc(f.cost)}</span>${typeof lgFlag==="function"?lgFlag(f):""}</p>
 <div class="panel cause"><p><b>${f.live&&!f.pending&&!f.nflag&&!f.cleared?"Not known.":stale?"Not confirmed, the scan is old.":"An interpretation, for you to check."}</b> ${esc(f.live&&f.pending?(LIVE.general?pendingCause(f):"Possible cause: the robot is in a part of Zone B with no signal. If so, it is keeping what it sees and will send it when it reconnects."):f.live?f.liveCause:stale?"Possible cause: put-away running ahead of booking in. A scan this old cannot show that. Two full shifts have worked this aisle since, so the pallets may have been booked in, moved or picked.":f.cause)}</p></div>
 ${timeline(f)}
 <div class="cols"><section class="panel rack" aria-label="Rack evidence">${rack(f)}</section>${taskCard(f)}</div>`;
}
// A task that has gone out is never rewritten. What changed afterwards is added to it, for both people.
function since(f){const ch=(f.list||[]).filter(x=>x.chg);if(!ch.length)return "";
 const who=esc(first(f.owner)),gone=ch.some(x=>x.ans==="gone");
 return `<section class="panel since" aria-label="Since you sent it"><h2>Since you sent it</h2>
 <p class="muted" style="margin:0 0 .25rem">The task you sent has not been rewritten. These changes were added to it, and ${who} sees them too.</p>
 <ul class="sl">${ch.map(x=>`<li><span class="num t">${x.chg.t}</span><span>${plate(x.loc)} ${esc(x.what)}. Booked in by receiving, so the WMS now agrees with the scan.</span>
  <span class="m">${mk("m-ok","Reconciled by booking")}${x.ans==="there"?mk("m-ok","Seen there by "+who):x.ans==="gone"?mk("m-bad","Not found by "+who):`<span class="muted">${x.ans==="skip"?who+" skipped this stop":who+" has not answered yet"}</span>`}</span></li>`).join("")}</ul>
 ${gone?`<p class="verdict">Booked in, but not found at the rack. The record and the rack disagree again, and this needs you.</p>`
  :`<p class="hint">A booking shows that the record caught up. Only a person or the next scan can show that the pallet is there.</p>`}</section>`}
function sinceLine(f){const ch=(f.list||[]).filter(x=>x.chg);if(!ch.length)return "";
 const n=k=>ch.filter(x=>x.ans===k).length,who=first(f.owner),p=[],un=ch.filter(x=>!x.ans).length;
 if(n("there"))p.push(`${n("there")} seen there by ${who}`);if(n("gone"))p.push(`${n("gone")} not found by ${who}`);if(n("skip"))p.push(`${n("skip")} skipped`);if(un)p.push(`${un} not answered yet`);
 return `${ch.length} stop${ch.length>1?"s were":" was"} booked in by receiving after it went out: ${p.join(", ")}.`}
function approve(){const f=cur();
 if(!String(f.owner).trim()){S.edit=true;render();$("#own").focus();say("Add who does it before approving");return}
 f.status="wait";f.sentAt=(f.live&&LIVE.clock)||"07:21";f.sentTitle=taskT(f);f.list=outstanding(f).map(x=>Object.assign({},x));f.look=f.live?f.unseen.slice():[];if(isStale(f))f.old=true;
 S.task=f.id;S.log.unshift({fid:f.id,title:f.name,where:aisles(f.list).map(g=>g[0]).join(" and "),by:"Sam",when:"today "+f.sentAt,owner:first(f.owner),rep:null,ver:null,fixed:f.fixed,fresh:true,groups:aisles(f.list),part:false,leftOff:offLocs(f)});
 say("Approved and assigned to "+first(f.owner));go("floor")}
function dismiss(){$("#dz").innerHTML=`<div class="f" style="margin-top:1rem"><label for="why">Why is this not a problem? Your reason is kept and used to stop repeats.</label><input id="why" type="text"></div><button class="btn sm" onclick="really()">Dismiss with this reason</button>`;$("#why").focus()}
function really(){if(!$("#why").value.trim()){say("A reason is needed to dismiss");$("#why").focus();return}
 if(typeof LGDIS==="object")LGDIS[S.sel]={t:S.sc==="live"?(LIVE.clock||""):"07:21",why:$("#why").value.trim(),f:Object.assign({},S.findings.find(f=>f.id===S.sel))};
 S.findings=S.findings.filter(f=>f.id!==S.sel);say("Dismissed");go("brief")}

function floor(){
 const out=S.findings.filter(x=>x.status==="wait").concat(S.stasks);
 const f=out.find(x=>x.id===S.task)||out[0]||cur();
 if(!f)return `<h1>On the handheld</h1><p class="lede">Nothing is approved yet.</p>`;
 prep(f);
 const sent=f.status==="wait",list=f.list||outstanding(f),l=sent?S.log.find(x=>x.fid===f.id):null;
 if(sent)S.task=f.id;
 const rep=l&&l.rep,who=esc(first(f.owner)),look=f.look||(f.live&&f.unseen)||[],ch=list.filter(x=>x.chg).length;
 const hl=S.stasks.length&&out.length>1;
 // Step 21: its demo control is in the demo remote, under On this page, shown when this page would have shown it
 DEMO_LATE=!!(sent&&!f.live&&f.id==="F1"&&!f.old&&!ch);
 return `<h1>On the handheld</h1>${hl?hhTasks(out,f):""}
 <p class="lede">${sent?`What ${who} sees on the handheld, from the moment Sam approved it.`:"Nothing is approved yet, so this is a preview. The buttons work once a task is approved."}</p>
 ${S.findings.includes(f)?`<p class="seef hhf"><a class="link" href="#" onclick="event.preventDefault();go('finding','${f.id}')">See the finding</a></p>`:""}
 ${hl?`<div style="height:1rem"></div>`:out.length>1?`<div class="who" role="group" aria-label="Whose handheld">${out.map(x=>`<button class="btn sm" aria-pressed="${x.id===f.id}" onclick="S.task='${x.id}';render()">${esc(first(x.owner))}, ${esc(x.aisle)}</button>`).join("")}</div>`:`<div style="height:1rem"></div>`}
 <div class="cols floor"><div class="hh" role="region" aria-label="${who}'s handheld"><div class="scr">
  <p class="meta num">From Sam, ${f.sentAt||(dayRun()&&LIVE.clock)||"07:21"}. Due ${esc(f.due)}.</p>
  <h2>${esc(f.sentTitle||taskT(f))}</h2>
  <p class="steps">${esc(f.steps)}</p>
  ${f.old?`<p class="meta">Last seen yesterday at 00:15. Check before you move or book anything.</p>`:""}
  ${ch?`<p class="cb">${ch} stop${ch>1?"s":""} changed since Sam sent this. Nothing was taken off your list.</p>`:""}
  <ul class="list">${list.map(stop).join("")}</ul>
  ${look.length?`<p class="meta" style="margin:.6rem 0 0">The robot could not scan ${look.length>1?"these":"this one"}. Look and tell Sam what is there.</p><ul class="list">${look.map(x=>`<li>${plate(x.loc)}<span>Not seen</span></li>`).join("")}</ul>`:""}
  ${rep==="done"?`<p class="rep ok">You reported: done at 09:40.</p>`:rep?`<p class="rep">You reported: could not do. ${esc(rep)}.</p>`:
   `<button class="btn go" ${sent?"":"disabled"} onclick="fl('done')">I have done this</button><button class="btn" ${sent?"":"disabled"} onclick="fl('ask')">I could not do this</button>${S.askRep?`<div class="ca" style="margin-top:.6rem"><span style="flex-basis:100%">What stopped you?</span>${["Access blocked","Stock not found","Not safe","Needs a second person"].map(r=>`<button class="btn sm" onclick="fl('${r}')">${r}</button>`).join("")}</div>`:""}`}
  <p class="meta" style="margin:.75rem 0 0">Done is your word for it. The next scan checks it separately.</p></div></div>
 <div>
  ${rep==="done"?`<div class="strip ok"><b>Sam sees: reported done at 09:40</b>It stays open until the robot passes again.</div>`:rep?`<div class="strip"><b>Sam sees: could not do, ${esc(rep.toLowerCase())}</b>It goes back to Sam now, not tomorrow.</div>`:""}
  <div class="note"><p class="k">Design note</p>
   <h2>The task carries its evidence</h2>
   <p>A task that says only "book in pallet 00420" asks the floor to trust the office. Here the person gets the same list and photos the approver saw, and can disagree.</p>
   <h2>Two answers, not one</h2>
   <p>"Done" and "could not do" are different facts for the next shift. If the only button is "complete", a blocked aisle and a finished job look the same.</p>
   ${ch?`<h2>The list never changes behind her back</h2>
   <p>When a later record changes a stop, the stop stays where it was and says what changed. She decides whether to skip it or record what she found. A booking and a person's own eyes answer different questions, so both are kept.</p>`:""}</div>
  <button class="btn" style="margin-top:1rem" onclick="go('follow')">Go to tasks</button></div></div>`;
}
function stop(x,i){
 if(!x.chg)return `<li>${plate(x.loc)}<span>${esc(x.what)}</span><em>Photo</em></li>`;
 const a=x.ans;
 return `<li class="chg">${plate(x.loc)}<span>${esc(x.what)}</span><em>Photo</em>
  <div class="ct">${mk("m-ok","Booked in at "+x.chg.t)}<span>The WMS now agrees with the scan.</span></div>
  <div class="ca">${a==="skip"?`<span class="muted">Skipped. You did not see it.</span>`:a==="there"?`<span>You saw it there.</span>`:a==="gone"?`<span><b>You did not find it there.</b> Sam has been told.</span>`
   :x.ask?`<button class="btn sm" onclick="ans(${i},'there')">It is there</button><button class="btn sm" onclick="ans(${i},'gone')">It is not there</button>`
   :`<button class="btn sm" onclick="ans(${i},'skip')">Skip this stop</button><button class="btn sm" onclick="ans(${i},'ask')">Record what I found</button>`}${a?`<button class="link" onclick="ans(${i},null)">Change</button>`:""}</div></li>`}
function ans(i,v){const f=S.findings.find(x=>x.id===S.task),x=f&&f.list&&f.list[i];if(!x)return;
 if(v==="ask")x.ask=true;else{x.ans=v;x.ask=false}
 say(v==="skip"?"Stop skipped":v==="there"?"Recorded: it is there":v==="gone"?"Recorded: it is not there":"");render()}
// Step 21: the handheld page's demo control, "Receiving books in two pallets now", lives in the demo remote (#demo-page in
// src/head.html), under On this page. It shows while the handheld page would have shown it: the task sent, on sample data, the
// first finding, its stops not yet changed. Every drawing of a page says whether it does.
let DEMO_LATE=false;
function demoPageSync(){const d=document.getElementById("demo-page");if(!d)return;const on=DEMO_LATE&&S.view==="floor";if(d.hidden===!on)return;
 if(!on&&d.contains(document.activeElement))document.getElementById("app").focus({preventScroll:true});
 d.hidden=!on;if(typeof window.demoLayout==="function")window.demoLayout()}
function late(){const f=S.findings.find(x=>x.id===S.task);if(!f||!f.list)return;
 f.list.filter(x=>!x.chg&&x.loc.startsWith(f.aisle)).slice(0,2).forEach(x=>x.chg={t:"07:40"});say("Two stops changed since the task was sent");render()}
function fl(k){const l=S.log.find(x=>x.fid===S.task);
 if(k==="done"){if(l)l.rep="done";S.askRep=false;say("Reported done");render()}
 else if(k==="ask"){S.askRep=true;render()}
 else{if(l)l.rep=k;S.askRep=false;say("Reported: could not do, "+k);render()}}

const VL={ok:"Rack matches",bad:"Still there",blind:"Could not scan"};
// Floor and rack movement tasks are verified by what a later pass finds there, not by the rack matching the WMS
const VLK={floor:{ok:"No longer on the floor"},steel:{ok:"Within the limit",bad:"Still past the limit"}};
const vlOf=(l,v)=>(VLK[l.prop]||{})[v]||VL[v];
const OKW={floor:"A later pass no longer finds it on the floor",steel:"A later pass measures it within the limit"};
const multi=l=>l.groups&&l.groups.length>1, tot=l=>l.groups.reduce((a,g)=>a+g[1],0);
function scanLabel(l){const v=l.ver;if(!multi(l))return v?"Scan: "+vlOf(l,v).toLowerCase():"No scan yet";
 const a=l.groups[0][1],b=tot(l)-a;
 if(!v)return l.part?`${a} verified · ${b} awaiting scan`:"No scan yet";
 return v==="ok"?`All ${a+b} verified`:v==="bad"?`${a} verified · ${b} still there`:`${a} verified · ${b} could not be scanned`}
function scanClass(l){return l.ver?"v-"+l.ver:multi(l)&&l.part?"v-part":""}
function nextFor(l){const r=l.rep,v=l.ver;
 if(multi(l)&&l.part){const a=l.groups[0],rest=l.groups.slice(1),b=tot(l)-a[1],ra=rest.map(g=>g[0]).join(" and ");
  if(!v)return `${dayRun()?"Today's":"Tonight's"} route covered ${a[0]} only. ${a[1]} pallets are verified. ${b} in ${ra} have not been looked at, so the task stays open and ${ra} goes first on the next route.${r==="done"?"":r?` The floor reported "${r.toLowerCase()}".`:" Nobody has reported yet."}`;
  if(v==="ok")return r==="done"?`All ${a[1]+b} pallets verified, each by the scan of its own aisle. Closed.`:`All ${a[1]+b} pallets now match${r?`, although the floor reported "${r.toLowerCase()}"`:", but nobody reported doing it"}. Worth one question before closing.`;
  if(v==="bad")return `${a[1]} verified. The ${b} in ${ra} are still not booked in. Only those ${b} go to the top of tomorrow's brief, linked to this decision.`;
  return `${a[1]} verified. The ${b} in ${ra} are unknown, not clear: the robot could not scan them. They move to the front of the next route.`}
 if(!v)return !r?`With the owner. ${dayRun()?"The next scan":"Tonight's scan"} checks it whether or not anyone reports.`:r==="done"?`Reported done. Stays open until the robot passes ${dayRun()?"again":"tonight"}.`:`Back with Sam now: ${r.toLowerCase()}. Reassign it or change the task.`;
 const okw=OKW[l.prop];
 if(v==="ok"&&okw)return r==="done"?okw+". Closed. Nothing more to do.":!r?okw+", but nobody reported doing it. Closed, with a note to ask what changed.":`${okw}, although the floor reported "${r.toLowerCase()}". Worth one question before closing.`;
 if(v==="ok")return r==="done"?"Closed. Nothing more to do.":!r?"The rack now matches, but nobody reported doing it. Closed, with a note to ask what changed.":`The rack matches although the floor reported "${r.toLowerCase()}". Worth one question before closing.`;
 if(v==="bad"&&l.prop==="steel")return r==="done"?"Reported done, but a later pass still measures it past the limit. Top of tomorrow's brief, linked to this decision, so the next shift sees what was tried.":"Not done and still past the limit. Top of tomorrow's brief.";
 if(v==="bad")return r==="done"?"Reported done, but the scan still shows it. Top of tomorrow's brief, linked to this decision, so the next shift sees what was tried.":"Not done and still there. Top of tomorrow's brief.";
 return `Unknown, not clear. The location moves to the front of ${dayRun()?"the next":"tonight's"} route and the task stays open.`;}
// What Tasks says about a task: one state, as a shape and a word. The brief's building rows read it too.
// The one state a task is in, as its mark in the list shows it: needs you again first, then verified, then could not be
// checked, and otherwise waiting for a scan (with the owner, reported done or partly verified). The brief's Tasks group
// and the row on Tasks count these, so the four always add up to every task.
const tState=l=>needsYou(l)?"again":l.ver==="ok"?"ok":l.ver==="blind"?"blind":"wait";
const taskState=l=>needsYou(l)?mk("m-bad","Needs you again"):l.ver==="ok"?mk("m-ok","Verified by scan"):l.ver==="blind"?mk("m-unk","Could not be scanned"):multi(l)&&l.part?mk("m-wait","Partly verified"):l.rep==="done"?mk("m-wait","Reported done, not verified yet"):mk("m-wait","With the owner");
const tfSet=k=>({sc:S.sc,k,set:new Set(S.log.filter(l=>tState(l)===k))});
function tfOpen(k){TF=Object.assign(tfSet(k),{arm:true});go("follow")}
// A tile filters; pressing the pressed tile, or "Show all N", lets go and shows every task again
function tfPick(k){TF=TF&&TF.k===k?null:tfSet(k);render();const b=document.getElementById("tsel-"+k);if(b)b.focus({preventScroll:true});
 const n=TF?S.log.filter(l=>TF.set.has(l)).length:S.log.length;say(TF?`Showing ${plural(n,"task")}: ${TSL[k](n)}`:`Showing all ${plural(n,"task")}`)}
function tfAll(){const k=TF&&TF.k;TF=null;render();const b=k&&document.getElementById("tsel-"+k);if(b)b.focus({preventScroll:true});say(`Showing all ${plural(S.log.length,"task")}`)}
// The four states, with the mark their tasks carry in the list
const TSL={wait:()=>"waiting for a scan",again:n=>n===1?"needs you again":"need you again",blind:()=>"could not be checked",ok:()=>"verified by scan"};
function follow(){
 const stateOf=taskState;if(TF&&TF.sc!==S.sc)TF=null;const shown=S.log.map((l,i)=>[l,i]).filter(([l])=>!TF||TF.set.has(l));
 // The panel, built like the one on All findings: its title is every task, open or closed today; under it two named
 // groups of tiles, Open (waiting for a scan, needs you again, could not be checked) and Closed (verified by scan).
 const sel=TF?TF.k:"",cnt=k=>S.log.filter(l=>tState(l)===k).length,nOk=cnt("ok"),all=S.log.length;
 const tile=(k,c)=>{const n=cnt(k);return `<button class="bbtn" id="tsel-${k}" aria-pressed="${sel===k}" onclick="tfPick('${k}')"><b class="num tn-${k}">${n}</b><span><span class="mark ${c}" aria-hidden="true"><i></i></span>${TSL[k](n)}</span></button>`};
 return `<h1>Tasks</h1>
 <p class="lede">Every task that is still open, and the ones a scan closed today. Two facts are kept apart for each one: what the floor reported, and what the robot saw afterwards.</p>
 <div class="panel tally btop lgtop" style="margin-bottom:.5rem"><div class="bcov"><p class="bcovh"><b class="num">${all}</b> <span>${all===1?"task":"tasks"}, open or closed today</span></p>${TF?`<button class="link bcovl" onclick="tfAll()">Show all ${all}</button>`:""}</div>
  <div class="bgroups"><div class="bgset"><span class="bglab" id="tsgOpen">Open</span><div class="bgrp" role="group" aria-labelledby="tsgOpen">${tile("wait","m-wait")}${tile("again","m-bad")}${tile("blind","m-unk")}</div></div>
   <div class="bgset lgcl"><span class="bglab" id="tsgClosed">Closed</span><div class="bgrp" role="group" aria-labelledby="tsgClosed">${tile("ok","m-ok")}</div></div></div></div>
 <p class="hint" style="margin:0 0 1rem">The floor reported ${S.log.filter(l=>l.rep==="done").length} of the ${S.log.length} done. A later scan has verified ${nOk}. The two are counted separately. A task that a scan has verified stays here until the end of the day. After that it is kept in the logbook, with its finding. <button class="link" onclick="lgShow({per:30,what:'fixed'})">See closed tasks</button></p>
 <div class="panel">${TF&&!shown.length?`<p class="tfnone">No task is in this state.</p>`:`<ol class="tracks">${shown.map(([l,i])=>{const r=l.rep,v=l.ver;
  const f0=l.fid&&S.findings.find(x=>x.id===l.fid),sl=f0?sinceLine(f0):"";
  return `<li data-ti="${i}"><div><div class="tt">${esc(l.title)}</div><div class="sub">${stateOf(l)}${l.where.split(" and ").map(plate).join(" and ")}<span>Approved by ${esc(l.by)}, ${esc(l.when)}. Owner: ${esc(l.owner)}.</span></div>
   <div class="nx"><b>Fixed means</b> ${esc(l.fixed)}<br><b>Next</b> ${esc(nextFor(l))}${sl?`<br><b>Since it was sent</b> ${esc(sl)}`:""}${l.leftOff&&l.leftOff.length?`<br><b>Left off</b> ${esc(l.by)} left ${andJoin(l.leftOff.map(plate))} off this task. If ${l.leftOff.length>1?"they still do":"it still does"} not match ${dayRun()?"at the next scan":"tonight"}, ${l.leftOff.length>1?"they are":"it is"} back on ${dayRun()?"the next":"tomorrow's"} brief.`:""}</div>${f0?`<p class="seef"><a class="link" href="#" onclick="event.preventDefault();go('finding','${f0.id}')">See the finding</a></p>`:""}</div>
   <div><div class="rail3"><div class="on"><div class="nd"></div>Approved</div>
    <div class="${r==="done"?"on":r?"v-could":""}"><div class="nd"></div>${r==="done"?"Floor: done":r?"Floor: could not":"No report yet"}</div>
    <div class="${scanClass(l)}"><div class="nd"></div>${scanLabel(l)}</div></div>
   ${!v?`<div style="text-align:center;margin-top:.75rem"><button class="btn sm" onclick="scan(${i})">${multi(l)?(l.part?`Run the ${l.groups.slice(1).map(g=>g[0]).join(" and ")} scan`:`${runScan()} (${l.groups[0][0]} only)`):runScan()}</button></div>`:""}</div></li>`}).join("")}</ol>`}</div>
 <div class="note" style="margin-top:1.25rem"><p class="k">Design note</p><h2>Someone saying done is not the same as the rack being right</h2>
 <p>"${runScan()}" steps through the three verdicts. It never changes what the floor reported. A task is verified pallet by pallet, so a scan that covers only one of its aisles verifies only part of it.</p></div>`;
}
const cyc=["ok","bad","blind"];let ci=0;
function scan(i){const l=S.log[i];if(multi(l)&&!l.part){l.part=true;say(scanLabel(l));render();return}
 l.ver=cyc[ci++%3];say("Scan verdict: "+scanLabel(l));render()}

// ---------- Live from the simulator ----------
// Offered only when the page is opened through the local bridge (relay.py).
const LOCAL=location.protocol.startsWith("http")&&(/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)||/[?&]live\b/.test(location.search));
const freshLive=()=>({prop:{signal:[],floor:[],steel:[],seq:0},connected:false,clock:null,start:null,online:true,offSince:null,backAt:null,offs:[],wms0:{},booked:{},scans:{},blocked:{},puts:{},n:0,general:false,lay:null,rb:{},jobs:{}});
let LIVE=freshLive(),ES=null,RT=null;
// A run outside the night: a live run whose first clock after reset is at 08:00 or later. A run never crosses midnight.
// The night counts its hours after 22:00. A run outside the night counts them after 00:00, and a time later than the
// live clock is yesterday's. tmRun leaves that last rule out, so that events are put in order as they arrive.
const dOf=t=>{const [h,m]=String(t).split(":").map(Number);return h+m/60};
const dayRun=()=>S.sc==="live"&&LIVE.start!=null&&dOf(LIVE.start)>=8;
const tmRun=t=>dayRun()?dOf(t):hOf(t);
const tm=t=>dayRun()&&LIVE.clock&&dOf(t)>dOf(LIVE.clock)?dOf(t)-24:tmRun(t);
const later=(a,b)=>!a?b:!b?a:tmRun(b)>tmRun(a)?b:a;
const LC={flag:"flag",cleared:"cleared",empty:"empty",match:"",unscan:"unscan",pending:"pending",blocked:"blocked"};
const LAB={cleared:", matches now",empty:", empty as expected",match:"",unscan:", not scanned yet",pending:", no data yet",blocked:", could not scan"};
// A run outside the night speaks of the time of day, not of the night shift
const greeting=()=>{const h=dOf(LIVE.clock||LIVE.start);return h<12?"morning":h<18?"afternoon":"evening"};
// The brief is named by the greeting on it: Morning, Afternoon or Evening brief. The menu and the breadcrumb use it.
const briefName=()=>cap(dayRun()?greeting():"morning")+" brief";
const runScan=()=>dayRun()?"Run the next scan":"Run tonight's scan";
// The task's owner, due time and second step: only the words the page wrote itself, never what Sam has typed, and
// never once the task has gone out. The night's words come back if a run is followed by a night.
const DAYW=[["owner","Priya, receiving lead (nights)","Priya, receiving lead"],["due","14:00 today","by the end of the shift"],
 ["steps","2. Agree with the night team that put-away starts only after booking in.","2. Agree with the team on shift that put-away starts only after booking in."]];
function dayWords(F){if(F.status==="wait")return;const d=dayRun();if(!d&&!F.dayw)return; // in the night, nothing at all
 DAYW.forEach(([k,n,w])=>{const from=d?n:w,to=d?w:n;if(k==="steps"){if(F.steps.includes(from))F.steps=F.steps.replace(from,to)}else if(F[k]===from)F[k]=to});F.dayw=d}
function liveReset(){S.findings=base();S.log=S.log.filter(l=>!l.fresh);S.cell=null;S.task=null;S.pulsed=false}
function applyEvent(e){LIVE.n++;
 switch(e.type){
  case "layout":LIVE.lay=e;LIVE.general=isGeneral(e);break;
  case "job":if(LIVE.general)jobEvent(e);LIVE.clock=later(LIVE.clock,e.t);break;
  case "reset":LIVE=Object.assign(freshLive(),{connected:LIVE.connected});if(!e.replay)liveReset();break;
  case "clock":if(LIVE.start==null)LIVE.start=e.t;LIVE.clock=later(LIVE.clock,e.t);break;
  case "wms":LIVE.wms0[e.loc]=e.label==null?null:String(e.label);break;
  case "putaway":LIVE.puts[e.loc]={label:String(e.label),t:e.t};break;
  case "booked":LIVE.booked[e.loc]={label:String(e.label),t:e.t};LIVE.clock=later(LIVE.clock,e.t);break;
  case "robot":
   if(LIVE.general){robotEvent(e);LIVE.clock=later(LIVE.clock,e.t);break}
   if(e.state==="offline"&&LIVE.online){LIVE.online=false;LIVE.offSince=e.t;LIVE.offs.push({from:e.t,to:null,zone:e.zone||null})}
   else if(e.state==="online"&&!LIVE.online){LIVE.online=true;LIVE.backAt=e.t;const o=LIVE.offs[LIVE.offs.length-1];if(o&&!o.to)o.to=e.t}
   LIVE.clock=later(LIVE.clock,e.t);break;
  case "scan":if(LIVE.general){scanEvent(e);break}LIVE.scans[e.loc]={saw:e.saw,label:e.label==null?null:String(e.label),t:e.t,recv:e.recv||e.t};LIVE.clock=later(LIVE.clock,e.recv||e.t);break;
  case "blocked":LIVE.blocked[e.loc]={t:e.t,reason:e.reason||"Could not reach it"};break;
  case "signal":case "floor":case "steel":propEvent(e);break;
 }}
function wmsAt(loc,t){const b=LIVE.booked[loc];if(b&&t&&tm(b.t)<=tm(t))return b.label;return LIVE.wms0[loc]==null?null:LIVE.wms0[loc]}
function aislePending(a){if(LIVE.general)return aislePendingG(a);if(LIVE.online)return false;const z=(LIVE.offs[LIVE.offs.length-1]||{}).zone;return (!z||z===a)&&!Object.keys(LIVE.scans).some(k=>k.startsWith(a))}
function cellState(loc){
 if(LIVE.general)return cellStateG(loc);
 if(LIVE.blocked[loc])return "blocked";
 const s=LIVE.scans[loc];if(!s)return aislePending(LIVE.general?aisleOf(loc):loc.slice(0,4))?"pending":"unscan";
 const was=wmsAt(loc,s.t),now=wmsAt(loc,LIVE.clock||s.t);
 if(s.saw==="pallet"){if(was===s.label)return "match";return now===s.label?"cleared":"flag"}
 return was==null?"empty":now==null?"cleared":"flag";
}
function syncLive(){
 if(LIVE.general)return syncLiveG();
 const F=S.findings.find(f=>f.id==="F1");if(!F)return;
 F.live=true;dayWords(F);
 if(F.status==="wait"){ // a task already sent keeps the list it was sent with, and gains what changed since
  (F.list||[]).forEach(x=>{const bk=LIVE.booked[x.loc];if(bk&&!x.chg&&x.what==="Pallet "+bk.label)x.chg={t:bk.t}});return}
 const A="B-14",cells={},recs=[],other=[],unseen=[];
 LV.forEach(l=>{for(let b=1;b<=10;b++){const loc=code(A,b,l),st=cellState(loc);cells[b+l]=st;
  if(st==="flag"||st==="cleared"||st==="blocked"){const bl=LIVE.blocked[loc],s=st==="blocked"?{t:bl.t}:LIVE.scans[loc],bk=LIVE.booked[loc],p=LIVE.puts[loc];
   const was=wmsAt(loc,s.t),now=wmsAt(loc,LIVE.clock||s.t);
   if(st==="blocked")unseen.push({loc,reason:bl.reason});
   recs.push({b,l,state:st,label:s.label||"",t:s.t,recv:s.recv,put:p&&p.t,
    saw:st==="blocked"?"Could not scan":s.saw==="pallet"?"Pallet "+s.label:"Empty",
    says:st==="cleared"&&bk?"Booked in at "+bk.t:st==="blocked"?(now==null?"Empty":"Pallet "+now):was==null?"Empty":"Pallet "+was,
    extra:st==="blocked"?bl.reason:p?"Put away at "+p.t:"Put-away time not known"})}}});
 for(let b=1;b<=10;b++)LV.forEach(l=>{const loc=code("B-12",b,l),st=cellState(loc);
  if(st==="flag"){const s=LIVE.scans[loc];other.push({loc,label:s.label})}
  else if(st==="blocked")unseen.push({loc,reason:LIVE.blocked[loc].reason})});
 const sc=Object.keys(LIVE.scans).filter(k=>k.startsWith(A)).map(k=>LIVE.scans[k]);
 const cl=recs.filter(r=>r.state==="cleared").length,flags=recs.filter(r=>r.state==="flag").length+other.length,u=unseen.length;
 const pending=Object.values(cells).every(c=>c==="pending");
 Object.assign(F,{cells,recs,other,unseen,nflag:flags,empties:[],cleared:cl,pending,
  scanT:sc.length?sc.map(s=>s.t).reduce((x,y)=>tm(y)<tm(x)?y:x):null});
 const lateScans=sc.filter(s=>(tm(s.recv)-tm(s.t))*60>=5);
 F.late=lateScans.length>0;F.nlate=lateScans.length;
 F.recvT=F.late?lateScans.map(s=>s.recv).reduce((x,y)=>tm(y)>tm(x)?y:x):null;
 F.bookT=recs.filter(r=>r.state==="cleared").map(r=>(LIVE.booked[code(A,r.b,r.l)]||{}).t).filter(Boolean).sort((x,y)=>tm(x)-tm(y))[0]||null;
 // A blocked view must never make the morning look lighter: what could not be scanned is counted in the headline.
 F.hidden=!pending&&!flags&&!u;
 const us=n=>`location${n>1?"s":""} could not be scanned`;
 F.title=pending?`No data from aisle 14 yet. Last heard from the robot at ${LIVE.offSince}.`
  :cl?`${W[cl]||cl} pallet${cl>1?"s":""} now match${cl>1?"":"es"}.${flags?` ${W[flags]||flags} still need${flags>1?"":"s"} checking.`:""}${u?` ${W[u]||u} ${us(u)}.`:""}`
  :flags?`${flags} pallet${flags>1?"s were":" was"} scanned in locations the WMS lists as empty${u?`. ${u} ${us(u)}.`:""}`
  :`${u} ${us(u)}`;
 {const k=recs.filter(r=>r.state!=="blocked").length,tot=k+other.length;
  F.liveCause=flags||cl?`Possible cause: ${dayRun()?"":"night-shift "}put-away is running ahead of booking in. ${k} of the ${tot} are in aisle 14. If that is right, moving the pallets would not fix it.`
   :"Everything the robot saw matches the WMS. What is in the location it could not scan is not known."}
 F.cost=pending?`Aisle 14 unknown since ${LIVE.offSince}`:[flags?`${flags} pallet${flags>1?"s":""} not booked in`:"",u?`${u} location${u>1?"s":""} not known`:""].filter(Boolean).join(", ");
}
// ---------- Beyond the demo: any layout of aisles, up to four robots, jobs ----------
// Used only when the simulator's layout event is not the demo's (B-12 and B-14, 10 bays, levels A to E)
// or lists robots and jobs. With the demo, none of this runs.
function isGeneral(e){const a=e.aisles||[];
 return !!(e.jobs||e.robots)||a.length!==2||a[0].id!=="B-12"||a[1].id!=="B-14"||a.some(x=>+x.bays!==10||x.levels!=="ABCDE"||x.row!=null)}
function aisleOf(loc){return LIVE.general?String(loc).replace(/-\d+-[A-Z]$/,""):String(loc).slice(0,4)}
const num=a=>String(a).split("-").pop();
const wn=n=>W[n]||n;
const robotNames=()=>(LIVE.lay&&LIVE.lay.robots)||["R1"];
const multiBots=()=>LIVE.general&&robotNames().length>1;
const whoBot=n=>multiBots()&&n?n:"the robot";
const robotLabel=r=>multiBots()&&r.robot?r.robot:"Robot";
const rackBays=f=>f.live&&LIVE.general&&f.bays?f.bays:10;
const rackLevels=f=>f.live&&LIVE.general&&f.levels?f.levels:LV;
function livePlates(g){if(!LIVE.general||g.length<=2)return g.map(x=>plate(x[0])).join("");
 return g.slice(0,2).map(x=>plate(x[0])).join("")+`<span class="more">and ${g.length-2} more aisle${g.length-2>1?"s":""}</span>`}
function liveTotal(){if(!LIVE.general||!LIVE.lay)return 100;return (LIVE.lay.aisles||[]).reduce((n,a)=>n+a.bays*String(a.levels).length,0)}
function otherWhere(f){if(!(f.live&&LIVE.general))return "aisle B-12";
 const ids=[];f.other.forEach(o=>{const a=aisleOf(o.loc);if(!ids.includes(a))ids.push(a)});
 return ids.length>1?"aisles "+andJoin(ids):"aisle "+ids[0]}
function robotEvent(e){const n=e.robot||"R1",r=LIVE.rb[n]||(LIVE.rb[n]={online:true,offSince:null,backAt:null,offs:[]});
 if(e.state==="offline"&&r.online){r.online=false;r.offSince=e.t;const o={from:e.t,to:null,zone:e.zone||null,robot:n};r.offs.push(o);LIVE.offs.push(o)}
 else if(e.state==="online"&&!r.online){r.online=true;r.backAt=e.t;const o=r.offs[r.offs.length-1];if(o&&!o.to)o.to=e.t;LIVE.backAt=e.t}
 const off=Object.values(LIVE.rb).filter(x=>!x.online);
 LIVE.online=!off.length;
 if(off.length)LIVE.offSince=off.map(x=>x.offSince).reduce((a,b)=>tmRun(b)<tmRun(a)?b:a)}
function jobEvent(e){const j=LIVE.jobs[e.job]||(LIVE.jobs[e.job]={});j[e.state]=e.t;j.robot=e.robot}
function offlineIn(a){const hit=Object.entries(LIVE.rb).find(([,x])=>!x.online&&(x.offs[x.offs.length-1]||{}).zone===a);return hit?hit[0]:null}
function scanEvent(e){const o=LIVE.scans[e.loc];
 // With several robots a location can be seen twice, and held data can arrive late: the latest sighting wins.
 if(!o||tmRun(e.t)>=tmRun(o.t))LIVE.scans[e.loc]={saw:e.saw,label:e.label==null?null:String(e.label),t:e.t,recv:e.recv||e.t,robot:e.robot||"R1",job:e.job||null};
 LIVE.clock=later(LIVE.clock,e.recv||e.t)}
function cellStateG(loc){
 const bl=LIVE.blocked[loc],s=LIVE.scans[loc];
 if(bl&&(!s||tm(bl.t)>=tm(s.t)))return "blocked";
 if(!s)return aislePendingG(aisleOf(loc))?"pending":"unscan";
 const was=wmsAt(loc,s.t),now=wmsAt(loc,LIVE.clock||s.t);
 if(s.saw==="pallet"){if(was===s.label)return "match";return now===s.label?"cleared":"flag"}
 return was==null?"empty":now==null?"cleared":"flag";
}
function aislePendingG(a){
 return Object.values(LIVE.rb).some(r=>{if(r.online)return false;const z=(r.offs[r.offs.length-1]||{}).zone;return !z||z===a})
  &&!Object.keys(LIVE.scans).some(k=>aisleOf(k)===a)}
function syncLiveG(){
 const F=S.findings.find(f=>f.id==="F1");if(!F)return;
 F.live=true;dayWords(F);
 if(F.status==="wait"){ // a task already sent keeps the list it was sent with, and gains what changed since
  (F.list||[]).forEach(x=>{const bk=LIVE.booked[x.loc];if(bk&&!x.chg&&x.what==="Pallet "+bk.label)x.chg={t:bk.t}});return}
 const AS=(LIVE.lay&&LIVE.lay.aisles)||[];if(!AS.length)return;
 const lvOf=a=>String(a.levels).split("").reverse();
 const score=a=>{let n=0;for(let b=1;b<=a.bays;b++)lvOf(a).forEach(l=>{const st=cellState(code(a.id,b,l));if(st==="flag"||st==="cleared"||st==="blocked")n++});return n};
 // The aisle shown: one a robot went quiet in, until its data arrives; otherwise the one with the most to look at
 let A=AS.find(a=>offlineIn(a.id)&&aislePendingG(a.id));
 if(!A){let best=-1;AS.forEach(a=>{const n=score(a);if(n>best){best=n;A=a}});
  if(best<=0){const o=LIVE.offs[LIVE.offs.length-1];A=(o&&AS.find(a=>a.id===o.zone))||AS[AS.length-1]}}
 const id=A.id,LVA=lvOf(A),cells={},recs=[],other=[],unseen=[];
 LVA.forEach(l=>{for(let b=1;b<=A.bays;b++){const loc=code(id,b,l),st=cellState(loc);cells[b+l]=st;
  if(st==="flag"||st==="cleared"||st==="blocked"){const bl=LIVE.blocked[loc],s=st==="blocked"?{t:bl.t}:LIVE.scans[loc],bk=LIVE.booked[loc],p=LIVE.puts[loc];
   const was=wmsAt(loc,s.t),now=wmsAt(loc,LIVE.clock||s.t);
   if(st==="blocked")unseen.push({loc,reason:bl.reason});
   recs.push({b,l,state:st,label:s.label||"",t:s.t,recv:s.recv,put:p&&p.t,robot:s.robot,
    saw:st==="blocked"?"Could not scan":s.saw==="pallet"?"Pallet "+s.label:"Empty",
    says:st==="cleared"&&bk?"Booked in at "+bk.t:st==="blocked"?(now==null?"Empty":"Pallet "+now):was==null?"Empty":"Pallet "+was,
    extra:st==="blocked"?bl.reason:p?"Put away at "+p.t:"Put-away time not known"})}}});
 AS.forEach(a=>{if(a.id===id)return;for(let b=1;b<=a.bays;b++)lvOf(a).forEach(l=>{const loc=code(a.id,b,l),st=cellState(loc);
  if(st==="flag"){const s=LIVE.scans[loc];other.push({loc,label:s.label})}
  else if(st==="blocked")unseen.push({loc,reason:LIVE.blocked[loc].reason})})});
 const sc=Object.keys(LIVE.scans).filter(k=>aisleOf(k)===id).map(k=>LIVE.scans[k]);
 const cl=recs.filter(r=>r.state==="cleared").length,flags=recs.filter(r=>r.state==="flag").length+other.length,u=unseen.length;
 const pending=Object.values(cells).every(c=>c==="pending");
 Object.assign(F,{aisle:id,where:"Zone B, aisle "+num(id),bays:A.bays,levels:LVA,cells,recs,other,unseen,nflag:flags,empties:[],cleared:cl,pending,
  scanT:sc.length?sc.map(s=>s.t).reduce((x,y)=>tm(y)<tm(x)?y:x):null});
 const lateScans=sc.filter(s=>(tm(s.recv)-tm(s.t))*60>=5);
 F.late=lateScans.length>0;F.nlate=lateScans.length;
 F.recvT=F.late?lateScans.map(s=>s.recv).reduce((x,y)=>tm(y)>tm(x)?y:x):null;
 F.lateBot=F.late?(lateScans.find(s=>s.recv===F.recvT)||{}).robot:null;
 F.bookT=recs.filter(r=>r.state==="cleared").map(r=>(LIVE.booked[code(id,r.b,r.l)]||{}).t).filter(Boolean).sort((x,y)=>tm(x)-tm(y))[0]||null;
 // A blocked view must never make the morning look lighter: what could not be scanned is counted in the headline.
 F.hidden=!pending&&!flags&&!u;
 const quiet=offlineIn(id);
 F.quietBot=quiet;F.quietSince=quiet?LIVE.rb[quiet].offSince:LIVE.offSince;
 const us=n=>`location${n>1?"s":""} could not be scanned`;
 F.title=pending?`No data from aisle ${num(id)} yet. Last heard from ${whoBot(quiet)} at ${F.quietSince}.`
  :cl?`${wn(cl)} pallet${cl>1?"s":""} now match${cl>1?"":"es"}.${flags?` ${wn(flags)} still need${flags>1?"":"s"} checking.`:""}${u?` ${wn(u)} ${us(u)}.`:""}`
  :flags?`${flags} pallet${flags>1?"s were":" was"} scanned in locations the WMS lists as empty${u?`. ${u} ${us(u)}.`:""}`
  :`${u} ${us(u)}`;
 {const k=recs.filter(r=>r.state!=="blocked").length,tot=k+other.length;
  F.liveCause=flags||cl?`Possible cause: ${dayRun()?"":"night-shift "}put-away is running ahead of booking in. ${k} of the ${tot} are in aisle ${num(id)}. If that is right, moving the pallets would not fix it.`
   :multiBots()?"Everything the robots saw matches the WMS. What is in the locations they could not scan is not known."
   :"Everything the robot saw matches the WMS. What is in the location it could not scan is not known."}
 F.cost=pending?`Aisle ${num(id)} unknown since ${F.quietSince}`:[flags?`${flags} pallet${flags>1?"s":""} not booked in`:"",u?`${u} location${u>1?"s":""} not known`:""].filter(Boolean).join(", ");
}
function pendingCause(f){return `Possible cause: ${whoBot(f.quietBot)} is in a part of Zone B with no signal. If so, it is keeping what it sees and will send it when it reconnects.`}
function liveLedeG(){
 if(!LIVE.clock)return "Waiting for the simulator to start.";
 const names=robotNames(),off=names.filter(n=>LIVE.rb[n]&&!LIVE.rb[n].online);
 if(!multiBots())return off.length?`Nothing has been heard from the robot since ${LIVE.offSince}.`:LIVE.backAt?`The robot's data for Zone B arrived at ${LIVE.backAt}.`:"The robot is on its route.";
 const all=((LIVE.lay&&LIVE.lay.jobs)||[]).length,done=Object.values(LIVE.jobs).filter(j=>j.done).length;
 const jt=all?` ${done} of ${all} job${all>1?"s":""} done.`:"";
 return off.length?`Nothing has been heard from ${andJoin(off.map(n=>`${n} since ${LIVE.rb[n].offSince}`))}.${jt}`:`All ${names.length} robots are reporting.${jt}`;
}
function liveStripsG(){const F=S.findings.find(f=>f.id==="F1"),bl=Object.keys(LIVE.blocked).filter(k=>cellState(k)==="blocked").length;
 return (!LIVE.connected?`<div class="strip"><b>Not connected to the simulator</b>Start the bridge with python3 relay.py and open this page from it.</div>`:"")
 +(F&&F.live&&F.pending?`<div class="strip"><b>Aisle ${num(F.aisle)} is unknown, not clear</b>Nothing has been heard from ${whoBot(F.quietBot)} since ${F.quietSince}. If it is still scanning, what it sees stays on the robot until it reconnects.</div>`:"")
 +(bl?`<div class="strip"><b>${bl} location${bl>1?"s":""} could not be scanned</b>They are unknown, not clear, and go first on the next route.</div>`:"");}
function liveStatusG(el){
 el.innerHTML=`<b>${LIVE.connected?"Simulator connected":"Simulator not connected"}</b>Site time ${LIVE.clock||"not started"}<br>`
  +(multiBots()?robotNames().map(n=>{const r=LIVE.rb[n];return r&&!r.online?`${n}: last heard at ${r.offSince}`:`${n}: reporting`}).join("<br>")
   :LIVE.online?"Robot reporting":"Last heard from the robot at "+LIVE.offSince)}
function liveJobs(){const jobs=(LIVE.lay&&LIVE.lay.jobs)||[],names=robotNames();
 if(!jobs.length&&names.length<2)return "";
 const state=j=>{const s=LIVE.jobs[j.id]||{};
  return s.done?mk("m-ok","Done at "+s.done):s.started?mk("m-wait","Under way since "+s.started):s.waiting?mk("m-rec",`Waiting for ${j.robot} since ${s.waiting}`)
   :tm(j.start)>=tm("08:00")?mk("m-unk",`Starts at ${j.start}, after the run ends at 08:00`):mk("m-unk","Starts at "+j.start)};
 const what=j=>{const a=(j.aisles||[]).filter((x,i,l)=>l.indexOf(x)===i).map(plate);
  return j.kind==="route"?(a.length?"Route past "+andJoin(a):"Route"):"Scan "+andJoin(a)};
 const bots=names.map(n=>{const r=LIVE.rb[n];return `<li><b>${n}</b>${r&&!r.online?mk("m-unk","No signal since "+r.offSince):mk("m-ok","Reporting")}</li>`}).join("");
 return `<section class="panel jobs" aria-label="Robots and jobs"><h2>Robots and jobs</h2>
 ${jobs.length?`<ol class="joblist">${jobs.map(j=>`<li><span class="num jid">${esc(j.id)}</span><span><b>${esc(j.robot)}</b>, from <span class="num">${esc(j.start)}</span>. ${what(j)}</span><span>${state(j)}</span></li>`).join("")}</ol>`:""}
 <ul class="botlist">${bots}</ul></section>`;
}
function liveNoTaskG(f){const u=(f.unseen||[]).length;return `<aside class="panel task" aria-label="Proposed task"><p class="meta">Proposed task</p><h2>No task yet</h2>
 <p>${f.pending?`${multiBots()&&f.quietBot?f.quietBot+"'s":"The robot's"} data for aisle ${num(f.aisle)} has not arrived. A task drafted now could send someone to check pallets that are already fine.`
  :u?`No pallets need booking in. ${andJoin(f.unseen.map(x=>plate(x.loc)))} could not be scanned. ${u>1?"They are":"It is"} unknown, not clear, and ${u>1?"go":"goes"} first on ${dayRun()?"the next":"tonight's"} route.`
  :`Nothing ${multiBots()?"the robots":"the robot"} reported needs a person right now.`}</p>
 ${f.pending?`<p class="muted" style="margin:0">It is drafted as soon as the data arrives.</p>`:""}</aside>`}
// The line on Findings. The night runs from 22:00 to 08:00 under its band. A run outside the night runs from the full
// hour at or before its start to the full hour after the live clock, marked every hour up to six hours and every two
// hours beyond, with no band: the caption about put-aways stays only when a put-away falls on the line.
function tlAxis(){
 if(!dayRun())return {X:h=>+(h/10*82).toFixed(2),from:"22:00 to 08:00",day:false};
 const a=Math.floor(dOf(LIVE.start)),b=Math.floor(dOf(LIVE.clock||LIVE.start))+1,d=b-a,hs=[];
 for(let h=a;h<=b;h+=d<=6?1:2)hs.push(h);
 return {X:h=>+((h-a)/d*82).toFixed(2),from:`${pad(a)}:00 to ${pad(b%24)}:00`,day:true,a,b,hs}}
function liveTimelineG(f){
 const ax=tlAxis(),X=ax.X,now=LIVE.clock||"22:00",evs=[],n14=num(f.aisle),many=multiBots();let title,verdict;
 const segs=LIVE.offs.map(o=>{const a=X(tm(o.from)),b=X(tm(o.to||now));return `<div class="nosig" style="left:${a}%;width:${Math.max(.6,b-a)}%"></div>`}).join("");
 if(f.pending){
  evs.push([X(tm(f.quietSince)),f.quietSince,`Last heard from ${whoBot(f.quietBot)}`,"up","r","navy"]);
  if(tm(now)-tm(f.quietSince)>.25)evs.push([X(tm(now)),now,`Now: no data from aisle ${n14}`,"up","l","amber"]);
  title=`Why aisle ${n14} has no data`;
  verdict=`${many&&f.quietBot?f.quietBot:"The robot"} may already have scanned this aisle. If it has no signal, it keeps what it sees and sends it when it reconnects. Until then, aisle ${n14} is unknown, not clear.`;
 }else if(!f.scanT){title="Between the scan and the WMS read";verdict=`Aisle ${n14} has not been scanned yet ${dayRun()?"today":"tonight"}.`}
 else{
  const k=f.recs.filter(r=>r.state!=="blocked").length,all=allOut(f).length,n=outstanding(f).length;
  evs.push([X(tm(f.scanT)),f.scanT,`${many?"Scan found":"Robot saw"} ${k} unbooked pallet${k===1?"":"s"}`,"up","r","navy"]);
  if(f.late)evs.push([X(tm(f.recvT)),f.recvT,`Data arrived, ${many&&f.lateBot?f.lateBot:"robot"} back in signal`,"up","l","navy"]);
  if(f.cleared&&f.bookT){evs.push([X(tm(f.bookT)),f.bookT,`${wn(f.cleared)} pallet${f.cleared>1?"s":""} booked in`,"down","r","ok",S.pulsed?"":"pulse"]);S.pulsed=true}
  evs.push([X(tm(now)),now,`WMS read: ${all} still listed empty`,f.late?(f.cleared?"down2":"down"):"up",f.late?"r":"l","amber"]);
  title=f.cleared?"Why the count changed":f.late?"Why the data was late":"Between the scan and the WMS read";
  verdict=(f.late?`${many&&f.lateBot?f.lateBot:"The robot"} saw this aisle from ${f.scanT} with no signal, so its ${f.nlate} records arrived at ${f.recvT}. Everything here is dated by when it was seen.`:"")
   +(f.cleared?`${f.late?" ":""}${wn(f.cleared)} pallet${f.cleared>1?"s were":" was"} booked in at ${f.bookT}, after ${many?"the scan":"the robot passed"}, and now match${f.cleared>1?"":"es"}. The task covers ${n===all?`the other ${n}`:`${n} of the other ${all}`}.`
   :f.late?"":`Nothing was booked or moved between ${f.scanT} and ${now}, so the scan still stands.`);
 }
 const puts=Object.values(LIVE.puts).map(p=>p.t),on=ax.day?puts.filter(p=>tm(p)>=ax.a&&tm(p)<=ax.b):puts;
 const cls=evs.some(e=>e[3]==="down2")?" tall":evs.some(e=>e[3]==="down")?"":" nodown";
 const who=many?"a robot":"the robot";
 const label="Timeline from "+ax.from+". "+evs.map(e=>e[1]+", "+e[2]).join(". ")+(LIVE.offs.length?`. Hatched: nothing was heard from ${who}.`:".");
 return `<section class="panel tl"><h2>${title}</h2>
 <div class="axis${cls}" role="img" aria-label="${esc(label)}">
  ${ax.day?(on.length?`<div class="band" style="left:0;width:0"><span>Each faint mark is a put-away.</span></div>`:""):`<div class="band" style="left:0;width:${X(8)}%"><span>Night shift${puts.length?". Each faint mark is a put-away.":""}</span></div>`}
  <div class="line"></div>${segs}
  ${on.map(p=>`<div class="tick" style="left:${X(tm(p))}%"></div>`).join("")}
  ${ax.day?ax.hs.map((h,i)=>`<div class="hr num${i?"":" first"}" style="left:${X(h)}%">${pad(h%24)}:00</div>`).join(""):[0,2,4,6,8,10].map(h=>`<div class="hr num${h?"":" first"}" style="left:${X(h)}%">${pad((22+h)%24)}:00</div>`).join("")}
  ${evs.map(e=>ev(...e)).join("")}</div>
 <ol class="evlist">${evs.map(e=>`<li class="${e[5]}"><b class="num">${e[1]}</b> ${esc(e[2])}</li>`).join("")}</ol>
 <p class="verdict">${verdict}</p>
 ${LIVE.offs.length?`<p class="meta" style="margin:.3rem 0 0">The hatched stretch on the line is when nothing was heard from ${who}.</p>`:""}</section>`;
}
function liveLede(){if(LIVE.general)return liveLedeG();return !LIVE.clock?"Waiting for the simulator to start.":!LIVE.online?`Nothing has been heard from the robot since ${LIVE.offSince}.`:LIVE.backAt?`The robot's data for Zone B arrived at ${LIVE.backAt}.`:"The robot is on its route."}
function liveWhen(f){if(LIVE.general)return f.pending?"No data yet":!f.scanT?`Aisle ${num(f.aisle)} not scanned yet`:"Scanned "+f.scanT+(f.late?", arrived "+f.recvT:"");return f.pending?"No data yet":!f.scanT?"Aisle 14 not scanned yet":"Scanned "+f.scanT+(f.late?", arrived "+f.recvT:"")}
function liveStrips(){if(LIVE.general)return liveStripsG();const F=S.findings.find(f=>f.id==="F1"),bl=Object.keys(LIVE.blocked).length;
 return (!LIVE.connected?`<div class="strip"><b>Not connected to the simulator</b>Start the bridge with python3 relay.py and open this page from it.</div>`:"")
 +(F&&F.live&&F.pending?`<div class="strip"><b>Aisle 14 is unknown, not clear</b>Nothing has been heard from the robot since ${LIVE.offSince}. If it is still scanning, what it sees stays on the robot until it reconnects.</div>`:"")
 +(bl?`<div class="strip"><b>${bl} location${bl>1?"s":""} could not be scanned</b>They are unknown, not clear, and go first on the next route.</div>`:"");}
function liveKey(f){const v=Object.values(f.cells||{}),has=s=>v.includes(s),it=[];
 if(has("flag"))it.push(`<span><i style="background:var(--amber)"></i>${esc(f.flagLabel)}</span>`);
 if(has("cleared"))it.push(`<span><i style="background:var(--ok)"></i>Matches now</span>`);
 if(has("match"))it.push(`<span><i style="background:#DDE1E9"></i>Matches</span>`);
 if(has("empty"))it.push(`<span><i style="background:#fff;box-shadow:inset 0 0 0 1px var(--line-2)"></i>Empty, as expected</span>`);
 if(has("pending"))it.push(`<span><i class="hatch"></i>No data yet</span>`);
 if(has("unscan"))it.push(`<span><i class="hatch lite"></i>Not scanned yet</span>`);
 if(has("blocked"))it.push(`<span><i class="hatch hard"></i>Could not scan</span>`);
 if(offKey(f))it.push(offKey(f));
 if(f.recs.length)it.push(`<span><i style="box-shadow:inset 0 0 0 2px var(--violet)"></i>Selected</span>`);
 return `<div class="key">${it.join("")}</div>`;}
function liveNoTask(f){if(LIVE.general)return liveNoTaskG(f);const u=(f.unseen||[]).length;return `<aside class="panel task" aria-label="Proposed task"><p class="meta">Proposed task</p><h2>No task yet</h2>
 <p>${f.pending?"The robot's data for aisle 14 has not arrived. A task drafted now could send someone to check pallets that are already fine."
  :u?`No pallets need booking in. ${andJoin(f.unseen.map(x=>plate(x.loc)))} could not be scanned. ${u>1?"They are":"It is"} unknown, not clear, and ${u>1?"go":"goes"} first on ${dayRun()?"the next":"tonight's"} route.`
  :"Nothing the robot reported needs a person right now."}</p>
 ${f.pending?`<p class="muted" style="margin:0">It is drafted as soon as the data arrives.</p>`:""}</aside>`}
function liveTimeline(f){
 if(LIVE.general)return liveTimelineG(f);
 const ax=tlAxis(),X=ax.X,now=LIVE.clock||"22:00",evs=[];let title,verdict;
 const segs=LIVE.offs.map(o=>{const a=X(tm(o.from)),b=X(tm(o.to||now));return `<div class="nosig" style="left:${a}%;width:${Math.max(.6,b-a)}%"></div>`}).join("");
 if(f.pending){
  evs.push([X(tm(LIVE.offSince)),LIVE.offSince,"Last heard from the robot","up","r","navy"]);
  if(tm(now)-tm(LIVE.offSince)>.25)evs.push([X(tm(now)),now,"Now: no data from aisle 14","up","l","amber"]);
  title="Why aisle 14 has no data";
  verdict="The robot may already have scanned this aisle. If it has no signal, it keeps what it sees and sends it when it reconnects. Until then, aisle 14 is unknown, not clear.";
 }else if(!f.scanT){title="Between the scan and the WMS read";verdict=`Aisle 14 has not been scanned yet ${dayRun()?"today":"tonight"}.`}
 else{
  const k=f.recs.filter(r=>r.state!=="blocked").length,all=allOut(f).length,n=outstanding(f).length;
  evs.push([X(tm(f.scanT)),f.scanT,`Robot saw ${k} unbooked pallet${k===1?"":"s"}`,"up","r","navy"]);
  if(f.late)evs.push([X(tm(f.recvT)),f.recvT,"Data arrived, robot back in signal","up","l","navy"]);
  if(f.cleared&&f.bookT){evs.push([X(tm(f.bookT)),f.bookT,`${W[f.cleared]} pallet${f.cleared>1?"s":""} booked in`,"down","r","ok",S.pulsed?"":"pulse"]);S.pulsed=true}
  evs.push([X(tm(now)),now,`WMS read: ${all} still listed empty`,f.late?(f.cleared?"down2":"down"):"up",f.late?"r":"l","amber"]);
  title=f.cleared?"Why the count changed":f.late?"Why the data was late":"Between the scan and the WMS read";
  verdict=(f.late?`The robot saw this aisle from ${f.scanT} with no signal, so its ${f.nlate} records arrived at ${f.recvT}. Everything here is dated by when it was seen.`:"")
   +(f.cleared?`${f.late?" ":""}${W[f.cleared]} pallet${f.cleared>1?"s were":" was"} booked in at ${f.bookT}, after the robot passed, and now match${f.cleared>1?"":"es"}. The task covers ${n===all?`the other ${n}`:`${n} of the other ${all}`}.`
   :f.late?"":`Nothing was booked or moved between ${f.scanT} and ${now}, so the scan still stands.`);
 }
 const puts=Object.values(LIVE.puts).map(p=>p.t),on=ax.day?puts.filter(p=>tm(p)>=ax.a&&tm(p)<=ax.b):puts;
 const cls=evs.some(e=>e[3]==="down2")?" tall":evs.some(e=>e[3]==="down")?"":" nodown";
 const label="Timeline from "+ax.from+". "+evs.map(e=>e[1]+", "+e[2]).join(". ")+(LIVE.offs.length?". Hatched: nothing was heard from the robot.":".");
 return `<section class="panel tl"><h2>${title}</h2>
 <div class="axis${cls}" role="img" aria-label="${esc(label)}">
  ${ax.day?(on.length?`<div class="band" style="left:0;width:0"><span>Each faint mark is a put-away.</span></div>`:""):`<div class="band" style="left:0;width:${X(8)}%"><span>Night shift${puts.length?". Each faint mark is a put-away.":""}</span></div>`}
  <div class="line"></div>${segs}
  ${on.map(p=>`<div class="tick" style="left:${X(tm(p))}%"></div>`).join("")}
  ${ax.day?ax.hs.map((h,i)=>`<div class="hr num${i?"":" first"}" style="left:${X(h)}%">${pad(h%24)}:00</div>`).join(""):[0,2,4,6,8,10].map(h=>`<div class="hr num${h?"":" first"}" style="left:${X(h)}%">${pad((22+h)%24)}:00</div>`).join("")}
  ${evs.map(e=>ev(...e)).join("")}</div>
 <ol class="evlist">${evs.map(e=>`<li class="${e[5]}"><b class="num">${e[1]}</b> ${esc(e[2])}</li>`).join("")}</ol>
 <p class="verdict">${verdict}</p>
 ${LIVE.offs.length?`<p class="meta" style="margin:.3rem 0 0">The hatched stretch on the line is when nothing was heard from the robot.</p>`:""}</section>`;
}
function liveStatus(){const el=$("#liveStatus");if(!el)return;if(S.sc!=="live"){el.hidden=true;return}el.hidden=false;
 if(LIVE.general)return liveStatusG(el);
 el.innerHTML=`<b>${LIVE.connected?"Simulator connected":"Simulator not connected"}</b>Site time ${LIVE.clock||"not started"}<br>${LIVE.online?"Robot reporting":"Last heard from the robot at "+LIVE.offSince}`}
function queue(){if(RT)return;RT=setTimeout(()=>{RT=null;const a=document.activeElement;if(typeof v3Busy==="function"&&v3Busy()){queue();return}
 if(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.type!=="checkbox"&&$("#app").contains(a)){queue();return}
 // Locations, Racks and Coverage follow the simulator too. While someone is moving through the list or an aisle's
 // face, the page waits, so that their place is not lost.
 if(typeof LIVESITE!=="undefined"&&LIVESITE.has(S.view)&&a&&a.closest&&a.closest("#vl,#fwrap")){queue();return}
 const id=a&&a.id&&$("#app").contains(a)?a.id:null;if(SITEV.has(S.view)&&!PROPV.has(S.view)&&!(typeof LIVESITE!=="undefined"&&LIVESITE.has(S.view))){liveStatus();navSync();return}
 const had3=typeof rk3HadFocus==="function"&&rk3HadFocus();render();if(id){const n=document.getElementById(id);if(n)n.focus({preventScroll:true})}else if(had3)rk3Refocus(true)},200)}
function startLive(){stopLive();if(!window.EventSource)return;
 ES=new EventSource("/stream");
 ES.onopen=()=>{LIVE.connected=true;queue()};
 ES.onerror=()=>{LIVE.connected=false;queue()};
 ES.onmessage=m=>{let a;try{a=JSON.parse(m.data)}catch(_){return}(Array.isArray(a)?a:[a]).forEach(applyEvent);LIVE.connected=true;queue()}}
function stopLive(){if(ES){ES.close();ES=null}LIVE=freshLive()}
if(LOCAL){const o=document.createElement("option");o.value="live";o.textContent="Live from the simulator";$("#scenario").appendChild(o)}

const VIEWS={brief,finding,floor,follow};
function render(){
 if(typeof siteSync==="function")siteSync();
 if(S.sc==="live")syncLive();
 document.querySelectorAll(".nav button").forEach(b=>b.removeAttribute("aria-current"));
 const b=document.querySelector(`.nav button[data-v="${NAVOF[S.view]||S.view}"]`);if(b)b.setAttribute("aria-current","page");
 if(S.view==="finding"){const bb=document.querySelector('.nav button[data-v="brief"]');if(bb)bb.setAttribute("aria-current","true")}
 $("#app").dataset.v=S.view;
 DEMO_LATE=false;
 $("#app").innerHTML=(VIEWS[S.view]||brief)()+`<footer>Site, people and numbers are invented. Design concept by Dimitrios Zampelis, drawn from public descriptions of how warehouse scanning products work.</footer>`;
 liveStatus();afterRender();navSync();if(typeof vctlHook==="function")vctlHook();demoPageSync();
}
