// ===================== Tier 3: Planning, suggestion cards, Safety checks, Counts =====================
// Read through Site.* only. Every list that can become work uses the same task panel as Ask.
let CATM=null;const CAT=()=>CATM||(CATM=new Map(Site.products({}).map(c=>[c.no,c])));
const once=(k,fn)=>{const c=once.c||(once.c={});return c[k]||(c[k]=fn())};

// ---------- F11. Planning: five sibling tools ----------
const PTOOLS=[["fast","Fast movers"],["cong","Congestion"],["cons","Consolidation"],["repl","Replenishment"],["rules","Slotting rules"]];
Object.assign(S.P,{shown:20,busy:10,hot:12,seq:{},rule:"all"});
function planning(){const t=S.P.tool;
 return siteHead("Planning","Suggestions worked out from last night's scan and four weeks of picks. Each one can be turned into tasks.",false)+sugCards()+
 `<h2 class="trh" id="ptH">Planning tools</h2><div class="ttabs" role="group" aria-labelledby="ptH">${PTOOLS.map(([k,w])=>`<button aria-pressed="${t===k}" onclick="plTool('${k}')">${w}</button>`).join("")}</div>
 <section class="panel pad" aria-label="${PTOOLS.find(x=>x[0]===t)[1]}" id="ptool">${t==="fast"?plFast():t==="cong"?plCong():t==="cons"?plCons():t==="repl"?plRepl():plRules()}</section>`}
function plTool(k){S.P.tool=k;S.P.shown=20;render();const b=[...document.querySelectorAll(".ttabs button")].find(x=>x.getAttribute("aria-pressed")==="true");if(b)b.focus();say(PTOOLS.find(x=>x[0]===k)[1])}
const tsum=a=>`<div class="tsum">${a.map(([n,t])=>`<div><b class="num">${n}</b><span>${t}</span></div>`).join("")}</div>`;
const moreBtn=(n,sh)=>sh<n?`<p><button class="btn sm" onclick="S.P.shown+=20;render()">Show 20 more</button> <span class="muted">Showing ${sh} of ${n0(n)}</span></p>`:"";

function plFast(){const P=fastPlan(),n=P.rows.length,sh=Math.min(S.P.shown,n),med=P.front-P.fastFront-P.slowFront-P.freeFront;
 return `<h2 style="margin:0 0 .3rem">Fast movers and the front faces</h2><p class="meta">Front faces are pick faces in bays 01 to 03, nearest the dispatch end. Fast lines are picked 15 times a day or more, slow lines less than once.</p>
 ${tsum([[n0(P.fastFront),"fast lines in front faces"],[n0(P.fastBack),"fast lines in bay 06 or further back"],[n0(P.slowFront),"slow lines in front faces"],[n0(P.freeFront),"front faces free"]])}
 <p class="hint" style="margin:0 0 .8rem">Of the ${n0(P.front)} front faces, ${P.fastFront} hold fast lines, ${med} hold other lines, ${P.slowFront} hold slow lines and ${P.freeFront} are free.</p>
 <p>The plan moves ${plural(n,"fast line")} forward, into a free face or in a swap with a slow line in the same aisle. It would save about <b>${kmTxt(P.km)}</b> of walking a shift. That is a forecast from four weeks of picks, not a measurement.</p>
 <div class="panelover">${moveTable("plfast",P.rows,sh,"Planning")}<div id="tpw-plfast">${tpanel("plfast")}</div></div>${moreBtn(n,sh)}`}

// Congestion: picks an hour in each pick aisle, from the lines in its faces, spread over the day by the site's pick profile
const HBLK=["06","08","10","12","14","16","18","20"],PROF=[.08,.16,.19,.13,.17,.14,.08,.05];
function congData(){return once("cong",()=>{const by={};Site.rows({face:true,state:"all"}).forEach(r=>{const a=by[r.aisle]||(by[r.aisle]={id:r.aisle,zone:r.zone,day:0,faces:[]});a.faces.push(r);if(r.occ||r.listed)a.day+=CAT().get(r.line).vel});
 return Object.values(by).map(a=>Object.assign(a,{h:PROF.map(p=>a.day*p/2)})).sort((x,y)=>y.day-x.day)})}
function plCong(){const A=congData(),B=S.P.busy,H=S.P.hot,top=A.slice(0,12),hot=A.filter(a=>a.h.some(v=>v>=H)),peak=top[0],pi=peak.h.indexOf(Math.max(...peak.h));
 const quiet=z=>A.filter(a=>a.zone===z&&!a.h.some(v=>v>=B)).sort((x,y)=>x.day-y.day);
 const rows=[];hot.forEach(a=>{const f=a.faces.filter(r=>r.occ&&r.cov==="scanned").sort((x,y)=>CAT().get(y.line).vel-CAT().get(x.line).vel)[0],q=quiet(a.zone).find(x=>x.faces.some(r=>!r.occ&&!r.listed&&r.cov==="scanned"));
  if(!f)return;const p=CAT().get(f.line),to=q?q.faces.find(r=>!r.occ&&!r.listed&&r.cov==="scanned"):null;
  rows.push({code:f.code,mk:"cg:"+f.code,to:to?to.code:null,aisle:a.id,line:p.no,name:p.name,vel:p.vel,what:"move",src:"Planning, congestion",title:to?`Move line ${p.no} from ${f.code} to ${to.code}, in a quieter aisle`:`No free face in a quieter aisle of Zone ${a.zone}`,
   steps:to?`1. Move line ${p.no} from ${f.code} to ${to.code}.\n2. Update its pick location in the WMS.`:"",fixed:to?`The next scan finds line ${p.no} at ${to.code}.`:"",stop:to?`Line ${p.no}, move to ${to.code}`:""})});
 TPS.plcong=()=>rows.filter(r=>r.to);
 const cls=v=>v>=H?"hot":v>=B?"hot2":"cool",word=v=>v>=H?"too busy":v>=B?"busy":"quiet";
 return `<h2 style="margin:0 0 .3rem">Congestion</h2><p class="meta">Picks an hour in each pick aisle, worked out from four weeks of picks of the lines in its faces and the site's usual pick profile across the day.</p>
 ${tsum([[hot.length,`aisles too busy at some time of day`],[peak.id,`busiest aisle, ${HBLK[pi]}:00 to ${pad(+HBLK[pi]+2)}:00`],[Math.round(peak.h[pi]),"picks an hour there at its peak"],[n0(A.filter(a=>!a.h.some(v=>v>=B)).length),"aisles quiet all day"]])}
 <div class="tctl" style="margin:.2rem 0 .6rem"><div class="fsel"><label for="cgB">Busy from</label><select id="cgB" onchange="S.P.busy=+this.value;rerender('cgB')">${[6,8,10,12].map(v=>`<option value="${v}"${B===v?" selected":""}>${v} picks an hour</option>`).join("")}</select></div>
  <div class="fsel"><label for="cgH">Too busy from</label><select id="cgH" onchange="S.P.hot=+this.value;rerender('cgH')">${[12,15,18,22].map(v=>`<option value="${v}"${H===v?" selected":""}>${v} picks an hour</option>`).join("")}</select></div></div>
 <div class="tabwrap"><div class="heat" role="grid" aria-label="Picks an hour in the 12 busiest aisles" style="grid-template-columns:3.6rem repeat(${HBLK.length},minmax(2.1rem,1fr))">
  <div role="row" style="display:contents"><span class="hl" role="columnheader">Aisle</span>${HBLK.map(h=>`<span class="hl" role="columnheader" style="justify-content:center">${h}:00</span>`).join("")}</div>
  ${top.map(a=>`<div role="row" style="display:contents"><span class="hl" role="rowheader">${a.id}</span>${a.h.map((v,j)=>`<span class="hc ${cls(v)}" role="gridcell" aria-label="${a.id}, ${HBLK[j]}:00 to ${pad(+HBLK[j]+2)}:00, ${Math.round(v)} picks an hour, ${word(v)}">${Math.round(v)}</span>`).join("")}</div>`).join("")}</div></div>
 <div class="key" style="margin:.2rem 0 1rem"><span><i class="kh hot"></i>Too busy, ${H} or more an hour</span><span><i class="kh hot2"></i>Busy, ${B} to ${H-1}</span><span><i class="kh cool"></i>Quiet</span></div>
 <h3 style="margin:0">Suggestions</h3>${rows.length?`<p class="meta">Move the busiest line out of each aisle that gets too busy, into a free face in the quietest aisle of the same zone.</p>
 <div class="panelover"><div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Aisle</th><th>Line</th><th class="num">Picks a day</th><th>From</th><th>To</th></tr></thead><tbody>
 ${rows.map(r=>`<tr data-tp="plcong" data-code="${r.code}"><td>${r.to?tickCell("plcong",r,`Choose the move of line ${r.line}`):`<span class="mark m-unk"><i aria-hidden="true"></i>No free face</span>`}</td><td>${plate(r.aisle)}</td><td><b class="num">${r.line}</b><br><span class="muted">${esc(r.name)}</span></td><td class="num">${r.vel}</td><td>${plate(r.code)}</td><td>${r.to?plate(r.to):"<span class='muted'>Nowhere quieter in this zone</span>"}</td></tr>`).join("")}</tbody></table></div><div id="tpw-plcong">${tpanel("plcong")}</div></div>`
 :`<p class="muted">No aisle reaches ${H} picks an hour, so there is nothing to suggest at this threshold.</p>`}`}

// Consolidation: part pallets of lines picked less than once a day, paired when they share line, client and expiry
function consData(){return once("cons",()=>{const c=Site.rows({part:true,state:"all"}).filter(r=>r.kind!=="block"&&CAT().get(r.line).vel<1).map(r=>Site.location(r.code));
 const g=new Map();c.forEach(r=>{const k=r.product.no+"|"+r.product.client+"|"+(r.expiry||"none");(g.get(k)||g.set(k,[]).get(k)).push(r)});
 // Nearest pairs first, so two pallets in neighbouring aisles are merged before either is sent across the site
 const an=r=>r.zone.charCodeAt(0)*1000+ +r.aisle.slice(2),pairs=[],left=[];
 g.forEach(list=>{const cs=[],used=new Set();for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)if(list[i].fill+list[j].fill<=100)cs.push([Math.abs(an(list[i])-an(list[j])),i,j]);
  cs.sort((x,y)=>x[0]-y[0]||(list[y[1]].fill+list[y[2]].fill)-(list[x[1]].fill+list[x[2]].fill));
  cs.forEach(([d,i,j])=>{if(used.has(i)||used.has(j))return;used.add(i);used.add(j);const big=list[i].fill>=list[j].fill;pairs.push({into:big?list[i]:list[j],from:big?list[j]:list[i]})});
  list.forEach((r,k)=>{if(!used.has(k))left.push(r)})});
 const byLine=new Map();c.forEach(r=>byLine.set(r.product.no,(byLine.get(r.product.no)||new Set()).add(r.expiry||"none")));
 const held=left.filter(r=>byLine.get(r.product.no).size>1).length;
 pairs.sort((x,y)=>x.into.zone.localeCompare(y.into.zone)||x.into.aisle.localeCompare(y.into.aisle)||x.from.code.localeCompare(y.from.code));
 return {cand:c,pairs,held,rows:pairs.map(p=>({code:p.from.code,mk:"cs:"+p.from.code,to:p.into.code,zone:p.into.zone,line:p.from.product.no,name:p.from.product.name,client:p.from.product.client,expiry:p.from.expiry,f1:p.from.fill,f2:p.into.fill,what:"move",src:"Planning, consolidation",
  title:`Merge the pallet at ${p.from.code} into ${p.into.code}`,steps:`1. Move the stock of line ${p.from.product.no} from ${p.from.code} onto the pallet at ${p.into.code}.\n2. Keep the expiry band together.\n3. Leave ${p.from.code} empty and update the WMS.`,
  fixed:`The next scan finds ${p.from.code} empty and ${p.into.code} about ${p.from.fill+p.into.fill}% full.`,stop:`Merge into ${p.into.code}`}))}})}
function plCons(){const D=consData(),z=S.P.cz||"",rows=D.rows.filter(r=>!z||r.zone===z),n=rows.length,sh=Math.min(S.P.shown,n);TPS.plcons=()=>D.rows;
 return `<h2 style="margin:0 0 .3rem">Consolidation of part pallets</h2><p class="meta">Pallets under half full, of lines picked less than once a day. Two pallets are paired when they hold the same line for the same client with the same expiry, and fit on one pallet.</p>
 ${tsum([[n0(D.cand.length),"part pallets under half full"],[n0(D.pairs.length),"pairs that fit on one pallet"],[n0(D.pairs.length),"locations that would be freed"],[n0(D.held),"held back: same line, different expiry"]])}
 <div class="tctl" style="margin:.2rem 0 .6rem"><div class="fsel"><label for="csZ">Zone</label><select id="csZ" onchange="S.P.cz=this.value;S.P.shown=20;rerender('csZ')"><option value="">All zones</option>${Site.layout().zones.map(x=>`<option value="${x.id}"${z===x.id?" selected":""}>${x.name}</option>`).join("")}</select></div></div>
 ${n?`<div class="panelover"><div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Move from</th><th>Onto</th><th>Line</th><th>Client</th><th>Expiry</th><th class="num">Fill</th></tr></thead><tbody>
 ${rows.slice(0,sh).map(r=>`<tr data-tp="plcons" data-code="${r.code}"><td>${tickCell("plcons",r,`Choose merging ${r.code} into ${r.to}`)}</td><td>${plate(r.code)}</td><td>${plate(r.to)}</td><td><b class="num">${r.line}</b><br><span class="muted">${esc(r.name)}</span></td><td>${esc(r.client.replace("Client ",""))}</td><td>${esc(r.expiry||"None")}</td><td class="num">${r.f1}% + ${r.f2}% = ${r.f1+r.f2}%</td></tr>`).join("")}</tbody></table></div><div id="tpw-plcons">${tpanel("plcons")}</div></div>${moreBtn(n,sh)}`
 :`<p class="muted">No part pallets pair up${z?" in this zone":""}.</p>`}`}

// Replenishment: pick faces that run out before 14:00 today, and the reserve pallet that refills each one
const MIN_AT=14*60;
function replData(){return once("repl",()=>{const lw=Site.linesWhere({kind:"reserve",state:"occupied"}),now=Site.clock().m,rows=[],notCounted=[];
 Site.find({face:true,state:"all"}).forEach(c=>{const r=Site.location(c);if(!r.cases||!r.cases.wms)return;
  if(r.cov!=="scanned"){notCounted.push(r);return}const v=r.product.vel,seen=r.cases.seen;if(!v)return;
  const out=now+Math.round(seen/(v/16)*60);if(out>=MIN_AT)return;const res=(lw.get(r.product.no-5001)||[])[0]||null;
  rows.push({code:r.code,mk:"rp:"+r.code,res,line:r.product.no,name:r.product.name,seen,wms:r.cases.wms,vel:v,out,what:"move",src:"Planning, replenishment",
   title:res?`Bring line ${r.product.no} down from ${res} to ${r.code}`:`Line ${r.product.no} has no stock in reserve`,
   steps:res?`1. Bring the pallet of line ${r.product.no} down from ${res}.\n2. Fill the pick face at ${r.code}.\n3. Confirm the move on the handheld.`:"",fixed:`The next scan finds the face at ${r.code} full and ${res||"the reserve location"} empty.`,stop:`Refill from ${res}`})});
 rows.sort((x,y)=>x.out-y.out);return {rows,notCounted}})}
const outTxt=m=>m<=Site.clock().m?"Empty now":"About "+hhmm(Math.max(0,m));
function plRepl(){const D=replData(),rows=D.rows,ok=rows.filter(r=>r.res),sh=Math.min(S.P.shown,rows.length);TPS.plrepl=()=>ok;
 return `<h2 style="margin:0 0 .3rem">Replenishment from reserve to pick</h2><p class="meta">Pick faces that will run out before ${hhmm(MIN_AT)} today at their usual rate of picks, counted from last night's scan, and the reserve pallet of the same line that would refill each one.</p>
 ${tsum([[rows.length,`faces run out before ${hhmm(MIN_AT)}`],[ok.length,"have a reserve pallet ready"],[rows.length-ok.length,"have no stock in reserve"],[D.notCounted.length,"faces not counted last night"]])}
 ${D.notCounted.length?`<div class="strip"><b>${D.notCounted.length} pick faces were not counted last night</b>They could not be seen or their aisle was not scanned, so they are not known, not full. <button class="link" onclick="locShow({state:'blocked'})">See the locations that could not be scanned</button></div>`:""}
 ${rows.length?`<div class="panelover"><div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Pick face</th><th>Line</th><th class="num">Cases, scan and WMS</th><th class="num">Picks a day</th><th>Runs out</th><th>Refill from</th></tr></thead><tbody>
 ${rows.slice(0,sh).map(r=>`<tr data-tp="plrepl" data-code="${r.code}"><td>${r.res?tickCell("plrepl",r,`Choose refilling ${r.code}`):`<span class="mark m-bad"><i aria-hidden="true"></i>No reserve</span>`}</td><td>${plate(r.code)}</td><td><b class="num">${r.line}</b><br><span class="muted">${esc(r.name)}</span></td><td class="num">${r.seen} and ${r.wms}</td><td class="num">${r.vel}</td><td class="num">${outTxt(r.out)}</td><td>${r.res?plate(r.res):"<span class='muted'>No stock in reserve</span>"}</td></tr>`).join("")}</tbody></table></div><div id="tpw-plrepl">${tpanel("plrepl")}</div></div>${moreBtn(rows.length,sh)}`
 :`<p class="muted">No pick face runs out before ${hhmm(MIN_AT)}.</p>`}`}

// Slotting rules: where stock is, compared with the site's own rules
const SRULES=[["hz","Corrosive and flammable lines are stored only in aisles E-40 to E-47"],["top","No heavy line at the top level of reserve racking"],["food","No food or drink directly below a corrosive line"]];
function rulesData(){return once("rules",()=>{const rs=Site.rows({kind:"reserve",state:"all"}).filter(r=>r.occ||r.listed),byC=new Map(rs.map(r=>[r.code,r])),free=Site.rows({kind:"reserve",state:"empty"}).filter(r=>!r.listed);
 const P=r=>CAT().get(r.line),hz=r=>/Corrosive|Flammable/.test(P(r).hazard),inHz=r=>+r.aisle.slice(2)>=40,out=[],taken=new Set();
 const dest=t=>{const d=free.find(x=>!taken.has(x.code)&&t(x));if(d)taken.add(d.code);return d?d.code:null};
 rs.forEach(r=>{const p=P(r),A=r.aisle.slice(0,2);
  if(hz(r)&&!inHz(r))out.push([r,"hz",dest(x=>inHz(x)&&!x.top)]);
  if(r.top&&p.weight==="Heavy")out.push([r,"top",dest(x=>x.aisle===r.aisle&&x.li<=2)||dest(x=>x.li<=2&&!inHz(x))]);
  if(p.hazard==="Corrosive"){const lv="ABCDEF",b=byC.get(`${r.aisle}-${pad(r.bay)}-${lv[r.li-1]}`);if(r.li>0&&b&&(P(b).cat==="Drinks"||P(b).cat==="Dry food"))out.push([b,"food",dest(x=>!inHz(x)&&x.li===b.li)])}});
 return {checked:rs.length,seen:rs.filter(r=>r.cov==="scanned").length,rows:out.map(([r,k,to])=>{const p=P(r);return {code:r.code,mk:"sr:"+r.code,rule:k,to,line:p.no,name:p.name,seen:r.cov==="scanned",what:"move",src:"Planning, slotting rules",
  title:to?`Move line ${p.no} from ${r.code} to ${to}`:`No free location that meets the rule for ${r.code}`,steps:to?`1. Move the pallet of line ${p.no} from ${r.code} to ${to}.\n2. Update the WMS.`:"",fixed:to?`The next scan finds line ${p.no} at ${to}.`:"",stop:to?`Move to ${to}`:""}})}})}
function plRules(){const D=rulesData(),k=S.P.rule,rows=D.rows.filter(r=>k==="all"||r.rule===k);TPS.plrules=()=>D.rows.filter(r=>r.to);
 return `<h2 style="margin:0 0 .3rem">Slotting rules</h2><p class="meta">Where stock is in reserve racking, compared with the site's rules. Stock the robot did not see last night is checked against the WMS only, and says so.</p>
 ${tsum([[SRULES.length,"rules on this site"],[D.rows.length,"locations that break a rule"],[n0(D.seen),"locations checked from last night's scan"],[n0(D.checked-D.seen),"checked against the WMS only"]])}
 <ul class="brk rules">${SRULES.map(([id,t])=>{const c=D.rows.filter(r=>r.rule===id).length;return `<li><button class="link" aria-pressed="${k===id}" onclick="S.P.rule=S.P.rule==='${id}'?'all':'${id}';render()">${esc(t)}</button><b class="num">${c} ${c===1?"breach":"breaches"}</b></li>`}).join("")}</ul>
 ${rows.length?`<div class="panelover"><div class="tabwrap"><table class="plist"><thead><tr><th><span class="sr">Choose</span></th><th>Location</th><th>Line</th><th>Rule broken</th><th>Seen</th><th>Move to</th></tr></thead><tbody>
 ${rows.map(r=>`<tr data-tp="plrules" data-code="${r.code}"><td>${r.to?tickCell("plrules",r,`Choose moving line ${r.line} from ${r.code}`):`<span class="mark m-unk"><i aria-hidden="true"></i>No place</span>`}</td><td>${plate(r.code)}</td><td><b class="num">${r.line}</b><br><span class="muted">${esc(r.name)}</span></td><td>${esc(SRULES.find(x=>x[0]===r.rule)[1])}</td><td>${r.seen?"Last night":"<span class='muted'>WMS only</span>"}</td><td>${r.to?plate(r.to):"<span class='muted'>No free location</span>"}</td></tr>`).join("")}</tbody></table></div><div id="tpw-plrules">${tpanel("plrules")}</div></div>`
 :`<p class="done-note">No location breaks ${k==="all"?"a rule":"this rule"}.</p>`}`}

// ---------- F14. Suggestion cards: a consolidation and a replenishment, each with its evidence and a proposed sequence ----------
const C34=r=>/^C-0[34]-/.test(r.code)&&/^C-0[34]-/.test(r.to);
function sugCards(){const C=consData(),cz=C.rows.filter(C34),czl=new Set(cz.map(r=>r.line)).size,R=replData(),ro=R.rows.filter(r=>r.res),soon=ro.filter(r=>r.out<11*60),f3=S.findings.find(f=>f.id==="F3");
 const seq=(k,items)=>{const open=S.P.seq[k],sh=open?items:items.slice(0,3);return `<ol class="seqlist">${sh.map(x=>`<li>${x}</li>`).join("")}</ol>${items.length>3?`<button class="link" aria-expanded="${!!open}" onclick="S.P.seq['${k}']=!S.P.seq['${k}'];render()">${open?"Show less":`See the whole sequence, ${items.length} steps`}</button>`:""}`};
 return `<h2 class="trh">Suggestions</h2><div class="cards">
 <section class="panel card" aria-labelledby="sgc"><p class="meta" style="margin:0">Consolidation</p><h3 id="sgc">Free ${cz.length} locations in C-03 and C-04 before Friday's delivery</h3>
  <ul class="ev"><li>${cz.length*2} part pallets of ${czl} slow lines in aisles C-03 and C-04 are under half full and pair up, two to a pallet.</li><li>Friday's delivery needs free locations in Zone C, and no picks are planned on these lines for 72 hours.</li><li>Pallets are only paired within one expiry band, so each band stays together.</li></ul>
  ${seq("cons",cz.map(r=>`Merge ${plate(r.code)} into ${plate(r.to)}, line ${r.line}, ${esc(r.expiry||"no expiry")}`))}
  <div class="acts"><button class="btn sm" onclick="sugTasks('cons')">Turn into tasks</button>${f3?` <button class="link" onclick="go('finding','F3')">Finding F3 on the Morning brief</button>`:""}</div></section>
 <section class="panel card" aria-labelledby="sgr"><p class="meta" style="margin:0">Replenishment</p><h3 id="sgr">Refill ${soon.length} pick faces before 11:00</h3>
  <ul class="ev"><li>${soon.length} pick faces run out before 11:00 at their usual rate of picks, counted from last night's scan.</li><li>Each has a pallet of the same line in reserve racking.</li><li>Picking is busiest between 10:00 and 12:00, so the refills come first.</li></ul>
  ${seq("repl",soon.map(r=>`${outTxt(r.out)}: bring line ${r.line} from ${plate(r.res)} to ${plate(r.code)}`))}
  <div class="acts"><button class="btn sm" onclick="sugTasks('repl')">Turn into tasks</button></div></section></div>`}
function sugTasks(k){const key=k==="cons"?"plcons":"plrepl";S.P.tool=k;S.P.shown=40;if(k==="cons")S.P.cz="C";
 const items=k==="cons"?consData().rows.filter(C34):replData().rows.filter(r=>r.res&&r.out<11*60);
 S.SEL[key]=new Set(items.filter(x=>!S.MADE.has(x.mk)).map(x=>x.code));render();const h=$("#tph-"+key);if(h){h.tabIndex=-1;h.focus()}say(`${S.SEL[key].size} chosen. Choose who does them, then create the tasks.`)}

// ---------- F12. Safety checks ----------
const FKW={tip:"Tipping item",rack:"Rack damage",pallet:"Pallet damage",hyg:"Hygiene",flue:"Flue space"};
const FST={new:["m-new","Waiting for review"],confirmed:["m-rec","Confirmed, not assigned"],assigned:["m-wait","With the owner"],fixed:["m-wait","Reported fixed, waiting for a scan"],verified:["m-ok","Fixed, checked by a scan"],blind:["m-unk","Reported fixed, not checked by a scan"],dismissed:["m-rule","Dismissed"]};
const FOPEN=new Set(["new","confirmed","assigned","fixed"]);
const fmk=st=>mk(FST[st][0],FST[st][1]);
const prio=p=>`<span class="prio p${p==="High"?3:p==="Medium"?2:1}"><span aria-hidden="true"><i></i><i></i><i></i></span>${p} priority</span>`;
const REASONS=["Not a real issue: the photo misleads","Within the site's limits","Already fixed","The same issue as another flag"];
Object.assign(S.F,{st:"open"});
function safety(){if(S.F.sel)return sfReview(S.F.sel);
 const fl=Site.flags(),c=Site.counts({rule:true}),unk=c.st.blocked+c.st.noscan+c.st.rule,sc=c.n-unk,open=fl.filter(f=>FOPEN.has(f.status)),oc=new Set(open.map(f=>f.code));
 const K=S.F.kind,st=S.F.st,PR={High:0,Medium:1,Low:2},SO={new:0,confirmed:1,assigned:2,fixed:3,blind:4,verified:5,dismissed:6},tm=f=>f.seen?f.seen.o*1440+f.seen.m:-1e9;
 const list=fl.filter(f=>(K==="all"||f.kind===K)&&(st==="all"||(st==="new"?f.status==="new":st==="open"?FOPEN.has(f.status):!FOPEN.has(f.status)))).sort((a,b)=>SO[a.status]-SO[b.status]||PR[a.pri]-PR[b.pri]||tm(b)-tm(a));
 const cnt=s=>fl.filter(f=>f.status===s).length;
 return siteHead("Safety checks","What the scan flagged for a person to look at, and what is still open. A flag is a photo the robot took, not a judgement: a person confirms or dismisses it.",false)+`
 ${tsum([[cnt("new"),"waiting for review"],[cnt("confirmed"),"confirmed, not assigned"],[cnt("assigned")+cnt("fixed"),"open tasks"],[cnt("verified")+cnt("blind")+cnt("dismissed"),"closed or dismissed"]])}
 <section class="panel pad" aria-labelledby="cmpH" style="margin:0 0 1rem"><h2 id="cmpH" style="margin:0 0 .2rem;font-size:1rem">The whole site</h2>
  <div class="covbar" role="img" aria-label="${oc.size} locations with an open flag, ${n0(sc-oc.size)} checked with nothing open, ${n0(unk)} could not be checked"><i class="cb-bad" style="width:${Math.max(.6,pct(oc.size,c.n,2))}%"></i><i class="cb-ok" style="width:${pct(sc-oc.size,c.n,2)}%"></i><i class="cb-blk" style="width:${pct(unk,c.n,2)}%"></i></div>
  <ul class="brk"><li><span>Locations with an open flag</span><b class="num">${oc.size}</b></li><li><span>Checked last night, nothing open</span><b class="num">${n0(sc-oc.size)}</b></li><li><span>Could not be checked: not seen, not scanned or left out by rule</span><b class="num">${n0(unk)}</b></li></ul></section>
 <div class="ttabs" role="group" aria-label="Kind of flag">${[["all","All kinds"]].concat(Object.entries(FKW)).map(([k,w])=>`<button aria-pressed="${K===k}" onclick="S.F.kind='${k}';rerender()">${w} <span class="num">${k==="all"?fl.length:fl.filter(f=>f.kind===k).length}</span></button>`).join("")}</div>
 <div class="toolbar" style="margin-top:0"><div class="fsel"><label for="sfSt">Show</label><select id="sfSt" onchange="S.F.st=this.value;rerender('sfSt')">${[["new","Waiting for review"],["open","Everything still open"],["closed","Closed or dismissed"],["all","All flags"]].map(([v,t])=>`<option value="${v}"${st===v?" selected":""}>${t}</option>`).join("")}</select></div></div>
 <p class="countline" aria-live="polite"><b>${list.length}</b> flag${list.length===1?"":"s"}</p>
 ${list.length?`<section class="panel"><ul class="flags">${list.map(f=>`<li><button class="flagb" onclick="sfOpen('${f.id}')"><span><span class="tt">${FKW[f.kind]}</span><span class="sub">${plate(f.code)}<span class="num">${f.seen?whenTxt(f.seen):"Time not known"}</span><span>${esc(f.saw)}</span></span></span>${prio(f.pri)}${fmk(f.status)}</button></li>`).join("")}</ul></section>`
 :`<div class="panel none"><h2>No flags match</h2><p>Nothing here ${st==="new"?"is waiting for review":"matches these filters"}. Locations that could not be checked are not counted as safe.</p></div>`}`}
function sfOpen(id){S.F.sel=id;S.F.dis=false;go("safety");const h=$("#sfH");if(h)h.focus()}
function sfBack(){const id=S.F.sel;S.F.sel=null;render();const b=[...document.querySelectorAll(".flagb")].find(x=>x.getAttribute("onclick").includes(id));if(b)b.focus()}
function sfReview(id){const f=Site.flag(id);if(!f){S.F.sel=null;return safety()}const r=Site.location(f.code),st=f.status,w=S.TPW["sf"+id]||(S.TPW["sf"+id]={who:"",when:"16:00 today"});
 const steps=[["Flagged",1],["Confirmed",st!=="new"&&st!=="dismissed"],["Assigned",/assigned|fixed|verified|blind/.test(st)],["Reported fixed",/fixed|verified|blind/.test(st)],["Checked by a scan",st==="verified"?"ok":st==="blind"?"unk":0]];
 return siteHead("Safety checks","",false)+`<p class="crumb"><button class="link" onclick="sfBack()">Safety checks</button> / ${FKW[f.kind]} at ${f.code}</p>
 <section class="panel pad" aria-labelledby="sfH"><h2 id="sfH" tabindex="-1" style="margin:0 0 .4rem">${FKW[f.kind]} at ${plate(f.code)}</h2><p class="out" style="display:flex;gap:1rem;flex-wrap:wrap;margin:0 0 .6rem">${fmk(st)}${prio(f.pri)}</p>
  <div class="twocol"><div><div class="photo big">Scan photo not included in this concept</div></div>
  <dl class="facts" style="margin:0"><dt>What the robot saw</dt><dd>${esc(f.saw)}</dd><dt>Seen</dt><dd>${f.seen?whenTxt(f.seen):"Not known"}</dd><dt>Location</dt><dd>${plate(f.code)} <button class="link" onclick="rkOpenLoc('${f.code}')">See it on the rack</button></dd>
   <dt>The location now</dt><dd>${smk(r.show)}</dd>${f.owner?`<dt>Owner</dt><dd>${esc(f.owner)}${f.due?`, due ${esc(f.due)}`:""}</dd>`:""}${f.reason?`<dt>Reason</dt><dd>${esc(f.reason)}</dd>`:""}</dl></div>
  <ol class="rail5" aria-label="From flag to fixed">${steps.map(([t,s])=>`<li class="${s==="ok"?"ok":s==="unk"?"unk":s?"on":""}"><div class="nd"></div>${t}${s==="unk"?"<br>not checked":s?"":"<br><span class='sr'>not yet</span>"}</li>`).join("")}</ol>
  <div id="sfAct">${st==="new"?(S.F.dis?`<div class="f"><label for="sfR">Why dismiss it</label><select id="sfR"><option value="">Choose a reason</option>${REASONS.map(x=>`<option>${x}</option>`).join("")}</select></div><div class="acts"><button class="btn sm" onclick="S.F.dis=false;render()">Cancel</button><button class="btn go sm" onclick="sfDismiss('${id}')">Dismiss the flag</button></div>`
   :`<div class="acts"><button class="btn go sm" onclick="sfDo('${id}','confirm')">Confirm it is a real issue</button><button class="btn sm" onclick="S.F.dis=true;render();$('#sfR').focus()">Dismiss with a reason</button></div>`)
   :st==="confirmed"?`<h3 style="margin:.4rem 0 .2rem">Assign it</h3><div class="toolbar" style="margin:0"><div class="fsel"><label for="sfW">Who fixes it</label><select id="sfW" onchange="S.TPW['sf${id}'].who=this.value;$('#sfGo').disabled=!this.value"><option value="">Choose</option>${PEOPLE.map(p=>`<option${w.who===p?" selected":""}>${p}</option>`).join("")}</select></div>
     <div class="fsel"><label for="sfD">By when</label><input id="sfD" type="text" value="${esc(w.when)}" oninput="S.TPW['sf${id}'].when=this.value"></div><button class="btn go sm" id="sfGo" onclick="sfAssign('${id}')"${w.who?"":" disabled"}>Assign and send</button></div>`
   :st==="assigned"?`<p class="hint">With ${esc(f.owner)}, due ${esc(f.due)}. The task is on the Tasks page and on ${esc(f.owner)}'s handheld. It closes when the floor reports it fixed and the next scan agrees. <button class="link" onclick="go('follow')">See tasks</button></p>`
   :st==="dismissed"?`<p class="hint">Dismissed: ${esc(f.reason)}. The location is still scanned every night.</p>`
   :st==="blind"?`<p class="hint">The floor reported it fixed, but the next scan could not see the load, so nobody has checked the fix. It stays open on the Tasks page.</p>`:""}</div>
  <h3 style="margin:1rem 0 .3rem">What happened</h3><ul class="fhist">${[{at:f.seen?whenTxt(f.seen):"",what:"Flagged by the scan"}].concat(f.hist).map(h=>`<li><span class="t num">${esc(h.at)}</span> ${esc(h.what)}</li>`).join("")}</ul></section>`}
function sfDo(id,a){if(a==="confirm"){Site.review(id,{status:"confirmed"},"Confirmed by Sam","today "+siteClock());say("Confirmed. Now assign it.");render();const s=$("#sfW");if(s)s.focus()}}
function sfDismiss(id){const r=$("#sfR").value;if(!r){say("Choose a reason first");$("#sfR").focus();return}Site.review(id,{status:"dismissed",reason:r},"Dismissed by Sam: "+low(r),"today "+siteClock());S.F.dis=false;say("Dismissed: "+r);render();$("#sfH").focus()}
function sfAssign(id){const f=Site.flag(id),w=S.TPW["sf"+id];if(!w.who)return;const fix={tip:"make the load safe",rack:"report the rack damage and keep the bay clear",pallet:"replace or re-wrap the pallet",hyg:"clear the location",flue:"restore the flue space"}[f.kind];
 const t=makeTasks([{code:f.code,what:"look",who:w.who,when:w.when,title:`${FKW[f.kind]} at ${f.code}: ${fix}`,steps:`1. Go to ${f.code} and look: ${low(f.saw)}.\n2. ${cap(fix)}.\n3. Report it fixed on the handheld.`,fixed:"The next scan no longer flags it.",stop:cap(fix)}],"Safety checks")[0];
 Site.review(id,{status:"assigned",owner:w.who,due:w.when,task:t.id},`Assigned to ${w.who}, due ${w.when}`,"today "+siteClock());say(`Assigned to ${w.who}. The task is on the Tasks page.`);render();$("#sfH").focus()}

// ---------- F13. Counts ----------
const KTABS=[["pick","Pick faces"],["block","Block stack"],["ptype","Pallet types"],["find","Find by product"]];
Object.assign(S.K,{pt:null});
function counts(){const K=S.K,cl=K.client,t=K.tab;
 let h=siteHead("Counts","Counts from last night's scan compared with the WMS, by location and by product. Choose a client to see only their stock.",false)+`
 <div class="toolbar"><div class="fsel"><label for="kCl">Client</label><select id="kCl" onchange="S.K.client=this.value;S.K.pt=null;rerender('kCl')"><option value="">All clients</option>${CLIENTS.map(c=>`<option${cl===c?" selected":""}>${c}</option>`).join("")}</select></div></div>`;
 if(cl){const c=Site.counts({client:cl,rule:true}),sc=c.n-c.st.blocked-c.st.noscan-c.st.rule;
  h+=tsum([[n0(c.n),`locations used by ${cl}`],[sc?pct(c.st.match,sc,1)+"%":"Not known","of those scanned match the WMS"],[n0(c.st.person+c.st.none+c.st.gone+c.st.other),"need a person or do not match"],[sc&&c.occupied?Math.round(c.fill/c.occupied)+"%":"Not known","space used in their occupied locations"]])}
 h+=`<div class="ttabs" role="group" aria-label="What to count">${KTABS.map(([k,w])=>`<button aria-pressed="${t===k}" onclick="S.K.tab='${k}';rerender()">${w}</button>`).join("")}</div>`;
 return h+`<section class="panel pad">${t==="pick"?kPick():t==="block"?kBlock():t==="ptype"?kPtype():kFind()}</section>`}
function kDiff(key,rows,unit){TPS[key]=()=>rows.map(r=>({code:r.code,what:"look",src:"Counts",title:`Count the ${unit} of line ${r.product.no} at ${r.code}`,steps:`1. Count the ${unit} at ${r.code}.\n2. Correct the WMS if the count differs.`,fixed:`The WMS and the next scan agree on the ${unit}.`,stop:`Count the ${unit}`}));
 return rows.length?`<div class="panelover"><div class="tabwrap"><table class="ctable"><thead><tr><th><span class="sr">Choose</span></th><th>Location</th><th>Line</th><th class="r">WMS</th><th class="r">Scan</th><th>Result</th></tr></thead><tbody>
 ${rows.map(r=>{const q=r.cases||r.stack,d=q.seen-q.wms;return `<tr data-tp="${key}" data-code="${r.code}"><td>${tickCell(key,r,"Choose "+r.code)}</td><td><button class="lopen" onclick="rkOpenLoc('${r.code}')" aria-label="Open ${r.code}">${plate(r.code)}</button></td><td><b class="num">${r.product.no}</b><br><span class="muted">${esc(r.product.name)}</span></td><td class="r num">${q.wms}</td><td class="r num">${q.seen}</td><td>${mk("m-bad",(d<0?`${-d} fewer`:`${d} more`)+" than the WMS")}</td></tr>`}).join("")}</tbody></table></div><div id="tpw-${key}">${tpanel(key)}</div></div>`
 :`<p class="done-note">Every ${unit==="cases"?"face":"position"} counted matches the WMS.</p>`}
function kPick(){const cl=S.K.client,rs=Site.find({face:true,state:"all",client:cl||undefined}).map(c=>Site.location(c)).filter(r=>r.cases&&(r.cases.wms||r.cases.seen)),cnt=rs.filter(r=>r.cov==="scanned"),nc=rs.filter(r=>r.cov!=="scanned"),diff=cnt.filter(r=>r.cases.seen!==r.cases.wms);
 return `<h2 style="margin:0 0 .3rem">Pick faces</h2><p class="meta">Cases in each pick face as the scan measured them, against the WMS. Only the faces that differ are listed.</p>
 ${tsum([[n0(rs.length),"pick faces with stock"],[n0(cnt.length-diff.length),"match the WMS"],[n0(diff.length),"differ from the WMS"],[n0(nc.length),"not counted last night"]])}
 ${nc.length?`<p class="hint" style="margin:0 0 .8rem">${nc.length} faces were not counted: ${nc.filter(r=>r.cov==="blocked").length} could not be seen and ${nc.filter(r=>r.stale).length} are in aisles that were not scanned. They are not known, not right.</p>`:""}${kDiff("kpick",diff,"cases")}`}
function kBlock(){const cl=S.K.client,rs=Site.find({kind:"block",state:"all",client:cl||undefined}).map(c=>Site.location(c)).filter(r=>r.stack&&(r.stack.wms||r.stack.seen)),cnt=rs.filter(r=>r.cov==="scanned"),diff=cnt.filter(r=>r.stack.seen!==r.stack.wms),lanes=[...new Set(rs.map(r=>r.aisle))];
 const rule=Site.counts({kind:"block",state:"rule",rule:true}).n;
 return `<h2 style="margin:0 0 .3rem">Block stack</h2><p class="meta">Stacks of pallets on the floor, in lanes of ${aisleRec("F-01").bays} positions. The scan counts the stacks in each position.</p>
 ${tsum([[n0(rs.length),"positions with stock"],[n0(cnt.length-diff.length),"match the WMS"],[n0(diff.length),"differ from the WMS"],[n0(rs.length-cnt.length),"not counted last night"]])}
 <div class="tabwrap"><table class="ctable" style="margin-bottom:1rem"><thead><tr><th>Lane</th><th class="r">Positions</th><th class="r">Stacks, WMS</th><th class="r">Stacks, scan</th><th class="r">Differ</th></tr></thead><tbody>
 ${lanes.map(l=>{const L=rs.filter(r=>r.aisle===l),C=L.filter(r=>r.cov==="scanned");return `<tr><td>${plate(l)}</td><td class="r num">${L.length}</td><td class="r num">${L.reduce((s,r)=>s+r.stack.wms,0)}</td><td class="r num">${C.length<L.length?`${C.reduce((s,r)=>s+r.stack.seen,0)} <span class="muted">(${L.length-C.length} not counted)</span>`:C.reduce((s,r)=>s+r.stack.seen,0)}</td><td class="r num">${C.filter(r=>r.stack.seen!==r.stack.wms).length}</td></tr>`}).join("")}</tbody></table></div>
 ${rule?`<p class="hint" style="margin:-.4rem 0 .8rem">${rule} positions in lanes left out by rule are counted by hand and are not here.</p>`:""}
 <h3 style="margin:0 0 .3rem">Positions that differ</h3><p class="meta">Each record keeps its past readings under History.</p>${kDiff("kblock",diff,"stacks")}`}
function kPtype(){const cl=S.K.client,zs=Site.layout().zones,T=PTYPES.map((w,k)=>{const cs=Site.find({ptype:k,state:"all",client:cl||undefined}),by={};zs.forEach(z=>{by[z.id]=0});cs.forEach(c=>{by[c.charAt(0)]++});return {w,k,n:cs.length,by,cs}}),pt=S.K.pt;
 const hired=T.filter(x=>/Hired/.test(x.w)),stale=Site.counts({state:"noscan",client:cl||undefined}).n;
 let sel="";if(pt){const x=T[pt.k],cs=x.cs.filter(c=>!pt.z||c.charAt(0)===pt.z),sh=cs.slice(0,60);
  sel=`<h3 id="ptH" tabindex="-1" style="margin:1rem 0 .3rem">${esc(x.w)}${pt.z?`, Zone ${pt.z}`:""}: ${n0(cs.length)} locations</h3><ul class="plates">${sh.map(c=>`<li><button class="lopen" onclick="rkOpenLoc('${c}')" aria-label="Open ${c}">${plate(c)}</button></li>`).join("")}</ul>${cs.length>sh.length?`<p class="hint">Showing the first ${sh.length}. <button class="link" onclick="locShow({state:'all'})">Open Locations</button> to see every location.</p>`:""}`}
 return `<h2 style="margin:0 0 .3rem">Pallet types</h2><p class="meta">The type of pallet in each location, from its most recent reading. Hired pool pallets go back to the pool company, so they are counted by colour.</p>
 ${tsum([[n0(T.reduce((s,x)=>s+x.n,0)),"pallets classified"],[n0(hired.reduce((s,x)=>s+x.n,0)),"hired pool pallets"],[n0(hired[0].n),"blue pool pallets"],[n0(hired[1].n),"red pool pallets"]])}
 ${stale?`<p class="hint" style="margin:0 0 .8rem">${stale} of these locations were not scanned last night, so their type comes from an older reading.</p>`:""}
 <div class="tabwrap"><table class="ctable"><thead><tr><th>Type</th>${zs.map(z=>`<th class="r">${z.id}</th>`).join("")}<th class="r">All</th></tr></thead><tbody>
 ${T.map(x=>`<tr><td>${esc(x.w)}</td>${zs.map(z=>`<td class="r num">${x.by[z.id]?`<button class="link" onclick="S.K.pt={k:${x.k},z:'${z.id}'};render();$('#ptH').focus()" aria-label="${esc(x.w)} in Zone ${z.id}: ${x.by[z.id]} locations">${n0(x.by[z.id])}</button>`:"0"}</td>`).join("")}<td class="r num"><button class="link" onclick="S.K.pt={k:${x.k},z:''};render();$('#ptH').focus()" aria-label="${esc(x.w)}, all zones: ${x.n} locations">${n0(x.n)}</button></td></tr>`).join("")}</tbody></table></div>${sel}`}
const KF={text:"",cat:"",weight:"",hazard:"",batch:"",exp:""};
function kFind(){const q=S.K.q=Object.assign({},KF,S.K.q),cl=S.K.client,any=q.text||q.cat||q.weight||q.hazard||q.batch||q.exp,cats=[...new Set(ITEMS.map(x=>x[0]))];
 const sel=(id,lab,k,opts)=>`<div class="fsel"><label for="${id}">${lab}</label><select id="${id}" onchange="kfSet('${k}',this.value,'${id}')"><option value="">Any</option>${opts.map(([v,t])=>`<option value="${esc(v)}"${q[k]===String(v)?" selected":""}>${esc(t)}</option>`).join("")}</select></div>`;
 let h=`<h2 style="margin:0 0 .3rem">Find by product</h2><p class="meta">Find stock by its line number or name, its kind, how it is stored, its batch or its expiry, down to the location.</p>
 <form class="toolbar" onsubmit="return false" style="margin-top:.2rem"><div class="fsel"><label for="kfT">Line number or name</label><input id="kfT" type="search" value="${esc(q.text)}" oninput="kfType(this.value)" placeholder="For example 5512 or rice"></div>
  ${sel("kfC","Kind of product","cat",cats.map(c=>[c,c]))}${sel("kfW","Weight","weight",[["Heavy","Heavy"],["Medium","Medium"],["Light","Light"]])}${sel("kfH","Storage condition","hazard",[["None","No hazard"],["Irritant","Irritant"],["Corrosive","Corrosive"],["Flammable","Flammable"]])}
  <div class="fsel"><label for="kfB">Batch</label><input id="kfB" type="search" size="7" value="${esc(q.batch)}" oninput="kfType(this.value,'batch')" placeholder="L5512C"></div>${sel("kfE","Expires in","exp",MONTHS.slice(2,8).map((m,j)=>[j+2,m+" 2027"]))}</form>`;
 if(!any)return h+`<p class="muted">Choose or type at least one thing to find. The results show each line, where it is stored and a plan of the site.</p>`;
 let locs;if(q.batch||q.exp){const f={state:"all",held:true,client:cl||undefined};if(q.batch)f.batch=q.batch.toUpperCase();if(q.exp)f.exp=+q.exp;locs=Site.rows(f)}
 const lines=Site.products({text:q.text,client:cl,cat:q.cat,weight:q.weight,hazard:q.hazard}),lw=once("held",()=>Site.linesWhere({held:true,state:"all"}));
 const res=lines.map(p=>({p,codes:locs?locs.filter(r=>r.line===p.no).map(r=>r.code):(lw.get(p.no-5001)||[])})).filter(x=>x.codes.length).sort((x,y)=>y.codes.length-x.codes.length);
 const pick=S.K.pick&&res.find(x=>x.p.no===S.K.pick)||res[0];
 if(!res.length)return h+`<p class="muted" role="status">No stock on the site matches. Lines that exist but hold no location are not listed.</p>`;
 const top=res.slice(0,30);
 h+=`<p class="countline" role="status"><b>${n0(res.length)}</b> line${res.length===1?"":"s"} in ${n0(res.reduce((s,x)=>s+x.codes.length,0))} locations${res.length>top.length?`. Showing the ${top.length} with the most locations`:""}.</p>
 <div class="twocol"><div class="tabwrap"><table class="ctable"><thead><tr><th>Line</th><th>Client</th><th>Stored as</th><th class="r">Locations</th></tr></thead><tbody>
 ${top.map(x=>`<tr${x===pick?' class="on"':""}><td><button class="link" aria-pressed="${x===pick}" onclick="S.K.pick=${x.p.no};render()">${x.p.no}</button><br><span class="muted">${hiTxt(x.p.name,q.text&&isNaN(q.text)?x.p.name.toLowerCase().indexOf(q.text.toLowerCase()):-1,q.text.length)}</span></td><td>${esc(x.p.client.replace("Client ",""))}</td><td>${esc(x.p.cat)}, ${low(x.p.weight)}${x.p.hazard!=="None"?", "+low(x.p.hazard):""}</td><td class="r num">${x.codes.length}</td></tr>`).join("")}</tbody></table></div>
 <div>${miniMap(pick)}</div></div>`;
 return h}
function miniMap(x){const lay=Site.layout(),by={};x.codes.forEach(c=>{const a=aisleIdOf(c);by[a]=(by[a]||0)+1});const sh=x.codes.slice(0,24);
 return `<h3 style="margin:0 0 .2rem">Line ${x.p.no}: where it is</h3><p class="meta">${esc(x.p.name)}. ${plural(x.codes.length,"location")} in ${plural(Object.keys(by).length,"aisle")}.</p>
 <div class="mmap" role="img" aria-label="Plan of the site with ${Object.keys(by).length} aisles marked: ${esc(Object.keys(by).slice(0,12).join(", "))}${Object.keys(by).length>12?" and more":""}">${lay.zones.map(z=>`<div class="mz"><span class="mzl">${z.id}</span>${lay.aisles.filter(a=>a.zone===z.id).map(a=>`<i class="${by[a.id]?"hit":""}">${by[a.id]?by[a.id]:""}</i>`).join("")}</div>`).join("")}</div>
 <p class="hint" style="margin:.2rem 0 .5rem">A filled square is an aisle that holds this line, with how many of its locations do.</p>
 <ul class="plates">${sh.map(c=>{const r=Site.location(c);return `<li><button class="lopen" onclick="rkOpenLoc('${c}')" aria-label="Open ${c}">${plate(c)}</button>${r.batch?`<span class="muted num">${r.batch}${r.expiry?", "+esc(r.expiry):""}</span>`:`<span class="muted">${esc(r.occ==="Empty"?"Listed, found empty":r.occ)}</span>`}</li>`}).join("")}</ul>${x.codes.length>sh.length?`<p class="hint">And ${x.codes.length-sh.length} more.</p>`:""}`}
let KFT=null;
function kfType(v,k){clearTimeout(KFT);KFT=setTimeout(()=>{S.K.q[k||"text"]=v;S.K.pick=null;rerender(k==="batch"?"kfB":"kfT");const el=$(k==="batch"?"#kfB":"#kfT");if(el){const n=el.value.length;el.setSelectionRange(n,n)}},250)}
function kfSet(k,v,id){S.K.q[k]=v;S.K.pick=null;rerender(id)}
