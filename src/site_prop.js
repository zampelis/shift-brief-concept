// ===================== Proposals: Signal, Floor, Rack movement =====================
// Dimitri's own ideas, not from the map. Each page reads one door, Site.signal(), Site.floor() or Site.steel():
// seeded sample data when the page is not live, and the simulator's events when it is.
const PROPV=new Set(["signal","floormap","steel"]);
const isLive=()=>S.sc==="live";
const mns=t=>Math.round(hOf(t)*60); // site time to minutes after 22:00, so a night runs past midnight
const LOCRX=/^(.+)-(\d\d)-([A-Z])$/;
const rng=(a,b)=>{const o=[];for(let i=a;i<=b;i++)o.push(i);return o};
function baysTxt(nums){nums=[...new Set(nums)].sort((x,y)=>x-y);const out=[];let i=0;
 while(i<nums.length){let j=i;while(j+1<nums.length&&nums[j+1]===nums[j]+1)j++;out.push(i===j?pad(nums[i]):`${pad(nums[i])} to ${pad(nums[j])}`);i=j+1}
 return (nums.length===1?"bay ":"bays ")+andJoin(out)}
const held=()=>isLive()?Math.max(0,+(LIVE.lay&&LIVE.lay.history!=null?LIVE.lay.history:14)):44;
// The current run: tonight, or today in a live run outside the night (dayRun). Earlier runs keep their names.
const tnW=()=>isLive()?(typeof dayRun==="function"&&dayRun()?"today":"tonight"):"last night";
function nightLabel(n){return isLive()?(n===0?cap(tnW()):n===-1?"Last night":`${-n} nights ago`):(n===0?`Last night, ${dayShort(0)}`:dayShort(n))}
function sinceTxt(n){return isLive()?(n===0?tnW():n===-1?"last night":`${-n} nights ago`):(n===0?"last night":dayLong(n))}
function propHead(h1,lede){return `<p class="livenote">${isLive()?"A proposal. An idea of our own, shown with live data from the simulator.":"A proposal. An idea of our own, shown with sample data."}</p><h1>${h1}</h1>${lede?`<p class="lede">${lede}</p>`:""}`}
const assume=(t,more)=>`<details class="panel since2 assume"><summary><span><b>What this assumes</b></span></summary><div class="pad" style="padding-top:.1rem"><p style="margin:0">${t}</p>${more?`<p style="margin:.5rem 0 0">${more}</p>`:""}</div></details>`;
// The aisles to draw: the simulator's own layout when live, in either live form, and the sample site otherwise
function propAisles(){if(isLive()){const L=LIVE.lay;return L?(L.aisles||[]).map(a=>({id:a.id,bays:+a.bays,levels:String(a.levels||"ABCDE"),zone:"live"})):[]}
 return Site.layout().aisles.map(a=>({id:a.id,bays:a.bays,levels:a.levels,zone:a.zone}))}
// Bays a robot passed tonight (a scan or a blocked event arrived), and how late each held reading arrived
function livePassed(){const s=new Set(),late={};
 Object.entries(LIVE.scans).forEach(([loc,x])=>{const m=LOCRX.exec(loc);if(!m)return;const k=m[1]+"|"+(+m[2]);s.add(k);if(x.recv&&x.recv!==x.t)(late[k]||(late[k]=[])).push(mns(x.recv)-mns(x.t))});
 Object.keys(LIVE.blocked).forEach(loc=>{const m=LOCRX.exec(loc);if(m)s.add(m[1]+"|"+(+m[2]))});return {s,late}}

// The plan from above: one row per aisle, one cell per bay. cell(a,b) gives {c: classes, h: inner html, t: title}.
function planMap(aisles,cell,label,id){const zs=[...new Set(aisles.map(a=>a.zone))],big=aisles.length<=16;
 return `<div class="pmap${big?" big":""}" id="${id}" role="img" aria-label="${esc(label)}">${zs.map(z=>`<div class="pz">${z==="live"?"":`<p class="pzl">Zone ${z}</p>`}${aisles.filter(a=>a.zone===z).map(a=>`<div class="pr" data-aisle="${a.id}"><span class="pra">${a.id}</span><span class="prc" style="--n:${a.bays}">${rng(1,a.bays).map(b=>{const c=cell(a,b);return `<i class="${c.c}" data-b="${b}"${c.t?` title="${esc(c.t)}"`:""}>${c.h||(big?`<span>${pad(b)}</span>`:"")}</i>`}).join("")}</span></div>`).join("")}</div>`).join("")}</div>`}
function mapClick(id,fn){const m=document.getElementById(id);if(!m)return;m.addEventListener("click",e=>{const c=e.target.closest("i[data-b]");if(!c)return;fn(c.closest(".pr").dataset.aisle,+c.dataset.b)})}

// ---------- Live events: kept in LIVE.prop, cleared on reset with the rest of LIVE ----------
function propEvent(e){const P=LIVE.prop;propNoteReports();P[e.type].push(Object.assign({},e,{seq:++P.seq}));if(e.type!=="signal")propVerdicts()}
// A floor report made before an event arrived is older than that event: note when each report was first seen
function propNoteReports(){S.log.forEach(l=>{if(l.prop&&l.rep==="done"&&l.repSeq==null)l.repSeq=LIVE.prop.seq})}
function propVerdicts(){if(typeof floorVerdicts==="function")floorVerdicts();if(typeof steelVerdicts==="function")steelVerdicts()}

// A task from a proposal page goes out through the existing task flow: Tasks page, Handheld, two facts kept apart
function propTask(o){const id="T"+(++S.tn),at=isLive()?(LIVE.clock||"before the run"):siteClock();
 S.stasks.push({id,site:true,prop:o.prop,src:o.src,status:"wait",name:o.title,sentTitle:o.title,sentAt:at,owner:o.who,due:o.when,steps:o.steps,fixed:o.fixed,aisle:o.aisle,where:o.where,list:o.list,look:[]});
 S.log.unshift({fid:id,title:o.title,where:o.where,by:"Sam",when:"today "+at,owner:o.who,rep:null,ver:null,fixed:o.fixed,site:true,prop:o.prop,key:o.key,sentSeq:LIVE.prop.seq,sentT:isLive()?LIVE.clock:null,groups:[[o.aisle,1]],part:false,leftOff:[]});
 return id}
const propSent=(prop,key)=>S.log.find(l=>l.prop===prop&&l.key===key);
function sentLine(l){return l?`<p class="done-note" role="status">Sent to ${esc(l.owner)}, ${esc(l.when)}. ${l.ver==="ok"?(OKW[l.prop]||"A later scan agrees it is gone")+": verified.":l.ver==="bad"?(l.prop==="steel"?"Marked done, still past the limit on a later pass.":"Marked done, still seen by a later pass."):l.rep==="done"?"Marked done by the floor, not yet checked by a scan.":"It is on the Tasks page."} <button class="link" onclick="go('follow')">See tasks</button></p>`:""}
// A record on Signal, Floor or Rack movement takes the place of its list while it is open. This is the way back.
const recBack=(fn,id)=>`<p class="recback"><button class="link" id="${id}" onclick="${fn}">Back to the list</button></p>`;
// After a record opens: focus its heading and, if the way back is out of view or low in the window, scroll it to the top,
// so that the title, the state line and the actions are in view together.
function recShow(hid,aid){const h=document.getElementById(hid);if(!h)return;h.focus({preventScroll:true});
 const a=document.getElementById(aid)||h,t=a.getBoundingClientRect().top;if(t<8||t>innerHeight*.45)window.scrollBy(0,t-12)}
function whoWhen(pre,who,when){return `<div class="toolbar" style="margin:.5rem 0 0"><div class="fsel"><label for="${pre}W">Who does it</label><select id="${pre}W">${PEOPLE.map(p=>`<option${p===who?" selected":""}>${p}</option>`).join("")}</select></div><div class="fsel"><label for="${pre}D">By when</label><input id="${pre}D" type="text" value="${esc(when)}"></div></div>`}

// ---------- Signal ----------
Object.assign(S,{SG:{per:1,sel:null}});
const SIGW={good:"Good",weak:"Weak",none:"No signal",unk:"Not known"},SIGR={none:3,weak:2,good:1,unk:0};
// What "good" means, said next to the key, and what it assumes about earlier nights
const SIG_GOOD="Good means the robot passed and reported no weak or missing signal.",SIG_EARLIER="On earlier nights, a bay with no report counts as good.";
const SIG_ASSUME="That the robot records the strength of its connection as it drives. It measures with its own radio at its own height, so a handheld may do worse. A robot that can fall back on a mobile connection may keep sending where the site's Wi-Fi is missing. This map is about the site's Wi-Fi.";
// Sample data: B-14 without signal on 9 of the last 10 nights, as in the "No data yet" story; one weak stretch by dock door 1; the rest good
function sigSample(a,b,n){if(!Site.scannedOn(a,-n))return "unk";if(a==="B-14")return n>=-9&&n!==-4?"none":"good";
 if(a==="A-01"&&b<=4)return n===0||hsh(-n,909)<.55?"weak":"good";return "good"}
const SIGS={"B-14":{per:5,mid:31,out:55,when:"05:40 to 06:35"},"A-01":{per:2,mid:1,out:0,when:""}};
let SGC=null;
function sigLive(){if(SGC&&SGC.key===LIVE.n)return SGC;const earlier=new Map(),tonight=new Map();
 LIVE.prop.signal.forEach(e=>{const bays=e.bays?rng(e.bays[0],e.bays[1]):[e.bay];
  if(e.nights||(e.night!=null&&e.night<0)){(e.nights?rng(e.nights[0],e.nights[1]):[e.night]).forEach(n=>bays.forEach(b=>earlier.set(e.aisle+"|"+b+"|"+n,e.level)))}
  else bays.forEach(b=>{const k=e.aisle+"|"+b,o=tonight.get(k);if(!o||mns(e.t)>=mns(o.t))tonight.set(k,{level:e.level,t:e.t,recv:e.recv||e.t})})});
 const P=livePassed();SGC={key:LIVE.n,earlier,tonight,passed:P.s,late:P.late,any:LIVE.prop.signal.length>0};return SGC}
function sigAt(a,b,n){if(!isLive())return sigSample(a,b,n);const X=sigLive();
 if(n<0)return X.any?(X.earlier.get(a+"|"+b+"|"+n)||"good"):"unk";
 const t=X.tonight.get(a+"|"+b);if(t)return t.level;if(!X.passed.has(a+"|"+b))return "unk";
 return !X.any&&X.late[a+"|"+b]?"none":"good"} // with no samples at all, a reading held back means the robot was out of contact
function sigFig(a,b0,b1,lvl){const H=isLive()?held()+1:30,ns=[];for(let n=0;n>-H;n--)if(sigAt(a,b0,n)===lvl)ns.push(n);
 const r={nights:ns.length,of:H,since:ns.length?Math.min(...ns):null,late:0,mid:0,out:0,outTxt:""};
 if(isLive()){const X=sigLive(),d=[];for(let b=b0;b<=b1;b++)(X.late[a+"|"+b]||[]).forEach(v=>d.push(v));d.sort((x,y)=>x-y);r.late=d.length;r.mid=d.length?d[Math.floor(d.length/2)]:0;
  const offs=(LIVE.offs||[]).filter(o=>o.zone===a);
  if(offs.length){r.out=offs.reduce((s,o)=>s+Math.max(0,mns(o.to||LIVE.clock||o.from)-mns(o.from)),0);r.outTxt=offs.map(o=>`${o.from} to ${o.to||"not back yet"}`).join(", ")}
  else if(d.length&&lvl==="none")r.out=d[d.length-1]}
 else if(sigAt(a,b0,0)===lvl&&SIGS[a]){const s=SIGS[a];r.late=(b1-b0+1)*s.per;r.mid=s.mid;r.out=s.out;r.outTxt=s.when}
 return r}
function tasksIn(a,b0,b1){const inB=c=>{const m=LOCRX.exec(c);return !!m&&m[1]===a&&+m[2]>=b0&&+m[2]<=b1};
 return S.log.filter(l=>l.ver!=="ok"&&l.prop!=="signal"&&(String(l.where).split(" and ").some(w=>w===a||inB(w))||((S.stasks.find(t=>t.id===l.fid)||{}).list||[]).some(x=>inB(x.loc))))}
let SGD=null;
Object.assign(Site,{signal(f){const P=(f&&f.per)||1,key=[P,isLive(),LIVE.n,S.log.length,S.log.filter(l=>l.ver).length].join("|");if(SGD&&SGD.key===key)return SGD.d;const A=propAisles(),counts={good:0,weak:0,none:0,unk:0},runs=[];
 const rows=A.map(a=>{const cells=rng(1,a.bays).map(b=>{let w=null;for(let n=0;n>-P;n--){const l=sigAt(a.id,b,n);if(l!=="unk"&&(!w||SIGR[l]>SIGR[w]))w=l}return w||"unk"});
  cells.forEach(c=>counts[c]++);let i=0;while(i<cells.length){let j=i;while(j+1<cells.length&&cells[j+1]===cells[i])j++;if(cells[i]!=="good")runs.push({aisle:a.id,b0:i+1,b1:j+1,level:cells[i]});i=j+1}
  return Object.assign({},a,{cells})});
 runs.forEach(r=>{r.key=`${r.aisle}|${r.b0}|${r.b1}`;if(r.level!=="unk"){r.fig=sigFig(r.aisle,r.b0,r.b1,r.level);r.tasks=tasksIn(r.aisle,r.b0,r.b1)}});
 runs.sort((x,y)=>SIGR[y.level]-SIGR[x.level]);
 const d={rows,byId:new Map(rows.map(r=>[r.id,r])),runs,counts,per:P,fallback:isLive()&&!sigLive().any};SGD={key,d};return d}});

function signal(){const live=isLive(),A=propAisles();
 if(!A.length)return propHead("Signal","")+`<div class="panel none"><h2>No layout from the simulator yet</h2><p>The map appears when the simulator sends its layout. Until then every bay is not known.</p></div>`+assume(SIG_ASSUME,SIG_EARLIER);
 const H=held(),opts=live?[[1,cap(tnW())]].concat(H>=6?[[7,`${cap(tnW())} and the 6 nights before`]]:[]).concat(H>0?[[H+1,`All ${H+1} nights held`]]:[]):[[1,"Last night"],[7,"The last 7 nights"],[30,"The last 30 nights"]];
 if(!opts.some(o=>o[0]===S.SG.per))S.SG.per=1;
 const D=Site.signal({per:S.SG.per}),sel=S.SG.sel,inSel=(a,b)=>{if(!sel)return false;const [x,b0,b1]=sel.split("|");return x===a&&b>=+b0&&b<=+b1};
 const bad=D.runs.filter(r=>r.level!=="unk"),unk=D.runs.filter(r=>r.level==="unk"),in3d=v3On("signal");
 const sgKey=`<div class="key">${["none","weak","good","unk"].map(k=>`<span><i class="kc sg-${k}"></i>${SIGW[k]}: ${n0(D.counts[k])} bay${D.counts[k]===1?"":"s"}</span>`).join("")}</div><p class="meta sggood">${SIG_GOOD}</p>`;
 const show3=r=>in3d?`<button class="link v3show" id="sg3-${r.key.replace(/\|/g,"-")}" aria-pressed="${sel===r.key}" onclick="sig3Show('${r.key}')">Show in 3D</button>`:"";
 let h=propHead("Signal","Where the robot lost its Wi-Fi connection, so that those places can be fixed.");
 const ctl=`<label class="wsf" for="sgP"><span>Period</span><select id="sgP" onchange="S.SG.per=+this.value;rerender('sgP')">${opts.map(([v,t])=>`<option value="${v}"${S.SG.per===v?" selected":""}>${t}</option>`).join("")}</select></label>`;
 const sgId=k=>k.replace(/\|/g,"-"),sgMk=r=>mk(r.level==="none"?"m-red":"m-weak",SIGW[r.level]);
 const sgFacts=r=>{const f=r.fig;return `<dl class="facts" style="margin:.5rem 0 0">
   <dt>Out of contact ${tnW()}</dt><dd>${r.level==="weak"&&!f.out?"Never fully. The connection held but was slow.":f.out?`${f.out} minutes${f.outTxt?`, ${f.outTxt}`:""}`:"Not known"}</dd>
   <dt>Readings that arrived late</dt><dd>${f.late?`${f.late}, by ${f.mid} minute${f.mid===1?"":"s"} in the middle case`:"None"}</dd>
   <dt>How often</dt><dd>${SIGW[r.level]} on ${f.nights} of the last ${f.of} nights${f.since!=null?`, since ${sinceTxt(f.since)}`:""}</dd>
   <dt>Open tasks inside it</dt><dd>${r.tasks.length?r.tasks.map(t=>`${esc(t.title)} (${esc(t.owner)})`).join("; "):"None"}. <b>Handhelds may lose their connection here.</b></dd></dl>`};
 const sgActs=r=>{const l=propSent("signal",r.key);return l?sentLine(l):`<div class="acts" style="margin-top:.4rem"><button class="btn sm" onclick="sigOpen('${r.key}')" aria-expanded="${S.SG.form===r.key}">Send to whoever looks after the network</button></div>${S.SG.form===r.key?whoWhen("sgf","Nadia","Monday 12:00")+`<div class="acts" style="margin-top:.5rem"><button class="btn go sm" onclick="sigSend('${r.key}')">Send as a task</button><button class="btn sm" onclick="S.SG.form=null;render()">Cancel</button></div>`:""}`};
 const fb=D.fallback?`<div class="strip"><b>No signal readings have arrived</b>This map is worked out from the readings that arrived late: a reading held back means the robot was out of contact. Earlier nights are not known.</div>`:"";
 const rec=sel&&bad.find(r=>r.key===sel);
 let col;
 if(rec)col=recBack("sigBack()","sgBack")+`<section class="sgrec" id="sgRec" aria-labelledby="sgRH"><h2 id="sgRH" tabindex="-1">${plate(rec.aisle)} ${baysTxt(rng(rec.b0,rec.b1))}${show3(rec)}</h2>
  <p class="out">${sgMk(rec)}</p>${sgActs(rec)}${sgFacts(rec)}</section>${fb}`;
 else{col=`<p class="hint" style="margin:0 0 .7rem">${S.SG.per>1?"Each bay shows the weakest signal the robot recorded there in the period.":"Each bay shows what the robot recorded as it passed."} A bay the robot did not pass is not known, never good. Handheld terminals are likely to struggle in the same places.</p>
 ${fb}
 <h2 class="trh">Weak or no signal</h2>`;
 col+=bad.length?bad.map(r=>`<section class="panel pad sgs" id="sg-${sgId(r.key)}" aria-labelledby="sgh-${sgId(r.key)}">
  <h3 id="sgh-${sgId(r.key)}" style="margin:0 0 .3rem">${sgMk(r)} ${plate(r.aisle)} ${baysTxt(rng(r.b0,r.b1))}${show3(r)}</h3>
  ${sgActs(r)}${sgFacts(r)}</section>`).join("")
  :`<p class="done-note">No bay had a weak signal or no signal${S.SG.per>1?" in the period":""}.</p>`;
 col+=unk.length?`<h2 class="trh">Not known</h2><p class="meta">The robot did not pass these bays${S.SG.per>1?" on any night of the period":` ${tnW()}`}, so their signal is not known.</p><ul class="plates">${unk.map(r=>`<li>${plate(r.aisle)}<span>${baysTxt(rng(r.b0,r.b1))}</span>${show3(r)}</li>`).join("")}</ul>`:"";
 col+=`<p class="hint">Every other bay: good.${live?"":" In the sample, the stretch by dock door 1 is A-01, bays 01 to 04."}</p>`}
 h+=v3Work("signal",{zones:v3Zones(A),ctl,key:sgKey,chosen:!!sel,colLabel:"Weak or no signal",col,
  plan:`<section class="panel pad" aria-labelledby="sgMH"><h2 id="sgMH" style="margin:0 0 .2rem;font-size:1rem">The site from above</h2><p class="meta">One row per aisle, one square per bay: the floor in front of it. Choose a square to find its stretch in the list.</p>
  ${planMap(A,(a,b)=>{const s=D.byId.get(a.id).cells[b-1];return {c:`sg-${s}${inSel(a.id,b)?" on":""}`,t:A.length<=16?`${a.id} bay ${pad(b)}: ${SIGW[s]}`:""}},`Signal map. ${D.counts.none} bays with no signal, ${D.counts.weak} weak, ${D.counts.unk} not known, the rest good. The same content is in the list beside it.`,"sgMap")}
  ${sgKey}</section>`})+assume(SIG_ASSUME,SIG_EARLIER);
 return h}
function sigOpen(k){S.SG.form=k;S.SG.sel=k;render();recShow("sgRH","sgBack");const s=$("#sgfW");if(s)s.focus({preventScroll:true})}
function sigBack(){const k=S.SG.sel;S.SG.sel=null;S.SG.form=null;S.SG.bring=null;render();const el=k&&document.getElementById("sg-"+k.replace(/\|/g,"-"));if(el){el.tabIndex=-1;el.focus()}say("Back to the list")}
function sigSend(key){const D=Site.signal({per:S.SG.per}),r=D.runs.find(x=>x.key===key);if(!r)return;const f=r.fig,bays=baysTxt(rng(r.b0,r.b1)),who=$("#sgfW").value,when=$("#sgfD").value.trim()||"Monday 12:00";
 const fig=`${SIGW[r.level]} on ${f.nights} of the last ${f.of} nights${f.since!=null?`, since ${sinceTxt(f.since)}`:""}. ${f.late?`${f.late} readings arrived late, by ${f.mid} minutes in the middle case.`:"No reading arrived late."}${f.out?` Out of contact for ${f.out} minutes${f.outTxt?`, ${f.outTxt}`:""}.`:""}`;
 propTask({prop:"signal",key,who,when,aisle:r.aisle,where:r.aisle,src:"Signal",title:`Fix the Wi-Fi at ${r.aisle}, ${bays}`,
  steps:`1. Check the Wi-Fi along ${r.aisle}, ${bays}. ${fig}\n2. Fix the coverage there: an access point, an antenna or a channel.\n3. Tell Sam when it is done. The robot's next nights will show whether it worked.`,
  fixed:"The robot keeps its connection along this stretch for three nights running.",list:[{loc:`${r.aisle} ${bays}`,what:fig}]});
 S.SG.form=null;say(`Sent to ${who}. It is on the Tasks page.`);render()}
// Choosing a bay, on the plan or in 3D, finds its stretch in the list
function sigChoose(a,b){const r=Site.signal({per:S.SG.per}).runs.find(x=>x.aisle===a&&b>=x.b0&&b<=x.b1);
 if(!r){S.SG.sel=null;say(`${a} bay ${pad(b)}: good`);render();return}if(S.SG.form!==r.key)S.SG.form=null;S.SG.sel=r.key;render();recShow("sgRH","sgBack")
 say(`${a} ${baysTxt(rng(r.b0,r.b1))}: ${SIGW[r.level]}`)}
function mountSignal(){mapClick("sgMap",sigChoose);if($("#v3host"))v3Mount(sig3())}
function sigLink(){if(!LIVE.lay||!(S.findings.some(f=>f.live&&f.pending)||LIVE.prop.signal.some(e=>e.level==="none")))return "";
 return `<p class="siglink"><button class="link" onclick="go('signal')">See the signal map</button></p>`}
function mountProp(){if(S.view==="signal")mountSignal();if(S.view==="floormap"&&typeof mountFloor==="function")mountFloor();if(S.view==="steel"&&typeof mountSteel==="function")mountSteel();mountCharts()}
