// ---------- Rack movement: how far the steel has moved between two scans ----------
Object.assign(S,{ST:{from:-1,to:0,aisle:null,mem:null,all:false}});
const ERR_MM=2,LIM_DEF=5,LIM_UP=5,LIM_LOADED=13.5,LIM_EMPTY=3;
// One table of states. Applied in this order: not known, moved past the limit, past the limit with no change, load changed, moved, steady.
const STS={unk:{w:"Not known",c:"st-unk",r:3},movedover:{w:"Moved past the limit",c:"st-over",r:6},over:{w:"Past the limit, no change",c:"st-over",r:5},load:{w:"Load changed",c:"st-load",r:2},moved:{w:"Moved",c:"st-moved",r:4},steady:{w:"Steady",c:"st-ok",r:1}};
const STORD=["movedover","over","moved","unk","load","steady"];
const STL_ASSUME="That the laser can place a beam or an upright to within about 2 mm once the readings from one pass are averaged, and that the robot knows where it is well enough to compare two nights. The 2 mm is a guess to be confirmed.";
const stMk=k=>`<span class="mark stmk ${STS[k].c}"><i aria-hidden="true"></i>${STS[k].w}</span>`;
// Sample data, outside B-12 and B-14: a 6 mm step eleven nights ago, a slow drift over six weeks, a heavier pallet, a bay not scanned the night before
const STD={"E-27-U18":{mm:n=>n<=-12?0:6},
 "E-33-21-C":{mm:n=>Math.round((6+Math.max(0,Math.min(42,n+42))/42*4.5)*10)/10,load:()=>"Pallet 41377, about 760 kg"},
 "E-16-07-B":{mm:n=>n>=0?7.5:3,load:n=>n>=0?"Pallet 52208, about 950 kg":"Pallet 38810, about 420 kg"}};
const STNK={a:"E-21",b:33,n:-1,why:"Could not be scanned that night: a reach truck was parked in front"};
function stMembers(a){const out=[];for(let k=0;k<=a.bays;k++)out.push({id:`${a.id}-U${pad(k)}`,kind:"upright",aisle:a.id,k});
 for(let b=1;b<=a.bays;b++)for(const L of a.levels)out.push({id:`${a.id}-${pad(b)}-${L}`,kind:"beam",aisle:a.id,bay:b,level:L,li:a.levels.indexOf(L)});return out}
let STCOV=null;
function stCov(){if(STCOV)return STCOV;const m=new Map(),bay=new Set();Site.rows({rule:true,state:"all"}).forEach(r=>{m.set(r.code,r);if(r.cov==="scanned")bay.add(r.aisle+"|"+r.bay)});return STCOV={m,bay}}
// One reading of one member on one night: {known, mm, lim, why, load, t}
function stSample(m,n){const C=stCov();let why=null;
 if(m.kind==="beam"){const r=C.m.get(m.id);
  if(!r||r.cov==="rule")why="Left out by rule: the robot does not scan it";
  else if(n===0&&r.cov==="blocked")why="Could not scan last night";else if(n===0&&r.cov==="noscan")why="Not scanned last night";
  else if(n<0&&!Site.scannedOn(m.aisle,-n))why="Not scanned that night";else if(n===STNK.n&&m.aisle===STNK.a&&m.bay===STNK.b)why=STNK.why;
  if(why)return {known:false,why};const d=STD[m.id];return {known:true,mm:d?d.mm(n):0,lim:r.occ||d?LIM_LOADED:LIM_EMPTY,load:d&&d.load?d.load(n):null}}
 const ok=n===0?(C.bay.has(m.aisle+"|"+m.k)||C.bay.has(m.aisle+"|"+(m.k+1))):Site.scannedOn(m.aisle,-n);
 if(!ok)return {known:false,why:n===0?"Not scanned last night":"Not scanned that night"};const d=STD[m.id];return {known:true,mm:d?d.mm(n):0,lim:LIM_UP}}
let STLI=null;
function stLiveIndex(){if(STLI&&STLI.key===LIVE.n)return STLI;const R=new Map();
 LIVE.prop.steel.forEach(e=>{const by=R.get(e.member)||(R.set(e.member,{}),R.get(e.member));
  (e.nights?rng(e.nights[0],e.nights[1]):[e.night||0]).forEach(n=>{const cur=by[n];if(n<0||!cur||mns(e.t)>=mns(cur.t))by[n]={mm:e.mm,lim:e.limit||LIM_DEF,why:e.why||"",t:n===0?e.t:null,recv:e.recv||null}})});
 return STLI={key:LIVE.n,R,passed:livePassed().s}}
function stLive(m,n){const X=stLiveIndex(),by=X.R.get(m.id),r=by&&by[n];
 if(r)return r.mm==null?{known:false,why:r.why||"Could not be measured",lim:r.lim,t:r.t}:{known:true,mm:r.mm,lim:r.lim,t:r.t,recv:r.recv};
 const lim=by?Object.values(by)[0].lim:LIM_DEF;if(n<0)return {known:true,mm:0,lim};
 const ok=m.kind==="beam"?X.passed.has(m.aisle+"|"+m.bay):(X.passed.has(m.aisle+"|"+m.k)||X.passed.has(m.aisle+"|"+(m.k+1)));
 return ok?{known:true,mm:0,lim}:{known:false,why:`Not scanned yet ${tnW()}`,lim}}
const stRead=(m,n)=>isLive()?stLive(m,n):stSample(m,n);
function stState(m,A,B){if(!A.known||!B.known)return "unk";const d=Math.abs(B.mm-A.mm);
 if(B.mm>B.lim)return d>ERR_MM?"movedover":"over";
 if(m.kind==="beam"&&A.load&&B.load&&A.load!==B.load)return "load"; // sample data only: a loaded beam bends, so a new load makes the readings incomparable
 return d>ERR_MM?"moved":"steady"}
let STR=null;
Object.assign(Site,{steel(f){const from=f.from,to=f.to,key=[from,to,isLive(),LIVE.n].join("|");if(STR&&STR.key===key)return STR.d;
 const A=propAisles(),by=new Map(),tot={},list=[];STORD.forEach(k=>{tot[k]=0});
 A.forEach(a=>{const c={};STORD.forEach(k=>{c[k]=0});let worst="steady";
  stMembers(a).forEach(m=>{const Ra=stRead(m,from),Rb=stRead(m,to),k=stState(m,Ra,Rb);c[k]++;tot[k]++;if(STS[k].r>STS[worst].r)worst=k;if(k!=="steady")list.push({m,k,A:Ra,B:Rb})});
  by.set(a.id,{worst,c})});
 const d={by,tot,list:list.sort((x,y)=>STS[y.k].r-STS[x.k].r||x.m.id.localeCompare(y.m.id)),from,to};STR={key,d};return d},
 member(id){const m=stFind(id);if(!m)return null;const A=stRead(m,S.ST.from),B=stRead(m,S.ST.to);return {m,A,B,k:stState(m,A,B)}}});
function stFind(id){const a=propAisles().find(x=>id.startsWith(x.id+"-"));return a?stMembers(a).find(m=>m.id===id):null}
function stNights(){const H=held();return rng(0,H).map(i=>-i)}
function steel(){const live=isLive(),A=propAisles(),ns=stNights();
 if(!A.length)return propHead("Rack movement","")+`<div class="panel none"><h2>No layout from the simulator yet</h2><p>The racks appear when the simulator sends its layout.</p></div>`+assume(STL_ASSUME);
 if(!ns.includes(S.ST.from))S.ST.from=-1;if(!ns.includes(S.ST.to))S.ST.to=0;if(S.ST.from>=S.ST.to){S.ST.from=Math.min(S.ST.to-1,-1)}
 const D=Site.steel({from:S.ST.from,to:S.ST.to}),opt=(id,v,t)=>`<option value="${v}"${(id==="stF"?S.ST.from:S.ST.to)===v?" selected":""}>${esc(t)}</option>`;
 const fromSel=`<select id="stF" onchange="stSet('from',+this.value)">${ns.filter(n=>n<S.ST.to).map(n=>opt("stF",n,nightLabel(n))).join("")}</select>`,toSel=`<select id="stT" onchange="stSet('to',+this.value)">${ns.filter(n=>n>S.ST.from).map(n=>opt("stT",n,nightLabel(n))).join("")}</select>`;
 const cuts=live?"":`<div class="sugg" role="group" aria-label="Shortcuts" style="margin:0 0 .1rem">${[[-1,"Last night against the night before"],[-7,"against a week ago"],[-30,"against a month ago"]].map(([f,t])=>`<button class="btn sm" aria-pressed="${S.ST.from===f&&S.ST.to===0}" onclick="S.ST.from=${f};S.ST.to=0;S.ST.mem=null;render()">${t}</button>`).join("")}</div>`;
 const limits=`Measuring error: ${ERR_MM} mm. A smaller difference counts as steady. ${live?"Each reading carries its own limit, and 5 mm applies where it has none.":"The limits here are placeholders. A real site would use its racking supplier's figures: an upright bowed by more than 5 mm over one metre along the aisle, or 3 mm across it; a loaded beam sagging by more than its span divided by 200 (13.5 mm for these 2.7 m beams); an empty beam that stays bent by more than 3 mm."}`;
 const defs=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><pattern id="sthatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><rect width="1.6" height="4" fill="#6B7385"/></pattern></defs></svg>`;
 const counts=`<div class="key stkey">${STORD.filter(k=>live?k!=="load":true).map(k=>`<span>${stMk(k)} <b class="num">${n0(D.tot[k])}</b></span>`).join("")}</div>`;
 const head=propHead("Rack movement",S.ST.aisle?`How far the steel of the racking has moved between two scans, so that a hit nobody reported, or a slow drift, is seen before it becomes damage.${live?"":" Sample data."}`:"How far the steel has moved between two scans, so that a hit or a slow drift is seen early.");
 // The face of one aisle is a reading page and keeps its controls above it; the site view puts them in the toolbar row
 if(S.ST.aisle)return head+`<div class="tctl"><div class="fsel"><label for="stF">From</label>${fromSel}</div><div class="fsel"><label for="stT">To</label>${toSel}</div>${cuts}</div>
 <p class="hint" style="margin:-.4rem 0 1rem">${limits}</p>${defs}${counts}`+stAisle(D)+`<p class="hint"><b>This does not replace a rack inspection. It shows where to look first.</b></p>`+assume(STL_ASSUME);
 return head+defs+stSite(D,{ctl:`<label class="wsf" for="stF"><span>From</span>${fromSel}</label><label class="wsf" for="stT"><span>To</span>${toSel}</label>`,cuts,limits,counts})+`<p class="hint"><b>This does not replace a rack inspection. It shows where to look first.</b></p>`+assume(STL_ASSUME)}
function stSet(k,v){S.ST[k]=v;S.ST.mem=null;rerender(k==="from"?"stF":"stT");say(`Comparing ${nightLabel(S.ST.from)} with ${nightLabel(S.ST.to)}`)}
function stSite(D,o){const A=propAisles(),zs=[...new Set(A.map(a=>a.zone))],rows=A.filter(a=>D.by.get(a.id).worst!=="steady"),in3d=v3On("steel");
 const lab=a=>{const x=D.by.get(a.id);return `Aisle ${a.id}: ${STS[x.worst].w}. ${STORD.filter(k=>k!=="steady"&&x.c[k]).map(k=>`${x.c[k]} ${low(STS[k].w)}`).join(", ")||"everything steady"}.`};
 const col=`<h2 class="colh">Between the two nights</h2>${o.counts}<p class="hint" style="margin:.5rem 0 .6rem">${o.limits}</p>${o.cuts}${stMemCol(D,in3d)}`;
 const table=`<h2 class="trh">Aisles that are not all steady</h2>${rows.length?`<div class="panel"><div class="tabwrap"><table class="ctable"><thead><tr><th>Aisle</th><th>Worst</th>${STORD.filter(k=>k!=="steady"&&(isLive()?k!=="load":true)).map(k=>`<th class="r">${STS[k].w}</th>`).join("")}</tr></thead><tbody>
  ${rows.sort((x,y)=>STS[D.by.get(y.id).worst].r-STS[D.by.get(x.id).worst].r).map(a=>{const x=D.by.get(a.id);return `<tr${S.ST.hl===a.id&&in3d?' class="on3"':""}><td><button class="link" data-aisle="${a.id}" onclick="stAisleGo('${a.id}')"${in3d?` onfocus="st3Hl('${a.id}',true)" onmouseenter="st3Hl('${a.id}')"`:""}>${a.id}</button></td><td>${stMk(x.worst)}</td>${STORD.filter(k=>k!=="steady"&&(isLive()?k!=="load":true)).map(k=>`<td class="r num">${x.c[k]||""}</td>`).join("")}</tr>`}).join("")}</tbody></table></div></div>`:`<p class="done-note">Every member of every aisle is steady between these two nights.</p>`}`;
 return v3Work("steel",{zones:v3Zones(A),ctl:o.ctl,key:in3d?st3Key(D):"",chosen:!!(S.ST.hl||S.ST.pick),colLabel:"Counts and members",col,
  plan:`<section class="panel pad" aria-labelledby="stPH"><h2 id="stPH" style="margin:0 0 .2rem;font-size:1rem">The site, each aisle marked by its worst state</h2><p class="meta">Choose an aisle to see its face.</p>
  ${zs.map(z=>`<div class="zn">${z==="live"?"":`<h3>Zone ${z}</h3>`}<div class="ztiles" role="group" aria-label="${z==="live"?"Aisles":"Zone "+z}">${A.filter(a=>a.zone===z).map(a=>{const x=D.by.get(a.id),n=STORD.filter(k=>k!=="steady"&&k!=="load").reduce((s,k)=>s+x.c[k],0);
   return `<button class="at ${STS[x.worst].c}" onclick="stAisleGo('${a.id}')" aria-label="${esc(lab(a))}"><span class="num">${z==="live"?a.id:a.id.slice(2)}</span>${n?`<small class="num" aria-hidden="true">${n}</small>`:""}</button>`}).join("")}</div></div>`).join("")}
  <p class="hint" style="margin:.4rem 0 0">The small number is how many members of that aisle are not steady or not known.</p></section>`,
  after:(in3d?`<section class="panel pad v3list" aria-label="Aisles">${st3Chips(D)}</section>`:"")+table})}
// The members in the column: those that moved, are past their limit or carry a changed load, one by one; those not known, by aisle
function stMemCol(D,in3d){const L=D.list.filter(x=>x.k!=="steady"),main=L.filter(x=>x.k!=="unk").sort((a,b)=>STS[b.k].r-STS[a.k].r),byA=new Map();
 L.filter(x=>x.k==="unk").forEach(x=>byA.set(x.m.aisle,(byA.get(x.m.aisle)||0)+1));
 const name=m=>`${m.kind==="beam"?"Beam under":"Upright"} ${m.id}`;
 return `<h2 class="trh">Members to look at</h2>${main.length?`<ul class="mlist">${main.map(({m,k})=>`<li><button class="mrow${S.ST.pick===m.id?" on":""}" data-mem="${m.id}" aria-pressed="${S.ST.pick===m.id}" onclick="stPick('${m.id}')">${stMk(k)}<span>${name(m)}</span></button></li>`).join("")}</ul>`:`<p class="muted" style="margin:0">None moved, went past its limit or had its load changed.</p>`}
 ${byA.size?`<h2 class="trh">Not known</h2><p class="meta">Not measured on one of the two nights, by aisle.</p><ul class="mlist">${[...byA].map(([a,n])=>`<li><button class="mrow${S.ST.hl===a?" on":""}" data-aisle="${a}" aria-pressed="${S.ST.hl===a}" onclick="stPickAisle('${a}')">${stMk("unk")}<span>${a}: ${n} member${n>1?"s":""}</span></button></li>`).join("")}</ul>`:""}`}
// Choosing a member in the column marks it in the model and brings it into view. On the plan, it opens the aisle at that member.
function stPick(id){const M=Site.member(id);if(!M)return;if(!v3On("steel")){S.ST.aisle=M.m.aisle;S.ST.mem=id;S.ST.all=false;render();recShow("stRH","stBack");return}
 S.ST.pick=S.ST.pick===id?null:id;S.ST.hl=null;S.ST.bring=S.ST.pick;render();const b=$(`.mrow[data-mem="${id}"]`);if(b)b.focus({preventScroll:true});say(S.ST.pick?`${id} marked in the view`:"Nothing marked")}
function stPickAisle(a){if(!v3On("steel")){stAisleGo(a);return}S.ST.hl=S.ST.hl===a?null:a;S.ST.pick=null;S.ST.bring=null;render();if(S.ST.hl)v3Bring({kind:"aisle",aisle:a});const b=$(`.mrow[data-aisle="${a}"]`);if(b)b.focus({preventScroll:true});say(S.ST.hl?`${a} marked in the view`:"Nothing marked")}
function stAisleGo(id){S.ST.aisle=id;S.ST.mem=null;S.ST.all=false;render();const h=$("#stAH");if(h)h.focus()}
function stFace(a,D){const ms=stMembers(a),LM=new Map(D.list.filter(y=>y.m.aisle===a.id).map(y=>[y.m.id,y.k])),st=new Map(ms.map(m=>[m.id,LM.get(m.id)||"steady"])),nl=a.levels.length,per=innerWidth<=760?10:25,BW=44,LH=30,PX=22,UW=6,BH=5;let h="";
 for(let s=1;s<=a.bays;s+=per){const e=Math.min(a.bays,s+per-1),nb=e-s+1,W=nb*BW+2*PX,H=nl*LH+18;let g="";
  for(let li=0;li<nl;li++)g+=`<text class="sttx" x="${PX-14}" y="${(nl-1-li)*LH+LH-6}" text-anchor="middle">${a.levels[li]}</text>`;
  for(let b=s;b<=e;b++){g+=`<text class="sttx" x="${PX+(b-s)*BW+BW/2}" y="${H-3}" text-anchor="middle">${pad(b)}</text>`;
   for(let li=0;li<nl;li++){const id=`${a.id}-${pad(b)}-${a.levels[li]}`,k=st.get(id);g+=`<rect class="stm ${STS[k].c}${S.ST.mem===id?" sel":""}" data-m="${id}" x="${PX+(b-s)*BW+UW/2+1}" y="${(nl-1-li)*LH+LH-BH}" width="${BW-UW-2}" height="${BH}" rx="1"><title>${id}: ${STS[k].w}</title></rect>`}}
  for(let k=s-1;k<=e;k++){const id=`${a.id}-U${pad(k)}`,v=st.get(id);g+=`<rect class="stm up ${STS[v].c}${S.ST.mem===id?" sel":""}" data-m="${id}" x="${PX+(k-s+1)*BW-UW/2}" y="0" width="${UW}" height="${nl*LH}" rx="1"><title>${id}: ${STS[v].w}</title></rect>`}
  h+=`<svg class="stface" viewBox="0 0 ${W} ${H}" role="img" aria-label="Aisle ${a.id}, bays ${pad(s)} to ${pad(e)}, from the front. Uprights are vertical, beams horizontal. The same members are in the list below.">${g}</svg>`}
 return h}
function stAisle(D){const a=propAisles().find(x=>x.id===S.ST.aisle);if(!a){S.ST.aisle=null;return stSite(D)}const x=D.by.get(a.id),L=D.list.filter(y=>y.m.aisle===a.id),all=S.ST.all;
 const LM=new Map(L.map(y=>[y.m.id,y])),rows=all?stMembers(a).map(m=>LM.get(m.id)||{m,k:"steady",A:stRead(m,S.ST.from),B:stRead(m,S.ST.to)}):L;
 const val=r=>r.known?`${r.mm} mm`:`<span class="muted">not known</span>`;
 return `<p class="crumb"><button class="link" onclick="S.ST.aisle=null;S.ST.mem=null;render()">Rack movement</button> / Aisle ${a.id}</p>
 ${S.ST.mem?stRecord(S.ST.mem):`<section class="panel pad" aria-labelledby="stAH"><h2 id="stAH" tabindex="-1" style="margin:0 0 .2rem">Aisle ${a.id}, seen from the front</h2><p class="meta">${nightLabel(S.ST.from)} against ${nightLabel(S.ST.to)}. ${a.bays} bays, levels ${a.levels.charAt(0)} to ${a.levels.slice(-1)}: ${(a.bays+1)} uprights and ${a.bays*a.levels.length} beams, one under each location. Choose a member to see its record.</p>
  <div class="stwrap" id="stFace">${stFace(a,D)}</div>
  <h3 style="margin:.8rem 0 .3rem">${all?"Every member":L.length?"Members that are not steady":"Every member is steady"}</h3>
  ${rows.length?`<div class="tabwrap"><table class="ctable"><thead><tr><th>Member</th><th>State</th><th class="r">${esc(nightLabel(S.ST.from))}</th><th class="r">${esc(nightLabel(S.ST.to))}</th><th class="r">Difference</th></tr></thead><tbody>
  ${rows.map(r=>`<tr${S.ST.mem===r.m.id?' class="on"':""}><td><button class="link" data-stm="${r.m.id}" onclick="stOpen('${r.m.id}')">${r.m.id}</button> <span class="muted">${r.m.kind}</span></td><td>${stMk(r.k)}${!r.A.known||!r.B.known?`<br><span class="muted">${esc(!r.A.known?r.A.why:r.B.why)}${!r.A.known?` (${esc(nightLabel(S.ST.from))})`:` (${esc(nightLabel(S.ST.to))})`}</span>`:""}</td><td class="r num">${val(r.A)}</td><td class="r num">${val(r.B)}</td><td class="r num">${r.A.known&&r.B.known?Math.round(Math.abs(r.B.mm-r.A.mm)*10)/10+" mm":""}</td></tr>`).join("")}</tbody></table></div>`:""}
  <p><button class="link" onclick="S.ST.all=!S.ST.all;render()">${all?"Show only the members that are not steady":`Show all ${a.bays+1+a.bays*a.levels.length} members`}</button></p></section>`}`}
function stOpen(id){S.ST.mem=id;const a=id.replace(/-(U\d\d|\d\d-[A-Z])$/,"");if(S.view!=="steel"||S.ST.aisle!==a){S.ST.aisle=a;go("steel")}else render();const h=$("#stRH");recShow("stRH","stBack");say(h?h.textContent:id)}
function stBack(){const id=S.ST.mem;S.ST.mem=null;render();const b=document.querySelector(`[data-stm="${id}"]`)||$("#stAH");if(b)b.focus();say("Back to the list")}
function stRecord(id){const X=Site.member(id);if(!X)return "";const {m,A,B,k}=X,a=propAisles().find(x=>x.id===m.aisle),bays=m.kind==="beam"?[m.bay]:[m.k,m.k+1].filter(b=>b>=1&&b<=a.bays);
 const when=(n,r)=>isLive()?(n===0?(r&&r.t?`${tnW()} at ${r.t}${r.recv&&r.recv!==r.t?`, arrived ${r.recv}`:""}`:tnW()):nightLabel(n)):(()=>{const ar=Site.layout().aisles.find(x=>x.id===m.aisle);return n===0&&ar.scan?`${whenTxt(ar.scan)}`:`${dayLong(n)}${ar.usual?`, about ${hhmm(ar.usual.m)}`:""}`})();
 const lim=B.lim||A.lim||LIM_DEF,over=B.known&&B.mm>lim,twice=over&&B.mm>2*lim,diff=A.known&&B.known?Math.round(Math.abs(B.mm-A.mm)*10)/10:null;
 const pts=stNights().slice().reverse().map(n=>{const r=stRead(m,n);return {t:isLive()?nightLabel(n):dayShort(n),v:r.known?r.mm:null,note:r.known?"":r.why}});
 const l=propSent("steel",id),lu=propSent("steel",id+"|unload");
 return `<section class="panel pad strec" aria-labelledby="stRH">${recBack("stBack()","stBack")}<h2 id="stRH" tabindex="-1" style="margin:0 0 .4rem">${m.kind==="beam"?`Beam under ${m.id}`:`Upright ${m.id}, ${m.k===0?"at the end before bay 01":m.k===a.bays?`at the end after bay ${pad(m.k)}`:`between bays ${pad(m.k)} and ${pad(m.k+1)}`}`}</h2>
  <p class="out" style="margin:0 0 .6rem">${stMk(k)}</p>
  ${l&&lu?sentLine(l)+sentLine(lu):`${l?sentLine(l):""}${lu?sentLine(lu):""}${whoWhen("stf","Marek","today 12:00")}<div class="acts" style="margin-top:.5rem">${l?"":`<button class="btn go sm" onclick="stSend('${id}','check')">Send as a check</button>`}${lu?"":`<button class="btn sm" onclick="stSend('${id}','unload')">Unload ${bays.length>1?"these bays":"the bay"}</button>`}</div><p class="meta" style="margin:.3rem 0 0">"Send as a check" asks the person responsible for rack safety to inspect it.</p>`}
  ${over?`<div class="strip ${twice?"red":""}" style="margin:.8rem 0 0"><b>${twice?"Unload this bay now.":"Do not reload this bay. Repair within four weeks."}</b>${twice?"It is over twice its limit, so the usual inspection rule says to take the load off at once.":"It is over its limit. That is what the usual inspection rule says for damage of this size."}${k==="over"?` It was already over the limit on ${esc(nightLabel(S.ST.from).replace(/^Last night, /,"last night, "))}.`:""}</div>`:""}
  <dl class="facts" style="margin:.9rem 0 0"><dt>${esc(nightLabel(S.ST.from))}</dt><dd>${A.known?`${A.mm} mm, ${esc(when(S.ST.from,A))}`:`Not known: ${esc(A.why)}`}${A.load?`. ${esc(A.load)}`:""}</dd>
   <dt>${esc(nightLabel(S.ST.to))}</dt><dd>${B.known?`${B.mm} mm, ${esc(when(S.ST.to,B))}`:`Not known: ${esc(B.why)}`}${B.load?`. ${esc(B.load)}`:""}</dd>
   <dt>Difference</dt><dd>${diff!=null?`${diff} mm`:"Not known"}</dd><dt>Measuring error</dt><dd>${ERR_MM} mm</dd>
   <dt>Limit</dt><dd>${lim} mm${isLive()?"":m.kind==="upright"?", a placeholder: bowed by more than 5 mm over one metre along the aisle":lim===LIM_LOADED?", a placeholder: a loaded beam's span divided by 200":", a placeholder: an empty beam that stays bent by more than 3 mm"}</dd></dl>
  ${k==="load"?`<p class="hint">The beam carried a different load on the two nights, so its readings cannot be compared. A loaded beam bends, and that is allowed.</p>`:""}
  <p class="hint"><b>This does not replace a rack inspection. It shows where to look first.</b></p>
  <div class="chartp" style="padding:.6rem 0 0"><h3 style="font-size:.9375rem;margin:0">Every night held</h3><p class="meta" style="margin:0">Drift shows as a slope and a hit as a step. A night it was not measured is a gap.</p>${lineChart("ch-st",pts,{label:`${m.id}, millimetres from its normal shape`,unit:"nights",ref:lim,refLabel:`Limit ${lim} mm`})}</div>
  <div class="twophoto">${[S.ST.from,S.ST.to].map(n=>`<div class="photo">Scan photo, ${esc(nightLabel(n).replace(/^(Last night|Tonight|Today)\b/,x=>x.toLowerCase()))}, not included in this concept</div>`).join("")}</div>
 </section>`}
function stSend(id,what){const X=Site.member(id),{m,k,B}=X,a=propAisles().find(x=>x.id===m.aisle),bays=m.kind==="beam"?[m.bay]:[m.k,m.k+1].filter(b=>b>=1&&b<=a.bays),who=$("#stfW").value,when=$("#stfD").value.trim()||"today 12:00",where=`${m.aisle} ${baysTxt(bays)}`;
 const fig=`${STS[k].w}: ${X.A.known?X.A.mm+" mm":"not known"} on ${nightLabel(S.ST.from)}, ${B.known?B.mm+" mm":"not known"} on ${nightLabel(S.ST.to)}. Limit ${B.lim||LIM_DEF} mm, measuring error ${ERR_MM} mm.`;
 if(what==="check")propTask({prop:"steel",key:id,who,when,aisle:m.aisle,where,src:"Rack movement",title:`Check ${m.kind} ${m.id}: ${low(STS[k].w)}`,
  steps:`1. Inspect the ${m.kind} ${m.id} at ${where}. ${fig}\n2. Record what you find.\n3. Keep the bay unloaded if the inspection says so.`,fixed:"A rack inspection has looked at it, and a later scan puts it within its limit.",list:[{loc:where,what:fig}]});
 else propTask({prop:"steel",key:id+"|unload",who,when,aisle:m.aisle,where,src:"Rack movement",title:`Unload ${where}: ${m.kind} ${m.id} ${low(STS[k].w)}`,
  steps:`1. Take every pallet off ${where} and put them in free locations.\n2. Put a "do not load" sign on the bay.\n3. Tell the person responsible for rack safety. ${fig}`,fixed:"The bay is empty on the next scan.",list:[{loc:where,what:"Unload, then do not reload"}]});
 say(`Sent to ${who}. It is on the Tasks page.`);render()}
// A later reading decides a check: within its limit means verified; still over after the floor said done means it needs Sam again
function steelVerdicts(){const ev=LIVE.prop.steel;S.log.forEach(l=>{if(l.prop!=="steel"||String(l.key).endsWith("|unload"))return;
 const after=ev.filter(e=>e.member===l.key&&e.seq>l.sentSeq&&!e.nights&&!(e.night<0)&&e.mm!=null);if(!after.length)return;
 const last=after.reduce((a,e)=>!a||mns(e.t)>=mns(a.t)?e:a,null);
 if(last.mm<=(last.limit||LIM_DEF)){l.ver="ok";return}if(l.rep==="done"&&l.repSeq!=null&&last.seq>l.repSeq)l.ver="bad"})}
function mountSteel(){const f=$("#stFace");if(f)f.addEventListener("click",e=>{const r=e.target.closest("[data-m]");if(r)stOpen(r.dataset.m)});if($("#v3host"))v3Mount(st3())}
