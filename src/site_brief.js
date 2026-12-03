// ===================== The brief: coverage at the head, the numbers as buttons, and what was found in the building =====================
// Stage 1 of "the brief, then the logbook" (2 December). Every fact here comes from the same data and functions the
// pages use (the brief's own counts, Site.floor, Site.signal, Site.steel, propSent and taskState), so the brief and the
// pages cannot disagree. Nothing here is written a second time.

// The icon of a page, as the menu draws it
const navIcon=v=>{const s=document.querySelector(`.nav button[data-v="${v}"] svg.ni`);return s?s.outerHTML.replace('class="ni"','class="bfi"'):""};

// The head of the panel: how much the robot saw, in the words each scenario uses, with the bar and the way to Coverage
function bfCover(){const live=S.sc==="live",stale=S.sc==="stale";
 const total=live?liveTotal():18700,done=live?Object.keys(LIVE.scans).length:stale?11960:18420;
 const num=live?String(done):n0(done),lab=live?`of ${liveTotal()} locations scanned so far`:stale?"locations scanned":"of 18,700 locations scanned";
 const miss=Math.max(0,total-done),pc=total?Math.round(Math.min(1,done/total)*1000)/10:0;
 return `<div class="bcov"><p class="bcovh"><b class="num">${num}</b> <span>${lab}</span></p>${miss?`<button class="link bcovl" onclick="go('coverage')">${n0(miss)} not scanned, see Coverage</button>`:""}</div>
 <div class="covbar bbar" role="img" aria-label="${num} ${lab}"><i class="cb-scan" style="width:${pc}%"></i>${pc<100?`<i class="cb-nos" style="width:${Math.round((100-pc)*10)/10}%"></i>`:""}</div>`}

// The row of buttons: what waits for a person. The first two stay on the brief, the last three open Tasks.
// Two labelled groups. Decisions: the findings on stock, and the building rows with no task yet, so each goes down as
// one is sent. Tasks: the three task states, counted as the Tasks page counts them (tasks only). The words "Decisions"
// and "Tasks" are plain text; each segment's name carries its group.
function bfNums(n,nb){const stale=S.sc==="stale";
 const cnt=k=>S.log.filter(l=>tState(l)===k).length,wait=cnt("wait"),again=cnt("again"),blind=cnt("blind");
 // Tiles, as on Tasks: the number above its label, the label with its state's mark and the number in that state's colour.
 // Both Decisions take the mark and colour of "Needs a decision".
 const B=(g,num,lab,k,to,mc,cc)=>`<button class="bbtn" onclick="bfGo('${k}')" aria-label="${g}: ${num} ${lab}, ${to}"><b class="num bn-${cc}">${num}</b><span><span class="mark ${mc}" aria-hidden="true"><i></i></span>${lab}</span></button>`;
 return `<div class="bgroups"><div class="bgset"><span class="bglab" aria-hidden="true">Decisions</span><div class="bgrp">${B("Decisions",n,"on stock","list","go to the list","m-new","need")}${stale?"":B("Decisions",nb,"on the building","bld","go to the list","m-new","need")}</div></div>
  <div class="bgset bgt"><span class="bglab" aria-hidden="true">Tasks</span><div class="bgrp">${B("Tasks",wait,"waiting for a scan","wait","open Tasks","m-wait","wait")}${B("Tasks",again,again===1?"needs you again":"need you again","again","open Tasks","m-bad","again")}${B("Tasks",blind,"could not be checked","blind","open Tasks","m-unk","blind")}</div></div></div>`}

// Where each segment leads: the findings, the building block, or Tasks at the top, showing only the tasks it counts
function bfGo(k){
 if(k==="list"){const r=document.querySelector("#app .finds .find");if(r){const p=r.closest(".panel");if(p)p.scrollIntoView({block:"nearest"});r.focus({preventScroll:true})}else{const h=$("#app h1");h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:"nearest"})}return}
 if(k==="bld"){const h=$("#bldH");if(h){h.closest("section").scrollIntoView({block:"start"});h.focus({preventScroll:true})}return}
 tfOpen(k)}

// What Floor, Signal and Rack movement show as present at the latest scan. Floor: what is on the floor, new, still there
// or back. Signal: each stretch with no signal. Rack movement, against the scan before: each member past the limit, and
// each that moved. An item that has gone stays if a task was sent for it, with the state its page shows.
// g orders them: new at the latest scan, then Rack movement past the limit, then Floor, then Signal, then moved. Among
// the new ones the latest report comes first (t, its time in a live run), so a new row appears at the top of the block.
function bldItems(){const out=[],live=isLive(),tm=t=>t?mns(t):0;
 Site.floor().forEach(m=>{const l=propSent("floor",m.id);if(!m.st.on&&!l)return;const f=fmFacts(m);
  out.push({page:"floormap",pn:"Floor",key:m.id,g:m.st.k==="new"?0:2,t:live&&m.tonight?tm(m.tonight.t):0,head:`${FLK[m.kind].w} at ${fmWhere(m)}`,place:m.aisle,state:fmMark(m.st),
   detail:f.size!=null?`About ${f.size} square metres`:"",tasks:l?[["",l]]:[]})});
 Site.signal({per:1}).runs.forEach(r=>{const l=propSent("signal",r.key);if(r.level!=="none"&&!l)return;const f=r.fig,bays=baysTxt(rng(r.b0,r.b1));
  let t=0;if(live){const X=sigLive();for(let b=r.b0;b<=r.b1;b++){const o=X.tonight.get(r.aisle+"|"+b);if(o)t=Math.max(t,tm(o.t))}}
  out.push({page:"signal",pn:"Signal",key:r.key,g:r.level==="none"&&f.since===0&&f.nights===1?0:3,t,head:`${r.level==="none"?"No signal":r.level==="weak"?"Weak signal":"Signal not known"} in ${r.aisle}, ${bays}`,place:r.aisle,
   state:mk(r.level==="none"?"m-red":r.level==="weak"?"m-weak":"m-unk",SIGW[r.level]),detail:r.level==="none"&&f.out?`Out of contact ${tnW()}: ${f.out} minutes`:"",tasks:l?[["",l]]:[]})});
 Site.steel({from:-1,to:0}).list.forEach(x=>{const k=x.k,m=x.m,lc=propSent("steel",m.id),lu=propSent("steel",m.id+"|unload");
  if(!(k==="movedover"||k==="over"||k==="moved")&&!lc&&!lu)return;const name=m.kind==="beam"?`Beam under ${m.id}`:`Upright ${m.id}`,lim=x.B.lim||x.A.lim||LIM_DEF;
  out.push({page:"steel",pn:"Rack movement",key:m.id,g:k==="movedover"?0:k==="over"?1:4,t:live?tm(x.B.t):0,head:k==="movedover"||k==="over"?`${name} is past the limit`:k==="moved"?`${name} moved`:name,place:m.aisle,
   state:stMk(k),detail:x.B.known?`${x.B.mm} mm, limit ${lim} mm`:"",tasks:[lc?["Check",lc]:null,lu?["Unload",lu]:null].filter(Boolean)})});
 return out.map((x,i)=>Object.assign(x,{i})).sort((a,b)=>a.g-b.g||(a.g===0?b.t-a.t:0)||a.i-b.i)}

// The last column: no task yet, or what was sent and to whom, then what Tasks says about it
const bfTask=x=>x.tasks.length?x.tasks.map(([w,l])=>`<span class="bft">${w?`${w} sent`:"Sent"} to ${esc(l.owner)}</span>${taskState(l)}`).join(""):`<span class="muted">No task yet</span>`;

// The block under the findings: a notch quieter than the findings above it. A row opens its item on its own page.
function bfBlock(items){const live=S.sc==="live",n=items.length,sent=items.filter(x=>x.tasks.length).length,show=items.slice(0,6),more=n-show.length;
 return `<section class="panel bld" aria-labelledby="bldH"><div class="bldh"><h2 id="bldH" tabindex="-1">Also found in the building</h2>
  ${n?`<p class="bldc">${n} found. ${sent?`${sent} sent as ${sent>1?"tasks":"a task"}.`:"No task sent yet."}</p>`:""}<p class="livenote bldn">${live?"A proposal":"A proposal, shown with sample data"}</p></div>
 ${n?`<div class="bfh" aria-hidden="true"><span></span><span>Finding</span><span>State</span><span>Task</span></div>
 <ol class="blds">${show.map(x=>`<li><button class="bfind" data-bk="${esc(x.key)}" onclick="bfOpen('${x.page}','${x.key}')">
   <span class="rk">${navIcon(x.page)}</span>
   <span><span class="tt">${esc(x.head)}</span><span class="wh">${plate(x.place)}<span>${x.pn}</span></span></span>
   <span class="im">${x.state}${x.detail?`<span>${esc(x.detail)}</span>`:""}</span>
   <span class="st">${bfTask(x)}</span></button></li>`).join("")}</ol>
 <p class="pfoot">${more>0?`<span class="muted">${more} more.</span> `:""}${typeof lgTodayN==="function"?(c=>`<button class="link" onclick="lgShow({per:1,kind:'bld'})" aria-label="See all ${c} of today's findings in the building, in the logbook">See all ${c} today</button>`)(lgTodayN("bld")):""}</p>`
 :`<p class="bnone">Nothing found in the building yet.</p>`}</section>`}

// A row opens its item on its own page with the record open, as if the person had pressed it there
function bfOpen(page,key){
 if(page==="floormap"){S.FM.sel=key;S.FM.bring=key;go("floormap");recShow("fmH","fmBack");return}
 if(page==="signal"){S.SG.per=1;S.SG.sel=key;S.SG.bring=key;S.SG.form=null;go("signal");recShow("sgRH","sgBack");return}
 if(page==="steel"){S.ST.from=-1;S.ST.to=0;S.ST.all=false;stOpen(key)}}
