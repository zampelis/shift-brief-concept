/* ===================== Shift plan and Rules: an idea of our own =====================
   The shift plan from Shift-calendar-4, as its own page. Everything stays inside one function: the page's names are
   untouched apart from VIEWS (two views, shiftplan and rules) and SITEV, which it joins so that live events do not redraw
   it. Ids start with sp-, the plan's own classes with sp-, and the reference stylesheet's classes keep their names.
   The plan keeps its own sample data and its own clock.
   Levels (7 December, step 3): Aisle, Area, Site and Network share one sheet. The time column, its rows and the now line stay
   where the Area level has them; only what is right of the time column changes. The level and the open aisle are state. */
(()=>{
let root=null;
const handlers=[],on=(type,fn,capture)=>handlers.push([type,fn,capture]);
const $=id=>document.getElementById('sp-'+id);
let zones;const baseZones={'B-12':'Packing','B-14':'Reserve','B-16':'Reserve','B-18':'Dispatch'};
const format=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
let tasks,passes,now,view,item,queue,selected,proposed,replanned,msg;
const btn=(act,label,cls='',extra='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" '+extra+'>'+label+'</button>';
let timer=null, appliedAt=null, originalPasses;function pause(){clearInterval(timer);timer=null;const p=$('play');if(p)p.textContent='Play shift'}
let activeRuleVersion=3, activeLimit=25;
/* Step 4: the network's standard allowance; a looser draft is asked for, not saved. Behaves like these: its panel, a top that
   fades in after the fold, and the aisles proposed for the rule */
const STANDARD=25;let request=null,likeOpen=false,likeFade=false,likeProposed={};
/* Step 5: what the network approved for North (null until it approves a value), each approval kept for History, and the
   value above which a draft asks first: the standard, or North's approved value when it has one */
/* Step 5, the plan keeps its place: the grid's end when the case starts sets its scale for good, and the draft line
   slides up only when it appears on the plan */
let baseEnd=960,lastDraftKey=null;
let approved=null,approvals=[];const allowedUpTo=()=>approved===null?STANDARD:Math.max(STANDARD,approved);
let limit=activeLimit, editorOpen=false, impactOnly=false, trial=null;
let area='Reserve', show={location:true,parcel:true,pass:true}, startAt=0;
let level='area',openAisle='',lastAisle='',aisleScroll=null,areaScroll={},ruleLevel='area',netChoice='',hoverCheck='',hoverFrom='',sweepAt=0;
const countWord=(n,w)=>n+' '+w+(n===1?'':'s');
function comparisons(){
 return tasks.filter(t=>zones[t.lane]==='Reserve'&&t.kind==='location').map(t=>{
  const pass=passes[t.lane],delay=pass-t.due;
  const before=!t.done&&delay>activeLimit,after=!t.done&&delay>limit;
  return {t,pass,delay,before,after,changed:before!==after}
 })
}
function preview(){
 const rows=comparisons(),changed=rows.filter(r=>r.changed);
 const table=rows.map(r=>'<tr class="'+(r.changed?'sp-diff':'')+'"><th>'+r.t.id+' <span class="plate">'+r.t.lane+'</span></th><td>'+format(r.t.due)+'</td><td>'+format(r.pass)+'</td><td>'+(r.before?'Request':'No request')+'</td><td>'+(r.after?'Request':'No request')+'</td></tr>').join('');
 return '<p aria-live="polite"><b>'+(changed.length?countWord(changed.length,'check')+' change':'No current checks change')+'</b>, '+rows.filter(r=>r.after).length+' would request a pass</p><div class="sp-rowscroll"><table class="sp-table"><caption>Checks at '+format(now)+'</caption><thead><tr><th>Check</th><th>Due</th><th>Pass</th><th>Active</th><th>Preview</th></tr></thead><tbody>'+table+'</tbody></table></div>'
}
/* The rule's version status and its three buttons, in the rule title row */
/* A site may tighten freely: a draft equal to the network standard or tighter goes live when it is saved. A looser draft is
   asked for: the live version stays until the network approves it (7 December, step 4) */
const versionState=()=>request?'<span class="mark m-wait"><i aria-hidden="true"></i>Version '+request.version+' asked for, waiting for the network</span>':limit!==activeLimit?'<span class="mark m-plan"><i aria-hidden="true"></i>Draft of version '+(activeRuleVersion+1)+'</span>':'<span class="meta">Version '+activeRuleVersion+' is live</span>';
function versionBar(){const draft=limit!==activeLimit;return '<span class="sp-vstate">'+versionState()+'</span>'+(request?btn('seeRequest','See the request','btn'):'')+'<span class="sp-grow"></span>'+btn('discardDraft','Discard','btn',draft?'':'disabled')+(request?btn('withdraw','Withdraw','btn'):btn('saveDraft',draft&&limit>allowedUpTo()?'Ask for approval':'Save as version '+(activeRuleVersion+1),'btn',draft?'':'disabled'))+btn('plan','Show on plan','btn go')}
/* Changing the number takes a request back */
function takeBack(){if(!request||limit===request.value)return;msg='The request for version '+request.version+' is withdrawn. Version '+activeRuleVersion+' stays live.';request=null;const n=$('notice');if(n)n.textContent=msg}
function editor(){return '<aside class="panel pad"><h2>Request another pass</h2><label>When predicted delay exceeds <input id="sp-limit" type="number" min="0" max="180" step="1" value="'+limit+'"> minutes</label><div id="sp-comparison">'+preview()+'</div>'+btn('impact','See impact on map','btn sm')+'</aside>'}
function startTrial(){
 const rows=comparisons().filter(r=>r.after);
 trial={limit,start:now,rows:rows.map(r=>({id:r.t.id,lane:r.t.lane,pass:r.pass,scan:null,match:false,verified:null})),delay:0};
}
function trialPanel(){
 if(!trial)return '';
 const r=trial,waiting=r.rows.filter(t=>t.scan===null);
 const next=waiting.slice().sort((a,b)=>a.pass-b.pass)[0];
 return '<section class="sp-trial panel pad"><h2>Simulation results</h2><p class="meta">Draft '+r.limit+' min, started '+format(r.start)+'. Simulated floor checks reported at start.</p>'+
 (next?'<div class="sp-bar"><label class="sp-inline" for="sp-trialDelay">Next pass delay</label><select id="sp-trialDelay">'+[0,5,15,30].map(n=>'<option value="'+n+'" '+(n===r.delay?'selected':'')+'>'+n+' min</option>').join('')+'</select>'+btn('scanMatch','Simulate matching scan in '+next.lane,'btn sm')+btn('scanMiss','Simulate obstructed scan','btn sm')+'</div>':'')+
 '<div class="sp-rowscroll"><table class="sp-table"><thead><tr><th>Check</th><th>Requested</th><th>Robot observation</th><th>Verification</th></tr></thead><tbody>'+r.rows.map(t=>'<tr><th>'+t.id+' <span class="plate">'+t.lane+'</span></th><td>'+format(r.start)+'</td><td>'+(t.scan===null?'Awaiting scan':format(t.scan)+(t.match?', matched':', obstructed'))+'</td><td>'+(t.verified===null?mark(OPEN.location):mark(LOOK.Verified,'Verified by scan at '+format(t.verified)))+'</td></tr>').join('')+'</tbody></table></div>'+(!r.rows.length?'<p>No checks requested a pass.</p>':'')+'</section>'
}
function observeTrial(match){
 const next=trial.rows.filter(t=>t.scan===null).sort((a,b)=>a.pass-b.pass)[0];if(!next)return;
 const time=Math.max(next.pass,trial.start+1,...trial.rows.map(t=>t.scan||0))+trial.delay;
 trial.rows.filter(t=>t.lane===next.lane&&t.scan===null).forEach(t=>{t.scan=time;t.match=match;if(match)t.verified=time});trial.delay=0;
}
function reset(){activeRuleVersion=3;activeLimit=25;request=null;likeOpen=false;likeProposed={};approved=null;approvals=[];area='Reserve';level='area';openAisle='';lastAisle='';aisleScroll=null;areaScroll={};ruleLevel='area';netChoice='';hoverCheck='';hoverFrom='';sweepAt=0;show={location:true,parcel:true,pass:true};mapMinute=null;mapAlternative=false;eventMinute=null;pinned='';peer='';routeDraft=false;extraChecks=[];stopTrace();limit=activeLimit;trial=null;editorOpen=false;impactOnly=false;mapPick='';showRobot=false;pause();planOffset=0;zones={...baseZones};appliedAt=null;wkReset();const route=$('scenario').value==='route';now=route?810:852;startAt=now;view='lanes';queue=null;selected=route?'B-14':'B-12';item=null;proposed=false;replanned=false;msg='';
passes=route?{'B-12':825,'B-14':870,'B-16':875,'B-18':880}:{'B-12':865,'B-14':870,'B-16':880,'B-18':890};
const add=(id,lane,due,kind='location',done=false)=>({id,lane,due,kind,done,owner:kind==='parcel'?'Packing':'Inventory control'});
tasks=route?[add('00417','B-14',840),add('00422','B-14',845),add('00431','B-16',855),add('00435','B-12',850),add('00448','B-18',900),add('00451','B-12',820,'location',true)]:[add('P-417','B-12',840,'parcel'),add('P-418','B-12',875,'parcel'),add('00417','B-14',885),add('00431','B-16',900),add('00448','B-18',910),add('P-419','B-12',840,'parcel',true)];if($('scenario').value==='scale'){
 for(let i=0;i<56;i++){const lane='B-'+(20+i);zones[lane]='Reserve';passes[lane]=i<26?855+(i%10)*7:826+i;tasks.push(add('L-'+(510+i),lane,840+(i%7)*12))}
}originalPasses={...passes};tasks.forEach(t=>{t.verifiedAt=t.done?t.due-5:null});baseEnd=planBounds();seek(now)}
function state(t,plan=passes){if(t.done)return 'Verified';if(now>t.due)return 'Overdue';if(t.kind==='location'&&plan[t.lane]>t.due)return 'At risk';return 'Open'}
function tone(s){return ({Verified:'ok',Overdue:'over','At risk':'warn'})[s]||'soft'}
function summary(list){return ['Overdue','At risk','Open','Verified'].map(s=>[s,list.filter(t=>state(t)===s).length])}
/* How a status reads: a shape and a word. Open splits by who is awaited: a person for parcel checks, the robot for location checks. */
const LOOK={Overdue:['m-red','Past its deadline','past its deadline','past their deadline'],'At risk':['m-bad','At risk','at risk','at risk'],Verified:['m-ok','Verified by scan','verified by scan','verified by scan']};
const OPEN={parcel:['m-new','Still to do','still to do','still to do'],location:['m-wait','Waiting for the scan','waiting for the scan','waiting for the scan']};
function look(t,plan){const s=state(t,plan);return s==='Open'?OPEN[t.kind==='parcel'?'parcel':'location']:LOOK[s]}
function mark(l,word,cls=''){return '<span class="mark '+l[0]+(cls?' '+cls:'')+'"><i aria-hidden="true"></i>'+(word??l[1])+'</span>'}
function tally(list,plan){return [LOOK.Overdue,LOOK['At risk'],OPEN.parcel,OPEN.location,LOOK.Verified].map(l=>[l,list.filter(t=>look(t,plan)===l).length])}
const counted=([l,n])=>mark(l,n+' '+(n===1?l[2]:l[3]));
function detail(t){return btn('task',t.id+' '+mark(look(t)),'btn sm','data-id="'+t.id+'"')}
function inspect(t){changeScope(true,t.lane,t.id)}
function plan(){return {...passes,'B-14':825,'B-16':835,'B-12':860}}
function overview(){const route=$('scenario').value==='route',pending=tasks.filter(t=>!t.done);const risk=pending.filter(t=>state(t)==='At risk');
return '<div class="sp-two"><section class="panel pad"><h2>Shift coverage</h2><ul class="sp-list">'+Object.entries(zones).map(([lane,z])=>{const ts=tasks.filter(t=>t.lane===lane);return '<li><div><p><span class="plate">'+lane+'</span> '+z+'</p><p class="sp-marks">'+tally(ts).filter(x=>x[1]).map(counted).join('')+'</p></div>'+btn('lane','Inspect aisle','btn sm','data-lane="'+lane+'" aria-label="Inspect aisle '+lane+'"')+'</li>'}).join('')+'</ul></section><section class="panel pad"><h2>Needs a decision</h2>'+(route?'<div class="sp-risk"><p>'+mark(LOOK['At risk'],countWord(risk.length,'check')+' at risk across '+countWord(new Set(risk.map(t=>t.lane)).size,'aisle'))+'</p><p class="meta">R1, '+(replanned?'revised':'delayed')+' route. Compare scan times with each verification deadline.</p></div>'+routePanel():'<div class="sp-risk"><p><b>'+(tasks[0].done?'P-417 verified':now>840?'P-417 missed dispatch verification':'P-417 awaiting dispatch verification')+'</b></p><p>'+mark(look(tasks[0]))+'</p><p class="meta">'+(tasks[0].done?'Packing scanned its barcode at '+format(tasks[0].verifiedAt)+'.':'Last matching evidence is a pallet read. Packing must scan P-417 itself.')+'</p>'+btn('task','Inspect parcel','btn sm','data-id="P-417"')+'</div>')+'</section></div>'}
function routePanel(){if(!replanned&&now>825)return '<p>The earlier pass window has elapsed.</p>';if(replanned)return '<p>R1 now reaches B-12 at 14:20. Check 00435 needs attention.</p>'+btn('task','Inspect 00435','btn sm','data-id="00435"');if(!proposed)return btn('proposal','Preview earlier passes','btn go');const next=plan(),restored=tasks.filter(t=>!t.done&&passes[t.lane]>t.due&&next[t.lane]<=t.due),missed=tasks.filter(t=>!t.done&&passes[t.lane]<=t.due&&next[t.lane]>t.due);return '<p><strong>Draft route, R1</strong></p><ul class="sp-list">'+['B-14','B-16','B-12'].map(l=>'<li><span class="plate">'+l+'</span><span>Pass moves from '+format(passes[l])+' to '+format(next[l])+'</span></li>').join('')+'</ul><p>'+mark(LOOK['At risk'],countWord(restored.length,'check')+' '+(restored.length===1?'returns':'return')+' within the deadline. '+missed.map(t=>t.lane+' check '+t.id+' would miss its '+format(t.due)+' deadline by '+(next[t.lane]-t.due)+' minutes.').join(' '),'wrap')+'</p><div class="acts">'+btn('apply','Use route in simulation','btn go')+btn('cancel','Discard','btn')+'</div>'}
const pos=m=>(m-750)/180*100;
let pinned='',peer='',routeDraft=false,extraChecks=[],prePreviewPair=null;
const canReroute=()=>$('scenario').value==='route'&&!replanned&&now<=825;
/* A half hour keeps the height it has when the case starts (520 px for the case's own end). A draft that needs a later end
   grows the grid at the bottom; the grid never ends earlier than when the case starts */
const sheetEnd=()=>Math.max(baseEnd,planBounds()),sheetH=end=>Math.round((end-750)*52000/(baseEnd-750))/100;
/* The rows' lines run across the sheet; the time column, its labels and the now line's pill stay at the left edge, on paper,
   and the lanes pass under them. The now line itself runs across the lanes as before. */
function timeParts(end,y){let lines='',ticks='';for(let m=750;m<=end;m+=30){lines+='<div class="sp-rowline" style="top:'+y(m)+'%"></div>';ticks+='<div class="sp-tick" style="top:'+y(m)+'%"><span class="pl-time">'+format(m)+'</span></div>'}
 return {lines,col:'<div class="sp-timecol">'+ticks+'<div class="pl-now" style="top:'+y(now)+'%"><span><span class="sp-sr">Now </span>'+format(now)+'</span></div></div>',now:'<div class="pl-now" style="top:'+y(now)+'%"></div>'}}
function planBounds(){return Math.max(930,...tasks.filter(t=>zones[t.lane]==='Reserve').map(t=>Math.ceil((t.due+limit+5)/30)*30))}
function extraStatus(r){return r.observed!==null&&now>=r.observed?'Evidence received':'Awaiting evidence'}
/* Area level: the lanes are the aisles of one area, unless two aisles are pinned side by side */
const areas=()=>[...new Set(Object.values(zones))];
const areaLanes=()=>Object.keys(zones).filter(l=>zones[l]===area);
const planLanes=()=>pinned&&peer?[pinned,peer]:areaLanes();
const shows=t=>show[t.kind==='parcel'?'parcel':'location'];
/* ---- Levels. The same sheet at every level: the Area level's frame, and only what is right of the time column changes ---- */
const ORDER=[LOOK.Overdue,LOOK['At risk'],OPEN.parcel,OPEN.location,LOOK.Verified];
const SHAPE_OF={'m-red':'red','m-bad':'bad','m-new':'new','m-wait':'wait','m-ok':'ok'};
const LEVELS=['D','C','B','A'],pad2=n=>String(n).padStart(2,'0'),lineWord=(l,n)=>n===1?l[2]:l[3];
const prng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hashId=x=>{let h=2166136261;for(let i=0;i<x.length;i++){h^=x.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const zoneName=k=>'zone-'+k.toLowerCase();
const zbox=(name,style)=>'<div class="sp-zbox" aria-hidden="true" style="--vt:'+name+';'+style+'"></div>';
/* A lane's top. The aisle's name opens the aisle on the Area level and closes it on the Aisle level, where Pin is not shown. */
function laneTop(l,mode,col=0){const late=tasks.filter(t=>t.lane===l&&state(t)==='Overdue').length,aisle=mode==='aisle';return '<div class="pl-top sp-top" data-lanehead="'+l+'" style="'+(aisle?'grid-column:2;':col?'grid-column:'+col+';':'')+'view-transition-name:head-'+l.toLowerCase()+'"><div class="pl-id"><button type="button" class="plate sp-platebtn" data-act="aisle" data-lane="'+l+'" aria-label="'+(aisle?'Close aisle ':'Open aisle ')+l+'">'+l+'</button>'+(zones[l]!==area?'<span class="meta">'+zones[l]+'</span>':'')+'</div>'+'<div class="sp-lateslot">'+(late?btn('queue','<i aria-hidden="true"></i>'+late+' '+(late===1?'past its deadline':'past their deadline'),'mark m-red sp-markbtn','data-lane="'+l+'" aria-expanded="'+(queue===l)+'"'):'')+'</div><div class="sp-topacts">'+(zones[l]==='Reserve'?btn('shared','<span>Verify by scan</span>','pl-chip','data-lane="'+l+'"'):'')+(aisle?'':btn('pin',pinned===l?'Pinned':pinned?'Compare':'Pin','btn sm sp-pin','data-lane="'+l+'" aria-pressed="'+(pinned===l)+'"'))+'</div></div>'}
/* The Area level's tops, hidden and inert, hold the row of tops at the Area level's height on the other levels */
function ghostTops(keys){return '<div class="sp-frametops" aria-hidden="true" inert><div class="sp-framerow">'+keys.map(l=>laneTop(l,'area').replace(/ (?:data-[a-z]+|aria-[a-z]+|id)="[^"]*"/g,'').replace(/ style="[^"]*"/,'').replace(' sp-platebtn','')).join('')+'</div></div>'}
function laneCol(l,y,end,schedule,changes,col=0){const ts=tasks.filter(t=>t.lane===l&&shows(t));return '<div class="pl-col sp-col" style="'+(col?'grid-column:'+col+';':'')+'view-transition-name:track-'+l.toLowerCase()+'">'+ts.map((t,i)=>{
 const n=ts.length,style='left:calc(4px + (100% - 100px) * '+i+' / '+n+');width:calc((100% - 100px) / '+n+' - 4px);',rule=zones[l]==='Reserve'&&t.kind==='location';
 const extra=extraChecks.filter(r=>r.id===t.id&&r.at<=now).at(-1),change=changes.find(r=>r.t.id===t.id),s=state(t,schedule);
 const block=btn('task','<b><i class="kind '+(t.kind==='parcel'?'k-disp':'k-stock')+'" aria-hidden="true"></i><span class="sp-sr">'+(t.kind==='parcel'?'Parcel check ':'Location check ')+'</span>'+t.id+'</b><span class="meta">By '+format(t.due)+'</span>'+mark(look(t,schedule),null,'wrap')+(extra?'<span class="meta">'+extraStatus(extra)+'</span>':'')+(change?'<span class="meta sp-draftline">Draft: '+(change.after?'requests another pass':'no extra pass')+'</span>':''),'pl-task sp-block'+(s==='Overdue'?' late':s==='Verified'?' done':''),'style="'+style+'top:'+y(t.due-35)+'%;height:'+3500/(end-750)+'%" data-id="'+t.id+'"');
 return block+(rule?'<div class="sp-tail" data-band="'+t.id+'" data-due="'+t.due+'" style="'+style+'top:'+y(t.due)+'%;height:'+limit*100/(end-750)+'%"><span class="pl-due">Verify by '+format(t.due+limit)+'</span><button type="button" class="sp-grip" role="slider" aria-label="Shared allowance for '+t.id+'" aria-valuemin="0" aria-valuemax="180" aria-valuenow="'+limit+'" aria-valuetext="'+limit+' minutes, verify by '+format(t.due+limit)+'"></button></div>':'')
 }).join('')+(show.pass?(routeDraft&&passes[l]!==schedule[l]?'<div class="pl-pass plan sp-pass sp-ghost" style="top:'+y(passes[l])+'%">Was '+format(passes[l])+'</div>':'')+
 (l==='B-14'&&canReroute()?btn('reroute','<span class="sp-mv"><span>Pass '+format(schedule[l])+'</span><span class="sp-hint">'+(routeDraft?'Draft':'Move pass')+'</span></span>','pl-pass plan sp-pass sp-move','style="top:'+y(schedule[l])+'%" title="Drag earlier or click to preview the available route"'):'<div class="pl-pass'+((routeDraft&&schedule[l]!==passes[l])||schedule[l]>now?' plan':'')+' sp-pass" style="top:'+y(schedule[l])+'%">'+(routeDraft&&schedule[l]!==passes[l]?'Draft pass ':'Pass ')+format(schedule[l])+'</div>'):'')+'</div>'}
function planTools(options,changes,plain){return '<div class="sp-tools">'+btn('extra','Request a check','btn sm')+(extraChecks.some(r=>r.at<=now)?btn('extraList','Requested checks','btn sm'):'')+(pinned&&!plain?'<b>'+pinned+' pinned</b><span class="sp-inline"><label for="sp-peer">Compare with</label><select id="sp-peer"><option value="">Choose aisle</option>'+options+'</select></span>'+btn('unpin','Show all aisles','btn sm'):'')+'<output id="sp-allowRead" class="meta">Shared allowance '+limit+' min'+(limit!==activeLimit?', draft':'')+'</output></div>'}
/* A draft's line sits under the lanes, above the key, and sticks to the bottom of the window when the lanes run below it.
   It slides up only when it appears on the plan, and not under reduced motion. */
const draftKey=()=>(limit!==activeLimit?'rule':'')+(routeDraft?'route':'');
function draftBars(changes){const key=draftKey(),rise=lastDraftKey!==null&&key&&key!==lastDraftKey&&!matchMedia('(prefers-reduced-motion: reduce)').matches;lastDraftKey=key;if(!key)return '';
 return '<div class="sp-drafts'+(rise?' sp-rise':'')+'">'+(limit!==activeLimit?'<div class="sp-bar sp-note">'+mark(['m-plan'],'Draft of version '+(activeRuleVersion+1)+': '+limit+' min')+btn('impact','See '+countWord(changes.length,'changed check')+' on map','btn sm')+btn('discardDraft','Discard rule draft','btn sm')+'</div>':'')+
 (routeDraft?'<div class="sp-bar sp-note"><strong>Draft route, R1</strong><span>B-14 13:45, B-16 13:55, B-12 14:20. Check 00435 would be 10 min late.</span>'+btn('acceptPass','Use simulated route','btn go sm')+btn('cancelPass','Discard route','btn sm')+'</div>':'')+'</div>'}
function calRow(){const n=calCounts(),off=view==='lanes'&&(level==='site'||level==='network');return '<div class="ttabs sp-calrow" role="group" aria-label="Jobs on the plan">'+[['location','k-stock','Location checks'],['parcel','k-disp','Parcel checks'],['pass','k-pass','Robot passes']].map(([k,g,lab])=>{const dis=off&&k==='pass';return '<button type="button" data-act="cal" data-cal="'+k+'" aria-pressed="'+(dis?false:show[k])+'"'+(dis?' disabled':'')+'><i class="kind '+g+'" aria-hidden="true"></i>'+lab+' <span class="sp-n">'+n[k]+'</span></button>'}).join('')+'</div>'}
function lanes(){
 if(level==='aisle')return aisleLevel();
 if(level==='site'||level==='network')return zoneLevel();
 const all=Object.keys(zones),keys=planLanes();
 const rows=comparisons(),changes=rows.filter(r=>r.changed),end=sheetEnd();
 const y=m=>(m-750)/(end-750)*100;
 const schedule=routeDraft?plan():passes;
 const heads=keys.map((l,i)=>laneTop(l,'area',i+2)).join(''),tp=timeParts(end,y);
 const cols=keys.map((l,i)=>laneCol(l,y,end,schedule,changes,i+2)).join('');
 const options=all.filter(l=>l!==pinned).map(l=>'<option '+(peer===l?'selected':'')+'>'+l+'</option>').join('');
 return planTools(options,changes)+calRow()+'<div class="pl-lanes sp-cal"><div class="sp-sheet" style="--count:'+keys.length+';--min-sheet:'+(64+keys.length*220)+'px"><div class="pl-tops sp-heads"><div class="sp-corner"></div>'+heads+'</div><div class="sp-body" data-span="'+(end-750)+'" style="height:'+sheetH(end)+'px">'+tp.lines+'<div class="sp-elapsed" style="height:'+y(now)+'%"></div>'+tp.col+cols+tp.now+'</div>'+zbox(zoneName(area),'')+'</div></div>'+draftBars(changes)+planKey()+'<dialog id="sp-extras" class="sp-dialog" aria-label="Location checks"></dialog>'
}
/* ---- The Aisle level: the lane kept, the rack face of the aisle as a drawer ---- */
const targetCache=new Map();
/* Each location check's target locations. Sample data, made once from the check's id: 2 to 6 locations in neighbouring bays. */
function aisleTargets(l){
 const ids=tasks.filter(t=>t.lane===l&&t.kind==='location').map(t=>t.id).sort(),key=l+'|'+ids.join(',');
 if(targetCache.has(key))return targetCache.get(key);
 const cells=new Map();
 for(const id of ids){const r=prng(hashId(id)),n=2+Math.floor(r()*5);let span=Math.ceil(n/2)+1,start=1+Math.floor(r()*(13-span)),placed=0;
  for(let tries=1;placed<n&&tries<400;tries++){if(tries%40===0&&start+span<=12)span++;const k=pad2(start+Math.floor(r()*span))+LEVELS[Math.floor(r()*4)];if(!cells.has(k)){cells.set(k,id);placed++}}}
 targetCache.set(key,cells);return cells}
const SWEEP_MS=1400;
function sweepRow(){if(!sweepAt)return '';const t=performance.now()-sweepAt;if(t>=SWEEP_MS){sweepAt=0;return ''}return '<span class="sp-sweeprow" aria-hidden="true"><i class="sp-sweep" style="animation-delay:-'+Math.round(t)+'ms"></i></span>'}
function aisleDrawer(l,schedule){
 const ts=tasks.filter(t=>t.lane===l).sort((a,b)=>a.due-b.due||(a.id<b.id?-1:1)),cells=aisleTargets(l),byId=new Map(ts.map(t=>[t.id,t]));
 const located=ts.filter(t=>t.kind==='location'&&show.location),solo=located.length===1?located[0].id:'';
 let face='<div class="sp-face" role="group" aria-label="Rack face of '+l+'" data-solo="'+solo+'"><span></span>';
 for(let b=1;b<=12;b++)face+='<span class="meta sp-bayno" aria-hidden="true">'+pad2(b)+'</span>';
 for(const lv of LEVELS){face+='<span class="meta sp-lvlno" aria-hidden="true">'+lv+'</span>';
  for(let b=1;b<=12;b++){const t=byId.get(cells.get(pad2(b)+lv));
   if(!t||!show.location){face+='<span class="sp-cell"></span>';continue}
   const lk=look(t,schedule);
   face+='<span class="sp-cell sp-loc" tabindex="0" role="img" data-check="'+t.id+'" aria-label="Bay '+pad2(b)+', level '+lv+', check '+t.id+', '+lk[1]+'"><span class="pl-marks"><i class="'+SHAPE_OF[lk[0]]+'"></i></span></span>'}}
 face+=sweepRow()+'</div>';
 const lines=ts.filter(shows).map(t=>'<li><b>'+t.id+'</b><span class="meta">Due '+format(t.due)+'</span>'+mark(look(t,schedule))+'</li>').join('')
  +(show.pass?'<li><span class="pl-pass'+(schedule[l]>now?' plan':'')+'">Pass '+format(schedule[l])+'</span><span class="meta">Bay 01 to bay 12.</span></li>':'');
 return '<section class="sp-aisledrawer" aria-labelledby="sp-aisleTitle"><div class="sp-dhead"><div><h2 id="sp-aisleTitle">'+l+', seen from the aisle</h2><p class="meta">12 bays across, 4 levels up. Each cell is one location.</p></div>'+btn('closeAisle','Close','btn sm')+'</div>'+face
  +(ts.some(t=>t.kind==='parcel')&&show.parcel?'<p class="meta">Parcel checks have no rack location, so they are not on the face.</p>':'')+(lines?'<ul class="sp-facelist">'+lines+'</ul>':'')+'</section>'
}
function aisleLevel(){
 const l=openAisle,keys=planLanes(),changes=comparisons().filter(r=>r.changed),end=sheetEnd(),y=m=>(m-750)/(end-750)*100,schedule=routeDraft?plan():passes,tp=timeParts(end,y);
 return planTools('',changes,true)+calRow()+'<div class="pl-lanes sp-cal sp-lvl sp-lvl-aisle" style="--area-count:'+Math.max(1,keys.length)+'"><div class="sp-sheet"><div class="pl-tops sp-heads">'+ghostTops(keys)+'<div class="sp-corner"></div>'+laneTop(l,'aisle')+'</div><div class="sp-body" data-span="'+(end-750)+'" style="height:'+sheetH(end)+'px">'+tp.lines+'<div class="sp-elapsed" style="height:'+y(now)+'%"></div>'+tp.col+laneCol(l,y,end,schedule,changes,2)+tp.now+'</div></div>'+aisleDrawer(l,schedule)+'</div>'+draftBars(changes)+planKey()+'<dialog id="sp-extras" class="sp-dialog" aria-label="Location checks"></dialog>'
}
/* ---- The Site and Network levels: a column for each area, or each site, with a shape for each check due in each half hour ---- */
const SAMPLE_SITES=[['Midlands',62,7],['South',48,19],['West',40,31],['Scotland',36,43]];
let sampleCache=null;
/* The four other sites are fixed sample shapes, made once so they do not change */
function sampleSites(){if(sampleCache)return sampleCache;
 sampleCache=SAMPLE_SITES.map(([name,aisles,seed])=>{const r=prng(seed*2654435761),items=[];
  for(let m=750;m<1020;m+=30){const n=r()<.12?0:2+Math.floor(r()*11);
   for(let i=0;i<n;i++){const parcel=r()<.15,x=r(),due=m+Math.floor(r()*30),open=parcel?OPEN.parcel:OPEN.location;
    items.push({kind:parcel?'parcel':'location',due,l:m+30<=840?(x<.08?LOOK.Overdue:LOOK.Verified):m<870?(x<.35?LOOK.Verified:x<.5?LOOK.Overdue:x<.6?LOOK['At risk']:open):(x<.1?LOOK['At risk']:open)})}}
  return {name,aisles,items}});
 return sampleCache}
function zoneCols(){
 const schedule=routeDraft?plan():passes,mine=t=>({kind:t.kind,due:t.due,l:look(t,schedule)}),all=Object.keys(zones);
 if(level==='site')return areas().map(z=>({key:z,name:z,act:'zone',count:countWord(all.filter(l=>zones[l]===z).length,'aisle'),items:tasks.filter(t=>zones[t.lane]===z).map(mine)}));
 return [{key:'North',name:'North',act:'level',count:countWord(all.length,'aisle'),items:tasks.map(mine)},...sampleSites().map(x=>({key:x.name,name:x.name,act:'',count:countWord(x.aisles,'aisle'),items:x.items}))]
}
/* A column top's tally, worst first: what is still open, as in the reference; when nothing is open, what is waiting or verified */
function topTally(items){const all=ORDER.map(l=>[l,items.filter(it=>it.l===l).length]).filter(x=>x[1]),open=all.filter(([l])=>l!==LOOK.Verified&&l!==OPEN.location);return open.length?open:all}
/* One half hour of a column: a shape for each check, best first, and one status line for the worst */
function cellHTML(items,y,m){if(!items.length)return '';
 const best=ORDER.slice().reverse(),marks=items.slice().sort((a,b)=>best.indexOf(a.l)-best.indexOf(b.l)).map(it=>'<i class="'+SHAPE_OF[it.l[0]]+'"></i>').join('');
 const worst=ORDER.find(l=>items.some(it=>it.l===l)),k=items.filter(it=>it.l===worst).length,n=items.length;
 const line=worst===LOOK.Verified?(n===1?'1 verified by scan':n+', all verified'):(k===n?k:k+' of '+n)+' '+lineWord(worst,k);
 const said=format(m)+' to '+format(m+30)+': '+ORDER.map(l=>[l,items.filter(it=>it.l===l).length]).filter(x=>x[1]).map(([l,c])=>c+' '+lineWord(l,c)).join(', ')+'.';
 return '<div class="pl-cell'+(now>=m&&now<m+30?' sp-nowcell':'')+'" style="top:'+y(m)+'%;height:'+(y(m+30)-y(m))+'%"><div class="pl-marks" aria-hidden="true">'+marks+'</div>'+mark(worst,line).replace('<span class="mark','<span aria-hidden="true" class="mark')+'<span class="sp-sr">'+said+'</span></div>'
}
function zoneLevel(){
 const cols=zoneCols(),n=cols.length,site=level==='site',end=sheetEnd(),y=m=>(m-750)/(end-750)*100,changes=comparisons().filter(r=>r.changed),tp=timeParts(end,y);
 const tops=cols.map((c,i)=>'<div class="pl-top sp-ztop" style="grid-column:'+(i+2)+'"><div class="sp-zname">'+(c.act?btn(c.act,c.name,'sp-crumbbtn sp-znamebtn',(c.act==='zone'?'data-zone="'+c.key+'"':'data-level="site"')+' aria-label="Open '+c.name+', '+c.count+'"'):'<strong>'+c.name+'</strong>')+'<span class="meta">'+c.count+'</span></div><div class="sp-ztally">'+topTally(c.items.filter(shows)).map(counted).join('')+'</div></div>').join('');
 let body='';cols.forEach((c,i)=>{body+='<div class="pl-col sp-zcol" style="grid-column:'+(i+2)+'">';for(let m=750;m<end;m+=30)body+=cellHTML(c.items.filter(it=>shows(it)&&it.due>=m&&it.due<m+30),y,m);body+='</div>'});
 const boxes=site?cols.map((c,i)=>zbox(zoneName(c.key),'left:calc(64px + (100% - 64px) * '+i+' / '+n+');width:calc((100% - 64px) / '+n+')')).join('')+zbox('zone-site-north',''):zbox('zone-site-north','width:calc((100% - 64px) / '+n+')');
 return planTools('',changes,true)+calRow()+'<div class="pl-lanes sp-cal sp-lvl sp-lvl-'+level+'"><div class="sp-sheet" style="--count:'+n+';--min-sheet:'+(64+n*(site?220:200))+'px"><div class="pl-tops sp-heads">'+ghostTops(planLanes())+'<div class="sp-corner"></div>'+tops+'</div><div class="sp-body" data-span="'+(end-750)+'" style="height:'+sheetH(end)+'px">'+tp.lines+'<div class="sp-elapsed" style="height:'+y(now)+'%"></div>'+tp.col+body+tp.now+'</div>'+boxes+'</div></div>'+draftBars(changes)+zoneKey()+'<dialog id="sp-extras" class="sp-dialog" aria-label="Location checks"></dialog>'
}
function zoneKey(){return '<div class="pl-key"><span class="meta">One shape is one check.</span>'+ORDER.map(l=>mark(l)).join('')+'</div>'+(level==='network'?'<p class="meta">Midlands, South, West and Scotland show fixed sample shapes made for this concept. Only North comes from the plan.</p>':'')}
function planKey(){return '<div class="pl-key"><span class="meta">Key</span>'+[LOOK.Overdue,LOOK['At risk'],OPEN.parcel,OPEN.location,LOOK.Verified].map(l=>mark(l)).join('')+'<span class="pl-pass">Pass</span><span class="pl-pass plan">Planned pass</span><span class="pl-due sp-keydue">Verify by, the end of the allowance</span></div><p class="meta">Each check ends at its deadline. The thin line below a Reserve check is the shared allowance. Drag its dashed end to change it for every Reserve aisle.</p>'}
function extrasDialog(list=false){
 const dlg=$('extras'),locations=tasks.filter(t=>t.kind==='location');
 function paint(){
 const requests=extraChecks.filter(r=>r.at<=now);
 dlg.innerHTML='<form method="dialog" class="sp-dhead"><h2>'+(list?'Requested checks':'Request a location check')+'</h2><button class="btn sm">Close</button></form>'+(list?'<ul class="sp-list">'+requests.map(r=>'<li><div><p><b>'+r.id+'</b> <span class="plate">'+r.lane+'</span></p><p class="meta">'+r.owner+', requested '+format(r.at)+(r.kind==='robot'?', planned '+format(r.pass):', floor check on demand')+'</p><p class="meta">'+extraStatus(r)+(r.observed!==null&&r.observed<=now?' at '+format(r.observed):'')+'</p></div>'+(extraStatus(r)==='Awaiting evidence'?btn('observe','Simulate evidence','btn sm','data-request="'+r.key+'" '+(r.kind==='robot'&&now<r.pass?'disabled':'')):'')+'</li>').join('')+'</ul>':'<div class="pl-field"><label for="sp-extraId">Location check</label><select id="sp-extraId">'+locations.map(t=>'<option value="'+t.id+'">'+t.id+', '+t.lane+'</option>').join('')+'</select></div><div class="pl-field"><label for="sp-extraKind">Evidence</label><select id="sp-extraKind"><option value="floor">Floor check, Inventory control</option><option value="robot">Robot pass, R1</option></select></div><p id="sp-extraETA" class="meta"></p>'+btn('submitExtra','Request check','btn go'));
 if(list)return;
 function eta(){const t=locations.find(x=>x.id===$('extraId').value),robot=$('extraKind').value==='robot',past=passes[t.lane]<now;
 $('extraETA').textContent=robot?(past?'Scheduled visit has passed. No further pass is scheduled.':'Planned visit at '+format(passes[t.lane])):'Inventory control can report after the request. Arrival time unknown.';
 dlg.querySelector('[data-act=submitExtra]').disabled=(robot&&past)||requests.some(r=>r.id===t.id&&r.kind===$('extraKind').value&&extraStatus(r)==='Awaiting evidence')}
 dlg.onchange=eta;eta()
 }
 paint();dlg.showModal();
}
function previewPass(){if(!canReroute()||routeDraft)return;if(level==='aisle'){level='area';hoverCheck='';hoverFrom=''}prePreviewPair=[pinned,peer];pinned='B-14';peer='B-12';routeDraft=true;pause();render();root.querySelector('.sp-move')?.scrollIntoView({block:'nearest',inline:'nearest'})}
on('change',e=>{if(e.target.id==='sp-peer'){peer=e.target.value;render()}});
on('keydown',e=>{if(!e.target.matches('.sp-grip')||!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();pause();const id=e.target.closest('.sp-tail').dataset.band;limit=Math.max(0,Math.min(180,limit+(e.key==='ArrowDown'?1:-1)));trial=null;takeBack();render();root.querySelector('[data-band="'+id+'"] button').focus()});
on('pointerdown',e=>{
 const grip=e.target.closest('.sp-grip,.sp-move');if(!grip||e.button!==0)return;pause();const start=e.clientY,initial=limit,body=grip.closest('.sp-body'),span=Number(body.dataset.span);
 grip.setPointerCapture(e.pointerId);
 grip.onpointermove=v=>{if(grip.matches('.sp-move')){if(v.clientY<start-6)grip.innerHTML='<span class="sp-mv"><span>Pass 13:45</span><span class="sp-hint">Release to preview</span></span>';return}
 limit=Math.max(0,Math.min(180,Math.round(initial+(v.clientY-start)*span/body.clientHeight)));root.querySelectorAll('.sp-tail').forEach(el=>{const by=format(Number(el.dataset.due)+limit),g=el.querySelector('button');el.style.height=limit*100/span+'%';el.querySelector('.pl-due').textContent='Verify by '+by;g.setAttribute('aria-valuenow',limit);g.setAttribute('aria-valuetext',limit+' minutes, verify by '+by)});const c=comparisons().filter(r=>r.changed).length;$('allowRead').textContent='Shared allowance '+limit+' min, '+countWord(c,'check')+' '+(c===1?'changes':'change')};
 grip.onpointerup=v=>{grip.onpointermove=null;if(grip.matches('.sp-move')){if(v.clientY<start-6)previewPass();return}if(initial!==limit)trial=null;takeBack();render()};
 grip.onpointercancel=()=>{grip.onpointermove=null;limit=initial;takeBack();render()}
});
let originLane='B-14',planOffset=0,nodePositions={},graphReturn='lanes';
let timelineScope='rule';
function showSchedule(lane){
 const dlg=$('scheduleDialog');const changed=new Set(comparisons().filter(r=>r.changed).map(r=>r.t.id));
 function fill(scope){
 const parcel=tasks.find(t=>t.id===item)?.kind==='parcel';
 const checks=tasks.filter(t=>scope==='site'||(t.lane===lane&&(parcel?t.kind==='parcel':t.kind==='location')));
 const times=new Map();
 function add(m,label){if(!times.has(m))times.set(m,[]);times.get(m).push(label)}
 checks.forEach(t=>{add(t.due,'<p><strong>'+t.id+'</strong> <span class="plate">'+t.lane+'</span> due</p><p>'+mark(look(t))+'</p><p class="meta">Check window '+format(t.due-35)+' to '+format(t.due)+'.'+(changed.has(t.id)?' The draft changes its request.':'')+'</p>');if(t.done)add(t.verifiedAt,'<p><strong>'+t.id+'</strong> <span class="plate">'+t.lane+'</span></p><p>'+mark(LOOK.Verified,'Verified by matching scan')+'</p>')});
 for(const l of scope==='site'?Object.keys(zones):[lane])add(passes[l],'<p><strong>R1</strong> <span class="plate">'+l+'</span></p><p class="meta">Planned robot pass</p>');
 dlg.querySelector('.sp-schedlist').innerHTML=Array.from(times.entries()).sort((a,b)=>a[0]-b[0]).map(([m,entries])=>'<div class="sp-sgroup"><time>'+format(m)+'</time><div>'+entries.map(entry=>'<div>'+entry+'</div>').join('')+'</div></div>').join('');
 }
 dlg.querySelector('select').innerHTML=(lane?'<option value="lane">'+lane+', this rule</option>':'')+'<option value="site">Whole shift</option>';dlg.querySelector('select').onchange=e=>fill(e.target.value);fill(lane?'lane':'site');dlg.showModal()
}
let changesOnly=false;
function bracketCalendar(){
 const rows=comparisons(), aisleCount=new Set(rows.map(r=>r.t.lane)).size;
 const lower=Math.floor((Math.min(now,...rows.map(r=>Math.min(r.t.due,r.pass)))-5)/15)*15;
 const upper=Math.ceil((Math.max(now,...rows.map(r=>Math.max(r.pass,r.t.due+Math.max(40,limit))))+5)/15)*15;
 const span=upper-lower, y=m=>100*(m-lower)/span;
 const groups=Object.keys(zones).filter(l=>zones[l]==='Reserve');
 const tracks=groups.map(l=>{
 const list=rows.filter(r=>r.t.lane===l);
 return '<section class="sp-bay"><header><span class="plate">'+l+'</span><span class="meta">Reserve</span></header><div class="sp-baychecks">'+list.map(r=>'<article data-check="'+r.t.id+'"><div class="sp-checktitle"><b>'+r.t.id+'</b><span class="sp-effect"></span></div><div class="sp-brtrack" data-due="'+r.t.due+'" style="--due:'+y(r.t.due)+'%;--pass:'+y(r.pass)+'%;--now:'+y(now)+'%;--grid:'+1500/span+'%"><div class="sp-brnow"></div><div class="sp-brband"><span>Due '+format(r.t.due)+'</span><button class="sp-brgrip" type="button" role="slider" aria-label="Shared delay threshold for '+r.t.id+'" aria-valuemin="0" aria-valuemax="180"></button></div><div class="pl-pass sp-fixedpass">Pass '+format(r.pass)+'</div></div><details class="sp-why" '+(item===r.t.id?'open':'')+'><summary>Why this result?</summary><p></p></details></article>').join('')+'</div></section>'}).join('');
 let ticks='';for(let m=lower;m<=upper;m+=15)ticks+='<span style="top:'+y(m)+'%">'+format(m)+'</span>';
 return '<div class="sp-bar">'+btn('closeTiming','Close timing editor','btn sm')+'</div><section class="panel sp-brpanel" aria-labelledby="sp-brTitle"><div class="sp-brcontrols"><p class="meta">Editing shared rule, '+aisleCount+' aisles</p><h2 id="sp-brTitle">Request another pass</h2><p>When the planned scan is more than <b id="sp-brLimit">'+limit+' min</b> after the deadline. Change the number under Values, or drag a bracket end below.</p><div class="sp-bar">'+btn('brFilter','','btn sm','id="sp-brFilter"')+'<span id="sp-brState" class="meta"></span></div></div><div class="sp-brscroll" data-span="'+span+'"><div class="sp-brscale"><div>Site time</div><aside>'+ticks+'</aside></div>'+tracks+'</div><p class="sp-brfoot meta">Drag a bracket end to change the shared allowance. The pill marks the planned robot pass.</p></section>'
}
function paintBrackets(){takeBack();const vb=$('versionbar');if(vb){const draft=limit!==activeLimit,save=vb.querySelector('[data-act=saveDraft]');if(!save!==!!request){vb.innerHTML=versionBar();vb.classList.toggle('sp-waiting',!!request)}else{vb.querySelector('.sp-vstate').innerHTML=versionState();vb.querySelector('[data-act=discardDraft]').disabled=!draft;if(save){save.disabled=!draft;save.textContent=draft&&limit>allowedUpTo()?'Ask for approval':'Save as version '+(activeRuleVersion+1)}}}
 paintRule();
 const scroller=root.querySelector('.sp-brscroll');if(!scroller)return;
 const rows=comparisons(),n=rows.filter(r=>r.changed).length,scope=new Set(rows.map(r=>r.t.lane)).size;
 const span=Number(scroller.dataset.span);
 for(const r of rows){const el=root.querySelector('[data-check="'+r.t.id+'"]');
 el.hidden=changesOnly&&!r.changed&&!dragBracket;
 el.classList.toggle('sp-diff',r.changed);
 const relation=r.delay===limit?'equals':r.delay>limit?'exceeds':'is below';
 const predicted=r.delay>=0?r.delay+' min late':(-r.delay)+' min early';
 el.querySelector('.sp-why p').textContent='Due '+format(r.t.due)+'. R1 is planned for '+format(r.pass)+' ('+predicted+'). '+(r.t.done?'This check is already verified.':(r.delay<0?'The pass precedes the deadline.':r.delay+' min '+relation+' the '+limit+' min allowance.')+' '+(r.after?'Request another pass.':'No additional pass requested.')+(r.changed?' With the active '+activeLimit+' min allowance, this check '+(r.before?'requests a pass.':'makes no request.'):'')+' A matching scan after the floor check is still required to verify it.');

 el.querySelector('.sp-effect').textContent=r.changed?(r.after?'New request':'Request removed'):r.after?'Already requests pass':r.t.done?'Verified':'Within allowance';
 el.querySelector('.sp-brband').style.height=(100*limit/span)+'%';
 const handle=el.querySelector('.sp-brgrip');handle.textContent=format(r.t.due+limit);handle.setAttribute('aria-valuenow',limit);handle.setAttribute('aria-valuetext',limit+' minutes')}
 root.querySelectorAll('.sp-bay').forEach(el=>el.hidden=!el.querySelector('article:not([hidden])'));
 $('brFilter').textContent=changesOnly?'Show all '+scope+' aisles':n+' '+(n===1?'check changes':'checks change')+' this shift';$('brFilter').disabled=!changesOnly&&!n;
 $('brState').textContent=limit===activeLimit?'Version '+activeRuleVersion+' is live':'Draft based on version '+activeRuleVersion;
 $('brLimit').textContent=limit+' min';
}
let dragBracket=null;
function setBracket(v){if(v!==limit)trial=null;limit=v;$('brNumber').value=v;root.querySelector('.sp-trial')?.remove();paintBrackets()}
on('pointerdown',e=>{
 const grip=e.target.closest('.sp-brgrip');if(!grip||e.button!==0)return;e.preventDefault();grip.focus();grip.setPointerCapture(e.pointerId);
 const track=grip.closest('.sp-brtrack');dragBracket={start:e.clientY,initial:limit,scale:Number(track.closest('.sp-brscroll').dataset.span)/track.clientHeight};
 grip.onpointermove=v=>{if(dragBracket)setBracket(Math.max(0,Math.min(180,Math.round(dragBracket.initial+(v.clientY-dragBracket.start)*dragBracket.scale))))};
 grip.onlostpointercapture=()=>{dragBracket=null;grip.onpointermove=null;render()};
});
on('keydown',e=>{if(!e.target.matches('.sp-brgrip')||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();setBracket(Math.min(180,Math.max(0,limit+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1))))});
on('input',e=>{if(e.target.id!=='sp-brNumber')return;const v=e.target.valueAsNumber;if(!Number.isInteger(v)||v<0||v>180){root.querySelectorAll('#sp-tried [data-act="trial"]').forEach(b=>b.disabled=true);return}setBracket(v);if(v>40&&root.querySelector('.sp-brscroll')){const temp=document.createElement('div');temp.innerHTML=bracketCalendar();const old=root.querySelector('.sp-brscroll'),x=old.scrollLeft;old.replaceWith(temp.querySelector('.sp-brscroll'));root.querySelector('.sp-brscroll').scrollLeft=x;paintBrackets()}});
on('change',e=>{if(e.target.id==='sp-brNumber'){if(!e.target.validity.valid||!e.target.value)e.target.value=limit;paintBrackets()}});
/* The rule view. Verify by scan has six parts in Reserve. The parcel rule keeps its own four steps. */
const LINKS={
 parcel:[['entrynode','decision',1,.55,0,.5,0,'',0],['decision','success',1,.5,0,.55,0,'',0],['decision','pending',1,.5,0,.55,0,'',0]],
 six:[['when','if',1,.5,0,.5,0,'',0],['if','then',1,.5,0,.5,0,'yes',0],['if','otherwise',1,.5,0,.5,0,'no',0],['then','done',1,.5,0,.4,0,'',0],['otherwise','done',1,.5,0,.75,0,'',0],['done','late',.5,1,.5,0,1,'not verified in time',1]],
 four:[['when','then',1,.5,0,.5,0,'',0],['then','done',1,.5,0,.5,0,'',0],['done','late',.5,1,.5,0,1,'not verified in time',1]],
 dest:[['dwhen','dif',1,.5,0,.5,0,'',0],['dif','dthen',1,.5,0,.5,0,'yes',0],['dif','dother',1,.5,0,.5,0,'no',0],['dthen','ddone',1,.5,0,.4,0,'',0],['dother','ddone',1,.3,0,.75,0,'',0],['dother','dlate',1,.72,0,.5,0,'',1]]
};
function ruleSentence(){return 'When a floor check is reported, if the next robot pass is predicted to come more than <span class="pl-val">'+limit+' min</span> after the deadline, request another pass. Otherwise wait for the planned pass. A matching location scan after the floor check verifies it. If it is not verified by the deadline, tell the shift lead.'+(limit!==activeLimit?' <span class="sp-soft">Version '+activeRuleVersion+' says '+activeLimit+' min.</span>':'')}
function foldLine(l,parcel){const ts=tasks.filter(x=>x.lane===l&&(parcel?x.kind==='parcel':x.kind==='location'));return !ts.length?'No checks':ts.length===1?'Due '+format(ts[0].due):ts.length+' checks, first due '+format(Math.min(...ts.map(x=>x.due)))}
function foldNote(l,parcel){if(parcel)return [false,''];const c=comparisons().filter(r=>r.changed&&r.t.lane===l);return c.length?[true,'Draft: '+(c.some(r=>r.after)?'requests another pass':'no extra pass')]:[false,'']}
function triedText(){const rows=comparisons(),draftN=rows.filter(r=>r.after).length,liveN=rows.filter(r=>r.before).length,changed=[...new Set(rows.filter(r=>r.changed).map(r=>r.t.lane))],draft=limit!==activeLimit;
 return (draft?'<p>In Reserve the draft requests another pass for <strong>'+countWord(draftN,'check')+'</strong>, where version '+activeRuleVersion+' requests one for '+liveN+'.</p>'+(changed.length?'<p class="meta">'+changed.slice(0,6).map(l=>btn('toTop',l,'plate sp-platebtn','data-lane="'+l+'" aria-label="Show '+l+' in the row of tops"')).join(' ')+(changed.length>6?' and '+(changed.length-6)+' more':'')+' '+(changed.length===1?'is the aisle that changes. It is':'are the aisles that change. They are')+' marked in the row of tops.</p>':'<p class="meta">No check changes today.</p>'):'<p>In Reserve version '+activeRuleVersion+' requests another pass for <strong>'+countWord(liveN,'check')+'</strong> today.</p><p class="meta">Change the allowance to try a draft on today.</p>')
}
function triedBody(){const draft=limit!==activeLimit;return '<div id="sp-triedText">'+triedText()+'</div><div class="acts">'+btn('trial','Run draft in simulator','btn sm',draft?'':'disabled')+btn('impact','See impact on map','btn sm',draft?'':'disabled')+'</div>'}
function syntaxText(){const first='rule VerifyByScan(allow = '+limit+' min) on Task';return (limit!==activeLimit?'<mark>'+first+'</mark>':first)+'\n  when self.reported_done\n  if   self.aisle.next_pass.planned &gt; self.due + allow\n  then request_pass(self.aisle, before: self.due)\n  else wait\n  done self.targets observed by robot after the report\n  late self.due: notify(shift lead)'}
/* Keep the parts of the rule view that follow the allowance in step while it is typed or dragged */
function paintRule(){
 const s=$('ruleSentence');if(s)s.innerHTML=ruleSentence();
 root.querySelectorAll('.sp-limitval').forEach(e=>e.textContent=limit+' min');
 const h=$('valuesHint');if(h)h.textContent=activeLimit+' min in version '+activeRuleVersion;
 const sx=$('syntax');if(sx)sx.innerHTML=syntaxText();
 const tt=$('triedText');if(tt){tt.innerHTML=triedText();$('tried').querySelectorAll('button').forEach(b=>b.disabled=limit===activeLimit)}
 root.querySelectorAll('.sp-fold[data-lane]').forEach(f=>{const [d,note]=foldNote(f.dataset.lane,f.dataset.parcel==='1');f.classList.toggle('draft',d);f.querySelector('.sp-foldnote').textContent=note});
 root.querySelectorAll('.sp-likeblock').forEach(b=>b.querySelector('.sp-likedo').textContent=likeDo(b.dataset.lane));
}
/* Behaves like these (7 December, step 4). On Verify by scan in Reserve, an aisle outside Reserve with a location check, the
   kind of check this rule verifies with a robot scan, is shown as a suggestion: a dashed top at the end of the row and a
   panel of reasons worked out from the plan's own data. It never joins the rule by itself. */
function likeAisles(){return [...new Set(tasks.filter(t=>t.kind==='location'&&zones[t.lane]!=='Reserve').map(t=>t.lane))].sort()}
const rel=d=>d<0?(-d)+' min before':d>0?d+' min after':'the deadline';
function likeDo(l){const req=tasks.filter(t=>t.lane===l&&t.kind==='location'&&!t.done&&passes[l]-t.due>limit);
 return (limit!==activeLimit?'With the draft at '+limit+' min':'With this rule')+' today it would '+(req.length?'request another pass for '+req.map(t=>t.id).join(' and '):'not request another pass')+'.'}
function likeTop(like){const one=like.length===1?like[0]:'';
 return '<button type="button" class="pl-fold sp-like'+(likeFade?' sp-likein':'')+'" data-act="like" aria-expanded="'+likeOpen+'"'+(likeOpen?' aria-controls="sp-likepanel"':'')+'><span class="sp-foldtext">'+(one?'<span><span class="plate">'+one+'</span> <span class="meta">'+zones[one]+'</span></span>':'<span>'+countWord(like.length,'aisle')+'</span>')+'<b>Behaves like these</b><span class="meta">Not in the rule</span></span></button>'}
function likePanel(like){
 const own=Object.keys(zones).filter(l=>zones[l]==='Reserve'),n=own.length,ds=tasks.filter(t=>t.kind==='location'&&zones[t.lane]==='Reserve').map(t=>passes[t.lane]-t.due);
 const lo=Math.min(...ds),hi=Math.max(...ds),range=lo===hi?'it comes '+(lo?rel(lo):'at the deadline'):'it runs from '+rel(lo)+' to '+rel(hi);
 return '<section class="panel pad sp-likepanel" id="sp-likepanel" aria-labelledby="sp-likeTitle"><div class="sp-bar"><h3 id="sp-likeTitle">Behaves like these</h3><span class="sp-grow"></span>'+btn('likeClose','Close','btn sm')+'</div>'
  +like.map(l=>{const ts=tasks.filter(t=>t.lane===l&&t.kind==='location'),d=ts.map(t=>passes[l]-t.due),a=Math.min(...d),b=Math.max(...d);
   const when=ts.length===1?'Its pass comes '+(a?rel(a)+' the deadline':'at the deadline'):'Its pass comes from '+rel(a)+' to '+rel(b)+' the deadlines of its '+ts.length+' checks';
   return '<div class="sp-likeblock" data-lane="'+l+'"><p><span class="plate">'+l+'</span> in '+zones[l]+' is not in this rule. It behaves like the '+(n===1?'aisle that is':n+' aisles that are')+':</p><ul class="sp-likewhy">'
    +'<li>It has the same kind of check with the same evidence: a location check verified by a robot scan.</li><li>'+when+'. In the '+n+' '+range+'.</li></ul>'
    +'<p class="sp-likedo">'+likeDo(l)+'</p><div class="acts">'+btn('propose','Propose it for this rule','btn','data-lane="'+l+'"')+btn('lane','Open '+l,'btn','data-lane="'+l+'"')+'</div>'
    +'<p class="meta sp-likeline" role="status">'+(likeProposed[l]?PROPOSED:'')+'</p></div>'}).join('')
  +'<p class="meta">Likeness only suggests. A rule never spreads to an aisle by itself.</p></section>'
}
const PROPOSED='Proposed for this rule. Nothing changes until the area lead agrees.';
/* The panel opens and closes in place, so the row of tops keeps where it was scrolled */
function toggleLike(open){const top=root.querySelector('.sp-like');if(!top)return;likeOpen=open;root.querySelector('.sp-likepanel')?.remove();
 if(open)root.querySelector('.sp-boardscroll').insertAdjacentHTML('afterend',likePanel(likeAisles()));
 top.setAttribute('aria-expanded',open);if(open)top.setAttribute('aria-controls','sp-likepanel');else top.removeAttribute('aria-controls');top.focus()}
function sharedPanel(){
 const t=tasks.find(t=>t.id===item),parcel=t?.kind==='parcel';
 if(ruleLevel==='network'&&!parcel)return networkPanel();
 const editable=!parcel&&zones[originLane]==='Reserve';
 const name=parcel?'Match parcel barcode':'Verify by scan';
 const scope=parcel?[...new Set(tasks.filter(x=>x.kind==='parcel').map(x=>x.lane))]:zones[originLane]==='Reserve'?Object.keys(zones).filter(l=>zones[l]==='Reserve'):[originLane];
 const cards=scope.map(l=>{const [d,note]=foldNote(l,parcel);return '<div class="pl-fold sp-fold'+(d?' draft':'')+'" data-lane="'+l+'" data-parcel="'+(parcel?1:0)+'" style="view-transition-name:head-'+l.toLowerCase()+'"><span class="sp-foldtext"><span class="plate">'+l+'</span><span>'+foldLine(l,parcel)+'</span><span class="sp-foldnote">'+note+'</span></span>'+btn('schedule','Pass '+format(passes[l]),'sp-foldpass','aria-label="Inspect timing for '+l+'" data-lane="'+l+'"')+'<i class="sp-dot" style="view-transition-name:track-'+l.toLowerCase()+'"></i></div>'}).join('');
 const node=(id,lb,text,cls='',more='')=>'<div class="pl-step sp-node'+(cls?' '+cls:'')+'" data-node="'+id+'" role="group" tabindex="0" aria-label="'+lb+': '+text.replace(/<[^>]+>/g,'')+(more?'. '+more:'')+'"><span><span class="lb">'+lb+'</span><br>'+text+(more?'<br><span class="meta">'+more+'</span>':'')+'</span><i class="sp-ring sp-boxring" aria-hidden="true"></i></div>';
 /* A condition is not a box: a small navy diamond with its title under it and its label under the title. Its lines meet the diamond */
 const cond=(id,lb,text)=>'<div class="sp-node sp-cond" data-node="'+id+'" role="group" tabindex="0" aria-label="'+lb+': '+text.replace(/<[^>]+>/g,'')+'"><span class="sp-cicon" aria-hidden="true"><i class="sp-diamond"></i><i class="sp-ring"></i></span><span class="sp-cwords"><b>'+text+'</b><span class="lb">'+lb+'</span></span></div>';
 const graph=parcel?node('entrynode','Rule','Match parcel barcode','',countWord(scope.length,'matching aisle'))+cond('decision','Condition','Does the barcode match the parcel?')+node('success','Outcome if yes','Verify parcel')+node('pending','Outcome if no','Keep check open','','Request parcel scan')
  :editable?node('when','When','A floor check is reported')+cond('if','If','The predicted delay exceeds <span class="pl-val sp-limitval">'+limit+' min</span>')+node('then','Then','Request another pass')+node('otherwise','Otherwise','Wait for the planned pass')+node('done','Done when','A matching location scan after the floor check')+node('late','If late','At the deadline, tell the shift lead. It joins the checks past their deadline.','late')
  :node('when','When','A floor check is reported')+node('then','Then','Keep the check open and wait for the planned pass')+node('done','Done when','A matching location scan after the floor check')+node('late','If late','At the deadline, tell the shift lead. It joins the checks past their deadline.','late');
 const g=parcel?'parcel':editable?'six':'four',like=editable?likeAisles():[];
 const tops='<div class="sp-tops" role="region" aria-label="Matching aisles" tabindex="0">'+cards+'</div>';
 const head='<div class="sp-titlerow"><i class="kind '+(parcel?'k-disp':'k-stock')+' sp-kind16" aria-hidden="true"></i><h1>'+name+'</h1><span class="meta">'+(parcel?countWord(scope.length,'aisle')+' with parcel checks':editable?'Shared by '+scope.length+' aisles in Reserve':'For '+originLane+' in '+zones[originLane])+'</span>'+(editable?'<span id="sp-versionbar" class="sp-versionbar'+(request?' sp-waiting':'')+'">'+versionBar()+'</span>':'<span class="sp-grow"></span>'+(parcel?btn('verify',trace?.running?'Scan in progress':t.done?'Replay verification':'Simulate matching parcel scan','btn go',trace?.running?'disabled':''):''))+'</div>'
  +(editable?'<p id="sp-ruleSentence" class="sp-sentence">'+ruleSentence()+'</p>':'<p class="sp-sentence">'+(parcel?'When a parcel scan comes in, if the barcode matches the parcel, the parcel is verified. If not, the check stays open and Packing is asked to scan the parcel.':'When a floor check is reported, the check stays open until the planned pass scans the location. Outside Reserve no allowance is set, so this rule never requests another pass. If it is not verified by the deadline, tell the shift lead.')+'</p>')
  +'<div class="sp-bar"><p class="meta">'+(parcel?'Packing, folded to the tops of its aisles.':editable?'Reserve, folded to the tops of its lanes. '+scope.length+' of '+Object.keys(zones).length+' aisles share this rule.':originLane+', folded to the top of its lane.')+'</p>'+(t?'<p class="sp-from"><b>'+t.id+'</b>'+mark(look(t))+'<span class="meta">Due '+format(t.due)+'</span></p>':'')+'<span class="sp-grow"></span>'+btn('schedule','Whole shift schedule','btn sm')+(t&&!parcel&&state(t)==='At risk'&&!replanned?btn('review','Review route impact','btn sm'):'')+'</div>';
 const panels=editable?'<div class="sp-panels"><section class="panel pad"><h3>Values</h3><div class="pl-field"><label for="sp-brNumber">Allowance after the deadline</label><span class="sp-unit"><input id="sp-brNumber" type="number" min="0" max="180" step="1" value="'+limit+'" aria-describedby="sp-valuesHint"><span aria-hidden="true">min</span></span><small id="sp-valuesHint">'+activeLimit+' min in version '+activeRuleVersion+'</small></div>'+(editorOpen?'':btn('editAction','Open the timing editor','btn sm'))+'</section><section class="panel pad sp-wide" aria-labelledby="sp-triedTitle"><h3 id="sp-triedTitle">Tried on today</h3><div id="sp-tried">'+triedBody()+'</div></section><section class="panel pad sp-syntaxpanel" aria-labelledby="sp-syntaxTitle"><h3 id="sp-syntaxTitle">Syntax</h3><pre class="pl-code" id="sp-syntax">'+syntaxText()+'</pre></section></div>':'';
 return head+'<div class="sp-boardscroll'+(parcel?' sp-runnable':'')+'">'+(parcel?runField():'')+'<div class="sp-board sp-g-'+g+'" data-links=\''+JSON.stringify(LINKS[g])+'\'>'+(like.length?'<div class="sp-toprow">'+tops+likeTop(like)+'</div>':tops)+'<svg class="sp-links" aria-hidden="true"></svg>'+graph+'</div></div>'+(like.length&&likeOpen?likePanel(like):'')+panels+(editable&&editorOpen?bracketCalendar():'')+'<dialog id="sp-scheduleDialog" class="sp-dialog sp-sheetdlg" aria-labelledby="sp-schedTitle"><form method="dialog" class="sp-dhead"><h2 id="sp-schedTitle">Shift schedule</h2><button class="btn sm" aria-label="Close schedule">Close</button></form><p class="meta">Site time '+format(now)+'</p><div class="pl-field"><label for="sp-schedShow">Show</label><select id="sp-schedShow"></select></div><div class="sp-schedlist"></div></dialog>'+(editable?trialPanel():'')
}
/* A run of Match parcel barcode reads downwards (7 December, step 4). A field at the left of the board is drawn like the plan's
   time column, in seconds after the scan, and its line moves down at one steady speed for the 3.2 s. Each moment of the run
   has its time, a shape and a word; when the line passes one, its part of the rule lights up and the link that leads to it
   turns navy. Steps can be dragged, so where a step sits says nothing about when it happens: nothing travels across the rule. */
let trace=null,traceFrame=0;
const traceDurationMs=3200,RUN={top:148,px:85,end:3.2};
const MOMENTS=[[0,'entrynode','Scan received','m-sent'],[1.8,'decision','Barcode matches','sp-m-cond'],[3.2,'success','Parcel verified','m-ok']];
const runY=s=>RUN.top+s*RUN.px;
function runField(){
 return '<section class="sp-runfield" aria-labelledby="sp-runTitle"><h2 id="sp-runTitle" class="sp-runtitle">This run<span class="meta">Seconds after the scan</span></h2>'
  +[0,1,2,3].map(s=>'<div class="sp-tick" style="top:'+runY(s)+'px"><span class="pl-time">+'+s+' s</span></div>').join('')
  +'<ol class="sp-moments">'+MOMENTS.map(([at,,word],i)=>'<li class="mark m-plan'+(i===1?' sp-mdia':'')+'" data-moment="'+i+'" style="top:'+runY(at)+'px"><i aria-hidden="true"></i>'+word+'<span class="sp-sr">, not yet</span></li>').join('')+'</ol>'
  +'<div class="pl-now sp-runnow" hidden><span></span></div><p class="sp-sr" id="sp-runStatus" role="status"></p></section>'
}
function stopTrace(){cancelAnimationFrame(traceFrame);trace=null}
/* Before any run every moment is not yet. During a run the line stands at its seconds, or under reduced motion at the last
   moment passed. After a run the field keeps the moments as they ended, so it reads as a record, until Replay or Restart case.
   Step 5 ties the field to the rule: each part the run has passed shows its time in a pill at its top right corner, the links
   on the path stay navy once passed, and a part that lights gets a ring that grows out of it and fades (not under reduced motion) */
function paintTrace(){
 const board=root.querySelector('.sp-board'),field=root.querySelector('.sp-runfield');if(!board||!field)return;
 const run=trace&&trace.id===item?trace:null,s=run?RUN.end*run.progress:-1,passed=run?MOMENTS.filter(m=>m[0]<=s+1e-6).length-1:-1;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(passed<0)delete board.dataset.step;else board.dataset.step=passed;
 board.querySelectorAll('.sp-node').forEach(n=>n.classList.toggle('sp-lit',passed>=0&&n.dataset.node===MOMENTS[passed][1]));
 /* The condition fills navy when its moment passes and stays filled */
 const cond=board.querySelector('.sp-cond');if(cond)cond.classList.toggle('sp-filled',passed>=1);
 MOMENTS.forEach(([at,id],i)=>{const n=board.querySelector('[data-node="'+id+'"]');if(!n)return;
  const host=n.querySelector('.sp-cicon')||n;let pill=host.querySelector(':scope>.sp-at');
  if(i<=passed){if(!pill){pill=document.createElement('span');pill.className='sp-at';pill.setAttribute('aria-hidden','true');host.appendChild(pill)}pill.textContent='+'+at.toFixed(1)+' s'}else pill?.remove();
  /* Once a run: the ring of a part the moment it lights, the outcome's too as the run ends */
  if(i<=passed&&(run.running||run.ending)&&!run.rings.has(id)){run.rings.add(id);if(!reduced)n.querySelector('.sp-ring')?.classList.add('sp-ringing')}});
 field.querySelectorAll('[data-moment]').forEach((li,i)=>{const on=i<=passed;li.className='mark '+(on?MOMENTS[i][3]:'m-plan')+(i===1?' sp-mdia':'');li.querySelector('.sp-sr').textContent=on?', passed at +'+MOMENTS[i][0].toFixed(1)+' s':', not yet'});
 const line=field.querySelector('.sp-runnow'),at=reduced&&passed>=0?MOMENTS[passed][0]:s;
 line.hidden=!run;if(run){line.style.top=runY(at)+'px';line.firstChild.textContent='+'+at.toFixed(1)+' s'}
 /* A tick label under the line's pill is hidden, as on the plan */
 hideUnder(run?line.firstChild:null,field.querySelectorAll('.sp-tick .pl-time'));
 const status=$('runStatus'),said=passed>=0?run.id+': '+MOMENTS[passed][2]+' at +'+MOMENTS[passed][0].toFixed(1)+' s':'';
 if(status.textContent!==said)status.textContent=said
}
function startTrace(){
 const task=tasks.find(t=>t.id===item);if(!task||task.kind!=='parcel'||trace?.running)return;
 stopTrace();trace={id:task.id,running:true,progress:0,rings:new Set()};const started=performance.now();
 render();
 function tick(timestamp){
  if(!trace||view!=='shared'||item!==task.id){stopTrace();return}
  trace.progress=Math.max(0,Math.min(1,(timestamp-started)/traceDurationMs));
  if(trace.progress<1){paintTrace();traceFrame=requestAnimationFrame(tick);return}
  trace.running=false;trace.ending=true;
  if(!task.done){task.verifiedAt=now;task.done=true;msg=task.id+' verified by packing at '+format(now)+'. Counts past the deadline updated.'}
  render();paintTrace();trace.ending=false
 }
 traceFrame=requestAnimationFrame(tick)
}
function drawLinks(){
 const board=root.querySelector('.sp-board');if(!board)return;
 for(const [id,xy] of Object.entries(nodePositions)){const n=board.querySelector('[data-node="'+id+'"]');if(!n)continue;n.style.left=xy[0]+'%';n.style.top=xy[1]+'px'}
 const bounds=board.getBoundingClientRect(),rect=n=>n.getBoundingClientRect(),nodeOf=id=>board.querySelector('[data-node="'+id+'"]');
 /* The lines of a condition meet its diamond, not its words */
 const at=id=>{const n=nodeOf(id);return rect(n.querySelector('.sp-diamond')||n)};
 const first=rect(board.querySelector('.sp-node'));
 const r1=v=>Math.round(v*10)/10,point=(r,x,y)=>[r1(r.left-bounds.left+r.width*x),r1(r.top-bounds.top+r.height*y)];
 /* Coordinates are written to one decimal, so drawing the wires again writes the same path */
 const path=(a,b,down,cls,e='',s=a)=>{const m=r1(down?(s[1]+b[1])/2:(s[0]+b[0])/2);return '<path class="'+cls+'"'+(e?' data-e="'+e+'"':'')+' d="M '+a+(s!==a?' L '+s:'')+' C '+(down?[s[0],m]:[m,s[1]])+' '+(down?[b[0],m]:[m,b[1]])+' '+b+'" marker-end="url(#sp-tip)"/>'};
 const cs=Array.from(board.querySelectorAll('.sp-fold')),row=rect(board.querySelector('.sp-tops'));
 let wires='',labels='';
 for(const [from,to,fx,fy,tx,ty,down,text,dash] of JSON.parse(board.dataset.links)){
  const a=point(at(from),fx,fy),b=point(at(to),tx,ty),words=nodeOf(from).querySelector('.sp-cwords');
  /* A line from a condition to a step lower than its words runs straight until it is clear of them, then bends */
  let s=a;if(words&&!down){const w=rect(words),clear=r1(w.right-bounds.left+10);if(b[1]>w.top-bounds.top&&clear>a[0]&&clear<b[0]-30)s=[clear,a[1]]}
  wires+=path(a,b,down,'sp-wire'+(dash?' sp-dash':''),from+'-'+to,s);
  if(text)labels+=down||Math.abs(b[1]-s[1])>40?'<text class="sp-linklabel" x="'+r1((s[0]+b[0])/2+10)+'" y="'+r1((s[1]+b[1])/2+4)+'">'+text+'</text>':'<text class="sp-linklabel" x="'+r1(s[0]+12)+'" y="'+r1(s[1]-8)+'">'+text+'</text>'}
 /* The row's wires are drawn only for tops whose dot is in view in the row */
 board.querySelector('svg').innerHTML='<defs><marker id="sp-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10Z"/></marker></defs>'+cs.map((n,i)=>{const a=point(rect(n),.5,1),x=a[0]+bounds.left;return x>=row.left&&x<=row.right?path(a,point(first,(i+1)/(cs.length+1),0),true,'sp-binding'):''}).join('')+wires+labels
}
on('scroll',e=>{if(e.target.classList?.contains('sp-tops'))drawLinks();if(e.target.classList?.contains('sp-cal'))e.target.classList.toggle('sp-scrolled',e.target.scrollLeft>0)},true);
const linkObserver=new ResizeObserver(()=>drawLinks());
let folding=0;
function changeScope(open,lane,id=null){if(trace?.running)stopTrace();
 pause();if(open){likeOpen=false;if(view!=='shared'){editorOpen=false;ruleLevel='area';graphReturn=view;planOffset=root.querySelector('.sp-cal')?.scrollLeft||0}originLane=lane;item=id;nodePositions={}}
 const update=()=>{view=open?'shared':graphReturn;queue=null;msg='';render();likeFade=false;if(!open&&view==='lanes'&&root.querySelector('.sp-cal'))root.querySelector('.sp-cal').scrollLeft=planOffset;root.querySelector(open?'#sp-back button':item?'[data-id="'+item+'"]':'.pl-chip[data-lane="'+originLane+'"]')?.focus({preventScroll:true})};
 if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const html=document.documentElement;folding++;likeFade=open;html.classList.add('sp-folding');
  /* With the time column always in view, a lane that is partly or wholly under it is cut at the column's edge for the whole
     fold, as a share of its own picture, so it never shows over the column. On a sheet that is not scrolled nothing is cut. */
  const before=open?underColumn():null;let after=null;
  const t=document.startViewTransition(()=>{update();if(!open)after=underColumn()});
  t.ready.then(()=>{for(const [m,side] of [[before,'old'],[after,'new']])m?.forEach((p,n)=>{try{foldAnims.push(document.documentElement.animate([{clipPath:'inset(0 0 0 '+p+'%)'},{clipPath:'inset(0 0 0 '+p+'%)'}],{duration:520,fill:'both',pseudoElement:'::view-transition-'+side+'('+n+')'}))}catch(e){}})}).catch(()=>{});
  t.finished.finally(()=>{foldAnims.splice(0).forEach(a=>a.cancel());if(!--folding)html.classList.remove('sp-folding')})}else update()
}
let foldAnims=[];
function underColumn(){const g=sheetGeom(),m=new Map();if(!g)return m;root.querySelectorAll('.sp-cal .sp-top[data-lanehead],.sp-cal .sp-col').forEach(el=>{const n=el.style.viewTransitionName,r=el.getBoundingClientRect();if(n&&n!=='none'&&r.width>0&&r.left<g.x0-.5)m.set(n,Math.min(100,(g.x0-r.left)/r.width*100).toFixed(2))});return m}
function moveNode(n,x,y){const board=n.parentElement;nodePositions[n.dataset.node]=[Math.max(0,Math.min(board.clientWidth-n.offsetWidth,x))/board.clientWidth*100,Math.max(board.querySelector('.sp-tops').offsetHeight+18,Math.min(board.clientHeight-n.offsetHeight,y))];drawLinks()}
on('pointerdown',e=>{const n=e.target.closest('.sp-node');if(!n||n.closest('.sp-g-net')||e.button!==0||e.target.closest('button,input'))return;pause();const x=n.offsetLeft,y=n.offsetTop;n.setPointerCapture(e.pointerId);n.onpointermove=v=>moveNode(n,x+v.clientX-e.clientX,y+v.clientY-e.clientY);n.onlostpointercapture=()=>n.onpointermove=null});
on('keydown',e=>{const n=e.target.closest('.sp-node');if(!n||n.closest('.sp-g-net')||!e.key.startsWith('Arrow'))return;e.preventDefault();moveNode(n,n.offsetLeft+({'ArrowRight':12,'ArrowLeft':-12}[e.key]||0),n.offsetTop+({'ArrowDown':12,'ArrowUp':-12}[e.key]||0))});
function seek(m){const was=now;routeDraft=false;now=m;tasks.forEach(t=>t.done=t.verifiedAt!==null&&t.verifiedAt<=m);replanned=appliedAt!==null&&m>=appliedAt;passes=replanned?plan():{...originalPasses};if(timer&&view==='lanes'&&level==='aisle'&&openAisle&&was<passes[openAisle]&&m>=passes[openAisle]&&!matchMedia('(prefers-reduced-motion: reduce)').matches)sweepAt=performance.now();const tm=$('time'),st=$('stamp');if(tm)tm.value=m;if(st)st.textContent=format(m);render()}
function rule(){const t=tasks.find(x=>x.id===item),parcel=t.kind==='parcel';return '<section class="panel pad sp-rule"><div class="sp-bar"><h2>'+t.id+', verification rule</h2>'+mark(look(t))+'</div><p>'+t.lane+'. Owner: '+t.owner+'. Due '+format(t.due)+'.</p><ol><li>Required: '+(parcel?'Matching parcel barcode':'Location scan after floor check')+'</li><li>Evidence: '+(t.done?'Matching scan recorded':parcel?'Pallet barcode only':'Next R1 pass at '+format(passes[t.lane]))+'</li><li>Outcome: '+(t.done?'Verified':parcel?'Ask packing to scan':state(t)==='At risk'?'Request earlier pass':'Await location scan')+'</li></ol>'+(parcel?btn('verify',trace?.running?'Scan in progress':t.done?'Replay verification':'Simulate matching parcel scan','btn go',trace?.running?'disabled':''):!parcel&&state(t)==='At risk'&&!replanned?btn('review','Review route impact','btn go'):'')+'</section>'}
let mapPick='',showRobot=false;
let mapMinute=null,mapAlternative=false,eventMinute=null;
/* Step 20: the map's time is in the demo remote (#demo-map): its time, Back to now, the slider and a list of the events the marks
   on the map's clock showed. The map keeps its events here for that list. */
let mapEv=[],mapJumpLast='';
function mapEvents(route,lanes){const ev=[],add=(minute,key,label)=>ev.push({minute,key,label,k:ev.length});
 for(const lane of lanes)add(route[lane],lane,lane+': R1 planned');
 for(const t of tasks.filter(t=>lanes.includes(t.lane))){add(t.due,'task-'+t.id,t.id+' in '+t.lane+': due');if(t.verifiedAt!==null&&t.verifiedAt<=now)add(t.verifiedAt,'task-'+t.id,t.id+' in '+t.lane+': verified')}
 mapEv=ev.sort((a,b)=>a.minute-b.minute||a.k-b.k);return ''}
function mapDemoDraw(){const box=document.getElementById('demo-map');if(!box)return;const m=mapMinute??now,f=format(m);
 const tb=document.getElementById('sp-maptime');if(tb&&tb.textContent!==f)tb.textContent=f;
 const nb=box.querySelector('[data-act=mapNow]'),nl='Back to now, '+format(now);if(nb&&nb.textContent!==nl)nb.textContent=nl;
 const sl=$('mapSlider');if(sl){if(Number(sl.value)!==m&&document.activeElement!==sl)sl.value=m;sl.setAttribute('aria-valuetext',f)}
 const j=$('mapjump'),o='<option value="" selected hidden>'+(mapEv.length?'All '+mapEv.length+' events':'No events')+'</option>'+mapEv.map((e,k)=>'<option value="'+k+'">'+format(e.minute)+', '+e.label+'</option>').join('');
 if(j&&o!==mapJumpLast){mapJumpLast=o;j.innerHTML=o;j.disabled=!mapEv.length}}
/* Step 20: the other sample cases' clock in the demo remote, drawn there once and then kept up: the shift's time, Play shift,
   Now and the slider; on the warehouse map, the map's time, Back to now, its slider and its events. Elsewhere it is empty. */
function spDemoDraw(tm){const T=document.getElementById('demo-time'),M=document.getElementById('demo-map');if(!T||!M)return;
 if(tm!=='plan'&&T.firstChild)T.innerHTML='';if(tm!=='map'&&M.firstChild){M.innerHTML='';mapJumpLast=''}
 if(tm==='plan'){if(!$('time'))T.innerHTML='<p class="dr-now"><b><output id="sp-stamp" for="sp-time"></output></b>, shift time</p><div class="dr-nav"><button type="button" class="dr-btn dr-go" id="sp-play"></button><button type="button" class="dr-btn" data-act="now">Now</button></div>'
   +'<label class="sr" for="sp-time">Shift time</label><input class="dr-range" id="sp-time" type="range" min="750" max="930" step="1">';
  const st=$('stamp'),p=$('play'),t=$('time'),f=format(now),l=timer?'Pause':'Play shift';if(st.textContent!==f)st.textContent=f;if(p.textContent!==l)p.textContent=l;if(Number(t.value)!==now)t.value=now}
 if(tm==='map'){if(!$('mapSlider'))M.innerHTML='<p class="dr-now"><b id="sp-maptime"></b>, map time</p><button type="button" class="dr-btn" data-act="mapNow"></button><label class="sr" for="sp-mapSlider">Map time</label><input class="dr-range" id="sp-mapSlider" type="range" min="750" max="930" step="1">'
   +'<label class="sr" for="sp-mapjump">Go to an event on the map</label><select id="sp-mapjump"></select>';mapDemoDraw()}}
/* The map at another time, from the remote's slider: the map's parts drawn again, the slider left as it is */
function mapSlide(v){mapMinute=v;eventMinute=null;const fragment=document.createElement('div');fragment.innerHTML=warehouseMap();
 for(const selector of ['.sp-maprules','.sp-mapfloor','.sp-mapinfo','.sp-mapnote']){const old=root.querySelector(selector),replacement=fragment.querySelector(selector);if(old&&replacement)old.replaceWith(replacement)}
 sizePins();mapDemoDraw();centerMapEvent()}
/* Map statuses as a shape and a word, drawn in the SVG */
const MAPWORD={ok:['m-ok','Verified by scan'],red:['m-red','Past its deadline'],bad:['m-bad','At risk'],new:['m-new','Still to do'],wait:['m-wait','Waiting for the scan']};
const SHAPE={red:'<rect x="9" y="22" width="11" height="11" rx="2" class="sp-sh-red"/><rect x="11" y="26.5" width="7" height="2" fill="#fff"/>',bad:'<polygon points="14.5,22 20.5,33 8.5,33" class="sp-sh-amber"/>',new:'<rect x="9" y="22" width="11" height="11" rx="2" class="sp-sh-amber"/>',wait:'<circle cx="14.5" cy="27.5" r="4.5" class="sp-sh-wait"/>',ok:'<circle cx="14.5" cy="27.5" r="5.5" class="sp-sh-ok"/>'};
function mapWord(t,s){return s==='Verified'?['ok','Verified by scan']:s==='Overdue'?['red','Past its deadline']:s==='Past due*'?['red','Past its deadline*']:s==='At risk'?['bad','At risk']:[t.kind==='parcel'?'new':'wait',s==='Due now'?'Due now':MAPWORD[t.kind==='parcel'?'new':'wait'][1]]}
function warehouseMap(){
 const m=mapMinute??now,route=mapAlternative&&!replanned&&$('scenario').value==='route'?plan():passes;
 const known=t=>t.verifiedAt!==null&&t.verifiedAt<=Math.min(m,now);
 const status=t=>known(t)?'Verified':m===t.due?'Due now':m>t.due?(m>now?'Past due*':'Overdue'):t.kind==='location'&&route[t.lane]>t.due?'At risk':'Open';
 const delta=tasks.filter(t=>zones[t.lane]==='Reserve'&&t.kind==='location'&&!known(t)).map(t=>({t,changed:(route[t.lane]-t.due>activeLimit)!==(route[t.lane]-t.due>limit)})).filter(r=>r.changed), impacted=new Set(delta.map(r=>r.t.id)), affected=new Set(delta.map(r=>r.t.lane));
 const groups=Object.keys(zones),reserve=groups.filter(l=>zones[l]==='Reserve');
 const rules=[{key:'reserve',label:'Verify by scan',lanes:reserve},...groups.filter(l=>zones[l]!=='Reserve'&&tasks.some(t=>t.lane===l&&t.kind==='location')).map(l=>({key:l,label:'Verify by scan',lanes:[l]}))];
 const parcels=tasks.filter(t=>t.kind==='parcel');
 if(parcels.length)rules.push({key:'parcel',label:'Match parcel barcode',lanes:[...new Set(parcels.map(t=>t.lane))]});
 const activeRule=rules.find(r=>'rule-'+r.key===mapPick),activeTask=tasks.find(t=>'task-'+t.id===mapPick);
 const activeLane=activeTask?.lane||(groups.includes(mapPick)?mapPick:null);
 const match=(r,t)=>r.key==='parcel'?t.kind==='parcel':t.kind==='location';
 const related=r=>!mapPick||r===activeRule||activeLane&&r.lanes.includes(activeLane)&&(!activeTask||match(r,activeTask));
 const columns=groups.length>30?10:5,rows=Math.ceil(groups.length/columns),w=columns*200,h=190+rows*190;
 const points=new Map(groups.map((l,i)=>[l,[15+i%columns*198,168+Math.floor(i/columns)*190]]));
 const node=(key,x,y,width,height,label,sub,cls,dim=false,extra='',aria='')=>'<g role="button" tabindex="0" aria-label="'+(aria||label+' '+sub)+'" data-pick="'+key+'" class="sp-mn '+cls+(dim?' sp-muted':'')+(mapPick===key?' sp-picked':'')+'" transform="translate('+x+' '+y+')"><rect width="'+width+'" height="'+height+'" rx="6"/><text x="9" y="'+(extra?16:18)+'">'+label+'</text>'+(sub?'<text class="sp-sub" x="9" y="34">'+sub+'</text>':'')+extra+'</g>';
 let links='',cards='',legend='';
 rules.forEach((r,i)=>{const x=16+i*195;legend+=node('rule-'+r.key,x,15,181,46,r.label,r.key==='parcel'?countWord(parcels.length,'parcel check'):countWord(r.lanes.length,'aisle'),'sp-policynode',!related(r)||impactOnly&&r.key!=='reserve');
 r.lanes.forEach(l=>{const [ax,ay]=points.get(l);const on=(!impactOnly||r.key==='reserve'&&affected.has(l))&&related(r)&&(!activeLane||l===activeLane);links+='<path class="sp-mapwire '+(on?'':'sp-muted')+'" d="M '+(x+90)+' 61 V '+(86+i*9)+' H '+(ax+5+i*3)+' V '+(ay-8)+' Q '+(ax+5+i*3)+' '+ay+' '+(ax+16)+' '+ay+'"/>'})});
 groups.forEach(l=>{const [x,y]=points.get(l),ts=tasks.filter(t=>t.lane===l),dim=(impactOnly&&!affected.has(l))||(activeRule?!activeRule.lanes.includes(l):activeLane&&activeLane!==l);
 cards+=node(l,x+12,y,164,44,l,(m===route[l]?'R1 scheduled here':(m<route[l]?'R1 planned ':'Scheduled visit ')+format(route[l])),'sp-aislenode'+(m===route[l]?' sp-atmoment':''),dim);
 ts.forEach((t,i)=>{const ty=y+51+i*44,wd=mapWord(t,status(t));links+='<path class="sp-mapwire '+(dim?'sp-muted':'')+'" d="M '+(x+21)+' '+(y+44)+' V '+(ty+19)+' H '+(x+32)+'"/>';cards+=node('task-'+t.id,x+32,ty,143,38,t.id,'','sp-tasknode'+(m===t.due||known(t)&&t.verifiedAt===m?' sp-atmoment':'')+(impactOnly&&impacted.has(t.id)?' sp-changed':''),impactOnly&&!impacted.has(t.id)||dim||activeRule&&!match(activeRule,t),SHAPE[wd[0]]+'<text class="sp-st sp-st-'+wd[0]+'" x="26" y="31">'+wd[1]+'</text>',t.id+', '+wd[1])});
 if(showRobot){links+='<path class="sp-robotwire" d="M 944 61 V 136 H '+(x+182)+' V '+(y+22)+' H '+(x+176)+'"/>';cards+='<text class="sp-passtime" x="'+(x+101)+'" y="'+(y+17)+'">'+format(route[l])+'</text>'}
 });
 if(showRobot)legend+=node('robot',876,15,106,46,'R1','Planned visits','sp-robotnode');
 const tw=activeTask&&mapWord(activeTask,status(activeTask));
 let info=activeRule?activeRule.label+': '+activeRule.lanes.join(', '):activeLane?(activeTask?'<b>'+activeTask.id+'</b> '+mark(MAPWORD[tw[0]],tw[1])+' due '+format(activeTask.due)+'. ':'')+activeLane+': planned pass '+format(route[activeLane])+'. '+rules.filter(related).map(r=>r.label).join(', '):mapPick==='robot'?'R1: '+groups.length+' planned aisle visits':'Select a rule, aisle or task to trace its connections.';
 const pinnedRules=rules.map(r=>'<button type="button" class="btn sm" aria-pressed="'+(mapPick==='rule-'+r.key)+'" data-pick="rule-'+r.key+'">'+r.label+'<small>'+(r.key==='parcel'?'Parcel checks':r.key==='reserve'?'Reserve aisles':r.lanes[0])+'</small></button>').join('')+(showRobot?'<button type="button" class="btn sm" aria-pressed="'+(mapPick==='robot')+'" data-pick="robot">R1<small>Planned visits</small></button>':'');
 const drill=activeTask?btn('task','Open task rule','btn sm','data-id="'+activeTask.id+'"'):activeRule?btn('maprule','Open the rule','btn sm','data-key="'+activeRule.key+'"'):'';
 return (limit!==activeLimit?'<div class="sp-bar sp-note">'+mark(['m-plan'],'Reserve draft, '+limit+' min')+'<div class="seg" role="group" aria-label="What the map shows">'+btn('scopeMode','Uses this rule, '+reserve.length+' aisles','','aria-pressed="'+!impactOnly+'"')+btn('impact','Outcome changes, '+countWord(delta.length,'check'),'','aria-pressed="'+impactOnly+'"')+'</div></div>':'')+'<div class="sp-bar"><b>'+groups.length+' aisles, '+tasks.length+' tasks, '+rules.length+' rule assignments</b>'+btn('maprobot',showRobot?'Hide R1 passes':'Show R1 passes','btn sm')+($('scenario').value==='route'&&!replanned?'<span class="pl-field sp-maproute"><label for="sp-mapRoute">Route</label><select id="sp-mapRoute"><option value="current">Current route</option><option value="draft" '+(mapAlternative?'selected':'')+'>Proposed route</option></select></span>':'')+'</div><div class="sp-mapinfo"><span>'+info+'</span> '+drill+' '+(mapPick?btn('mapclear','Clear selection','btn sm'):'')+'</div><div class="sp-mapworkspace">'+mapEvents(route,activeLane?[activeLane]:activeRule?activeRule.lanes:groups)+'<section class="sp-mapshell"><div class="sp-maprules" role="group" aria-label="Warehouse rules">'+pinnedRules+'</div><div class="sp-mapscroll" tabindex="0" aria-label="Scrollable warehouse map"><div class="sp-mapplane" style="width:'+w+'px"><svg class="sp-mapfloor" role="group" aria-label="Warehouse aisles and checks" viewBox="0 68 '+w+' '+(h-68)+'">'+links+cards+'</svg></div></div></section></div><small class="sp-mapnote meta">'+(m>now?'Preview of '+format(m)+'. *Past its deadline if still open. ':m<now?'As it was at '+format(m)+'. ':'')+'Schematic layout. Aisle positions are illustrative.</small>'
}
on('click',e=>{const n=e.target.closest('[data-pick]');if(n){impactOnly=false;mapPick=mapPick===n.dataset.pick?'':n.dataset.pick;render();root.querySelector('[data-pick="'+n.dataset.pick+'"]')?.focus({preventScroll:true})}});
on('keydown',e=>{if(e.target.matches('[data-pick]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
function centerMapEvent(){
 const port=root.querySelector('.sp-mapscroll');if(!port)return;
 const frame=port.getBoundingClientRect(),top=0;
 const cx=frame.left+port.clientWidth/2,cy=frame.top+(port.clientHeight+top)/2;
 const candidates=Array.from(port.querySelectorAll('.sp-mapfloor .sp-mn.sp-atmoment')).filter(n=>!n.classList.contains('sp-muted'));
 const chosen=candidates.find(n=>n.dataset.pick===mapPick)||candidates.sort((a,b)=>distance(a)-distance(b))[0];
 function offset(n){const r=n.getBoundingClientRect();return [r.left+r.width/2-cx,r.top+r.height/2-cy]}
 function distance(n){return Math.hypot(...offset(n))}
 if(chosen){const [dx,dy]=offset(chosen);port.scrollBy({left:dx,top:dy,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
}
const pinObserver=new ResizeObserver(entries=>{for(const {target} of entries)if(target.isConnected)target.parentElement.style.setProperty('--pinned-height',target.offsetHeight+'px')});
function sizePins(){pinObserver.disconnect();const row=root.querySelector('.sp-mapshell>.sp-maprules');if(row){row.parentElement.style.setProperty('--pinned-height',row.offsetHeight+'px');pinObserver.observe(row)}}
/* The page around the plan: the pills, the calendars, the bar over each view, and the page's own menu */
const cal=(k,glyph,label)=>'<button type="button" class="pl-cal" data-act="cal" data-cal="'+k+'" aria-pressed="true"><span class="bx" aria-hidden="true"></span><i class="kind '+glyph+'" aria-hidden="true"></i><span class="nm">'+label+'</span><span class="n"></span></button>';
/* The level switch. On the plan all four levels; with a rule open, Area (the rule as it is) and Network. */
const ruleHasNetwork=()=>tasks.find(x=>x.id===item)?.kind!=='parcel';
function levelSwitch(){const plan=view==='lanes',cur=plan?level:ruleLevel;
 const b=(k,t)=>{const on=plan||k==='area'||(k==='network'&&ruleHasNetwork());return '<button type="button" data-act="level" data-level="'+k+'" aria-pressed="'+(cur===k)+'"'+(on?'':' disabled')+'>'+t+'</button>'};
 return '<div class="seg" role="group" aria-label="How much of the warehouse you see">'+b('aisle','Aisle')+b('area','Area')+b('site','Site')+b('network','Network')+'</div>'}
function trail(){
 if(view==='overview'||view==='map')return '<p class="meta">North site</p><h1 class="sp-pagetitle">'+(view==='map'?'Warehouse map':'Shift overview')+'</h1>';
 const sep='<span aria-hidden="true">›</span>',north=btn('level','North','sp-crumbbtn','data-level="site"');
 if(view==='lanes'&&level==='aisle')return '<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span>'+sep+north+sep+btn('level',area,'sp-crumbbtn','data-level="area"')+sep+'<h1>'+openAisle+'</h1></nav>';
 if(view==='lanes'&&level==='site')return '<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span>'+sep+'<h1>North</h1></nav>';
 if(view==='lanes'&&level==='network')return '<nav class="pl-crumb" aria-label="Where you are"><h1>All sites</h1></nav>';
 if(view==='shared'&&ruleLevel==='network')return '<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span>'+sep+'<strong>Verify by scan</strong></nav>';
 if(view==='lanes')return '<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span>'+sep+north+sep+'<label class="sp-sr" for="sp-area">Area</label><h1 class="sp-areah"><select id="sp-area">'+areas().map(z=>'<option'+(z===area?' selected':'')+'>'+z+'</option>').join('')+'</select></h1></nav>';
 const parcel=tasks.find(x=>x.id===item)?.kind==='parcel';
 return '<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span><span aria-hidden="true">›</span><span>North</span><span aria-hidden="true">›</span>'+btn('plan',zones[originLane]||'Area','sp-crumbbtn')+'<span aria-hidden="true">›</span><strong>'+(parcel?'Match parcel barcode':'Verify by scan')+'</strong></nav>';
}
function calCounts(){
 if(view==='lanes'&&level==='aisle'){const ts=tasks.filter(t=>t.lane===openAisle);return {location:ts.filter(t=>t.kind==='location').length,parcel:ts.filter(t=>t.kind==='parcel').length,pass:1}}
 if(view==='lanes'&&(level==='site'||level==='network')){const its=tasks.concat(level==='network'?sampleSites().flatMap(x=>x.items):[]);return {location:its.filter(t=>t.kind==='location').length,parcel:its.filter(t=>t.kind==='parcel').length,pass:0}}
 const keys=planLanes(),inPlan=tasks.filter(t=>keys.includes(t.lane));return {location:inPlan.filter(t=>t.kind==='location').length,parcel:inPlan.filter(t=>t.kind==='parcel').length,pass:keys.length}}
const isRuleView=()=>['shared','rule','brackets','dest'].includes(view);
/* The page's menu follows the view: Rules while a rule is open, Shift plan otherwise. Only what changes is written. */
function syncPage(){const v=isRuleView()?'rules':'shiftplan';if(S.view!==v){S.view=v;const app=document.getElementById('app');if(app)app.dataset.v=v}if(typeof sideCaseSync==='function')sideCaseSync();
 document.querySelectorAll('.nav button[data-v]').forEach(b=>{const lit=b.dataset.v===v;if(lit!==(b.getAttribute('aria-current')==='page'))lit?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')})}
let barKey='';
/* When the plan opens, the menu scrolls just enough to show its calendars, keeping Shift plan in view */
function showCalsInMenu(){const nav=document.querySelector('.side .nav'),c=$('cals'),cur=nav&&nav.querySelector('button[aria-current]');if(!nav||!c||!c.getClientRects().length)return;
 const nr=nav.getBoundingClientRect(),need=c.getBoundingClientRect().bottom-nr.bottom+8;if(need<=0)return;
 const room=cur?cur.getBoundingClientRect().top-nr.top-56:need;nav.scrollTop+=Math.max(0,Math.min(need,room))}
function paintShell(){
 const entering=view==='lanes'&&root.dataset.view!=='lanes';
 syncPage();root.dataset.view=view;
 root.querySelectorAll('.sp-pills button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
 $('livenote').hidden=S.sc!=='live';
 const cals=$('cals');
 if(cals&&view==='lanes'){const n=calCounts(),off=level==='site'||level==='network';if(!cals.firstChild||calsWk){calsWk=false;cals.innerHTML='<p class="ngl" id="sp-calH1">Jobs</p><div class="pl-cals" role="group" aria-labelledby="sp-calH1">'+cal('location','k-stock','Location checks')+cal('parcel','k-disp','Parcel checks')+'</div><p class="ngl" id="sp-calH2">Also on the plan</p><div class="pl-cals" role="group" aria-labelledby="sp-calH2">'+cal('pass','k-pass','Robot passes')+'</div>'}
  for(const k in n){const b=cals.querySelector('[data-cal="'+k+'"]'),dis=off&&k==='pass';b.setAttribute('aria-pressed',String(dis?false:show[k]));b.disabled=dis;b.querySelector('.n').textContent=n[k]}}
 if(entering)showCalsInMenu();
 const key=[view,area,originLane,item,graphReturn,Object.keys(zones).length,level,openAisle,ruleLevel].join('|');
 if(key!==barKey){barKey=key;$('trail').innerHTML=trail();$('level').innerHTML=['lanes','shared','rule','brackets'].includes(view)?levelSwitch():'';$('back').innerHTML=view==='shared'&&ruleLevel!=='network'?btn('lanes',graphReturn==='brackets'?'Back to the rule calendar':graphReturn==='map'?'Back to the warehouse map':graphReturn==='overview'?'Back to Shift overview':'Open the lanes again','btn sm'):''}
}
function render(){demoSync();if(caseName==='weekend'&&(view==='lanes'||view==='dest')){wkRender();return}if(view==='dest')view='lanes';root.classList.remove('sp-wk');wkPersona();const port=root.querySelector('.sp-mapscroll'),mx=port?.scrollLeft||0,my=port?.scrollTop||0;const priorScroll=root.querySelector('.sp-cal')?.scrollLeft||0;const all=summary(tasks),late=all[0][1];$('clock').textContent=format(now);paintShell();$('stats').innerHTML=view==='overview'?'<ul class="sp-statusrow" aria-label="Checks by status">'+tally(tasks).map(x=>'<li>'+counted(x)+'</li>').join('')+'</ul>':'';
if(!['lanes','rule'].includes(view))lastDraftKey=null;
$('strip').innerHTML=!late?'<p class="btn sm sp-quiet"><span class="mark">Nothing past its deadline across the site</span></p>':btn('queue',mark(LOOK.Overdue,late+' '+(late===1?'past its deadline':'past their deadline')+' across the site'),'btn sm','aria-expanded="'+(queue==='all')+'"');const list=tasks.filter(t=>state(t)==='Overdue'&&(queue==='all'||t.lane===queue));
$('drawer').innerHTML=queue?'<section class="panel pad"><div class="sp-bar"><h2>'+(queue==='all'?'Past their deadline, all aisles':'Past their deadline in '+queue)+'</h2><span class="sp-grow"></span>'+btn('close','Close','btn sm')+'</div>'+(list.length?'<ul class="sp-list">'+list.map(t=>'<li><div><p><b>'+t.id+'</b> <span class="plate">'+t.lane+'</span></p><p class="meta">'+t.owner+', due '+format(t.due)+', '+(now-t.due)+' min past its deadline</p></div>'+btn('task','Inspect','btn sm','data-id="'+t.id+'" aria-label="Inspect '+t.id+'"')+'</li>').join('')+'</ul>':'<p>No checks past their deadline in this scope.</p>')+'</section>':'';
$('body').innerHTML=view==='brackets'?bracketCalendar():view==='map'?warehouseMap():view==='overview'?overview():view==='shared'?sharedPanel():lanes()+(view==='rule'?rule():'');$('notice').textContent=msg;if(view==='map'){sizePins();root.querySelector('.sp-mapscroll').scrollTo(mx,my);mapDemoDraw()}if(view==='brackets')paintBrackets();if(view==='shared'){drawLinks();paintTrace();if($('brNumber'))paintBrackets()}else if(view==='lanes'&&root.querySelector('.sp-cal')){root.querySelector('.sp-cal').scrollLeft=priorScroll;clearNowLabel();paintLinks()}}
/* A time label under the now pill is hidden, so the two never print over each other */
function hideUnder(pill,labels){const p=pill?.getBoundingClientRect();labels.forEach(l=>{const r=l.getBoundingClientRect();l.style.visibility=p&&r.top+3<p.bottom&&r.bottom>p.top?'hidden':''})}
function clearNowLabel(){const pill=root.querySelector('.sp-timecol>.pl-now span');if(pill)hideUnder(pill,root.querySelectorAll('.sp-timecol .sp-tick .pl-time'))}
on('click',e=>{const b=e.target.closest('button[data-act]');if(!b)return;pause();const a=b.dataset.act;
 if(a==='level'){goLevel(b.dataset.level);return}
 if(a==='aisle'){view==='lanes'&&level==='aisle'?goLevel('area'):goLevel('aisle',{lane:b.dataset.lane});return}
 if(a==='closeAisle'){goLevel('area');return}
 if(a==='zone'){goLevel('area',{zone:b.dataset.zone});return}
 if(a==='like'||a==='likeClose'){toggleLike(a==='like'&&!likeOpen);return}
 if(a==='propose'){const l=b.dataset.lane;likeProposed[l]=true;b.closest('.sp-likeblock').querySelector('.sp-likeline').textContent=PROPOSED;return}
 if(a==='toTop'){const row=root.querySelector('.sp-tops'),f=row?.querySelector('.sp-fold[data-lane="'+b.dataset.lane+'"]');if(f){const r=row.getBoundingClientRect(),q=f.getBoundingClientRect();row.scrollTo({left:row.scrollLeft+q.left-r.left-(r.width-q.width)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}return}
 /* See the request opens the Network level of the rule, with the rule's own movement, and lands on North's request */
 if(a==='seeRequest'){if(view==='shared'&&request)levelMove(()=>{ruleLevel='network';render();root.querySelector('#sp-northreq h3')?.focus({preventScroll:true})},'fade',{after:()=>root.querySelector('#sp-northreq')?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})});return}
 if(a==='withdraw'){if(e.detail>1)return;if(request)msg='The request for version '+request.version+' is withdrawn. Version '+activeRuleVersion+' stays live.';request=null;render();root.querySelector('#sp-versionbar [data-act=saveDraft]')?.focus();return}
 if(a==='northChoice'&&request){const r=request;request=null;if(b.dataset.choice==='approve'){activeLimit=r.value;activeRuleVersion=r.version;approved=r.value;approvals.push(r.value);trial=null;msg='Version '+r.version+' is live at North. The network approved '+r.value+' min.'}else{limit=activeLimit;trial=null;msg='The network declined version '+r.version+'. Its draft is discarded and version '+activeRuleVersion+' stays live.'}render();root.querySelector('.sp-g-net .sp-tops')?.focus();return}
 if(a==='netChoice'){netChoice=b.dataset.choice;const line=$('netChoice');if(line)line.textContent=netWords();return}
 if(a==='lane'){const l=b.dataset.lane;selected=l;area=zones[l];pinned='';peer='';prePreviewPair=null;view='lanes';queue=null;msg='';level='aisle';openAisle=l;lastAisle=l;aisleScroll=null;hoverCheck='';hoverFrom='';render();root.querySelector('[data-act=closeAisle]')?.focus();return}if(['mapNow','mapmark','mapLocate'].includes(a)){
 if(a==='mapNow'){mapMinute=null;eventMinute=null}
 else if(a==='mapmark'){mapMinute=Number(b.dataset.minute);eventMinute=mapMinute;if(b.dataset.count==='1')mapPick=b.dataset.key}
 else mapPick=b.dataset.key;
 render();centerMapEvent();return}
 if(a==='cal'){const k=b.dataset.cal;show[k]=!show[k];render();return}
 if(a==='now'){proposed=false;msg='';seek(startAt);return}
 if(a==='plan'){if(view==='shared'){graphReturn='lanes';if(zones[originLane])area=zones[originLane];changeScope(false)}else{view='lanes';queue=null;render()}return}
 if(a==='rules'){if(view!=='shared')changeScope(true,Object.keys(zones).find(l=>zones[l]==='Reserve'));return}
 if(a==='saveDraft'){if(e.detail>1)return;if(limit!==activeLimit&&!request){if(limit>allowedUpTo()){request={version:activeRuleVersion+1,value:limit};msg='Version '+request.version+' asks the network for '+limit+' min. Version '+activeRuleVersion+' stays live until the request is approved.'}else{activeLimit=limit;activeRuleVersion++;trial=null;msg='Version '+activeRuleVersion+' is live. The allowance is now '+limit+' min.'}}render();root.querySelector('#sp-versionbar [data-act=plan]')?.focus();return}
 if(a==='pin'||a==='unpin'){const lane=b.dataset.lane;if(a==='unpin'||lane===pinned){pinned='';peer=''}else if(!pinned)pinned=lane;else peer=lane;render();return}
 if(a==='reroute'){previewPass();return}
 if(a==='acceptPass'||a==='cancelPass'){if(a==='cancelPass'&&prePreviewPair)[pinned,peer]=prePreviewPair;prePreviewPair=null;if(a==='acceptPass'&&canReroute()){appliedAt=now;passes=plan();replanned=true;msg='Route applied in simulation. Checks await evidence.'}routeDraft=false;render();return}
 if(a==='extra'||a==='extraList'){extrasDialog(a==='extraList');return}
 if(a==='submitExtra'){const t=tasks.find(x=>x.id===$('extraId').value),kind=$('extraKind').value;extraChecks.push({key:extraChecks.length,id:t.id,lane:t.lane,kind,owner:kind==='robot'?'R1':'Inventory control',at:now,pass:passes[t.lane],observed:null});$('extras').close();render();extrasDialog(true);return}
 if(a==='observe'){extraChecks[Number(b.dataset.request)].observed=now;$('extras').close();render();extrasDialog(true);return}
 if(a==='schedule'){showSchedule(b.dataset.lane);return}if(a==='closeTiming'){editorOpen=false;render();root.querySelector('[data-act=editAction]')?.focus();return}if(a==='brFilter'){changesOnly=!changesOnly;paintBrackets();return}if(a==='verify'){startTrace();return}if(trace?.running&&a!=='shared')stopTrace();if(['editAction','discardDraft','trial','scanMatch','scanMiss','scopeMode','impact'].includes(a)){
 if(a==='editAction'){editorOpen=true;changesOnly=false}
 if(a==='discardDraft'){if(request)msg='The request for version '+request.version+' is withdrawn and its draft discarded.';changesOnly=false;limit=activeLimit;trial=null;impactOnly=false;request=null}
 if(a==='trial'){startTrial();editorOpen=true}
 if(a==='scanMatch'||a==='scanMiss')observeTrial(a==='scanMatch');
 if(a==='impact'||a==='scopeMode'){view='map';queue=null;impactOnly=a==='impact';mapPick='rule-reserve'}
 render();if(a==='editAction')$('brNumber').focus();if(a==='discardDraft')root.querySelector('#sp-versionbar [data-act=plan]')?.focus();if(a==='trial')root.querySelector('.sp-trial').scrollIntoView({block:'nearest'});return}
 if(a==='map'||a==='mapclear'||a==='maprobot'){if(a==='map')mapPick=view==='shared'?(tasks.find(t=>t.id===item)?.kind==='parcel'?'rule-parcel':zones[originLane]==='Reserve'?'rule-reserve':'rule-'+originLane):'';if(a==='mapclear'){mapPick='';impactOnly=false}if(a==='maprobot'){showRobot=!showRobot;if(!showRobot&&mapPick==='robot')mapPick=''}view='map';queue=null;render();return}if(a==='maprule'){const k=b.dataset.key;if(k==='parcel')inspect(tasks.find(t=>t.kind==='parcel'));else changeScope(true,k==='reserve'?Object.keys(zones).find(l=>zones[l]==='Reserve'):k);return}if(a==='shared'){if(view!=='shared')changeScope(true,b.dataset.lane);return}if(a==='lanes'&&view==='shared'){changeScope(false);return}if(a==='reset'){reset();return}if(a==='task'){inspect(tasks.find(t=>t.id===b.dataset.id));return}msg='';
if(a==='queue'){const k=b.dataset.lane||'all';queue=queue===k?null:k}else if(a==='close')queue=null;else if(a==='lane'){selected=b.dataset.lane;area=zones[selected];pinned='';peer='';view='lanes';queue=null}else if(['overview','lanes','rule'].includes(a)){view=a;queue=null}else if(a==='proposal'||a==='review'){proposed=true;view='overview';queue=null}else if(a==='cancel')proposed=false;else if(a==='apply'){appliedAt=now;passes=plan();replanned=true;proposed=false;msg='Route updated in the simulation. All affected checks still await scan evidence.'}render();if(view==='rule')root.querySelector('.sp-rule')?.scrollIntoView({block:'nearest'})});
const timeInput=e=>{pause();proposed=false;msg='';seek(+e.target.value)};
const playClick=()=>{if(timer){pause();return}if(now>=930)seek(750);const p=$('play');if(p)p.textContent='Pause';timer=setInterval(()=>{seek(now+1);if(now>=930)pause()},200)};
on('change',e=>{if(e.target.id==='sp-area'){area=e.target.value;pinned='';peer='';prePreviewPair=null;render();$('area').focus()}});
on('change',e=>{if(e.target.id==='sp-scope-choice'){pause();focusLane=e.target.value.split(', ')[0];render();$('scope-choice').focus({preventScroll:true})}});
on('input',e=>{
 if(e.target.id!=='sp-limit')return;
 const value=e.target.valueAsNumber;
 if(!Number.isInteger(value)||value<0||value>180){$('comparison').innerHTML='<p>Enter a whole number from 0 to 180.</p>';root.querySelector('[data-act=trial]').disabled=true;return}
 limit=value;takeBack();impactOnly=false;const sc=root.querySelector('.sp-timescroll'),sx=sc?.scrollLeft||0,sy=sc?.scrollTop||0;$('shiftTimeline').innerHTML=shiftTimeline();root.querySelector('.sp-timescroll').scrollTo(sx,sy);$('comparison').innerHTML=preview();$('versionbar').innerHTML=versionBar()
});
on('change',e=>{if(e.target.id==='sp-timeScope'){timelineScope=e.target.value;$('shiftTimeline').innerHTML=shiftTimeline();$('timeScope').focus({preventScroll:true})}if(e.target.id==='sp-trialDelay'&&trial)trial.delay=Number(e.target.value)});
on('change',e=>{if(e.target.id==='sp-mapRoute'){mapAlternative=e.target.value==='draft';eventMinute=null;render();centerMapEvent();$('mapRoute').focus({preventScroll:true})}});
/* ---- Moving between levels: 520 ms on the fold's curve, and nothing under reduced motion ----
   Aisle: the chosen lane travels to the first place, the lanes left of it leave under the time column, the lanes right of it
   stay while the drawer slides over them. Every moving part is clipped to the sheet. Site and Network: the chosen column grows
   to fill the sheet while the rest fades. A jump of more than one level, and the rule's Area and Network, are a plain fade. */
const LVL_EASE='cubic-bezier(.22,.75,.2,1)',LVL_ORDER=['aisle','area','site','network'];let leveling=0,lvAnims=[];
/* Each one is cancelled when its movement ends or is cut short, so none of them reaches a later movement or the fold */
function vtAnim(pseudo,frames){try{lvAnims.push(document.documentElement.animate(frames,{duration:520,easing:LVL_EASE,fill:'both',pseudoElement:pseudo}))}catch(e){}}
function sheetGeom(){const c=root.querySelector('.sp-cal');if(!c)return null;const r=c.getBoundingClientRect(),inner=r.left+c.clientLeft;return {inner,x0:inner+64+(c.scrollLeft>0?1:0),x1:inner+c.clientWidth}}
/* The named parts on the sheet. A lane off the sheet takes no part; the chosen lane moves only if the sheet shows all of it. */
function laneRects(keep){const m=new Map(),g=sheetGeom();if(!g)return null;let chosen=null;
 root.querySelectorAll('.sp-cal .sp-top[data-lanehead],.sp-cal .sp-col').forEach(el=>{const n=el.style.viewTransitionName;if(!n||n==='none')return;const r=el.getBoundingClientRect(),mine=keep.includes(n);if(mine&&n===keep[0])chosen=r;
  if(mine?(r.left<g.x0-1||r.right>g.x1+1):(r.right<=g.x0+1||r.left>=g.x1-1)){el.classList.add('sp-novt');return}m.set(n,r)});
 const d=root.querySelector('.sp-aisledrawer');if(d)m.set('sp-drawer',d.getBoundingClientRect());return {g,m,chosen}}
function fitZbox(){const c=root.querySelector('.sp-cal:not(.sp-lvl)'),z=c?.querySelector('.sp-zbox');if(!z)return;const sl=c.scrollLeft;z.style.left=(sl+64)+'px';z.style.right='auto';z.style.width=(c.clientWidth-64)+'px'}
function zoneRects(){fitZbox();const g=sheetGeom();if(!g)return null;const m=new Map();root.querySelectorAll('.sp-zbox').forEach(z=>{const n=z.style.getPropertyValue('--vt').trim();if(n)m.set(n,z.getBoundingClientRect())});return {g,m}}
/* Every part moves by transform alone, on the same clock as the parts the browser moves. Its clip stays put for the whole
   movement: a lane is cut where the sheet ends and where the time column starts, the drawer at its own edges. */
function animateAisle(b,a,lane,opening){
 if(!b.chosen||!a.chosen)return;const shift=a.chosen.left-b.chosen.left,x1=a.g.x1,hold=[{opacity:1},{opacity:1}];
 for(const n of new Set([...b.m.keys(),...a.m.keys()])){const o=b.m.get(n),w=a.m.get(n),grp='::view-transition-group('+n+')';if(o&&w){vtAnim(grp,[{zIndex:2},{zIndex:2}]);continue}
  const r=o||w,img='::view-transition-'+(o?'old':'new')+'('+n+')';let t=[0,0],clip;
  if(n==='sp-drawer'){const far=x1-r.left;t=o?[0,far]:[far,0];clip='inset(0px)';vtAnim(grp,[{zIndex:3},{zIndex:3}])}
  /* On a scrolled sheet the time column is out of view before the movement and in view after it, or the other way round:
     only then does the cut travel with it, from where the time column starts before to where it starts after (step 4) */
  else{if(r.left<(opening?b.chosen.left:a.chosen.left))t=o?[0,shift]:[-shift,0];const R=(x1-r.left).toFixed(1)+'px',cut=x=>{const L=(x-r.left).toFixed(1)+'px';return 'polygon('+L+' 0px,'+R+' 0px,'+R+' 100%,'+L+' 100%)'};clip=[cut(b.g.x0),cut(a.g.x0)]}
  vtAnim(grp,Array.isArray(clip)?[{clipPath:clip[0]},{clipPath:clip[1]}]:[{clipPath:clip},{clipPath:clip}]);vtAnim(img,[{transform:'translateX('+t[0].toFixed(1)+'px)'},{transform:'translateX('+t[1].toFixed(1)+'px)'}]);vtAnim(img,hold)}
}
/* The chosen column's box grows to fill the sheet, or shrinks back into its column, with a light violet wash on the way */
function animateZoom(b,a,name){if(!b.m.has(name)||!a.m.has(name))return;const g='::view-transition-group('+name+')',c='rgba(86,49,234,';
 vtAnim(g,[{backgroundColor:c+'0)',boxShadow:'inset 0 0 0 1px '+c+'0)'},{offset:.3,backgroundColor:c+'.08)',boxShadow:'inset 0 0 0 1px '+c+'.5)'},{backgroundColor:c+'0)',boxShadow:'inset 0 0 0 1px '+c+'0)'}]);
 vtAnim(g,[{zIndex:2},{zIndex:2}])}
function levelMove(update,mode,info={}){
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){update();info.after?.();return}
 const html=document.documentElement,cls={aisle:'sp-aisling',zoom:'sp-zooming',fade:'sp-plainfade'}[mode];
 leveling++;html.classList.add('sp-leveling',cls);
 const keep=info.lane?['head-'+info.lane.toLowerCase(),'track-'+info.lane.toLowerCase()]:[],measure=()=>mode==='aisle'?laneRects(keep):mode==='zoom'?zoneRects():null;
 const before=measure();let after=null;
 const t=document.startViewTransition(()=>{update();after=measure()});
 t.ready.then(()=>{if(!before||!after)return;if(mode==='aisle')animateAisle(before,after,info.lane,info.opening);else if(mode==='zoom')animateZoom(before,after,info.name)}).catch(()=>{});
 t.finished.finally(()=>{const done=lvAnims;lvAnims=[];done.forEach(x=>x.cancel());if(!--leveling)html.classList.remove('sp-leveling','sp-aisling','sp-zooming','sp-plainfade');if(root)root.querySelectorAll('.sp-novt').forEach(e=>e.classList.remove('sp-novt'));info.after?.()})
}
/* Aisle in the switch: the aisle open last in this area, else the first with a check past its deadline, else the first lane */
function pickAisle(){const ls=planLanes();if(lastAisle&&ls.includes(lastAisle))return lastAisle;return ls.find(l=>tasks.some(t=>t.lane===l&&state(t)==='Overdue'))||ls[0]}
const focusLevel=k=>root.querySelector('#sp-level [data-level="'+k+'"]')?.focus({preventScroll:true});
function goLevel(to,opts={}){
 if(view==='shared'){if(to!==ruleLevel&&(to==='area'||to==='network')&&ruleHasNetwork())levelMove(()=>{ruleLevel=to;render();focusLevel(to)},'fade');return}
 if(view!=='lanes')return;
 const from=level,zone=opts.zone||area;
 if(to===from&&!(to==='area'&&zone!==area))return;
 pause();queue=null;hoverCheck='';hoverFrom='';
 const far=Math.abs(LVL_ORDER.indexOf(to)-LVL_ORDER.indexOf(from))>1,sc=root.querySelector('.sp-cal');
 const keepScroll=()=>{if(from==='area'&&sc)areaScroll[area]=sc.scrollLeft},backScroll=()=>{const c=root.querySelector('.sp-cal');if(c)c.scrollLeft=areaScroll[area]||0};
 if(to==='aisle'){const lane=opts.lane||pickAisle();if(!lane)return;keepScroll();aisleScroll=from==='area'&&sc?sc.scrollLeft:null;
  levelMove(()=>{if(zones[lane])area=zones[lane];openAisle=lane;lastAisle=lane;level='aisle';render();root.querySelector('[data-act=closeAisle]')?.focus({preventScroll:true})},from==='area'?'aisle':'fade',{lane,opening:true});return}
 if(from==='aisle'&&to==='area'){const lane=openAisle;
  levelMove(()=>{level='area';render();const c=root.querySelector('.sp-cal'),h=root.querySelector('[data-lanehead="'+lane+'"]');
   if(c){if(aisleScroll!==null)c.scrollLeft=aisleScroll;else if(h&&(h.offsetLeft<c.scrollLeft+64||h.offsetLeft+h.offsetWidth>c.scrollLeft+c.clientWidth))c.scrollLeft=h.offsetLeft-64}
   root.querySelector('.sp-platebtn[data-lane="'+lane+'"]')?.focus({preventScroll:true})},'aisle',{lane,opening:false});return}
 if(to==='area'){levelMove(()=>{if(zone!==area){area=zone;pinned='';peer='';prePreviewPair=null}level='area';render();backScroll();focusLevel('area')},far?'fade':'zoom',{name:zoneName(zone)});return}
 if(to==='site'){keepScroll();const name=from==='network'?'zone-site-north':zoneName(area);levelMove(()=>{level='site';render();focusLevel('site')},far?'fade':'zoom',{name});return}
 if(to==='network'){keepScroll();levelMove(()=>{level='network';render();focusLevel('network')},far?'fade':'zoom',{name:'zone-site-north'})}
}
/* On the Aisle level a check block and its locations point at each other: pointing at or focusing one outlines the other */
function paintLinks(){if(view!=='lanes'||level!=='aisle')return;const face=root.querySelector('.sp-face');if(!face)return;const id=hoverCheck||face.dataset.solo;
 face.querySelectorAll('.sp-loc').forEach(c=>c.classList.toggle('sp-on',!!id&&c.dataset.check===id));
 root.querySelectorAll('.sp-col>.pl-task[data-id]').forEach(b=>b.classList.toggle('sp-hl',hoverFrom==='loc'&&b.dataset.id===hoverCheck))}
const linkable=el=>el&&el.closest?el.closest('.sp-lvl-aisle .sp-col>.pl-task[data-id],.sp-lvl-aisle .sp-loc'):null;
function linkFrom(el){const id=el?(el.dataset.id||el.dataset.check):'',from=el?(el.classList.contains('sp-loc')?'loc':'block'):'';if(id===hoverCheck&&from===hoverFrom)return;hoverCheck=id;hoverFrom=from;paintLinks()}
on('pointerover',e=>{const el=linkable(e.target);if(el)linkFrom(el)});
on('pointerout',e=>{const el=linkable(e.target);if(!el||el.contains(e.relatedTarget))return;const f=linkable(document.activeElement);linkFrom(f&&root.contains(f)?f:null)});
on('focusin',e=>{const el=linkable(e.target);if(el)linkFrom(el)});
on('focusout',e=>{if(linkable(e.target)&&!linkable(e.relatedTarget))linkFrom(null)});
/* The rule at the Network level: screen 4 of the reference, static, with the page's own rule sentence. North follows the plan. */
function northTried(){const rows=comparisons();return 'Tried on today: in Reserve the draft requests another pass for <strong>'+countWord(rows.filter(r=>r.after).length,'check')+'</strong>, where version '+activeRuleVersion+' requests one for '+rows.filter(r=>r.before).length+'.'}
function netWords(){return netChoice==='approve'?'Chosen: Approve for Midlands.':netChoice==='change'?'Chosen: Ask for a change.':netChoice==='decline'?'Chosen: Decline.':'Nothing chosen yet.'}
function networkPanel(){
 const std=STANDARD,live=activeLimit,draft=limit!==activeLimit?limit:null,asking=!!request;
 const north=asking?['Asks for '+request.value+' min','<b>Looser: needs approval</b>']:live===std?[std+' min, the standard']:live<std?[live+' min, tighter','Changed by the site']:[live+' min, looser','Approved by the network'];
 if(draft!==null&&!asking)north.push('Draft: '+draft+' min');
 const fold=(name,lines,draftLook)=>'<div class="pl-fold sp-fold'+(draftLook?' draft':'')+'"><span class="sp-foldtext"><b>'+name+'</b>'+lines.map(x=>'<span>'+x+'</span>').join('')+'</span><i class="sp-dot" aria-hidden="true"></i></div>';
 const node=(id,lb,text,cls='')=>'<div class="pl-step sp-node'+(cls?' '+cls:'')+'" data-node="'+id+'" role="group" aria-label="'+lb+': '+text.replace(/<[^>]+>/g,'')+'"><span><span class="lb">'+lb+'</span><br>'+text+'</span></div>';
 const own=live!==std?['North','West']:['West'],asks=asking?['Midlands','North']:['Midlands'],both=l=>l.join(' and ');
 const meta='All sites, folded to their tops. Five sites share this rule. '+both(own)+(own.length===1?' has a value of its own':' have values of their own')+', and '+both(asks)+(asks.length===1?' is asking for one.':' are asking for one.');
 return '<div class="sp-titlerow"><i class="kind k-stock sp-kind16" aria-hidden="true"></i><h1>Verify by scan</h1><span class="meta">Standard for all sites</span>'+mark(['m-new'],countWord(asks.length,'request')+' waiting')+'</div>'
  +'<p class="sp-sentence">When a floor check is reported, if the next robot pass is predicted to come more than <strong>'+std+' min</strong> after the deadline, request another pass. Otherwise wait for the planned pass. A matching location scan after the floor check verifies it. If it is not verified by the deadline, tell the shift lead.</p>'
  +'<p class="meta">'+meta+'</p>'
  +'<div class="sp-boardscroll"><div class="sp-board sp-g-net" data-links="[]"><div class="sp-tops" role="region" aria-label="Sites" tabindex="0">'+fold('North',north,asking)+fold('Midlands',['Asks for 40 min','<b>Looser: needs approval</b>'],true)+fold('South',['25 min, the standard'])+fold('West',['15 min, tighter','Changed by the site'])+fold('Scotland',['25 min, the standard'])+'</div><svg class="sp-links" aria-hidden="true"></svg>'
  +node('standard','Verify by scan, the standard','If the next pass comes more than <b>25 min</b> after the deadline, request another pass. If still not verified, tell the shift lead.')+node('change','What a site may change','Tighten the value freely. Loosen it with a reason and the network manager\'s approval.','late')+'</div></div>'
  +'<div class="sp-panels"><section class="panel pad sp-netreq"><h3>Request from Midlands</h3><p>Wait <strong>40 min</strong> instead of 25 before requesting another pass.</p><p>Reason given: one robot covers 62 aisles there, so its passes come 35 to 45 min apart.</p><div class="acts">'+btn('netChoice','Approve for Midlands',asking?'btn':'btn go','data-choice="approve"')+btn('netChoice','Ask for a change','btn','data-choice="change"')+btn('netChoice','Decline','btn','data-choice="decline"')+'</div><p class="meta" id="sp-netChoice" role="status">'+netWords()+'</p></section>'
  +(asking?'<section class="panel pad sp-netreq" id="sp-northreq"><h3 tabindex="-1">Request from North</h3><p>Wait <strong>'+request.value+' min</strong> instead of '+std+' before requesting another pass. Version '+request.version+' of Verify by scan in Reserve.</p><p>'+northTried()+'</p><div class="acts">'+btn('northChoice','Approve for North','btn go','data-choice="approve"')+btn('northChoice','Decline','btn','data-choice="decline"')+'</div></section>':'')
  +'<section class="panel pad"><h3>Tried on last week at Midlands</h3><p><strong>9 fewer</strong> extra passes.</p><p>The shift lead would have been told <strong>4 more times</strong>.</p><p class="meta">Nothing changes at the other four sites.</p></section>'
  +'<section class="panel pad"><h3>History</h3><p>Version 3, live since 12 November.</p><p>West tightened it to 15 min on 20 November. No approval was needed.</p>'+approvals.map(v=>'<p>North loosened it to '+v+' min today. The network approved it.</p>').join('')+'</section></div>'
}
/* ---- Step 6: the plan one step out in time, Friday 06:00 to Monday 06:00, for a grocery site (11 December) ---- */
/* ---- The weekend: one plan from Friday 06:00 to Monday 06:00 ----
   Hours count from Friday 00:00. The nine shifts start at 06:00, 14:00 and 22:00; robots scan on every 22:00 shift.
   Nothing here is placed by hand: every block comes from the packages, their waits and the shift limits. */
const WK_SH=[6,14,22,30,38,46,54,62,70],WK_END=78,WK_NOW=9,WK_FREE=7,WK_NIGHTS=[2,5,8];
const WK_DAY=['Thu','Fri','Sat','Sun','Mon'],WK_DAYW=['Thursday','Friday','Saturday','Sunday','Monday'];
const wkAt=h=>{const d=Math.floor(h/24),m=Math.round((h-24*d)*60);return WK_DAY[d+1]+' '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const wkClock=h=>wkAt(h).slice(4);
const wkNight=d=>WK_DAYW[d+1];
const wk1=x=>{const r=Math.round(x*10)/10;return r===0?'0':r.toFixed(1)};
const wkH=x=>{const r=Math.round(x*10)/10;return (Number.isInteger(r)?String(r):r.toFixed(1))+' h'};
const WK_GIVEN={pallets:62,saving:14,empty:48,notEmpty:14,fwd:30,dest:11,back:110,trailers:18,short:2,robots:2,weekday:25,locations:40000};
const WK_DEF={check:8,move:12,clear:4,take:3,limit:24,seen:23,results:'end',feed:30,crew:12,setup:1,putaway:2,wait:6,fwdClear:1,backScan:1,saving:'even'};
const wkShiftOf=h=>WK_SH.findIndex(s=>h>=s&&h<s+8);
/* Hours a driver has in a shift: the rest of the shift that is under way, else eight */
const wkHours=i=>Math.min(8,WK_SH[i]+8-Math.max(WK_SH[i],WK_NOW));
/* A scan night d: 0 Friday, 1 Saturday, 2 Sunday, -1 Thursday. Forward pick is seen first, then the back aisles. Step 13: the
   results are in when the last of the night's scans has ended; with a morning hour chosen instead, by that hour the next
   morning. Either way never before the scans they come from have ended. */
const wkResAt=(V,d,end)=>V.results==='end'?end:Math.max(24*(d+1)+V.results,end);
function wkScan(V,d){const seen=24*d+(V.seen>=12?V.seen:24+V.seen);return {d,seen,results:wkResAt(V,d,seen+V.fwdClear+V.backScan)}}
/* Step 18: her scan's results follow the same assumed value: when it ends, or with a morning hour chosen, by that hour the next
   morning, never before it ends */
const wkResMine=(V,end)=>{if(V.results==='end')return end;let r=24*Math.floor(end/24)+V.results;if(r<end-1e-9)r+=24;return r};
const wkScanDur=(V,lane)=>lane==='fwd'?V.fwdClear:V.backScan;
/* The hours a job of hers may take on a shift in a lane: the shift's hours, less the hour of any scan in that lane on it */
const wkCapFor=(V,lane,i,scans)=>wkHours(i)-(WK_NIGHTS.includes(i)?(lane==='fwd'?V.fwdClear:lane==='back'?V.backScan:0):0)-(scans||[]).reduce((x,c)=>x+(c.lane===lane&&c.i===i?wkScanDur(V,lane):0),0);
/* Saturday's scans as the facts move them: into the quiet hour the six early trailers were due, forward pick first. Their
   results follow them (step 13, part 2) */
const wkSatMoved=V=>{const a=WK_PL.slot,fw=[a,a+V.fwdClear],bw=[fw[1],fw[1]+V.backScan];return {fw,bw,results:wkResAt(V,1,bw[1])}};
/* What the plan says of the moved scans' results: still by the planned hour, or how much later they come */
const wkResWords=(N,cap)=>(cap?'R':'r')+(N.results>N.planned+WK_EPS?'esults at '+wkClock(N.results)+', '+wkH(N.results-N.planned)+' later than planned':'esults still by '+wkClock(N.results));
/* The freshest scan whose results are in at hour t */
function wkFreshest(V,t){for(let d=2;d>=-1;d--){const s=wkScan(V,d);if(s.results<=t)return s}return null}
/* The same, as the replay knows it at its clock: once the trailers have moved Saturday's scans, their results come at their own hour */
/* Step 18: the scans whose results come in, the nights' as the replay has them and hers, in the order they come */
function wkResultsIn(R){const P=R.P,l=[0,1,2].map(d=>({...R.night(d),d}));for(const c of P.my?P.my.scans:[])l.push({...c,mine:true});return l.sort((x,y)=>x.results-y.results)}
function wkFreshestR(R,t){let b=null;for(let d=2;d>=-1;d--){const s=d>=0&&R.night?R.night(d):wkScan(R.P.V,d);if(s.results<=t){b={d,seen:s.seen,results:s.results};break}}
 /* Step 18: and hers, in forward pick, once its results are in */
 for(const c of R.P.my?R.P.my.scans:[])if(c.lane==='fwd'&&c.results<=t&&(!b||c.seen>b.seen))b={d:null,mine:c.id,seen:c.seen,results:c.results};return b}

/* Step 9: the site manager may move four blocks by hand before sending: the forward checks, the back-aisle checks and the two
   waves. Her moves belong to an option (hand = {id: shift}). A block she placed goes first, on her shift, with the drivers it
   needs, over the limit if need be; everything else is placed by the rules around it. A block she placed keeps its rules: it
   never starts before what it waits for, so a later change can push it to the first shift its rules allow, and it says so.
   Its effective shift depends on where the rest lands, so the placing is repeated until it settles (it only ever moves later). */
const WK_MOVABLE=['fwd','back','w1','w2'];
function wkPlan(opt,V,ans={},act={},hand={},rem=[],add=[]){
 /* Step 17: a job she removed is not placed at all, and a move of it by hand means nothing */
 const H={};for(const k of WK_MOVABLE)if(hand&&Number.isInteger(hand[k])&&hand[k]>=0&&hand[k]<9&&hand[k]!==WK_FREE&&!(rem||[]).includes(k))H[k]=hand[k];
 if(!Object.keys(H).length){const P=wkPlan1(opt,V,ans,act,null,null,rem,add);P.hand={};return P}
 let eff={...H},P=null;
 for(let k=0;k<6;k++){P=wkPlan1(opt,V,ans,act,eff,H,rem,add);let same=true;const nx={};
  for(const id of Object.keys(H)){const q=P.byId[id];if(!q){delete H[id];delete eff[id];continue}nx[id]=q.parts.length?q.parts[0].i:9;if(nx[id]!==eff[id])same=false}
  if(same)break;eff=nx}
 P.hand=H;return P}
function wkPlan1(opt,V,ans,act,eff,H,rem,add){
 const G=WK_GIVEN,load=Array(9).fill(0),list=[],byId={},asks=[],rm=new Set((rem||[]).filter(k=>WK_MOVABLE.includes(k)));
 /* Step 18: what she added. Her jobs take their drivers first on their shift. Her scans take no drivers: trucks keep out of their
    lane for their hour, and from their results they are scans of their lane like any other */
 const AS=[],AJ=[];
 for(const a of add||[]){if(!a||!Number.isInteger(a.i)||a.i<0||a.i>=9||a.i===WK_FREE)continue;
  if(a.kind==='scan'&&(a.lane==='fwd'||a.lane==='back')&&Number.isFinite(a.from)){const dur=wkScanDur(V,a.lane);AS.push({...a,mine:true,dur,seen:a.from,end:a.from+dur,results:wkResMine(V,a.from+dur),why:[]})}
  else if(a.kind==='job'&&['fwd','back','dock'].includes(a.lane)&&a.people>0)AJ.push(a)}
 const myLoss=(lane,i)=>AS.reduce((x,c)=>x+(c.lane===lane&&c.i===i?c.dur:0),0);
 /* Step 32: what the placing below keeps of hours */
 const X=wkECtx(V,AS,AJ,load,byId);
 /* B and C put the forward zone first. The back aisles are rescanned only when the site manager says a fresh scan may clear a
    dispute (step 8); otherwise a person looks at every one. C leaves the back-aisle checks for after Monday; D does only
    inbound this weekend. */
 const fz=opt==='B'||opt==='C',rescan=opt==='B'&&ans.clear==='yes',inb=opt==='D';
 const hrs=(n,per)=>n*per/60;
 const lastShift=p=>p.parts.length?p.parts[p.parts.length-1].i:99,endOf=p=>p.parts.length?WK_SH[lastShift(p)]+8:Infinity;
 /* Drivers a block needs on shift i, whole: a wave loses the hour forward pick is kept clear on a scan night */
 const perOf=(p,i)=>wkHours(i)-(p.trucks&&WK_NIGHTS.includes(i)&&p.clearZone?p.clearZone:0)-(p.trucks?myLoss(p.lane,i):0),needOf=(p,i)=>Math.ceil(hrs(p.n,p.per)/perOf(p,i)-1e-9);
 /* Her blocks take their drivers first */
 if(eff)for(const [id,i] of Object.entries(eff)){if(i>=9)continue;const n=id==='fwd'?G.fwd:id==='w1'?G.empty:id==='w2'?G.notEmpty:opt==='B'&&ans.clear==='yes'?G.back-(act.cleared??Math.round(G.back*V.clear/10)):G.back,
  wave=id[0]==='w';wkEHold(X,X.pre[id]=wkEHand(X,{n,per:wave?V.move:V.check,trucks:wave,lane:id==='back'?'back':'fwd',clearZone:V.fwdClear},i))}
 /* Step 18: her jobs, each a block she placed with the drivers she gave it, first on its shift, over the limit if need be. They wait
    for nothing, free nothing and rest on no scan. Drawn after the plan's own jobs in their cell. */
 const mineJ=AJ.map(a=>{const each=Math.max(1,Math.min(a.hours,wkCapFor(V,a.lane,a.i,AS))),n=a.people*each;load[a.i]+=X.hourly.has(a.i)?0:a.people;
  return {id:a.id,lane:a.lane,kind:'own',own:a,n,per:60,from:a.i,parts:[{i:a.i,n,drivers:a.people}],moved:[],left:0,origin:'own',each}});
 /* The shifts a block may start on, by its own rules, for the list in its detail */
 const optsOf=p=>{const o=[];for(let i=Math.max(0,p.from);i<9;i++){if(i===WK_FREE)continue;if(p.allowed&&p.allowed(i))continue;o.push(i)}return o};
 /* A block she placed: from her shift, or the first shift after it its rules allow */
 function placeHand(p,h,e){
  p.parts=[];p.moved=[];p.byHand=true;p.handAt=h;
  /* Held: at her shift if its rules hold it there, else where the plan's own placing would have been held */
  let h1=null,h2=null;for(let i=p.from;i<Math.min(h,9);i++){const why=p.allowed?p.allowed(i):'';if(why){h1={i,why};break}}
  let i=Math.max(h,p.from);
  for(;i<9;i++){if(i===WK_FREE&&!p.free)continue;const why=p.allowed?p.allowed(i):'';if(why){if(!h2)h2={i,why};continue}break}
  if(h2||h1)p.held=h2||h1;
  if(i<9){const x=wkEHand(X,p,i);p.parts.push(x);wkEHold(X,x,i===e?X.pre[p.id]:null);p.left=0}else p.left=p.n;
  if(i!==h)p.handMoved={from:h,to:i};
  p.opts=optsOf(p);list.push(p);byId[p.id]=p;return p}
 /* Place a package: from its first possible shift, skip shifts it may not use, move on when a shift is full, split only when
    it could never fit one shift whole. */
 function place(p){
  if(H&&H[p.id]!==undefined)return placeHand(p,H[p.id],eff[p.id]);
  p.parts=[];p.moved=[];let left=p.n,i=p.from;
  while(left>0&&i<9){
   if(p.fixed!==undefined&&i!==p.fixed&&!p.parts.length&&i<p.fixed){i++;continue}
   if(i===WK_FREE&&!p.free){i++;continue}
   const why=p.allowed?p.allowed(i):'';if(why){if(!p.held)p.held={i,why};i++;continue}
   const per=wkHours(i)-(p.trucks&&WK_NIGHTS.includes(i)&&p.clearZone?p.clearZone:0)-(p.trucks?myLoss(p.lane,i):0),need=Math.ceil(hrs(left,p.per)/per-1e-9),free=(p.asked?Infinity:V.take-load[i]);
   const f=wkEFit(X,p,i,left,free);if(f){p.parts.push(f);wkEHold(X,f);left=0;break}
   if(Math.ceil(hrs(left,p.per)/(8-(p.trucks&&p.clearZone?p.clearZone:0))-1e-9)>V.take&&free>0&&!p.asked){const x=wkESplit(X,p,i,free);if(x){p.parts.push(x);wkEHold(X,x);left-=x.n}}
   else p.moved.push(i);
   i++}
  p.left=left;if(WK_MOVABLE.includes(p.id))p.opts=optsOf(p);list.push(p);byId[p.id]=p;return p}
 /* 1. The forward checks: the 11 disputed destinations first */
 const fwd=inb||rm.has('fwd')?null:place({id:'fwd',lane:'fwd',kind:'check',n:G.fwd,per:V.check,from:0,origin:'system',forReslot:opt==='C'});
 const afterFwd=fwd?lastShift(fwd)+1:0;
 /* 2. The back-aisle checks in A: count first, all 140 by people. Nothing ties them to the forward checks; they land in the
    first shift with room, so a full shift moves them on and says so (12 December, answer 1) */
 let backA=null;
 if(opt==='A'&&!rm.has('back'))backA=place({id:'back',lane:'back',kind:'check',n:G.back,per:V.check,from:0,origin:'system'});
 /* The scan a move may rest on: the freshest one at the start of the shift, no older than the limit */
 const aEnd=opt==='A'?Math.max(fwd?endOf(fwd):-Infinity,backA?endOf(backA):-Infinity):null;
 const confirmNight=opt==='A'?(()=>{for(let d=0;d<=2;d++)if(wkScan(V,d).seen>=aEnd)return d;return 3})():null;
 /* Step 18: the scans of forward pick a move may rest on are the nights' and hers. A move needs one seen after a given hour (wave 2:
    after Thursday's scan, which saw its destinations taken; in Count first, after the counts), with its results in by the start of
    the shift and no older than the limit. With the nights' scans alone this is the rule as it was. */
 const fresh=t=>{let b=wkFreshest(V,t);for(const c of AS)if(c.lane==='fwd'&&c.results<=t+1e-9&&(!b||c.seen>b.seen))b={d:null,mine:c.id,seen:c.seen,results:c.results};return b};
 const afterOf=minNight=>opt==='A'?Math.max(aEnd-1e-9,wkScan(V,confirmNight-1).seen):minNight<0?-Infinity:wkScan(V,minNight-1).seen;
 const everAfter=after=>[0,1,2].some(d=>wkScan(V,d).seen>after)||AS.some(c=>c.lane==='fwd'&&c.seen>after);
 function scanOk(i,after){const s=fresh(WK_SH[i]);if(!s||!(s.seen>after))return everAfter(after)?'scan':'never';return WK_SH[i]-s.seen<=V.limit?'':'old'}
 const firstScanShift=(after,from)=>{for(let i=from;i<9;i++)if(!scanOk(i,after))return i;return 9};
 /* The first shift from which a look at n destinations fits under the limit; a wave asks only when the look brings it forward */
 const lookAt=(n,from)=>{for(let i=from;i<9;i++){if(i===WK_FREE)continue;if(needOf({n,per:V.check},i)<=V.take-load[i])return i}return 9};
 /* 3. The two waves. Each may also be released by a person's look, when you say so. */
 /* Step 17: without the forward checks nobody looks at the 11 disputed destinations, so wave 1 moves the other 37 only and no longer
    waits; its 11 moves are left undone. A wave she removed is not placed. */
 const waves=(inb?[]:[['w1',G.empty-(fwd?0:G.dest),-1],['w2',G.notEmpty,0]]).map((x,k)=>[...x,k]).filter(x=>!rm.has(x[0])).map(([id,n,night,k])=>{
  const minNight=opt==='A'?confirmNight:night,after=afterOf(minNight),from=afterFwd,byScan=firstScanShift(after,from),hw=H&&H[id]!==undefined;
  /* Placed by her, a wave asks only when the scan it would rest on at her shift is not good enough */
  const asks_=hw?fz&&from<9&&!!scanOk(Math.max(H[id],from),after)&&firstScanShift(after,Math.max(H[id],from))<9:fz&&byScan>from&&byScan<9&&lookAt(n,from)+1<byScan;
  const look=asks_&&ans[id]==='look';
  let lk=null;
  if(look)lk=place({id:'look'+(k+1),lane:'fwd',kind:'check',n,per:V.check,from:afterFwd,origin:'answer',forWave:id});
  const w=place({id,lane:'fwd',kind:'move',n,per:V.move,from:look?lastShift(lk)+1:from,trucks:true,clearZone:V.fwdClear,origin:asks_&&!ans[id]?'ask':fwd||opt==='A'?'wait':'system',
   wave:k+1,minNight,after,look:!!look,lookPkg:lk,asks:asks_,byScan,noFwd:!fwd&&k===0,
   allowed:look?null:i=>scanOk(i,after)});
  if(w.origin==='system'&&w.held)w.origin='wait';
  if(asks_)asks.push(id);
  return w});
 /* 4. Inbound, in both options: set up receiving, the trailers, the put-away */
 const setup=place({id:'setup',lane:'dock',kind:'inbound',n:V.setup*8*60/60,per:60,from:4,fixed:4,origin:'system',drivers:V.setup});
 asks.push('dock');
 const lend=ans.dock==='lend'?place({id:'lend',lane:'dock',kind:'inbound',n:G.short*8,per:60,from:5,fixed:5,origin:'answer',asked:true}):null;
 /* Lent drivers leave the WMS queue like any other: they count against the limit. An answer may go over it, and says by how much */
 const put=place({id:'put',lane:'back',kind:'inbound',n:V.putaway*8,per:60,from:6,fixed:6,origin:'system',trucks:true});
 /* 5. The back-aisle checks in B. By default a person looks at all 110, in the first shift with room once the forward zone has
    its drivers. After the site manager's yes, the robots rescan them on Friday night and people check what the rescan left. */
 let backB=null;
 /* Step 18: the rescan is the first scan of the back aisles after now: Friday night's, or hers when its results come first */
 const rsc=(()=>{const n=wkScan(V,0);let b={d:0,seen:n.seen,results:n.results};for(const c of AS)if(c.lane==='back'&&c.seen>=WK_NOW-1e-9&&c.results<b.results)b={d:null,mine:c.id,seen:c.seen,results:c.results};return b})();
 if(opt==='B'&&!rm.has('back')){asks.push('clear');
  if(rescan){const cleared=act.cleared??Math.round(G.back*V.clear/10),rs=rsc;
   backB=place({id:'back',lane:'back',kind:'check',n:G.back-cleared,per:V.check,from:WK_SH.findIndex(s=>s>=rs.results),origin:'wait',waitFor:'rescan',cleared,estimate:Math.round(G.back*V.clear/10),actual:act.cleared!==undefined,asksClear:true})}
  else backB=place({id:'back',lane:'back',kind:'check',n:G.back,per:V.check,from:0,origin:'system',asksClear:true})}
 const back=backA||backB;
 /* Hours for checks and re-slot, from the minutes, rounded only when shown */
 /* Step 9, part 3: only what is planned before Monday 06:00 counts, as Re-slot and inbound's do */
 for(const p of mineJ){list.push(p);byId[p.id]=p}
 const people=['fwd','look1','look2','w1','w2','back'].map(k=>byId[k]).filter(Boolean).concat(mineJ),hours=people.reduce((a,p)=>a+p.parts.reduce((b,x)=>b+hrs(x.n,p.per),0),0);
 const landed=t=>waves.reduce((a,w)=>a+w.parts.filter(x=>WK_SH[x.i]+8<=t).reduce((b,x)=>b+x.n,0),0);
 const moved=landed(WK_END),saved=V.saving==='all'?(moved===G.pallets?G.saving:0):G.saving*moved/G.pallets;
 const freeSteps=[...new Set(waves.flatMap(w=>w.parts.map(x=>WK_SH[x.i]+8)))].sort((a,b)=>a-b).map(t=>({t,n:landed(t)}));
 /* What each scan night is asked for: forward pick first, then the back-aisle locations */
 /* Step 18: who first sees a job's end in its lane: a night's scan, or hers when it comes first */
 const seer=(lane,e)=>{let b=null;for(let d=0;d<=2;d++){const c=wkScan(V,d);if(c.seen>=e){b={d,seen:c.seen};break}}for(const c of AS)if(c.lane===lane&&c.seen>=e&&(!b||c.seen<b.seen))b={mine:c.id,seen:c.seen};return b};
 const askOf=(w,f)=>fz&&!w.look&&w.held&&w.parts.length&&f(fresh(WK_SH[w.parts[0].i]));
 const nights=[0,1,2].map(d=>{const s=wkScan(V,d),fwdWhy=[],backWhy=[],is=r=>r&&r.d===d;
  if(opt==='A'&&confirmNight===d)fwdWhy.push('confirm');
  waves.forEach(w=>{if(askOf(w,is))fwdWhy.push('look'+w.wave)});
  waves.forEach(w=>{if(is(seer('fwd',endOf(w))))fwdWhy.push('see'+w.wave)});
  if(fwd&&is(seer('fwd',endOf(fwd))))fwdWhy.push('seefwd');
  if(rescan&&rsc.d===d)backWhy.push('rescan');
  if(back&&back.parts.length&&is(seer('back',endOf(back))))backWhy.push('seeback');
  return {...s,fwdWhy,backWhy}});
 /* What her scans are asked for, as a night's are */
 for(const c of AS){const is=r=>r&&r.mine===c.id;
  if(c.lane==='fwd'){waves.forEach(w=>{if(askOf(w,is))c.why.push('look'+w.wave)});waves.forEach(w=>{if(is(seer('fwd',endOf(w))))c.why.push('see'+w.wave)});if(fwd&&is(seer('fwd',endOf(fwd))))c.why.push('seefwd')}
  else{if(rescan&&rsc.mine===c.id)c.why.push('rescan');if(back&&back.parts.length&&is(seer('back',endOf(back))))c.why.push('seeback')}}
 const seenNight=p=>{const r=seer(p.lane==='back'&&p.kind==='check'?'back':'fwd',endOf(p));return !r?null:r.mine?AS.find(c=>c.id===r.mine):nights[r.d]},seenBy=p=>seenNight(p)?.results??null;
 /* What this weekend leaves for after Monday 06:00: disputed locations nobody looks at, pallets that do not move */
 const cleared=back&&back.cleared?back.cleared:0,looked=(fwd?fwd.n-fwd.left:0)+(back?back.n-back.left+cleared:0),unchecked=G.fwd+G.back-looked;
 return {opt,V,ans,list,byId,fwd,back,waves,setup,lend,put,load,asks,hours,moved,saved,freeSteps,nights,seenBy,seenNight,confirmNight,fz,rescan,inb,looked,unchecked,
  rem:[...rm],w1:byId.w1||null,w2:byId.w2||null,add:add||[],my:{jobs:mineJ,scans:AS},fresh,rsc,
  w1age:(w=>!w||w.look||!w.parts.length?null:WK_SH[w.parts[0].i]-fresh(WK_SH[w.parts[0].i]).seen)(byId.w1)};
}
/* ---- Step 32, the plan keeps its hours: this builder's part starts here ---- */
/* Step 32 (17 December): the scheduler and the hour grid count the same hours.
   - wkHSpan() gives a job's hours on a shift: from its earliest start, its hours of work for each driver and the closed stretches
     of its lane, the start, the end, the stops, what moved the start (by) and the open hours, the hours from the start to the
     handover that nothing closes. wkTimes() draws with it and the scheduler places with it.
   - Her robot scan closes its lane for every job in it, in the scheduler too (wkECut). The plan's own night scans stay as the
     scheduler had them: a job with trucks on a scan night loses the hour forward pick is kept clear, and nothing else (wkELoss).
   - A plan's job goes on a shift only if it ends by its handover (wkEFit): the fewest drivers, then one more and one more, up to
     what the plan may still take there; else the shift is full for it, and what happened before for a full shift happens. A
     split keeps on a shift what ends by its handover (wkESplit). A block she placed by hand keeps its shift with the drivers it
     needs to end by the handover, over the limit if need be, never more than the shift's crew (wkEHand).
   - Each part keeps its hours (at, end) and the drivers its work alone needs (alone). The block says when it took more, and the
     bar says what her change did to the plan's own jobs (wkESay). */
function wkHSpan(i,s,L,C){const E=WK_EPS,H=WK_SH[i]+8;let by=null;
 for(let again=true;again;){again=false;for(const c of C)if(c.from<=s+E&&c.to>s+E){s=c.to;by=c.key;again=true}}
 let e=s,left=L,open=Math.max(0,H-s),m=s;const stops=[];
 for(const c of C){if(c.to<=e+E)continue;if(c.from>=e+left-E)break;const at=Math.max(c.from,e);left-=at-e;stops.push({from:at,to:c.to,by:c.key});e=c.to}
 for(const c of C){const f=Math.max(c.from,m),t=Math.min(c.to,H);if(t>f+E){open-=t-f;m=t}}
 return {from:s,to:e+left,stops,by,open:Math.max(0,open)}}
/* What the scheduler keeps for this step while it places: the values, her scans and her jobs, the drivers held, the jobs placed.
   B1: a shift that holds a job of hers with a set start is counted by the hour (hourly): on it each job holds its drivers from
   its start to its end (held), hers first, from her set start, or from the shift's start when she set none */
function wkECtx(V,AS,AJ,load,byId){const X={V,AS,AJ,load,byId,pre:{},hourly:new Set(AJ.filter(a=>Number.isFinite(a.at)).map(a=>a.i)),held:{}};
 for(const i of X.hourly){X.held[i]=AJ.filter(a=>a.i===i).map(a=>{const f=Number.isFinite(a.at)?a.at:wkHStart(i);return {from:f,to:f+Math.max(1,Math.min(a.hours,wkCapFor(V,a.lane,a.i,AS))),d:a.people}});load[i]=wkEPeak(X,i,-Infinity,Infinity)}
 return X}
/* B3: the most drivers held at one time on a shift by the hour, between a and b */
function wkEPeak(X,i,a,b){const L=X.held[i]||[],E=WK_EPS;let m=0;
 for(const t of [a,...L.map(x=>x.from)])if(t>=a-E&&t<b-E){let n=0;for(const x of L)if(x.from<=t+E&&x.to>t+E)n+=x.d;if(n>m)m=n}return m}
const wkECrew=(V,i)=>i<3?WK_GIVEN.weekday:V.crew;
/* The stretches the scheduler counts closed in a lane on shift i: her robot scans in it */
const wkECut=(X,lane,i)=>X.AS.filter(c=>c.lane===lane&&c.i===i).map(c=>({from:c.from,to:c.end,key:'ms:'+c.id})).sort((a,b)=>a.from-b.from);
/* What a job with trucks loses on a scan night, as the scheduler always had it: the hour forward pick is kept clear */
const wkELoss=(p,i)=>p.trucks&&WK_NIGHTS.includes(i)&&p.clearZone?p.clearZone:0;
/* The earliest start of a part on shift i: the shift's start (now, on the shift that is running), after the part it waits for, as
   wkHWaits() reads it: a wave waits for the forward checks or for its look, a look for the forward checks */
function wkEFrom(X,p,i){let s=wkHStart(i);const after=q=>{const x=q&&q.parts&&q.parts[q.parts.length-1];if(x&&x.end>s)s=x.end};
 if(p.wave&&p.look)after(p.lookPkg);else if(p.wave)after(X.byId.fwd);if(p.forWave)after(X.byId.fwd);return s}
/* n of a job's work with d drivers on shift i from s: its hours, and whether it ends by the handover */
function wkETry(X,p,i,n,d,s){const h=wkHSpan(i,s,n*p.per/60/d,wkECut(X,p.lane,i));h.ok=h.to+wkELoss(p,i)<=WK_SH[i]+8+WK_EPS;return h}
/* The drivers the work of n alone needs on shift i, with no scan of hers and nothing to wait for */
const wkEAlone=(p,i,n)=>Math.max(1,Math.ceil(n*p.per/60/(wkHours(i)-wkELoss(p,i))-1e-9));
const wkEPart=(p,i,n,d,h)=>({i,n,drivers:d,at:h.from,end:h.to,alone:wkEAlone(p,i,n),until:h.to+wkELoss(p,i)});
/* A3: the fewest drivers that end n of the job by the handover, up to what the plan may still take (free) and the crew. None:
   the shift is full for this job. */
function wkEFit(X,p,i,n,free){const s=wkEFrom(X,p,i),top=Math.min(free,wkECrew(X.V,i));if(X.hourly.has(i))return wkEFitH(X,p,i,n,s);
 for(let d=Math.max(1,Math.ceil(n*p.per/60/(WK_SH[i]+8-s)-1e-9));d<=top;d++){const h=wkETry(X,p,i,n,d,s);if(h.ok)return wkEPart(p,i,n,d,h)}return null}
/* B2: on a shift by the hour, the earliest start at which the drivers it needs are free (the plan's limit less what is held)
   until it ends. The starts worth trying: the earliest, the end of every job already on the shift and of every closed stretch of
   its lane; for each number of drivers, fewest first, the earliest start that ends by the handover. late: the start it waits to
   for drivers, when that is later than its earliest */
function wkEFitH(X,p,i,n,s){const C=wkECut(X,p.lane,i),loss=wkELoss(p,i),H=WK_SH[i]+8,E=WK_EPS,cap=p.asked?Infinity:X.V.take,top=p.asked?wkECrew(X.V,i):Math.min(cap,wkECrew(X.V,i));
 const T=[...new Set([s,...X.held[i].map(x=>x.to),...C.map(c=>c.to)].filter(t=>t>=s-E))].sort((a,b)=>a-b),f0=wkHSpan(i,s,0,C).from;
 for(let d=Math.max(1,Math.ceil(n*p.per/60/(H-s)-1e-9));d<=top;d++)for(const t of T){const h=wkHSpan(i,t,n*p.per/60/d,C);if(h.to+loss>H+E)break;
  if(wkEPeak(X,i,h.from,h.to+loss)+d>cap)continue;const x=wkEPart(p,i,n,d,h);if(h.from>f0+E)x.late=t;return x}
 return null}
/* A split keeps on shift i what free drivers end by its handover: the open hours from its earliest start */
function wkESplit(X,p,i,free){const s=wkEFrom(X,p,i),n=Math.floor(free*(wkHSpan(i,s,0,wkECut(X,p.lane,i)).open-wkELoss(p,i))*60/p.per+1e-9);
 return n>0?wkEPart(p,i,n,free,wkETry(X,p,i,n,free,s)):null}
/* A4: a block she placed by hand keeps its shift with the drivers it needs to end by the handover, over the limit if need be,
   never more than the crew. If even the crew cannot end it by the handover it keeps the drivers its work alone needs and runs
   past the handover. pre: the same count from the shift's start, before anything it waits for was placed. */
function wkEHand(X,p,i){const crew=wkECrew(X.V,i),s0=wkHStart(i),s=wkEFrom(X,p,i);
 const fit=t=>{for(let d=1;d<=crew;d++){const h=wkETry(X,p,i,p.n,d,t);if(h.ok)return [d,h]}const d=Math.min(crew,wkEAlone(p,i,p.n));return [d,wkETry(X,p,i,p.n,d,t)]};
 const a=fit(s);return {...wkEPart(p,i,p.n,a[0],a[1]),byHand:true,pre:s>s0+WK_EPS?fit(s0)[0]:a[0]}}
/* Drivers held on a shift count against the plan's limit. old: what was held for a block she placed before it was placed */
function wkEHold(X,x,old){if(!X.hourly.has(x.i)){X.load[x.i]+=x.drivers-(old?x.pre:0);return}
 const L=X.held[x.i];if(old&&old.iv&&L.includes(old.iv))L.splice(L.indexOf(old.iv),1);x.iv={from:x.at,to:x.until,d:x.drivers};L.push(x.iv);X.load[x.i]=wkEPeak(X,x.i,-Infinity,Infinity)}
/* The bar, by the hour: what her change did to the plan's own jobs on the shifts it touched (S), the most important only. A job
   left the shift, or came onto it ("back" where the plan had it before any change of hers); then a job took more drivers, or
   fewer again; then a job starts later, or earlier again after waiting for drivers. W0 and W1: the weekend before and after.
   Where the bar has no room for it on one line it is the part that goes (step 18's {{ }}); what is read out keeps it. */
const WK_EIDS=['fwd','look1','look2','w1','w2','back','setup','lend','put'];
function wkESay(W0,W1,S){if(!wk||!wk.hours||wk.sent)return '';const P0=wkRun(W0,WK_NOW).P,P1=wkRun(W1,WK_NOW).P;let best=null,P2=null;
 const base=()=>P2||(P2=wkRun({...W1,mine:null,opt:wkBaseOf(W1)},WK_NOW).P);
 for(const id of WK_EIDS){const a=P0.byId[id],b=P1.byId[id];if(!a||!b)continue;const n=wkShort(b),s=/s$/.test(n),N=wkCap(n);
  for(const i of S){const x=a.parts.find(z=>z.i===i),y=b.parts.find(z=>z.i===i);let r=null;
   if(x&&!y){const t=b.parts.find(z=>z.i>i);r=[0,N+(s?' go on ':' goes on ')+(t?wkAt(WK_SH[t.i]):'after Monday 06:00')+'.']}
   else if(!x&&y){const o=base().byId[id],home=o&&o.parts.some(z=>z.i===i);r=[0,N+(home?(s?' are back on ':' is back on '):(s?' go on ':' goes on '))+wkAt(WK_SH[i])+'.']}
   else if(x&&y&&y.drivers!==x.drivers)r=[1,N+(s?' take ':' takes ')+wkPl(y.drivers,'driver','drivers')+(y.drivers<x.drivers?' again':'')+'.'];
   else if(x&&y&&(y.at>x.at+WK_EPS||y.at<x.at-WK_EPS&&x.late))r=[2,N+(s?' start at ':' starts at ')+wkClock(y.at)+(y.at<x.at?' again':'')+'.'];
   if(r&&(!best||r[0]<best[0]))best=r}}
 return best?' {{'+best[1]+'}}':''}
/* A job's reasons for its popover, after its hours, in the block's words: why it starts when it does, and why it took more drivers
   than its work alone needs. Jobs only (a scan's start moved by the trailers is not a reason here); nothing when there is none */
function wkEWhy(it){if(it.kind!=='job')return '';const w=[],k=it.moved&&it.moved.kind;
 if(k==='scan'||k==='free'||k==='wait')w.push('Starts '+wkClock(it.from)+', '+(k==='scan'?'after the scan':k==='free'?'when drivers are free':'after what it waits for')+'.');
 if(it.more)w.push(wkPl(it.more,'driver','drivers')+', to end by the handover.');return w.length?'. '+w.join(' '):''}
/* The weekend as a snapshot of her plans left it, and as it is with one item of hers changed (it) or taken out (null) */
const wkEW=s=>({...wk,opt:s.opt,mine:s.mine,mines:s.mines,mineSeq:s.mineSeq});
const wkEWith=(id,it)=>({...wk,mines:wk.mines.map(m=>m.id!==wk.mine?m:{...m,add:(m.add||[]).flatMap(x=>x.id!==id?[x]:it?[it]:[])})});
/* ---- Step 32's part ends here ---- */
/* ===== Step 7: the weekend runs, and Saturday 22:00 (12 December) =====
   Once the plan is sent, the clock can move. What happens on the floor is scripted (the six facts below); what people answer
   and what the driver presses are events at the clock's time. The state at any moment is worked out again from the plan as
   sent, the facts and the events up to that moment: going back shows the earlier state, and answers given later return when
   the clock passes them again. The plan waits on its own, and asks before it spends people. */
/* Step 23: the last 5 moves go to destinations the levels know: F-03's wave 2 destinations and two in F-04 */
const WK_PL={last5:[['R-22-07-C','00731','F-03-12-A'],['R-22-08-A','00732','F-03-15-B'],['R-22-09-B','00733','F-03-20-B'],['R-23-02-A','00734','F-04-08-A'],['R-23-04-C','00735','F-04-11-B']],
 alt:'F-03-18-A',altWhy:'6 bays along, same aisle',far:'F-04-17-A',farWhy:'1 aisle over',unbooked:'F-02-07-B',cleared:41,report:46+4/60,six:6,slot:50,early:4};
const WK_RULE={reach:'2',above:1,wait:20};
const WK_FACTS=['Everything assigned in a shift is reported by its end, apart from point 3.','One move of wave 1 is reported by its driver, but the WMS has no booking for it.',
 'The last 5 moves of the re-slot are not picked up on Saturday, because the weekend crew stays on the WMS queue. They are still open at Saturday 22:00.',
 'Friday\'s rescan clears 41 of the 110 disputed back-aisle locations.','Saturday 22:00: six trailers are at the gate, four hours before their slot at 02:00.',
 'Saturday 22:04: the driver on the first of the last 5 moves finds his destination, F-03-12-A, full.'];
const wkNextFeed=(V,t)=>{const m=V.feed/60,h=Math.floor(t-m+1e-9);return h+m>=t-1e-9?h+m:h+1+m};
const wkLastFeed=(V,t)=>{const m=V.feed/60,h=Math.floor(t-m+1e-9);return h+m};
const WK_EPS=1e-6;
/* The state of the weekend at clock t, for the weekend's state W (option, values, answers before sending, events, the rule) */
function wkRun(W,t){
 const V=W.V,G=WK_GIVEN,RU=W.rule||WK_RULE,sent=!!W.sent,ev=(W.ev||[]).filter(e=>e.at<=t+WK_EPS);
 const ansAt=x=>{const a={...W.ans};for(const e of W.ev||[])if(e.k==='ans'&&e.at<=x+WK_EPS){if(e.a)a[e.q]=e.a;else delete a[e.q]}return a};
 const A=ansAt(t),who=q=>{const e=[...ev].reverse().find(e=>e.k==='ans'&&e.q===q);return e?{who:e.who,at:e.at}:W.ans[q]?{who:'sm',at:WK_NOW}:null};
 const HD=wkHandOf(W),RM=wkRemOf(W),AD=wkAddOf(W),P0=wkPlan(W.opt,V,W.ans,{},HD,RM,AD),aft=P0.fwd&&P0.fwd.parts.length?P0.fwd.parts.at(-1).i+1:1;
 const Q={};
 /* The waves' question: the site manager's until the shift of the look starts, then that shift's supervisor's; when the look
    could no longer change anything, it closes on the scan */
 for(const w of P0.waves)if(w.asks){const hand=WK_SH[aft],until=hand+8,a=A[w.id];
  Q[w.id]={id:w.id,kind:'wave',wave:w.wave,hand,until,answer:a||null,by:a?who(w.id):null,holder:a?null:!sent||t<hand?'sm':t<until?'sup':null,shift:aft,closed:!a&&sent&&t>=until-WK_EPS}}
 /* The dock: asked of the site manager ahead of time. Still open, or kept, when the Sat 22:00 shift starts with six trailers
    four hours early, it goes to that shift's supervisor, and closes on keeping the drivers after the rule's wait */
 const D=WK_SH[5],dUntil=D+RU.wait/60;
 Q.dock={id:'dock',kind:'dock',hand:D,until:D,answer:A.dock||null,by:A.dock?who('dock'):null,holder:A.dock||sent&&t>=D?null:'sm',closed:!A.dock&&sent&&t>=D};
 if(sent&&t>=D&&A.dock!=='lend')Q.dock2={id:'dock2',kind:'dock2',hand:D,until:dUntil,answer:A.dock2||null,by:A.dock2?who('dock2'):null,holder:A.dock2||t>=dUntil-WK_EPS?null:'sup',closed:!A.dock2&&t>=dUntil-WK_EPS,friday:A.dock||null,shift:5};
 /* The dispute question is the site manager's and nobody else's. Still open when the shift of the back-aisle checks starts,
    wherever they sit (Fri 22:00 unless she or the plan moved them), it closes as no: a person looks at every disputed location
    (step 10, part 10) */
 if(W.opt==='B'&&P0.back){const bk=P0.back&&P0.back.parts.length?P0.back.parts[0].i:null,C=bk===null?WK_END:WK_SH[bk];Q.clear={id:'clear',kind:'clear',on:'back',hand:C,until:C,answer:A.clear||null,by:A.clear?who('clear'):null,holder:A.clear||sent&&t>=C-WK_EPS?null:'sm',closed:!A.clear&&sent&&t>=C-WK_EPS}}
 for(const q of Object.values(Q))q.pre=!!(W.ans&&W.ans[q.id]);
 const planAns={...A};for(const q of Object.values(Q))if(q.kind==='wave'&&q.closed)planAns[q.id]='scan';
 if(A.dock2==='lend')planAns.dock='lend';
 const Pr=wkPlan(W.opt,V,planAns,{},HD,RM,AD),resc=Pr.rescan?Pr.rsc.results:Infinity;
 const P=wkPlan(W.opt,V,planAns,{cleared:sent&&t>=resc-WK_EPS?WK_PL.cleared:undefined},HD,RM,AD);
 const R={t,P,P0,Q,A,sent,own:[],told:[],desk:[],notes:[],planAns};
 if(!sent)return R;
 /* Scan nights as they run: on Saturday the six early trailers move the scans into the quiet hour they were due */
 const six=t>=D-WK_EPS;
 R.night=d=>{const n=P.nights[d],f=wkWin(P,d,'fwd'),b=wkWin(P,d,'back');if(d===1&&six){const m=wkSatMoved(V);return {...n,fw:m.fw,bw:m.bw,was:[f,b],moved:true,planned:n.results,results:m.results}}return {...n,fw:f,bw:b}};
 /* Step 18: her scans see what ends before them in their lane, as the nights' do */
 const seenAt=(zone,done)=>{let b=null,bs=Infinity;for(const d of [0,1,2]){const n=R.night(d),s=zone==='back'?n.bw[0]:n.fw[0];if(s>=done-WK_EPS){b=n;bs=s;break}}
  for(const c of P.my.scans)if(c.lane===zone&&c.from>=done-WK_EPS&&c.from<bs){b=c;bs=c.from}return b};
 /* Every part: what is assigned, reported, confirmed by the WMS and seen by the next scan at t */
 const st={};R.st=st;
 const fact3=(()=>{const sat=P.waves.flatMap(w=>w.parts.map((x,k)=>({w,x,k}))).filter(o=>o.x.i>=3&&o.x.i<=4).sort((a,b)=>a.x.i-b.x.i);const o=sat.at(-1);return o&&o.x.n>=5?o:null})();
 R.last5=fact3?{w:fact3.w,k:fact3.k,from:fact3.x.i,pass:fact3.x.i+1,run:5}:null;
 const unb=P.w1&&P.w1.parts.length?{w:P.w1,k:0}:null;
 for(const p of P.list)p.parts.forEach((x,k)=>{const key=p.id+':'+k,a=WK_SH[x.i],b=a+8,o={n:x.n,state:'future',assigned:0,reported:0,confirmed:0,seen:0};st[key]=o;
  if(p.id==='lend')return;
  if(t<a-WK_EPS){o.state=wkWaits(p)?'waiting':'future';return}
  o.assigned=x.n;
  if(t<b-WK_EPS){o.state='running';return}
  o.state='done';let n=x.n;
  /* Step 18: her job is reported by the end of its shift, and that is its only stage */
  if(p.kind==='own'){o.reported=n;o.own=true;return}
  if(R.last5&&p===R.last5.w&&k===R.last5.k){n-=5;o.passed=5}
  o.reported=n;o.confirmed=n;
  if(unb&&p===unb.w&&k===unb.k){o.confirmed=n-1;o.unbooked=1}
  if(p.kind!=='inbound'||p.id==='put'){const s=seenAt(p.lane==='back'&&p.kind==='check'?'back':'fwd',b);if(s&&t>=s.results-WK_EPS){o.seen=n;o.seenBy=s}else o.seenNext=s}
 });
 /* Fact 2: the scan sees the pallet without a booking; the next shift books it at the desk. No driver, nobody asked */
 if(unb){const o=st[unb.w.id+':'+unb.k],s=o.seenBy||o.seenNext;if(s){const sh=WK_SH.findIndex(x=>x>=s.results-WK_EPS);R.book={shift:sh,at:s.results,where:WK_PL.unbooked,on:t>=s.results-WK_EPS,done:sh>=0&&t>=WK_SH[sh]+8-WK_EPS};
  if(R.book.done)o.confirmed+=1}}
 /* Facts 3, 5 and 6: the last 5 moves, the six trailers, and the driver's report at 22:04 */
 const L=R.last5;
 if(L&&t>=WK_SH[L.pass]-WK_EPS)R.passed={shift:L.pass,since:WK_SH[L.from],notPicked:t>=WK_SH[L.pass]+8-WK_EPS};
 if(L&&six){
  const H={dest:WK_PL.last5[0][2],state:'todo',changed:null,steps:[]};R.hh=H;
  const hev=ev.filter(e=>['put','cant','again'].includes(e.k)&&e.at>=D-WK_EPS).sort((a,b)=>a.at-b.at||a.seq-b.seq);
  const tl=[];if(!(hev[0]&&hev[0].at<WK_PL.report-WK_EPS)&&t>=WK_PL.report-WK_EPS)tl.push({k:'full',at:WK_PL.report,seq:-1});
  tl.push(...hev);tl.sort((a,b)=>a.at-b.at||a.seq-b.seq);
  for(const e of tl){
   if(H.state!=='todo')break;
   if(e.k==='full'||e.k==='again'){
    const taken=H.dest,trust=e.k==='full'||H.dest===WK_PL.alt?(e.k==='full'?WK_PL.alt:WK_PL.far):null;
    H.found=e.k==='full'?WK_PL.last5[0][2]:H.dest;
    const g=e.seq,mine=x=>R.own.push({at:e.at,g,text:x});
    if(e.k==='again')H.f03={at:e.at};
    if(RU.reach==='ask'||!trust){H.state='wait';H.qat=e.at;H.qseq=e.seq;H.taken=taken;H.none=!trust}
    else{H.prev=H.dest;H.dest=trust;H.changed=e.at;H.why=trust===WK_PL.alt?WK_PL.altWhy:WK_PL.farWhy;mine(e.k==='full'?'1 pallet sent to '+trust:'the pallet sent on to '+trust+' outside F-03')}
    if(!R.correct)R.correct={shift:6,at:e.at,done:t>=WK_SH[6]+8-WK_EPS,where:[]};R.correct.where.push(H.found);
    if(e.k==='full')mine(H.found+' added to the 02:00 scan'),mine('"Correct the WMS for '+H.found+'" put on the Sun 06:00 list');
    else mine(H.found+' added to the 02:00 scan and to the WMS corrections'),mine('the plan no longer relies on Friday\'s scan in F-03')
   }
   else if(e.k==='put'){H.state='done';H.doneAt=e.at}
   else if(e.k==='cant'){H.state='back';H.backAt=e.at;R.own.push({at:e.at,g:e.seq,text:'the first of the last 5 goes back to '+WK_PL.last5[0][0]+' and waits for the 02:00 scan'})}
  }
  /* The rule's other branch: nobody knows a free place within reach, so the supervisor chooses; the driver waits with a time */
  if(H.state==='wait'){const until=H.qat+RU.wait/60,a=H.none&&A.pal==='alt'?null:A.pal;
   Q.pal={id:'pal',kind:'pal',hand:H.qat,until,answer:a||null,by:a?who('pal'):null,holder:a||t>=until-WK_EPS?null:'sup',closed:!a&&t>=until-WK_EPS,taken:H.taken,none:!!H.none,
    stake:G.saving/G.pallets,sm:G.saving/G.pallets>RU.above};
   if(a==='alt'){H.state='todo';H.prev=H.dest;H.dest=WK_PL.alt;H.why=WK_PL.altWhy;H.changed=who('pal').at}
   else if(a==='back'||Q.pal.closed){H.state='back';H.backAt=a?who('pal').at:until}
   /* Step 35: after the supervisor's place the driver's next word counts like any other: put away, could not, or this one is full
      as well. A place the supervisor chose that is full too sends the pallet back, as no answer would, and Friday's scan in F-03
      is no longer relied on. Before, only "I have put it there" was heard here. */
   if(H.state==='todo'){const nx=hev.filter(e=>e.at>=H.changed-WK_EPS&&(e.at>H.qat+WK_EPS||e.seq>H.qseq)).sort((x,y)=>x.at-y.at||x.seq-y.seq)[0];
    if(nx&&nx.k==='put'){H.state='done';H.doneAt=nx.at}
    else if(nx){H.state='back';H.backAt=nx.at;const g=nx.seq,mine=x=>R.own.push({at:nx.at,g,text:x});
     if(nx.k==='again'){H.none=true;H.found=H.dest;H.f03={at:nx.at};if(R.correct)R.correct.where.push(H.found);
      mine(H.found+' added to the 02:00 scan and to the WMS corrections');mine('the plan no longer relies on Friday\'s scan in F-03')}
     mine('the first of the last 5 goes back to '+WK_PL.last5[0][0]+' and waits for the 02:00 scan')}}}
  if(H.f03){const until=H.f03.at+RU.wait/60,a=A.f03;
   Q.f03={id:'f03',kind:'f03',hand:H.f03.at,until,answer:a||null,by:a?who('f03'):null,holder:a||t>=until-WK_EPS?null:'sup',closed:!a&&t>=until-WK_EPS,stake:2*G.saving/G.pallets};
   Q.f03.sm=Q.f03.stake>RU.above}
 }
 if(R.hh&&R.hh.changed===null&&R.hh.state==='todo'&&t>=WK_PL.report-WK_EPS&&!ev.some(e=>e.k==='put'||e.k==='cant'))R.hh.changed=null;
 /* The last 5 as they run on Saturday 22:00: first on the shift, about an hour; held ones wait for the 02:00 scan */
 if(L&&six){const H=R.hh,first=H.state==='done'?H.doneAt:H.state==='todo'?(t>=D+1-WK_EPS?D+1:null):null,
  hold=H.f03&&(R.Q.f03.answer!=='look'),look=H.f03&&R.Q.f03.answer==='look';
  const rest=[1,2,3,4].map(j=>{const f03=WK_PL.last5[j][2].startsWith('F-03');
   if(hold&&f03)return {held:true,rep:WK_SH[6]+8};
   return {rep:look&&f03?Math.max(D+1,R.Q.f03.by.at+0.5):D+1}});
  const back=H.state==='back'?{rep:WK_SH[6]+8}:null;
  const reps=[first??(back?back.rep:null),...rest.map(r=>r.rep)];
  const s5={n:5,assigned:5,reported:0,confirmed:0,seen:0,state:t<WK_SH[6]-WK_EPS?'running':'done',held:rest.filter(r=>r.held).length,first:H};
  reps.forEach(r=>{if(r!==null&&t>=r-WK_EPS){s5.reported++;if(t>=wkNextFeed(V,r)-WK_EPS)s5.confirmed++;const s=seenAt('fwd',r);if(s&&t>=s.results-WK_EPS)s5.seen++}});
  R.s5=s5}
 else if(L&&t>=WK_SH[6]+8-WK_EPS){R.s5={n:5,assigned:5,reported:5,confirmed:5,seen:0,state:'done',held:0}}
 if(six){const sixWhat=A.dock==='lend'?'lent':A.dock2==='lend'?'lent2':Q.dock2&&Q.dock2.closed?'kept':Q.dock2&&Q.dock2.answer==='keep'?'kept':'open';R.dock={state:sixWhat,lendAt:A.dock2==='lend'?who('dock2').at:null};
  if(L)R.own.push({at:D,text:'the last 5 go first: they free 5 locations for the trailers'});
  const N1=R.night(1);R.own.push({at:D,text:'the scans move to '+wkClock(N1.fw[0])+' and '+wkClock(N1.bw[0])+', '+wkResWords(N1,false)},{at:D,text:'receiving starts with the six'})}
 /* What the WMS has: a move counts only when it is booked */
 let moved=0,checked=0;
 for(const p of P.list)p.parts.forEach((x,k)=>{const o=st[p.id+':'+k];if(p.kind==='move')moved+=o.confirmed;if(p.kind==='check'&&!p.id.startsWith('look'))checked+=o.reported});
 if(R.s5)moved+=R.s5.confirmed;
 if(P.rescan&&t>=resc-WK_EPS)checked+=WK_PL.cleared;
 if(R.correct&&R.correct.done)checked+=R.correct.where.length;
 R.moved=moved;R.checked=checked;R.fwdChecked=st['fwd:0']?st['fwd:0'].reported:0;
 R.saved=G.saving*moved/G.pallets;
 /* Driver hours as they now stand, against the plan as sent on Friday */
 const f03look=Q.f03&&Q.f03.answer==='look'?2*V.check/60:0;
 R.hours=P.hours+f03look;R.planned=P0.hours;
 return R;
}
/* The weekend's view. One sheet: rows are the nine shifts, lanes are places, the fourth lane is People. Every block says who put
   it there. Everything drawn comes from the state of the weekend at the clock (wkRun): before sending that is the plan at
   Friday 09:00; after sending the clock can move. Blocks keep their names, so a change moves them with the level movement's
   520 ms on its curve. Rows keep their place: each row has the height the fullest state it can show needs. */
let wk=null,calsWk=false;
function wkReset(){wk={fresh:true,opt:'B',V:{...WK_DEF},ans:{},sent:null,cmp:false,show:{disc:true,reslot:true,inbound:true,scans:true,queue:true,mine:true},open:null,from:null,
 clock:WK_NOW,range:{k:'shift'},ev:[],seq:0,rule:{...WK_RULE},draft:null,assume:false,more:false,ho:new Set(),fri:null,friKey:'',h22:null,h22Key:'',whoOpen:false,mine:null,mines:[],mineSeq:0,addSeq:{j:0,s:0}};wkStep17Reset();wkStep18Reset();wkPlReset()}
/* Moves by hand in the option shown, or in option o */
/* Step 17: the plan she is on is a key: a proposed plan's letter, or one of her own plans ('m1', 'm2'). The proposed plans never
   change; her plans keep where they came from, her moves by hand and the jobs she removed. */
const wkKeyOf=W=>W?W.mine||W.opt:null,wkMineOf=(W,k)=>W&&W.mines&&k?W.mines.find(m=>m.id===k)||null:null;
const wkHandOf=(W,k)=>{const m=wkMineOf(W,k||wkKeyOf(W));return m?m.hand:{}},wkHandN=(W,k)=>Object.keys(wkHandOf(W,k)).length;
const wkRemOf=(W,k)=>{const m=wkMineOf(W,k||wkKeyOf(W));return m?m.rem:[]};
/* Step 18: what she added to a plan of hers: jobs of her own and robot scans */
const wkAddOf=(W,k)=>{const m=wkMineOf(W,k||wkKeyOf(W));return m&&m.add?m.add:[]};
const wkBaseOf=(W,k)=>{k=k||wkKeyOf(W);const m=wkMineOf(W,k);return m?m.from:k};
const wkNameOf=(W,k)=>{k=k||wkKeyOf(W);const m=wkMineOf(W,k);return m?m.name:WK_OPT[k]};
const wkNow=()=>wkRun(wk,wk.clock);
const WK_OPT={A:'Count first',B:'Forward zone first',C:'Re-slot and inbound',D:'Inbound only'};
const wkScanOf=d=>wkNight(d)+"'s scan";
const wkMark=(l,w)=>'<span class="mark '+l+'"><i aria-hidden="true"></i>'+w+'</span>';
const wkHours0=x=>Math.round(x)+' h';
/* What an answer did, in a few words for the handover line */
const wkDid=q=>{const a=q.answer,G=WK_GIVEN;return {clear:{yes:'said a fresh scan may clear a dispute',no:'said a person looks at every disputed location'},wave:{scan:'kept wave '+q.wave+' waiting for the scan',look:'sent someone to look at wave '+q.wave+'\'s destinations'},dock:{lend:'lent '+G.short+' drivers to the dock',keep:'kept the drivers on the WMS queue'},
 dock2:{lend:'lent '+G.short+' drivers to the dock',keep:'kept the drivers on the WMS queue'},pal:{alt:'sent the pallet to '+WK_PL.alt,back:'sent the pallet back'},f03:{hold:'held the 2 moves in F-03 for the 02:00 scan',look:'sent someone to look at the 2 locations in F-03'}}[q.kind]?.[a]||'answered'};
const wkAnd=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
const wkLoc=x=>'<span class="sp-nw">'+x+'</span>';
/* Who put a block there, as its status mark says it */
function wkWaitFor(P,p){
 if(p.id==='back')return P.rescan?(P.rsc&&P.rsc.mine?'your scan':wkNight(0)+"'s rescan"):'room in a shift';
 if(p.look)return 'the look';
 if(P.opt==='A'||p.held){const f=wkFreshP(P,WK_SH[p.parts[0].i]);return f&&f.mine?'your scan':wkScanOf(f.d)}
 return 'the forward checks'}
/* Step 18: the freshest scan of forward pick a plan knows at hour t, hers included */
const wkFreshP=(P,t)=>P&&P.fresh?P.fresh(t):wkFreshest(P.V,t);
const wkScanName=s=>s&&s.mine?'your scan':wkScanOf(s.d);
/* Her scan a job rests on or waits for, by its id */
const wkMyScan=(P,id)=>P&&P.my?P.my.scans.find(c=>c.id===id)||null:null;
/* The scan of hers a job waits for: the one it rests on, or for the back-aisle checks the rescan */
const wkMyScanOf=(P,p)=>{if(p.id==='back')return P.rsc&&P.rsc.mine?wkMyScan(P,P.rsc.mine):null;const f=p.parts.length?wkFreshP(P,WK_SH[p.parts[0].i]):null;return f&&f.mine?wkMyScan(P,f.mine):null};
function wkWho(P,p){
 if(p.origin==='own')return ['m-hand','Placed by you'];
 if(p.origin==='system')return ['m-rule','Placed by the system'];
 if(p.origin==='answer')return ['m-rule','Placed by your answer'];
 if(p.origin==='ask')return ['m-person','Asks you: scan or a person?'];
 return ['m-rule','Waits for '+wkWaitFor(P,p)]}
const wkWaits=p=>p.origin==='wait'||p.origin==='ask';
/* Once sent, a block's state: assigned, then each of the three stages with its count. A stage the next one equals is left out. */
/* Work counted in locations or pallets shows its stages with counts; work counted in driver hours (setting up receiving,
   the put-away, drivers lent to the dock) shows the stage alone */
const WK_HOURS=['setup','put','lend'];
function wkStageMarks(o,plain){const m=[],r=o.reported,c=o.confirmed,s=o.seen,n=o.n,of=x=>plain?'':': '+x+' of '+n;
 if(r&&!(c===r))m.push(['m-sent','Reported by a person'+of(r)]);
 if(c&&!(s===c))m.push(['m-match','Confirmed by the WMS'+of(c)]);
 if(s)m.push(['m-ok','Seen by the next scan'+of(s)]);
 return m}
/* A block that waits is released once its evidence is in: a young enough scan of its destinations, or the rescan */
function wkReleased(R,p){const P=R.P;if(!R.sent||!wkWaits(p))return '';
 /* Fresh enough at the start of its own shift, which for a wave she placed later may be days away */
 if(p.wave&&!p.look){const f=wkFreshP(P,R.t),T=p.parts.length?Math.max(R.t,WK_SH[p.parts[0].i]):R.t;if(f&&f.seen>p.after&&f.results>WK_NOW&&T-f.seen<=P.V.limit)return 'Released: its destinations were seen empty'}
 if(p.id==='back'&&P.rescan&&R.t>=P.rsc.results-WK_EPS)return 'Released: the rescan is in';
 return ''}
/* The back-aisle checks in B carry the site manager's question until it is answered or closes */
function wkClearMark(R,p){const Q=R.Q&&R.Q.clear;if(!p.asksClear||!Q||R.P.rescan)return null;
 if(Q.holder)return ['m-person','Asks you: may a fresh scan clear them?'];
 if(Q.answer==='no')return ['m-rule','Placed by your answer: a person looks at each'];
 if(Q.closed)return ['m-rule','No answer by '+wkAt(Q.until)+': a person looks at each'];
 return null}
function wkPartMarks(R,p,k){const m=wkPartMarks0(R,p,k);return p.byHand?m.concat([['m-hand','Placed by you']]):m}
function wkPartMarks0(R,p,k){const P=R.P,cm=wkClearMark(R,p);if(!R.sent||p.id==='lend')return [cm||wkWho(P,p)];const o=R.st[p.id+':'+k];
 if(!o||o.state==='future'||o.state==='waiting'){
  const rel=o&&o.state==='waiting'&&wkReleased(R,p);if(rel)return [['m-rule',rel]];
  return [cm||wkWho(P,p)]}
 if(o.state==='running')return [['m-wait','Assigned, no report yet']];
 const m=wkStageMarks(o,WK_HOURS.includes(p.id)||p.kind==='own');return m.length?m:[['m-wait','Not reported']]}
function wkTitle(P,p,k){if(p.kind==='own')return wkEsc(p.own.name);const n=p.parts[k].n,of=p.parts.length>1?(k?n+' more':n+' of '+p.n):String(p.n);
 if(p.id==='fwd')return 'Check '+of+' forward locations';
 if(p.id.startsWith('look'))return 'Look at wave '+p.id.slice(4)+' destinations';
 if(p.wave)return 'Re-slot, wave '+p.wave+': '+of+' pallets';
 if(p.id==='back')return P.rescan?'Check what is still disputed':'Check '+of+' back-aisle locations';
 if(p.id==='setup')return 'Set up receiving';
 if(p.id==='put')return 'Put away inbound';
 if(p.id==='lend')return 'Lend '+WK_GIVEN.short+' drivers to the dock';
 return p.id}
function wkSub(R,p,k){if(p.kind==='own')return wkJobSub(p.own.people,p.each);const P=R.P,i=p.parts[k].i,o=R.st&&R.st[p.id+':'+k];
 if(o&&o.passed)return (p.wave===2?'Destinations confirmed empty only. ':'')+o.passed+' passed on to '+wkAt(WK_SH[i]+8);
 if(p.id==='back'&&P.rescan&&p.actual)return p.n+' to check. '+(G=>G.back-p.estimate)(WK_GIVEN)+' were planned: the rescan cleared '+p.cleared+', not '+p.estimate+'.';
 if(!k&&p.handMoved)return 'Not before '+wkAt(WK_SH[i])+': it waits for '+wkWaitFor(P,p);
 if(!k&&p.moved.length&&p.moved[0]<i)return 'Moved here: '+wkAt(WK_SH[p.moved[0]])+' is full. '+wkCost(p,i);
 if(p.id==='fwd')return p.forReslot?'Kept: the re-slot waits for them':'The '+WK_GIVEN.dest+' disputed destinations first';
 if(p.id.startsWith('look'))return p.n+' locations: is each one empty?';
 if(p.wave===1)return 'Into locations the scan saw empty';
 if(p.wave===2)return 'Destinations confirmed empty only';
 if(p.id==='back')return P.rescan?p.n+' of '+WK_GIVEN.back+', after the night scan':'All '+WK_GIVEN.back+' back-aisle disputes';
 if(P.inb&&p.id==='setup')return 'No freed locations: this plan moves no pallets';
 if(P.inb&&p.id==='put')return 'No space freed: not solved by this plan';
 if(p.id==='setup'){const G=WK_GIVEN,now=R&&R.sent&&R.t>=WK_SH[i]-WK_EPS,f=now?R.moved:wkFreed(P,WK_SH[i]+8);
  /* Step 17: with jobs removed, what this plan frees, and the wave still to land */
  if(P.rem&&P.rem.length){const lw=P.waves.filter(w=>w.parts.some(x=>WK_SH[x.i]+8>WK_SH[i]+8)).map(w=>'wave '+w.wave);
   return f>=P.moved?f+' freed locations go to inbound':now?f+' freed locations go to inbound, the other '+(P.moved-f)+' as the last moves land':f+' freed so far, the rest as '+wkAnd(lw)+(lw.length>1?' land':' lands')}
  return f===G.pallets?f+' freed locations go to inbound':now?f+' freed locations go to inbound, the other '+(G.pallets-f)+' as the last moves land':f+' freed so far, the rest as wave 2 lands'}
 if(p.id==='put')return 'Into the freed locations first';
 return ''}
/* What a move for lack of room costs: when the block now lands, and whether Monday changes */
function wkCost(p,i){const later=WK_SH[i]-WK_SH[p.moved[0]];return 'Lands '+wkH(later)+' later, '+(p.left?p.left+' left for after Monday 06:00':'Monday unchanged')+'.'}
const wkFreed=(P,t)=>P.waves.reduce((a,w)=>a+w.parts.filter(x=>WK_SH[x.i]+8<=t).reduce((b,x)=>b+x.n,0),0);
const wkGlyph=k=>k==='check'?'k-stock':k==='move'?'k-disp':k==='desk'?'k-shift':k==='own'?'k-own':'sp-kin';
/* Step 14: the job whose popover is open keeps the selection outline, and says it is expanded */
const wkChosen=key=>!!(wk&&wk.open===key),wkPopAttr=key=>' aria-haspopup="dialog" aria-expanded="'+wkChosen(key)+'"';
const wkTaskBtn=(R,key,vt,glyph,title,sub,marks,extra='')=>'<button type="button" class="pl-task'+(R.sent?'':' plan')+(wkChosen(key)?' sp-wkchosen':'')+'" data-act="wkopen" data-wk="'+key+'"'+wkPopAttr(key)+' data-wkvt style="--vt:wk-'+vt+'"><b><i class="kind '+wkGlyph(glyph)+'" aria-hidden="true"></i>'+(title.includes('<')?'<span>'+title+'</span>':title)+'</b><span class="meta'+(/^(Moved here|Held by you|Not before)/.test(sub)?' sp-wkwrap':'')+'">'+sub+'</span>'+marks.map(m=>wkMark(m[0],m[1])).join('')+extra+'</button>';
function wkBlock(R,p,k){return wkTaskBtn(R,p.id+':'+k,p.id+'-'+k,p.kind,wkTitle(R.P,p,k),wkSub(R,p,k),wkPartMarks(R,p,k))}
/* The trailers on Saturday night and the shift kept free: blocks the plan places whatever the option */
function wkRecvParts(R){const G=WK_GIVEN,V=R.P.V,A=R.A,six=R.dock,D=R.Q.dock2;
 let who,sub;
 if(!six){const a=A.dock;who=!a?['m-person','Asks you: lend '+G.short+' drivers?']:['m-rule','Placed by your answer'];
  sub=!a?'The dock is '+G.short+' short':a==='lend'?'With '+G.short+' drivers lent from the crew':(G.trailers-V.wait)+' now, '+V.wait+' wait until '+wkAt(WK_SH[6])}
 else if(R.t>=WK_SH[6]-WK_EPS){const lent=six.state.startsWith('lent'),early=wkHours0(WK_PL.early).replace(' h',' hours');
  sub=WK_PL.six+' came '+early+' early. '+(lent?(six.state==='lent'?G.short+' drivers were lent on Friday':'The supervisor lent '+G.short+' drivers at '+wkClock(six.lendAt))+'. The last trailers were received on the '+wkAt(WK_SH[5])+' shift.'
   :'The dock stayed '+G.short+' short. The last '+V.wait+' trailers '+(R.t>=WK_SH[7]-WK_EPS?'were received':'come in')+' on the '+wkAt(WK_SH[6])+' shift.');
  who=['m-rule',lent?'Drivers lent':'The drivers stayed']}
 else{sub=WK_PL.six+' at the gate now, '+wkHours0(WK_PL.early).replace(' h',' hours')+' early.';
  if(six.state==='lent'){sub+=' '+G.short+' drivers lent on Friday: the six start now.';who=['m-rule','Placed by the site manager\'s answer']}
  else if(six.state==='lent2'){sub+=' The six start now; all '+G.trailers+' in by '+wkAt(WK_SH[6])+'.';who=['m-rule','The supervisor lent '+G.short+' drivers at '+wkClock(six.lendAt)]}
  else if(six.state==='kept'){sub+=' The six wait until '+wkClock(WK_PL.slot)+'; '+V.wait+' trailers wait until '+wkAt(WK_SH[6])+'.';who=['m-rule',D&&D.answer==='keep'?'The supervisor kept the drivers':'No answer by '+wkClock(D?D.until:WK_SH[5]+WK_RULE.wait/60)+': the drivers stay']}
  else{sub+=' The dock is '+G.short+' short.';who=['m-person','Asks the supervisor on shift: lend '+G.short+' drivers?']}}
 const st=R.sent&&R.t>=WK_SH[6]-WK_EPS?[[ 'm-ok','Received: '+(six&&six.state.startsWith('lent')?G.trailers:G.trailers-V.wait)+' of '+G.trailers]]:[];
 return {sub,marks:st.length?st:[who]}}
function wkRecv(R){const x=wkRecvParts(R);return wkTaskBtn(R,'recv','recv','inbound','Receive '+WK_GIVEN.trailers+' trailers',x.sub,x.marks)}
const wkKept=R=>wkTaskBtn(R,'kept','kept','k-shift','Kept free for what slips','Nothing planned on purpose',[['m-rule','Placed by the system']]).replace('kind sp-kin','kind k-shift');
/* Blocks the run adds: desk work, and the last 5 re-slot moves the weekend crew did not pick up */
const wkDeskMarks=(R,key,done)=>[done?['m-match','Confirmed by the WMS']:R.t>=WK_SH[key==='book'?R.book.shift:6]-WK_EPS?['m-wait','On this shift\'s list, no driver']:['m-rule','Placed by the system']];
function wkDesk(R,key,title,sub,done){return wkTaskBtn(R,key,key,'desk',title,sub,wkDeskMarks(R,key,done))}
function wkPassed(R){const p=R.passed;return wkTaskBtn(R,'pass','pass','move','Re-slot, last 5 pallets','Passed on from '+wkAt(p.since),[p.notPicked?['m-rule','Not picked up: the crew stayed on the WMS queue']:['m-wait','Passed on, not picked up yet']])}
function wkLast5(R){return wkTaskBtn(R,'last5','last5','move','Re-slot, last 5 pallets','First on this shift: they free 5 locations for the trailers',wkLast5Marks(R))}
function wkLast5Marks(R){const s=R.s5,H=R.hh,m=s?wkStageMarks(s):[],extra=[];
 if(H){if(H.changed!==null&&H.dest===WK_PL.alt)extra.push(['m-rule','1 sent to '+WK_PL.alt+' by the rule']);
  if(H.dest===WK_PL.far)extra.push(['m-rule','1 sent to '+WK_PL.far+', out of F-03']);
  if(H.state==='wait')extra.push(['m-person','1 waits for the supervisor']);
  if(H.state==='back')extra.push(['m-rule','1 goes back to '+WK_PL.last5[0][0]])}
 if(s&&s.held)extra.push([R.Q.f03&&R.Q.f03.holder?'m-person':'m-rule',s.held+' held for the 02:00 scan'+(R.Q.f03&&R.Q.f03.holder?': asks the supervisor':'')]);
 return (m.length?m:[['m-wait','Assigned, no report yet']]).concat(extra)}
/* A scan night: forward pick first, then the back-aisle locations the plan asked for, each with the time it is kept clear */
function wkWin(P,d,zone){const n=P.nights[d],a=n.seen,f=a+P.V.fwdClear;return zone==='fwd'?[a,f]:[n.fwdWhy.length?f:a,(n.fwdWhy.length?f:a)+P.V.backScan]}
/* ===== Step 14, part 3: the robot's scan is a line (15 December) =====
   People's work is boxes; the robot's work is a line, first in its cell and above the jobs. Its title says which scan, and no
   new icons are needed: the words say it. Before the robot is in it, one plain line. As it passes, thin ticks replace the line
   from the left, one or more for each location the plan needs it to see: grey until the results are in, then grey-green where
   the scan matches and taller amber where it does not. A spoken label says all of it in words; the ticks are hidden. */
const WK_SCAN_PLAY=1600;
/* About 100 ticks: each location gets the same whole number of them, the one nearest 100 in proportion; 100 to 120 get one each */
const wkTicksPer=n=>{if(n>=100)return 1;const k=Math.max(1,Math.floor(100/n)),d=x=>Math.abs(Math.log(x*n/100));return d(k)<=d(k+1)?k:k+1};
/* Where the amber sits is not in the data: a fixed pattern from the count, in runs and not evenly spread, the same on every visit */
function wkRunsOf(L,A,key){const out=Array(L).fill(false);if(A<=0)return out;if(A>=L)return out.fill(true);
 let s=2166136261;for(const c of key)s=Math.imul(s^c.charCodeAt(0),16777619)>>>0;
 const rnd=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
 const runs=[],mx=Math.max(1,Math.round(Math.sqrt(A)*1.3));let left=A;while(left>0){const r=Math.min(left,1+Math.floor(rnd()*mx));runs.push(r);left-=r}
 const free=L-A,inner=runs.length-1;if(free<inner)return out.fill(true,0,A);
 const g=runs.length+1,w=Array.from({length:g},()=>.15+rnd()**2),sw=w.reduce((a,b)=>a+b,0),spare=free-inner,gaps=w.map(x=>Math.floor(spare*x/sw));
 for(let k=0,rest=spare-gaps.reduce((a,b)=>a+b,0);rest>0;k=(k+1)%g,rest--)gaps[k]++;
 for(let k=1;k<g-1;k++)gaps[k]++;
 let pos=gaps[0];runs.forEach((r,k)=>{out.fill(true,pos,pos+r);pos+=r+gaps[k+1]});return out}
/* What the scan of night d in a zone is, as the plan or the replay has it at its clock */
function wkScanInfo(R,d,zone){const P=R.P,G=WK_GIVEN,n=P.nights[d],N=R.sent&&R.night?R.night(d):null,fz=zone==='fwd',why=fz?n.fwdWhy:n.backWhy;
 const asked=why.length>0,last=d===2&&!asked,own=!asked&&!last,w=N?(fz?N.fw:N.bw):wkWin(P,d,zone),res=N?N.results:n.results,was=N&&N.moved?(fz?N.was[0][0]:N.was[1][0]):null;
 const what=why.includes('rescan')?'the '+G.back+' disputed':'the '+(P.back?P.back.n:0)+' checked';
 const title=last?'Robot scan, last look before Monday':own?'Robot scan, own round':fz?'Robot scan, forward pick first':'Robot scan, '+(n.fwdWhy.length?'then '+what:what+' first');
 const locs=fz?G.pallets:why.includes('seeback')&&P.back?P.back.n:G.back,noun=fz?'destinations':'locations';
 const t=R.sent?R.t:-1e9,at=x=>x<w[0]-WK_EPS?'not':x<w[1]-WK_EPS?'run':x<res-WK_EPS?'wait':'in',st=at(t),prog=x=>Math.max(0,Math.min(1,(x-w[0])/(w[1]-w[0])));
 const also=fz&&d===1&&R.correct?wkAnd(R.correct.where):'';
 /* What it found, once the results are in: one mark. Amber where something still needs a person, else the green dot */
 let find=null,amber=0;
 if(st==='in'){
  if(!fz){if(d===0&&why.includes('rescan')&&P.back&&P.back.actual){amber=P.back.n;find=['m-new','Cleared '+WK_PL.cleared+', not '+P.back.estimate+': '+P.back.n+' to check']}
   else if(why.includes('seeback')&&P.back){let a=0,b=0;P.back.parts.forEach((x,k)=>{const o=R.st&&R.st['back:'+k];if(o){a+=o.seen;b+=o.n}});find=a?['m-ok','Checks seen, '+a+' of '+b]:['m-ok','Nothing new']}
   else find=[null,'Nothing new']}
  else{const ws=P.waves.filter(x=>!x.look&&x.parts.length&&P.seenNight(x)&&P.seenNight(x).d===d);let a=0,b=0;
   for(const x of ws){x.parts.forEach((y,k)=>{const o=R.st&&R.st[x.id+':'+k];if(o)a+=o.seen;b+=y.n});if(x.wave===2&&d===1&&R.s5)a+=R.s5.seen}
   a=Math.min(a,b);const wt=ws.length?(ws.length>1?'Waves '+ws.map(x=>x.wave).join(' and '):'Wave '+ws[0].wave)+' seen, '+a+' of '+b:'';
   const fc=P.fwd&&P.fwd.parts.length&&P.seenNight(P.fwd)&&P.seenNight(P.fwd).d===d?R.st&&R.st['fwd:0']:null;
   if(d===1&&R.correct){amber=R.correct.where.length;find=['m-new',(wt?wt+': ':'')+amber+' to correct'+(wt?'':' in the WMS')]}
   /* Step 34: a move this scan saw that the WMS has no booking for is the same kind of finding: one amber tick and the count to book */
   else if(R.book&&Math.abs(R.book.at-res)<WK_EPS){amber=1;find=['m-new',(wt?wt+': ':'')+'1 to book'+(wt?'':' in the WMS')]}
   else find=wt||fc&&fc.seen?['m-ok',wt||'Checks seen, '+fc.seen+' of '+fc.n]:[asked?'m-ok':null,'Nothing new']}}
 /* The seen-by line it replaces, for the spoken label: the waves whose moves this scan sees */
 let seenBy='';if(fz&&wk.show.reslot){const ws=P.waves.filter(x=>x.parts.length&&P.seenBy(x)===n.results).map(x=>x.wave);if(R.sent&&R.s5&&d===1&&!ws.includes(2))ws.push(2);
  if(ws.length)seenBy=(ws.length>1?'Waves '+ws.join(' and '):'Wave '+ws[0])+' seen by '+wkAt(res)}
 const keep=wkClock(w[0])+' to '+wkClock(w[1])+', trucks keep out'+(was!==null?'. <span class="sp-nw">Was '+wkClock(was)+'.</span>':'');
 const done=locs+' '+noun+' scanned, '+wkClock(w[0])+' to '+wkClock(w[1]);
 return {key:'scan:'+d+':'+zone,d,zone,fz,asked,own,last,title,w,res,was,st,p:st==='not'?0:st==='run'?prog(t):1,at,prog,locs,noun,amber,find,seenBy,keep,done,also,
  lines:st==='not'?[asked?[keep]:null,own?null:['Results at '+wkClock(res)]].filter(Boolean)
   :st==='run'?[[(asked?'Scanning, trucks keep out until ':'Scanning until ')+wkClock(w[1]),1],['Results at '+wkClock(res)]]
   :st==='wait'?[['Scanned '+wkClock(w[0])+' to '+wkClock(w[1])],['Results at '+wkClock(res)]]:[[done]],
  say:title+'. '+(st==='not'?(asked?wkClock(w[0])+' to '+wkClock(w[1])+', trucks keep out'+(was!==null?', was '+wkClock(was):'')+'. ':'')+(also?'It also looks at '+also+'. ':'')+(own?'The plan asks nothing of it. ':'')+(seenBy||'Results at '+wkAt(res))+'.'
   :st==='run'?'Scanning'+(asked?', trucks keep out until ':' until ')+wkClock(w[1])+'. '+(seenBy||'Results at '+wkAt(res))+'.'
   :st==='wait'?'Scanned '+wkClock(w[0])+' to '+wkClock(w[1])+'. '+(seenBy||'Results at '+wkAt(res))+'.'
   :done+'. Results in at '+wkAt(res)+': '+find[1][0].toLowerCase()+find[1].slice(1)+'.')}}
function wkTicks(L,k,amb,layers){const T=L*k,ln=(p,a)=>'<line x1="'+p+'%" x2="'+p+'%" y1="'+(a?1:4)+'" y2="'+(a?15:12)+'"/>';let g='',m='',x='';
 for(let j=0;j<T;j++){const p=((j+.5)/T*100).toFixed(2),a=amb[Math.floor(j/k)];if(layers.includes('g'))g+=ln(p,false);if(layers.includes('c')){if(a)x+=ln(p,true);else m+=ln(p,false)}}
 return '<svg class="sp-wkticks" width="100%" height="16" aria-hidden="true" focusable="false">'+(g?'<g class="sp-wktg">'+g+'</g>':'')+(layers.includes('c')?'<g class="sp-wktc"><g class="sp-wktm">'+m+'</g><g class="sp-wktx">'+x+'</g></g>':'')+'</svg>'}
/* While the clock moves across a scan (Next, or a moment further on), the scan plays: the ticks replace the line from the left in a
   pale navy, the tick being scanned taller, in the running-time blue, blinking; at the end the ticks take their colours and the
   mark appears. About 1.6 s in all, the night's scans one after the other. Going back plays nothing. */
let wkPlayNow=null,wkPlayId=0;
function wkPlaySlot(R,s){const pl=wkPlayNow;if(!pl||!R.sent||!(pl.to>pl.from+WK_EPS))return null;const s0=s.at(pl.from);if(s0==='in')return null;
 const ov=x=>Math.max(0,Math.min(pl.to,x.w[1])-Math.max(pl.from,x.w[0])),both=(s.mine?[s]:['fwd','back'].map(z=>wkScanInfo(R,s.d,z))).filter(x=>ov(x)>0).sort((a,b)=>a.w[0]-b.w[0]);
 const tot=both.reduce((a,x)=>a+ov(x),0),k=both.findIndex(x=>x.zone===s.zone),dl=k>0?both.slice(0,k).reduce((a,x)=>a+ov(x),0)/tot*WK_SCAN_PLAY:0,du=k>=0?ov(both[k])/tot*WK_SCAN_PLAY:0;
 const p0=s0==='not'?0:s0==='run'?s.prog(pl.from):1;if(s0===s.st&&p0===s.p)return null;
 return {s0,p0,dl:Math.round(dl),du:Math.max(1,Math.round(du)),fin:k>=0||s.st==='in'?(tot?WK_SCAN_PLAY:0):0}}
function wkScanLine(R,d,zone){const s=wkScanInfo(R,d,zone),pl=wkPlaySlot(R,s),amb=wkRunsOf(s.locs,s.amber,s.key),k=wkTicksPer(s.locs);
 const words=(st,lines,find)=>'<span class="sp-wkscanw">'+lines.map(([x,b])=>b?'<strong>'+x+'</strong>':'<span>'+x+'</span>').join('')+(find?find[0]?wkMark(find[0],find[1]):'<span class="sp-wkfound">'+find[1]+'</span>':'')+'</span>';
 const now=words(s.st,s.lines,s.find);let cls=s.st,bar,txt=now,data='';
 if(pl){const S0=wkScanInfo({...R,t:pl.s0==='not'?s.w[0]-1:pl.s0==='run'?wkPlayNow.from:(s.w[1]+s.res)/2},d,zone);
  cls=pl.s0+' sp-wkplay';data=' data-p0="'+(pl.p0*100)+'" data-p1="'+(s.p*100)+'" data-dl="'+pl.dl+'" data-du="'+pl.du+'" data-fin="'+pl.fin+'" data-to="'+s.st+'"';
  bar=wkTicks(s.locs,k,amb,s.st==='in'?['g','c']:['g']);txt=words(pl.s0,S0.lines,null).replace('class="sp-wkscanw"','class="sp-wkscanw sp-wkfrom"')+now.replace('class="sp-wkscanw"','class="sp-wkscanw sp-wkfin" hidden')}
 else bar=s.st==='not'?'':wkTicks(s.locs,k,amb,s.st==='in'?['c']:['g']);
 return '<button type="button" class="sp-wkscan sp-wks-'+cls+(s.own?' sp-wkown':'')+(wkChosen(s.key)?' sp-wkchosen':'')+'" data-act="wkopen" data-wk="'+s.key+'"'+wkPopAttr(s.key)+' aria-label="'+s.say.replace(/"/g,'&quot;')+'"'+data+' data-wkvt style="--vt:wk-scan-'+d+'-'+zone+'">'
  +'<span class="sp-wkscant">'+s.title+'</span><span class="sp-wkbar" aria-hidden="true" style="--p:'+(pl?pl.p0:s.p)*100+'%">'+bar+'<span class="sp-wkrest"></span><span class="sp-wkcur"></span></span>'+txt+'</button>'}
function wkPlayRun(){const els=[...root.querySelectorAll('#sp-wkdiary .sp-wkplay')],hold=root.querySelector('#sp-wkdiary .sp-wknowbox.sp-wkhold');if(!els.length&&!hold)return;
 const id=++wkPlayId;let t0=null;
 const step=now=>{if(id!==wkPlayId)return;if(t0===null)t0=now;const e=now-t0;let more=false;
  for(const el of els){if(!el.isConnected||el.dataset.done)continue;const bar=el.querySelector('.sp-wkbar'),dl=+el.dataset.dl,du=+el.dataset.du,p0=+el.dataset.p0,p1=+el.dataset.p1,fin=+el.dataset.fin,to=el.dataset.to;
   const k=Math.max(0,Math.min(1,(e-dl)/du));
   if(p1>p0&&e>=dl&&k<1&&!el.classList.contains('sp-wks-run')){el.classList.remove('sp-wks-not','sp-wks-wait');el.classList.add('sp-wks-run')}
   if(bar)bar.style.setProperty('--p',(p0+(p1-p0)*k)+'%');
   if(k>=1&&el.classList.contains('sp-wks-run')&&to!=='run'){el.classList.remove('sp-wks-run');el.classList.add('sp-wks-wait')}
   if(e>=fin&&k>=1){el.dataset.done='1';el.classList.remove('sp-wks-not','sp-wks-run','sp-wks-wait','sp-wkplay');el.classList.add('sp-wks-'+to,'sp-wkfade');
    const a=el.querySelector('.sp-wkfrom'),b=el.querySelector('.sp-wkfin');if(a)a.remove();if(b)b.hidden=false;
    const g=el.querySelector('.sp-wktg');if(g&&to==='in')g.remove()}
   else more=true}
  if(hold&&hold.isConnected&&!hold.classList.contains('sp-wkbelow')){if(e>=WK_SCAN_PLAY+120){hold.classList.remove('sp-wkhold');hold.classList.add('sp-wkbelow')}else more=true}
  if(more)requestAnimationFrame(step)};
 requestAnimationFrame(step)}
/* People: one line that adds up, from the WMS queue. Only what is assigned and, once reported, what is reported. Never a bar. */
function wkPeople(R,i){const P=R.P,G=WK_GIVEN,crew=i<3?G.weekday:P.V.crew,q=wk.show.queue,night=WK_NIGHTS.includes(i);
 const lend=P.lend&&P.lend.parts.some(x=>x.i===i)?G.short:0,plan=P.load[i]-lend,l5=R.sent&&R.s5&&i===5?1:0,pass=R.sent&&R.passed&&i===R.passed.shift&&!R.passed.notPicked?1:0;
 const n=plan+lend+l5+pass;let top,lines=[];
 if(i===WK_FREE&&!n){top='None planned';lines.push('Room for what slips')}
 else if(!n)top=night?'Robots only':'None planned';
 else top=n+' of '+crew+' off the WMS queue';
 const parts=[];if(plan)parts.push(plan+' on the plan');if(l5)parts.push('1 on the last 5 moves, about 1 h');if(pass)parts.push('1 on the last 5 moves');if(lend)parts.push(lend+' at the dock');
 if(n&&parts.length>1)lines.push(parts.join(', '));else if(n&&l5)lines.push('On the last 5 moves, about 1 h');else if(n&&lend&&!plan)lines.push(lend+' at the dock');
 if(q&&i!==WK_FREE)lines.push(!n?'Nobody leaves the WMS queue':Math.max(0,crew-n)+' stay');
 const mine0=P.list.some(p=>(p.byHand||p.kind==='own')&&p.parts.some(x=>x.i===i));
 if(n>P.V.take)lines.push(n-P.V.take+' over the '+P.V.take+' a shift, '+(mine0?(lend?'placed by you and by an answer':'placed by you'):'by an answer'));
 if(i===5&&!lend){const D=R.Q.dock2;if(R.sent&&R.dock&&D&&D.holder)lines.push((n+G.short)+' of '+crew+' if the supervisor lends '+G.short+' to the dock');else if(!R.dock&&!R.A.dock)lines.push(G.short+' more only if you lend them to the dock')}
 if(R.sent&&R.passed&&i===R.passed.shift&&R.passed.notPicked)lines.push('The last 5 moves were not picked up');
 const mine=R.sent?P.list.flatMap(p=>p.parts.map((x,k)=>x.i===i&&p.id!=='lend'?R.st[p.id+':'+k]:null)).filter(o=>o&&o.state!=='future'&&o.state!=='waiting'):[];
 const run=mine.filter(o=>o.state==='running').length,done=mine.filter(o=>o.state==='done').length;
 const said=run?wkMark('m-wait','Assigned, no report yet'):done&&mine.every(o=>o.reported+(o.passed||0)>=o.n)?wkMark('m-sent','Reported'):done?wkMark('m-sent','Reported, '+mine.reduce((a,o)=>a+(o.passed||0),0)+' passed on'):'';
 return '<div class="sp-wknote" data-wkvt style="--vt:wk-ppl-'+i+'"><strong>'+top+'</strong>'+lines.map(l=>'<span class="meta">'+l+'</span>').join('')+said+'</div>'}
const wkShort=p=>p.kind==='own'?wkEsc(wkLow(p.own.name)):p.id==='fwd'?'forward checks':p.id.startsWith('look')?'the look for wave '+p.id.slice(4):p.wave?'wave '+p.wave:p.id==='back'?'back-aisle checks':p.id==='setup'?'receiving set-up':p.id==='lend'?WK_GIVEN.short+' drivers lent to the dock':'put-away';
/* The questions: each with its consequence in the site's terms and what happens if nobody answers. Ahead of time the site
   manager is asked; once a shift has started, its supervisor. The plan waits on its own, and asks before it spends people. */
const WK_HOLD={sm:'the site manager',sup:'the supervisor on shift'};
function wkQuestions(R){if(R._qs)return R._qs;const out=[],G=WK_GIVEN,P=R.P,V=P.V;
 for(const w of P.waves){const Q=R.Q[w.id];if(!Q)continue;const id=w.id,base={...R.planAns};delete base[id];
  const alt=k=>wkPlan(P.opt,V,{...base,[id]:k},{},P.hand,P.rem,P.add),S=alt('scan'),L=alt('look'),sw=S.byId[id],lw=L.byId[id],lk=L.byId['look'+w.wave];
  const f0=sw.parts.length?S.fresh(WK_SH[sw.parts[0].i]):null,night=f0&&!f0.mine?f0.d:0,lookAt=lk&&lk.parts.length?WK_SH[lk.parts[0].i]:null,sup=Q.holder==='sup';
  const when=x=>x&&x.parts.length?wkAt(WK_SH[x.parts[0].i]):'after Monday 06:00';
  const lookWhen=sup?'now':lookAt===14?'this afternoon':lookAt!==null?'on '+wkAt(lookAt):'';
  out.push({...Q,short:'wave '+w.wave+', scan or a person',
   q:'Wave '+w.wave+': wait for '+(f0&&f0.mine?'your scan':night===0?"tonight's scan":wkScanOf(night))+', or send someone to look '+lookWhen+'?'+(sup?' '+w.n+' destinations.':''),
   a:[['scan','Wait for '+(f0&&f0.mine?'your scan':night===0?"tonight's scan":wkScanOf(night)),'No people. Wave '+w.wave+' goes on '+when(sw)+'.','No people. Wave '+w.wave+' goes on '+when(sw)],
      ['look','Send someone to look '+lookWhen,wkH(lk?lk.n*V.check/60:0)+' of driver time. Wave '+w.wave+' goes on '+when(lw)+'.',wkH(lk?lk.n*V.check/60:0)+' to look. Wave '+w.wave+' goes on '+when(lw)]],
   none:'Left open, the wave waits for the scan'+(sup?'':': the supervisor on the '+wkAt(Q.hand)+' shift is asked when it starts')+'. No question holds the plan up.',
   left:'Left open, it waits for the scan.'+(sup?'':' At '+wkAt(Q.hand)+' it passes to the supervisor on shift.')})}
 /* Whether a fresh scan may clear a disputed location: the line between the system and a person, so it is the site manager's */
 const CQ=R.Q.clear;
 if(CQ){const base={...R.planAns};delete base.clear;const Y=wkPlan(P.opt,V,{...base,clear:'yes'},{},P.hand,P.rem,P.add),N=wkPlan(P.opt,V,{...base,clear:'no'},{},P.hand,P.rem,P.add),est=Math.round(G.back*V.clear/10);
  out.push({...CQ,short:'a fresh scan clearing a dispute',
   q:'May a fresh scan clear a disputed location when it agrees with the WMS?',
   a:[['yes','Yes, a fresh scan may clear it','The robots rescan the '+G.back+' back-aisle locations on Friday night. The plan expects '+est+' cleared without a person and '+(G.back-est)+' to check: '+wk1(Y.hours)+' driver hours.',est+' expected clear, '+(G.back-est)+' for a person'],
      ['no','No, a person looks at each one','A person looks at all '+G.back+': '+wk1(N.hours)+' driver hours. No rescan of the back aisles.','All '+G.back+' for a person, no rescan']],
   left:'Left open, it means no. It closes when the '+wkAt(CQ.until)+' shift starts.',
   none:'Left open, it means no: a person looks at every one. The question is yours and nobody else\'s: it does not pass to a supervisor, and it closes as no when the '+wkAt(CQ.until)+' shift starts.'})}
 const Q=R.Q.dock;
 if(Q)out.push({...Q,short:'lend '+G.short+' drivers to the dock',
  q:'Saturday 22:00: lend '+G.short+' drivers to the dock, or keep them?',
  a:[['lend','Lend '+G.short+' drivers',wkH(G.short*8)+' of driver time. All '+G.trailers+' trailers received by '+wkAt(WK_SH[6])+'.'+wkOver(R,5,G.short),wkH(G.short*8)+' at the dock'],
     ['keep','Keep them',V.wait+' trailers wait until '+wkAt(WK_SH[6])+'.',V.wait+' wait until '+wkAt(WK_SH[6])]],
  fig:[G.trailers+' of '+G.trailers,(G.trailers-V.wait)+' of '+G.trailers],unit:'trailers in <span class="sp-nw">by '+wkAt(WK_SH[6])+'</span>',
  none:'Left open, it goes to the supervisor on the Sat 22:00 shift. With no answer by '+wkClock(WK_SH[5]+(wkCtx||wk).rule.wait/60)+', the plan keeps them.'});
 const D=R.Q.dock2;
 if(D)out.push({...D,short:'lend '+G.short+' drivers to the dock',
  q:'Six trailers are here four hours early and the dock is '+G.short+' short. Lend '+G.short+' drivers?',
  a:[['lend','Lend '+G.short+' drivers','The six start now. All '+G.trailers+' in by '+wkAt(WK_SH[6])+'. '+(V.crew-wkOff(R,5)-G.short)+' of '+V.crew+' stay on the WMS queue.'+wkOver(R,5,G.short),wkH(G.short*8)+' at the dock'],
     ['keep','Keep them','The six wait until '+wkClock(WK_PL.slot)+'. '+V.wait+' trailers wait until '+wkAt(WK_SH[6])+'.',V.wait+' wait until '+wkAt(WK_SH[6])]],
  fig:[G.trailers+' of '+G.trailers,(G.trailers-V.wait)+' of '+G.trailers],unit:'trailers in <span class="sp-nw">by '+wkAt(WK_SH[6])+'</span>',
  friday:D.friday==='keep'?'On Friday the site manager kept them.':'Left open on Friday.',
  none:'No answer by '+wkClock(D.until)+' and the plan keeps them.'});
 const PQ=R.Q.pal;
 if(PQ)out.push({...PQ,short:'where the pallet in '+PQ.taken+' goes',
  /* Step 35: once the place the scan saw empty nearby has been reported full as well, it is not offered again */
  q:PQ.none?PQ.taken+' is taken, and the scan saw no other place empty nearby. Send the pallet back now?':PQ.taken+' is taken. Where does the pallet go?',
  a:[...(PQ.none?[]:[['alt','Send it to '+WK_PL.alt,WK_PL.altWhy+'. Seen empty Fri 23:00.',WK_PL.altWhy+'. Seen empty Fri 23:00']]),['back','Back to '+WK_PL.last5[0][0],'The move waits for the 02:00 scan.','The move waits for the 02:00 scan']],
  stakeText:wkH(PQ.stake)+' of Monday\'s saving: one pallet\'s share of '+G.saving+' h.',
  none:'No answer by '+wkClock(PQ.until)+': the driver takes it back to '+WK_PL.last5[0][0]+' and the move waits for the scan.'});
 const F=R.Q.f03;
 if(F)out.push({...F,short:'the 2 moves into F-03',
  q:'Two destinations in F-03 were not as Friday\'s scan saw them. Hold the 2 moves into F-03 for the 02:00 scan, or send someone to look now?',
  a:[['hold','Hold them for the 02:00 scan','No people. They go after the results, on the Sun 06:00 shift.','No people. They go on the Sun 06:00 shift'],['look','Send someone to look now','2 locations, '+Math.round(2*V.check)+' min of driver time. They go tonight.','2 locations, '+Math.round(2*V.check)+' min. They go tonight']],
  stakeText:wkH(F.stake)+' of Monday\'s saving is held, '+(F.stake>(wkCtx||wk).rule.above?'above the '+wkH((wkCtx||wk).rule.above)+' at which the site manager is asked, so she is asked too.':'under the '+wkH((wkCtx||wk).rule.above)+' at which the site manager is asked.'),
  none:'Left open, they wait for the scan.'});
 return R._qs=out}
/* Drivers off the WMS queue in a shift as the run stands, and what an answer would add over the limit */
function wkOff(R,i){const P=R.P,lend=P.lend&&P.lend.parts.some(x=>x.i===i)?WK_GIVEN.short:0;return P.load[i]-lend+(R.sent&&R.s5&&i===5?1:0)+lend}
function wkOver(R,i,add){const n=wkOff(R,i)+add,cap=R.P.V.take;return n>cap?' That is '+n+' off the WMS queue, '+(n-cap)+' over the '+cap+' a shift.':''}
/* The handover at each shift boundary. At the clock it is shown in full: what the last shift finished, what it passes on,
   what the plan did on its own, what starts, what still waits and what is open. Elsewhere what starts and two counts. */
function wkHand(R,i,full){const P=R.P,G=WK_GIVEN,T=R.t,b=i<9?WK_SH[i]:WK_END,a=i?WK_SH[i-1]:WK_NOW,bits=[],qs=wkQuestions(R);
 const starts=P.list.filter(p=>p.id!=='lend'&&p.parts.some(x=>x.i===i)).map(wkShort);if(i===5)starts.push('the '+G.trailers+' trailers');
 if(R.sent&&R.s5&&i===5)starts.unshift('the last 5 re-slot moves, first');
 {const n=P.my.scans.filter(c=>c.i===i).length;if(n)starts.push(n>1?'your robot scans':'your robot scan')}
 if(WK_NIGHTS.includes(i))starts.push(i===8?"the robots' last scan before Monday":"the robots' scan");if(i===WK_FREE)starts.push('nothing; the shift is kept free for what slips');
 const end=Math.min(T,b+8-1e-3),Rq=!R.sent||end>=T-WK_EPS?R:wkRunAt(Math.max(end,WK_NOW)),lim=Math.min(T,b+8-1e-3)+WK_EPS;
 const waits=Rq.P.list.filter(p=>wkWaits(p)&&p.parts.length&&p.parts[0].i>i&&!wkReleased(Rq,p)&&!(Rq.sent&&Rq.st[p.id+':0']&&Rq.st[p.id+':0'].state!=='waiting'&&Rq.st[p.id+':0'].state!=='future')).map(p=>wkShort(p)+' for '+wkWaitFor(Rq.P,p));
 const qEnd=q=>q.kind==='dock'?WK_SH[5]+(wkCtx||wk).rule.wait/60:q.until,open=(Rq===R?qs:wkQuestions(Rq)).filter(q=>q.holder&&(b<=T+WK_EPS||qEnd(q)===undefined||qEnd(q)>b+WK_EPS)),closed=qs.filter(q=>q.closed&&q.until>=b-WK_EPS&&q.until<lim),answered=qs.filter(q=>q.answer&&q.by&&q.by.at>=b-WK_EPS&&q.by.at<lim);
 if(!full){const s=[];s.push(starts.length?'<b>Starts:</b> '+starts.join('; ')+'.':'Nothing starts.');
  const n=[waits.length?waits.length+(waits.length===1?' waits':' wait'):'',open.length?open.length+' open':''].filter(Boolean).join(', ');if(n)s.push(n[0].toUpperCase()+n.slice(1)+'.');return s.join(' ')}
 if(R.sent&&i&&T>=b-WK_EPS){const fin=P.list.flatMap(p=>p.parts.map((x,k)=>x.i===i-1&&p.id!=='lend'?{p,o:R.st[p.id+':'+k]}:null)).filter(Boolean).map(({p,o})=>wkShort(p)+', '+wkDone(o,WK_HOURS.includes(p.id)));
  if(R.book&&R.book.shift===i-1&&R.book.done)fin.push(R.book.where+' booked in the WMS');
  if(fin.length)bits.push('<b>Finished:</b> '+fin.join('; '))}
 if(R.sent){const un=P.w1&&P.w1.parts.length?R.st[P.w1.id+':0']:null,ub=R.book;
  if(un&&un.unbooked&&un.state==='done'&&ub&&!ub.on&&WK_SH[P.w1.parts[0].i]+8<=b+WK_EPS&&ub.at>b){const sd=[0,1,2].find(d=>R.night(d).fw[0]>=WK_SH[P.w1.parts[0].i]+8-WK_EPS),si=sd===undefined?-1:WK_SH.findIndex((x,k)=>x<=R.night(sd).fw[0]+WK_EPS&&(k===8||WK_SH[k+1]>R.night(sd).fw[0]+WK_EPS));
   bits.push('1 move is reported and not confirmed by the WMS. The scan '+(si===i?'on this shift':'on the '+wkAt(WK_SH[si])+' shift')+' will show where the pallet is. Nobody is sent')}
  for(const n of wkResultsIn(R)){const d=n.mine?null:n.d;if(n.results>a+WK_EPS&&n.results<=T+WK_EPS&&n.results<=b+8){const s=[];
   if(d===0&&P.w1&&P.w1.parts.length&&R.st[P.w1.id+':0'].seen)s.push('wave 1, '+R.st[P.w1.id+':0'].seen+' of '+P.w1.parts[0].n+' seen'+(ub?', 1 without a booking, at '+ub.where:''));
   if(P.rescan&&(n.mine?P.rsc.mine===n.id:d===0&&P.rsc.d===0))s.push('the rescan cleared '+WK_PL.cleared+', not '+P.back.estimate+': '+P.back.n+' to check');
   const same=f=>f&&(n.mine?f.mine===n.id:f.d===d);
   const freed=P.waves.filter(p=>p.parts.length&&wkWaits(p)&&!p.look&&['waiting','future'].includes((wkRunAt(n.results).st[p.id+':0']||{}).state)&&(()=>{const V=P.V,f=wkFreshestR(R,n.results),g=wkFreshestR(R,n.results-1e-3);return same(f)&&f.seen>p.after&&n.results-f.seen<=V.limit&&!(g&&g.seen>p.after&&g.results>WK_NOW&&n.results-g.seen<=V.limit)})());
   if(freed.length)s.push(wkAnd(freed.map(p=>'wave '+p.wave+'\'s '+p.n+' destinations'))+' seen empty, so '+(freed.length>1?'both waves stop':'wave '+freed[0].wave+' stops')+' waiting');
   if(d===1&&R.s5){const at=wkRunAt(n.results),S=at.s5,H=at.hh,w2=(R.last5&&R.last5.w||P.w2||{n:0}).n,wn=R.last5&&R.last5.w?R.last5.w.wave:2,odd=H&&H.dest!==WK_PL.last5[0][2]&&H.state!=='back'&&H.state!=='wait'?H.dest:null;
    if(S&&S.seen>=5)s.push('the '+w2+' pallets of wave '+wn+' seen'+(odd?', one of them in '+odd:''));
    else if(S)s.push((w2-5+S.seen)+' of wave '+wn+'\'s '+w2+' pallets seen'+(odd?', one of them in '+odd:'')+(H&&H.state==='back'?'; the one that went back moves on the Sun 06:00 shift':'')+(S.held?'; the '+S.held+' held for this scan go on the Sun 06:00 shift':''))}
   if(d===1&&R.correct)s.push(wkAnd(R.correct.where)+(R.correct.where.length>1?' hold pallets':' holds a pallet')+' the WMS does not list');
   bits.push('<b>Scan results at '+wkClock(n.results)+':</b> '+(s.length?s.join('; '):'nothing new'))}}
  if(R.passed&&(i===R.passed.shift||i===5)&&T>=b-WK_EPS)bits.push('<b>Passed on:</b> the last 5 re-slot moves, open since '+wkAt(R.passed.since));
  const own=[];if(R.book&&R.book.on&&R.book.shift===i)own.push('"Book 1 move in the WMS: '+R.book.where+'" is on this shift\'s list as desk work. It takes no driver and asks nobody');
  if(R.correct&&R.correct.shift===i)own.push('"Correct the WMS for '+wkAnd(R.correct.where)+'" is on this shift\'s list as desk work. The driver has looked, so no second person goes');
  const mine=R.own.filter(o=>o.at>=b-WK_EPS&&o.at<=T+WK_EPS&&o.at<b+8);
  const grp=o=>o.at+'/'+(o.g??''),gk=k=>{const [x,y]=k.split('/');return [parseFloat(x),y===''?-Infinity:Number(y)]};
  for(const k of [...new Set(mine.map(grp))].sort((x,y)=>{const a=gk(x),c=gk(y);return a[0]-c[0]||a[1]-c[1]})){const l=mine.filter(o=>grp(o)===k),at=l[0].at;own.push(at>b+WK_EPS||l[0].g!==undefined&&at>WK_NOW?'at '+wkClock(at)+', '+wkAnd(l.map(o=>o.text)):l.map(o=>o.text).join('; '))}
  if(own.length)bits.push('<b>On its own:</b> '+own.join('; '))}
 if(starts.length)bits.push('<b>Starts:</b> '+starts.join('; '));
 if(waits.length)bits.push('<b>Still waits:</b> '+waits.join('; '));
 const fri=q=>q.kind!=='dock2'?'':!R.A.dock?', left open on Friday':', kept on Friday';
 if(open.length)bits.push('<b>Open:</b> '+open.map(q=>q.short+(R.sent?' ('+WK_HOLD[q.holder]+(q.sm&&q.holder==='sup'?' and the site manager':'')+fri(q)+')':'')).join('; '));
 if(answered.length)bits.push('<b>Answered:</b> '+answered.map(q=>WK_HOLD[q.by.who]+' at '+wkClock(q.by.at)+' '+wkDid(q)).join('; '));
 const shut=closed.filter(q=>!(q.kind==='dock'&&R.Q.dock2));
 if(shut.length)bits.push('<b>Closed:</b> '+shut.map(q=>q.short+': no answer, so '+(q.kind==='wave'?'the wave waits for the scan':q.kind==='clear'?'a person looks at all '+G.back+' disputed back-aisle locations':q.kind==='dock2'?'the six wait until '+wkClock(WK_PL.slot):q.kind==='pal'?'the pallet goes back and the move waits for the 02:00 scan':q.kind==='f03'?'the 2 moves wait for the 02:00 scan':'the dock stays '+G.short+' short')).join('; '));
 if(R.sent&&R.dock&&R.dock.state==='lent'&&i===5)bits.push('<b>Told:</b> the supervisor, '+G.short+' drivers are lent to the dock as decided on Friday');
 if(i===9)bits.push(wkMonday(R));
 return bits.join('. ')+'.'}
/* ===== Step 10. The handover, part by part =====
   Each part has its name, its few words for the line and its text in full for the opened handover. The parts come in the order
   the long text had: Finished, Scan results, Passed on, On its own, Starts, Still waits, Open, Answered, Closed, Told and, on
   Monday's row, By Monday 06:00. A shift that has ended keeps the parts it had at its end (wkHoAt). */
const wkCap=s=>s?s[0].toUpperCase()+s.slice(1):s;
const wkPl=(n,one,many)=>n+' '+(n===1?one:many);
/* One or two jobs by name; with more, the first and how many more */
function wkFew(l){const c=l.some(x=>x.includes(','));return l.length>2?l[0]+(c?', and ':' and ')+(l.length-1)+' more':l.join(c?'; ':', ')}
/* A question as the handover lists it */
function wkQForm(q){const G=WK_GIVEN;return q.kind==='wave'?'Wave '+q.wave+': scan or a person?':q.kind==='clear'?'May a fresh scan clear a dispute?':q.kind==='dock'||q.kind==='dock2'?'Lend '+G.short+' drivers to the dock?'
 :q.kind==='pal'?'Where does the pallet in '+q.taken+' go?':q.kind==='f03'?'The 2 moves into F-03: hold them for the scan, or look now?':wkCap(q.short)+'?'}
/* A finished job in full, each stage with its count first; and in a few words, with the count the WMS confirms and "confirmed by
   the WMS" only when it is short of all. Work counted in driver hours has no count. */
function wkDoneFull(o,plain){if(!o)return 'nothing';if(o.state==='running')return 'assigned, no report yet';if(o.state!=='done')return 'not started';
 const m=wkStageMarks({...o,seen:0},plain).map(x=>{const [s,c]=x[1].split(': '),w=s[0].toLowerCase()+s.slice(1);return c?c+' '+w:w});return (m.length?m.join(', '):'not reported')+(o.passed?', '+o.passed+' passed on':'')}
/* Step 18: a finished line is "name, how far"; the name of a job of hers may hold a comma of its own, so hers are found first */
function wkDoneSplit(P,x){for(const nm of P.my.jobs.map(wkShort).sort((a,b)=>b.length-a.length))if(x===nm||x.startsWith(nm+', '))return [nm,x.slice(nm.length+2),true];
 const [n,...r]=x.split(', ');return [n,r.join(', '),false]}
function wkDoneLine(p,o){const n=wkShort(p);if(o&&o.state!=='done')return n+', '+wkDone(o);if(p.kind==='own')return n+(o?', reported':'');if(WK_HOURS.includes(p.id)||!o)return n;const c=o.confirmed||0;return n+', '+c+' of '+o.n+(c<o.n?' confirmed by the WMS':'')}
function wkHoParts(R,i){const P=R.P,G=WK_GIVEN,T=R.t,b=i<9?WK_SH[i]:WK_END,a=i?WK_SH[i-1]:WK_NOW,qs=wkQuestions(R),out=[],add=(k,name,lead,line,items)=>out.push({k,name,lead,line,items});
 const st=P.list.filter(p=>p.id!=='lend'&&p.parts.some(x=>x.i===i)).map(p=>[wkShort(p),wkShort(p)]);if(i===5)st.push(['the '+G.trailers+' trailers','the '+G.trailers+' trailers']);
 if(R.sent&&R.s5&&i===5)st.unshift(['the last 5 re-slot moves','the last 5 re-slot moves, first']);
 {const n=P.my.scans.filter(c=>c.i===i).length;if(n){const s=n>1?'your robot scans':'your robot scan';st.push([s,s])}}
 if(WK_NIGHTS.includes(i)){const s=i===8?"the robots' last scan before Monday":"the robots' scan";st.push([s,s])}if(i===WK_FREE)st.push(['nothing','nothing; the shift is kept free for what slips']);
 const lim=Math.min(T,b+8-1e-3)+WK_EPS;
 const waits=P.list.filter(p=>wkWaits(p)&&p.parts.length&&p.parts[0].i>i&&!wkReleased(R,p)&&!(R.sent&&R.st[p.id+':0']&&R.st[p.id+':0'].state!=='waiting'&&R.st[p.id+':0'].state!=='future')).map(p=>wkShort(p)+', for '+wkWaitFor(P,p));
 const open=qs.filter(q=>q.holder),closed=qs.filter(q=>q.closed&&q.until>=b-WK_EPS&&q.until<lim),answered=qs.filter(q=>q.answer&&q.by&&q.by.at>=b-WK_EPS&&q.by.at<lim);
 if(R.sent&&i&&T>=b-WK_EPS){const f=P.list.flatMap(p=>p.parts.map((x,k)=>x.i===i-1&&p.id!=='lend'?{p,o:R.st[p.id+':'+k]}:null)).filter(Boolean);
  const names=f.map(({p,o})=>wkDoneLine(p,o)),full=f.map(({p,o})=>wkShort(p)+', '+wkDoneFull(o,WK_HOURS.includes(p.id)||p.kind==='own'));
  if(R.book&&R.book.shift===i-1&&R.book.done){const s=R.book.where+' booked in the WMS';names.push(s);full.push(s)}
  if(names.length){add('fin','Finished','Finished',wkFew(names),full);out.at(-1).names=names}}
 if(R.sent){const un=P.w1&&P.w1.parts.length?R.st[P.w1.id+':0']:null,ub=R.book;
  if(un&&un.unbooked&&un.state==='done'&&ub&&!ub.on&&WK_SH[P.w1.parts[0].i]+8<=b+WK_EPS&&ub.at>b){const sd=[0,1,2].find(d=>R.night(d).fw[0]>=WK_SH[P.w1.parts[0].i]+8-WK_EPS),si=sd===undefined?-1:WK_SH.findIndex((x,k)=>x<=R.night(sd).fw[0]+WK_EPS&&(k===8||WK_SH[k+1]>R.night(sd).fw[0]+WK_EPS));
   const note='1 move is reported and not confirmed by the WMS. The scan '+(si===i?'on this shift':'on the '+wkAt(WK_SH[si])+' shift')+' will show where the pallet is. Nobody is sent',F=out.find(x=>x.k==='fin');
   if(F)F.items.push(note);else add('unb','Not confirmed by the WMS','Not confirmed','1 move',[note])}
  for(const n of wkResultsIn(R)){const d=n.mine?null:n.d;if(n.results>a+WK_EPS&&n.results<=T+WK_EPS&&n.results<=b+8){const s=[];
   if(d===0&&P.w1&&P.w1.parts.length&&R.st[P.w1.id+':0'].seen)s.push('wave 1, '+R.st[P.w1.id+':0'].seen+' of '+P.w1.parts[0].n+' seen'+(ub?', 1 without a booking, at '+ub.where:''));
   if(P.rescan&&(n.mine?P.rsc.mine===n.id:d===0&&P.rsc.d===0))s.push('the rescan cleared '+WK_PL.cleared+', not '+P.back.estimate+': '+P.back.n+' to check');
   const same=f=>f&&(n.mine?f.mine===n.id:f.d===d);
   const freed=P.waves.filter(p=>p.parts.length&&wkWaits(p)&&!p.look&&['waiting','future'].includes((wkRunAt(n.results).st[p.id+':0']||{}).state)&&(()=>{const V=P.V,f=wkFreshestR(R,n.results),g=wkFreshestR(R,n.results-1e-3);return same(f)&&f.seen>p.after&&n.results-f.seen<=V.limit&&!(g&&g.seen>p.after&&g.results>WK_NOW&&n.results-g.seen<=V.limit)})());
   if(freed.length)s.push(wkAnd(freed.map(p=>'wave '+p.wave+'\'s '+p.n+' destinations'))+' seen empty, so '+(freed.length>1?'both waves stop':'wave '+freed[0].wave+' stops')+' waiting');
   if(d===1&&R.s5){const at=wkRunAt(n.results),S=at.s5,H=at.hh,w2=(R.last5&&R.last5.w||P.w2||{n:0}).n,wn=R.last5&&R.last5.w?R.last5.w.wave:2,odd=H&&H.dest!==WK_PL.last5[0][2]&&H.state!=='back'&&H.state!=='wait'?H.dest:null;
    if(S&&S.seen>=5)s.push('the '+w2+' pallets of wave '+wn+' seen'+(odd?', one of them in '+odd:''));
    else if(S)s.push((w2-5+S.seen)+' of wave '+wn+'\'s '+w2+' pallets seen'+(odd?', one of them in '+odd:'')+(H&&H.state==='back'?'; the one that went back moves on the Sun 06:00 shift':'')+(S.held?'; the '+S.held+' held for this scan go on the Sun 06:00 shift':''))}
   if(d===1&&R.correct)s.push(wkAnd(R.correct.where)+(R.correct.where.length>1?' hold pallets':' holds a pallet')+' the WMS does not list');
   const at=wkClock(n.results);add('scan','Scan results at '+at,'Scan at '+at,s.length?wkPl(s.length,'result','results'):'nothing new',s.length?s:['nothing new']);out.at(-1).at=n.results;if(n.mine)out.at(-1).mine=n.id}}
  if(R.passed&&(i===R.passed.shift||i===5)&&T>=b-WK_EPS)add('pass','Passed on','Passed on',wkPl(WK_PL.last5.length,'move','moves'),['the last 5 re-slot moves, open since '+wkAt(R.passed.since)]);
  const own=[];if(R.book&&R.book.on&&R.book.shift===i)own.push('"Book 1 move in the WMS: '+R.book.where+'" is on this shift\'s list as desk work. It takes no driver and asks nobody');
  if(R.correct&&R.correct.shift===i)own.push('"Correct the WMS for '+wkAnd(R.correct.where)+'" is on this shift\'s list as desk work. The driver has looked, so no second person goes');
  const mine=R.own.filter(o=>o.at>=b-WK_EPS&&o.at<=T+WK_EPS&&o.at<b+8);
  const grp=o=>o.at+'/'+(o.g??''),gk=k=>{const [x,y]=k.split('/');return [parseFloat(x),y===''?-Infinity:Number(y)]};
  for(const k of [...new Set(mine.map(grp))].sort((x,y)=>{const a=gk(x),c=gk(y);return a[0]-c[0]||a[1]-c[1]})){const l=mine.filter(o=>grp(o)===k),at=l[0].at,later=at>b+WK_EPS||l[0].g!==undefined&&at>WK_NOW;
   l.forEach((o,j)=>own.push((later&&!j?wkClock(at)+': ':'')+o.text))}
  if(own.length)add('own','On its own','On its own',wkPl(own.length,'change','changes'),own)}
 if(st.length)add('st','Starts','Starts',wkFew(st.map(x=>x[0])),st.map(x=>x[1]));
 if(waits.length)add('wait','Still waits','Still waits',wkPl(waits.length,'job','jobs'),waits);
 const fri=q=>q.kind!=='dock2'?'':!R.A.dock?' Left open on Friday.':' Kept on Friday.';
 if(open.length)add('open','Open','Open',wkPl(open.length,'question','questions'),open.map(q=>wkQForm(q)+(R.sent?' With '+WK_HOLD[q.holder]+(q.sm&&q.holder==='sup'?' and the site manager':'')+'.'+fri(q):'')));
 if(answered.length)add('ans','Answered','Answered',wkPl(answered.length,'question','questions'),answered.map(q=>WK_HOLD[q.by.who]+' at '+wkClock(q.by.at)+' '+wkDid(q)));
 const shut=closed.filter(q=>!(q.kind==='dock'&&R.Q.dock2));
 if(shut.length)add('closed','Closed','Closed',wkPl(shut.length,'question','questions'),shut.map(q=>wkQForm(q)+' No answer, so '+(q.kind==='wave'?'the wave waits for the scan':q.kind==='clear'?'a person looks at all '+G.back+' disputed back-aisle locations':q.kind==='dock2'?'the six wait until '+wkClock(WK_PL.slot):q.kind==='pal'?'the pallet goes back and the move waits for the 02:00 scan':q.kind==='f03'?'the 2 moves wait for the 02:00 scan':'the dock stays '+G.short+' short')+'.'));
 if(R.sent&&R.dock&&R.dock.state==='lent'&&i===5)add('told','Told','Told','the supervisor',['the supervisor, '+G.short+' drivers are lent to the dock as decided on Friday']);
 if(i===9){const m=wkMonday(R),body=m.replace(/^<b>[^<]*<\/b> ?/,'').replace(/<[^>]+>/g,''),items=body.split('; ');add('mon','By Monday 06:00','By Monday 06:00',items[0].split(/[,:]/)[0],items)}
 return out}
/* The parts a shift's handover had when the shift ended; Back in the replay shows each as it was at that moment */
const wkHoAt=i=>wkHoParts(wkRunAt((i<8?WK_SH[i+1]:WK_END)-1e-3),i);
/* The line: each part's name, a colon and a few words. The live line leaves Starts out when something was finished, passed on or
   changed on its own, as the blocks under it show what starts. A shift that has ended keeps what happened, in the past, and
   drops what was only pending then. */
function wkHoLine(parts,live){const l=live?parts.filter(p=>!(p.k==='st'&&parts.some(x=>['fin','pass','own'].includes(x.k)))):parts.filter(p=>!['wait','open'].includes(p.k));
 return l.map(p=>'<span class="sp-wkhop"><span class="sp-wkhol">'+(!live&&p.k==='st'?'Started':p.lead)+':</span> <span class="sp-wkhov">'+p.line+'.</span></span>').join(' ')}
/* The opened handover: every part in full, in columns, one heading each; a list when it has more than one item. On the live
   shift Starts sits under Finished. A finished shift opens to its handover as it stood at the end: what was open then is "Open
   at the time", and it has no screens. */
function wkHoOpen(R,i,parts,live,bare){const name=p=>live?p.name:p.k==='st'?'Started':p.k==='wait'?'Waiting at the time':p.k==='open'?'Open at the time':p.name;
 const body=p=>p.items.length>1?'<ul>'+p.items.map(x=>'<li>'+wkCap(x)+'</li>').join('')+'</ul>':'<p>'+wkCap(p.items[0])+(/[.?]$/.test(p.items[0])?'':'.')+'</p>';
 const f=live&&parts.find(p=>p.k==='fin'),s=f&&parts.find(p=>p.k==='st'),cols=parts.filter(p=>p!==s).map(p=>p===f&&s?[f,s]:[p]);
 const col=l=>'<div class="sp-wkhocol'+(l.some(p=>p.items.length>3)?' sp-wkwide':'')+'">'+l.map(p=>'<p class="sp-wkhoh">'+name(p)+'</p>'+body(p)).join('')+'</div>';
 return '<div class="sp-wkhoopen" id="sp-wkho-'+i+'"><div class="sp-wkhocols">'+wkNW(cols.map(col).join(''))+'</div>'
  +(live&&!bare?'<div class="sp-wkwho"><h4 class="sp-wkwhoh">Who sees what</h4>'+wkWhoBody(R,i)+'</div>':'')+'</div>'}
function wkDone(o,plain){if(!o)return 'nothing';if(o.state==='running')return 'assigned, no report yet';if(o.state!=='done')return 'not started';const m=wkStageMarks({...o,seen:0},plain).map(x=>x[1][0].toLowerCase()+x[1].slice(1).replace(': ',' '));return (m.length?m.join(', '):'not reported')+(o.passed?', '+o.passed+' passed on':'')}
/* What the weekend leaves for after Monday 06:00, in the site's words: in C the back-aisle checks, in D everything but inbound */
function wkUndoneParts(P){const G=WK_GIVEN,left=P.list.filter(p=>p.left),l=left.map(p=>wkShort(p)+', '+p.left+' left').join('; ');
 /* Step 17: with jobs removed, the amounts by kind: "14 moves, 110 checks" */
 if(P.rem&&P.rem.length){const k=wkUndoneKinds(P),big=[k.moves?k.moves+' moves':'',k.checks?k.checks+' checks':''].filter(Boolean).join(', ')||'Nothing';return {text:big==='Nothing'?'':big,big,rest:''}}
 if(P.inb)return {text:G.pallets+' pallets not moved, so no travel saved on Monday. '+(G.fwd+G.back)+' disputed locations. No freed locations for the '+G.trailers+' trailers.',big:G.pallets+' moves, '+(G.fwd+G.back)+' checks',rest:''};
 const c=P.opt==='C'?G.back+' disputed locations, unchecked when Monday\'s audit starts.':'',n=left.reduce((x,p)=>x+p.left,0);
 return {text:[c,l].filter(Boolean).join(' '),big:c?G.back+(left.length?' checks and more':' checks'):left.length?left[0].left+(left[0].kind==='move'?' moves':' checks')+(left.length>1?' and more':''):'Nothing',rest:left.length?wkCap(l)+'.':''}}
const wkUndone=P=>wkUndoneParts(P).text;
function wkMonday(R){const P=R.P,G=WK_GIVEN,tot=G.fwd+G.back;
 if(!R.sent){const u=wkUndone(P).replace(/\.$/,'');return '<b>Planned by then:</b> '+P.moved+' of '+G.pallets+' pallets moved; '+(P.unchecked?(P.looked?P.looked+' of '+tot:'none of the '+tot)+' disputed locations checked':'all '+tot+' disputed locations checked or cleared')+'; '+G.trailers+' trailers received'+(u?'. <b>Not done by Monday 06:00:</b> '+u:'')}
 const seen=(R.s5?R.s5.seen:0)+P.list.filter(p=>p.kind==='move').reduce((a,p)=>a+p.parts.reduce((b,x,k)=>b+R.st[p.id+':'+k].seen,0),0);
 const D=R.dock,dq=wkQuestions(R).find(q=>q.kind==='dock2'),tr=!D?G.trailers+' trailers received':D.state==='lent'?'all '+G.trailers+' trailers in by '+wkAt(WK_SH[6])+', with '+G.short+' drivers lent on Friday':D.state==='lent2'?'all '+G.trailers+' trailers in by '+wkAt(WK_SH[6])+': the supervisor lent '+G.short+' drivers at '+wkClock(D.lendAt)
  :(dq&&dq.answer?'the trailers as the supervisor decided: ':'no answer on the dock, so ')+'the six waited until '+wkClock(WK_PL.slot)+' and '+P.V.wait+' trailers until '+wkAt(WK_SH[6]);
 if(P.inb)return '<b>By Monday 06:00:</b> inbound only, as planned: no pallet moved, so no travel saved; '+P.unchecked+' disputed locations left for the audit; '+tr;
 return '<b>By Monday 06:00:</b> '+R.moved+' of '+G.pallets+' moved, confirmed by the WMS'+(seen>=R.moved?' and seen by a scan':', '+seen+' seen by a scan')+'; '+R.checked+' locations checked or cleared'+(P.unchecked?', '+P.unchecked+' disputed locations left for the audit':'')+'; '+wk1(R.hours)+' driver hours; '+wkH(R.saved)+' saved; '+tr}
/* The shifts as rows */
function wkCells(R,i){const P=R.P,sh=wk.show,cell=(col,html)=>'<div class="sp-wkcell" style="grid-column:'+col+'">'+html+'</div>';
 const shown=p=>p.kind==='own'?sh.mine:p.kind==='check'?sh.disc:p.kind==='move'?sh.reslot:sh.inbound;
 const blocks=lane=>P.list.filter(p=>p.lane===lane&&p.id!=='lend'&&p.kind!=='own'&&shown(p)).flatMap(p=>p.parts.map((x,k)=>x.i===i?wkBlock(R,p,k):'')).join('');
 /* Step 18: her jobs follow the plan's own in their cell; a new one not added yet comes last, dashed */
 const mineIn=lane=>P.my.jobs.filter(p=>p.lane===lane&&sh.mine&&p.parts[0].i===i).map(p=>wkBlock(R,p,0)).join('')+(wkNew&&!R.sent&&wkNew.kind==='job'&&wkNew.lane===lane&&wkNew.i===i?wkNewCard():'');
 let f=blocks('fwd'),b=blocks('back'),d='';
 if(R.sent&&sh.reslot&&R.passed&&i===R.passed.shift)f+=wkPassed(R);
 if(R.sent&&sh.reslot&&R.s5&&i===5)f=wkLast5(R)+f;
 if(R.sent&&R.book&&R.book.on&&i===R.book.shift)f+=wkDesk(R,'book','Book 1 move in the WMS: '+wkLoc(R.book.where),'Desk work, no driver. The scan saw the pallet there',R.book.done);
 if(R.sent&&R.correct&&i===6){const w=R.correct.where;f+=wkDesk(R,'correct','Correct the WMS for '+(w.length>1?w.length+' locations':wkLoc(w[0])),(w.length>1?wkAnd(w)+'. ':'')+'Desk work, no driver. The driver has looked',R.correct.done)}
 if(sh.reslot)b=P.waves.flatMap(w=>w.parts.filter(x=>x.i===i).map((x,k)=>'<span class="mark m-plan" data-wkvt style="--vt:wk-free-'+w.id+'-'+i+'"><i aria-hidden="true"></i>'+(x.n-(R.sent&&R.st[w.id+':'+w.parts.indexOf(x)]?.passed||0))+' locations come free</span>')).join('')+b;
 if(i===5&&sh.inbound)d+=wkRecv(R);
 if(i===WK_FREE)b+=wkKept(R);
 d+=P.list.filter(p=>p.lane==='dock'&&p.id!=='lend'&&p.kind!=='own'&&sh.inbound).flatMap(p=>p.parts.map((x,k)=>x.i===i?wkBlock(R,p,k):'')).join('');
 f+=mineIn('fwd');b+=mineIn('back');d+=mineIn('dock');
 /* Her scans, and a new one not added yet, sit at the head of their cell; on a night with the plan's scans, in their order in time */
 const myS=lane=>(sh.scans?P.my.scans.filter(c=>c.i===i&&c.lane===lane).map(c=>[c.from,wkMyScanLine(R,c)]):[]).concat(wkNew&&!R.sent&&wkNew.kind==='scan'&&wkNew.lane===lane&&wkNew.i===i?[[wkNew.from??WK_SH[i],wkNewCard()]]:[]);
 const add=lane=>!R.sent&&i!==WK_FREE&&WK_SH[i]+8>WK_NOW+1e-9&&!(wkNew&&wkNew.kind==='job'&&wkNew.lane===lane&&wkNew.i===i)?'<button type="button" class="sp-wkslot" data-addlane="'+lane+'" data-addrow="'+i+'" aria-label="New job, '+WK_LANE[lane]+', '+wkAt(WK_SH[i])+'">'+WK_PLUS+'New job</button>':'';
 if(i===6&&sh.inbound&&!(R.planAns.dock==='lend')&&P.V.wait)d+='<span class="mark m-plan" data-wkvt style="--vt:wk-late"><i aria-hidden="true"></i>The '+P.V.wait+' trailers that waited come in</span>';
 /* Step 14, part 3: on a scan night the scans come first, a title and a line in their cells, with the people beside them; the
    jobs follow under them. The time line runs between the two once the results are in (part 4). */
 const di=WK_NIGHTS.indexOf(i);
 if(di>=0&&sh.scans){const strip=(col,html)=>'<div class="sp-wkcell sp-wkstrip" style="grid-column:'+col+'">'+html+'</div>',jobs=(col,html)=>'<div class="sp-wkcell sp-wkjobs" style="grid-column:'+col+'">'+html+'</div>';
  /* Step 15: the people start under the time line with the jobs when the shift has jobs; beside the scans only when it has none */
  const busy=/class="pl-task/.test(f+b+d),ppl=wkPeople(R,i);
  const ord=z=>[[wkScanInfo(R,di,z).w[0],wkScanLine(R,di,z)],...myS(z)].sort((x,y)=>x[0]-y[0]).map(x=>x[1]).join('');
  return strip(2,ord('fwd'))+strip(3,ord('back'))+(busy?'':strip(5,ppl))+jobs(2,f+add('fwd'))+jobs(3,b+add('back'))+jobs(4,d+add('dock'))+(busy?jobs(5,ppl):'')}
 const head=z=>myS(z).sort((x,y)=>x[0]-y[0]).map(x=>x[1]).join('');
 /* Step 19: on another shift with a scan of hers, her scans take a strip above the jobs as the robots' scans do on a scan night,
    so the jobs, and the notes beside them in the other lanes, stay level under it */
 if(wkMyStrip(R,i)){const strip=(col,html)=>'<div class="sp-wkcell sp-wkstrip" style="grid-column:'+col+'">'+html+'</div>',jobs=(col,html)=>'<div class="sp-wkcell sp-wkjobs" style="grid-column:'+col+'">'+html+'</div>';
  const busy=/class="pl-task/.test(f+b+d),ppl=wkPeople(R,i),hf=head('fwd'),hb=head('back');
  return (hf?strip(2,hf):'')+(hb?strip(3,hb):'')+(busy?'':strip(5,ppl))+jobs(2,f+add('fwd'))+jobs(3,b+add('back'))+jobs(4,d+add('dock'))+(busy?jobs(5,ppl):'')}
 return cell(2,head('fwd')+f+add('fwd'))+cell(3,head('back')+b+add('back'))+cell(4,d+add('dock'))+cell(5,wkPeople(R,i))}
/* A shift that is not a scan night in view, with a scan of hers in it or a new one not added yet */
function wkMyStrip(R,i){if(WK_NIGHTS.includes(i)&&wk.show.scans)return false;
 return (wk.show.scans&&R.P.my.scans.some(c=>c.i===i))||!!(wkNew&&!R.sent&&wkNew.kind==='scan'&&wkNew.i===i)}
/* Which row the clock is in, and how far through its shift */
const wkClockRow=t=>t>=WK_END-WK_EPS?9:Math.max(0,wkShiftOf(t));
/* A row's height. Before sending, and for every row the clock has not reached, it is what Friday needs. A row the clock has
   reached grows to what it holds. Through the Sat 22:00 shift, that row and the rows after it hold room for every press on the
   three screens, so pressing one moves nothing. */
const wkIn22=t=>t>=WK_SH[5]-WK_EPS&&t<WK_SH[6]-WK_EPS;
function wkRowH(R,i){if(!wk.fri)return 0;let h=wk.fri[i]||0;if(R.sent&&wkIn22(R.t)&&i===5&&wk.h22)h=Math.max(h,wk.h22.rows[i]||0);return h}
/* Step 10: every shift's line says Handover. The live shift's line is in full and opens; a finished shift's keeps what its
   handover said at the end of the shift; a shift that has not started keeps its short sentence and has no control. The band is
   the line with the time beside it and, opened, the handover in full under it. */
function wkBand(R,i,o){const t=i<9?WK_SH[i]:WK_END,tm=wkAt(t),parts=o.fut?null:o.live?wkHoParts(R,i):wkHoAt(i),open=!o.fut&&o.open;
 const txt=o.fut?wkHand(R,i,false).replace(/<b>([^<]*)<\/b>/g,'<span class="sp-wkhol">$1</span>'):wkHoLine(parts,o.live);
 const chev='<svg class="sp-wkchev" viewBox="0 0 16 16" aria-hidden="true"><path d="'+(open?'M4 10l4-4 4 4':'M4 6l4 4 4-4')+'"/></svg>';
 const ctl=o.fut?'':'<button type="button" class="sp-wkhoctl'+(o.live?' btn sm':' sp-wklink')+'" data-act="wkho" data-row="'+i+'" aria-expanded="'+open+'"'+(open?' aria-controls="sp-wkho-'+i+'"':'')+' aria-label="'+(open?'Close the handover at ':'More details on the handover at ')+tm+'">'+(open?'Close':'More details')+chev+'</button>';
 return '<div class="sp-wkband" data-wkvt style="--vt:wk-ho-'+i+'"><div class="sp-wkbline"><h3 class="pl-time">'+tm+'</h3><p class="sp-wkho"><span class="sp-sr">Handover at '+tm+'. </span><span class="sp-wkhow" aria-hidden="true">Handover</span> <span class="sp-wkhotxt">'+wkNW(txt)+'</span></p>'+ctl+'</div>'
  +(open?wkHoOpen(R,i,parts,o.live,o.bare):'')+'</div>'}
/* ===== Step 27: the running shift by the hour (17 December) =====
   A timing layer between the engine and the drawing. wkTimes(R) gives every job and every robot scan a window, a start and an
   end in hours from Friday 00:00, as data, with no drawing in it. The engine under it still plans by the shift and is not
   changed: the layer reads its parts, its scans and the run. Its rules, and no others:
   - A flexible job starts at the start of its shift; in the shift the plan is sent in, at the time of sending, Fri 09:00. Its
     length is its work divided by its drivers (a part's work is its count times its minutes); a job the engine gives no rate
     for takes its whole shift.
   - A scan keeps its own hours.
   - Jobs may share hours in a lane. Nothing starts later for its place in a list, and adding a job pushes no other job. A job
     starts later only for a reason the layer can name: something it waits for, or a scan that keeps the trucks out of its
     zone. A scan over its start moves the start to the scan's end; a scan inside its window moves its end out by as much, and
     the item says when it stands still (stops).
   - A scan keeps the trucks out when its strip says so: every scan of hers, and the plan's scans the plan asks something of.
     The plan's own rounds keep their window and close nothing.
   - A window past the end of its shift is not moved or cut: it gets a conflict that says by how much. Nothing is solved.
   An item: {key (the card's data-wk, or the scan's own key), kind ('job' the plan's, 'own' hers, 'scan' the plan's robot scan,
   'myscan' hers), shift, lane, zone, from, to, basis ('estimated' from count, minutes and drivers, or the whole shift where there
   is no rate; 'scheduled' for a set time), fixed, closes, takes {drivers, equipment}, waits [{kind 'job' or 'event', key, at}],
   moved {kind, by, from} or null, stops [{from, to, by}], conflicts [{kind, key, with, from, to, hours}]}.
   Room for later, with no change to this shape: a set start for her job is a 'scheduled', fixed item; a job put at any hour is
   an item with its own from; people and equipment are checked hour by hour from takes, from and to, and what they find goes in
   the same conflicts list with its own kind ('people', 'equipment', 'room'). */
const wkHStart=i=>Math.max(WK_SH[i],WK_NOW);
const wkHN=(i,t)=>Math.max(0,Math.min(8,t-WK_SH[i]));
const wkHR=x=>String(Math.round(x*1000)/1000);
/* What a job waits for, where the engine knows it: the job before it, and the scan whose results it rests on */
function wkHWaits(R,j,byKey){const P=R.P,p=j.p,out=[];if(!p)return out;
 const job=q=>{if(!q||!q.parts.length)return;const key=q.id+':'+(q.parts.length-1),x=byKey[key];if(x)out.push({kind:'job',key,at:x.to})};
 const scan=(s,z)=>{if(s)out.push({kind:'event',key:s.mine?'ms:'+s.mine:'scan:'+s.d+':'+z,at:s.results})};
 if(p.wave&&p.look)job(p.lookPkg);
 else if(p.wave){job(P.fwd);if(P.fresh)scan(P.fresh(WK_SH[j.shift]),'fwd')}
 if(p.forWave)job(P.fwd);
 if(p.waitFor==='rescan'&&P.rsc)scan(P.rsc,'back');
 return out}
function wkTimes(R){const P=R.P,V=P.V,G=WK_GIVEN,E=WK_EPS,items=[],byKey={},conflicts=[];
 const put=it=>{it.waits=it.waits||[];it.stops=it.stops||[];it.moved=it.moved||null;it.conflicts=[];items.push(it);byKey[it.key]=it;return it};
 const robots={drivers:0,equipment:[{kind:'robot',n:G.robots}]};
 /* The scans: the plan's three nights as the replay has them once sent (Saturday's moved by the six trailers), and hers */
 for(let d=0;d<3;d++){const n=P.nights[d],N=R.sent&&R.night?R.night(d):null;
  for(const z of ['fwd','back']){const w=N?(z==='fwd'?N.fw:N.bw):wkWin(P,d,z);
   put({key:'scan:'+d+':'+z,kind:'scan',shift:WK_NIGHTS[d],lane:z,zone:z,from:w[0],to:w[1],basis:'scheduled',fixed:true,closes:(z==='fwd'?n.fwdWhy:n.backWhy).length>0,takes:robots,
    moved:N&&N.moved?{kind:'plan',by:'trailers',from:N.was[z==='fwd'?0:1][0]}:null})}}
 for(const c of P.my.scans)put({key:'ms:'+c.id,kind:'myscan',shift:c.i,lane:c.lane,zone:c.lane,from:c.from,to:c.end,basis:'scheduled',fixed:true,closes:true,takes:robots});
 const shut=z=>items.filter(s=>s.closes&&s.zone===z).sort((a,b)=>a.from-b.from);
 /* The jobs: every part of the plan's jobs and hers, and what the run adds once sent */
 const J=[];
 for(const p of P.list)p.parts.forEach((x,k)=>J.push({key:p.id+':'+k,kind:p.kind==='own'?'own':'job',shift:x.i,lane:p.lane,work:x.n*p.per/60,drivers:x.drivers,p,card:p.id!=='lend',trucks:!!p.trucks}));
 if(R.sent&&R.s5)J.push({key:'last5',kind:'job',shift:5,lane:'fwd',work:5*V.move/60,drivers:1,card:true,trucks:true});
 if(R.sent&&R.passed)J.push({key:'pass',kind:'job',shift:R.passed.shift,lane:'fwd',work:5*V.move/60,drivers:1,card:true,trucks:true});
 J.push({key:'recv',kind:'job',shift:5,lane:'dock',work:null,drivers:0,card:true});
 J.push({key:'kept',kind:'job',shift:WK_FREE,lane:'back',set:true,drivers:0,card:true});
 J.sort((a,b)=>a.shift-b.shift);
 for(const j of J){const i=j.shift,a=wkHStart(i),end=WK_SH[i]+8,base={key:j.key,kind:j.kind,shift:i,lane:j.lane,zone:j.lane,card:j.card,takes:{drivers:j.drivers||0,equipment:j.trucks?[{kind:'truck'}]:[]}};
  if(j.set){put({...base,from:a,to:end,basis:'scheduled',fixed:true,closes:false});continue}
  const L=j.work!==null&&j.drivers>0?j.work/j.drivers:end-a,waits=wkHWaits(R,j,byKey);let s=a,moved=null;
  /* Step 30: her job with a set start stands there for its hours and nothing moves it; a scan that keeps trucks out of its lane
     over those hours is a conflict, as running past the handover is (below) */
  if(j.kind==='own'&&j.p&&j.p.own&&Number.isFinite(j.p.own.at)){const o=put({...base,from:j.p.own.at,to:j.p.own.at+L,basis:'scheduled',fixed:true,closes:false,rate:true});
   for(const c of shut(j.lane))if(c.from<o.to-E&&c.to>o.from+E){const x={kind:'closed',key:o.key,with:c.key,from:Math.max(o.from,c.from),to:Math.min(o.to,c.to),hours:Math.min(o.to,c.to)-Math.max(o.from,c.from)};o.conflicts.push(x);conflicts.push(x)}continue}
  for(const w of waits)if(w.at>s+E){s=w.at;moved={kind:'wait',by:w.key,from:a}}
  /* Step 32: the hours come from wkHSpan(), as the scheduler's do; more: the drivers of a part that took more than its work alone needs */
  const x=j.p&&j.p.kind!=='own'?j.p.parts[+j.key.split(':')[1]]:null;if(x&&x.late>s+E){s=x.late;moved={kind:'free',from:a}}
  const h=wkHSpan(i,s,L,shut(j.lane));if(h.by)moved={kind:'scan',by:h.by,from:a};
  put({...base,from:h.from,to:h.to,basis:'estimated',fixed:false,closes:false,rate:j.work!==null,waits,moved,stops:h.stops,...(x&&x.drivers>x.alone?{more:x.drivers}:{})})}
 for(const it of items){const end=WK_SH[it.shift]+8;if(it.to>end+E){const c={kind:'overrun',key:it.key,with:'handover:'+(it.shift+1),from:end,to:it.to,hours:it.to-end};it.conflicts.push(c);conflicts.push(c)}}
 return {t:R.t,sent:!!R.sent,items,byKey,conflicts,shifts:WK_SH.map((s,i)=>({i,from:wkHStart(i),to:s+8,items:items.filter(x=>x.shift===i).sort((x,y)=>x.from-y.from||x.to-y.to)}))}}
/* The switch: a small button beside the range picker, at Site only, kept on the plan's state (Restart puts it off) */
const wkHoursCtl=()=>wk?'<button type="button" class="btn sm sp-wkhours" id="sp-wkhours" aria-pressed="'+!!wk.hours+'">By the hour</button>':'';
on('click',e=>{const b=e.target.closest('#sp-wkhours');if(!b||!wk||!root.contains(b))return;const v=!wk.hours,h=document.documentElement;
 /* The row clips what it holds while it grows or shrinks, so the grid unfolds with it and nothing shows outside it */
 h.classList.add('sp-wkhmove');wkMove(()=>{wk.hours=v;b.setAttribute('aria-pressed',String(v));wkUpdate()},()=>{h.classList.remove('sp-wkhmove');if(v)wkToRow(wkClockRow(wk.clock))});wkSay(v?'The running shift by the hour.':'The running shift as one row again.')});
/* Steps 29 and 30 are built at the same time by two builders. Each has its own places in the hour grid, here, and adds its own
   functions inside its own part. Neither touches the other's part, nor the lines of the grid that call these. */
let wkHRun=null;
/* ---- Step 29, the shift comes alive: this builder's part starts here ---- */
/* Step 29 (17 December): the shift comes alive. The running shift's hour grid answers the clock, and nothing is ever shown as
   done because time passed: done is only what a person, the WMS or a scan has said; time alone gives "due".
   - Looks: after sending, a job's block and a scan's band carry data-wkal, their state, and a job its line (.sp-wkalw), a band
     its words (data-wkalw). One rule, wkAlState(), gives both when the grid is drawn and on every frame of the running clock
     (wkAliveTick), so a paused page is what a jump to that minute draws. The tick changes values in place, never adds or
     removes an attribute, so the markup it leaves is character for character the drawing's.
   - Marks: the engine's entries of what happened (wkAlEntries), as small chips at their minute in their lane, drawn with the
     grid, so the page is drawn again when one lands (wkSigAt compares the grid). A mark pushed down by the one above keeps a
     tick at its true minute. The mark whose minute has just come enters with a 200 ms movement through the Web Animations API,
     which leaves no trace in the markup.
   - The job that asks (wkAliveAsk): when the clock stops for a decision, its job pulses three times in amber and keeps a
     steady ring, in the hour grid or on its card, through the Web Animations API, so the markup does not change. */
const WK_ALMK={own:'m-rule',told:'m-rule',ask:'m-person',ans:'m-hand',rep:'m-sent',wms:'m-match',shut:'m-dis'};
const WK_ALORD={rep:0,wms:1,ans:2,own:3,told:4,ask:5,shut:6};
const wkAlEsc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
/* A job's block or a scan's band takes a look once the plan is sent; the shift kept free is not a job, and what she is adding
   keeps its dashed look */
const wkAlOn=it=>!!(wkHRun&&wkHRun.sent&&!it.isNew&&it.key!=='kept');
const wkAlIt=it=>({key:it.key,scan:it.kind==='scan'||it.kind==='myscan',from:+wkHR(it.from),to:+wkHR(it.to),over:!!(it.conflicts&&it.conflicts.some(c=>c.kind==='overrun'))});
/* The jobs an open question hangs on, found as the plan's own list of questions finds them (wkQKey) */
function wkAlAsks(R){if(!R._wkalq)R._wkalq=new Set(wkQuestions(R).filter(q=>q.holder).map(wkQKey).filter(Boolean));return R._wkalq}
/* What the engine says is finished: confirmed by the WMS, or for a job of hers reported by a person. Nothing else. */
function wkAlOk(key,R){if(key==='last5'){const s=R.s5;return s&&s.n&&s.confirmed>=s.n?'Confirmed by the WMS: '+s.confirmed+' of '+s.n+'.':''}
 const o=R.st&&R.st[key];if(!o||o.state!=='done'||!o.n)return '';
 if(o.own)return o.reported>=o.n?'Reported by a person: '+o.reported+' of '+o.n+'.':'';
 return o.confirmed>=o.n?'Confirmed by the WMS: '+o.confirmed+' of '+o.n+'.':''}
/* A scan's results hour (the handover's "Scan results at") */
function wkAlRes(key,R){const k=key.split(':');if(k[0]==='scan'&&R.night)return R.night(+k[1]).results;if(k[0]==='ms'){const c=wkMyScan(R.P,k[1]);return c?c.results:null}return null}
/* Step 34: what a scan's results found, by the one rule of its line above the hours (wkScanInfo, wkMyScanInfo), so the band and the
   line never disagree: [whether it needs a person, a few words]. Amber only where the line's mark is amber. Null while the run
   is still before the results hour */
function wkAlFound(key,R){const k=key.split(':'),c=k[0]==='ms'?wkMyScan(R.P,k[1]):null,s=k[0]==='scan'?wkScanInfo(R,+k[1],k[2]):c?wkMyScanInfo(R,c):null,f=s&&s.st==='in'?s.find:null;
 if(!f)return null;const m=f[1].match(/\d+ to (?:check|correct|book)/),n=f[1].match(/seen, (\d+ of \d+)/);return [f[0]==='m-new',m?m[0]:n?n[1]+' seen':f[1]]}
/* The one rule for a look, at time t: [state, words]. A job: wait, run, due, ok (the engine confirms it), warn (it runs past the
   handover, or an open question hangs on it). A scan: wait, scan, done (scanned, results to come), in, find. */
function wkAlState(o,R,t){const E=WK_EPS;
 if(o.scan){const res=wkAlRes(o.key,R);if(t<o.from-E)return ['wait',''];if(t<o.to-E)return ['scan','Scanning'];
  if(res===null||t<res-E)return ['done',res===null?'':'Results at '+wkClock(res)];const f=wkAlFound(o.key,R);return f?[f[0]?'find':'in','Results in. '+f[1]+'.']:['in','Results in']}
 const ok=wkAlOk(o.key,R);if(ok)return ['ok',ok];
 if(o.over||wkAlAsks(R).has(o.key))return ['warn',''];
 if(t>=o.to-E)return ['due','Due '+wkClock(o.to)+'. Not confirmed yet.'];
 if(t>=o.from-E)return ['run','Running'];
 return ['wait','']}
/* Extra class names for a job's block or a scan's band, each starting with a space: none, the look is data-wkal */
function wkAliveLook(it){return ''}
/* Extra attributes for a job's block or a scan's band, starting with a space */
function wkAliveAttrs(it){if(!wkAlOn(it))return '';const o=wkAlIt(it),s=wkAlState(o,wkHRun,wkHRun.t);return ' data-wkal="'+s[0]+'"'+(o.scan?' data-wkalw="'+s[1]+'"':'')}
/* Extra lines inside a job's block, after its hours and what moved it: its line, empty before it starts */
function wkAliveWords(it){if(!wkAlOn(it))return '';return '<span class="sp-wkalw">'+wkAlState(wkAlIt(it),wkHRun,wkHRun.t)[1]+'</span>'}
/* ---- The engine's entries of what happened, for shift i, worked out once for the plan and its events ---- */
const WK_ALSH=[[/^1 pallet sent to (\S+)$/,'Sent to $1'],[/^the pallet sent on to (\S+)/,'Sent to $1'],[/^the first of the last 5 goes back/,'Pallet goes back'],
 [/^(\S+) added to the 02:00 scan/,'Added to the scan'],[/^the last 5 go first/,'Last 5 go first'],[/^the scans move to/,'Scans moved'],[/^receiving starts with the six/,'Receiving starts']];
function wkAlCut(s,n=18){if(s.length<=n)return s;const c=s.slice(0,n+1),k=c.lastIndexOf(' ');return (k>8?c.slice(0,k):s.slice(0,n)).replace(/[,:;]$/,'')}
function wkAlShort(l){const x=l[0].text;if(l.length>1&&!/^(1 pallet|the pallet)/.test(x))return l.length+' changes';
 for(const [re,w] of WK_ALSH){const m=x.match(re);if(m)return w.replace(/\$(\d)/g,(_,k)=>m[k])}return wkAlCut(wkCap(x))}
function wkAlAnsW(q){const G=WK_GIVEN,a=q.answer,m={clear:{yes:'Scan may clear',no:'Person checks each'},wave:{scan:'Waits for the scan',look:'Sent to look'},
  dock:{lend:'Lent '+G.short+' drivers',keep:'Kept the drivers'},dock2:{lend:'Lent '+G.short+' drivers',keep:'Kept the drivers'},pal:{alt:'To '+WK_PL.alt,back:'Pallet goes back'},f03:{hold:'Held for the scan',look:'Sent to look'}}[q.kind];
 return m&&m[a]?m[a]:'Answered'}
const wkAlQKey=q=>q.kind==='pal'||q.kind==='f03'?'last5':wkQKey(q);
const wkAlShut=q=>{const G=WK_GIVEN;return q.kind==='wave'?'the wave waits for the scan':q.kind==='clear'?'a person looks at all '+G.back+' disputed back-aisle locations':q.kind==='dock2'?'the six wait until '+wkClock(WK_PL.slot)
 :q.kind==='pal'?'the pallet goes back and the move waits for the 02:00 scan':q.kind==='f03'?'the 2 moves wait for the 02:00 scan':'the dock stays '+G.short+' short'};
let wkAlE={key:'',m:new Map()};
function wkAlEntries(i){const key=wkRunKey(wk);if(wkAlE.key!==key)wkAlE={key,m:new Map()};if(!wkAlE.m.has(i))wkAlE.m.set(i,wkAlBuild(i));return wkAlE.m.get(i)}
function wkAlBuild(i){const W=wk,S=WK_SH[i],E=WK_EPS,end=Math.min(S+8,WK_END),R=wkRun(W,end-1e-4),out=[],G=WK_GIVEN,P=R.P,L5=WK_PL.last5,inS=x=>x>=S-E&&x<end-E;
 if(!R.sent)return out;
 const T=wkTimes(R),lane=k=>{if(!k)return null;const x=T.byKey[k];if(x)return x.lane;const p=P.byId[k.split(':')[0]];return p&&p.lane||null};
 const add=(id,at,k,ln,words,full)=>out.push({id:id+'-'+wkMin(at),at,k,lane:ln,words,full});
 /* What the plan did on its own, grouped as the handover groups it: by time and by the report that caused it */
 const own=R.own.filter(o=>inS(o.at)),grp=o=>o.at+'/'+(o.g??'');
 for(const g of [...new Set(own.map(grp))]){const l=own.filter(o=>grp(o)===g),at=l[0].at,ln=l[0].g!==undefined?'fwd':Math.abs(at-WK_SH[5])<E?'dock':null;
  add('own'+(l[0].g??''),at,'own',ln,wkAlShort(l),'On its own at '+wkClock(at)+': '+(l[0].g!==undefined?wkAnd(l.map(o=>o.text)):l.map(o=>o.text).join('; '))+'.')}
 if(R.book&&inS(R.book.at)&&R.book.shift>=0)add('book',R.book.at,'own','fwd','Book 1 move','On its own: "Book 1 move in the WMS: '+R.book.where+'" put on the '+wkAt(WK_SH[R.book.shift])+' list as desk work. It takes no driver and asks nobody.');
 if(R.dock&&R.dock.state==='lent'&&inS(WK_SH[5]))add('told',WK_SH[5],'told','dock','Told supervisor','Told the supervisor: '+G.short+' drivers are lent to the dock, as the site manager decided on Friday.');
 /* What it asked, and of whom: the supervisor when a question reaches the shift; the site manager too when it is hers as well.
    The site manager's questions as the plan is sent are the plan's own, in its list of questions, and are not marks. */
 for(const q of Object.values(R.Q)){
  if(['wave','dock2','pal','f03'].includes(q.kind)&&inS(q.hand)&&q.hand>WK_NOW+E&&!(q.answer&&q.by&&q.by.at<q.hand-E)){const qq=wkQuestions(wkRun(W,q.hand)).find(x=>x.id===q.id);
   add('ask'+q.id,q.hand,'ask',lane(wkAlQKey(q)),'Asked supervisor','Asked the supervisor on shift: '+(qq?qq.q:wkQForm(q)))}
  if(q.sm&&inS(q.hand)&&q.hand>WK_NOW+E)add('asksm'+q.id,q.hand,'ask',lane(wkAlQKey(q)),'Asked site manager','Asked the site manager too: '+wkQForm(q));
  if(q.answer&&q.by&&!q.pre&&inS(q.by.at))add('ans'+q.id,q.by.at,'ans',lane(wkAlQKey(q)),wkAlAnsW(q),wkCap(WK_HOLD[q.by.who]||'someone')+' answered at '+wkClock(q.by.at)+': '+wkDid(q)+'.');
  if(q.closed&&inS(q.until)&&!(q.kind==='dock'&&R.Q.dock2))add('shut'+q.id,q.until,'shut',lane(wkAlQKey(q)),'Closed, no answer',wkQForm(q)+' No answer, so '+wkAlShut(q)+'.')}
 /* What a driver reported on Saturday's handheld, and the report the replay scripts at 22:04 */
 if(i===5&&R.hh){const hev=(W.ev||[]).filter(e=>['put','cant','again'].includes(e.k)&&e.at>=WK_SH[5]-E).sort((a,b)=>a.at-b.at||a.seq-b.seq);
  if(!(hev[0]&&hev[0].at<WK_PL.report-E)&&inS(WK_PL.report))add('repfull',WK_PL.report,'rep','fwd',L5[0][2]+' not empty','A driver reported that '+L5[0][2]+', the destination of the first of the last 5 moves, is not empty.');
  for(const e of hev)if(inS(e.at)){const w={put:['Put away','A driver reported: "I have put it there", pallet '+L5[0][1]+'.'],cant:['Could not do it','A driver reported: "I could not do this", pallet '+L5[0][1]+'.'],
    again:['Not empty either','A driver reported that the new destination is not empty either.']}[e.k];add('rep'+e.k+e.seq,e.at,'rep','fwd',w[0],w[1])}}
 /* The last 5 as drivers report them and the WMS's feed confirms them: where the counts rise in this shift */
 if(R.s5){const H=R.hh,c=new Set([WK_SH[5]+1]);if(H&&H.doneAt!==undefined)c.add(H.doneAt);if(R.Q.f03&&R.Q.f03.by)c.add(Math.max(WK_SH[5]+1,R.Q.f03.by.at+.5));
  const reps=[...c].filter(inS),all=[...new Set([...reps,...reps.map(r=>wkNextFeed(P.V,r))])].filter(inS).sort((a,b)=>a-b);
  for(const x of all){const a=wkRun(W,x-1/60),b=wkRun(W,x);if(!a.s5||!b.s5)continue;
   if(b.s5.reported>a.s5.reported)add('rep5',x,'rep','fwd',b.s5.reported+' of 5 reported','Reported by a person: '+b.s5.reported+' of the last 5 moves.');
   if(b.s5.confirmed>a.s5.confirmed)add('wms5',x,'wms','fwd',b.s5.confirmed+' of 5 confirmed','Confirmed by the WMS at its '+wkClock(x)+' feed: '+b.s5.confirmed+' of the last 5 moves.')}}
 return out.sort((a,b)=>a.at-b.at||WK_ALORD[a.k]-WK_ALORD[b.k])}
/* A layer over the grid, drawn just before the time line: the marks whose minute has come, at their minute in their lane, the
   right edge of the lane; one with no lane in a slim column at the left edge of the lanes. Forward pick and that column share
   one stack, so no two marks ever lie on top of one another: each is pushed down, if need be, below the one above it (an exact
   max() of the hour's height), and keeps a tick at its true minute. */
function wkAliveMarks(R,i){if(!R||!R.sent)return '';const S=WK_SH[i],E=WK_EPS,L=wkAlEntries(i).filter(e=>e.at<=R.t+E);if(!L.length)return '';
 /* Step 29, second pass: at rest a mark is its icon alone, an 18 px square at the right edge of its lane at its minute (with no
    lane, at the left edge of the lanes). Marks of one minute in one lane sit side by side from the edge inwards; a later minute
    too close to the one above is pushed down (an exact max() of the hour's height) and keeps a tick at its true minute. The
    time and the words stay in the markup, folded: they open on pointing, and for about 3 s when the mark first comes. */
 wkAlLater();const col={fwd:0,back:1,dock:2,people:3},st={},ticks=[],chips=[];
 for(const e of L){const c=e.lane in col?col[e.lane]:-1,sk=c<=0?'f':String(c),list=st[sk]||(st[sk]=[]),m=wkHR(e.at-S);
  let g=list.at(-1);if(!g||g.m!==m){g={m,n:0,top:'max('+[[m,0],...list.map((p,j)=>[p.m,list.length-j])].map(([x,k])=>'calc('+x+' * var(--wkhh)'+(k?' + '+k*22+'px':'')+')').join(', ')+')'};list.push(g)}
  const off=4+22*g.n++,side=c<0?'left:'+off+'px':'right:calc('+(3-c)+' * 25% + '+off+'px)';
  const prev=list.length>1&&g.n===1?list[list.length-2]:null;if(prev&&(m-prev.m)*44<22)ticks.push('<span class="sp-wkaltk" style="top:calc('+m+' * var(--wkhh) + 2px);'+(c<0?'left:0':'right:calc('+(3-c)+' * 25%)')+'"></span>');
  chips.push('<li class="sp-wkalm mark '+WK_ALMK[e.k]+(c<0?' sp-wkalslim':'')+'" data-wkalm="'+e.id+'" data-at="'+wkMin(e.at)+'" data-k="'+(g.n-1)+'" title="'+wkAlEsc(e.full)+'" style="top:calc('+g.top+' + 2px);'+side+'"><span class="sp-sr">'+wkAlEsc(e.full)+'</span>'
   +'<i aria-hidden="true"></i><span class="sp-wkalt" aria-hidden="true"><b>'+wkClock(e.at)+'</b><span>'+wkAlEsc(e.words)+'</span></span></li>')}
 return '<div class="sp-wkalms">'+ticks.join('')+'<ul aria-label="What happened on this shift">'+chips.join('')+'</ul></div>'}
/* ---- Every frame of the running clock: the looks at t by the same rule, the breath kept in step, a mark that has just come ---- */
const WK_ALIN=[{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],WK_ALOPEN=3000,WK_ALFOLD=180;
let wkAlSeen=null,wkAlLast=null,wkAlRaf=0;const wkAlIn=new Map();
function wkAliveTick(g,t){const R=wkHRun;if(!g||!R||!R.sent)return;
 /* The line's style value, set through the style object, comes back in the drawing's own form, so a paused grid is what a jump draws */
 {const wn=g.style.getPropertyValue('--wkn').trim(),hs=g.style.getPropertyValue('--wkhs').trim(),want='--wkn:'+wn+';--wkhs:'+hs;if(wn&&hs&&g.getAttribute('style')!==want)g.setAttribute('style',want)}
 for(const el of g.querySelectorAll('[data-wkal]')){const scan=el.classList.contains('sp-wkhscan'),key=scan?el.dataset.scan:el.dataset.wk;if(!key)continue;
  const s=wkAlState({key,scan,from:+el.dataset.from,to:+el.dataset.to,over:el.classList.contains('sp-wkhrun')},R,t);if(el.dataset.wkal!==s[0])el.dataset.wkal=s[0];
  if(scan){if(el.dataset.wkalw!==s[1])el.dataset.wkalw=s[1]}else{const w=el.querySelector('.sp-wkalw');if(w&&w.textContent!==s[1])w.textContent=s[1]}}
 wkAlSync(g);wkAlMarksTick(g,t,wkClk.on?wkClk.cur:wkMin(t))}
/* After a drawing (a jump, a moment, a redraw while playing): the same look at the marks, once the grid is in the page */
function wkAlLater(){if(!wkAlRaf)wkAlRaf=requestAnimationFrame(()=>{wkAlRaf=0;const g=root&&root.querySelector('#sp-wkdiary .sp-wkhgrid');if(g&&wk&&wk.sent&&wkHRun&&wkHRun.sent)wkAlMarksTick(g,wk.clock,wkClk.on?wkClk.cur:wkMin(wk.clock))})}
/* A mark that has just come, going forward, onto the minute it is at: it enters (200 ms, not under reduced motion) and stays open
   about 3 s, then folds to its icon in 180 ms (under reduced motion at once). Through the Web Animations API, so the markup is
   never changed; a redraw inside those 3 s picks the animation up where it was. */
function wkAlMarksTick(g,t,cur){const now=performance.now(),fwd=wkAlLast!==null&&t>=wkAlLast-1e-9,seen=new Set(),red=wkReduced();wkAlLast=t;
 for(const el of g.querySelectorAll('.sp-wkalm')){const id=el.dataset.wkalm;seen.add(id);
  if(wkAlSeen&&!wkAlSeen.has(id)&&fwd&&+el.dataset.at===cur&&!wkAlIn.has(id))wkAlIn.set(id,now);
  const s0=wkAlIn.get(id);if(s0===undefined)continue;const dt=now-s0;if(dt>=WK_ALOPEN){wkAlIn.delete(id);continue}
  if(!el.__wkopen){const w=el.querySelector('.sp-wkalt'),k=(WK_ALOPEN-WK_ALFOLD)/WK_ALOPEN;
   const o=el.animate([{zIndex:3},{zIndex:3}],{duration:WK_ALOPEN});o.currentTime=dt;el.__wkopen=o;
   if(w){const a=red?w.animate([{maxWidth:'240px'},{maxWidth:'240px'}],{duration:WK_ALOPEN}):w.animate([{maxWidth:'240px'},{offset:k,maxWidth:'240px',easing:'cubic-bezier(.4,0,.2,1)'},{maxWidth:'0px'}],{duration:WK_ALOPEN});a.currentTime=dt}
   /* Marks of one minute open together: each after the first drops a row while open, so none covers another's words */
   const kn=+el.dataset.k||0;if(kn){const y='translateY('+kn*22+'px)',a=red?el.animate([{transform:y},{transform:y}],{duration:WK_ALOPEN,composite:'add'}):el.animate([{transform:y},{offset:(WK_ALOPEN-WK_ALFOLD)/WK_ALOPEN,transform:y,easing:'cubic-bezier(.4,0,.2,1)'},{transform:'none'}],{duration:WK_ALOPEN,composite:'add'});a.currentTime=dt}
   if(!red&&dt<200){const a=el.animate(WK_ALIN,{duration:200,easing:'cubic-bezier(.2,0,0,1)'});a.currentTime=dt}}}
 wkAlSeen=seen}
/* The breath of a running job or scan keeps one pace however often the grid is drawn again: every breath starts on the page's
   timeline at zero. Under reduced motion nothing breathes. */
function wkAlSync(g){if(wkReduced()||!g.getAnimations)return;for(const a of g.getAnimations({subtree:true}))if(a.animationName==='sp-wkalbreathe'&&a.startTime!==0)a.startTime=0}
document.addEventListener('animationstart',e=>{if(e.animationName!=='sp-wkalbreathe'||!e.target.getAnimations)return;for(const a of e.target.getAnimations({subtree:true}))if(a.animationName==='sp-wkalbreathe'&&a.startTime!==0)a.startTime=0},true);
/* ---- The job that asks: when the clock stops because a decision landed with a person, the job that carries it (wkQKey)
   pulses three times in amber, then keeps a steady amber ring until the clock runs again, the time moves or the question is
   answered; in the hour grid and on its card. Drawn again while it holds (a handover opened, say), the ring comes back where it
   was. Under reduced motion the ring is there at once, with no pulse. ---- */
const WK_ALPULSE=4200;let wkAlAskS=null;
function wkAlRing(base){const A=a=>'rgba(184,110,0,'+a+')',r=(s,a)=>'0 0 0 2px '+A(1)+', 0 0 0 '+s+'px '+A(a)+base,f=[];
 for(let k=0;k<3;k++)f.push({offset:k/3,boxShadow:r(2,.55),easing:'cubic-bezier(.3,0,.2,1)'},{offset:(k+1)/3-.001,boxShadow:r(13,0),easing:'step-end'});
 f.push({offset:1,boxShadow:r(2,0)});return f}
function wkAliveAsk(on){
 if(!on){if(wkAlAskS){wkAlAskS.obs.disconnect();for(const a of wkAlAskS.anims)a.cancel();wkAlAskS=null}return}
 if(!root)return;wkAliveAsk(false);wkAlAskS={start:performance.now(),anims:[],obs:new MutationObserver(()=>wkAlAskApply())};
 wkAlAskS.obs.observe(root,{childList:true,subtree:true});wkAlAskApply()}
function wkAlAskApply(){const S=wkAlAskS;if(!S)return;const ids=wkPlWaiting();if(!ids.length){wkAliveAsk(false);return}
 const qs=wkQuestions(wkNow()),keys=[...new Set(ids.map(id=>{const q=qs.find(x=>x.id===id);return q?wkQKey(q):null}).filter(Boolean))],red=wkReduced(),dt=performance.now()-S.start;
 for(const k of keys)for(const el of root.querySelectorAll('#sp-wkdiary [data-wk="'+k+'"]')){if(el.__wkask&&el.__wkask.playState!=='idle')continue;
  const b=getComputedStyle(el).boxShadow,base=b&&b!=='none'?', '+b:'',a=el.animate(wkAlRing(base),{duration:WK_ALPULSE,fill:'forwards'});
  a.currentTime=red?WK_ALPULSE:Math.min(dt,WK_ALPULSE);el.__wkask=a;S.anims.push(a)}}
/* ---- Step 29's part ends here ---- */
/* These three lines stay as they are.
   They keep the two builders' parts
   from sitting on neighbouring lines. */
/* ---- Step 30, hands on the hours: this builder's part starts here ---- */
/* Step 30 (17 December), hands on the hours. Only in the draft, in the row drawn by the hour. A dashed ghost "New job" follows the
   pointer over an empty place of a lane, by quarter hours, and a press there opens the New job form with that start; her job then
   has a set start (in wkTimes a scheduled, fixed item, its conflicts shown and not solved). Her job's block and her robot scan's
   band can be dragged up and down their lane, the plan answering at each quarter hour (the grid drawn again, what moves
   travelling to its new place); Escape puts it back, Alt with an arrow moves it a quarter hour. Each lane ends with a small
   "New job" button for the keyboard and for screens that cannot hover. With "By the hour" off, and after sending, nothing. */
const WK_Q=.25;
/* Hands are on in a grid drawn for the draft, with the switch on, at Site */
const wkHandsOn=R=>!!(wk&&wk.hours&&!wk.sent&&R&&!R.sent&&!wkLv());
/* The first start she may give on shift i: the time line on the running shift, as a quarter hour, else the shift's start */
const wkHandsMin=i=>Math.max(WK_SH[i],Math.ceil((wk&&wk.sent?wk.clock:WK_NOW)/WK_Q-1e-9)*WK_Q);
/* A start kept inside its shift, on a quarter hour, from the first start to the last quarter of the shift */
const wkHandsIn=(i,t)=>{const lo=wkHandsMin(i),hi=WK_SH[i]+8-WK_Q,s=Math.round(t/WK_Q)*WK_Q;return s<lo-1e-9||s>hi+1e-9?lo:s};
/* The start in a list nearest to t */
const wkHandsNear=(list,t)=>list.length?list.reduce((b,x)=>Math.abs(x-t)<Math.abs(b-t)-1e-9?x:b,list[0]):null;
/* Her job's From in the form, with the switch on: the quarter hours of its shift, its end beside it as the scan's row has it */
function wkHandsFrom(it,id){const lo=wkHandsMin(it.i),hi=WK_SH[it.i]+8-WK_Q,at=Number.isFinite(it.at)?it.at:lo,o=[];for(let h=lo;h<=hi+1e-9;h+=WK_Q)o.push(h);
 return '<label for="sp-wkf-at">From</label><span class="sp-wkfline"><select id="sp-wkf-at" data-wkf="at" data-id="'+id+'" class="sp-wkfshort">'+o.map(h=>'<option value="'+h+'"'+(Math.abs(h-at)<1e-6?' selected':'')+'>'+wkClock(h)+'</option>').join('')
  +'</select><span class="sp-wkfunit">to '+wkClock(at+it.hours)+', '+wkH(it.hours)+'</span></span>'}
/* Extra attributes for a job's block or a scan's band, starting with a space. Hers can be taken (data-hgrab). A block that stands
   alone keeps room beside it, where a new job can be pointed at; blocks that share hours share the lane as before. A conflict
   with a scan that keeps trucks out is said in the block (data-hwarn, written by the style sheet). */
function wkHandsAttrs(it){if(!wkHandsOn(wkHRun))return '';const block=it.kind==='job'||it.kind==='own',w=(it.conflicts||[]).filter(c=>c.kind==='closed');
 return (it.isNew?'':it.kind==='own'?' data-hgrab="job"':it.kind==='myscan'?' data-hgrab="scan"':'')+(block&&it.n===1?' data-hlone':'')
  +(block&&w.length?' data-hwarn="'+w.map(c=>'Trucks are kept out '+wkClock(c.from)+' to '+wkClock(c.to)+'.').join(' ')+'"':'')}
/* Extra markup at the end of one lane of the grid: z is fwd, back or dock. A small "New job", shown with the keyboard's focus and
   on screens that cannot hover */
function wkHandsLane(R,i,z){if(!wkHandsOn(R))return '';
 return '<button type="button" class="sp-wkhadd" data-hadd="'+z+'" data-hrow="'+i+'">'+WK_PLUS+'<span>New job</span><span class="sp-sr"> in '+wkLaneW(z)+'</span></button>'}
/* The first quarter hour after the time line that nothing in the lane holds, with an hour left in the shift */
function wkHandsFirst(ln,i){const lo=wkHandsMin(i),hi=WK_SH[i]+7,busy=ln?[...ln.querySelectorAll(':scope>.sp-wkhb,:scope>.sp-wkhscan')].map(e=>[+e.dataset.from,+e.dataset.to]):[];
 for(let s=lo;s<=hi+1e-9;s+=WK_Q)if(!busy.some(([f,t])=>f<s+WK_Q-1e-9&&t>s+1e-9))return s;return lo}
let wkHGhostEl=null,wkHPress=null,wkHDrag=null,wkHSwallow=0;
/* Where a press in a lane would put a new job: lane, shift, start and the room beside what shares its hour. Null over a block or
   a band, before the plan is sent only, and not while a new job is being added or something is dragged */
function wkHandsSpot(e){if(!wk||!wk.hours||wk.sent||wkNew||wkHDrag||!root||wkLv())return null;const t0=e.target;
 const ln=t0&&t0.closest&&t0.closest('#sp-wkdiary .sp-wkhgrid>.sp-wkhlane[data-lane]');if(!ln||!WK_LANE[ln.dataset.lane]||t0.closest('.sp-wkhb,.sp-wkhscan,.sp-wkhadd'))return null;
 const g=ln.parentNode,i=+g.dataset.shift,a=WK_SH[i],lr=ln.getBoundingClientRect(),hh=lr.height/(+g.style.getPropertyValue('--wkhs')||8),t=a+(e.clientY-lr.top)/hh;
 const over=(x,f,u)=>+x.dataset.from<u-1e-6&&+x.dataset.to>f+1e-6;
 if([...ln.querySelectorAll(':scope>.sp-wkhscan')].some(x=>over(x,t,t+1e-3)))return null;
 const s=Math.max(wkHandsMin(i),Math.min(a+7,Math.floor(t/WK_Q+1e-9)*WK_Q));let left=4;
 for(const b of ln.querySelectorAll(':scope>.sp-wkhb'))if(over(b,s,s+1))left=Math.max(left,Math.round(b.getBoundingClientRect().right-lr.left)+8);
 return lr.width-4-left<64?null:{ln,z:ln.dataset.lane,i,a,s,left}}
/* The ghost: made when the pointer first needs it, moved by quarter hours, gone when it leaves */
function wkGhostShow(sp){if(!sp){if(wkHGhostEl){wkHGhostEl.remove();wkHGhostEl=null}return}
 if(!wkHGhostEl||wkHGhostEl.parentNode!==sp.ln){if(wkHGhostEl)wkHGhostEl.remove();wkHGhostEl=document.createElement('div');wkHGhostEl.className='sp-wkhghost';wkHGhostEl.setAttribute('aria-hidden','true');
  wkHGhostEl.innerHTML='<span class="sp-wkhgw">'+WK_PLUS+'<span>New job</span></span><span class="sp-wkhgt"></span>';sp.ln.appendChild(wkHGhostEl)}
 const v=wkHR(sp.s-sp.a),l=sp.left+'px',c=wkClock(sp.s),tx=wkHGhostEl.lastChild;if(wkHGhostEl.style.getPropertyValue('--a')!==v)wkHGhostEl.style.setProperty('--a',v);if(wkHGhostEl.style.left!==l)wkHGhostEl.style.left=l;if(tx.textContent!==c)tx.textContent=c}
/* What she drags: her job by its block's key (j1:0), her scan by its band's (ms:s1) */
const wkHandsOf=h=>{const kind=h.dataset.hgrab,key=kind==='scan'?h.dataset.scan:h.dataset.wk;return {kind,key,id:kind==='scan'?key.slice(3):key.split(':')[0]}};
const wkHandsItem=d=>{const m=wkMineOf(wk,wk.mine);return m&&(m.add||[]).find(x=>x.id===d.id)||null};
const wkHandsEl=d=>root.querySelector('#sp-wkdiary .sp-wkhgrid '+(d.kind==='scan'?'.sp-wkhscan[data-scan="'+d.key+'"]':'.sp-wkhb[data-wk="'+d.key+'"]'));
function wkHandsPut(d,s){const it=wkHandsItem(d);if(!it)return;if(d.kind==='scan')it.from=s;else if(Number.isFinite(s))it.at=s;else delete it.at}
/* Draws again and lets what changed place travel there: what she holds and its people quickly, the rest as the page's moves do
   (the level movement's 520 ms and curve). mode: drag (it stays lifted), drop (it settles), back (Escape), step (Alt and an arrow) */
const WK_HSEL='.sp-wkhb[data-wk],.sp-wkhscan,.sp-wkhp[data-for]';
const wkHandsKey=e=>e.classList.contains('sp-wkhp')?'p:'+e.dataset.for:e.classList.contains('sp-wkhscan')?'s:'+(e.dataset.scan||'new'):'b:'+e.dataset.wk;
function wkHandsFlip(update,d,mode){const g0=root.querySelector('#sp-wkdiary .sp-wkhgrid'),e0=g0&&wkHandsEl(d),sh0=e0?getComputedStyle(e0).boxShadow:'none';
 const old=new Map(g0?[...g0.querySelectorAll(WK_HSEL)].map(e=>[wkHandsKey(e),e.getBoundingClientRect()]):[]);
 update();const g=root.querySelector('#sp-wkdiary .sp-wkhgrid'),el=g&&wkHandsEl(d);if(el&&mode==='drag')el.classList.add('sp-wkhlift');if(!g||wkReduced())return;
 const mine=(d.kind==='scan'?'s:':'b:')+d.key,ppl='p:'+d.key;
 for(const e of g.querySelectorAll(WK_HSEL)){const k=wkHandsKey(e),a=old.get(k);if(!a)continue;const b=e.getBoundingClientRect();
  if(k===mine){const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2,f0={transform:'translate('+dx+'px,'+dy+'px)'},f1={transform:'none'};
   if(mode==='drop'||mode==='back'){f0.scale='1.02';f1.scale='1';f0.boxShadow=sh0;f1.boxShadow=getComputedStyle(e).boxShadow}
   e.animate([f0,f1],{duration:mode==='drag'?110:mode==='step'?160:220,easing:'cubic-bezier(.2,.8,.2,1)'});continue}
  if(Math.abs(a.left-b.left)<.5&&Math.abs(a.top-b.top)<.5&&Math.abs(a.width-b.width)<.5&&Math.abs(a.height-b.height)<.5)continue;
  const quick=k===ppl&&mode!=='back';
  e.animate([{transform:'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px)',width:a.width+'px',height:a.height+'px'},{transform:'none',width:b.width+'px',height:b.height+'px'}],{duration:quick?110:520,easing:quick?'cubic-bezier(.2,.8,.2,1)':LVL_EASE})}}
/* Only the grid is drawn again while she drags; the rest of the row follows when she lets go */
function wkHandsGrid(d){const g=root.querySelector('#sp-wkdiary .sp-wkhgrid');if(!g)return;const box=document.createElement('div');box.innerHTML=wkHGrid(wkNow(),d.i);if(box.firstElementChild)g.replaceWith(box.firstElementChild)}
/* A drag starts once the pointer has moved more than 4 px with the button down */
function wkHandsBegin(d){const it=wkHandsItem(d),el=wkHandsEl(d);if(!it||!el||wkNew)return false;const g=el.closest('.sp-wkhgrid'),ln=el.parentNode,lr=ln.getBoundingClientRect(),hh=lr.height/(+g.style.getPropertyValue('--wkhs')||8);
 d.i=+g.dataset.shift;d.z=ln.dataset.lane;d.from0=+el.dataset.from;d.s=d.from0;d.off=WK_SH[d.i]+(d.y0-lr.top)/hh-d.from0;d.orig=d.kind==='scan'?it.from:it.at;
 d.froms=d.kind==='scan'?wkScanFroms(it.lane,it.i,it.id):null;d.snap=wkSnap();d.live=true;
 if(wk.open)wkCloseDetail(false,true);wkGhostShow(null);try{root.setPointerCapture(d.pid)}catch(x){}
 root.classList.add('sp-wkhgrab');const e2=wkHandsEl(d);if(e2)e2.classList.add('sp-wkhlift');return true}
/* While she drags: the start under the pointer, by quarter hours or by the starts a scan allows; the plan answers at once */
function wkHandsMove(d,e){if(!d.live){if(Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<=4)return;if(!wkHandsBegin(d)){wkHDrag=null;return}}
 e.preventDefault();const g=root.querySelector('#sp-wkdiary .sp-wkhgrid[data-shift="'+d.i+'"]'),ln=g&&g.querySelector(':scope>.sp-wkhlane[data-lane="'+d.z+'"]');if(!ln)return;
 const lr=ln.getBoundingClientRect(),hh=lr.height/(+g.style.getPropertyValue('--wkhs')||8),t=WK_SH[d.i]+(e.clientY-lr.top)/hh-d.off;
 const s=d.kind==='scan'?wkHandsNear(d.froms,t):Math.max(wkHandsMin(d.i),Math.min(WK_SH[d.i]+8-WK_Q,Math.round(t/WK_Q)*WK_Q));
 if(s===null||Math.abs(s-d.s)<1e-9)return;d.s=s;wkHandsPut(d,s);wkHandsFlip(()=>wkHandsGrid(d),d,'drag')}
/* Let go: it is kept, and the bar says where it went, with Undo. Let go where it was: nothing changed. */
function wkHandsDrop(d){wkHDrag=null;wkHSwallow=performance.now()+400;root.classList.remove('sp-wkhgrab');
 if(Math.abs(d.s-d.from0)<1e-9)wkHandsPut(d,d.orig);
 else wkAnnounceUndo('Moved to '+wkClock(d.s)+'.'+wkESay(wkEW(d.snap),wk,[d.i]),d.snap,(d.kind==='scan'?'Your robot scan':'Your job')+' is back at '+wkClock(d.from0)+'.',null);
 wkHandsFlip(()=>wkUpdate(),d,'drop');if(d.kind==='job')wkHandsEl(d)?.focus({preventScroll:true})}
/* Escape, or the pointer taken away: it goes back to where it was */
function wkHandsCancel(d){wkHDrag=null;wkHSwallow=performance.now()+400;root.classList.remove('sp-wkhgrab');try{root.releasePointerCapture(d.pid)}catch(x){}
 wkHandsPut(d,d.orig);wkHandsFlip(()=>wkUpdate(),d,'back');wkSay((d.kind==='scan'?'Your robot scan':'Your job')+' is back at '+wkClock(d.from0)+'.')}
/* Alt with the up or down arrow on her focused block: a quarter hour earlier or later, or her scan's next start */
function wkHandsStep(h,dir){const d=wkHandsOf(h),it=wkHandsItem(d);if(!it)return;const g=h.closest('.sp-wkhgrid'),i=+g.dataset.shift,from=+h.dataset.from;let s;
 if(d.kind==='scan'){const f=wkScanFroms(it.lane,it.i,it.id);s=dir>0?f.find(x=>x>from+1e-9):[...f].reverse().find(x=>x<from-1e-9)}
 else{s=from+dir*WK_Q;if(s<wkHandsMin(i)-1e-9||s>WK_SH[i]+8-WK_Q+1e-9)s=undefined}
 const who=d.kind==='scan'?'Your robot scan':'Your job';if(s===undefined){wkSay(who+' cannot start '+(dir>0?'later':'earlier')+' on this shift.');return}
 const snap=wkSnap();wkHandsPut(d,s);wkAnnounceUndo('Moved to '+wkClock(s)+'.'+wkESay(wkEW(snap),wk,[i]),snap,who+' is back at '+wkClock(from)+'.',null);wkHandsFlip(()=>wkUpdate(),d,'step')}
on('pointermove',e=>{const d=wkHDrag;if(d&&e.pointerId===d.pid){wkHandsMove(d,e);return}if(e.pointerType==='touch')return;wkGhostShow(wkHandsSpot(e))});
on('pointerout',e=>{if(wkHGhostEl&&!(e.relatedTarget&&wkHGhostEl.parentNode&&wkHGhostEl.parentNode.contains(e.relatedTarget)))wkGhostShow(null)});
on('pointerdown',e=>{wkHPress=null;if(!wk||!wk.hours||wk.sent||e.pointerType==='mouse'&&e.button!==0)return;
 const h=e.target.closest&&e.target.closest('#sp-wkdiary .sp-wkhgrid [data-hgrab]');
 if(h){if(!wkNew&&!wkHDrag)wkHDrag={...wkHandsOf(h),pid:e.pointerId,x0:e.clientX,y0:e.clientY,live:false};return}
 const sp=wkHandsSpot(e);if(sp){wkHPress={z:sp.z,s:sp.s};if(e.pointerType!=='mouse')wkGhostShow(sp)}});
on('pointerup',e=>{const d=wkHDrag;if(!d||e.pointerId!==d.pid)return;if(d.live)wkHandsDrop(d);else wkHDrag=null});
on('pointercancel',e=>{const d=wkHDrag;if(!d||e.pointerId!==d.pid)return;if(d.live)wkHandsCancel(d);else wkHDrag=null});
on('lostpointercapture',e=>{const d=wkHDrag;if(d&&d.live&&e.pointerId===d.pid&&e.target===root)wkHandsCancel(d)});
/* A press: the lane's button opens the form at the first free quarter hour; her band, without a drag, opens its popover; an empty
   place where the ghost is, the form with that start */
on('click',e=>{if(!wk||wk.sent||!wk.hours)return;const t=e.target;if(!t.closest)return;const b=t.closest('#sp-wkdiary .sp-wkhadd');
 if(b){e.stopPropagation();wkGhostShow(null);const i=+b.dataset.hrow;wkNewStart(b.dataset.hadd,i,b,wkHandsFirst(b.closest('.sp-wkhlane'),i));return}
 const band=t.closest('#sp-wkdiary .sp-wkhscan[data-hgrab]');if(band){e.stopPropagation();wkOpenDetail(band.dataset.scan,band);return}
 const p=wkHPress;wkHPress=null;if(!p)return;const sp=wkHandsSpot(e);if(!sp||sp.z!==p.z)return;e.stopPropagation();wkGhostShow(null);wkNewStart(sp.z,sp.i,null,sp.s)});
/* Step 34: after sending, a press on a scan's band in the hours opens the scan's popover, as a press on its line above the hours
   does, and a second press closes it. The line comes into view first, because the popover stands beside it */
on('click',e=>{if(!wk||!wk.sent||!wk.hours)return;const t=e.target,band=t.closest&&t.closest('#sp-wkdiary .sp-wkhgrid .sp-wkhscan[data-wkal][data-scan]');if(!band||!root.contains(band))return;
 e.stopPropagation();pause();const key=band.dataset.scan,d=$('wkdetail'),j=root.querySelector('#sp-wkdiary [data-wk="'+key+'"]');if(!j)return;
 if(wk.open===key&&d&&d.open&&!d.classList.contains('sp-wkclosing')){wkCloseDetail(false);return}wkBring(j,()=>wkOpenDetail(key,j))});
/* The click that ends a drag is not a press; Escape during a drag puts it back; Alt with an arrow moves her focused block */
addEventListener('click',e=>{if(wkHSwallow&&performance.now()<wkHSwallow&&e.detail>0){wkHSwallow=0;e.stopImmediatePropagation();e.preventDefault()}},true);
addEventListener('keydown',e=>{if(!root||!root.isConnected||!wk)return;
 if(e.key==='Escape'&&wkHDrag&&wkHDrag.live){e.preventDefault();e.stopImmediatePropagation();wkHandsCancel(wkHDrag);return}
 if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.key!=='ArrowUp'&&e.key!=='ArrowDown'||wk.sent||!wk.hours||wkHDrag)return;
 const a=document.activeElement,h=a&&a.closest&&a.closest('#sp-wkdiary .sp-wkhgrid [data-hgrab]');if(!h)return;e.preventDefault();e.stopImmediatePropagation();wkHandsStep(h,e.key==='ArrowDown'?1:-1)},true);
/* ---- Step 30's part ends here ---- */
/* The running shift's row is drawn by the hour; every other row, measuring and the levels stay as they were */
const wkHOn=(R,i,free)=>!!(wk&&wk.hours&&!free&&!wkCtx&&i<9&&i===wkClockRow(R.t));
function wkHRow(R,i,off){const t=WK_SH[i],mh=wkRowH(R,i),open=wk.ho.has(i),band=wkBand(R,i,{live:true,fut:false,open});
 const cols=[2,3,4,5].map(c=>'<div class="pl-col" style="grid-column:'+c+'"></div>').join('');
 return '<div class="pl-grid sp-wkrow sp-wkhrow'+(i&&t%24===6?' sp-wkday':'')+' sp-wklive'+(open?' sp-wkopen':'')+'" data-shift="'+i+'"'+(off?' hidden':'')+' data-wkvt style="--vt:wk-row-'+i+(mh?';min-height:'+mh+'px':'')+'">'+cols+band+wkHCells(R,i)+wkHGrid(R,i)+'</div>'}
/* What has no hours stays in its cells, as in the row of cards: the scans' strips, the notes, desk work, the people's sentence */
function wkHCells(R,i){const P=R.P,sh=wk.show,di=WK_NIGHTS.indexOf(i),cell=(c,h)=>'<div class="sp-wkcell sp-wkhnote" style="grid-column:'+c+'">'+h+'</div>';
 const scans=z=>[...(di>=0&&sh.scans?[[wkScanInfo(R,di,z).w[0],wkScanLine(R,di,z)]]:[]),...(sh.scans?P.my.scans.filter(c=>c.i===i&&c.lane===z).map(c=>[c.from,wkMyScanLine(R,c)]):[]),
  ...(wkNew&&!R.sent&&wkNew.kind==='scan'&&wkNew.lane===z&&wkNew.i===i&&wkNew.from===null?[[WK_SH[i],wkNewCard()]]:[])].sort((x,y)=>x[0]-y[0]).map(x=>x[1]).join('');
 let f=scans('fwd'),b=scans('back'),d='';
 if(R.sent&&R.book&&R.book.on&&i===R.book.shift)f+=wkDesk(R,'book','Book 1 move in the WMS: '+wkLoc(R.book.where),'Desk work, no driver. The scan saw the pallet there',R.book.done);
 if(R.sent&&R.correct&&i===6){const w=R.correct.where;f+=wkDesk(R,'correct','Correct the WMS for '+(w.length>1?w.length+' locations':wkLoc(w[0])),(w.length>1?wkAnd(w)+'. ':'')+'Desk work, no driver. The driver has looked',R.correct.done)}
 if(sh.reslot)b+=P.waves.flatMap(w=>w.parts.filter(x=>x.i===i).map(x=>'<span class="mark m-plan" data-wkvt style="--vt:wk-free-'+w.id+'-'+i+'"><i aria-hidden="true"></i>'+(x.n-(R.sent&&R.st[w.id+':'+w.parts.indexOf(x)]?.passed||0))+' locations come free</span>')).join('');
 if(i===6&&sh.inbound&&!(R.planAns.dock==='lend')&&P.V.wait)d+='<span class="mark m-plan" data-wkvt style="--vt:wk-late"><i aria-hidden="true"></i>The '+P.V.wait+' trailers that waited come in</span>';
 return cell(2,f)+cell(3,b)+cell(4,d)+cell(5,wkPeople(R,i))}
/* Blocks that share hours in a lane stand side by side at equal widths, as overlapping appointments do in a calendar. A block is
   at least an hour tall on the page, so that is what counts as sharing */
function wkHCols(list){const L=list.slice().sort((x,y)=>x.from-y.from||(y.to-y.from)-(x.to-x.from));let g=[],end=-Infinity;
 const done=()=>{const n=Math.max(1,...g.map(x=>x.c+1));for(const x of g)x.n=n;g=[]};
 for(const x of L){const v=Math.max(x.to,x.from+1);if(g.length&&x.from>=end-WK_EPS)done();const used=g.filter(y=>y.v>x.from+WK_EPS).map(y=>y.c);let c=0;while(used.includes(c))c++;x.c=c;x.v=v;g.push(x);end=Math.max(end,v)}
 if(g.length)done();return L}
const wkHOver=h=>h<1-WK_EPS?Math.round(h*60)+' min':wkH(h);
const wkHData=it=>' data-from="'+wkHR(it.from)+'" data-to="'+wkHR(it.to)+'" data-basis="'+it.basis+'" data-fixed="'+it.fixed+'"';
/* A block is its card, the same button with the same key: its hours under the title, then what moved it or what it runs over */
function wkHBlock(html,it,a){const end=WK_SH[it.shift]+8,o=it.conflicts.find(c=>c.kind==='overrun');
 const lines='<span class="sp-wkhhrs">'+wkClock(it.from)+' to '+wkClock(it.to)+(it.more?', '+wkPl(it.more,'driver','drivers'):'')+'</span>'
  +(it.moved?'<span class="sp-wkhwhy">Starts '+wkClock(it.from)+', '+(it.moved.kind==='scan'?'after the scan':it.moved.kind==='free'?'when drivers are free':'after what it waits for')+'.</span>':'')+(it.more?'<span class="sp-wkhwhy">'+wkPl(it.more,'driver','drivers')+', to end by the handover.</span>':'')
  +it.stops.map(s=>'<span class="sp-wkhwhy">Stands still '+wkClock(s.from)+' to '+wkClock(s.to)+', for the scan.</span>').join('')
  +(o?'<span class="sp-wkhover">Runs '+wkHOver(o.hours)+' past the handover.</span>':'')+wkAliveWords(it);
 const stops=it.stops.map(s=>'<span class="sp-wkhstop" aria-hidden="true" style="--s:'+wkHR(s.from-it.from)+';--e:'+wkHR(s.to-s.from)+'"></span>').join('');
 return html.replace(/^<(button|div) ([^>]*?)class="pl-task/,'<$1 $2class="pl-task sp-wkhb').replace(' data-wkvt style="',wkHData(it)+wkAliveAttrs(it)+wkHandsAttrs(it)+' data-wkvt style="--a:'+wkHR(it.from-a)+';--d:'+wkHR(it.to-it.from)+';--c:'+it.c+';--n:'+it.n+';')
  .replace('</b>','</b><span class="sp-wkhrest">'+lines).replace(/<\/(button|div)>$/,'</span>'+stops+'</$1>').replace(' sp-wkhb',' sp-wkhb'+(o?' sp-wkhrun':'')+wkAliveLook(it))}
/* The hour grid: eight hours, each the same height, the hours written where the shift's time is; blocks over their hours in their
   lanes, the scans that keep trucks out as hatched bands, the drivers in the people's lane, the hours gone hatched, the line */
function wkHGrid(R,i){wkHRun=R;const P=R.P,sh=wk.show,a=WK_SH[i],n=wkHN(i,R.t),add=wkNew&&!R.sent&&wkNew.i===i&&(wkNew.kind==='job'||wkNew.from!==null)?wkTimes(wkNewIn(wkNew)):null;
 /* While she adds a job or a scan, the jobs stand at the windows they would have with it in, as its form's list says */
 let S=wkTimes(R).shifts[i];if(add)S={...S,items:S.items.map(x=>{const y=add.byKey[x.key];return y&&y.shift===x.shift?y:x})};
 const shown=it=>{if(it.key==='kept')return true;if(it.key==='recv')return sh.inbound;if(it.key==='last5'||it.key==='pass')return sh.reslot;const p=P.byId[it.key.split(':')[0]];
  return !!p&&(p.kind==='own'?sh.mine:p.kind==='check'?sh.disc:p.kind==='move'?sh.reslot:sh.inbound)};
 const card=it=>{const [id,k]=it.key.split(':');return it.key==='recv'?wkRecv(R):it.key==='kept'?wkKept(R):it.key==='last5'?wkLast5(R):it.key==='pass'?wkPassed(R):wkBlock(R,P.byId[id],+k)};
 const jobs=S.items.filter(it=>(it.kind==='job'||it.kind==='own')&&it.card&&shown(it)).map(it=>({...it,html:card(it)}));
 const bands=S.items.filter(it=>it.closes&&sh.scans).map(it=>({...it}));
 /* What she is adding shows as its block, dashed, at the window it would have */
 if(add){const N=add.byKey[wkNew.kind==='job'?'new:0':'ms:new'];
  if(N&&wkNew.kind==='job')jobs.push({...N,html:wkNewCard(),isNew:true});else if(N)bands.push({...N,isNew:true})}
 const ppl=[...jobs.filter(it=>it.takes.drivers>0),...(P.lend&&sh.inbound?S.items.filter(it=>it.key.startsWith('lend:')&&it.takes.drivers>0):[])].map(it=>({...it}));
 wkHCols(ppl);
 const pos=it=>'--a:'+wkHR(it.from-a)+';--d:'+wkHR(it.to-it.from);
 const band=it=>'<div class="sp-wkhscan'+(it.isNew?' sp-wkhnew':'')+wkAliveLook(it)+'"'+(it.isNew?' data-wk="new"':' data-scan="'+it.key+'"')+wkHData(it)+wkAliveAttrs(it)+wkHandsAttrs(it)+' style="'+pos(it)+'"><span>Robot scan, '+wkClock(it.from)+' to '+wkClock(it.to)+'. Trucks keep out.</span></div>';
 const lane=(z,c)=>{const J=wkHCols(jobs.filter(it=>it.lane===z));return '<div class="sp-wkhlane" style="grid-column:'+c+'" data-lane="'+z+'">'+bands.filter(it=>it.lane===z).map(band).join('')+J.map(it=>wkHBlock(it.html,it,a)).join('')+wkHandsLane(R,i,z)+'</div>'};
 const pBlock=it=>'<div class="sp-wkhp'+(it.isNew?' sp-wkhnew':'')+'" data-for="'+(it.isNew?'new':it.key)+'"'+wkHData(it)+' style="'+pos(it)+';--c:'+it.c+';--n:'+it.n+'">'+(it.takes.drivers===1?'1 driver':it.takes.drivers+' drivers')+'</div>';
 const hrs=Math.max(8,Math.ceil(Math.max(a+8,...S.items.map(x=>x.to))-a-WK_EPS));
 const labels=Array.from({length:hrs},(x,k)=>'<span class="sp-wkhl'+(Math.abs(k-n)<.48?' sp-wkhoff':'')+'" style="--k:'+k+'">'+wkClock(a+k)+'</span>').join('');
 return '<div class="sp-wkhgrid" data-shift="'+i+'" style="--wkn:'+wkHR(n)+';--wkhs:'+hrs+'"><div class="sp-wkhtimes" aria-hidden="true">'+labels+'</div><div class="sp-wkhgone" aria-hidden="true"></div>'
  +(hrs>8?'<div class="sp-wkhend" aria-hidden="true"></div>':'')+lane('fwd',2)+lane('back',3)+lane('dock',4)+'<div class="sp-wkhlane sp-wkhppl" style="grid-column:5" data-lane="people">'+ppl.map(pBlock).join('')+'</div>'
  +wkAliveMarks(R,i)+'<div class="sp-wkhnow" aria-hidden="true"><div class="pl-now" data-wkvt style="--vt:wk-now"><span>'+wkClock(R.t)+'</span></div></div></div>'}
/* Places the line and the hatch of the hours gone for time t, without drawing the row again: one style value and the pill's
   words, cheap enough for every frame. The drawing places them with the same numbers (wkHN). A running clock calls this on
   every tick; a jump in time redraws the plan, and the line moves to its new hour with the page's movement. */
function wkHoursTick(t,lab){const g=root&&root.querySelector('#sp-wkdiary .sp-wkhgrid');if(!g)return;const n=wkHN(+g.dataset.shift,t),v=wkHR(n);
 if(g.style.getPropertyValue('--wkn')!==v)g.style.setProperty('--wkn',v);
 const s=g.querySelector('.sp-wkhnow .pl-now span'),c=wkClock(lab===undefined?t:lab);if(s&&s.textContent!==c)s.textContent=c;
 g.querySelectorAll('.sp-wkhl').forEach((l,k)=>l.classList.toggle('sp-wkhoff',Math.abs(k-n)<.48));wkAliveTick(g,t)}
/* The job's popover gains one line near its top: how its window was reached, and the window */
function wkHPop(h){if(!wk||!wk.hours||!wk.open||wk.open==='new')return h;const it=wkTimes(wkNow()).byKey[wk.open];if(!it||it.card===false)return h;
 const k=h.indexOf('<div class="sp-wkptitle">'),e=k<0?-1:h.indexOf('</div>',k);if(e<0)return h;
 return h.slice(0,e+6)+'<p class="sp-wkpline sp-wkhpop">'+(it.basis==='scheduled'?'Scheduled ':'Estimated ')+wkClock(it.from)+' to '+wkClock(it.to)+wkEWhy(it)+'</p>'+h.slice(e+6)}
/* What a new scan moves, for the first lines of the form's "What it changes": each job whose start, or end, it puts later */
function wkHMoves(R,R1,line){const A=wkTimes(R),B=wkTimes(R1),out=[];
 for(const x of A.items){if(x.fixed||!x.card||x.key.indexOf(':')<0)continue;const y=B.byKey[x.key],[id,k]=x.key.split(':'),p=R.P.byId[id];if(!y||y.shift!==x.shift||!p)continue;const nm=wkTitle(R.P,p,+k);
  if(y.from>x.from+WK_EPS)out.push(line(nm,'starts '+wkClock(y.from)+', '+wkH(y.from-x.from)+' later',false,true));
  else if(y.to>x.to+WK_EPS)out.push(line(nm,'ends '+wkClock(y.to)+', '+wkH(y.to-x.to)+' later',false,true))}
 return out}
function wkRow(R,i,free,off){if(wkHOn(R,i,free))return wkHRow(R,i,off);const t=i<9?WK_SH[i]:WK_END,cr=wkClockRow(R.t),live=i===cr,done=!live&&R.sent&&t<R.t-WK_EPS,fut=!live&&!done,mh=free?0:wkRowH(R,i),h=mh?';min-height:'+mh+'px':'';
 const open=!fut&&!free&&wk.ho.has(i),band=wkBand(R,i,{live,fut,open});
 /* Step 14, part 4: what is finished sits above the time line. It stays above the scans until their results are in, then steps
    below them with a short slide, the jobs of the shift still under it. Its pill shows the hour only; the day is in the bar. */
 const di=WK_NIGHTS.indexOf(i),strip=di>=0&&wk.show.scans,res=strip?(R.sent&&R.night?R.night(di).results:R.P.nights[di].results):null,below=live&&strip&&R.sent&&R.t>=res-WK_EPS;
 const hold=below&&wkPlayNow&&wkPlayNow.from<res-WK_EPS&&wkPlayNow.to>wkPlayNow.from+WK_EPS;
 const now=live?'<div class="sp-wknowbox'+(below?hold?' sp-wkhold':' sp-wkbelow':'')+'" aria-hidden="true"><div class="pl-now" data-wkvt style="--vt:wk-now"><span>'+wkClock(R.t)+'</span></div></div>':'';
 const cols='<div class="pl-col" style="grid-column:2"></div><div class="pl-col" style="grid-column:3"></div><div class="pl-col" style="grid-column:4"></div><div class="pl-col" style="grid-column:5"></div>';
 const cls='pl-grid sp-wkrow'+(i&&t%24===6?' sp-wkday':'')+(live?' sp-wklive':done?' sp-wkdone':' sp-wkfut')+(open?' sp-wkopen':'')+(strip||i<9&&wkMyStrip(R,i)?' sp-wkscanrow':'');
 if(i===9)return '<div class="'+cls+' sp-wkend" data-shift="9"'+(off?' hidden':'')+' data-wkvt style="--vt:wk-row-9'+h+'">'+cols+band+now+'<div class="pl-due">Monday 06:00. The weekly peak starts and the audit is due.'+(u=>u!=='Nothing'?' <b>Left undone: '+u+'.</b>':'')(wkUndoneParts(R.P).big)+'</div></div>';
 return '<div class="'+cls+'" data-shift="'+i+'"'+(off?' hidden':'')+' data-wkvt style="--vt:wk-row-'+i+h+'">'+cols+band+now+wkCells(R,i)+'</div>'}
let wkRunCache=null;
/* The run at an earlier boundary, for a handover drawn as it was then */
function wkRunAt(t){const W=wkCtx||wk,key=wkRunKey(W);if(!wkRunCache||wkRunCache.key!==key)wkRunCache={key,m:new Map()};if(!wkRunCache.m.has(t))wkRunCache.m.set(t,wkRun(W,t));return wkRunCache.m.get(t)}
const wkRunKey=W=>JSON.stringify([W.opt,W.V,W.ans,W.ev,W.rule,!!W.sent,wkHandOf(W),wkRemOf(W),wkAddOf(W)]);
function wkTops(R,bare){const G=WK_GIVEN,P=R.P,top=(name,meta,m)=>'<div class="pl-top"><strong>'+name+'</strong><span class="meta">'+meta+'</span>'+(m||'')+'</div>',nd=P.waves.reduce((a,w)=>a+w.n,0);
 let f=!P.fwd?G.fwd+' disputed, not checked this weekend':G.fwd+' locations to check',b=P.back?G.back+' locations to check':G.back+' left for after Monday',d=G.short+' short on Saturday night';
 if(R.sent){if(!P.inb)f=(P.fwd?R.fwdChecked+' of '+G.fwd+' checked, ':'')+R.moved+' of '+nd+' moved';if(P.back)b=(R.checked-R.fwdChecked-(R.correct&&R.correct.done?R.correct.where.length:0))+' of '+G.back+' checked or cleared';
  if(R.dock){const s=R.dock.state,lent=s.startsWith('lent'),T=R.t;
   d=T>=WK_SH[7]-WK_EPS||lent&&T>=WK_SH[6]-WK_EPS?'All '+G.trailers+' in':T>=WK_SH[6]-WK_EPS?(G.trailers-P.V.wait)+' of '+G.trailers+' in, '+P.V.wait+' to come':!lent&&T>=WK_PL.slot-WK_EPS?'Receiving since '+wkClock(WK_PL.slot)+', '+G.short+' short':WK_PL.six+' of '+G.trailers+' at the gate, '+(lent?G.short+' lent':G.short+' short')}
  else if(R.A.dock==='lend')d=G.short+' drivers lent for Saturday night'}
 return '<div class="pl-tops sp-wktops"'+(!bare&&wk.topsH?' style="min-height:'+wk.topsH+'px"':'')+'><div></div>'+top('Forward pick',nd?nd+' destinations for the re-slot':'No re-slot in this plan',wkMark('m-new',f))+top('Back aisles',nd?nd+' pallets move out':'No pallets move out',wkMark('m-new',b))
  +top('Dock',G.trailers+' trailers on Saturday',wkMark('m-bad',d)+(P.inb?wkMark('m-bad','No space freed for the trailers'):''))+top('People',G.weekday+' drivers a shift, '+P.V.crew+' at the weekend')+'</div>'}
/* Step 15: the rows run to the chosen end; a row is shown when its shift starts before it. Before the deadline one quiet line
   closes the plan under the last row. Measuring draws every row. */
function wkDiary(R,free){if(!free){const g=wkLv();if(g)return wkLvDiary(R,g)}const end=free?WK_END:wkEndOf(R.t);
 return '<div class="sp-wksheet">'+wkTops(R)+[0,1,2,3,4,5,6,7,8,9].map(i=>wkRow(R,i,free,!wkShows(i,end))).join('')
  +(end<WK_END-WK_EPS?'<div class="sp-wkgoes" data-wkvt style="--vt:wk-goes"><p>The plan goes on to '+wkAt(WK_END)+'.</p>'+btn('wkrangeall','Show to the deadline','btn sm')+'</div>':'')+'</div>'}
/* The calendars as a row in the plan, where the page's menu has no room for them */
const wkCalRow=()=>{const A=wkAddOf(wk),nJ=A.filter(x=>x.kind==='job').length;return '<div class="ttabs sp-calrow" role="group" aria-label="Jobs on the plan">'+[['disc','k-stock','Discrepancies',WK_GIVEN.fwd+WK_GIVEN.back],['reslot','k-disp','Re-slot',WK_GIVEN.pallets],['inbound','sp-kin','Inbound',WK_GIVEN.trailers],['scans','k-pass','Robot scans',3+A.filter(x=>x.kind==='scan').length],...(nJ?[['mine','k-own','Your jobs',nJ]]:[]),['queue','k-shift','WMS queue','']].map(([k,g,lab,n])=>'<button type="button" data-act="wkcal" data-wkcal="'+k+'" aria-pressed="'+wk.show[k]+'"><i class="kind '+g+'" aria-hidden="true"></i>'+lab+(n!==''?' <span class="sp-n">'+n+'</span>':'')+'</button>').join('')+'</div>'};
/* The line under the bar. Before sending, the plan; after, what is true now: driver hours against Friday's plan, what the WMS
   has of Monday's saving and what it comes to when the open moves land, and the locations free. A move counts only when the
   WMS has it. */
/* Step 10. Four figures replace the line: driver hours, saved on Monday, locations free for inbound and what is left undone by
   Monday, each a number with a caption, from the same parts as the line had, before and after sending. A second clause sits
   under the caption. The ages are a quiet note of two lines at the right. wkFigs gives the same four in short form, for the slim
   line. */
function wkFigs(R){const P=R.P,G=WK_GIVEN,V=P.V,U=wkUndoneParts(P),f=[];
 if(!R.sent){const all=P.freeSteps.find(x=>x.n===G.pallets&&x.t<=WK_END),bf=wkBefore(P);
  f.push(['hours',wk1(P.hours)+' h','Driver hours','','driver hours',wkQual(P)],['saved',wkH(P.saved),'Saved on Monday','','saved']);
  f.push(all&&all.t>WK_SH[5]?['free',bf+' of '+G.pallets,WK_LOCS+'free before the trailers come',(G.pallets-bf)+' only after','free']:all?['free',G.pallets+' of '+G.pallets,WK_LOCS+'free for inbound, by '+wkAt(all.t),'','free']
   :P.moved?['free',P.moved+' of '+G.pallets,WK_LOCS+'free for inbound, by '+(x=>x?wkAt(x.t):'Monday 06:00')(P.freeSteps.find(x=>x.n===P.moved&&x.t<=WK_END)),'','free']:['free','None',WK_LOCS+'free for inbound','','free'])}
 else{const open=G.pallets-R.moved,land=R.t>=WK_END-WK_EPS||P.inb?'':open===5&&R.s5&&R.s5.confirmed===0?wkH(G.saving)+' when the last 5 land':open===G.pallets?wkH(G.saving)+' when all '+G.pallets+' land':open===1?wkH(G.saving)+' when the last one lands':open?wkH(G.saving)+' when the other '+open+' land':'';
  f.push(['hours',wk1(R.hours)+' h','Driver hours',wk1(R.planned)+' planned on Friday','driver hours',wkQual(P)],['saved',wkH(R.saved),'Saved on Monday','In the WMS'+(land?', '+land:''),'saved','',P.saved>0?wk1(R.saved).replace(/\.0$/,'')+' of '+wkH(P.saved):wkH(R.saved)],['free',P.inb||!P.moved?'None':R.moved+' of '+G.pallets,WK_LOCS+'free for inbound','','free'])}
 f.push(['undone',U.big,'Left undone by Monday',U.rest,'undone']);return f}
function wkLine(R){if(!wkCtx){const g=wkLv();if(g)return wkLvLine(R,g)}const P=R.P,V=P.V,fig=x=>{const cap='<span class="sp-wkcapl"><span class="sp-wkcap">'+x[2]+'</span>'+(x[5]?'<span class="sp-wkcapq">'+x[5]+'</span>':'')+'</span>'+(x[3]?'<span class="sp-wkcap2">'+x[3]+'</span>':'');
  /* Step 17: what is left undone is a door to what it means, unless it is nothing */
  return x[0]==='undone'&&x[1]!=='Nothing'?'<button type="button" class="sp-wkfig sp-wkdoor" id="sp-wkudoor1" data-wkline="undone" data-act="wkundone" aria-haspopup="dialog" aria-expanded="'+(wkLKind==='u'&&!!wkLFrom&&wkLFrom.id==='sp-wkudoor1')+'" aria-controls="sp-wkulist"><strong>'+x[1]+'</strong>'+cap+wkIco('M4 6l4 4 4-4')+'</button>'
   :'<div class="sp-wkfig" data-wkline="'+x[0]+'"><strong>'+x[1]+'</strong>'+cap+'</div>'};
 let ages;
 if(!R.sent){const s=wkFreshest(V,WK_NOW),feed=(60+Math.round((WK_NOW%1)*60)-V.feed)%60;
  ages=['Last scan '+wkH(WK_NOW-s.seen)+' old, '+(feed?'WMS feed '+feed+' min old':'WMS feed just in'),P.w1age!==null?'Wave 1 rests on a scan '+wkH(P.w1age)+' old':P.w1&&P.w1.look?"Wave 1 rests on a person's look":'']}
 else{const scans=[[-1,wkScan(V,-1).seen],...[0,1,2].map(d=>[d,R.night(d).fw[0]]),...P.my.scans.filter(c=>c.lane==='fwd').map(c=>[null,c.from])].sort((x,y)=>x[1]-y[1]),last=scans.filter(x=>x[1]<=R.t+WK_EPS).at(-1),next=scans.find(x=>x[1]>R.t+WK_EPS),feed=Math.round((R.t-wkLastFeed(V,R.t))*60);
  ages=['Forward pick last scanned '+wkHours0(R.t-last[1])+' ago',(next?'Next at '+(next[1]-R.t<24?wkClock(next[1]):wkAt(next[1]))+', WMS feed ':'WMS feed ')+(feed?feed+' min old':'just in')]}
 return '<div class="sp-wkfigs">'+(wkCtx?wkFigs(R):wkTiles(R)).map(fig).join('')+'</div><p class="sp-wkages" data-wkline="ages">'+ages.filter(Boolean).map(x=>'<span>'+x+'</span>').join('')+'</p>'}
/* Step 10. The plan line: the state as a chip, the option's name and the questions as an amber chip, then the plan's buttons */
const wkChip=W=>W.sent?'<span class="sp-wkchip sp-wksent"><i aria-hidden="true"></i>Sent '+wkAt(W.sent.at)+'</span>':'<span class="sp-wkchip sp-wkdraft"><i aria-hidden="true"></i>Draft</span>';
function wkAsks(R,short){const W=wkCtx||wk,qs=wkQuestions(R).filter(q=>q.holder),by=h=>qs.filter(q=>q.holder===h).length,n=qs.length;if(!n)return '';
 if(short||!W.sent)return wkPl(n,'question','questions')+(short?'':' for you');
 return [['sup','with the supervisor on shift'],['sm','with the site manager']].filter(([h])=>by(h)).map(([h,w],k)=>by(h)+(k&&by('sup')?'':by(h)===1?' question':' questions')+' '+w).join(', ')+(qs.some(q=>q.holder==='sup'&&q.sm)?', 1 of them also with the site manager':'')}
/* The clock: after sending, Back, Next and a list of moments, by the site time. The moments are every shift start and every
   time scan results arrive, the driver's report at 22:04 and the time an open answer is due. */
function wkMoments(W=wk){const V=W.V,m=new Map(),add=(t,w)=>{if(t>=WK_NOW-WK_EPS&&t<=WK_END+WK_EPS&&!m.has(Math.round(t*600)))m.set(Math.round(t*600),{t,w})};
 add(WK_NOW,'sent');for(let i=1;i<9;i++)add(WK_SH[i],'shift starts');for(const d of [0,1,2])add(d===1?wkSatMoved(V).results:wkScan(V,d).results,'scan results');add(WK_END,'the plan ends');
 const end=wkRun(W,WK_END);
 for(const c of end.P.my.scans)add(c.results,'scan results');
 if(end.last5&&!W.ev.some(e=>['put','cant'].includes(e.k)&&e.at<WK_PL.report-WK_EPS))add(WK_PL.report,"a driver's report");
 for(const e of W.ev)if(e.k==='put')add(wkNextFeed(V,e.at),'WMS feed');
 for(const q of Object.values(end.Q))if(['dock2','pal','f03'].includes(q.kind)){const A=wkRun(W,q.until-1e-4).A;if(!A[q.id])add(q.until,q.kind==='dock2'?'dock answer due':q.kind==='pal'?'pallet answer due':'F-03 answer due')}
 return [...m.values()].sort((a,b)=>a.t-b.t)}
/* Step 10. The slim line that stays in view. In the draft it slides down from the top once the four figures have left the
   screen: the state, the option, the four figures in short, the questions, Compare options and Send to the floor. After sending
   it is the clock, pinned at all times: the state, the site time, Back, Next and the list of moments; once the figures have
   left the screen the hours saved so far and the questions slide into its right side. Under it, the four lane names, while
   table rows are under the line (wkSlimSync). */
function wkClockHTML(){const W=wk,R=wkNow(),g=wkLv(),lanes=g?'<div class="sp-wklanesrow" aria-hidden="true"><div class="sp-wklanesin" style="grid-template-columns:84px '+(g==='aisle'?'minmax(0,1fr) minmax(0,3fr)':'repeat(5,minmax(0,1fr))')+'"><div></div>'+wkLvLanes(g).map(x=>'<div>'+x+'</div>').join('')+'</div></div>'
 :'<div class="sp-wklanesrow" aria-hidden="true"><div class="sp-wklanesin"><div></div><div>Forward pick</div><div>Back aisles</div><div>Dock</div><div>People</div></div></div>';
 /* Step 16: the pinned line slides down once the card has left the screen, before and after sending: the status chip, after
    sending the site time, the plan's name as the picker, and the figures in view in their short form */
 return '<div class="sp-wkslimbar">'+wkChip(W)+(W.sent?'<strong class="sp-wktime">'+wkAt(W.clock)+'</strong>':'')+(g==='network'?'':wkPlanCtl(2))+'<span class="sp-wkslimfigs">'+(g?wkLvTiles(R,g):wkTiles(R)).map(x=>x[0]==='undone'&&x[1]!=='Nothing'?'<button type="button" class="sp-wkslimdoor" id="sp-wkudoor2" data-act="wkundone" aria-haspopup="dialog" aria-expanded="'+(wkLKind==='u'&&!!wkLFrom&&wkLFrom.id==='sp-wkudoor2')+'" aria-controls="sp-wkulist"><strong>'+x[1]+'</strong> '+x[4]+wkIco('M4 6l4 4 4-4')+'</button>'
   :'<span><strong>'+(x[6]||x[1])+'</strong>'+(x[4]?' '+x[4]:'')+'</span>').join('')+'</span>'+lanes+'</div>'}
/* The four plans, in the order the scheduler knows them */
const WK_OPTS=['A','B','C','D'];
/* What this plan assumes: folded to one line. Open, the five that change the plan most lead; the rest sit behind "10 more".
   Given values are shown, assumed ones are plain fields. A sent plan keeps the values it was sent with. */
const WK_TOP5=['check','move','clear','take','limit'];
function wkAssumeF(R){const G=WK_GIVEN,V=wk.V,off=wk.sent?' disabled':'';
 const given=[['Locations on the site','40,000'],['Now','Friday 09:00'],['Pallets to move into forward pick before Monday 06:00',G.pallets],['Travel saved on Monday if all '+G.pallets+' move','14 h'],
  ['Destinations empty on the last scan',G.empty+' of '+G.pallets+' ('+G.notEmpty+' not)'],['Disputed locations in forward pick, scan against the WMS',G.fwd+', '+G.dest+' of them re-slot destinations'],['Disputed locations in the back aisles',G.back],
  ['Trailers on Saturday',G.trailers],['The dock on the Saturday 22:00 shift',G.short+' people short'],['Robots',G.robots+' scan on every 22:00 shift'],['Shifts start at','06:00, 14:00 and 22:00'],
  ['Drivers a shift on weekdays',G.weekday],['The system of record, which keeps making its own tasks','The WMS']];
 const hours=(a,b)=>{const o=[];for(let h=a;h!==(b+1)%24;h=(h+1)%24)o.push(h);return o};
 const came=k=>k==='clear'&&wk.sent&&R.P.rescan&&R.P.back.actual?'<span class="mark m-ok sp-wkcame"><i aria-hidden="true"></i>Came in: '+WK_PL.cleared+' of '+G.back+'</span>':'';
 const num=(k,label,unit,min,max,note)=>'<div class="sp-wkfield">'+(note?'<span><label for="sp-wk-'+k+'">'+label+'</label><span class="meta sp-wkanote" id="sp-wk-'+k+'-note">'+note+'</span></span>':'<label for="sp-wk-'+k+'">'+label+'</label>')+'<span class="sp-wkin"><input id="sp-wk-'+k+'" type="number" inputmode="numeric" min="'+min+'" max="'+max+'" step="1" value="'+V[k]+'" data-wkv="'+k+'"'+(note?' aria-describedby="sp-wk-'+k+'-note"':'')+off+'><span class="meta">'+unit+'</span>'+came(k)+'</span></div>';
 const sel=(k,label,opts)=>'<div class="sp-wkfield"><label for="sp-wk-'+k+'">'+label+'</label><span class="sp-wkin"><select id="sp-wk-'+k+'" data-wkv="'+k+'"'+off+'>'+opts.map(([v,t])=>'<option value="'+v+'"'+(String(V[k])===String(v)?' selected':'')+'>'+t+'</option>').join('')+'</select></span></div>';
 const hh=h=>String(h).padStart(2,'0')+':00';
 const F={check:()=>num('check','Look at one location and correct the WMS','min',1,30),move:()=>num('move','Move one pallet and book it in the WMS','min',1,60),
  clear:()=>num('clear','A rescan with fresh WMS data clears, without a person','in 10',0,10,'Used only after the site manager says a fresh scan may clear a dispute'),take:()=>num('take','Drivers the plan may take a shift from the WMS queue without asking','drivers',1,12),
  limit:()=>num('limit','A scan may be relied on for a move for up to','h',4,72),seen:()=>sel('seen','Forward pick is seen on a scan night at',hours(22,1).map(h=>[h,hh(h)])),
  results:()=>sel('results','Scan results arrive',[['end','when the scan ends'],...hours(3,8).map(h=>[h,'the next morning at '+hh(h)])]),fwdClear:()=>num('fwdClear','Forward pick kept clear of trucks while the robot scans it','h',1,3),
  backScan:()=>num('backScan','A rescan of disputed back-aisle locations takes','h',1,3),feed:()=>num('feed','The WMS feed arrives every hour at','min past',0,59),crew:()=>num('crew','Weekend crew','drivers a shift',3,25),
  truck:()=>'<div class="sp-wkfield sp-wkstate"><span>Every driver has a truck, so drivers are the limit, not forklifts</span></div>',
  codes:()=>'<div class="sp-wkfield sp-wkstate"><span>Pallet and location codes on the handheld are samples</span></div>',
  saving:()=>sel('saving',"Monday's saving grows",[['even','Evenly with pallets moved'],['all','Only once all '+G.pallets+' are moved']]),setup:()=>num('setup','Inbound on Saturday 14:00, to set up receiving','drivers',0,4),
  putaway:()=>num('putaway','Inbound on Sunday 06:00, for the put-away','drivers',0,6),wait:()=>num('wait','If the dock stays '+G.short+' short, trailers that wait until Sunday 06:00','trailers',0,G.trailers)};
 return {F,given}}
/* What happened on the floor in this replay: scripted, and said so */
function wkFacts(R){const P=R.P,re=!P.w1||!P.w1.parts.length;
 const off=[null,re?(!P.w1&&P.waves.length?'no wave 1':'no re-slot'):null,R.last5?null:'no re-slot moves on Saturday',P.rescan?null:!P.back&&(P.opt==='A'||P.opt==='B')?'the back-aisle checks are not in it':P.opt==='B'?'without the site manager\'s yes there is no rescan of the back aisles':P.opt==='A'?'Count first counts the back aisles by people':'the back-aisle checks wait for after Monday',null,R.last5?null:'no driver moves a pallet at Saturday 22:00'];
 return '<p class="meta">Scripted for the talk. The plan knows each one only when it happens. Each applies where the plan that was sent has the work.</p><ol class="sp-wkfacts">'+WK_FACTS.map((f,k)=>'<li'+(off[k]?' class="sp-wkoff"':'')+'>'+f+(off[k]?' <span class="meta">Not in this plan: '+off[k]+'.</span>':'')+'</li>').join('')+'</ol>'}
const WK_KEY='<div class="pl-key"><span class="meta">Key</span>'+wkMark('m-rule','Placed by the system')+wkMark('m-hand','Placed by you')+wkMark('m-person','Asks you')+wkMark('m-plan','Planned result')+'</div>'
 +'<div class="pl-key"><span class="meta">Once sent</span>'+wkMark('m-wait','Assigned, no report yet')+'<span class="meta">Done in three stages</span>'+wkMark('m-sent','1. Reported by a person')+wkMark('m-match','2. Confirmed by the WMS')+wkMark('m-ok','3. Seen by the next scan')+'<span class="meta">A move is real only when the WMS says so</span></div>';
function wkView(R){return '<div class="sp-wkview">'
 +'<section class="panel sp-wkline" id="sp-wkline" aria-label="The figures of what is in view" data-wkvt style="--vt:wk-line">'+wkLine(R)+'</section>'
 +'<div class="sp-wkclock sp-wkfloat" id="sp-wkclock" role="group" aria-label="The plan in short">'+wkClockHTML()+'</div>'
 +'<div id="sp-wkcalrow">'+wkCalRow()+'</div>'
 +'<div class="pl-lanes sp-wkcal" id="sp-wkdiary" role="region" aria-label="'+wkDiaryName(R.t)+'">'+wkDiary(R)+'</div>'
 +'<div class="sp-wkkey">'+WK_KEY+'</div>'
 +'<div class="sp-wkcommit" id="sp-wkcommit">'+wkBarHTML(R)+'</div>'
 +'<div class="sp-wkplans" id="sp-wkplans" role="dialog" aria-labelledby="sp-wkplansh" hidden></div>'
 +'<div class="sp-wkdrop" id="sp-wkqlist" role="dialog" aria-labelledby="sp-wkqlh" hidden></div><div class="sp-wkdrop" id="sp-wkjlist" role="dialog" aria-labelledby="sp-wkjlh" hidden></div><div class="sp-wkdrop sp-wkudrop" id="sp-wkulist" role="dialog" aria-labelledby="sp-wkulh" hidden></div>'
 +'<dialog class="sp-wkpop" id="sp-wkdetail" aria-labelledby="sp-wkdh" data-wkvt style="--vt:wk-pop"></dialog>'
 +'<dialog class="sp-dialog sp-wksenddlg" id="sp-wksend" aria-labelledby="sp-wksh"></dialog></div><div class="sp-wkghost" id="sp-wkghost" hidden></div>'}
/* Saturday 22:00 on: who sees what. Three of other people's screens, side by side: the driver's handheld, the supervisor's
   tablet and the site manager's phone. Their buttons work, so each person can be played in the talk. */
const wkWhoOn=R=>R.sent&&R.t>=WK_SH[5]-WK_EPS&&R.t<=WK_END+WK_EPS,WK_FOLD=WK_SH[6]-1;
/* Step 10: Who sees what sits in the live shift's opened handover, under its columns (wkHoOpen). Its own row and its fold are gone. */
const wkCount=n=>['nothing','one thing','two things','three things','four things','five things','six things'][n]||n+' things';
/* Locations never break at their hyphens */
const wkNW=h=>h.split(/(<[^>]+>)/).map(x=>x[0]==='<'?x:x.replace(/\b([A-Z]-\d{2}-\d{2}-[A-Z])\b/g,'<span class="sp-nw">$1</span>').replace(/\b((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d)\b/g,'<span class="sp-nw">$1</span>')).join('');
/* On the rule's page the screens are a preview: they look as they will, and their buttons work on the plan */
function wkScreens(R,preview){const i=wkClockRow(R.t),sat=preview||wkIn22(R.t);return '<div class="sp-wkscreens"'+(preview?' inert':'')+'>'+wkNW(sat?wkHandheld(R)+wkTablet(R)+wkPhone(R):wkHandheld2(R,i)+wkTablet2(R,i)+wkPhone2(R,i))+'</div>'}
/* ===== Step 11. The three devices at every live handover =====
   After sending, the live shift's opened handover ends with Who sees what: a lead sentence and the driver's handheld, the
   supervisor's tablet and the site manager's phone. Through the Sat 22:00 shift they are the screens as they were, with their
   lead; at every other moment they are the live shift's own. Before sending there is nothing on anyone's device. */
const wkWord=n=>['no','one','two','three','four','five','six','seven','eight','nine'][n]||String(n);
function wkWhoBody(R,i){if(!R.sent)return '<p class="meta sp-wklead">Nothing yet. Nothing is on anyone\'s device until the plan is sent.</p>';return '<p class="meta sp-wklead">'+wkLead(R,i)+'</p>'+wkScreens(R,false)}
/* The lead: what the plan changed on its own, whom it asked, and what is with the site manager */
/* Step 12, part 1. A question asked in the live shift keeps counting after it is settled. The supervisor's questions are asked
   when they reach the shift (handed on at its start, or raised by a report in it); the site manager's when the plan is sent,
   unless she answered them in the draft, or when a report asks her too. Settled means answered, or closed with no answer. */
function wkAsked(R,i){const S=i<9?WK_SH[i]:WK_END,E=i<8?WK_SH[i+1]:Infinity,t=R.t,inShift=x=>x>=S-WK_EPS&&x<E-WK_EPS&&x<=t+WK_EPS,
  done=q=>q.answer?{q,st:'ans',at:q.by?q.by.at:t}:q.closed?{q,st:'closed',at:q.until}:null,qs=Object.values(R.Q);
 const sup=qs.filter(q=>['wave','dock2','pal','f03'].includes(q.kind)&&inShift(q.hand)&&!(q.answer&&q.by&&q.by.at<q.hand-WK_EPS)).map(done).filter(Boolean);
 const sm=qs.filter(q=>(['wave','clear','dock'].includes(q.kind)&&R.sent&&inShift(WK_NOW)&&!q.pre)||(q.sm&&inShift(q.hand))).map(done).filter(Boolean);
 return {sup,sm}}
/* How the questions ended, after the lead's own words: nothing for one still open, as before. Questions that ended the same way at
   the same time are told together */
const wkEnded=L=>{const done=L.filter(x=>x.st!=='open').sort((a,b)=>a.at-b.at),open=L.length-done.length;if(!done.length)return '';
 const g=[];for(const x of done){const k=x.st+' '+wkClock(x.at),last=g.at(-1);if(last&&last.k===k)last.n++;else g.push({k,n:1,x})}
 const parts=g.map(({n,x})=>(L.length===1?'':n===L.length?(n===2?'both ':'all '+wkWord(n)+' '):wkWord(n)+' ')+(x.st==='ans'?'answered at ':'closed with no answer at ')+wkClock(x.at));
 if(open)parts.push(wkWord(open)+' still open');
 return ', '+(parts.length>1?parts.slice(0,-1).join(', ')+' and ':'')+parts.at(-1)};
function wkLead(R,i){const qs=wkQuestions(R).filter(q=>q.holder),A=wkAsked(R,i),open=q=>({q,st:'open',at:Infinity});
 if(wkIn22(R.t)){const own=R.own.filter(o=>o.at<=R.t+WK_EPS&&o.at>=WK_SH[5]-WK_EPS).length,
   L=[...qs.map(open),...A.sup.filter(x=>!qs.some(q=>q.id===x.q.id))],sm=qs.some(q=>q.sm||q.holder==='sm')||A.sm.length>0;
  return (R.hh&&R.hh.found?'One report from a driver and six trailers at the gate. ':'Six trailers at the gate. ')+'The plan changed '+wkCount(own)+' on its own, '+(L.length?'asked '+(L.length===1?'one person one question':L.length+' questions')+wkEnded(L):'asked nobody')+', and '+(sm?'asked the site manager too.':'left the site manager alone.')}
 const own=(wkHoParts(R,i).find(p=>p.k==='own')||{items:[]}).items.length,sup=[...qs.filter(q=>q.holder==='sup').map(open),...A.sup],
  smOpen=qs.filter(q=>q.holder==='sm'||q.sm).map(open),smL=[...smOpen,...A.sm],n=x=>wkWord(x.length)+(x.length===1?' question':' questions');
 return 'The plan changed '+wkCount(own)+' on its own, '+(sup.length?'asked the supervisor on shift '+n(sup)+wkEnded(sup):'asked nobody')+', and '
  +(A.sm.length?n(smL)+' went to the site manager'+wkEnded(smL)+'.':smOpen.length?wkWord(smOpen.length)+(smOpen.length===1?' question is':' questions are')+' still with the site manager.':'left the site manager alone.')}
/* The driver's handheld at the other moments: one task of the first job of the live shift that has drivers on it, by lane.
   Codes are samples, one set a job. The first button reports the work and moves the scenario to the next moment, as Next does;
   the others are outside Saturday's story. */
const WK_HHS={fwd:['F-02-04-C'],back:['R-14-06-B'],w1:['R-08-11-B','00418','F-01-05-A'],w2:['R-12-04-A','00512','F-02-09-C'],look1:['F-01-07-B'],look2:['F-02-11-A']};
function wkHHJob(R,i){const P=R.P,lane=p=>p.kind==='own'?{fwd:0,back:1,dock:2}[p.lane]:p.id==='fwd'||p.wave||p.id.startsWith('look')?0:p.id==='back'||p.id==='put'?1:2;
 return P.list.filter(p=>p.id!=='lend'&&p.parts.some((x,k)=>x.i===i&&(x.drivers||0)>0&&R.st&&R.st[p.id+':'+k]&&R.st[p.id+':'+k].state==='running')).sort((a,b)=>lane(a)-lane(b))[0]||null}
function wkHandheld2(R,i){const P=R.P,t=R.t,note=wk.hhNote&&Math.abs(wk.hhNote.t-t)<WK_EPS?wk.hhNote.k:'',b=(k,label,cls)=>'<button type="button" class="btn'+(cls?' '+cls:'')+'" data-act="wkhh" data-hh="'+k+'">'+label+'</button>';
 const label='<p class="sp-wkslabel">Driver\'s handheld, '+wkClock(t)+'</p>',frame=x=>'<div class="sp-wkscreen">'+label+'<div class="hh" role="region" aria-label="Driver\'s handheld"><div class="scr">'+x+'</div></div></div>';
 const row=(loc,what,dir)=>'<li><span class="plate">'+loc+'</span><span>'+what+'</span><em>'+dir+'</em></li>',done='<p class="meta">Done is your word for it. The WMS confirms it at its next feed.</p>';
 if(note==='rep'){const q=wkHHJob(R,i);return frame('<p class="meta">'+wkClock(t)+'</p><h2 tabindex="-1">Reported</h2><p class="meta">'+(q&&q.kind==='own'?'Nothing is booked in the WMS for it.':'The WMS is due to confirm it at its next feed.')+'</p>')}
 if(note==='not')return frame('<p class="sp-wknotp" tabindex="-1">Not part of this demo. The surprise plays on Saturday 22:00.</p>');
 const p=wkHHJob(R,i);if(!p)return frame('<p class="meta">'+wkClock(t)+'</p><h2>Nothing for you on this shift.</h2>');
 /* Step 18: a job of hers is done in one stage, the driver's report; nothing is booked in the WMS for it */
 if(p.kind==='own')return frame('<p class="meta">'+wkAt(WK_SH[i])+' shift. Placed by the site manager.</p><h2>'+wkEsc(p.own.name)+'</h2><p>'+wkJobSub(p.own.people,p.each)+'.</p>'
  +b('rep','I have done this','go')+b('not','I could not do this')+'<p class="meta">Done is your word for it. Nothing is booked in the WMS for it.</p>');
 const k=p.parts.findIndex(x=>x.i===i),x=p.parts[k],S=WK_HHS[p.id]||WK_HHS[p.wave?'w'+p.wave:'fwd'];
 if(p.wave){const f=wkFreshP(P,WK_SH[i]);return frame('<p class="meta">Re-slot, wave '+p.wave+'. Pallet 1 of '+x.n+'.</p><h2>Move this pallet into forward pick</h2><ul class="list">'+row(S[0],'Pallet '+S[1],'From')+row(S[2],f?'Seen empty '+wkAt(f.seen):'Empty in the WMS','To')+'</ul>'
  +b('rep','I have put it there','go')+b('not','The location is not empty')+b('not','I could not do this')+done)}
 if(p.kind==='check'){const look=p.id.startsWith('look');return frame('<p class="meta">'+(look?'The look for wave '+p.id.slice(4):wkCap(wkShort(p)))+'. Location 1 of '+x.n+'.</p><h2>Check this location</h2><ul class="list">'+row(S[0],look?'Is it empty?':'The WMS and the scan disagree','')+'</ul>'
  +b('rep','I have checked it','go')+b('not','I could not do this')+done)}
 return frame('<p class="meta">'+wkAt(WK_SH[i])+' shift.</p><h2>'+wkTitle(P,p,k).replace(/<[^>]+>/g,'')+'</h2><p>'+wkTask(P,p)+'</p>'+b('rep','I have done this','go')+b('not','I could not do this')+done)}
/* The supervisor's tablet at the other moments: what this handover finished, what a scan found and what the plan changed on its
   own, each with its time; and every question with the supervisor on shift, answered here as on its sheet */
function wkTablet2(R,i){const b=i<9?WK_SH[i]:WK_END,parts=wkHoParts(R,i),notes=[],G=WK_GIVEN;
 for(const p of parts){if(p.k==='fin')for(const x of p.items){const [n,r,mine]=wkDoneSplit(R.P,x);notes.push([b,r&&(mine||!/^\d/.test(n))?wkCap(n)+(!mine&&/s$/.test(n)?' are':' is')+' finished: '+r+'.':wkCap(x)+(/\.$/.test(x)?'':'.')])}
  if(p.k==='scan'&&p.items[0]!=='nothing new')for(const x of p.items)notes.push([p.at,wkCap(x)+'.'])
  if(p.k==='own')for(const x of p.items){const m=x.match(/^(\d\d):(\d\d): (.*)$/);notes.push(m?[Math.floor(b/24)*24+(+m[1])+(+m[2])/60+(+m[1]<b%24-1e-9?24:0),wkCap(m[3])+'.']:[b,wkCap(x)+'.'])}}
 notes.sort((x,y)=>x[0]-y[0]);const qs=wkQuestions(R).filter(q=>q.holder==='sup');
 const ask=q=>'<div class="sp-wkq" role="group" aria-labelledby="sp-wkt-'+q.id+'"><p id="sp-wkt-'+q.id+'"><b>'+q.q+'</b></p>'+(q.kind==='wave'?'<p class="meta">Left open by the site manager.</p>':q.friday?'<p class="meta">'+q.friday+'</p>':'')+(q.stakeText?'<p class="meta">'+q.stakeText+'</p>':'')+'<div class="sp-wkans">'
  +q.a.map(([a,label,res],k)=>'<div><button type="button" class="btn sm'+(k?'':' go')+'" data-act="wkans" data-q="'+q.id+'" data-a="'+a+'" aria-pressed="false">'+label+'</button><span class="meta">'+res+'</span></div>').join('')+'</div><p class="meta">'+(q.kind==='wave'?'No answer and the wave waits for the scan.':q.none)+'</p></div>';
 return '<div class="sp-wkscreen"><p class="sp-wkslabel">Supervisor on the '+wkAt(b)+' shift, tablet</p><div class="panel pad sp-wktab" role="region" aria-label="Supervisor\'s tablet">'
  +'<h3>For you to know</h3>'+(notes.length?'<ul class="sp-wknotes">'+notes.map(n=>'<li><b>'+wkClock(n[0])+'</b> '+n[1]+'</li>').join('')+'</ul>':'<p class="meta">Nothing new.</p>')
  +'<h3>For you to decide</h3>'+(qs.length?qs.map(ask).join(''):'<p class="meta">Nothing to decide.</p>')+'</div></div>'}
/* The site manager's phone at the other moments: the questions that are hers, each with what happens if it is left open and an
   Answer that opens it the way its block's sheet does; with none, Monday's saving */
function wkPhone2(R,i){const G=WK_GIVEN,b=i<9?WK_SH[i]:WK_END,qs=wkQuestions(R).filter(q=>q.holder==='sm'||q.holder&&q.sm),own=(wkHoParts(R,i).find(p=>p.k==='own')||{items:[]}).items.length;
 const title=q=>q.kind==='clear'?'May a fresh scan clear a disputed location?':q.kind==='dock'?'Lend '+G.short+' drivers to the dock on Saturday?':wkQForm(q);
 const left=q=>q.kind==='clear'?'Left open, it closes as no at '+wkAt(q.until)+'.':q.kind==='dock'?'Left open, it goes to the supervisor on the '+wkAt(WK_SH[5])+' shift.':q.kind==='wave'?'Left open, it goes to the supervisor on the '+wkAt(q.hand)+' shift.':q.none;
 const on=R.moved+(R.s5?5-R.s5.confirmed:0)>=G.pallets||R.saved>=G.saving-WK_EPS;
 return '<div class="sp-wkscreen"><p class="sp-wkslabel">Site manager, phone</p><div class="panel pad sp-wkphone" role="region" aria-label="Site manager\'s phone">'
  +(qs.length?'<p class="sp-wkphn"><b>'+wkPl(qs.length,'question','questions')+' with you.</b></p>'+qs.map(q=>'<div class="sp-wkphq"><p>'+title(q)+'</p><p class="meta">'+left(q)+'</p>'+btn('wkphq','Answer','btn sm','data-q="'+q.id+'" aria-label="Answer: '+title(q).replace(/"/g,'')+'"')+'</div>').join('')
   :'<p><b>Nothing now.</b> Monday\'s saving is still on course for '+wkH(on?G.saving:R.saved)+'.</p><p class="meta">She is asked only when more than '+wkH((wkCtx||wk).rule.above)+' of it is at risk. When she next opens the plan: '+(own===1?'1 change':own?own+' changes':'no changes')+' on the '+wkAt(b)+' shift.</p>')+'</div></div>'}
/* Answer on the phone opens the question on the sheet of its block */
const wkQKey=q=>q.kind==='clear'?'back:0':q.kind==='wave'?q.id+':0':q.kind==='dock'||q.kind==='dock2'?'recv':null;
function wkHandheld(R,preview){const H=R.hh,G=WK_GIVEN,L=WK_PL.last5,dis=preview?' disabled':'',b=(k,label,cls)=>'<button type="button" class="btn'+(cls?' '+cls:'')+'" data-act="wkhh" data-hh="'+k+'"'+dis+'>'+label+'</button>';
 const label='<p class="sp-wkslabel">Driver\'s handheld, '+wkClock(R.t)+'</p>',frame=x=>'<div class="sp-wkscreen">'+label+'<div class="hh" role="region" aria-label="Driver\'s handheld"><div class="scr">'+x+'</div></div></div>';
 if(!H)return frame('<p class="meta">Nothing on this handheld from the plan at '+wkClock(R.t)+'.</p>');
 const row=(loc,what,dir)=>'<li><span class="plate">'+loc+'</span><span>'+what+'</span><em>'+dir+'</em></li>';
 if(H.state==='done'){const conf=R.t>=wkNextFeed(R.P.V,H.doneAt)-WK_EPS,rest=R.s5&&R.s5.reported>=5;
  /* Step 19: before the WMS's feed a pallet is reported in a place, not in it; once the feed has confirmed it, it is */
  return frame((conf?'<p class="meta">Reported '+wkClock(H.doneAt)+'</p><h2>Done. Pallet '+L[0][1]+' is in '+H.dest+'</h2><p>Confirmed by the WMS at '+wkClock(wkNextFeed(R.P.V,H.doneAt))+'.</p>'
    :'<p class="meta">'+wkClock(H.doneAt)+'</p><h2>Reported: pallet '+L[0][1]+' in '+H.dest+'</h2><p>The WMS is due to confirm it at its next feed, '+wkClock(wkNextFeed(R.P.V,H.doneAt))+'.</p>')
   +(rest?'<p class="meta">All 5 moves are reported.</p>':'<p class="meta">Next: pallet 2 of 5, '+L[1][0]+' to '+L[1][2]+'.</p>'))}
 if(H.state==='back'){const by=H.backAt;return frame('<p class="meta">Changed '+wkClock(by)+'</p><h2>Take this pallet back to '+L[0][0]+'</h2><p>Now. The move waits for the 02:00 scan.</p><ul class="list">'+row(L[0][0],'Pallet '+L[0][1],'To')+'</ul><p class="meta">Your supervisor knows. You do not need to call anyone.</p>')}
 if(H.state==='wait'){const Q=R.Q.pal;return frame('<p class="meta">Changed '+wkClock(H.qat)+'</p><h2>'+H.taken+' is taken. Wait here with the pallet.</h2><p>'+(Q.none?'Your supervisor has been asked.':'Your supervisor is choosing.')+' No answer by '+wkClock(Q.until)+': take it back to '+L[0][0]+'.</p><ul class="list">'+row(L[0][0],'Pallet '+L[0][1],'From')+'</ul><p class="meta">You do not need to call anyone.</p>')}
 if(R.t>=WK_PL.report-WK_EPS&&R.s5&&R.s5.reported>=5)return frame('<p class="meta">'+wkClock(R.t)+'</p><h2>All 5 moves are reported</h2><p class="meta">Nothing more on this handheld from the plan.</p>');
 if(H.changed===null){return frame('<p class="meta">Re-slot, pallet 1 of 5. Passed on from the '+wkAt(R.passed?R.passed.since:WK_SH[3])+' shift.</p><h2>Move this pallet into forward pick</h2><ul class="list">'+row(L[0][0],'Pallet '+L[0][1],'From')+row(L[0][2],'Seen empty Fri 23:00','To')+'</ul>'
  +b('put','I have put it there','go')+b('full','The location is not empty')+b('cant','I could not do this')+'<p class="meta">Done is your word for it. The WMS confirms it at its next feed.</p>')}
 const prev=H.prev||L[0][2],why=H.why||WK_PL.altWhy;
 /* Step 19, picture B: where to take it comes first and largest; why it changed comes last and small */
 return frame('<p class="meta">Changed '+wkClock(H.changed)+'</p><h2 class="sp-hhto">Take pallet '+L[0][1]+' to <span class="plate sp-hhdest">'+H.dest+'</span></h2><p>'+why[0].toUpperCase()+why.slice(1)+'. Seen empty Fri 23:00.</p>'
  +b('put','I have put it there','go')+b('full','This one is not empty either')+b('cant','I could not do this')+'<p class="meta">'+prev+' was taken'+(prev===WK_PL.alt?' too':'')+'. Your supervisor knows.</p>')}
function wkTablet(R,preview){const G=WK_GIVEN,qs=wkQuestions(R).filter(q=>q.holder==='sup'),notes=[];
 const N=R.night(1);if(R.dock&&N.moved)notes.push([WK_SH[5],'The forward scan moved from '+wkClock(N.was[0][0])+' to '+wkClock(N.fw[0])+', into the gap the early trailers leave. '+wkResWords(N,true)+'.']);
 if(R.dock&&R.dock.state==='lent')notes.push([WK_SH[5],G.short+' drivers are lent to the dock, as the site manager decided on Friday. The six start now.']);
 const H=R.hh,nr=H&&H.state==='todo'?' No report yet.':'';if(H&&H.changed!==null&&H.dest===WK_PL.alt&&!R.Q.pal)notes.push([H.changed,WK_PL.last5[0][2]+' was taken. The driver was sent on to '+WK_PL.alt+', 6 bays along.'+nr+' Nothing to do.']);
 if(H&&H.dest===WK_PL.far)notes.push([H.changed,WK_PL.alt+' was taken too. The driver was sent on to '+WK_PL.far+', 1 aisle over.'+nr+' The plan no longer relies on Friday\'s scan in F-03.']);
 if(H&&H.state==='back')notes.push([H.backAt,(H.none?H.found+' was taken too. ':'')+'The first of the last 5 moves goes back to '+WK_PL.last5[0][0]+'. It waits for the 02:00 scan.']);
 if(H&&H.state==='done'){const fd=wkNextFeed(R.P.V,H.doneAt);notes.push([H.doneAt,'Pallet '+WK_PL.last5[0][1]+' reported in '+H.dest+'. '+(R.t>=fd-WK_EPS?'Confirmed by the WMS at ':'The WMS is due to confirm it at ')+wkClock(fd)+'.'])}
 for(const q of wkQuestions(R))if(q.answer&&q.by&&q.by.who==='sup'){const x=q.a.find(x=>x[0]===q.answer);if(x)notes.push([q.by.at,'You answered: '+x[1][0].toLowerCase()+x[1].slice(1)+'.'])}
 for(const q of wkQuestions(R))if(q.closed&&q.until<=R.t+WK_EPS&&['dock2','pal','f03'].includes(q.kind))notes.push([q.until,'No answer by '+wkClock(q.until)+': '+q.none.replace(/^No answer by [0-9:]+:? ?(and )?/,'').replace(/^the plan /,'the plan ')]);
 notes.sort((a,b)=>a[0]-b[0]);
 const dis=preview?' disabled':'';
 const ask=q=>'<div class="sp-wkq" role="group" aria-labelledby="sp-wkt-'+q.id+'"><p id="sp-wkt-'+q.id+'"><b>'+q.q+'</b></p>'+(q.friday?'<p class="meta">'+q.friday+'</p>':'')+(q.stakeText?'<p class="meta">'+q.stakeText+'</p>':'')+'<div class="sp-wkans">'
  +q.a.map(([a,label,res],k)=>'<div><button type="button" class="btn sm'+(k?'':' go')+'" data-act="wkans" data-q="'+q.id+'" data-a="'+a+'" aria-pressed="false"'+dis+'>'+label+'</button><span class="meta">'+res+'</span></div>').join('')+'</div><p class="meta">'+q.none+'</p></div>';
 const know='<h3>For you to know</h3>'+(notes.length?'<ul class="sp-wknotes">'+notes.map(n=>'<li><b>'+wkClock(n[0])+'</b> '+n[1]+'</li>').join('')+'</ul>':'<p class="meta">Nothing yet.</p>'),
  decide='<h3>For you to decide</h3>'+(qs.length?qs.map(ask).join(''):'<p class="meta">Nothing.</p>');
 /* Step 19: what is for her to decide comes first whenever there is something */
 return '<div class="sp-wkscreen"><p class="sp-wkslabel">Supervisor on the Sat 22:00 shift, tablet</p><div class="panel pad sp-wktab" role="region" aria-label="Supervisor\'s tablet">'+(qs.length?decide+know:know+decide)+'</div></div>'}
function wkPhone(R,preview){const G=WK_GIVEN,qs=wkQuestions(R).filter(q=>q.holder&&(q.holder==='sm'||q.sm)),own=R.own.filter(o=>o.at<=R.t+WK_EPS&&o.at>=WK_SH[5]-WK_EPS).length,dis=preview?' disabled':'';
 const ask=q=>'<div class="sp-wkq" role="group" aria-labelledby="sp-wkp-'+q.id+'"><p id="sp-wkp-'+q.id+'"><b>'+q.q+'</b></p>'+(q.stakeText?'<p class="meta">'+q.stakeText+'</p>':'')+'<div class="sp-wkans">'
  +q.a.map(([a,label,res],k)=>'<div><button type="button" class="btn sm'+(k?'':' go')+'" data-act="wkans" data-q="'+q.id+'" data-a="'+a+'" aria-pressed="false"'+dis+'>'+label+'</button><span class="meta">'+res+'</span></div>').join('')+'</div></div>';
 const on=R.moved+(R.s5?5-R.s5.confirmed:0)>=G.pallets||R.saved>=G.saving-WK_EPS;
 return '<div class="sp-wkscreen"><p class="sp-wkslabel">Site manager, phone</p><div class="panel pad sp-wkphone" role="region" aria-label="Site manager\'s phone">'
  +(qs.length?'<h3>For you to decide</h3>'+qs.map(ask).join(''):'<p><b>Nothing now.</b> Monday\'s saving is still on course for '+wkH(on?G.saving:R.saved)+'.</p>')
  +'<p class="meta">She is asked only when more than '+wkH((wkCtx||wk).rule.above)+' of it is at risk. When she next opens the plan: '+(own===1?'1 change':own?own+' changes':'no changes')+' on the Sat 22:00 shift.</p></div></div>'}
/* The detail of a block. For one that waits: why it waits, what releases it, who may change it, and what the driver sees
   before the release and after it. Every task also shows its three stages of done, with counts once it runs. */
function wkFind(R,key){const [id,k]=key.split(':');if(['recv','kept','pass','last5','book','correct'].includes(id))return {id};
 if(id==='new')return wkNew&&!R.sent?{id}:null;if(id==='ms'){const c=wkMyScan(R.P,k);return c?{id,c}:null}if(id==='scan')return {id,d:+k,zone:key.split(':')[2]};const p=R.P.byId[id];return p&&p.parts[+k]?{id,p,k:+k}:null}
function wkTask(P,p){const G=WK_GIVEN,n=p.n;
 if(p.kind==='own')return wkEsc(p.own.name)+'. '+wkJobSub(p.own.people,p.each)+'. The site manager placed it.';
 if(p.id==='fwd')return 'Check '+n+' forward locations, the '+G.dest+' disputed destinations first. Look at each one and correct the WMS.';
 if(p.id.startsWith('look'))return 'Look at the '+n+' destinations of wave '+p.id.slice(4)+'. Report whether each one is empty and correct the WMS where it is wrong.';
 if(p.wave){const i=p.parts[0].i,night=WK_NIGHTS.includes(i),w=night?wkWin(P,WK_NIGHTS.indexOf(i),'fwd'):null;
  return 'Re-slot wave '+p.wave+'. Move '+n+' pallets from the back aisles into forward pick, '+(p.wave===1?'into the locations the scan saw empty':'into destinations confirmed empty')+'. Book each move in the WMS.'+(night&&P.nights[WK_NIGHTS.indexOf(i)].fwdWhy.length?' Keep out of forward pick '+wkClock(w[0])+' to '+wkClock(w[1])+' while the robot scans it.':'')}
 if(p.id==='back')return 'Check '+n+' back-aisle locations'+(P.rescan?' the rescan could not clear':'')+'. Look at each one and correct the WMS.';
 if(p.id==='setup')return 'Set up receiving for '+G.trailers+' trailers. Give the freed locations to inbound.';
 if(p.id==='put')return 'Put away inbound into the freed locations first. Book each one in the WMS.';
 return ''}
function wkWhy(P,p,R){const G=WK_GIVEN,V=P.V,res=d=>R&&R.sent&&R.night&&d>=0&&d<=2?R.night(d).results:d>=0&&d<=2?P.nights[d].results:wkScan(V,d).results,i=p.parts.length?p.parts[0].i:null,moved=p.moved.length&&i!==null&&p.moved[0]<i?' It moved here because '+wkAt(WK_SH[p.moved[0]])+' is full: the plan takes at most '+V.take+' drivers a shift from the WMS queue without asking, and the lowest priority goes on. '+wkCost(p,i):'';
 if(p.id==='back')return {why:'The rescan of the '+G.back+' with fresh WMS data clears '+(p.actual?p.cleared+' of them':'about '+V.clear+' in 10')+' without a person, so people check only what it leaves: '+p.n+'.'+moved,rel:wkNight(0)+"'s scan results at "+wkAt(res(0))+'.',who:'The plan: the count is what the rescan leaves. You, through the assumptions.'};
 if(P.opt==='A')return {why:'This plan counts first. The re-slot waits until '+wkScanOf(P.confirmNight)+' has confirmed the counts people made.'+moved,rel:wkScanOf(P.confirmNight)+' results at '+wkAt(P.nights[P.confirmNight]?res(P.confirmNight):WK_END)+'.',who:'The plan. You, through the plan you choose or the assumptions.'};
 if(p.look)return {why:'A person was asked to look at its destinations instead of waiting for the scan.'+moved,rel:'The look is reported and the WMS has it, then the '+wkAt(WK_SH[i])+' shift starts.',who:'Whoever answered, by changing the answer.'};
 const s=wkFreshP(P,WK_SH[i]),sres=s&&s.mine?s.results:res(s.d),q=p.asks?' Someone can be sent to look instead.':'';
 if(p.wave===2)return {why:'Its '+p.n+' destinations were not empty on '+wkScanOf(-1)+', so a move needs a fresh look first.'+moved,rel:wkCap(wkScanName(s))+' results at '+wkAt(sres)+', if they show the destinations empty.'+q,who:p.asks?'The site manager ahead of time, the supervisor once the shift of the look starts. No answer means the scan.':'The plan, when an assumption changes.'};
 if(p.held)return {why:wkScanOf(-1)+' saw its destinations empty, but it is '+wkH(WK_SH[p.held.i]-wkScan(V,-1).seen)+' old at '+wkAt(WK_SH[p.held.i])+', past the '+wkH(V.limit)+' a scan may be relied on. It moves on '+wkScanName(s)+' instead, '+wkH(WK_SH[i]-s.seen)+' old at '+wkAt(WK_SH[i])+'.'+moved,rel:wkCap(wkScanName(s))+' results at '+wkAt(sres)+'.'+q,who:p.asks?'The site manager ahead of time, the supervisor once the shift of the look starts. No answer means the scan.':'The plan, when an assumption changes.'};
 return {why:'The '+G.dest+' disputed destinations are among the forward checks; wave 1 moves only after they are corrected. It rests on '+wkScanName(s)+', which saw its destinations empty: '+wkH(WK_SH[i]-s.seen)+' old at '+wkAt(WK_SH[i])+', inside the '+wkH(V.limit)+' limit.'+moved,rel:'The WMS confirms the forward checks, then the '+wkAt(WK_SH[i])+' shift starts.',who:'The plan, when an assumption changes. You, through the scan limit or the plan you choose.'}}
/* ===== Step 14, part 1: what a popover holds (15 December) =====
   Top to bottom, leaving out what does not apply: the title with the job's kind icon and the close button; the job's marks; one
   sentence; the question, its two answers as tiles; On shift with its control and one line under it; the scan it rests on; what
   a move by hand changes; the three stages; the rule its moves follow. Not here any more: what the driver sees, which the
   handover shows, and who may change it, which the marks and the control say. */
const WK_X='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const WK_CHEV='<svg class="sp-wkchev" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 4l4 4-4 4"/></svg>';
const wkProw=(l,r,amb)=>'<div class="sp-wkprow"><span class="sp-wkplab">'+l+'</span>'+(r?'<span class="sp-wkpstate'+(amb?' sp-wkamb':'')+'">'+r+'</span>':'')+'</div>';
const wkPsec=(h,cls)=>h?'<div class="sp-wkpsec'+(cls?' '+cls:'')+'">'+h+'</div>':'';
function wkPhead(icon,title,ms,say,more,bin){return '<div class="sp-wkpsec sp-wkphead"><div class="sp-wkptitle"><h2 id="sp-wkdh" tabindex="-1">'+(icon?'<i class="kind '+icon+'" aria-hidden="true"></i>':'')+'<span>'+title+'</span></h2>'
 +(bin||'')+btn('wkclose',WK_X,'sp-wkx','aria-label="Close"')+'</div>'+(ms&&ms.length?'<p class="sp-wkpmarks">'+ms.map(m=>'<span class="mark '+m[0]+'"><i aria-hidden="true"></i><span>'+m[1]+'</span></span>').join('')+'</p>':'')+(say?'<p class="sp-wkpsay">'+say+'</p>':'')+(more||'')+'</div>'}
/* The plan's driver hours with each answer: before sending, the plan worked out with it; after, the weekend replayed with it */
function wkAnsHours(R,q){const P=R.P,W=wkCtx||wk;
 if(!R.sent){const base={...R.planAns};delete base[q.id];return q.a.map(([a])=>wkPlan(P.opt,P.V,{...base,[q.id]:a},{},P.hand,P.rem,P.add).hours)}
 const t=R.t,seq=W.ev.reduce((m,e)=>Math.max(m,e.seq||0),0);
 return q.a.map(([a])=>{const ev=W.ev.filter(e=>!(e.k==='ans'&&e.q===q.id&&e.at>t+WK_EPS));ev.push({k:'ans',q:q.id,a,at:t,who:q.holder||(q.by?q.by.who:'sm'),seq:seq+1});return wkRun({...W,ev},t).hours})}
/* A question: the question, then its two answers as tiles, each with the plan's driver hours with that answer and what it means;
   under them what leaving it open means and when it closes. Answering and Leave it open work as before. */
/* Step 15: a tile's figure is the number its two answers change: driver hours, or for the dock the trailers in by Sun 06:00 */
function wkQTiles(R,q){const live=q.holder||q.answer&&!q.closed&&R.t<q.until-WK_EPS,H=q.fig?null:wkAnsHours(R,q);
 return '<div class="sp-wkans">'+q.a.map(([a,label,res,short],k)=>'<button type="button" class="sp-wktile" data-act="wkans" data-q="'+q.id+'" data-a="'+a+'" aria-pressed="'+(q.answer===a)+'"'+(live?'':' disabled')+'><span class="sp-wktl">'+label+'</span><span class="sp-wkth"><strong>'+(q.fig?q.fig[k]:wk1(H[k]))+'</strong><span>'+(q.fig?q.unit:'driver hours')+'</span></span><span class="sp-wkts">'+(short||res)+'</span></button>').join('')+'</div>'}
function wkQuestionBlock(R,q){const live=q.holder||q.answer&&!q.closed&&R.t<q.until-WK_EPS;
 const said=q.closed?'<p class="meta">Closed at '+wkAt(q.until)+': nobody answered, so the plan took the path it had said.</p>':q.answer?'<p class="meta">Answered by '+(q.by&&q.by.who==='sup'?'the supervisor on shift':'the site manager')+' at '+wkAt(q.by?q.by.at:WK_NOW)+'.</p>':'';
 return '<div class="sp-wkq" role="group" aria-labelledby="sp-wkq-'+q.id+'"><p class="sp-wkqq" id="sp-wkq-'+q.id+'">'+q.q+'</p>'+(q.friday?'<p class="meta">'+q.friday+'</p>':'')+(q.stakeText?'<p class="meta">'+q.stakeText+'</p>':'')+said
  +wkQTiles(R,q)
  +'<p class="meta sp-wkqleft">'+(q.answer&&live?btn('wkans','Leave it open','btn sm','data-q="'+q.id+'" data-a=""'):q.left||q.none)+'</p></div>'}
/* Done in three stages: three rings on a line across the width; a stage with progress shows the mark the jobs use for it, with
   its count under it, amber when it is short; the scan's stage gives the time its results are due until it has seen them */
function wkStages(R,o,seenAt,plain){const v=o&&R.sent?o:{n:0,reported:0,confirmed:0,seen:0},n=v.n;
 const st=(x,cls,a,b,txt,amb)=>'<li>'+(x?'<span class="mark '+cls+'"><i aria-hidden="true"></i></span>':'<span class="sp-wkring" aria-hidden="true"></span>')+'<b>'+a+'</b><span>'+b+'</span>'+(txt?'<span class="sp-wkcnt'+(amb?' sp-wkamb':'')+(x?'':' sp-wkdue')+'">'+txt+'</span>':'')+'</li>';
 const cnt=x=>x&&!plain?x+' of '+n:'';
 return wkProw('Done in three stages',R.sent?'At '+wkAt(R.t):'Not sent yet')+'<ol class="sp-wkstg'+(v.confirmed?' sp-wkg2':'')+(v.seen?' sp-wkg3':'')+'">'
  +st(v.reported,'m-sent','Reported','by a person',cnt(v.reported),v.reported<n)+st(v.confirmed,'m-match','Confirmed','by the WMS',cnt(v.confirmed),v.confirmed<n)
  +st(v.seen,'m-ok','Seen','by the scan',v.seen?cnt(v.seen):seenAt,v.seen&&v.seen<n)+'</ol>'
  +(o&&o.unbooked&&v.confirmed<v.reported?'<p class="sp-wkpwarn">1 move is reported and not in the WMS. The plan does not count it until the WMS has it.</p>':'')+(o&&o.passed?'<p class="meta sp-wkpafter">'+o.passed+' passed on to the next shift.</p>':'')}
/* The scan a re-slot rests on: its age at the start of the shift against the limit, amber with 2 h or less left */
function wkRests(P,i,label){const V=P.V,s=wkFreshP(P,WK_SH[i]);if(!s)return '';const age=WK_SH[i]-s.seen,amb=V.limit-age<=2;
 return '<div class="sp-wkrests">'+wkProw((label||'Rests on ')+wkScanName(s),wkH(age)+' old, limit '+wkH(V.limit),amb)+'<span class="sp-wkage'+(amb?' sp-wkamb':'')+'" style="--f:'+Math.max(0,Math.min(100,age/V.limit*100)).toFixed(1)+'%" aria-hidden="true"><i></i></span></div>'}
const wkRuleLink=n=>'<button type="button" class="sp-wkprule" data-act="wkrules"><span><span class="sp-wkplab">Rule for its '+n+' moves</span><strong>A destination is not empty</strong></span>'+WK_CHEV+'</button>';
/* What releases a job that waits, as the replay knows it: Saturday's results move with the trailers */
function wkReleaseR(R,p){const w=wkWaitFor(R.P,p);if(w==='the forward checks')return 'the WMS confirms them';if(w==='the look')return 'the look is reported';
 if(w==='your scan'){const c=wkMyScanOf(R.P,p);return c?(p.origin==='ask'?'someone answers, or ':'')+'your scan\'s results are in, at '+wkAt(c.results):''}
 const n=R.P.nights.find(x=>w.startsWith(wkNight(x.d)));if(!n)return '';const r=R.sent&&R.night?R.night(n.d).results:n.results;
 return (p.origin==='ask'?'someone answers, or ':'')+w+' results are in, at '+wkAt(r)}
function wkHandCtl(R,p){const P=R.P,cur=p.parts.length?p.parts[0].i:9,moved=P.hand[p.id]!==undefined,pc=wkPlanChoice(R,p.id);
 const opts=[...new Set([...p.opts,...(cur<9?[cur]:[])])].sort((a,b)=>a-b);
 return {moved,pc,html:'<div class="sp-wkhandrow"><label for="sp-wkhand">On shift</label><select id="sp-wkhand" data-hid="'+p.id+'">'
  +opts.map(i=>'<option value="'+i+'"'+(i===cur?' selected':'')+'>'+wkAt(WK_SH[i])+(i===pc?', the plan\'s choice':'')+'</option>').join('')+'</select>'
  +(moved?btn('wkhandback','Put it back','btn sm','data-hid="'+p.id+'"'):'')+'</div>'}}
function wkDetail(R,key){const f=wkFind(R,key);if(!f)return '';const P=R.P,G=WK_GIVEN,V=P.V,qs=wkQuestions(R);
 /* Step 18: the new job's form; hers, opened again: the same form before sending, what it is after */
 if(f.id==='new')return wkForm(R,wkNew,false);
 if(f.id==='ms'){if(R.sent)return wkMyScanDetail(R,f.c);const it=wkAddOf(wk).find(x=>x.id===f.c.id);return it?wkForm(R,it,true):''}
 if(f.p&&f.p.kind==='own'){if(R.sent)return wkMineDetail(R,f.p);const it=wkAddOf(wk).find(x=>x.id===f.p.id);return it?wkForm(R,it,true):''}
 if(f.id==='scan')return wkScanDetail(R,f.d,f.zone);
 if(f.id==='kept')return wkPhead('k-shift','Kept free for what slips',[['m-rule','Placed by the system']],'Sunday 14:00 is kept free on purpose, in every plan, so what slips on Saturday has somewhere to go before Monday.','<p class="sp-wkpline">The '+wkAt(WK_SH[WK_FREE])+' shift. The plan puts nothing here; what slips lands here first.</p>');
 if(f.id==='pass'){const p=R.passed;return wkPhead('k-disp','Re-slot, last 5 pallets',[p.notPicked?['m-rule','Not picked up: the crew stayed on the WMS queue']:['m-wait','Passed on, not picked up yet']],
  'The last 5 moves of the re-slot were not picked up on the '+wkAt(p.since)+' shift, because the weekend crew stayed on the WMS queue.','<p class="sp-wkpline">Forward pick, the '+wkAt(WK_SH[p.shift])+' shift. Frees 5 back-aisle locations for inbound.</p>')+wkRuleLink(5)}
 if(f.id==='last5'){const s=R.s5,H=R.hh,say=H&&H.none&&H.state==='wait'?H.taken+' was full as well, and the scan saw no other place empty nearby. The supervisor is asked, and the driver waits with the pallet.':H&&H.none&&H.state==='back'?H.found+' was full as well, so the pallet goes back to '+WK_PL.last5[0][0]+' and waits for the 02:00 scan.':H&&H.changed!==null?'Changed on its own at '+wkClock(H.changed)+': '+(H.prev||WK_PL.last5[0][2])+' was full, so under the rule the driver was sent on to '+H.dest+', '+(H.why||WK_PL.altWhy)+', which the scan saw empty.'
   :H&&H.state==='wait'?'Nobody may look for another place under the rule\'s values, so the supervisor chooses where the pallet goes. The driver waits with it.':s&&s.held?'The '+s.held+' moves into F-03 that have not started hold: two destinations there were not as Friday\'s scan saw them.':'First on this shift, because the 5 locations they free are for the trailers.';
  return wkPhead('k-disp','Re-slot, last 5 pallets',wkLast5Marks(R),say,'<p class="sp-wkpline">Forward pick, the '+wkAt(WK_SH[5])+' shift. 1 driver, about 1\u00a0h. Frees 5 back-aisle locations for inbound.</p>')
   +wkPsec(wkRests(P,5))+wkPsec(wkStages(R,s,s&&s.seen?'':wkAt(R.night(1).results)))+wkRuleLink(5)}
 if(f.id==='book'||f.id==='correct'){const b=f.id==='book',x=b?R.book:R.correct,where=b?R.book.where:wkAnd(R.correct.where);
  return wkPhead('k-shift',b?'Book 1 move in the WMS: '+where:'Correct the WMS for '+where,wkDeskMarks(R,f.id,x.done),
   b?'Three witnesses: the driver says moved, the scan says the pallet is at '+where+', the WMS says nothing. The plan does not count the move until the WMS has it, so it puts the booking on the next shift\'s list.':'A driver found '+where+' full where the WMS says empty. The driver has looked, so no second person goes; the 02:00 scan also looks at it.',
   '<p class="sp-wkpline">The '+wkAt(WK_SH[b?x.shift:6])+' shift\'s list. Whoever keeps the desk does it: no driver, and nobody is asked.</p>')}
 if(f.id==='recv'){const q=qs.find(x=>x.id==='dock2')||qs.find(x=>x.id==='dock');
  return wkPhead('sp-kin','Receive '+G.trailers+' trailers',wkRecvParts(R).marks,
   R.dock?WK_PL.six+' of the '+G.trailers+' trailers came four hours before their slot at '+wkClock(WK_PL.slot)+'. The dock is '+G.short+' people short on this shift; short, it receives '+(G.trailers-V.wait)+' trailers by '+wkAt(WK_SH[6])+' and '+V.wait+' wait.':'The dock is '+G.short+' people short on the Saturday 22:00 shift. Short, it receives '+(G.trailers-V.wait)+' of the '+G.trailers+' trailers; '+V.wait+' wait until '+wkAt(WK_SH[6])+'.',
   '<p class="sp-wkpline">Dock, the '+wkAt(WK_SH[5])+' shift.</p>'+(q?wkQuestionBlock(R,q):''))}
 const p=f.p,x=p.parts[f.k],o=R.sent?R.st[p.id+':'+f.k]:null,ms=wkPartMarks(R,p,f.k),hrs=x.n*p.per/60,q=qs.find(z=>z.id===p.id||z.on===p.id);
 const lane=p.lane==='fwd'?'Forward pick':p.lane==='back'?'Back aisles':'Dock',mv=!R.sent&&WK_MOVABLE.includes(p.id)&&p.opts&&(p.opts.length>0||p.byHand);
 const sub=wkSub(R,p,f.k),waits=wkWaits(p)&&!(o&&o.state!=='future'&&o.state!=='waiting')&&!wkReleased(R,p),rel=waits?wkReleaseR(R,p):'';
 const say0=/^(Moved here|Not before)/.test(sub)?sub:rel?'Starts when '+rel+'.':'';
 /* Step 17: wave 1 without the forward checks, and why */
 const say=p.noFwd?(say0?say0+' ':'')+'The forward checks are not in this plan, so nobody looks at the '+G.dest+' disputed destinations: wave 1 moves the other '+p.n+' and leaves '+G.dest+' moves undone.':say0;
 const ctl=mv?wkHandCtl(R,p):null,move=p.kind==='move'&&p.wave&&!p.look;
 const line=(ctl?lane+'. ':lane+', the '+wkAt(WK_SH[x.i])+' shift. ')+x.drivers+(x.drivers===1?' driver, ':' drivers, ')+wkH(hrs).replace(' ','\u00a0')+(p.kind==='inbound'?'':' of driver time')+'.'
  +(move?' Frees '+x.n+' back-aisle locations for inbound.':'')+(ctl&&ctl.moved?' The plan had it on '+(ctl.pc<9?wkAt(WK_SH[ctl.pc]):'no shift before Monday 06:00')+'.':'');
 const rests=move&&!(o&&o.state==='done')?wkRests(P,x.i):'';
 const sn=P.seenNight(p),snr=sn?(sn.mine?sn.results:R.sent&&R.night?R.night(sn.d).results:sn.results):null;
 const bin=!R.sent&&WK_MOVABLE.includes(p.id)?'<button type="button" class="sp-wkbin sp-wktipb" data-act="wkremove" data-id="'+p.id+'" aria-label="Remove from this plan" data-tip="Remove from this plan">'+WK_BIN+'</button>':'';
 return wkPhead(wkGlyph(p.kind),wkTitle(P,p,f.k),ms,say,(ctl?'':'<p class="sp-wkpline">'+line+'</p>')+(q?wkQuestionBlock(R,q):''),bin)
  +(ctl?wkPsec(ctl.html+'<p class="sp-wkpline">'+line+'</p>'+rests):wkPsec(rests))
  +(ctl&&ctl.moved?wkPsec(wkProw('What your move changes')+'<ul class="sp-wkchg">'+wkHandChanges(R,p).map(y=>'<li>'+y+'</li>').join('')+'</ul>'):'')
  +wkPsec(wkStages(R,o,p.id==='setup'?'No scan sees it':sn?wkAt(snr):'After Monday 06:00',WK_HOURS.includes(p.id)))
  +(move?wkRuleLink(x.n):'')}
/* A scan's popover: who asked for it, when and which aisles are kept clear, why, what it found once the results are in, and on
   Saturday, how the plan moved it */
function wkScanDetail(R,d,zone){const P=R.P,G=WK_GIVEN,V=P.V,n=P.nights[d],s=wkScanInfo(R,d,zone),N=R.sent?R.night(d):null,asked=zone==='fwd'?n.fwdWhy:n.backWhy,dl=(t,x)=>'<dt>'+t+'</dt><dd>'+x+'</dd>';
 /* Step 34: what its results leave for people, and where the plan has put it: the move to book, or what the rescan did not clear */
 const bk=s.st==='in'&&zone==='fwd'&&R.book&&Math.abs(R.book.at-s.res)<WK_EPS,rs=s.st==='in'&&zone!=='fwd'&&asked.includes('rescan')&&P.back&&P.back.actual&&P.back.parts.length;
 const next=bk&&R.book.shift>=0?(R.book.done?'It was booked in the WMS on the '+wkAt(WK_SH[R.book.shift])+' shift.':'Booking it is on the '+wkAt(WK_SH[R.book.shift])+' list as desk work. It takes no driver and asks nobody.')
  :rs?'The '+P.back.n+' still to check are the job "'+wkTitle(P,P.back,0)+'", '+(P.back.parts.length>1?'from':'on')+' the '+wkAt(WK_SH[P.back.parts[0].i])+' shift.':'';
 const why={confirm:'to confirm the counts people made before the re-slot',look1:'to look again at wave 1 destinations',look2:'to look again at wave 2 destinations',see1:'to see the moves of wave 1',see2:'to see the moves of wave 2',seefwd:'to see the forward checks',rescan:'to rescan the '+G.back+' disputed locations with fresh WMS data, which clears about '+V.clear+' in 10',seeback:'to see the back-aisle checks'};
 const ms=[asked.length?['m-rule','Scan the plan asked for']:['m-rule','Planned scan']];if(s.find&&s.find[0])ms.push(s.find);
 return wkPhead('',s.title,ms,'',
  '<dl class="sp-wkdl">'+dl('When',G.robots+' robots, on the '+wkAt(WK_SH[WK_NIGHTS[d]])+' shift. Results at '+wkAt(s.res)+'.')
  +(N&&N.moved?dl('Moved by the plan','Six trailers came four hours early, so receiving needs trucks by the forward zone now. The scans move into the quiet hour the six were due: forward pick from '+wkClock(N.was[0][0])+' to '+wkClock(N.fw[0])+', the back aisles from '+wkClock(N.was[1][0])+' to '+wkClock(N.bw[0])+'. '+wkResWords(N,true)+'.'):'')
  +(asked.length?dl('What it keeps clear',(zone==='fwd'?'Forward pick':'The aisles of those locations')+', clear of trucks from '+wkClock(s.w[0])+' to '+wkClock(s.w[1])+' ('+wkH(s.w[1]-s.w[0])+') while the robot is in it.')+dl('Why the plan asks for it',(t=>t[0].toUpperCase()+t.slice(1))(asked.map(x=>why[x]).join('; '))+'.'):dl('Why','The robots scan on every 22:00 shift. The plan asks nothing of this one'+(d===2?'; it is the last look before Monday.':'.')))
  +(zone==='fwd'&&d===1&&R.correct?dl('Added at '+wkClock(R.correct.at),wkAnd(R.correct.where)+', which a driver found full. The driver has looked, so no second person goes.'):'')
  +(s.st==='in'?dl('What it found',s.done+'.'+(s.find&&!s.find[0]?' '+s.find[1]+'.':'')+(bk?' 1 move without a booking, at '+R.book.where+'.':'')+(zone==='fwd'&&d===1&&R.correct?' '+wkAnd(R.correct.where)+(R.correct.where.length>1?' hold pallets':' holds a pallet')+' the WMS does not list.':'')):'')
  +(next?dl('What happens next',next):'')
  +'</dl>')}
/* Step 9. Moving a block by hand, from its detail: before sending only, for the forward checks, the back-aisle checks and the
   two waves. The list offers the shifts its own rules allow; the plan's own shift says so. Once moved, Put it back, where the
   plan had it, and what the move changes, worked out against the plan without this one move. */
function wkWithout(R,id){const H={...R.P.hand};delete H[id];return wkPlan(R.P.opt,R.P.V,R.planAns,{},H,R.P.rem,R.P.add)}
function wkPlanChoice(R,id){const q=wkWithout(R,id).byId[id];return q&&q.parts.length?q.parts[0].i:9}
/* Locations a plan frees before the Sat 22:00 shift starts, when the trailers come */
const wkBefore=P=>P.waves.reduce((a,w)=>a+w.parts.filter(x=>WK_SH[x.i]+8<=WK_SH[5]).reduce((b,x)=>b+x.n,0),0);
function wkHandChanges(R,p){const P=R.P,G=WK_GIVEN,V=P.V,Q=wkWithout(R,p.id),q=Q.byId[p.id],own=[],mv=[],more=[];
 const sh=x=>x&&x.parts.length?x.parts[0].i:9,end=x=>x&&x.parts.length?WK_SH[x.parts.at(-1).i]+8:null;
 const dh=(a,b)=>{const d=a-b;return Math.abs(d)===24?(d>0?'a day later':'a day sooner'):wkH(Math.abs(d))+(d>0?' later':' sooner')};
 const NM={fwd:['The forward checks',1,'the forward checks'],back:['The back-aisle checks',1,'the back-aisle checks'],w1:['Wave 1',0,'wave 1'],w2:['Wave 2',0,'wave 2'],
  look1:['The look for wave 1',0,'the look for wave 1'],look2:['The look for wave 2',0,'the look for wave 2'],setup:['Receiving set-up',0,'receiving set-up'],put:['The put-away',0,'the put-away']};
 /* What changes for the block itself; first, when its rules hold it after her shift */
 if(p.handMoved)own.push('You chose '+wkAt(WK_SH[p.handMoved.from])+'. It waits for '+wkWaitFor(P,p)+', so '+(p.parts.length?'it starts on '+wkAt(WK_SH[sh(p)]):'it is left for after Monday')+'.');
 /* Step 14: the scan's age is the popover's own bar now; what is left here is whether the move asks */
 if(p.wave&&!p.look&&p.parts.length){if(q&&q.asks&&!p.asks)own.push('It asks nothing now.');else if(p.asks&&!(q&&q.asks))own.push('It asks you: wait for a fresher scan, or send someone to look.')}
 if(p.parts.length){const e=end(p),qe=end(q),d=qe!==null&&qe!==e?', '+dh(e,qe):'';
  if(p.kind==='move'){const b=wkBefore(P),qb=wkBefore(Q);
   own.push('Its '+p.n+' locations come free by '+wkAt(e)+d+(e>WK_SH[5]?', after the Sat 22:00 shift starts, when the trailers come: '+b+' of the '+G.pallets+' are free before them.'
    :'. '+(b===G.pallets?'All '+G.pallets+' are '+(qb===G.pallets?'still':'now')+' free before the trailers come.':b+' of the '+G.pallets+' are free before the trailers come.')))}
  else own.push('Done by '+wkAt(e)+d+'.');
  /* Step 14: which scan sees it is the popover's three stages now */}
 else own.push('No shift before Monday 06:00 is open to it, so it is left for after Monday.');
 /* What moves because of it */
 for(const id of Object.keys(NM)){if(id===p.id)continue;const a=P.byId[id],b=Q.byId[id];if(!a&&!b)continue;const ai=sh(a),bi=sh(b),[nm,pl]=NM[id],v=(x,y)=>pl?y:x;
  if(ai===bi&&(a?a.parts.length:0)===(b?b.parts.length:0)&&(a?a.left:0)===(b?b.left:0))continue;
  if(ai>=9&&bi<9)mv.push([id,nm+' '+v('is','are')+' left for after Monday 06:00.']);
  else if(ai<9&&bi>=9)mv.push([id,nm+' now '+v('fits','fit')+' before Monday, on '+wkAt(WK_SH[ai])+'.']);
  else if(ai!==bi)mv.push([id,nm+' '+(ai>bi?v('moves','move')+' to '+wkAt(WK_SH[ai]):v('takes','take')+' the room on '+wkAt(WK_SH[ai]))+', '+dh(WK_SH[ai],WK_SH[bi])+''+'.']);
  else mv.push([id,nm+' '+v('is','are')+' now in '+a.parts.length+(a.parts.length===1?' part':' parts')+(a.left?', '+a.left+' left for after Monday':'')+'.'])}
 for(let i=0;i<9;i++)if(P.load[i]>V.take&&P.load[i]!==Q.load[i])more.push(wkAt(WK_SH[i])+': '+P.load[i]+' drivers off the WMS queue, '+(P.load[i]-V.take)+' over the '+V.take+' a shift.');
 if(p.kind!=='move'&&wkBefore(P)!==wkBefore(Q))more.push(wkBefore(P)+' of the '+G.pallets+' locations are free before the trailers come, '+(wkBefore(P)<wkBefore(Q)?'down':'up')+' from '+wkBefore(Q)+'.');
 const u=wkUndone(P),uq=wkUndone(Q);if(u!==uq)more.push(u?'Left undone by Monday 06:00: '+u.replace(/\.$/,'')+'.':'Nothing is left undone by Monday 06:00.');
 let others=mv.map(x=>x[1]);if(own.length+others.length+more.length>4&&mv.length>1){const n=mv.map(x=>NM[x[0]][2]);others=['Also moved: '+wkAnd(n)+'.']}
 const lines=[...own,...others,...more];if(!mv.length)lines.push('Nothing else moves.');
 return [...lines.slice(0,4),'Monday: '+wkH(P.saved)+' saved'+(Math.abs(P.saved-Q.saved)<.05?', as before.':', '+wkH(Math.abs(P.saved-Q.saved))+(P.saved<Q.saved?' less.':' more.'))]}
/* What releases a block that waits, in a few words */
function wkRelease(P,p){const w=wkWaitFor(P,p);
 if(w==='the forward checks')return 'the WMS confirms the forward checks';
 if(w==='the look')return 'the look is reported';
 if(w==='your scan'){const c=wkMyScanOf(P,p);return (p.origin==='ask'?'someone answers, or ':'')+'your scan\'s results are in'+(c?' at '+wkAt(c.results):'')}
 const n=P.nights.find(x=>w.startsWith(wkNight(x.d))),r=n?' at '+wkAt(n.results):'';
 return (p.origin==='ask'?'someone answers, or ':'')+w+' results are in'+r}
/* Step 20: Send to the floor, read at a glance. The head names the plan on one line. Then the jobs by when they reach the floor:
   Now, At shift start and When ready; the robot scans the plan asks for; what it leaves undone by Monday, only when something
   is; and the questions still open, only when some are, each with Answer, which unfolds its two tiles in place. A line is the
   hour, the job's name and who does it; a job or a scan of hers says "Placed by you" there. The lines of a group run in order of
   time, and a group with nothing in it does not show. An answer works the plan out again and the sheet follows at once. */
let wkSendQ=null;
const wkSendWho=x=>x.drivers===1?'1 driver':x.drivers+' drivers';
/* What a job that waits is created on, in a few words */
function wkSendOnce(P,p){const w=wkWaitFor(P,p);
 if(w==='the forward checks')return 'Once the WMS confirms the forward checks';
 if(w==='the look')return 'Once the look is reported';
 if(w==='room in a shift')return 'Once a shift has room';
 if(w==='your scan'){const c=wkMyScanOf(P,p);return 'Once your scan\'s results are in'+(c?', '+wkAt(c.results):'')}
 const n=P.nights.find(x=>w.startsWith(wkNight(x.d)));return 'Once '+w+' results are in'+(n?', '+wkAt(n.results):'')}
function wkSendLines(R){const P=R.P,G=WK_GIVEN,now=[],start=[],ready=[],scans=[],undone=[],you=mark(['m-hand'],'Placed by you');
 const mine=p=>p.kind==='own'||!!p.byHand||p.origin==='own';
 for(const p of P.list)if(p.id!=='lend')p.parts.forEach((x,k)=>{const t=WK_SH[x.i],l={k:p.id+':'+k,t,at:wkAt(t),name:wkTitle(P,p,k).replace(/: [^:]*pallets$/,''),who:mine(p)?you:wkSendWho(x)};
  if(wkWaits(p)){l.sub=wkSendOnce(P,p);ready.push(l)}else if(t<=WK_NOW)now.push(l);else start.push(l)});
 start.push({k:'trailers',t:WK_SH[5],at:wkAt(WK_SH[5]),name:'Receive '+G.trailers+' trailers',who:'dock crew'+(P.lend?' and '+G.short+' lent drivers':'')});
 P.nights.forEach((n,d)=>{const f=n.fwdWhy.length,b=n.backWhy.length;if(!f&&!b)return;const w=wkWin(P,d,f?'fwd':'back'),bn=n.backWhy.includes('rescan')?G.back+' disputed':(P.back?P.back.n:0)+' checked';
  scans.push({k:'night'+d,t:w[0],at:wkAt(w[0]),name:f?'Forward pick first'+(b?', then the '+bn:''):'The '+bn+' back-aisle locations',who:'results '+wkClock(n.results)})});
 for(const c of P.my.scans)scans.push({k:'my'+c.id,t:c.from,at:wkAt(c.from),name:WK_LANE[c.lane],who:you});
 /* Left undone: a line for each job the plan leaves out or she removed, and for what a job leaves for after Monday. Step 21: a
    line of moves says what it alone takes from Monday's saving, "3.2 h less saved", and the lines add up to what the plan's own
    figure lost; the moves the forward checks leave out are named after their wave. Checks stay "open at the audit". */
 const seen={m:0,c:0},K=wkUndoneKinds(P),mv=[],JOB=['w1','w2','fwd','back'];
 const add=(k,a,m,name)=>{const l={k,amt:a+(m?' moves':' checks'),name,who:'open at the audit'};undone.push(l);seen[m?'m':'c']+=a;if(m)mv.push([l,a])};
 for(const [id,m,n,name] of [['w1',1,G.empty,'Re-slot, wave 1'],['w2',1,G.notEmpty,'Re-slot, wave 2'],['fwd',0,G.fwd,'Forward checks'],['back',0,G.back,'Back-aisle checks']]){const p=P.byId[id],a=p?p.left||0:n;if(a>0)add('u'+id,a,m,name)}
 for(const p of P.list)if(p.left&&!JOB.includes(p.id))add('u'+p.id,p.left,p.kind==='move',wkCap(wkShort(p)));
 if(K.moves>seen.m){const sh=['w1','w2'].filter(id=>P.byId[id]&&P.byId[id].n<(id==='w1'?G.empty:G.notEmpty));add('um',K.moves-seen.m,1,sh.length===1?'Re-slot, wave '+sh[0][1]:'Re-slot')}
 if(K.checks>seen.c)add('uc',K.checks-seen.c,0,'Disputed locations');
 /* The shares: what the saving lost, in tenths of an hour as the plan's figure shows it, split by the lines' moves; the tenths
    left by rounding down go to the largest remainders, so the lines add up to the figure */
 if(mv.length){const T=Math.max(0,Math.round(G.saving*10)-Math.round(P.saved*10)),all=mv.reduce((n,x)=>n+x[1],0),raw=mv.map(x=>T*x[1]/all),t=raw.map(Math.floor);let r=T-t.reduce((n,x)=>n+x,0);
  raw.map((x,i)=>[x-t[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).forEach(([,i])=>{if(r>0){t[i]++;r--}});
  mv.forEach(([l],i)=>{l.who=wkH(t[i]/10)+' less saved'})}
 const byT=(a,b)=>a.t-b.t;[now,start,ready,scans].forEach(a=>a.sort(byT));
 return {now,start,ready,scans,undone}}
/* A question in the sheet: its short name and what leaving it open means */
function wkSendQName(q){return q.kind==='dock'?wkAt(WK_SH[5])+': lend '+WK_GIVEN.short+' drivers to the dock?':wkQForm(q)}
function wkSendQLeft(q){if(q.kind==='wave')return 'Left open: it waits for the scan';
 if(q.kind==='clear')return 'Left open: no, a person looks at each one';
 if(q.kind==='dock')return 'Left open: the supervisor decides by '+wkClock(WK_SH[5]+(wkCtx||wk).rule.wait/60);
 return wkQLeft(q).replace(/^Left open, /,'Left open: ')}
const wkSendLine=l=>'<li class="sp-wksl" data-sk="'+l.k+'"><span class="sp-wkst">'+(l.at||l.amt)+'</span><span class="sp-wksn">'+l.name+'</span><span class="sp-wksw">'+l.who+'</span>'+(l.sub?'<span class="sp-wksub">'+l.sub+'</span>':'')+'</li>';
const wkSendGroup=(key,name,count,lines,cls)=>'<section class="sp-wksg'+(cls?' '+cls:'')+'" data-sk="g-'+key+'" aria-labelledby="sp-wksg-'+key+'"><div class="sp-wksgl"><h3 id="sp-wksg-'+key+'">'+name+'</h3><p>'+count+'</p></div><ul class="sp-wksgli">'+lines+'</ul></section>';
function wkSendBody(R){const L=wkSendLines(R),jobs=a=>a.length===1?'1 job':a.length+' jobs',g=[],qs=wkOpenQs(R);if(wkSendQ&&!qs.some(q=>q.id===wkSendQ))wkSendQ=null;
 if(L.now.length)g.push(wkSendGroup('now','Now',jobs(L.now),L.now.map(wkSendLine).join('')));
 if(L.start.length)g.push(wkSendGroup('start','At shift start',jobs(L.start),L.start.map(wkSendLine).join('')));
 if(L.ready.length)g.push(wkSendGroup('ready','When ready',jobs(L.ready),L.ready.map(wkSendLine).join('')));
 if(L.scans.length)g.push(wkSendGroup('scans','Robot scans',L.scans.length+' asked for',L.scans.map(wkSendLine).join('')));
 if(L.undone.length)g.push(wkSendGroup('undone','Left undone','by '+wkAtW(WK_END).split(' ')[0],L.undone.map(wkSendLine).join(''),'sp-wksu'));
 if(qs.length)g.push(wkSendGroup('q','Questions',qs.length+' open, '+(qs.length===1?'it does not hold':qs.length===2?'neither holds':'none holds')+' the plan up',qs.map(q=>{const on=wkSendQ===q.id,n=wkSendQName(q);
  return '<li class="sp-wksqi" data-sk="q-'+q.id+'"><div class="sp-wksqh"><p class="sp-wksqt"><strong>'+n+'</strong><span class="meta">'+wkSendQLeft(q)+'</span></p>'
   +'<button type="button" class="link sp-wksqa" data-act="wksq" data-q="'+q.id+'" aria-expanded="'+on+'" aria-controls="sp-wksqb-'+q.id+'" aria-label="Answer: '+n+'">Answer</button></div>'
   +(on?'<div class="sp-wksqb" id="sp-wksqb-'+q.id+'">'+wkQTiles(R,q)+'</div>':'')+'</li>'}).join(''),'sp-wksq'));
 return g.join('')}
function wkSendHTML(R){const m=wkMineOf(wk,wk.mine);
 return '<div class="sp-dhead sp-wkshead"><h2 id="sp-wksh" tabindex="-1" autofocus>Send to the floor</h2><p class="sp-wksendname">'+wkEsc(wkNameOf(wk))+(m?', made from '+WK_OPT[wk.opt]:'')+'</p></div>'
  +'<div class="sp-wksendbody">'+wkSendBody(R)+'</div>'
  +'<div class="acts sp-wksendacts"><p class="meta">Nothing reaches a handheld before its time.</p>'+btn('wkcancel','Cancel','btn')+btn('wksendgo','Send to the floor','btn go')+'<p class="sp-sr" role="status" id="sp-wkssay"></p></div>'}
/* The sheet drawn again in place. With motion, about 240 ms: each group takes its new height and the sheet with it; within a
   group the lines that stay slide to their new place and the new ones fade in; a group that comes unfolds, one that goes folds
   away. Under reduced motion it is drawn at once. */
function wkSendSnap(){const d=$('wksend');if(!d||!d.open||wkReduced())return null;const g=new Map(),l=new Map();
 d.querySelectorAll('.sp-wksendbody>.sp-wksg').forEach((s,k)=>{const r=s.getBoundingClientRect();g.set(s.dataset.sk,{k,h:r.height,html:s.outerHTML});
  s.querySelectorAll('.sp-wksgli>[data-sk]').forEach(e=>{const q=e.getBoundingClientRect();l.set(e.dataset.sk,[s.dataset.sk,q.left-r.left,q.top-r.top])})});return {g,l,order:[...g.keys()]}}
function wkSendDraw(snap){const d=$('wksend'),body=d&&d.querySelector('.sp-wksendbody');if(!body||!d.open)return;const st=body.scrollTop;body.innerHTML=wkSendBody(wkNow());body.scrollTop=st;
 if(!snap)return;const ease='cubic-bezier(.22,.75,.2,1)',T=240,clip=(e,a)=>{e.style.overflow='clip';a.finished.finally(()=>{e.style.overflow=''})};
 const now=new Map([...body.querySelectorAll(':scope>.sp-wksg')].map(s=>[s.dataset.sk,s]));
 /* the groups that go: a copy of each folds away where it was */
 snap.order.forEach((key,k)=>{if(now.has(key))return;const after=snap.order.slice(k+1).map(x=>now.get(x)).find(Boolean),w=document.createElement('div');w.innerHTML=snap.g.get(key).html;
  const gh=w.firstElementChild;gh.removeAttribute('data-sk');gh.removeAttribute('aria-labelledby');gh.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));gh.inert=true;gh.setAttribute('aria-hidden','true');
  body.insertBefore(gh,after||null);const a=gh.animate([{height:snap.g.get(key).h+'px',opacity:1},{height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px'}],{duration:T,easing:ease});clip(gh,a);a.finished.finally(()=>gh.remove())});
 now.forEach((s,key)=>{const was=snap.g.get(key),h=s.getBoundingClientRect().height;
  if(!was){const a=s.animate([{height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px'},{height:h+'px',opacity:1}],{duration:T,easing:ease});clip(s,a);return}
  if(Math.abs(was.h-h)>.5){const a=s.animate([{height:was.h+'px'},{height:h+'px'}],{duration:T,easing:ease});clip(s,a)}
  const r=s.getBoundingClientRect();
  s.querySelectorAll('.sp-wksgli>[data-sk]').forEach(e=>{const o=snap.l.get(e.dataset.sk),q=e.getBoundingClientRect();
   if(!o||o[0]!==key){e.animate([{opacity:0},{opacity:1}],{duration:200,delay:60,easing:'ease-out',fill:'backwards'});return}
   const dx=o[1]-(q.left-r.left),dy=o[2]-(q.top-r.top);if(Math.abs(dx)>.5||Math.abs(dy)>.5)e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:T,easing:ease})})})}
/* Answer: its two tiles unfold in place, one question at a time; a second press folds them */
function wkSendAsk(q){const d=$('wksend');if(!d)return;const was=wkSendQ,el=was&&$('wksqb-'+was),fo=()=>{wkSendQ=was===q?null:q;wkSendDraw(null);
  const t=wkSendQ&&$('wksqb-'+wkSendQ);if(t){if(wkReduced())t.scrollIntoView({block:'nearest'});else{wkUnfold(t,0);let seen=false;const see=()=>{if(seen||!t.isConnected)return;seen=true;t.removeEventListener('animationend',end);t.scrollIntoView({block:'nearest',behavior:'smooth'})},end=e=>{if(e.target===t)see()};t.addEventListener('animationend',end);setTimeout(see,320)}}
  d.querySelector('[data-act=wksq][data-q="'+q+'"]')?.focus({preventScroll:true})};
 if(el&&!wkReduced()){wkFoldEl(el,0);let done=false;const go=()=>{if(!done){done=true;fo()}};el.addEventListener('animationend',go,{once:true});setTimeout(go,260)}else fo()}
/* An answer in the sheet: the plan worked out again at once and the sheet following; the focus on the next question's Answer,
   or on Send to the floor when none is left. No view transition here: the sheet covers the page. */
function wkSendAnswer(q,v){const d=$('wksend');if(!d)return;const k=wkOpenQs(wkNow()).findIndex(x=>x.id===q),snap=wkSendSnap();
 wkAnswer(q,v);wkUpdate();wkSendQ=null;wkSendDraw(snap);
 const qs=wkOpenQs(wkNow()),nx=qs.length?(qs[k]||qs[0]):null,f=nx?d.querySelector('[data-act=wksq][data-q="'+nx.id+'"]'):d.querySelector('[data-act=wksendgo]');
 if(f){f.focus({preventScroll:true});f.scrollIntoView({block:'nearest'})}
 const R=wkNow(),Q=wkQuestions(R).find(x=>x.id===q),A=Q&&Q.a.find(x=>x[0]===v),say=A?A[1]+'. '+wkCap(String(A[3]||A[2]).replace(/<[^>]+>/g,'')).replace(/\.?$/,'.'):'Answered.';
 /* said inside the sheet too, as the page behind it is not read while the sheet is open */
 wkAnnounce(say);const sy=$('wkssay');if(sy)sy.textContent=say}
/* Closed with Escape or Cancel after an answer drew the bar again: the focus goes back to Review and send */
function wkSendClosed(){const d=$('wksend');if(!d||d.returnValue==='sent')return;const a=document.activeElement;
 if(!a||a===document.body||!a.isConnected||d.contains(a))root.querySelector('#sp-wkcommit [data-act=wksend]')?.focus({preventScroll:true})}
/* The calendars in the page's menu, for this case */
function wkCals(){const cals=$('cals');if(!cals||!wk)return;const A=wkAddOf(wk),nS=3+A.filter(x=>x.kind==='scan').length,nJ=A.filter(x=>x.kind==='job').length,sig=nS+'/'+nJ;
 const c=(k,glyph,label,n)=>'<button type="button" class="pl-cal" data-wkcal="'+k+'" aria-pressed="'+wk.show[k]+'"><span class="bx" aria-hidden="true"></span><i class="kind '+glyph+'" aria-hidden="true"></i><span class="nm">'+label+'</span><span class="n">'+(n??'')+'</span></button>';
 if(!calsWk||!cals.firstChild||cals.dataset.wksig!==sig){cals.innerHTML='<p class="ngl" id="sp-calH1">Jobs</p><div class="pl-cals" role="group" aria-labelledby="sp-calH1">'+c('disc','k-stock','Discrepancies',WK_GIVEN.fwd+WK_GIVEN.back)+c('reslot','k-disp','Re-slot',WK_GIVEN.pallets)+c('inbound','sp-kin','Inbound',WK_GIVEN.trailers)+'</div><p class="ngl" id="sp-calH2">Also on the plan</p><div class="pl-cals" role="group" aria-labelledby="sp-calH2">'+c('scans','k-pass','Robot scans',nS)+(nJ?c('mine','k-own','Your jobs',nJ):'')+c('queue','k-shift','WMS queue')+'</div>';cals.dataset.wksig=sig;calsWk=true}
 else cals.querySelectorAll('[data-wkcal]').forEach(b=>b.setAttribute('aria-pressed',String(wk.show[b.dataset.wkcal])))}
const wkTrail=()=>'<nav class="pl-crumb" aria-label="Where you are"><span>All sites</span><span aria-hidden="true">›</span><h1>North</h1></nav>';
/* ===== Step 22: the other three levels for the shift that is running =====
   A level decides what the columns are, and nothing else. Network: the sites. Site: its areas and People, as before. Area: the
   aisles of one area, and People. Aisle: one aisle, and beside it the aisle seen from the side. Rows are shifts at every level;
   the title, the time control, the handover line, the key and the bar stay as they are. The three are drawn for the draft with
   This shift in view, from the plan; anywhere else a level shows its card, which leads back to Site. Site is drawn by the code
   above, as it was. One shape is one location, drawn in the state its work is in, with the marks of the page's key. */
/* Forward pick's four aisles, fixed sample data that adds up to the plan (62, 48, 14, 30 and 11): destinations for the re-slot in
   wave 1 and wave 2, locations to check, and how many of those are destinations */
const WK_AISLES=[['F-01',11,3,6,2],['F-02',12,4,9,4],['F-03',14,4,10,5],['F-04',11,3,5,0]].map(([id,w1,w2,chk,first])=>({id,w1,w2,chk,first}));
/* F-03 seen from the side: 24 bays, levels A to D with A at the bottom. The 4 of wave 2 among its destinations take F-03-12-A,
   the first of the last 5 moves of the re-slot, which are wave 2's (Saturday 22:04) */
const WK_F03={id:'F-03',bays:24,levels:['D','C','B','A'],chk:['03-A','05-B','07-A','09-C','12-B','14-A','16-D','19-A','21-B','23-C'],
 dst:['02-A','03-A','04-B','06-A','07-A','08-B','10-A','11-C','12-A','13-C','14-A','15-B','17-A','19-A','20-B','21-B','22-A','24-A'],w2:['12-A','15-B','20-B','22-A']};
/* The network's other four sites, fixed sample data: size, drivers a shift, the header's lines, the one job under way and the
   drivers it takes off the WMS queue */
const WK_SITES=[{name:'Midlands',size:'32,000',crew:22,line:'38 pallets to re-slot',chk:64,off:1,job:{layer:'disc',kind:'check',title:'Check 24 forward locations',st:[['m-match',14],['m-sent',4],['m-wait',6]],line:['m-match','14 of 24 confirmed by the WMS']}},
 {name:'South',size:'28,000',crew:20,line:'12 trailers on Saturday',chk:22,off:0,job:null},{name:'West',size:'36,000',crew:25,line:'Nothing waiting',chk:0,off:0,job:null},
 {name:'Scotland',size:'21,000',crew:18,line:'9 trailers on Sunday',chk:41,off:2,job:{layer:'reslot',kind:'move',title:'Re-slot: 20 pallets',st:[['m-match',6],['m-sent',2],['m-wait',12]],line:['m-match','6 of 20 confirmed by the WMS']}}];
/* The stages of a location's work, the furthest along first, with the words a strip's name uses */
const WK_STAGES=[['m-ok','seen by the next scan'],['m-match','confirmed by the WMS'],['m-sent','reported'],['m-wait','assigned'],['m-plan','planned']];
/* The level drawn in the page now, or null for Site and for a level shown as its card */
function wkLv(){if(!wk||wkCtx||!wk.ghost||wk.sent||caseName!=='weekend')return null;const t=wk.clock,r=wkClockRow(t);return r<9&&wkEndOf(t)<=WK_SH[r]+8+WK_EPS?wk.ghost:null}
/* A strip: one small shape for each location, in the state of its work, the furthest along first; its name says the same */
function wkStrip(st){const by=WK_STAGES.map(([c,w])=>[c,w,st.filter(x=>x[0]===c).reduce((a,x)=>a+x[1],0)]).filter(x=>x[2]>0),n=by.reduce((a,x)=>a+x[2],0);if(!n)return '';
 const name=n+(n===1?' location':' locations')+(by.length===1?(n===1?', ':', all ')+by[0][1]:': '+by.map(x=>x[2]+' '+x[1]).join(', '));let k=0;
 return '<span class="sp-wkshp" role="img" aria-label="'+name+'">'+by.map(([c,,m])=>'<span class="'+c+'">'+'<i></i>'.repeat(m).replace(/<i>/g,()=>'<i style="--k:'+(k++)+'">')+'</span>').join('')+'</span>'}
/* Forward pick on the running shift, from the plan. A job whose locations are known, the forward checks or a re-slot wave in one
   piece, splits into the four aisles; any other, and her own jobs there, is drawn once across them. The menu's layers apply. */
function wkLvArea(R){const P=R.P,i=wkClockRow(R.t),sh=wk.show,split=[],across=[],on=p=>p.kind==='check'?sh.disc:p.kind==='move'?sh.reslot:sh.inbound;
 for(const p of P.list){if(p.lane!=='fwd'||p.id==='lend'||p.kind==='own'||!on(p))continue;
  p.parts.forEach((x,k)=>{if(x.i===i)(p.parts.length===1&&(p.id==='fwd'&&p.n===WK_GIVEN.fwd||p.wave&&wkLvWave(p,WK_AISLES[0])!==null)?split:across).push({p,k,x})})}
 if(sh.mine)for(const p of P.my.jobs)if(p.lane==='fwd'&&p.parts[0].i===i)across.push({p,k:0,x:p.parts[0]});
 const scans=sh.scans?P.my.scans.filter(c=>c.i===i&&c.lane==='fwd'):[],all=[...split,...across];
 const kinds=new Set(all.map(j=>j.p.kind)),qual=kinds.has('own')?', your jobs included':kinds.has('move')?(kinds.has('check')?' on checks and re-slot':' on re-slot'):' on checks';
 return {i,split,across,scans,jobs:all.length,drivers:all.reduce((a,j)=>a+(j.x.drivers||0),0),hours:all.reduce((a,j)=>a+j.x.n*j.p.per/60,0),qual,
  fwd:split.find(j=>j.p.id==='fwd')||null,crew:i<3?WK_GIVEN.weekday:P.V.crew}}
/* A wave's share of an aisle. Wave 1 has all its destinations once the forward checks are in the plan; without them it moves
   only into the locations the scan saw empty, and the aisle's disputed destinations wait (11 in all, so 37 of the 48). */
const wkLvWave=(p,a)=>p.wave===2?(p.n===WK_GIVEN.notEmpty?a.w2:null):p.n===WK_GIVEN.empty?a.w1:p.n===WK_GIVEN.empty-WK_GIVEN.dest?a.w1-a.first:null;
/* An aisle's share of a job that splits, and what the aisle holds for the re-slot in this plan */
const wkLvShare=(j,a)=>j.p.id==='fwd'?a.chk:wkLvWave(j.p,a);
const wkLvDest=(P,a)=>P.waves.reduce((n,w)=>n+(wkLvWave(w,a)??(w.wave===2?a.w2:a.w1)),0);
/* F-03 on the running shift: its share of each job that splits, the hours and drivers of those, and its locations */
function wkLvAisle(R,A){const a=WK_AISLES[2],P=R.P,sh=wk.show,w1=P.waves.find(w=>w.wave===1),w2=P.waves.find(w=>w.wave===2);
 /* the destinations of this plan: wave 2's four, and wave 1's, all of them or only those the scan saw empty */
 const in1=d=>!!w1&&!WK_F03.w2.includes(d)&&(w1.n===WK_GIVEN.empty||!WK_F03.chk.includes(d)),in2=d=>!!w2&&WK_F03.w2.includes(d);
 const chk=A.fwd?WK_F03.chk:[],dst=sh.reslot?WK_F03.dst.filter(d=>in1(d)||in2(d)):[],first=chk.filter(c=>dst.includes(c));
 return {a,chk,dst,first,hours:A.split.reduce((h,j)=>h+wkLvShare(j,a)*j.p.per/60,0),drivers:A.split.reduce((n,j)=>n+(j.x.drivers||0),0)}}
/* Each level's head: the line above the title with the place, the title as it is, and the lead from what is in view */
function wkLvHead(R,g){const at=wkAtW(wk.clock),A=g==='network'?null:wkLvArea(R),X=g==='aisle'?wkLvAisle(R,A):null;
 const where=g==='network'?'All sites, ':g==='area'?'North, Forward pick, ':'North, Forward pick, F-03, ';
 /* At Network a plan belongs to a site, so there is no chip; the line keeps its height */
 const chip=g==='network'?wkChip(wk).replace('class="sp-wkchip','aria-hidden="true" class="sp-wklvoff sp-wkchip'):wkChip(wk);
 let lead;
 if(g==='network')lead='Five sites on this shift. Two are under way, and North has a draft that runs to '+wkAtW(WK_END)+'.';
 else if(g==='area'){const mv=A.split.filter(j=>j.p.wave).reduce((n,j)=>n+j.x.n,0);
  lead=A.fwd?'Forward pick: '+A.fwd.x.n+' locations to check in four aisles. The '+WK_GIVEN.dest+' re-slot destinations go first.':mv?'Forward pick: '+mv+' pallets to re-slot in four aisles.':A.jobs?'Forward pick: '+wkPl(A.jobs,'job','jobs')+' on this shift.':'Forward pick: nothing on this shift.'}
 else{const mv=A.split.filter(j=>j.p.wave).reduce((n,j)=>n+wkLvShare(j,X.a),0);
  lead=X.chk.length?'F-03: '+X.chk.length+' locations to check.'+(X.first.length?' The '+X.first.length+' re-slot destinations go first.':''):mv?'F-03: '+wkPl(mv,'pallet','pallets')+' to re-slot.':'F-03: nothing on this shift.'}
 return '<p class="meta num sp-wksmall" id="sp-wkst" tabindex="-1"><span>'+where+at+'</span>'+chip+'</p><h1 class="sp-wktitle">'+wkTitleOf()+'</h1><p class="lede sp-wkintro">'+lead+'</p>'}
/* The figures: three tiles in the page's own form [key, number, caption, small line, short form, the caption's second part] */
function wkLvTiles(R,g){const P=R.P,G=WK_GIVEN;
 if(g==='network'){const N=wkLvNorth(R),S=WK_SITES.filter(s=>s.job&&wk.show[s.job.layer]).length;
  return [['sites','5 sites','in view','',''],['jobs',wkPl(N.jobs.length+S,'job','jobs'),'this shift','',''],['drivers',(N.off+WK_SITES.reduce((a,s)=>a+s.off,0))+' of '+(N.crew+WK_SITES.reduce((a,s)=>a+s.crew,0)),'drivers off their WMS queues','','off their WMS queues']]}
 const A=wkLvArea(R);
 if(g==='area')return [['jobs',wkPl(A.jobs,'job','jobs'),'this shift, in 4 aisles','',''],['drivers',A.drivers+' of '+A.crew,'drivers off the WMS queue','','off the WMS queue'],['vhours',wkH(A.hours),'driver hours','','driver hours',A.qual]];
 const X=wkLvAisle(R,A),n=X.chk.length,mv=A.split.filter(j=>j.p.wave).reduce((s,j)=>s+wkLvShare(j,X.a),0);
 return [n||!mv?['locs',n?n+' locations':'None','to check this shift','',n?'to check':'']:['locs',wkPl(mv,'pallet','pallets'),'to re-slot this shift','','to re-slot'],
  ['dest',n?X.first.length+' of '+n:'None',n?'are re-slot destinations':'to check first','',n?'re-slot destinations':''],['vhours',wkH(X.hours),'driver hours','','driver hours',' in this aisle']]}
function wkLvLine(R,g){const fig=x=>'<div class="sp-wkfig" data-wkline="'+x[0]+'"><strong>'+x[1]+'</strong><span class="sp-wkcapl"><span class="sp-wkcap">'+x[2]+'</span>'+(x[5]?'<span class="sp-wkcapq">'+x[5]+'</span>':'')+'</span>'+(x[3]?'<span class="sp-wkcap2">'+x[3]+'</span>':'')+'</div>';
 let ages;if(g==='network')ages=['Last scans 9 to 12 h old'];
 else{const P=R.P,V=P.V,s=wkFreshest(V,WK_NOW),feed=(60+Math.round((WK_NOW%1)*60)-V.feed)%60;
  ages=['Last scan '+wkH(WK_NOW-s.seen)+' old, '+(feed?'WMS feed '+feed+' min old':'WMS feed just in'),P.w1age!==null?'Wave 1 rests on a scan '+wkH(P.w1age)+' old':P.w1&&P.w1.look?"Wave 1 rests on a person's look":'']}
 return '<div class="sp-wkfigs">'+wkLvTiles(R,g).map(fig).join('')+'</div><p class="sp-wkages" data-wkline="ages">'+ages.filter(Boolean).map(x=>'<span>'+x+'</span>').join('')+'</p>'}
/* North at Network: the plan's jobs on the running shift as Site draws them, and the drivers they take off the WMS queue */
function wkLvNorth(R){const P=R.P,i=wkClockRow(R.t),sh=wk.show,on=p=>p.kind==='check'?sh.disc:p.kind==='move'?sh.reslot:sh.inbound,jobs=[];
 for(const p of P.list)if(p.id!=='lend'&&p.kind!=='own'&&on(p))p.parts.forEach((x,k)=>{if(x.i===i)jobs.push({p,k,x})});
 if(sh.mine)for(const p of P.my.jobs)if(p.parts[0].i===i)jobs.push({p,k:0,x:p.parts[0]});
 const c=wkCrewOff(R,i);return {i,jobs,off:c.n,crew:c.crew}}
/* A card at a level: the job's own card, which opens the job's panel at the level it is pressed */
function wkLvCard(R,key,at,glyph,title,strip,sub,marks,vt){const ch=wkChosen(key)&&wk.at===at;
 return '<button type="button" class="pl-task'+(R.sent?'':' plan')+(ch?' sp-wkchosen':'')+'" data-act="wkopen" data-wk="'+key+'" data-wkat="'+at+'" aria-haspopup="dialog" aria-expanded="'+ch+'" data-wkvt style="--vt:'+vt+'"><b><i class="kind '+wkGlyph(glyph)+'" aria-hidden="true"></i>'+title+'</b>'+strip+(sub?'<span class="meta">'+sub+'</span>':'')+marks.map(m=>wkMark(m[0],m[1])).join('')+'</button>'}
/* A job whose card is the same as at Site, her own and anything that is not split: drawn as Site draws it */
const wkLvWhole=(R,j)=>wkBlock(R,j.p,j.k);
/* A cell with its column and, for a cell across columns, its row under the aisles' own cells */
const wkLvCell=(col,html,extra='')=>'<div class="sp-wkcell'+extra+'" style="grid-column:'+col+'">'+html+'</div>';
/* The people line of a level: how many drivers its jobs take off the WMS queue */
const wkLvPpl=(top,line)=>'<div class="sp-wknote" data-wkvt style="--vt:wk-ppl-'+wkClockRow(wk.clock)+'"><strong>'+top+'</strong>'+(line?'<span class="meta">'+line+'</span>':'')+'</div>';
/* The handover line: Area and Aisle say where the forward checks start and go on as at Site; Network counts the sites */
function wkLvBand(R,i,g,open){let h=wkBand(R,i,{live:true,fut:false,open});
 if(g==='area'||g==='aisle'){const names=[...new Set(wkLvArea(R).split.map(j=>wkShort(j.p)))],at=g==='area'?' in 4 aisles':' in F-03';if(!names.length)return h;
  /* one job that splits: "forward checks, in 4 aisles"; with others starting too, the place follows its own name */
  return h.replace(/(<span class="sp-wkhol">Starts:<\/span> <span class="sp-wkhov">)([^<]*?)\.<\/span>/,(m,a,v)=>a+(names.length===1&&v===names[0]?v+(g==='area'?',':'')+at:names.reduce((w,n)=>w.replace(n,n+at),v))+'.</span>')}
 const N=wkLvNorth(R),P=R.P,start=P.list.filter(p=>p.id!=='lend'&&p.kind!=='own'&&p.parts.some(x=>x.i===i)).length+P.my.jobs.filter(p=>p.parts[0].i===i).length,q=wkOpenQs(R).length;
 const parts=[['Under way','2 jobs at 2 sites'],...(start?[['Starts',wkPl(start,'job','jobs')+' at North']]:[]),...(q?[['Open',wkPl(q,'question','questions')+' at North']]:[])];
 return h.replace(/<span class="sp-wkhotxt">[\s\S]*?<\/span><\/p>/,'<span class="sp-wkhotxt">'+parts.map(([l,v])=>'<span class="sp-wkhop"><span class="sp-wkhol">'+l+':</span> <span class="sp-wkhov">'+v+'.</span></span>').join(' ')+'</span></p>')}
/* The header of a column, as Site draws its lanes; at Network the site's size beside its name, North's name a link to Site */
const wkLvTop=(name,meta,m,lvk)=>'<div class="pl-top" data-lvk="'+lvk+'"><strong>'+name+'</strong><span class="meta">'+meta+'</span>'+(m||'')+'</div>';
function wkLvTops(R,g,gs){const P=R.P,G=WK_GIVEN,tops=[],aisleTop=a=>{const d=wkLvDest(P,a);return wkLvTop(a.id,d?d+' destinations for the re-slot':'No re-slot in this plan',wkMark('m-new',P.fwd?a.chk+' locations to check':a.chk+' disputed, not checked this weekend'),a.id)};
 if(g==='area')tops.push(...WK_AISLES.map(aisleTop),wkLvTop('People',G.weekday+' drivers a shift, '+P.V.crew+' at the weekend','','ppl'));
 else if(g==='aisle')tops.push(aisleTop(WK_AISLES[2]),wkLvTop('F-03, seen from the aisle','24 bays across, 4 levels up. Each cell is one location.','','side'));
 else{const nd=P.waves.reduce((a,w)=>a+w.n,0),nc=(P.fwd?G.fwd:0)+(P.back?G.back:0),size=s=>'<span class="sp-wklvsize">'+s+' locations</span>';
  tops.push(wkLvTop('<button type="button" class="link sp-wklvsite" data-act="wklevel" data-level="site" aria-label="North, at Site level">North</button>'+size('40,000'),(nd?nd+' pallets to re-slot, ':'')+G.trailers+' trailers',nc?wkMark('m-new',nc+' locations to check'):'','North'),
   ...WK_SITES.map(s=>wkLvTop(s.name+size(s.size),s.line,s.chk?wkMark('m-new',s.chk+' locations to check'):'',s.name)))}
 return '<div class="pl-tops sp-wktops" style="'+gs+(wk.topsH?';min-height:'+wk.topsH+'px':'')+'"><div></div>'+tops.join('')+'</div>'}
/* F-03 seen from the side: one cell for each location, level D at the top; each cell says its name and what its work is */
function wkLvGrid(X){const F=WK_F03,mark=(loc)=>{const c=X.chk.includes(loc),d=X.dst.includes(loc);return c&&d?['sp-wkagfirst','re-slot destination, checked first']:c?['sp-wkagchk','to check']:d?['sp-wkagdst','re-slot destination']:['','']};
 let cells='';for(const lv of F.levels){cells+='<span class="sp-wkaglv" aria-hidden="true">'+lv+'</span>';
  for(let b=1;b<=F.bays;b++){const loc=String(b).padStart(2,'0')+'-'+lv,[c,w]=mark(loc);cells+='<span class="sp-wkagc'+(c?' '+c:'')+'" role="img" aria-label="F-03-'+loc+(w?', '+w:'')+'" style="--k:'+(b-1)+'">'+(c==='sp-wkagchk'||c==='sp-wkagfirst'?'<i></i>':'')+'</span>'}}
 cells+='<span aria-hidden="true"></span>';for(let b=1;b<=F.bays;b++)cells+='<span class="sp-wkagbay" aria-hidden="true">'+(b===1||b%2===0?String(b).padStart(2,'0'):'')+'</span>';
 const k=(c,w)=>'<span class="sp-wkagk"><span class="sp-wkagc '+c+'" aria-hidden="true">'+(c!=='sp-wkagdst'?'<i></i>':'')+'</span>'+w+'</span>';
 return '<div class="sp-wkaisle" data-lvk="grid" role="group" aria-label="F-03 seen from the aisle, 24 bays and 4 levels"><div class="sp-wkagrid">'+cells+'</div><div class="sp-wkagkey" aria-hidden="true">'+k('sp-wkagchk','To check')+k('sp-wkagdst','Re-slot destination')+k('sp-wkagfirst','Re-slot destination, checked first')+'</div></div>'}
/* The sheet of a level: the column headers, the running shift's row and, at Area, the line that says the plan goes on. At Aisle
   and Network the row takes that line's room, so the sheet keeps Site's height. */
function wkLvDiary(R,g){const i=wkClockRow(R.t),P=R.P,n=g==='aisle'?2:5,gs='grid-template-columns:84px '+(g==='aisle'?'minmax(0,1fr) minmax(0,3fr)':'repeat(5,minmax(0,1fr))'),open=wk.ho.has(i);
 const mh=(wkRowH(R,i)||0)+(g==='area'?0:wkGoesH()),stripes=Array.from({length:n},(_,k)=>'<div class="pl-col" style="grid-column:'+(k+2)+'"></div>').join('');
 const now='<div class="sp-wknowbox" aria-hidden="true"><div class="pl-now" data-wkvt style="--vt:wk-now"><span>'+wkClock(R.t)+'</span></div></div>';
 let cells='',scanrow=false;
 if(g==='network'){const N=wkLvNorth(R);
  cells+=wkLvCell(2,N.jobs.length?N.jobs.map(j=>{const p=j.p,own=p.kind==='own',loc=p.kind==='check'||p.kind==='move';
    return wkLvCard(R,p.id+':'+j.k,'North',own?'own':p.kind,own?wkEsc(p.own.name):wkTitle(P,p,j.k),loc?wkStrip([['m-plan',j.x.n]]):'',own?wkJobSub(p.own.people,p.each):'',wkPartMarks(R,p,j.k),'wk-lvn-'+p.id+'-'+j.k)}).join('')+wkLvPpl(N.off+' of '+N.crew+' off the WMS queue',''):'<p class="meta sp-wklvnone">Nothing on this shift</p>');
  WK_SITES.forEach((s,k)=>{const j=s.job&&wk.show[s.job.layer]?s.job:null;
   cells+=wkLvCell(k+3,(j?'<div class="pl-task sp-wklvsample" data-lvk="c:'+s.name+'" data-wkvt style="--vt:wk-lvs-'+k+'"><b><i class="kind '+wkGlyph(j.kind)+'" aria-hidden="true"></i>'+j.title+'</b>'+wkStrip(j.st)+wkMark(j.line[0],j.line[1])+'</div>':'')
    +(s.off?'<div class="sp-wknote"><strong>'+s.off+' of '+s.crew+' off the WMS queue</strong></div>':j?'':'<p class="meta sp-wklvnone">Nothing on this shift</p>'))})}
 else{const A=wkLvArea(R),X=g==='aisle'?wkLvAisle(R,A):null,mine=A.across.map(j=>wkLvWhole(R,j)).join('')+A.scans.map(c=>wkMyScanLine(R,c)).join('');
  if(g==='area'){WK_AISLES.forEach((a,k)=>{cells+=wkLvCell(k+2,A.split.map(j=>{const s=wkLvShare(j,a),c=j.p.id==='fwd';
     return wkLvCard(R,j.p.id+':'+j.k,a.id,j.p.kind,c?'Check '+s+' locations':'Re-slot, wave '+j.p.wave+': '+s+' pallets',wkStrip([['m-plan',s]]),c&&a.first?a.first+' destinations first':'',[],'wk-lva-'+j.p.id+'-'+a.id)}).join(''),mine?' sp-wkstrip':'')});
   if(mine){scanrow=true;cells+=wkLvCell('2 / 6',mine,' sp-wkjobs')}
   cells+=wkLvCell(6,wkLvPpl(A.drivers?A.drivers+' of '+A.crew+' off the WMS queue':'None planned',wk.show.queue?(A.drivers?A.crew-A.drivers+' stay':'Nobody leaves the WMS queue'):''))}
  else{const own=A.split.map(j=>{const s=wkLvShare(j,X.a),c=j.p.id==='fwd';
     return wkLvCard(R,j.p.id+':'+j.k,'F-03',j.p.kind,c?'Check '+s+' locations':'Re-slot, wave '+j.p.wave+': '+s+' pallets','',c&&X.first.length?X.first.length+' disputed destinations first':'',wkPartMarks(R,j.p,j.k),'wk-lva-'+j.p.id+'-F-03')}).join('');
   cells+=wkLvCell(2,own+mine+(A.split.length?wkLvPpl(wkPl(X.drivers,'driver','drivers')+', about '+wkH(X.hours)+' here',''):''))+wkLvCell(3,wkLvGrid(X))}}
 const cls='pl-grid sp-wkrow sp-wklive'+(open?' sp-wkopen':'')+(scanrow?' sp-wkscanrow':'');
 const row='<div class="'+cls+'" data-shift="'+i+'" data-wkvt style="--vt:wk-row-'+i+';'+gs+(mh?';min-height:'+mh+'px':'')+'">'+stripes+wkLvBand(R,i,g,open)+now+cells+'</div>';
 const goes=g==='area'?'<div class="sp-wkgoes" data-wkvt style="--vt:wk-goes"><p>The plan goes on to '+wkAt(WK_END)+'.</p>'+btn('wkrangeall','Show to the deadline','btn sm')+'</div>':'';
 return '<div class="sp-wksheet" data-lv="'+g+'">'+wkLvTops(R,g,gs)+row+goes+'</div>'}
/* The height of the line that says the plan goes on, at the sheet's width, measured once for each width */
let wkGoesM=null;
function wkGoesH(){const host=$('wkdiary'),w=host?host.clientWidth:0;if(!w)return 0;if(wkGoesM&&wkGoesM[0]===w)return wkGoesM[1];
 const m=document.createElement('div');m.className='pl-lanes sp-wkcal';m.setAttribute('aria-hidden','true');m.style.cssText='position:absolute;left:-99999px;top:0;width:'+w+'px;visibility:hidden;pointer-events:none';
 m.innerHTML='<div class="sp-wksheet"><div class="sp-wkgoes"><p>The plan goes on to '+wkAt(WK_END)+'.</p>'+btn('wkrangeall','Show to the deadline','btn sm')+'</div></div>';root.appendChild(m);
 const h=m.querySelector('.sp-wkgoes').getBoundingClientRect().height;m.remove();wkGoesM=[w,h];return h}
/* Above the page's key, what a shape is; at Network, which sites are sample data */
function wkKeyHTML(){const g=wkLv();if(g!=='area'&&g!=='network')return WK_KEY;
 return '<div class="sp-wklvnote" data-wkvt style="--vt:wk-lvnote"><p>One shape is one location, drawn in the state its work is in.'+(g==='area'?' Here all are planned.':'')+'</p>'+(g==='network'?'<p>Midlands, South, West and Scotland are fixed sample data. Only North comes from the plan.</p>':'')+'</div>'+WK_KEY}
function wkKeyDraw(){const k=root&&root.querySelector('.sp-wkview>.sp-wkkey');if(!k)return;const g=wkLv()||'';if((k._wklv||'')===g)return;k._wklv=g;k.innerHTML=wkKeyHTML()}
/* The column names under the pinned line, at a level */
const wkLvLanes=g=>g==='aisle'?['F-03','F-03, seen from the aisle']:g==='area'?['F-01','F-02','F-03','F-04','People']:['North','Midlands','South','West','Scotland'];
/* ===== Step 22: choosing a level =====
   Between Site and a level drawn here, and between two of them, the page changes by the level movement; a level that is not
   drawn here shows its card, as before. The change is said to a screen reader through the page's notice: the bar's sentence
   stays as it was, so a round trip through the levels leaves Site as it found it. */
const wkSay=t=>{const n=$('notice');if(n)n.textContent=t};
const wkLvCan=(range)=>{if(!wk||wk.sent)return false;const t=wk.clock,r=wkClockRow(t);return r<9&&wkEndOf(t,range?wkRangeAt(t,range):undefined)<=WK_SH[r]+8+WK_EPS};
const WK_LVSAY={aisle:'Aisle: F-03 and the aisle seen from the side, this shift.',area:'Area: Forward pick, its four aisles and People, this shift.',network:'Network: five sites, this shift.'};
function wkLevel(g,focus,then){g=g&&g!=='site'?g:null;if(!wk)return;const from=wk.ghost||null;if(from===g){if(then)then();return}
 const draws=wkLvCan();wkPlansClose(false);wkLClose(false);wkRangeClose(false);if(wk.open)wkCloseDetail(false,true);
 if(!draws){wkGhost(g,focus);return}
 wkLvMove(from||'site',g||'site',()=>{wk.ghost=g;$('level').innerHTML=wkSegs();wkUpdate();
  (root.querySelector(focus||'#sp-level [data-level="'+(g||'site')+'"]')||root.querySelector('#sp-level [data-level="'+(g||'site')+'"]'))?.focus({preventScroll:true})},then);
 wkSay(g?WK_LVSAY[g]:'Site: the weekend plan.')}
/* The time control at a level: a range the level is drawn for brings the level back from its card; a longer one shows the card */
function wkLvRange(gr,focusNew){const t=wk.clock,to=wkEndOf(t,wkRangeAt(t,gr)),was=!!wkLv(),will=wkLvCan(gr);wkRangeClose(true);
 const show=()=>{wk.range=gr;const v=root.querySelector('.sp-wkview'),gh=$('wkghost');if(!v||!gh)return;
  if(will){gh.hidden=true;gh.innerHTML='';v.hidden=false;root.classList.remove('sp-wkghosted')}
  else{if(!gh.innerHTML)gh.innerHTML=wkGhostHTML(wk.ghost);gh.hidden=false;v.hidden=true;root.classList.add('sp-wkghosted')}
  $('level').innerHTML=wkSegs();wkUpdate();if(will)wkLvDraw();$('wkrange')?.focus({preventScroll:true})};
 if(was!==will)wkGhostMove(show);else show();
 wkAnnounce('The plan shows '+({shift:'this shift, to ',today:'today, to ',tomorrow:'tomorrow, to ',week:'this week, to '}[gr.k]||'up to ')+wkAt(to)+'.'+(to<WK_END-WK_EPS?' It goes on to '+wkAt(WK_END)+'.':''))}
/* ===== Step 22, part 5: the movement between levels =====
   520 ms on the fold's curve, as the other cases' levels move. The title stays in place; the line above it, the lead and the
   figures change with a short fade; the sheet changes its columns in one movement. Between neighbouring levels the chosen column
   grows to fill the sheet, or the sheet shrinks back into it, with a light violet wash, as the other cases' Site and Network do:
   Forward pick opens into its four aisles, F-03 into the aisle and its side view, North into the site. The job's card goes on
   from level to level; at Area it splits into its aisles, and the aisles' parts come out of Forward pick's card and header. A
   jump of two levels or more is a plain fade with the card going on. Under reduced motion the change is at once. */
const WK_LVORDER=['aisle','area','site','network'];let wkLvBusy=0;
/* Where a level goes on into the next: the aisle of Area that continues the job's card, and the column that opens */
const wkLvVia=(lv,other)=>lv==='area'?(other==='aisle'?'F-03':'F-01'):lv==='aisle'?'F-03':lv==='network'?'North':'fwd';
/* The parts of the page as drawn now, each with a name for this movement: shared names where a part goes on, its own otherwise */
function wkLvParts(lv,other){const dy=$('wkdiary'),out=[],add=(el,name,kind,role)=>{if(el&&el.getClientRects().length&&!out.some(x=>x.name===name))out.push({el,name,kind,role,r:el.getBoundingClientRect()})};
 const lid=s=>String(s).toLowerCase().replace(/[^a-z0-9-]/g,'-');
 add($('wkst'),'wk-lv-st');add(root.querySelector('.sp-wkintro'),'wk-lv-lead');add(root.querySelector('.sp-wktitle'),'wk-lv-title');add($('wkline'),'wk-line');
 const key=root.querySelector('.sp-wkview>.sp-wkkey');if(key){key.querySelectorAll(':scope>.pl-key').forEach((k,n)=>add(k,'wk-lv-key'+n));add(key.querySelector(':scope>.sp-wklvnote'),'wk-lv-note')}
 if(!dy)return out;add(dy,'wk-lv-sheet');
 const row=dy.querySelector('.sp-wkrow.sp-wklive');if(row){add(row,'wk-lv-row');add(row.querySelector(':scope>.sp-wkband'),'wk-lv-band');add(row.querySelector('.pl-now'),'wk-lv-now');add(row.querySelector('.sp-wknote[data-wkvt]'),'wk-lv-ppl')}
 add(dy.querySelector('.sp-wkgoes'),'wk-lv-goes');
 const via=wkLvVia(lv,other),tops=[...dy.querySelectorAll('.sp-wktops>.pl-top')];
 tops.forEach((t,n)=>{const k=lv==='site'?['fwd','back','dock','ppl'][n]:t.dataset.lvk;if(!k)return;add(t,k===via?'wk-lvh-via':k==='ppl'&&(lv==='site'||lv==='area')&&(other==='site'||other==='area')?'wk-lvh-ppl':'wk-lvh-'+lv+'-'+lid(k),'top',k===via?'via':'own')});
 if(row)row.querySelectorAll('.sp-wkcell [data-wk]').forEach(c=>{const k=c.dataset.wk,at=c.dataset.wkat;if(!k||k==='new')return;
  add(c,!at||at===via?'wk-lvj-'+lid(k):'wk-lvj-'+lv+'-'+lid(k)+'-'+lid(at),'card',!at||at===via?'via':'own')});
 if(row)row.querySelectorAll('.sp-wklvsample').forEach(c=>add(c,'wk-lvs-'+lid(c.dataset.lvk),'card','own'));
 add(dy.querySelector('.sp-wkaisle'),'wk-lv-grid','grid','own');
 return out}
/* The box of the column that opens, at the outer level, and of the sheet it fills, at the inner one */
function wkLvZoom(lv,inner){const dy=$('wkdiary'),sh=dy&&dy.querySelector('.sp-wksheet'),tops=sh&&[...sh.querySelectorAll(':scope>.sp-wktops>.pl-top')],row=sh&&sh.querySelector('.sp-wkrow.sp-wklive');if(!sh||!tops||!tops.length||!row)return null;
 const y0=tops[0].getBoundingClientRect().top,y1=row.getBoundingClientRect().bottom;let x0,x1;
 if(lv===inner){const ts=tops.filter(t=>t.dataset.lvk!=='ppl');x0=ts[0].getBoundingClientRect().left;x1=ts.at(-1).getBoundingClientRect().right}
 else{const k=lv==='site'?0:tops.findIndex(t=>t.dataset.lvk===(lv==='area'?'F-03':'North'));if(k<0)return null;const r=tops[k].getBoundingClientRect();x0=r.left;x1=r.right}
 /* an empty box, fixed where the column or the sheet is, that takes part in the movement only; it paints nothing itself */
 const z=document.createElement('div');z.setAttribute('aria-hidden','true');z.style.cssText='position:fixed;left:'+x0+'px;top:'+y0+'px;width:'+(x1-x0)+'px;height:'+(y1-y0)+'px;pointer-events:none;view-transition-name:wk-lv-zoom';
 document.body.appendChild(z);return z}
/* Each movement keeps its own names and animations, so a press that cuts one short leaves the next one whole */
function wkLvName(parts,named){for(const p of parts){p.el.style.viewTransitionName=p.name;named.push(p.el)}}
function wkLvAnim(anims,pseudo,frames){try{anims.push(document.documentElement.animate(frames,{duration:520,easing:LVL_EASE,fill:'both',pseudoElement:pseudo}))}catch(e){}}
function wkLvMove(from,to,update,done){
 const reduced=!document.startViewTransition||wkReduced();
 if(reduced){update();if(done)done();return}
 const html=document.documentElement,a=WK_LVORDER.indexOf(from),b=WK_LVORDER.indexOf(to),near=Math.abs(a-b)===1,inner=a<b?from:to;
 leveling++;wkLvBusy++;html.classList.add('sp-leveling','sp-wklvmove');
 const named=[],anims=[],unname=()=>{named.forEach(e=>{e.style.viewTransitionName='';if(!e.getAttribute('style'))e.removeAttribute('style')});named.length=0};
 const before=wkLvParts(from,to);wkLvName(before,named);const z0=near?wkLvZoom(from,inner):null;let after=[],z1=null;
 /* the old state is taken before this runs; its names come off, so that no name is given twice in the new one */
 const t=document.startViewTransition(()=>{unname();if(z0)z0.remove();update();after=wkLvParts(to,from);wkLvName(after,named);z1=near?wkLvZoom(to,inner):null;wkLvDraw(true)});
 t.ready.then(()=>{
  /* the wash on the column that opens, as the other cases' zoom has it */
  if(z0&&z1){const c='rgba(86,49,234,';wkLvAnim(anims,'::view-transition-group(wk-lv-zoom)',[{backgroundColor:c+'0)',boxShadow:'inset 0 0 0 1px '+c+'0)'},{offset:.3,backgroundColor:c+'.08)',boxShadow:'inset 0 0 0 1px '+c+'.5)'},{backgroundColor:c+'0)',boxShadow:'inset 0 0 0 1px '+c+'0)'}]);wkLvAnim(anims,'::view-transition-group(wk-lv-zoom)',[{zIndex:2},{zIndex:2}])}
  if(!near)return;
  /* the inner level's own parts come out of the part that goes on, or go back into it; the outer level's own parts fade */
  const inPart=inner===to?after:before,outPart=inner===to?before:after,viaOf=k=>outPart.find(p=>p.kind===k&&p.role==='via');
  for(const p of inPart){if(p.role!=='own'||(p.kind!=='top'&&p.kind!=='card')||outPart.some(q=>q.name===p.name))continue;const v=viaOf(p.kind);if(!v)continue;
   const dx=v.r.left-p.r.left,dy=v.r.top-p.r.top,sx=Math.max(.05,v.r.width/p.r.width),sy=Math.max(.05,v.r.height/p.r.height),T='translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px) scale('+sx.toFixed(3)+','+sy.toFixed(3)+')';
   if(inner===to)wkLvAnim(anims,'::view-transition-new('+p.name+')',[{transform:T,transformOrigin:'0 0',opacity:0},{transform:'none',transformOrigin:'0 0',opacity:1}]);
   else wkLvAnim(anims,'::view-transition-old('+p.name+')',[{transform:'none',transformOrigin:'0 0',opacity:1},{transform:T,transformOrigin:'0 0',opacity:0}])}
 }).catch(()=>{});
 t.finished.finally(()=>{anims.forEach(x=>x.cancel());unname();
  [z0,z1].forEach(z=>z&&z.remove());if(!--wkLvBusy)html.classList.remove('sp-wklvmove');if(!--leveling)html.classList.remove('sp-leveling','sp-aisling','sp-zooming','sp-plainfade');if(done)done()})}
/* When a level arrives, its strips draw in from the left, shape by shape, and the aisle's cells column by column; inside the
   movement they start as it settles. Under reduced motion nothing draws in. */
function wkLvDraw(inMove){const sh=root&&root.querySelector('#sp-wkdiary .sp-wksheet[data-lv]');if(!sh||wkReduced())return;sh.style.setProperty('--d0',inMove?'260ms':'0ms');sh.classList.add('sp-wklvin')}
/* Step 10, part 8: every level and time choice can be pressed. One that is not built for this case shows that view of the first
   case, blurred, faded and inert, under a card that leads back; the weekend stays as it was left, hidden under it. On the rule's
   page the choices stay as they were. */
const WK_GHOST={aisle:'Aisle view',area:'Area view',network:'Network view'};
const wkSegs=off=>{const g=wk&&!off?wk.ghost:null,lv=g||'site';
 return '<div class="seg" role="group" aria-label="How much of the warehouse you see">'+[['aisle','Aisle'],['area','Area'],['site','Site'],['network','Network']].map(([k,l])=>'<button type="button" data-act="wklevel" data-level="'+k+'" aria-pressed="'+(lv===k)+'"'+(off&&k!=='site'?' disabled':'')+'>'+l+'</button>').join('')+'</div>'
 +'<div class="sp-wkctls">'+(wk&&!(g==='network'&&wkLv())?wkPlanCtl(1):'')+wkRangeCtl()+(g?'':wkHoursCtl())+'</div>'};
/* Step 22, part 6: where a level is not drawn its card stays in its place, on the plain canvas with nothing behind it */
function wkGhostHTML(g){return '<section class="panel pad sp-wkghostcard" aria-labelledby="sp-wkghosth"><h2 id="sp-wkghosth">'+WK_GHOST[g]+'</h2><p>Drawn for the draft of the shift that is running. The rest of the plan is at Site level.</p>'+btn('wkghostback','Back to Site','btn sm')+'</section>'}
/* A level choice cross-fades in about 250 ms, and the card fades in after it; under reduced motion it is immediate */
function wkGhostMove(update){if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){update();return}
 const html=document.documentElement;leveling++;html.classList.add('sp-leveling','sp-plainfade','sp-wkghosting');
 document.startViewTransition(update).finished.finally(()=>{html.classList.remove('sp-wkghosting');if(!--leveling)html.classList.remove('sp-leveling','sp-aisling','sp-zooming','sp-plainfade')})}
function wkGhost(g,focus){if(!wk||(wk.ghost||null)===(g||null))return;const from=wk.ghost;
 wkGhostMove(()=>{const v=root.querySelector('.sp-wkview'),gh=$('wkghost');if(!v||!gh)return;
  if(g){if(!from)wk.ghostY=scrollY;wk.ghost=g;gh.innerHTML=wkGhostHTML(g);gh.hidden=false;v.hidden=true;scrollTo(0,0)}
  else{wk.ghost=null;gh.hidden=true;gh.innerHTML='';v.hidden=false;scrollTo(0,wk.ghostY||0);wkSlimLater()}
  root.classList.toggle('sp-wkghosted',!!wk.ghost);wkPlansClose(false);wkLClose(false);
  $('level').innerHTML=wkSegs();root.querySelector(focus||'#sp-level [aria-pressed=true]')?.focus({preventScroll:true})});
 wkSay(g?WK_GHOST[g]+': drawn for the draft of the shift that is running. The rest of the plan is at Site level.':'Site: the weekend plan.')}

/* ===== Step 15: one control for how much time the plan shows =====
   One dropdown where "This shift" and "To Monday 06:00" were. Every line of its list is an end: the running shift, today,
   tomorrow, this week (only when it ends before the deadline), the deadline, and a day picked on a small calendar inside the same
   dropdown. The plan shows the rows of the shifts that start before the end; earlier shifts stay. "This shift", "Today",
   "Tomorrow" and "This week" follow the site time; a picked end and the deadline stay where they are, and once the site time
   reaches a picked end the plan shows this shift again. The figures, the questions, Compare options and Send to the floor stay
   the whole plan's, whatever is in view. The sample's Friday is 18 December 2026, only so the calendar has dates. */
const WK_DATE=18,WK_MONTH='December 2026',WK_WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],WK_WDF=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
/* December 2026 starts on a Tuesday: with weeks from Monday, the nth falls on weekday n mod 7, Monday being 0 */
const WK_DUE=WK_DATE+Math.floor(WK_END/24),WK_UNFOLD=200,WK_STAGGER=40;
const wkIco=d=>'<svg class="sp-wkchev" viewBox="0 0 16 16" aria-hidden="true"><path d="'+d+'"/></svg>';
const wkShiftEnd=t=>{const r=wkClockRow(t);return r<9?WK_SH[r]+8:WK_END};
function wkWeekEnd(t){const d=Math.floor(t/24);let e=(d+(7-(WK_DATE+d)%7)%7)*24+6;if(e<=t+WK_EPS)e+=168;return e}
function wkKindEnd(k,t){const d=Math.floor(t/24);return Math.min(WK_END,k==='shift'?wkShiftEnd(t):k==='today'?d*24+30:k==='tomorrow'?d*24+54:k==='week'?wkWeekEnd(t):WK_END)}
const wkRangeAt=(t=wk.clock,g=wk.range||{k:'shift'})=>g.k==='pick'&&t>=g.end-WK_EPS?{k:'shift'}:g;
const wkEndOf=(t=wk.clock,g=wkRangeAt(t))=>g.k==='pick'?Math.min(g.end,WK_END):wkKindEnd(g.k,t);
const wkShows=(i,end)=>i<9?WK_SH[i]<end-WK_EPS:end>=WK_END-WK_EPS;
const wkRangeName=g=>({shift:'This shift',today:'Today',tomorrow:'Tomorrow',week:'This week'})[g.k]||'To '+wkAt(g.k==='pick'?g.end:WK_END);
const wkDiaryName=t=>{const e=wkEndOf(t),g=wkLv();return (g?{network:'All sites',area:'Forward pick',aisle:'F-03'}[g]+': the plan':'The plan')+' from Friday 06:00 to '+WK_DAYW[Math.floor(e/24)+1]+' '+wkClock(e)};
/* The list at site time t: [kind, words, where it ends, end]. "This shift" and the deadline are always there. A line that ends
   where the line above it ends is left out, and so is one that ends at the deadline or after it; the chosen line always stays. */
function wkEnds(t,keep){const s=wkShiftEnd(t),L=[['shift','This shift','ends '+wkAt(s),s]];
 for(const [k,w] of [['today','Today'],['tomorrow','Tomorrow'],['week','This week']]){const e=k==='week'?wkWeekEnd(t):wkKindEnd(k,t),x=Math.min(e,WK_END);
  if(k===keep||e<WK_END-WK_EPS&&x>L[L.length-1][3]+WK_EPS)L.push([k,w,'to '+wkAt(x),x])}
 L.push(['deadline','To the deadline',wkAt(WK_END),WK_END]);return L}
let wkRUI={view:'list',day:null,point:null,focus:null};
const wkRangeIsOpen=()=>{const p=$('wkrangepop');return !!p&&!p.hidden};
/* Closed, the control shows the choice. Its spoken label stays "How much time you see". */
function wkRangeCtl(){const g=wk?wkRangeAt():{k:'shift'};
 return '<div class="sp-wkrange" role="group" aria-label="How much time you see"><button type="button" class="sp-wkrangebtn" id="sp-wkrange" data-act="wkrange" aria-haspopup="dialog" aria-expanded="false" aria-controls="sp-wkrangepop"><span class="sp-wkrangev">'+wkRangeName(g)+'</span>'+wkIco('M4 6l4 4 4-4')+'</button>'
  +'<div class="sp-wkrangepop" id="sp-wkrangepop" role="dialog" aria-label="How much time you see" hidden></div></div>'}
function wkRangeList(){const t=wk.clock,g=wkRangeAt(t),line=(k,w,right,on)=>'<li class="sp-wkropt" role="option" id="sp-wkr-'+k+'" data-end="'+k+'" tabindex="-1" aria-selected="'+on+'"><span class="sp-wkrchk" aria-hidden="true">'+(on?wkIco('M3.5 8.5l3 3 6-7'):'')+'</span><span class="sp-wkrw">'+w+'</span><span class="sp-wkre">'+right+'</span></li>';
 return '<ul class="sp-wkrlist" role="listbox" aria-label="Show the plan up to">'+wkEnds(t,g.k).map(([k,w,r])=>line(k,w,r,g.k===k)).join('')
  +line('pick','Pick a day',(g.k==='pick'?'<span>'+wkAt(g.end)+'</span>':'')+wkIco('M6 4l4 4-4 4'),g.k==='pick')+'</ul>'}
/* The calendar: the month, weeks from Monday. Days before today are muted and cannot be chosen, nor can days after the deadline,
   when nothing is planned yet. Today has a dot; the deadline day has the plan's dashed mark. Pointing at a day fills the range
   from today to it. Under the grid, the chosen day's three shift boundaries; one already past is switched off. */
const wkDayEnds=(n,t)=>[6,14,22].map(h=>{const e=(n-WK_DATE)*24+h;return {h,e,on:e>t+WK_EPS&&e<=WK_END+WK_EPS}});
const wkDayOk=(n,t)=>wkDayEnds(n,t).some(x=>x.on);
const wkToday=t=>WK_DATE+Math.floor(t/24),wkDayName=n=>WK_WDF[n%7]+' '+n+' December';
function wkRangeCal(){const t=wk.clock,today=wkToday(t),U=wkRUI,sel=U.day,end=wkEndOf(t),cells=[null];for(let n=1;n<=31;n++)cells.push(n);while(cells.length%7)cells.push(null);
 const cell=n=>{if(!n)return '<td></td>';const ok=n>=today&&n<=WK_DUE&&wkDayOk(n,t);
  return '<td'+(n===sel?' aria-selected="true"':'')+'><button type="button" class="sp-wkrd'+(n<today?' sp-wkrpast':n>WK_DUE?' sp-wkrlate':'')+(n===today?' sp-wkrtoday':'')+(n===WK_DUE?' sp-wkrdue':'')+'" data-act="wkrday" data-day="'+n+'" tabindex="'+(n===U.focus?0:-1)+'" aria-label="'+wkDayName(n)+(n===today?', today':'')+(n===WK_DUE?', the deadline of this plan':'')+'"'+(ok?'':' aria-disabled="true"')+'>'+n+'</button></td>'};
 let rows='';for(let k=0;k<cells.length;k+=7)rows+='<tr>'+cells.slice(k,k+7).map(cell).join('')+'</tr>';
 const hs=sel?wkDayEnds(sel,t):[6,14,22].map(h=>({h,e:null,on:false}));
 return '<div class="sp-wkrcal" role="group" aria-labelledby="sp-wkrt"><div class="sp-wkrcalh"><button type="button" class="sp-wkrback" data-act="wkrangeback" aria-label="Back to the list">'+wkIco('M10 4l-4 4 4 4')+'</button><h3 id="sp-wkrt">Pick a day</h3></div>'
  +'<p class="sp-wkrmonth" id="sp-wkrmonth">'+WK_MONTH+'</p><table class="sp-wkrgrid" role="grid" aria-labelledby="sp-wkrmonth"><thead><tr>'+WK_WD.map((d,k)=>'<th scope="col" abbr="'+WK_WDF[k]+'">'+d+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>'
  +'<div class="sp-wkrupto" role="group" aria-label="'+(sel?'Up to, on '+wkDayName(sel):'Up to')+'"><span class="sp-wkrul" aria-hidden="true">Up to</span>'
  +hs.map(x=>'<button type="button" class="sp-wkrh" data-act="wkrhour"'+(x.on?' data-e="'+x.e+'"':'')+' aria-pressed="'+(x.on&&Math.abs(x.e-end)<WK_EPS)+'"'+(x.on?'':' disabled')+'>'+String(x.h).padStart(2,'0')+':00</button>').join('')+'</div>'
  +'<p class="sp-wkrnote">'+WK_WD[WK_DUE%7]+' '+WK_DUE+' is the deadline of this plan. Nothing is planned after it yet.</p></div>'}
function wkCalFill(pt){const p=$('wkrangepop');if(!p)return;const today=wkToday(wk.clock);
 p.querySelectorAll('.sp-wkrd').forEach(b=>{const n=+b.dataset.day,inr=!!pt&&n>=today&&n<=pt;b.classList.toggle('sp-wkrin',inr);b.classList.toggle('sp-wkrfrom',inr&&n===today);b.classList.toggle('sp-wkrto',inr&&n===pt);b.classList.toggle('sp-wkrsel',n===wkRUI.day)})}
function wkRangeDraw(focus){const p=$('wkrangepop');if(!p)return;const cal=wkRUI.view==='cal';p.innerHTML=cal?wkRangeCal():wkRangeList();p.classList.toggle('sp-wkrcalv',cal);if(cal)wkCalFill(wkRUI.point||wkRUI.day);
 /* It hangs from the control's right edge; where that would cut it off on the left, it moves right just enough */
 p.style.right='';const l=p.getBoundingClientRect().left;if(l<8)p.style.right=Math.round(l-8)+'px';
 const f=focus==='day'?p.querySelector('.sp-wkrd[tabindex="0"]'):focus==='hour'?p.querySelector('.sp-wkrh[aria-pressed="true"]:not([disabled])')||p.querySelector('.sp-wkrh:not([disabled])'):focus==='pick'?$('wkr-pick'):p.querySelector('.sp-wkropt[aria-selected="true"]')||p.querySelector('.sp-wkropt');
 f?.focus({preventScroll:true})}
/* It opens with Enter, Space or the down arrow, on the chosen line. Escape closes it and the focus returns to the control. */
function wkRangeOpen(){const p=$('wkrangepop'),b=$('wkrange');if(!p||!b||!wk)return;if(wk.open)wkCloseDetail(false,true);
 wkRUI={view:'list',day:null,point:null,focus:null};p.hidden=false;b.setAttribute('aria-expanded','true');wkRangeDraw('list');
 p.classList.remove('sp-wkrgrow');if(!wkReduced()){void p.offsetWidth;p.classList.add('sp-wkrgrow')}}
function wkRangeClose(focus){const p=$('wkrangepop'),b=$('wkrange');if(!p||p.hidden)return;p.hidden=true;p.innerHTML='';p.classList.remove('sp-wkrgrow','sp-wkrcalv');b?.setAttribute('aria-expanded','false');if(focus)b?.focus({preventScroll:true})}
/* "Pick a day" opens the calendar on the day the plan now ends, or on the first day that can be chosen */
function wkCalOpen(){const t=wk.clock,today=wkToday(t);let d=WK_DATE+Math.floor(wkEndOf(t)/24);
 if(!(d>=today&&d<=WK_DUE&&wkDayOk(d,t))){d=null;for(let n=today;n<=WK_DUE;n++)if(wkDayOk(n,t)){d=n;break}}
 wkRUI={view:'cal',day:d,point:null,focus:d||today};wkRangeDraw('day')}
function wkCalDay(n){wkRUI.day=n;wkRUI.focus=n;wkRUI.point=null;wkRangeDraw('hour')}
function wkRangePick(k){if(k==='pick')wkCalOpen();else wkRangeSet({k})}
/* Choosing sets the end and closes the dropdown; the rows unfold to it or fold back up */
function wkRangeSet(g){if(wk.ghost){wkLvRange(g);return}const t=wk.clock,from=wkEndOf(t),to=wkEndOf(t,wkRangeAt(t,g)),wasOpen=wkRangeIsOpen();wkRangeClose(true);wk.range=g;
 wkRangeShift(from,to,null,!wasOpen);
 wkAnnounce('The plan shows '+({shift:'this shift, to ',today:'today, to ',tomorrow:'tomorrow, to ',week:'this week, to '}[g.k]||'up to ')+wkAt(to)+'.'+(to<WK_END-WK_EPS?' It goes on to '+wkAt(WK_END)+'.':''))}
/* What leads to a row the range leaves out makes the range grow to that row's shift first */
function wkGrow(i){if(wkShows(i,wkEndOf()))return false;const e=i<9?WK_SH[i]+8:WK_END;wk.range=e>=WK_END-WK_EPS?{k:'deadline'}:{k:'pick',end:e};return true}
/* Outside a move: when the end moves later the new rows unfold downward, about 200 ms each and 40 ms apart; when it moves earlier
   they fold back up, the lowest first, and the page is drawn once they are gone. Under reduced motion they just appear and go. */
let wkFoldId=0;
function wkRangeShift(from,to,then,focusNew){const id=++wkFoldId,dy=$('wkdiary'),row=i=>dy&&dy.querySelector('.sp-wkrow[data-shift="'+i+'"]'),still=wkReduced(),gone=[],came=[];
 for(let i=0;i<10;i++){const a=wkShows(i,from),b=wkShows(i,to);if(a&&!b)gone.push(i);if(!a&&b)came.push(i)}
 const j=wk.open&&wkPopTarget(),jr=j&&j.closest('.sp-wkrow');if(jr&&gone.includes(+jr.dataset.shift))wkCloseDetail(false,true);
 const draw=()=>{if(id!==wkFoldId)return;wkUpdate();let n=0;
  if(!still){came.forEach(i=>wkUnfold(row(i),n++));const m=dy&&dy.querySelector('.sp-wkgoes');if(m&&from>=WK_END-WK_EPS)wkUnfold(m,n++)}
  if(focusNew){const f=came.length&&row(came[0])?.querySelector('button:not([disabled])');(f||$('wkrange'))?.focus({preventScroll:true})}
  if(then)setTimeout(()=>{if(id===wkFoldId)then()},n?WK_UNFOLD+WK_STAGGER*(n-1)+30:0)};
 if(gone.length&&!still){gone.slice().reverse().forEach((i,k)=>wkFoldEl(row(i),k));setTimeout(draw,WK_UNFOLD+WK_STAGGER*(gone.length-1)+20);return}
 draw()}
function wkUnfold(el,k){if(!el)return;el.style.setProperty('--h',el.offsetHeight+'px');el.style.setProperty('--k',k);el.classList.add('sp-wkunfold');
 const done=e=>{if(e.target!==el)return;el.classList.remove('sp-wkunfold');el.removeEventListener('animationend',done)};el.addEventListener('animationend',done)}
function wkFoldEl(el,k){if(!el)return;el.style.setProperty('--h',el.offsetHeight+'px');el.style.setProperty('--k',k);el.classList.add('sp-wkfold')}
/* In a move, the rows the new end brings unfold downward one after another and the rows it leaves out fold back up, the lowest
   first; each moves as one picture, apart from the time pill, which travels to the new running shift as before */
const wkShownNow=()=>new Set([...($('wkdiary')?.querySelectorAll('.sp-wkrow:not([hidden])')||[])].map(r=>+r.dataset.shift));
function wkMarkOut(to){const dy=$('wkdiary');if(!dy)return;[...dy.querySelectorAll('.sp-wkrow:not([hidden])')].filter(r=>!wkShows(+r.dataset.shift,to)).reverse().forEach((r,k)=>{r.dataset.vout=Math.min(k,9)})}
function wkMarkIn(before){const dy=$('wkdiary');if(!dy||!before.size)return;let k=0;dy.querySelectorAll('.sp-wkrow:not([hidden])').forEach(r=>{if(!before.has(+r.dataset.shift))r.dataset.vin=Math.min(k++,9)})}
/* A job a question leads to comes into view under the pinned line before its popover opens */
function wkBring(el,then){const top0=wkPinned()+8,r=el.getBoundingClientRect();if(r.top>=top0&&r.bottom<=wkFloor()-8){then();return}
 const y=Math.max(0,Math.round(scrollY+r.top-wkClockH()-16));if(wkReduced()){scrollTo({top:y,behavior:'instant'});then();return}
 let done=false;const fin=()=>{if(done)return;done=true;removeEventListener('scrollend',fin);then()};addEventListener('scrollend',fin);setTimeout(fin,800);scrollTo({top:y,behavior:'smooth'})}
on('click',e=>{const o=e.target.closest('#sp-wkrangepop .sp-wkropt');if(!o||!wk)return;e.stopPropagation();wkRangePick(o.dataset.end)});
on('pointerover',e=>{const d=e.target.closest('#sp-wkrangepop .sp-wkrd');if(!d||!wk||d.getAttribute('aria-disabled')==='true')return;wkRUI.point=+d.dataset.day;wkCalFill(wkRUI.point)});
on('pointerout',e=>{const g=e.target.closest('#sp-wkrangepop .sp-wkrgrid');if(!g||!wk||g.contains(e.relatedTarget))return;wkRUI.point=null;wkCalFill(wkRUI.day)});
on('focusout',e=>{if(!wk||!wkRangeIsOpen()||!e.relatedTarget)return;const w=root.querySelector('.sp-wkrange');if(w&&!w.contains(e.relatedTarget))wkRangeClose(false)});
/* Keyboard: arrows move, Enter chooses, Escape closes. In the calendar the arrows move by day and by week; Tab goes round the
   back arrow, the days and the hours. */
on('keydown',e=>{if(!wk)return;
 if(e.target.id==='sp-wkrange'&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();if(!wkRangeIsOpen())wkRangeOpen();else wkRangeDraw('list');return}
 const p=e.target.closest&&e.target.closest('#sp-wkrangepop');if(!p)return;
 if(e.key==='Escape'){e.preventDefault();wkRangeClose(true);return}
 if(wkRUI.view!=='cal'){const os=[...p.querySelectorAll('.sp-wkropt')],k=os.indexOf(e.target);
  if(e.key==='Tab'){e.preventDefault();wkRangeClose(true);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();os[Math.max(0,Math.min(os.length-1,k+(e.key==='ArrowDown'?1:-1)))]?.focus();return}
  if(e.key==='Home'||e.key==='End'){e.preventDefault();os[e.key==='Home'?0:os.length-1]?.focus();return}
  if(k>=0&&(e.key==='Enter'||e.key===' '||e.key==='ArrowRight'&&e.target.dataset.end==='pick')){e.preventDefault();wkRangePick(e.target.dataset.end)}
  return}
 if(e.key==='Tab'){const tabs=[...p.querySelectorAll('.sp-wkrback,.sp-wkrd[tabindex="0"],.sp-wkrh:not([disabled])')],k=tabs.indexOf(e.target);if(!tabs.length)return;e.preventDefault();tabs[((k<0?0:k)+(e.shiftKey?-1:1)+tabs.length)%tabs.length].focus();return}
 const d=e.target.closest('.sp-wkrd');
 if(d){const n=+d.dataset.day,step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key],m=step!==undefined?n+step:e.key==='Home'?n-n%7:e.key==='End'?n+6-n%7:null;
  if(m===null)return;e.preventDefault();const to=Math.max(1,Math.min(31,m));wkRUI.focus=to;p.querySelectorAll('.sp-wkrd').forEach(x=>{x.tabIndex=+x.dataset.day===to?0:-1});
  const f=p.querySelector('.sp-wkrd[data-day="'+to+'"]'),ok=!!f&&f.getAttribute('aria-disabled')!=='true';f?.focus();wkRUI.point=ok?to:null;wkCalFill(ok?to:wkRUI.day);return}
 const h=e.target.closest('.sp-wkrh');
 if(h&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();const hs=[...p.querySelectorAll('.sp-wkrh:not([disabled])')],k=hs.indexOf(h);hs[Math.max(0,Math.min(hs.length-1,k+(e.key==='ArrowRight'?1:-1)))]?.focus()}});
/* A press outside closes it and leaves the choice as it was */
document.addEventListener('pointerdown',e=>{if(!root||!root.isConnected||!wk||!wkRangeIsOpen())return;const w=root.querySelector('.sp-wkrange');if(w&&w.contains(e.target))return;wkRangeClose(false)},true);
/* ===== Step 16: the frame of the plan page =====
   The head in the Morning brief's style: the small line with the site, the site time and the status chip; the title, the time
   in view; the lead, built from what is in view; one row of controls; the card with the figures as tiles. "In view" runs from the
   running shift to the end chosen in the time control; earlier shifts stay on the page as the record and are not counted. The plan
   picker holds the plans, what all of them assume and the rule they follow. A bar at the foot of the window holds the status
   sentence, the questions and Send to the floor, or after sending the clock. Two short lists open from the lead and the bar. */
const WK_ORDER=['B','A','C','D'];  /* the plan's own default first; rows keep their place when she chooses */
const wkNum=(n,cap)=>{const s=n<=12?W[n]:String(n);return cap?s:s.toLowerCase()};
const wkAtW=h=>WK_DAYW[Math.floor(h/24)+1]+' '+wkClock(h);
/* The bottom edge for what opens over the page: the top of the bar while it is on screen */
const wkFloor=()=>{const b=$('wkcommit'),v=b&&b.closest('.sp-wkview');if(!b||!v||v.hidden)return innerHeight;const t=b.getBoundingClientRect().top;return t>0&&t<innerHeight?t:innerHeight};
/* What is in view: the rows from the running shift to the chosen end, and the jobs in them as the rows show them (a shift kept
   free is not a job) */
function wkSeen(R){const t=R.t,e=wkEndOf(t),r0=wkClockRow(t),rows=[],ids=new Set();for(let i=r0;i<9;i++)if(wkShows(i,e))rows.push(i);
 for(const i of rows)for(const m of wkCells(R,i).matchAll(/class="pl-task[^"]*" data-act="wkopen" data-wk="([^"]+)"/g)){const id=m[1].split(':')[0];if(id!=='kept')ids.add(id)}
 return {rows,end:e,jobs:ids.size,full:e>=WK_END-WK_EPS}}
function wkCrewOff(R,i){const P=R.P,G=WK_GIVEN,lend=P.lend&&P.lend.parts.some(x=>x.i===i)?G.short:0,l5=R.sent&&R.s5&&i===5?1:0,pass=R.sent&&R.passed&&i===R.passed.shift&&!R.passed.notPicked?1:0;
 return {n:P.load[i]+l5+pass,crew:i<3?G.weekday:P.V.crew}}
/* Step 18: the words after "driver hours": what they count, her jobs included when the plan holds one */
const wkQual=P=>P&&P.my&&P.my.jobs.length?', your jobs included':' on checks and re-slot';
const WK_LOCS='<span class="sp-sr">Locations </span>';
const wkSeenHours=(R,rows)=>{const P=R.P,base=['fwd','look1','look2','w1','w2','back'].map(k=>P.byId[k]).filter(Boolean).concat(P.my?P.my.jobs:[]).reduce((a,p)=>a+p.parts.filter(x=>rows.includes(x.i)).reduce((b,x)=>b+x.n*p.per/60,0),0);
 /* Step 17: the last 5 moves, once passed on, count in the shift they sit in now: Sat 14:00 until it ends, then Sat 22:00 */
 if(!R.sent||!R.last5)return base;const five=5*(R.last5.w.per||P.V.move)/60;
 return base+(R.passed&&!R.passed.notPicked&&rows.includes(R.passed.shift)?five:0)+(R.s5&&rows.includes(5)?five:0)};
/* The figures of what is in view: three tiles while the view stops before the end of the plan, the plan's four once it reaches
   it. Each is [key, number, caption, small line, short form for the pinned line]. */
function wkTiles(R){const S=wkSeen(R);if(S.full)return wkFigs(R);
 const one=S.rows.length===1,off=S.rows.map(i=>wkCrewOff(R,i)),top=off.reduce((a,x)=>x.n>a.n?x:a,off[0]||{n:0,crew:WK_GIVEN.weekday}),at=one?'':' at most',U=wkUndoneParts(R.P);
 const t=[['jobs',S.jobs+(S.jobs===1?' job':' jobs'),one?'this shift':'in '+S.rows.length+' shifts','',''],['drivers',top.n+' of '+top.crew,'drivers off the WMS queue'+at,'','off the WMS queue'+at],['vhours',wkH(wkSeenHours(R,S.rows)),'driver hours','','driver hours',wkQual(R.P)]];
 /* Step 17: when something is left undone by Monday, a fourth tile joins them, the same door as the whole plan's */
 if(U.big!=='Nothing')t.push(['undone',U.big,'Left undone by Monday','','undone']);return t}
/* The title: the time in view. It follows the time control and the clock. */
function wkTitleOf(){const t=wk.clock,g=wkRangeAt(t),e=wkEndOf(t),r=wkClockRow(t);
 if(g.k==='shift'&&r<9)return 'This shift, '+wkClock(WK_SH[r])+' to '+wkClock(WK_SH[r]+8);
 return ({today:'Today, to ',tomorrow:'Today and tomorrow, to ',week:'This week, to '}[g.k]||'To ')+wkAtW(e)}
/* The jobs that wait: with one shift in view, those after it that wait, as its handover counts them; with more, those in view */
const wkWaitOK=(R,p)=>wkWaits(p)&&p.parts.length&&!wkReleased(R,p)&&!(R.sent&&R.st[p.id+':0']&&R.st[p.id+':0'].state!=='waiting'&&R.st[p.id+':0'].state!=='future');
function wkWaitList(R){const S=wkSeen(R),one=S.rows.length===1;return {S,one,jobs:R.P.list.filter(p=>wkWaitOK(R,p)&&(one?p.parts[0].i>S.rows[0]:S.rows.includes(p.parts[0].i)))}}
const wkOpenQs=R=>wkQuestions(R).filter(q=>q.holder).sort((a,b)=>a.until-b.until);
const wkLink=(act,id,html)=>'<button type="button" class="link sp-wkll" id="'+id+'" data-act="'+act+'" aria-haspopup="dialog" aria-expanded="false" aria-controls="sp-'+act.slice(2)+'">'+html+'</button>';
/* The lead: one or two sentences from what is in view, numbers up to twelve in words. One shift: the parts of its handover line,
   in the same order, as plain sentences; a part that does not turn into a clean sentence keeps its own words. More shifts: the
   jobs over the shifts, those that wait and the questions. A count with a list behind it is a link. */
function wkIntro(R){const L=wkWaitList(R),S=L.S,nq=wkOpenQs(R).length,nw=L.jobs.length;
 const qs=(cap)=>wkLink('wkqlist','sp-wkqlink',wkNum(nq,cap)+(nq===1?' question':' questions'))+(nq===1?' is open':' are open');
 /* Step 17: with more shifts in view the link is "Two of them", not a bare number */
 if(S.rows.length>1){const head=wkNum(S.jobs,true)+(S.jobs===1?' job':' jobs')+' over '+wkNum(S.rows.length)+' shifts.',w=nw?wkLink('wkjlist','sp-wkjlink',wkNum(nw,true)+' of them')+(nw===1?' waits':' wait')+' for something':'';
  return head+' '+(w&&nq?w+', and '+qs()+'.':w?w+'.':nq?qs(true)+'.':'Nothing waits and no question is open.')}
 /* One shift in view: at most two sentences. The first part of its handover line as a sentence, then what waits and what is
    open. The other parts stay in the handover line. */
 const r=S.rows.length?S.rows[0]:9,parts=wkHoParts(R,r),l=parts.filter(p=>!(p.k==='st'&&parts.some(x=>['fin','pass','own'].includes(x.k))));
 const num=s=>s.replace(/^(\d+)/,m=>wkNum(+m)),f=l.find(p=>p.k!=='wait'&&p.k!=='open');let pron='',first='';
 if(f){const p=f,n=parseInt(p.line,10),one=n===1;
  if(p.k==='st'){if(p.line==='nothing')first='Nothing starts: the shift is kept free for what slips.';
   else{const mn=new Set(R.P.my.jobs.map(wkShort)),it=p.line.split('; ').map(x=>/^(the|wave|nothing|your)\b/.test(x)||mn.has(x)?x:'the '+x);pron=it.length>1||/s$/.test(it.at(-1).split(' ').at(-1))?'them':'it';first='It starts '+wkAnd(it)+'.'}}
  else if(p.k==='fin'&&p.names){const cl=p.names.map(x=>{const [s0,dt,mine]=wkDoneSplit(R.P,x),bk=!mine&&x.match(/^(.+) booked in the WMS$/);if(bk)return bk[1]+' was booked in the WMS';
    const sj=mine||/^(the|wave)\b/i.test(s0)?s0:'the '+s0;
    return sj+(dt==='assigned, no report yet'?' has no report yet':dt==='not started'?' did not start':' finished'+(dt?', '+dt:''))});
   first=wkCap(cl.length>2?cl[0]+', and '+wkNum(cl.length-1)+' more':cl.join(', and '))+'.'}
  else if(p.k==='scan')first='The s'+p.lead.slice(1)+(p.line==='nothing new'?' found nothing new.':' brought '+num(p.line)+'.');
  else if(p.k==='pass')first=wkCap(num(p.line))+(one?' was':' were')+' passed on.';
  else if(p.k==='own')first=wkCap(num(p.line))+(one?' came on its own.':' came on their own.');
  else if(p.k==='ans')first=wkCap(num(p.line))+(one?' was':' were')+' answered.';
  else if(p.k==='closed')first=wkCap(num(p.line))+' closed with no answer.';
  else if(p.k==='told')first=wkCap(p.line)+' was told.';
  else if(p.k==='unb')first=wkCap(num(String(p.items[0]).split('. ')[0]))+'.';
  else if(p.k==='mon')first=p.lead+', '+p.line+'.';
  else first=p.lead+': '+p.line+'.'}
 const hw=l.some(p=>p.k==='wait')&&nw,hq=l.some(p=>p.k==='open')&&nq;
 const w=hw?wkLink('wkjlist','sp-wkjlink',wkNum(nw,true)+' more '+(nw===1?'job':'jobs'))+(nw===1?' waits':' wait')+(pron?' for '+pron:''):'';
 return (first?first+' ':'')+(w&&hq?w+', and '+qs()+'.':w?w+'.':hq?qs(true)+'.':'Nothing waits and no question is open.')}
function wkHead(R){const g=wkLv();if(g)return wkLvHead(R,g);return '<p class="meta num sp-wksmall" id="sp-wkst" tabindex="-1"><span>North, '+wkAtW(wk.clock)+'</span>'+wkChip(wk)+'</p><h1 class="sp-wktitle">'+wkTitleOf()+'</h1><p class="lede sp-wkintro">'+wkIntro(R)+'</p>'}
/* The plan picker: a grey "Plan" and the plan's name. The head has one; the pinned line has the other. */
const wkPlanCtl=n=>'<button type="button" class="sp-wkplanbtn" id="sp-wkplan'+n+'" data-act="wkplans" aria-haspopup="dialog" aria-expanded="false" aria-controls="sp-wkplans"><span class="sp-wkplanl">Plan</span><span class="sp-wkplanv">'+wkEsc(wkNameOf(wk))+'</span>'+wkIco('M4 6l4 4 4-4')+'</button>';
/* The four figures of each plan as numbers to compare: [words, number, +1 when more is better or -1 when less is] */
function wkPlanFigs(P){const G=WK_GIVEN,all=P.freeSteps.find(x=>x.n===G.pallets&&x.t<=WK_END),bf=wkBefore(P),U=wkUndoneParts(P),left=P.list.filter(p=>p.left).reduce((a,p)=>a+p.left,0);
 const free=P.inb?['None',0]:all&&all.t>WK_SH[5]?[bf+' of '+G.pallets,bf]:all?[G.pallets+' of '+G.pallets,G.pallets]:P.moved?[P.moved+' of '+G.pallets,P.moved]:['None',0];
 return {hours:[wk1(P.hours)+' h',Math.round(P.hours*10)/10,-1],saved:[wkH(P.saved),Math.round(P.saved*10)/10,1],free:[free[0],free[1],1],undone:[U.big,P.rem&&P.rem.length?(k=>k.moves+k.checks)(wkUndoneKinds(P)):P.inb?G.pallets+G.fwd+G.back:(P.opt==='C'?G.back:0)+left,-1]}}
/* The lines of the old comparison that are not among the four figures, each as a name and a short value */
function wkCmpLines(P,k){const G=WK_GIVEN,tot=G.fwd+G.back;
 const free=P.inb?'None':(P.freeSteps.filter(f=>f.t<=WK_END).map((f,k,a)=>(k===a.length-1&&f.n===G.pallets?(a.length>1?G.pallets:'All '+G.pallets):f.n)+' by '+wkAt(f.t)).join(', ')||'None before Monday 06:00')+(P.moved>wkBefore(P)?', '+(P.moved-wkBefore(P))+' only after Sat 22:00':'');
 let cleared;if(!P.looked)cleared='None of '+tot;else{const parts=[P.fwd,P.back].filter(Boolean),left=parts.some(p=>p.left),e=Math.max(...parts.map(p=>p.parts.length?WK_SH[p.parts.at(-1).i]+8:Infinity),P.rescan?P.nights[0].results:0);
  cleared=left?'Not all by Monday 06:00':(P.unchecked?P.looked+' of '+tot:'All '+tot)+' by '+wkAt(e)}
 const age=P.inb?'No re-slot':P.w1age===null?(!P.w1?'No wave 1':P.w1.look?'A person looked':'Not placed'):'A scan '+wkH(P.w1age)+' old';
 const q=wkQuestions(wkRun({...wk,opt:P.opt,mine:wkMineOf(wk,k)?k:null,sent:null},WK_NOW)).filter(x=>x.holder).length;
 /* Step 19: what makes a line better, as a measure where less is better: space free sooner (the locations still taken, hour by
    hour, to Monday), disputes cleared sooner (all of them, then the hour), a fresher scan, fewer questions. None where a plan has
    nothing to compare (no wave 1) */
 let taken=0,at=WK_NOW,got=0;for(const f of P.inb?[]:P.freeSteps.filter(f=>f.t<=WK_END).sort((a,b)=>a.t-b.t)){const t=Math.max(f.t,WK_NOW);taken+=(G.pallets-got)*(t-at);at=t;got=Math.max(got,f.n)}taken+=(G.pallets-got)*(WK_END-at);
 let clr;if(!P.looked)clr=Infinity;else{const parts=[P.fwd,P.back].filter(Boolean),e=Math.max(...parts.map(p=>p.parts.length?WK_SH[p.parts.at(-1).i]+8:Infinity),P.rescan?P.nights[0].results:0);
  clr=parts.some(p=>p.left)?1e6+(tot-P.looked):(tot-(P.unchecked?P.looked:tot))*1e3+e}
 const ag=P.inb||!P.w1?null:P.w1age!==null?P.w1age:P.w1.look?0:null;
 return [['free','Space for inbound',free,taken],['cleared','Disputed locations cleared',cleared,clr],['age','Wave 1 rests on',age,ag],['asks','Questions for you',q?q+' open':'None open',q]]}
/* Step 19: undefined until she opens or closes one: then the plans whose four figures equal the chosen plan's are unfolded */
let wkPlDiff,wkPlansFrom=null,wkPlAuto=[];
const WK_RULEICO='<svg class="sp-wkrico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="7.5" height="5.5" rx="1.6"/><rect x="13" y="14.5" width="7.5" height="5.5" rx="1.6"/><path d="M7.25 9.5v4.3a2 2 0 0 0 2 2H13"/></svg>';
function wkPlansTable(){const cho=wkKeyOf(wk),mines=wk.mines.map(m=>m.id),keys=[...mines,...WK_ORDER],PS={},F={},L={},ro=!!wk.sent,end=mines.length>0,cols=end?7:6,
  does=[['k-stock','discrepancies',P=>!!P.looked],['k-disp','re-slot',P=>P.waves.length>0],['sp-kin','inbound',()=>true]];
 for(const k of keys){PS[k]=wkPlan(wkBaseOf(wk,k),wk.V,wk.ans,{},wkHandOf(wk,k),wkRemOf(wk,k),wkAddOf(wk,k));F[k]=wkPlanFigs(PS[k]);L[k]=wkCmpLines(PS[k],k)}
 const arrow=up=>'<svg class="sp-wkarr" viewBox="0 0 12 12" aria-hidden="true"><path d="'+(up?'M6 10V2.5M2.8 5.6 6 2.4l3.2 3.2':'M6 2v7.5M2.8 6.4 6 9.6l3.2-3.2')+'"/></svg>',nm=k=>wkEsc(wkNameOf(wk,k));
 const cell=(o,k)=>{const [txt,n,dir]=F[o][k],n0=F[cho][k][1];if(o===cho||n===n0)return '<td>'+txt+'</td>';const up=n>n0,good=(up?1:-1)*dir>0;
  return '<td><span class="sp-wkpd '+(good?'sp-wkbetter':'sp-wkworse')+'">'+txt+arrow(up)+'<span class="sp-sr"> ('+(good?'better':'worse')+' than '+nm(cho)+')</span></span></td>'};
 const mk=o=>{const on=does.filter(d=>d[2](PS[o])),off=does.filter(d=>!d[2](PS[o]));
  return '<span class="sp-wkdoes" role="img" aria-label="Does '+wkAnd(on.map(d=>d[1]))+(off.length?', not '+wkAnd(off.map(d=>d[1])).replace(' and ',' or '):'')+'">'+does.map(d=>'<i class="kind '+d[0]+(d[2](PS[o])?'':' sp-wkfaint')+'"></i>').join('')+'</span>'};
 const chk=on=>'<span class="sp-wkplchk" aria-hidden="true">'+(on?wkIco('M3.5 8.5l3 3 6-7'):'')+'</span>',figs=o=>['hours','saved','free','undone'].map(k=>cell(o,k)).join('');
 const pick=(o,on)=>'<button type="button" class="sp-wkplpick" data-act="wkopt" data-opt="'+o+'" aria-pressed="'+on+'"'+(ro?' aria-disabled="true"':'')+'>'+nm(o)+'</button>';
 wkPlAuto=WK_ORDER.filter(o=>o!==cho&&['hours','saved','free','undone'].every(k=>F[o][k][0]===F[cho][k][0])&&L[o].some((x,k)=>x[2]!==L[cho][k][2]));
 const val=(x,c)=>{if(x[3]===null||c[3]===null||x[3]===undefined||c[3]===undefined||x[3]===c[3])return x[2];const good=x[3]<c[3];
  return '<span class="sp-wkpd '+(good?'sp-wkbetter':'sp-wkworse')+'">'+x[2]+'<span class="sp-sr"> ('+(good?'better':'worse')+' than '+nm(cho)+')</span></span>'};
 const prop=o=>{const on=o===cho,diff=L[o].map((x,k)=>[x,L[cho][k]]).filter(([x,c])=>x[2]!==c[2]),open=!on&&diff.length&&(wkPlDiff===undefined?wkPlAuto.includes(o):wkPlDiff===o);
  return '<tr class="sp-wkplr'+(on?' sp-wkplon':'')+'" data-opt="'+o+'"><th scope="row">'+chk(on)+'<span class="sp-wkplname">'+pick(o,on)
   +(on?'<span class="sp-wkplsub">Chosen</span>':diff.length?'<button type="button" class="sp-wkplsub sp-wkpldiff" data-act="wkpldiff" data-opt="'+o+'" aria-expanded="'+!!open+'" aria-controls="sp-wkpld-'+o+'">'+(open?'Hide ':'Show ')+wkPl(diff.length,'difference','differences')+wkIco('M4 6l4 4 4-4')+'</button>':'<span class="sp-wkplsub">No other differences</span>')+'</span></th>'
   +'<td>'+mk(o)+'</td>'+figs(o)+(end?'<td class="sp-wkplend"></td>':'')+'</tr>'
   /* Step 19, picture A: the plan and, under it, the chosen plan, on the same lines under one set of headings */
   +(open?'<tr class="sp-wkpldet" id="sp-wkpld-'+o+'"><td colspan="'+cols+'"><table class="sp-wkpldt"><caption class="sp-sr">'+nm(o)+' and '+nm(cho)+', line by line</caption><thead><tr><td></td>'+diff.map(([x])=>'<th scope="col">'+x[1]+'</th>').join('')+'</tr></thead>'
    +'<tbody><tr><th scope="row">'+nm(o)+'</th>'+diff.map(([x,c])=>'<td>'+val(x,c)+'</td>').join('')+'</tr><tr class="sp-wkpldcho"><th scope="row">'+nm(cho)+'<span class="sp-wkplsub">Chosen</span></th>'+diff.map(([,c])=>'<td>'+c[2]+'</td>').join('')+'</tr></tbody></table></td></tr>':'')};
 /* Step 17: her row: where it came from, her changes, Rename, and at its right end the bin that deletes it */
 const mine=k=>{const m=wkMineOf(wk,k),on=k===cho,ch=wkChanges(m),openC=wkPlChg===k&&ch.length,ren=wkRenaming===k&&!ro;
  return '<tr class="sp-wkplr sp-wkplmine'+(on?' sp-wkplon':'')+'" data-opt="'+k+'"><th scope="row">'+chk(on)+'<span class="sp-wkplname">'
   +(ren?'<input type="text" class="sp-wkrename" id="sp-wkren" maxlength="40" value="'+wkEsc(m.name)+'" aria-label="Name of this plan" data-opt="'+k+'" autocomplete="off" spellcheck="false">':pick(k,on))
   +'<span class="sp-wkplsub sp-wkplfrom">From '+WK_OPT[m.from]+'</span><span class="sp-wkpllinks">'
   +(ch.length?'<button type="button" class="sp-wkplsub sp-wkpldiff" data-act="wkplchg" data-opt="'+k+'" aria-expanded="'+!!openC+'" aria-controls="sp-wkplc-'+k+'">'+(openC?'Hide changes':'Show '+wkPl(ch.length,'change','changes'))+wkIco('M4 6l4 4 4-4')+'</button>':'<span class="sp-wkplsub">No changes</span>')
   +(ro?'':'<button type="button" class="sp-wkplsub sp-wkplren" data-act="wkrename" data-opt="'+k+'">Rename</button>')+'</span></span></th>'
   +'<td>'+mk(k)+'</td>'+figs(k)+'<td class="sp-wkplend">'+(ro?'':'<button type="button" class="sp-wkbin sp-wktipb" data-act="wkdelplan" data-opt="'+k+'" aria-label="Delete this plan" data-tip="Delete this plan">'+WK_BIN+'</button>')+'</td></tr>'
   +(openC?'<tr class="sp-wkpldet" id="sp-wkplc-'+k+'"><td colspan="7"><ul class="sp-wkplchg">'+ch.map(x=>'<li>'+x+'</li>').join('')+'</ul></td></tr>':'')};
 const grp=t=>'<tr class="sp-wkplgrp"><th colspan="7" scope="rowgroup">'+t+'</th></tr>';
 const body=mines.length?'<tbody>'+grp('Yours')+mines.map(mine).join('')+'</tbody><tbody>'+grp('Proposed')+WK_ORDER.map(prop).join('')+'</tbody>':'<tbody>'+WK_ORDER.map(prop).join('')+'</tbody>';
 const sk=wk.sent?wk.sent.key||cho:null,sm=sk&&wkMineOf(wk,sk);
 return (wk.sent?'<p class="sp-wkplsent">Sent as '+nm(sk)+'.</p>':'')
  +'<table class="sp-wkplt"><caption class="sp-sr">The plans side by side, against '+nm(cho)+'</caption><thead><tr><th scope="col">Plan</th><th scope="col">Does</th><th scope="col">Driver hours<span class="sp-wkplth2">'+wkQual(PS[cho]).replace(/^[ ,]+/,'')+'</span></th><th scope="col">Saved on Monday</th><th scope="col">Free for inbound</th><th scope="col">Left undone</th>'+(end?'<th scope="col"><span class="sp-sr">Delete</span></th>':'')+'</tr></thead>'+body+'</table>'}
/* The foot: four assumed values as fields with short labels, their full names as spoken labels; "13 more" unfolds the other
   thirteen with their full names and the given values under them; then the rule all plans follow, as one link */
function wkPlansFoot(R){const {F,given}=wkAssumeF(R),V=wk.V,off=wk.sent?' disabled':'',SH=[['crew','Weekend crew','','Weekend crew, drivers a shift'],['check','A check','min','Look at one location and correct the WMS, minutes'],['move','A move','min','Move one pallet and book it in the WMS, minutes'],['take','May take','drivers a shift','Drivers the plan may take a shift from the WMS queue without asking']];
 const lim={crew:[3,25],check:[1,30],move:[1,60],take:[1,12]},rest=Object.keys(F).filter(k=>!SH.some(x=>x[0]===k));
 const short=SH.map(([k,l,u,full])=>'<div class="sp-wkfield sp-wkfshort"><label for="sp-wk-'+k+'">'+l+'</label><span class="sp-wkin"><input id="sp-wk-'+k+'" type="number" inputmode="numeric" min="'+lim[k][0]+'" max="'+lim[k][1]+'" step="1" value="'+V[k]+'" data-wkv="'+k+'" aria-label="'+full+'"'+off+'>'+(u?'<span class="meta">'+u+'</span>':'')+'</span></div>').join('');
 return '<div class="sp-wkplrow"><h3 class="sp-wkplh">All plans assume</h3><div class="sp-wkfields sp-wkshort">'+short+'</div>'+btn('wkmore',wk.more?'Fewer':rest.length+' more'+wkIco('M4 6l4 4 4-4'),'sp-wkplmore','aria-expanded="'+wk.more+'" aria-controls="sp-wkmorebox"')+'</div>'
  +'<div class="sp-wkplmorebox" id="sp-wkmorebox"'+(wk.more?'':' hidden')+'><p class="meta"><span id="sp-wkasum">'+given.length+' values given, '+Object.keys(F).length+' assumed</span>. '+(wk.sent?'The plan was sent with these values.':'Given values come from the WMS, the scans and the rota. Change an assumed value and the plans are worked out again.')+'</p>'
  +'<div class="sp-wkfields">'+rest.map(k=>F[k]()).join('')+'</div><dl class="sp-wkgiven">'+given.map(([t,v])=>'<div><dt>'+t+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></div>'
  +'<div class="sp-wkplrow"><h3 class="sp-wkplh">All plans follow</h3><button type="button" class="sp-wkplrule" data-act="wkrules">'+WK_RULEICO+'<span>'+WK_RULE_NAME+'</span>'+wkIco('M6 4l4 4-4 4')+'</button></div>'}
const WK_RULE_NAME='A destination is not empty';
const wkPlansIsOpen=()=>{const s=$('wkplans');return !!s&&!s.hidden&&!s.classList.contains('sp-wkclosing')};
function wkPlansDraw(focusSel){const s=$('wkplans');if(!s)return;const ae=document.activeElement,typing=ae&&s.contains(ae)&&ae.matches('input,select,textarea'),open=wkPlansIsOpen();
 /* While a value is being changed in the foot, only the rows are drawn again: they follow the value, the field keeps the focus */
 s.toggleAttribute('data-sent',!!wk.sent);
 /* Step 17: while she renames one of her plans the sheet stays as it is */
 if(typing&&ae.matches('.sp-wkrename')&&wkRenaming)return;
 const tab=$('wkpltab');if(typing&&tab){tab.innerHTML=open?wkPlansTable():'';if(open)wkPlansPlace();return}
 const st=s.querySelector('.sp-wkplin')?.scrollTop||0;
 s.innerHTML='<h2 class="sp-sr" id="sp-wkplansh">Plans</h2><div class="sp-wkplin"><div id="sp-wkpltab">'+(open?wkPlansTable():'')+'</div><div class="sp-wkplfoot" id="sp-wkplfoot">'+wkPlansFoot(wkNow())+'</div></div>';
 const inn=s.querySelector('.sp-wkplin');if(inn)inn.scrollTop=st;if(focusSel)s.querySelector(focusSel)?.focus({preventScroll:true});if(open)wkPlansPlace()}
function wkPlansOpen(b){const s=$('wkplans');if(!s||!wk)return;if(wk.open)wkCloseDetail(false,true);wkRangeClose(false);wkLClose(false);
 wkPlansFrom=b;wkPlDiff=undefined;s.hidden=false;s.classList.remove('sp-wkclosing','sp-wkgrow');root.querySelectorAll('[data-act=wkplans]').forEach(x=>x.setAttribute('aria-expanded',String(x===b)));
 wkPlansDraw();if(!wkReduced()){void s.offsetWidth;s.classList.add('sp-wkgrow')}
 (s.querySelector('.sp-wkplpick[aria-pressed="true"]')||s.querySelector('.sp-wkplpick'))?.focus({preventScroll:true})}
function wkPlansClose(focus){const s=$('wkplans');if(!s||s.hidden||s.classList.contains('sp-wkclosing'))return;const b=wkPlansFrom&&(wkPlansFrom.isConnected?wkPlansFrom:$(wkPlansFrom.id.slice(3)));wkPlansFrom=null;
 root.querySelectorAll('[data-act=wkplans]').forEach(x=>x.setAttribute('aria-expanded','false'));
 const done=()=>{if(!s.classList.contains('sp-wkclosing'))return;s.classList.remove('sp-wkclosing');s.hidden=true};
 if(wkReduced()){s.hidden=true}else{s.classList.remove('sp-wkgrow');void s.offsetWidth;s.classList.add('sp-wkclosing');setTimeout(done,170)}
 if(focus&&b)b.focus({preventScroll:true})}
/* The sheet hangs from the control that opened it, aligned to its right edge, over the page; where that would leave the page's
   column on the left it moves right, and it is never wider than the column. It ends above the bar and scrolls inside. */
function wkPlansPlace(){const s=$('wkplans');if(!s||s.hidden)return;let b=wkPlansFrom;if(b&&!b.isConnected)b=wkPlansFrom=$(b.id.slice(3));if(!b){wkPlansClose(false);return}
 const r=b.getBoundingClientRect(),m=root.getBoundingClientRect(),minL=Math.max(8,m.left),maxR=Math.min(innerWidth-8,m.right);
 if(r.bottom<0||r.top>wkFloor()){wkPlansClose(false);return}
 /* Step 17: as wide as the content, from its left edge to its right edge, so nothing of the page shows beside it */
 const w=Math.max(0,maxR-minL),left=minL,top=r.bottom+6;s.style.width=w+'px';s.style.left=left+'px';s.style.top=top+'px';
 s.style.setProperty('--mh',Math.max(160,wkFloor()-top-12)+'px');s.style.transformOrigin=Math.round((r.left+r.right)/2-left)+'px 0'}
/* The two lists: the questions, from the bar or the lead; the jobs that wait, from the lead. In the look of a job's popover. */
let wkLKind=null,wkLFrom=null,wkQOpen=null;
const wkLEl=k=>$(k==='q'?'wkqlist':k==='j'?'wkjlist':'wkulist');
function wkQShort(q){return q.kind==='wave'?'Wave '+q.wave+': scan or a person?':q.kind==='clear'?'Back-aisle checks: may a fresh scan clear them?':q.kind==='dock'||q.kind==='dock2'?'Receiving: lend '+WK_GIVEN.short+' drivers to the dock?':wkQForm(q)}
function wkQLeft(q){const m=(q.none||'').match(/the supervisor on the (\w{3} \d\d:\d\d) shift is asked/);
 if(q.kind==='wave')return m?'Left open, the '+m[1]+' supervisor is asked':'Left open, the wave waits for the scan';
 if(q.kind==='clear')return 'Left open, it means no at '+wkAt(q.until);
 if(q.kind==='dock')return 'Left open, the '+wkAt(WK_SH[5])+' supervisor decides';
 if(q.kind==='dock2')return 'Left open, the plan keeps them at '+wkClock(q.until);
 if(q.kind==='pal')return 'Left open, the pallet goes back at '+wkClock(q.until);
 return (q.none||'').split('. ')[0].replace(/\.$/,'')}
const wkLHead=(id,t)=>'<div class="sp-wklhead"><h2 id="'+id+'">'+t+'</h2><button type="button" class="sp-wklx" data-act="wklclose" aria-label="Close">'+wkIco('M4 4l8 8M12 4l-8 8')+'</button></div>';
function wkQListHTML(R){const qs=wkOpenQs(R);if(wkQOpen&&!qs.some(q=>q.id===wkQOpen))wkQOpen=null;
 return wkLHead('sp-wkqlh',wkAsks(R)||'No questions open')+'<p class="sp-wklsub">'+(qs.length?'None of them holds the plan up.':'Every question has an answer.')+'</p><ul class="sp-wklines">'+qs.map(q=>{const on=wkQOpen===q.id;
  return '<li'+(on?' class="sp-wkqon"':'')+'><button type="button" class="sp-wklitem" data-act="wkqopen" data-q="'+q.id+'" aria-expanded="'+on+'" aria-controls="sp-wkqb-'+q.id+'"><span class="sp-wkqmk" aria-hidden="true"></span><span class="sp-wkltxt"><strong>'+wkQShort(q)+'</strong><span class="meta">'+wkQLeft(q)+'</span></span>'+wkIco(on?'M4 10l4-4 4 4':'M4 6l4 4 4-4')+'</button>'
   +(on?'<div class="sp-wkqbody" id="sp-wkqb-'+q.id+'">'+wkQTiles(R,q)+(wkQKey(q)?'<button type="button" class="link sp-wkshow" data-act="wkqshow" data-q="'+q.id+'">Show it in the plan</button>':'')+'</div>':'')+'</li>'}).join('')+'</ul>'}
function wkJListHTML(R){const L=wkWaitList(R),P=R.P,n=L.jobs.length,inView=L.jobs.filter(p=>L.S.rows.includes(p.parts[0].i)).length;
 const note=n&&!inView?(n===1?'It is not on this shift.':n===2?'Neither is on this shift.':'None of them is on this shift.'):'';
 return wkLHead('sp-wkjlh',n?wkPl(n,'job waits','jobs wait'):'Nothing waits')+(note?'<p class="sp-wklsub">'+note+'</p>':'')+'<ul class="sp-wklines">'+L.jobs.map(p=>'<li><button type="button" class="sp-wklitem" data-act="wkjgo" data-job="'+p.id+':0"><i class="kind '+wkGlyph(p.kind)+'" aria-hidden="true"></i><span class="sp-wkltxt"><strong>'+wkTitle(P,p,0)+'</strong><span class="meta">Waits for '+wkWaitFor(P,p)+(p.origin==='ask'?', or '+(R.sent?'an':'your')+' answer':'')+'. On '+wkAt(WK_SH[p.parts[0].i])+'</span></span>'+wkIco('M6 4l4 4-4 4')+'</button></li>').join('')+'</ul>'}
const wkLIsOpen=k=>{const e=wkLEl(k);return !!e&&!e.hidden&&!e.classList.contains('sp-wkclosing')};
function wkLDraw(){const k=wkLKind,e=k&&wkLEl(k);if(!e||e.hidden)return;const ae=document.activeElement,had=e.contains(ae),sel=had&&ae.dataset.act?'[data-act="'+ae.dataset.act+'"]'+(ae.dataset.q?'[data-q="'+ae.dataset.q+'"]':'')+(ae.dataset.a!==undefined?'[data-a="'+ae.dataset.a+'"]':'')+(ae.dataset.id?'[data-id="'+ae.dataset.id+'"]':''):'';
 const st=e.querySelector('.sp-wklin')?.scrollTop||0;e.innerHTML='<div class="sp-wklin">'+(k==='q'?wkQListHTML(wkNow()):k==='j'?wkJListHTML(wkNow()):wkUListHTML(wkNow()))+'</div>';e.querySelector('.sp-wklin').scrollTop=st;
 if(had){const f=sel&&e.querySelector(sel)||e.querySelector('.sp-wklitem')||e.querySelector('.sp-wklx');f?.focus({preventScroll:true})}wkLPlace()}
function wkLOpen(k,b){const e=wkLEl(k);if(!e||!wk)return;if(wkLKind&&wkLKind!==k)wkLClose(false);if(wk.open)wkCloseDetail(false,true);wkRangeClose(false);wkPlansClose(false);
 wkLKind=k;wkLFrom=b;if(k==='q')wkQOpen=null;if(k==='u'){wkUMore=false;wkUCons=null}e.hidden=false;e.classList.remove('sp-wkclosing','sp-wkgrow');b.setAttribute('aria-expanded','true');wkLDraw();
 if(!wkReduced()){void e.offsetWidth;e.classList.add('sp-wkgrow')}(e.querySelector('.sp-wklitem')||e.querySelector('.sp-wklx'))?.focus({preventScroll:true})}
function wkLClose(focus){const k=wkLKind,e=k&&wkLEl(k);if(!e||e.hidden)return;const b=wkLFrom&&(wkLFrom.isConnected?wkLFrom:$(wkLFrom.id.slice(3)));wkLKind=null;wkLFrom=null;
 root.querySelectorAll('[data-act=wkqlist],[data-act=wkjlist],[data-act=wkundone]').forEach(x=>x.setAttribute('aria-expanded','false'));
 if(wkReduced()){e.hidden=true}else{e.classList.remove('sp-wkgrow');void e.offsetWidth;e.classList.add('sp-wkclosing');setTimeout(()=>{if(e.classList.contains('sp-wkclosing')){e.classList.remove('sp-wkclosing');e.hidden=true}},170)}
 if(focus&&b)b.focus({preventScroll:true})}
/* From the bar the list opens above it, aligned to the button's right edge, and grows upward; from the lead it opens under the
   link. Either way it stays between the pinned line and the bar, and scrolls inside. */
function wkLPlace(){const k=wkLKind,e=k&&wkLEl(k);if(!e||e.hidden)return;let b=wkLFrom;if(b&&!b.isConnected)b=wkLFrom=$(b.id.slice(3));if(!b){wkLClose(false);return}
 const r=b.getBoundingClientRect(),m=root.getBoundingClientRect(),minL=Math.max(8,m.left),maxR=Math.min(innerWidth-8,m.right),w=Math.min(k==='u'?372:456,maxR-minL),fl=wkFloor(),pin=wkPinned()+8;
 if(!b.closest('#sp-wkcommit')&&(r.bottom<0||r.top>fl)){wkLClose(false);return}e.style.width=w+'px';
 if(b.closest('#sp-wkcommit')){const left=Math.max(minL,Math.min(maxR,r.right)-w),mh=Math.max(160,fl-8-pin);e.style.setProperty('--mh',mh+'px');e.style.left=left+'px';e.style.top=Math.max(pin,fl-8-e.offsetHeight)+'px';e.style.transformOrigin=Math.round(r.right-left-40)+'px 100%'}
 else{const left=Math.max(minL,Math.min(r.left,maxR-w)),top=r.bottom+6;e.style.setProperty('--mh',Math.max(160,fl-top-12)+'px');e.style.left=left+'px';e.style.top=top+'px';e.style.transformOrigin=Math.round(r.left-left+20)+'px 0'}}
/* A job a list leads to: the range grows to its row if it must, it comes into view, and its popover opens */
function wkGoJob(key,from){if(wkLv()){wkLevel('site',null,()=>wkGoJob(key,from));return}const job=()=>root.querySelector('#sp-wkdiary [data-wk="'+key+'"]'),go=()=>{const j=job();if(j)wkBring(j,()=>wkOpenDetail(key,from&&from.isConnected?from:j))},r=job()?.closest('.sp-wkrow');
 if(r&&r.hidden){const f=wkEndOf();wkGrow(+r.dataset.shift);wkRangeShift(f,wkEndOf(),go)}else go()}
/* The bar at the foot of the window: the status sentence on one line, then the questions and Send to the floor, or after sending
   the questions and the clock. Where both do not fit, the sentence goes above the buttons. */
function wkMsgHTML(){let m=msg||'Nothing has gone to the floor yet.';if(wkLv()==='network')m='North: '+(/^[A-Z][a-z]/.test(m)?m[0].toLowerCase()+m.slice(1):m);const i=m.indexOf('. '),e=wkEsc;
 const links=(wkMsgRename&&!wk.sent&&wkMineOf(wk,wkMsgRename)?' <button type="button" class="link sp-wkmlink" data-act="wkrenamebar">Rename</button>':'')+(wkUndoSnap&&!wk.sent?' <button type="button" class="link sp-wkmlink" id="sp-wkundo" data-act="wkundo">Undo</button>':'');
 return ((i>0?'<strong>'+e(m.slice(0,i+1))+'</strong> '+e(m.slice(i+2)):'<strong>'+e(m)+'</strong>')+links).replace(/\{\{/g,'<span class="sp-wkmopt">').replace(/\}\}/g,'</span>')}
/* Step 18: a sentence may have a part that goes where the bar has no room for it on one line; what is read out keeps it */
const wkPlainMsg=m=>String(m||'').replace(/\{\{|\}\}/g,'');
function wkBarFit(){const b=$('wkcommit'),m=$('wkmsg'),g=b&&b.querySelector('.sp-wkcommitr');if(!m||!g)return;b.classList.remove('sp-wktight');
 if(m.querySelector('.sp-wkmopt')&&Math.abs(m.getBoundingClientRect().top-g.getBoundingClientRect().top)>12)b.classList.add('sp-wktight')}
function wkBarRight(R){const W=wk,t=wkAsksBar(R),q=t?'<button type="button" class="sp-wkqbtn" id="sp-wkqbtn" data-act="wkqlist" aria-haspopup="dialog" aria-expanded="'+(wkLKind==='q'&&wkLFrom&&wkLFrom.id==='sp-wkqbtn')+'" aria-controls="sp-wkqlist"'+(t.endsWith(' for you')?' aria-label="'+t+'"':'')+'><i aria-hidden="true"></i><span>'+t.replace(/ for you$/,'<span class="sp-wkqyou"> for you</span>')+'</span>'+wkIco('M4 6l4 4 4-4')+'</button>':'';
 /* Step 19: after sending, Back, Next and the moments are in the demo remote; the bar keeps the sentence and the questions */
 return W.sent?q:q+btn('wksend','Review and send','btn go','aria-haspopup="dialog"')}
/* Step 19: the clock in the demo remote. The site time and the moment's name, Back and Next with their keys, the next moment
   in words, and the list of all moments. Before sending there are no moments yet. Its focus is kept as it is drawn again.
   Step 26: between Back and Next and the next moment in words, the clock's own row: Play with its key and the speed, the words
   and two buttons while a decision has stopped it, and the slider for the site time. The parts are made once and then kept
   up in place, so a drag on the slider, the focus on Play and the cursor in the list all survive a redraw. */
let wkDemoLast='',wkDemoParts=null;
const wkKbd=k=>'<span class="dr-key" aria-hidden="true">'+k+'</span>';
const wkDemoNow=(t,M)=>{const cur=wk.sent?M.find(x=>Math.abs(x.t-t)<WK_EPS):null;return '<b>'+wkAt(t)+'</b>, '+(!wk.sent?'not sent yet':cur?cur.w:!wkClk.on?'between moments':wkClk.mode==='ff'?'fast forward':wkClk.mode==='fb'?'fast backward':'playing')};
function wkDemoDraw(c,R){const W=wk,M=W.sent?wkMoments():[],t=W.sent?W.clock:WK_NOW,
  prev=W.sent?[...M].reverse().find(x=>x.t<t-WK_EPS):null,next=W.sent?M.find(x=>x.t>t+WK_EPS):null,kbd=wkKbd;
 const nav='<button type="button" class="dr-btn" data-act="wkback" aria-keyshortcuts="B"'+(prev?' aria-label="Back to '+wkAt(prev.t)+', '+prev.w+'"':' disabled')+'>'+kbd('B')+'Back</button>'
  +'<button type="button" class="dr-btn dr-go" data-act="wknext" aria-keyshortcuts="N"'+(next?' aria-label="Next: '+wkAt(next.t)+', '+next.w+'"':' disabled')+'>'+kbd('N')+'Next</button>';
 const line=!W.sent?'The clock starts when the plan is sent.':next?'Next is '+wkAt(next.t)+', '+next.w:'This is the last moment.';
 const opts='<option value="" selected hidden>'+(M.length?'All '+M.length+' moments':'No moments yet')+'</option>'+M.map(x=>'<option value="'+x.t+'">'+wkAt(x.t)+', '+x.w+'</option>').join('');
 const a=document.activeElement,had=a&&c.contains(a)?a:null,keep=had?(had.dataset.act?'[data-act="'+had.dataset.act+'"]'+(had.dataset.speed?'[data-speed="'+had.dataset.speed+'"]':''):had.id?'#'+had.id:''):'';
 if(!c.querySelector('#sp-wkslide')||!wkDemoParts){c.innerHTML='<div class="dr-top"><p class="dr-now"></p><div class="dr-nav"></div></div>'+wkRunHTML()
  +'<p class="dr-line"></p><label class="sr" for="sp-wkjump">Go to a moment</label><select id="sp-wkjump"></select>';wkDemoParts={now:'',nav:'',line:'',opts:''}}
 const P=wkDemoParts,put=(k,sel,h)=>{if(P[k]!==h){P[k]=h;c.querySelector(sel).innerHTML=h}};
 put('now','.dr-now',wkDemoNow(t,M));put('nav','.dr-nav',nav);put('line','.dr-line',line);put('opts','#sp-wkjump',opts);
 const j=c.querySelector('#sp-wkjump');if(j.disabled!==!M.length)j.disabled=!M.length;
 wkRunSync(c,t);
 /* A control that was pressed and is gone or disabled hands the focus to its new self, or to the first control that works */
 if(had&&(!had.isConnected||had.disabled)){let n=keep?c.querySelector(keep):null;if(!n||n.disabled)n=c.querySelector('button:not(:disabled),select:not(:disabled),input:not(:disabled)');n?.focus({preventScroll:true})}}
/* Step 19: what the page in view gives the remote: Restart with the plan's page, the clock with the weekend plan, the script once
   it is sent. The remote shows its parts by these and keeps its place (src/remote.js). */
function demoSync(R){const d=document.getElementById('demo');if(!d)return;const on=!!(root&&root.isConnected),k=on&&caseName==='weekend'&&view==='lanes'&&!!wk;
 const set=(a,v)=>{if(v)d.setAttribute(a,'1');else d.removeAttribute(a)};set('data-restart',on);set('data-clock',k);set('data-script',k&&!!wk.sent);
 /* Step 26: the plan out of view stops the clock */
 if(!k&&wkClk.on)wkPlayHalt('view');
 /* Step 20: the other sample cases' clock: the shift's time on the plan and the shift overview, the map's time on the map */
 const tm=on&&caseName!=='weekend'?(view==='map'?'map':['lanes','overview','rule'].includes(view)?'plan':''):'';if(d.getAttribute('data-time')!==(tm||null)){if(tm)d.setAttribute('data-time',tm);else d.removeAttribute('data-time')}spDemoDraw(tm);
 const c=document.getElementById('demo-clock');if(c){if(k&&R)wkDemoDraw(c,R);else if(!k&&c.firstChild){c.innerHTML='';wkDemoLast=''}}
 const f=document.getElementById('sp-wkfacts');if(f&&!(k&&wk.sent)&&f.firstChild)f.innerHTML='';
 if(typeof window.demoLayout==='function')window.demoLayout()}
/* ===== Step 26: the clock runs (17 December) =====
   After sending, the clock group of the demo remote also has fast backward (key R), Play (key P) and fast forward (key F), the
   speed as a list of five, and a slider for the site time. Nothing of it is on the plan's pages. Fast forward and fast backward
   run at four times the chosen speed like a steady drag of the slider: the page is brought up to date at every change without
   its long movements and without resting on the moments; fast forward stops for a decision as Play does, fast backward only
   at Fri 09:00. While it plays, the site time runs on by whole minutes; the page always
   shows what a jump to that minute shows. Between changes only the readouts move (wkReadouts): the remote's time and slider,
   the pinned line's time, the head's time, the hour on the time line, the ages under the figures, a running scan's fill, the
   handheld's clock and the "At" of a popover's stages. Each minute the page's parts are worked out for the new minute and
   compared with the minute shown, the readouts masked (wkSigAt): where they differ, the page is brought up to date at once,
   with no view transition (a scan starting or ending, the last 5 moves reported, a WMS feed). A named moment is landed on
   exactly, with the move Next makes, and the clock rests on it about 1.2 s (0.4 s under reduced motion). It stops by itself
   when a decision lands with a person (a question gets a holder it did not have the minute before), at Mon 06:00, when
   anything else moves the time and when the plan leaves the view. The engine is asked through wkRun, never wkRunAt, so its
   store keeps only the boundaries the handovers ask for. */
const WK_SPEEDS=[[1,'1 min a second'],[5,'5 min a second'],[15,'15 min a second'],[60,'1 hour a second'],[240,'4 hours a second']];
const wkClk={on:false,mode:'',speed:15,acc:0,last:0,raf:0,rest:0,cur:0,hold:null,stop:null,moms:null,momsKey:'',drag:false,dragT:null,dragTimer:0,dragLast:0,draws:0,ticks:0};
let wkPlSelf=false,wkPlain=0;
const wkMin=t=>Math.round(t*60);
const wkSpeedW=()=>(WK_SPEEDS.find(x=>x[0]===wkClk.speed)||WK_SPEEDS[2])[1];
/* The sentence a jump to t puts in the bar (wkGo says it) */
const wkGoSay=(t,why)=>wkAt(t)+(why?', '+why:'')+'. '+wkRun(wk,t).moved+' of '+WK_GIVEN.pallets+' moves in the WMS.';
const wkPlCan=()=>!!(wk&&wk.sent&&root&&root.isConnected&&caseName==='weekend'&&view==='lanes'&&!wk.ghost&&root.querySelector('.sp-wkview'));
function wkMomsNow(){const k=wkRunKey(wk);if(!wkClk.moms||wkClk.momsKey!==k){wkClk.moms=wkMoments();wkClk.momsKey=k}return wkClk.moms}
const wkHolders=R=>{const h={};for(const q of Object.values(R.Q))if(q.holder)h[q.id]=q.holder;return h};
/* Said to a screen reader: when it starts, when it stops and why. The moments are said in the bar, as on Next. */
let wkPlSayT=0;
function wkPlSay(t){const l=document.getElementById('live');if(!l)return;clearTimeout(wkPlSayT);l.textContent='';wkPlSayT=setTimeout(()=>{l.textContent=t},60)}
/* The row of fast backward, Play and fast forward, the speed, the words and buttons of a stop, and the slider, made once in the
   clock group. The double arrows are drawn in the look of the remote's other marks. */
const WK_FB='<svg class="dr-ico" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M14.5 3.5v9L8.5 8zM7.5 3.5v9L1.5 8z"/></svg>',WK_FF='<svg class="dr-ico" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M1.5 3.5v9l6-4.5zM8.5 3.5v9l6-4.5z"/></svg>';
function wkRunHTML(){return '<div class="dr-run">'
 +'<div class="dr-playrow"><button type="button" class="dr-btn dr-fast" data-act="wkfb" aria-keyshortcuts="R" aria-label="Fast backward" title="Fast backward" aria-pressed="false">'+wkKbd('R')+WK_FB+'</button>'
 +'<button type="button" class="dr-btn dr-play" data-act="wkplay" aria-keyshortcuts="P">'+wkKbd('P')+'<span class="dr-playw">Play</span></button>'
 +'<button type="button" class="dr-btn dr-fast" data-act="wkff" aria-keyshortcuts="F" aria-label="Fast forward" title="Fast forward" aria-pressed="false">'+wkKbd('F')+WK_FF+'</button></div>'
 +'<div class="dr-speedrow"><label class="dr-label" for="sp-wkspeed">Speed</label><select id="sp-wkspeed">'+WK_SPEEDS.map(([v,w])=>'<option value="'+v+'"'+(v===wkClk.speed?' selected':'')+'>'+w+'</option>').join('')+'</select></div>'
 +'<div class="dr-stop" hidden><p class="dr-stopw"></p><button type="button" class="dr-btn dr-go" data-act="wkreview">Review decision</button><button type="button" class="dr-btn" data-act="wkcont">Continue simulation without answering</button></div>'
 +'<label class="sr" for="sp-wkslide">Site time</label><input class="dr-range" id="sp-wkslide" type="range" min="'+wkMin(WK_NOW)+'" max="'+wkMin(WK_END)+'" step="1" value="'+wkMin(WK_NOW)+'" aria-valuetext="'+wkAt(WK_NOW)+'"></div>'}
/* The questions that stopped the clock and still wait, while it stands where it stopped */
function wkPlWaiting(){const s=wkClk.stop;if(!s||wkClk.on||!wk||!wk.sent||Math.abs(wk.clock-s.t)>WK_EPS)return [];const R=wkNow();return s.ids.filter(id=>R.Q[id]&&R.Q[id].holder)}
function wkRunSync(c,t){const r=c.querySelector('.dr-run');if(!r)return;const sent=!!wk.sent,end=t>=WK_END-WK_EPS,start=t<=WK_NOW+WK_EPS,md=wkClk.on?wkClk.mode:'';
 const p=r.querySelector('[data-act=wkplay]'),w=p.querySelector('.dr-playw'),lab=md==='play'?'Pause':'Play';if(w.textContent!==lab)w.textContent=lab;
 const pd=!sent||end&&md!=='play';if(p.disabled!==pd)p.disabled=pd;
 for(const [k,off] of [['ff',!sent||end&&md!=='ff'],['fb',!sent||start&&md!=='fb']]){const b=r.querySelector('[data-act=wk'+k+']'),on=String(md===k);if(b.disabled!==off)b.disabled=off;if(b.getAttribute('aria-pressed')!==on)b.setAttribute('aria-pressed',on)}
 const sp=r.querySelector('#sp-wkspeed'),sv=String(wkClk.speed);if(sp.disabled!==!sent)sp.disabled=!sent;if(sp.value!==sv)sp.value=sv;
 const s=r.querySelector('#sp-wkslide'),m=String(wkMin(t)),vt=wkAt(t);if(s.disabled!==!sent)s.disabled=!sent;if(!wkClk.drag&&s.value!==m)s.value=m;if(s.getAttribute('aria-valuetext')!==vt)s.setAttribute('aria-valuetext',vt);
 const box=r.querySelector('.dr-stop'),q=wkPlWaiting(),show=q.length>0;if(box.hidden===show)box.hidden=!show;
 if(show){const x=q.length===1?'Paused. A decision is waiting.':'Paused. '+wkCap(wkWord(q.length))+' decisions are waiting. Review decision goes to the first.',e=box.querySelector('.dr-stopw');if(e.textContent!==x)e.textContent=x}}
/* The remote drawn again with what is true now, where the plan's clock is shown */
function wkDemoRefresh(){const c=document.getElementById('demo-clock'),d=document.getElementById('demo');if(c&&d&&wk&&d.getAttribute('data-clock')==='1'&&c.firstChild)wkDemoDraw(c,null)}
/* Each tick: the remote's first line and its Play row and slider, nothing else of it */
function wkDemoTick(){const c=document.getElementById('demo-clock');if(!c||!wk||!c.querySelector('#sp-wkslide'))return;const t=wk.clock,n=c.querySelector('.dr-now'),h=wkDemoNow(t,wkMomsNow());
 if(wkDemoParts&&wkDemoParts.now!==h){wkDemoParts.now=h;n.innerHTML=h}wkRunSync(c,t)}
/* What the page shows at minute t apart from its readouts: the head, the figures, the pinned line, the plan, the bar's right side,
   an open popover and an open list, each as it is drawn, with the readouts masked */
const wkSigNorm=s=>s.replace(/(<div class="pl-now"[^>]*><span>)[^<]*/g,'$1~').replace(/(<strong class="sp-wktime">)[^<]*/g,'$1~').replace(/(<span>North, )[^<]*/g,'$1~')
 .replace(/(<p class="sp-wkages"[^>]*>)[\s\S]*?<\/p>/g,'$1~').replace(/--p:[^%;"]*%/g,'--p:~').replace(/(Driver's handheld, )\d\d:\d\d/g,'$1~')
 .replace(/(<div class="scr"><p class="meta">)\d\d:\d\d(<\/p><h2>(?:All 5 moves are reported|Nothing for you on this shift\.)<\/h2>)/g,'$1~$2')
 .replace(/(Nothing on this handheld from the plan at )\d\d:\d\d/g,'$1~').replace(/(<span class="sp-wkplab">Done in (?:three stages|one stage)<\/span><span class="sp-wkpstate[^"]*">At )[A-Z][a-z]{2} \d\d:\d\d/g,'$1~');
function wkSigAt(t){const keep=wk.clock;wk.clock=t;try{const R=wkRun(wk,t),d=$('wkdetail');
  let s=(barKey==='wk'&&view==='lanes'?wkHead(R):'')+'\u0001'+wkLine(R)+'\u0001'+wkClockHTML()+'\u0001'+wkDiary(R)+'\u0001'+wkBarRight(R)+'\u0001'+wkDiaryName(t)+'\u0001'+wkRangeName(wkRangeAt(t));
  if(d&&d.open&&wk.open)s+='\u0001'+(wkDetail(R,wk.open)||'');
  if(wkLKind)s+='\u0001'+(wkLKind==='q'?wkQListHTML(R):wkLKind==='j'?wkJListHTML(R):wkUListHTML(R));
  return wkSigNorm(s)}finally{wk.clock=keep}}
/* The readouts, moved in place to the minute of R */
function wkReadouts(R){if(!root)return;const t=R.t,c=wkClock(t),set=(e,v)=>{if(e&&e.textContent!==v)e.textContent=v};
 set(root.querySelector('#sp-wkclock .sp-wktime'),wkAt(t));
 const st=$('wkst'),s0=st&&st.firstElementChild;if(s0&&s0.tagName==='SPAN'&&s0.textContent.startsWith('North, '))set(s0,'North, '+wkAtW(t));
 root.querySelectorAll('#sp-wkdiary .sp-wknowbox .pl-now>span').forEach(e=>set(e,c));
 const ag=root.querySelector('#sp-wkline .sp-wkages');if(ag){const m=wkLine(R).match(/<p class="sp-wkages"[^>]*>([\s\S]*?)<\/p>/);if(m&&ag.innerHTML!==m[1])ag.innerHTML=m[1]}
 root.querySelectorAll('#sp-wkdiary .sp-wkscan.sp-wks-run:not(.sp-wkplay)').forEach(b=>{const k=(b.dataset.wk||'').split(':'),bar=b.querySelector('.sp-wkbar');let s=null;
  if(k[0]==='scan')s=wkScanInfo(R,+k[1],k[2]);else if(k[0]==='ms'){const my=wkMyScan(R.P,k[1]);if(my)s=wkMyScanInfo(R,my)}
  if(s&&bar){const v='--p:'+s.p*100+'%';if(bar.getAttribute('style')!==v)bar.setAttribute('style',v)}});
 root.querySelectorAll('#sp-wkdiary .sp-wkscreens .sp-wkslabel').forEach(e=>{if(/^Driver's handheld, \d\d:\d\d$/.test(e.textContent))set(e,"Driver's handheld, "+c)});
 root.querySelectorAll('#sp-wkdiary .sp-wkscreens .hh .scr>p.meta').forEach(e=>{const h=e.nextElementSibling;
  if(!e.previousElementSibling&&/^\d\d:\d\d$/.test(e.textContent)&&h&&h.tagName==='H2'&&/^(All 5 moves are reported|Nothing for you on this shift\.)$/.test(h.textContent))set(e,c);
  else if(/^Nothing on this handheld from the plan at \d\d:\d\d\.$/.test(e.textContent))set(e,'Nothing on this handheld from the plan at '+c+'.')});
 const d=$('wkdetail');if(d&&d.open)d.querySelectorAll('.sp-wkprow').forEach(r=>{const l=r.querySelector('.sp-wkplab'),v=r.querySelector('.sp-wkpstate');
  if(l&&v&&/^Done in (three stages|one stage)$/.test(l.textContent)&&/^At /.test(v.textContent)){const h='At <span class="sp-nw">'+wkAt(t)+'</span>';if(v.innerHTML!==h)v.innerHTML=h}})}
function wkPlayStart(mode){mode=mode||'play';if(!wkPlCan())return;if(wkClk.on&&wkClk.mode===mode)return;
 if(mode==='fb'?wk.clock<=WK_NOW+WK_EPS:wk.clock>=WK_END-WK_EPS)return;clearTimeout(wkClk.dragTimer);wkClk.dragTimer=0;wkClk.dragT=null;
 const was=wkClk.on;wkClk.stop=null;wkAliveAsk(false);wkClk.on=true;wkClk.mode=mode;wkClk.cur=wkMin(wk.clock);wkClk.acc=wkClk.cur;wkClk.last=performance.now();wkClk.hold=null;if(mode!=='play')wkClk.rest=0;
 wkPlSay((mode==='ff'?'Fast forward':mode==='fb'?'Fast backward':'Playing')+' from '+wkAt(wk.clock)+', '+(mode==='play'?wkSpeedW():'four times '+wkSpeedW())+'.');wkDemoTick();
 if(!was||!wkClk.raf){cancelAnimationFrame(wkClk.raf);wkClk.raf=requestAnimationFrame(wkPlayFrame)}}
/* Stopped: by Pause or P, by a decision, at the end, because something else moved the time, or because the plan left the view.
   Paused between moments, the bar says what a jump to that minute says, as it does at a moment. */
function wkPlayHalt(why,n){const was=wkClk.on;wkClk.on=false;if(wkClk.raf){cancelAnimationFrame(wkClk.raf);wkClk.raf=0}if(!was)return;if(wk&&wk.hours)wkHoursTick(wkClk.cur/60);
 /* The minute it stands on: the clock's own, since a landing's page move may not have set wk.clock yet */
 const t=wkClk.cur/60;if(why==='pause'||why==='decision'||why==='end'||why==='start'){const mo=wkMomsNow().find(x=>Math.abs(x.t-t)<WK_EPS),s=wkGoSay(t,mo?mo.w:'');if(msg!==s)wkAnnounce(s)}
 n=n||1;wkPlSay(why==='decision'?(n===1?'Paused. A decision is waiting.':'Paused. '+wkCap(wkWord(n))+' decisions are waiting.'):why==='end'?'Paused. The plan ends at '+wkAt(WK_END)+'.':why==='start'?'Paused. '+wkAt(WK_NOW)+', when the plan was sent.':why==='view'?'Paused. The plan is out of view.':'Paused at '+wkAt(t)+'.');
 wkAliveAsk(why==='decision');wkDemoRefresh()}
/* Restart, or a new weekend: the clock stops, and the words of a stop go */
function wkPlReset(){wkClk.on=false;wkClk.mode='';if(wkClk.raf){cancelAnimationFrame(wkClk.raf);wkClk.raf=0}clearTimeout(wkClk.dragTimer);wkClk.dragTimer=0;wkClk.dragT=null;wkClk.stop=null;wkClk.hold=null;wkClk.moms=null;wkClk.rest=0}
/* Anything else that moves the time stops the clock, and the words of a stop go */
function wkPlayMoved(){wkAliveAsk(false);if(wkClk.on)wkPlayHalt('moved');if(wkClk.stop){wkClk.stop=null;wkDemoRefresh()}}
function wkPlayFrame(now){wkClk.raf=0;if(!wkClk.on)return;
 if(!wkPlCan()){wkPlayHalt('view');return}
 const dt=Math.min(250,Math.max(0,now-wkClk.last));wkClk.last=now;
 /* At rest on a moment, or while the page moves, the clock waits */
 if(now<wkClk.rest||wkMoving>0||leveling>0){wkClk.raf=requestAnimationFrame(wkPlayFrame);return}
 if(wkMin(wk.clock)!==wkClk.cur){wkPlayHalt('moved');return}
 const md=wkClk.mode,rate=(md==='play'?1:4)*wkClk.speed;
 if(md==='fb'){wkClk.acc-=dt/1000*rate;const target=Math.max(wkMin(WK_NOW),Math.ceil(wkClk.acc-1e-9));if(target<wkClk.cur){wkFastStep(target);if(target<=wkMin(WK_NOW))wkPlayHalt('start')}}
 else{wkClk.acc+=dt/1000*rate;const target=Math.min(wkMin(WK_END),Math.floor(wkClk.acc+1e-9));if(target>wkClk.cur)(md==='ff'?wkFastTo:wkPlayTo)(target)}
 /* Step 28: with the running shift by the hour, the line travels on every frame; its words keep the clock's whole minute */
 if(wkClk.on&&wk.hours&&!wkMoving)wkHoursTick(wkClk.acc/60,wkClk.cur/60);
 if(wkClk.on)wkClk.raf=requestAnimationFrame(wkPlayFrame)}
/* On by whole minutes to target: each minute is asked whether a question gets a new holder and whether it is a named moment */
function wkPlayTo(target){const M=wkMomsNow(),key=wkRunKey(wk);let m=wkClk.cur,prev=wkClk.hold&&wkClk.hold.m===m&&wkClk.hold.key===key?wkClk.hold.h:wkHolders(wkRun(wk,m/60));
 while(m<target){m++;const h=wkHolders(wkRun(wk,m/60)),landed=Object.keys(h).filter(id=>h[id]!==prev[id]);prev=h;wkClk.hold={m,key,h};
  const mo=M.find(x=>wkMin(x.t)===m);
  if(mo){wkPlayLand(mo,landed);return}
  if(landed.length){wkPlayStep(m);wkClk.stop={t:m/60,ids:landed,mode:'play'};wkPlayHalt('decision',landed.length);return}}
 wkPlayStep(m)}
/* A minute that is not a moment: as a jump there sets it, then either the readouts or, where the page changes, the page */
function wkPlayStep(m){const t=m/60,was=wkSigAt(wk.clock);wkClk.cur=m;wkClk.ticks++;
 wk.clock=t;wk.range=wkRangeAt(t);wk.hhNote=null;
 if(wkSigAt(t)!==was){wkUpdate();wkClk.draws++}else wkReadouts(wkRun(wk,t));
 wkDemoTick()}
/* A named moment: the clock lands on it exactly, the page moves as on Next, and the clock rests while it moves */
function wkPlayLand(mo,landed){const m=wkMin(mo.t);wkClk.cur=m;wkClk.acc=m;wkClk.ticks++;
 wkPlSelf=true;try{wkGo(mo.t,mo.w)}finally{wkPlSelf=false}
 /* The page move sets the time when it runs; the remote says the moment at once */
 wk.clock=mo.t;
 wkClk.rest=performance.now()+(wkReduced()?400:1200);
 if(mo.t>=WK_END-WK_EPS){wkPlayHalt('end');return}
 if(landed.length){wkClk.stop={t:mo.t,ids:landed,mode:'play'};wkPlayHalt('decision',landed.length);return}
 wkDemoTick()}
/* Fast forward: on by whole minutes to target, each minute asked whether a question gets a new holder, as Play asks; the moments
   are passed without resting. Mon 06:00 stops it. */
function wkFastTo(target){const key=wkRunKey(wk);let m=wkClk.cur,prev=wkClk.hold&&wkClk.hold.m===m&&wkClk.hold.key===key?wkClk.hold.h:wkHolders(wkRun(wk,m/60));
 while(m<target){m++;const h=wkHolders(wkRun(wk,m/60)),landed=Object.keys(h).filter(id=>h[id]!==prev[id]);prev=h;wkClk.hold={m,key,h};
  if(landed.length){wkFastStep(m);wkClk.stop={t:m/60,ids:landed,mode:'ff'};wkPlayHalt('decision',landed.length);return}}
 wkFastStep(m);if(m>=wkMin(WK_END))wkPlayHalt('end')}
/* A step of fast forward or fast backward, as a steady drag of the slider: where the page changes it is brought up to date at
   once, as a jump there does (wkGo with no view transition, no scan played, nothing said, the scroll left as it is); where it
   does not, only the readouts move */
function wkFastStep(m){const t=m/60,was=wkSigAt(wk.clock),row=wkClockRow(wk.clock)!==wkClockRow(t);wkClk.cur=m;wkClk.ticks++;
 if(row||wkSigAt(t)!==was){const mo=wkMomsNow().find(x=>Math.abs(x.t-t)<WK_EPS);wkPlSelf=true;try{wkGo(t,mo?mo.w:'',null,null,{plain:true,quiet:true,noview:true})}finally{wkPlSelf=false}wkClk.draws++}
 else{wk.clock=t;wk.range=wkRangeAt(t);wk.hhNote=null;wkReadouts(wkRun(wk,t))}
 wkDemoTick()}
/* Review decision: the place on the plan where the first question is answered today. A question with the supervisor on shift is
   answered on the supervisor's tablet, in the running shift's opened handover: it is opened, the tablet comes into view under
   the pinned line and the focus goes to the question's first answer. A question with the site manager opens on its job's
   popover, or in the plan's list of questions. The clock stays stopped. */
function wkReview(){const s=wkClk.stop;if(!s||!wk||!wk.sent)return;const R=wkNow(),qs=wkQuestions(R),q=s.ids.map(id=>qs.find(x=>x.id===id)).find(x=>x&&x.holder);if(!q)return;
 const z=wkClockRow(wk.clock),tab=()=>root.querySelector('.sp-wkrow[data-shift="'+z+'"] .sp-wktab'),ans=()=>tab()?.querySelector('[data-act=wkans][data-q="'+q.id+'"]');
 const show=()=>{const t=tab(),b=ans();if(!t||!b){wkReviewJob(q);return}wkBring(t,()=>b.focus({preventScroll:true}))};
 if(q.holder==='sup'){if(wkLKind)wkLClose(false);if(wk.open)wkCloseDetail(false,true);if(wk.ho.has(z))show();else wkMove(()=>{wk.ho.add(z);wkUpdate()},show,true);return}
 wkReviewJob(q)}
function wkReviewJob(q){const key=wkQKey(q);if(key&&root.querySelector('#sp-wkdiary [data-wk="'+key+'"]')){wkGoJob(key,null);return}
 const b=$('wkqbtn');if(!b)return;if(wkLKind!=='q')wkLOpen('q',b);wkQOpen=q.id;wkLDraw();$('wkqb-'+q.id)?.scrollIntoView({block:'nearest'})}
/* The slider: dragged, the readouts follow at once and the page at most four times a second, without its long movement; let
   go, the page is as after a jump to that minute, and the running shift is in view as after Next */
function wkSlideInput(m){wkPlayMoved();const t=m/60;wkClk.dragT=t;const R=wkRun(wk,t),c=document.getElementById('demo-clock'),n=c&&c.querySelector('.dr-now');
 if(n&&wkDemoParts){const h=wkDemoNow(t,wkMomsNow());if(wkDemoParts.now!==h){wkDemoParts.now=h;n.innerHTML=h}}wkReadouts(R);if(wk.hours){root.classList.add('sp-wkhdrag');wkHoursTick(t)}
 const now=performance.now();if(now-wkClk.dragLast>=250)wkSlideApply();else if(!wkClk.dragTimer)wkClk.dragTimer=setTimeout(wkSlideApply,250-(now-wkClk.dragLast))}
function wkSlideApply(){clearTimeout(wkClk.dragTimer);wkClk.dragTimer=0;wkClk.dragLast=performance.now();const t=wkClk.dragT;if(t===null||!wkPlCan()||Math.abs(t-wk.clock)<WK_EPS)return;
 const mo=wkMomsNow().find(x=>Math.abs(x.t-t)<WK_EPS);wkGo(t,mo?mo.w:'',null,null,{plain:true,quiet:true,noview:true})}
function wkSlideDone(m){clearTimeout(wkClk.dragTimer);wkClk.dragTimer=0;wkClk.dragT=null;wkClk.drag=false;if(root)root.classList.remove('sp-wkhdrag');if(!wkPlCan())return;const t=m/60,mo=wkMomsNow().find(x=>Math.abs(x.t-t)<WK_EPS);
 wkGo(t,mo?mo.w:'',null,null,{plain:true})}
function wkBarHTML(R){return '<p class="sp-wkmsg" id="sp-wkmsg" role="status">'+wkMsgHTML()+'</p><div class="sp-wkcommitr">'+wkBarRight(R)+'</div>'}
/* The questions button in the bar: the count and who holds them, in a few words. The list it opens says it in full. */
function wkAsksBar(R){const W=wkCtx||wk,n=wkQuestions(R).filter(q=>q.holder).length;if(!n)return '';
 /* Step 17: after sending only the count; the list's title says who holds them */
 return wkPl(n,'question','questions')+(W.sent?'':' for you')}
/* The page's room under its last line is the bar's height (a custom property on main, read by its padding) */
function wkBarRoom(){const b=$('wkcommit'),m=root&&root.closest('main');if(!b||!m)return;const h=Math.ceil(b.getBoundingClientRect().height);if(h&&m.style.getPropertyValue('--wkbarh')!==h+'px')m.style.setProperty('--wkbarh',h+'px')}
function wkBarDraw(R){const b=$('wkcommit');if(!b)return;const m=$('wkmsg'),g=b.querySelector('.sp-wkcommitr');if(!m||!g){b.innerHTML=wkBarHTML(R);demoSync(R);return}
 const t=wkMsgHTML();if(m.innerHTML!==t)m.innerHTML=t;wkBarFit();
 const r=wkBarRight(R);if(g.innerHTML!==r)g.innerHTML=r;wkBarRoom();demoSync(R)}
/* Keyboard and pointer for the sheet and the lists */
on('click',e=>{const tr=e.target.closest('#sp-wkplans tr.sp-wkplr');if(!tr||!wk||wk.sent||e.target.closest('button,a,input,select'))return;tr.querySelector('.sp-wkplpick')?.click()});
on('keydown',e=>{if(!wk)return;
 if(e.target.matches&&e.target.matches('[data-act=wkplans]')&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();if(!wkPlansIsOpen())wkPlansOpen(e.target);return}
 const s=e.target.closest&&e.target.closest('#sp-wkplans');
 if(s&&e.target.matches('.sp-wkrename')){if(e.key==='Enter'){e.preventDefault();wkRenameEnd(true,true)}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();wkRenameEnd(false,true)}return}
 if(s){if(e.key==='Escape'){e.preventDefault();wkPlansClose(true);return}
  if(e.target.matches('.sp-wkplpick')&&(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End')){e.preventDefault();const ps=[...s.querySelectorAll('.sp-wkplpick')],k=ps.indexOf(e.target);
   ps[e.key==='Home'?0:e.key==='End'?ps.length-1:Math.max(0,Math.min(ps.length-1,k+(e.key==='ArrowDown'?1:-1)))].focus()}return}
 const l=e.target.closest&&e.target.closest('#sp-wkqlist,#sp-wkjlist,#sp-wkulist');
 if(l){if(e.key==='Escape'){e.preventDefault();wkLClose(true);return}
  if(e.target.matches('.sp-wklitem')&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const it=[...l.querySelectorAll('.sp-wklitem')],k=it.indexOf(e.target);it[Math.max(0,Math.min(it.length-1,k+(e.key==='ArrowDown'?1:-1)))].focus()}}});
document.addEventListener('pointerdown',e=>{if(!root||!root.isConnected||!wk)return;const t=e.target;
 if(wkPlansIsOpen()&&!t.closest('#sp-wkplans,[data-act=wkplans]'))wkPlansClose(false);
 if(wkLKind&&!t.closest('#sp-wkqlist,#sp-wkjlist,#sp-wkulist,[data-act=wkqlist],[data-act=wkjlist],[data-act=wkundone]'))wkLClose(false)},true);
addEventListener('scroll',()=>{if(wk&&root&&root.isConnected){if(wkPlansIsOpen())wkPlansPlace();if(wkLKind)wkLPlace()}},{passive:true});
addEventListener('resize',()=>{if(wk&&root&&root.isConnected){if(wkPlansIsOpen())wkPlansPlace();if(wkLKind)wkLPlace()}});
/* ===== Step 17: removing a job, and her own plan (16 December) =====
   Before sending she may remove four jobs: the forward checks, the back-aisle checks and the two waves, the four she can move by
   hand. The plan is worked out again without them by the same scheduler. Her first change on a proposed plan, a removal or a move
   by hand, makes a copy that is hers ("My plan"), and the change is made there; the proposed plans never change. The bar says
   what happened, with Undo for the last change. What is left undone by Monday is a door to a popover that says what her
   removals changed, against the plan hers was made from. */
const WK_BIN='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.75 4.25h10.5M6.25 4.25V3.1c0-.5.4-.85.9-.85h1.7c.5 0 .9.35.9.85v1.15M4.25 4.25l.6 8.55c.04.6.55 1.05 1.15 1.05h4c.6 0 1.1-.45 1.15-1.05l.6-8.55M6.75 6.75v4.5M9.25 6.75v4.5"/></svg>';
const WK_JOB={fwd:['Forward checks','The forward checks are'],back:['Back-aisle checks','The back-aisle checks are'],w1:['Wave 1','Wave 1 is'],w2:['Wave 2','Wave 2 is']};
const wkEsc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
let wkUndoSnap=null,wkUndoBack='',wkMsgRename=null,wkRenaming=null,wkPlChg=null,wkUMore=false,wkUCons=null;
function wkStep17Reset(){wkUndoSnap=null;wkUndoBack='';wkMsgRename=null;wkRenaming=null;wkPlChg=null;wkUMore=false;wkUCons=null}
const wkSnap=()=>({opt:wk.opt,mine:wk.mine,mines:JSON.parse(JSON.stringify(wk.mines)),mineSeq:wk.mineSeq});
function wkSetPlan(k){const m=wkMineOf(wk,k);if(m){wk.mine=k;wk.opt=m.from}else{wk.mine=null;wk.opt=k}}
/* The plan she is on if it is hers; otherwise a copy of the proposed plan she is on, made now and chosen */
function wkOwnPlan(){const cur=wkMineOf(wk,wk.mine);if(cur)return {m:cur,made:false};
 const used=new Set(wk.mines.map(m=>m.name));let n=1,name='My plan';while(used.has(name)){n++;name='My plan '+n}
 const m={id:'m'+(++wk.mineSeq),name,from:wk.opt,hand:{},rem:[],add:[],order:[],renamed:false};wk.mines.push(m);wk.mine=m.id;return {m,made:true}}
const wkOrderAdd=(m,id)=>{m.order=m.order.filter(x=>x!==id);m.order.push(id)};
/* Her changes as plain lines, in the order she made them */
const wkChanges=m=>m.order.filter(id=>m.rem.includes(id)||m.hand[id]!==undefined||(m.add||[]).some(x=>x.id===id)).map(id=>{const a=(m.add||[]).find(x=>x.id===id);
 /* Step 18: what she added, by its name or as a scan with its lane and hour */
 if(a)return a.kind==='job'?wkEsc(a.name)+' added':'Robot scan of '+wkLaneW(a.lane)+' added, '+wkAt(a.from);
 return m.rem.includes(id)?WK_JOB[id][0]+' removed':WK_JOB[id][0]+' moved to '+wkAt(WK_SH[m.hand[id]])});
/* What is left undone by Monday, by kind: the moves that do not land, and the disputed locations nobody looks at */
const wkUndoneKinds=P=>({moves:Math.max(0,WK_GIVEN.pallets-P.moved),checks:P.unchecked});
const wkBarFocus=()=>{const b=$('wkcommit');(b&&b.querySelector('.sp-wkcommitr button:not([disabled]),.sp-wkcommitr select'))?.focus({preventScroll:true})};
/* Part 1 and 2: a press on the bin removes the job at once. The popover closes and the focus goes to Undo. */
function wkRemoveJob(id){if(!wk||wk.sent||!WK_MOVABLE.includes(id))return;if(!wkNow().P.byId[id])return;
 const snap=wkSnap(),o=wkOwnPlan(),m=o.m;m.rem=m.rem.filter(x=>x!==id).concat(id);delete m.hand[id];wkOrderAdd(m,id);
 wkAnnounceUndo(WK_JOB[id][0]+' removed.'+(o.made?' This is your own plan now.':''),snap,WK_JOB[id][1]+' back in the plan.',o.made?m.id:null);
 wkCloseDetail(false,true);wkMove(()=>{wkUpdate()},()=>$('wkundo')?.focus({preventScroll:true}))}
/* Part 3: Undo takes back the last change only, and with it the copy that change made */
function wkUndo(){if(!wkUndoSnap||wk.sent)return;const s=wkUndoSnap,back=wkUndoBack;wkCloseDetail(false,true);if(wkLKind)wkLClose(false);
 wkAnnounce(back);wkMove(()=>{wk.opt=s.opt;wk.mine=s.mine;wk.mines=s.mines;wk.mineSeq=s.mineSeq;wkRenaming=null;wkUpdate()},wkBarFocus)}
/* Put it back, from the Left undone popover: the job returns to her plan, the popover follows, and closes with the last one */
function wkPutBack(id){if(!wk||wk.sent)return;const m=wkMineOf(wk,wk.mine);if(!m||!m.rem.includes(id))return;const last=m.rem.length===1,fold=last&&wkFoldable(m,{rem:[]});
 wkAnnounce(WK_JOB[id][1]+' back'+(fold?'{{ in the plan}}.'+wkFoldSay(m):' in the plan.'));const from=wkLFrom&&wkLFrom.id;
 /* The focus goes to the next Put it back; with the last one back, to the door it opened from if it is still a door, else the bar */
 wkMove(()=>{m.rem=m.rem.filter(x=>x!==id);if(wkUCons===id)wkUCons=null;if(fold)wkFold(m);wkUpdate();if(last&&wkLKind==='u')wkLClose(false)},
  ()=>{const l=$('wkulist'),d=from&&document.getElementById(from);if(!last&&l&&!l.hidden)l.querySelector('[data-act=wkputback]')?.focus({preventScroll:true});
   else if(d&&d.matches('[data-act=wkundone]'))d.focus({preventScroll:true});else wkBarFocus()})}
/* Part 5: delete one of her plans, without a question; if she was on it she is back on the plan it was made from */
function wkDeletePlan(k){if(!wk||wk.sent)return;const m=wkMineOf(wk,k);if(!m)return;const snap=wkSnap(),on=wk.mine===k;
 wkAnnounceUndo(m.name+' deleted.',snap,m.name+' is back.',null);
 wkMove(()=>{wk.mines=wk.mines.filter(x=>x.id!==k);if(on)wkSetPlan(m.from);if(wkRenaming===k)wkRenaming=null;if(wkPlChg===k)wkPlChg=null;wkUpdate()},
  ()=>{const s=$('wkplans');if(s&&!s.hidden)(s.querySelector('.sp-wkplpick[aria-pressed="true"]')||s.querySelector('.sp-wkplpick'))?.focus({preventScroll:true})})}
/* Rename turns the name into a field in place. Enter or leaving the field keeps the new name, Escape or an empty field the old. */
function wkRenameStart(k){if(!wk||wk.sent||!wkMineOf(wk,k))return;wkRenaming=k;wkPlansDraw();const f=$('wkren');if(f){f.focus({preventScroll:true});f.select()}}
function wkRenameEnd(keep,focus){const k=wkRenaming;if(!k)return;const f=$('wkren'),m=wkMineOf(wk,k);wkRenaming=null;
 if(m&&keep&&f){const v=f.value.replace(/\s+/g,' ').trim().slice(0,40);if(v&&v!==m.name){m.name=v;m.renamed=true}}
 wkUpdate();if(focus)wkPlansDraw('[data-act="wkopt"][data-opt="'+k+'"]')}
on('focusout',e=>{if(wkRenaming&&e.target.matches&&e.target.matches('.sp-wkrename'))wkRenameEnd(true,false)});
/* Part 4: the Left undone popover. Her plan with jobs removed: the jobs she removed, what they changed together against her plan
   with all of them put back, and each one's consequences against her plan with only that one put back. A plan that leaves work
   out by itself: one row for each kind of work. Measured as planned before sending, by the six measures below. */
const WK_M6=[['Saved on Monday',1,1],['Locations free for inbound',1,0],['Locations unchecked at the audit',-1,0],['Moves left undone that you did not remove',-1,0],['Driver hours',-1,1],['Questions for you',-1,0]];
function wkAlt(m,rem){return wkRun({...wk,mine:'wkalt',mines:[{id:'wkalt',name:'',from:m.from,hand:m.hand,rem,add:m.add||[],order:[]}],sent:null,ev:[]},WK_NOW)}
function wkM6(R){const P=R.P,G=WK_GIVEN,rm=(P.rem||[]).reduce((a,id)=>a+(id==='w1'?G.empty:id==='w2'?G.notEmpty:0),0);
 return [P.saved,P.moved,P.unchecked,Math.max(0,G.pallets-P.moved-rm),P.hours,wkQuestions(R).filter(q=>q.holder).length]}
function wkM6Lines(a,b){const arrow=up=>'<svg class="sp-wkarr" viewBox="0 0 12 12" aria-hidden="true"><path d="'+(up?'M6 10V2.5M2.8 5.6 6 2.4l3.2 3.2':'M6 2v7.5M2.8 6.4 6 9.6l3.2-3.2')+'"/></svg>',out=[];
 a.forEach((x,k)=>{const [nm,dir,h]=WK_M6[k],r=v=>h?Math.round(v*10)/10:Math.round(v),d=Math.round((r(x)-r(b[k]))*10)/10;if(Math.abs(d)<.05)return;
  const up=d>0,good=(up?1:-1)*dir>0,n=Math.abs(d),txt=(h?wkH(n):n)+(h?(up?' more':' less'):(up?' more':' fewer'));
  out.push({good,html:'<li class="sp-wkuline"><span>'+nm+'</span><span class="sp-wkpd '+(good?'sp-wkbetter':'sp-wkworse')+'">'+txt+arrow(up)+'<span class="sp-sr">, '+(good?'a gain':'a loss')+'</span></span></li>'})});
 return [...out.filter(x=>!x.good),...out.filter(x=>x.good)].map(x=>x.html)}
function wkKindRows(P,why){const k=wkUndoneKinds(P),rows=[];
 if(k.moves)rows.push(['k-disp',k.moves+' moves',P.inb?'Inbound only moves no pallet this weekend.':why.moves||'They find no shift before Monday 06:00.']);
 if(k.checks)rows.push(['k-stock',k.checks+' checks',P.inb?'Inbound only checks no disputed location this weekend.':P.opt==='C'?'The back-aisle checks wait for after Monday.':why.checks||'They find no shift before Monday 06:00.']);
 return '<ul class="sp-wkurows">'+rows.map(([g,t,w])=>'<li class="sp-wkurow"><div class="sp-wkurowt"><strong><i class="kind '+g+'" aria-hidden="true"></i>'+t+'</strong><span class="meta">'+w+'</span></div></li>').join('')+'</ul>'}
function wkUListHTML(R){const P=R.P,G=WK_GIVEN,m=wkMineOf(wk,wk.mine),rem=m?m.rem.filter(id=>!P.byId[id]):[],ro=!!wk.sent,day=wkAtW(WK_END).split(' ')[0];
 let h=wkLHead('sp-wkulh','Left undone by '+day);
 if(!rem.length)return h+'<p class="sp-wklsub">Left out by this plan.</p>'+wkKindRows(P,{});
 const now=wkAlt(m,m.rem),cur=wkM6(now),all=wkAlt(m,[]),tot=wkM6Lines(cur,wkM6(all)),more=tot.length-3;
 h+='<p class="sp-wklsub">'+wkPl(rem.length,'job','jobs')+' removed by you.</p>';
 if(tot.length)h+='<div class="sp-wkusec"><h3>In total</h3><ul class="sp-wkulines">'+tot.slice(0,wkUMore?tot.length:3).join('')+'</ul>'
  +(more>0?'<button type="button" class="sp-wkplsub sp-wkpldiff sp-wkumore" data-act="wkumore" aria-expanded="'+wkUMore+'">'+(wkUMore?'Show fewer':'Show '+more+' more')+wkIco('M4 6l4 4 4-4')+'</button>':'')+'</div>';
 h+='<ul class="sp-wkurows">'+rem.map(id=>{const one=wkAlt(m,m.rem.filter(x=>x!==id)),p=one.P.byId[id],at=p&&p.parts.length?'on '+wkAt(WK_SH[p.parts[0].i]):'on no shift before Monday 06:00';
  const t=id==='fwd'?'Check '+(p?p.n:G.fwd)+' forward locations':id==='back'?'Check '+(p?p.n:G.back)+' back-aisle locations':'Re-slot, wave '+id[1]+': '+(p?p.n:id==='w1'?G.empty:G.notEmpty)+' pallets',g=id[0]==='w'?'k-disp':'k-stock';
  const cs=wkM6Lines(cur,wkM6(one)),open=wkUCons===id&&cs.length;
  return '<li class="sp-wkurow"><div class="sp-wkurowh"><div class="sp-wkurowt"><strong><i class="kind '+g+'" aria-hidden="true"></i>'+t+'</strong><span class="meta">Removed by you. The plan had it '+at+'.</span></div>'
   +(ro?'':btn('wkputback','Put it back','btn sm','data-id="'+id+'"'))+'</div>'
   +(cs.length?'<button type="button" class="sp-wkplsub sp-wkpldiff" data-act="wkucons" data-id="'+id+'" aria-expanded="'+!!open+'" aria-controls="sp-wkuc-'+id+'">'+(open?'Hide consequences':'Show '+wkPl(cs.length,'consequence','consequences'))+wkIco('M4 6l4 4 4-4')+'</button>':'')
   +(open?'<ul class="sp-wkulines" id="sp-wkuc-'+id+'">'+cs.join('')+'</ul>':'')+'</li>'}).join('')+'</ul>';
 /* What the plan would leave out even with everything put back */
 const ub=wkUndoneParts(all.P).big;if(ub!=='Nothing')h+='<p class="sp-wkunote">With every job back, the plan still leaves '+ub+' for after Monday.</p>';
 return h}
/* Part 0.10: when the tiles and the two small lines do not fit side by side, the small lines go under the tiles */
function wkLineFit(){const l=$('wkline'),f=l&&l.querySelector('.sp-wkfigs'),a=l&&l.querySelector('.sp-wkages');if(!f||!a)return;
 l.classList.remove('sp-wkunder');if(a.getBoundingClientRect().top>=f.getBoundingClientRect().bottom-1)l.classList.add('sp-wkunder')}
/* ===== Step 18: adding a job (16 December) =====
   Before sending she may add to the plan: a job of her own, or a robot scan. "New job" in the bar starts one on the running shift
   in forward pick; under the pointer, the free part of a lane cell offers a dashed "New job" box there. The new job shows in its
   place at once as a dashed card, "Not added yet", with its popover beside it: the form, and what it changes, worked out by the
   scheduler with it in. Nothing in the plan changes until "Add to the plan". Added, it is a change like a removal: on a proposed
   plan it makes her own plan first. Opened again it is the same form, and each change takes effect at once, with Undo in the bar. */
const WK_PLUS='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3.25v9.5M3.25 8h9.5"/></svg>';
const WK_MINUS='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.25 8h9.5"/></svg>';
const WK_LANE={fwd:'Forward pick',back:'Back aisles',dock:'Dock'};
let wkNew=null,wkNewMore=false;
function wkStep18Reset(){wkNew=null;wkNewMore=false}
const wkCrewAt=i=>i<3?WK_GIVEN.weekday:wk.V.crew;
const wkLaneW=l=>WK_LANE[l].toLowerCase();
/* A name as the handover lists it: its first letter small, unless the name starts with a code such as "B-12" or "AGV" */
const wkLow=n=>n&&n.length>1&&n[1]===n[1].toLowerCase()&&n[1]!==n[1].toUpperCase()?n[0].toLowerCase()+n.slice(1):n;
const wkJobSub=(people,each)=>people===1?'1 driver, '+each+' h':people+' drivers, '+each+' h each';
/* The shifts she may put something on: every shift that has not ended, apart from the one the plan keeps free */
const wkAddShifts=()=>[0,1,2,3,4,5,6,7,8].filter(i=>i!==WK_FREE&&WK_SH[i]+8>WK_NOW+1e-9);
/* Her scans in the plan she is on, and the hours a job of hers may take where one runs */
const wkMyScansNow=skip=>wkAddOf(wk).filter(x=>x.kind==='scan'&&x.id!==skip);
const wkJobCap=(lane,i,skip)=>wkCapFor(wk.V,lane,i,wkMyScansNow(skip));
/* The hours a scan of hers may start: whole hours of its shift still to come, not over the plan's own scan of that lane on that
   shift, nor over another scan of hers in that lane. It takes as long as the plan's scan of that lane does. */
function wkScanFroms(lane,i,skip){const V=wk.V,dur=wkScanDur(V,lane),a=Math.max(WK_SH[i],Math.ceil(WK_NOW-1e-9)),b=WK_SH[i]+8,used=[],di=WK_NIGHTS.indexOf(i);
 if(di>=0){const s=wkScan(V,di).seen;used.push(lane==='fwd'?[s,s+V.fwdClear]:[s,s+V.fwdClear+V.backScan])}
 for(const x of wkMyScansNow(skip))if(x.lane===lane)used.push([x.from,x.from+dur]);
 const o=[];for(let h=a;h+dur<=b+1e-9;h++)if(!used.some(([u,v])=>h<v-1e-9&&h+dur>u+1e-9))o.push(h);return o}
/* A job or a scan kept inside what it may be */
function wkFix(it){const sh=wkAddShifts();if(!sh.includes(it.i))it.i=sh[0];
 if(it.kind==='scan'){if(it.lane!=='fwd'&&it.lane!=='back')it.lane='fwd';const f=wkScanFroms(it.lane,it.i,it.id);if(!f.includes(it.from))it.from=f.length?f[0]:null}
 else{if(!WK_LANE[it.lane])it.lane='fwd';it.people=Math.max(1,Math.min(wkCrewAt(it.i),Math.round(it.people||1)));it.hours=Math.max(1,Math.min(wkJobCap(it.lane,it.i,it.id),Math.round(it.hours||1)));if(Number.isFinite(it.at))it.at=wkHandsIn(it.i,it.at)}
 it.name=String(it.name||'').replace(/\s+/g,' ').slice(0,40);return it}
/* Her jobs are j1, j2, her scans s1, s2, in the order she adds them, across her plans */
const wkNextId=kind=>{const k=kind==='job'?'j':'s';return k+(((wk.addSeq||{})[k]||0)+1)};
/* A scan's words: when trucks keep out of its lane and when its results are in */
function wkScanWords(V,it){const dur=wkScanDur(V,it.lane),end=it.from+dur,res=wkResMine(V,end),rs=Math.floor(res/24)===Math.floor(it.from/24)?wkClock(res):wkAt(res);
 return {end,res,rs,keep:wkClock(it.from)+' to '+wkClock(end)+', trucks keep out',line:'Trucks keep out of '+wkLaneW(it.lane)+' from '+wkClock(it.from)+' to '+wkClock(end)+'. Results at '+rs+'.'}}
/* Part 0: a plan of hers with nothing removed, moved or added, and not renamed, is the proposed plan under another name. She goes
   back onto the plan it was made from, with the answers she gave, and her plan is gone. */
const wkFoldable=(m,over)=>{const r=over.rem??m.rem,h=over.hand??m.hand,a=over.add??(m.add||[]);return !!m&&!r.length&&!Object.keys(h).length&&!a.length&&!m.renamed};
function wkFold(m){if(!m)return;wk.mines=wk.mines.filter(x=>x.id!==m.id);if(wk.mine===m.id){wk.mine=null;wk.opt=m.from}if(wkRenaming===m.id)wkRenaming=null;if(wkPlChg===m.id)wkPlChg=null}
const wkFoldSay=m=>' You are on '+WK_OPT[m.from]+' again.';

/* The new job in its place before it is added: a dashed card, or for a scan a dashed line at the head of its shift */
function wkNewCard(){const it=wkNew,vt=wkNextId(it.kind);
 if(it.kind==='scan'){const w=it.from!==null?wkScanWords(wk.V,it):null;
  return '<div class="sp-wkscan sp-wknewscan" data-wk="new" data-wkvt style="--vt:wk-ms-'+vt+'"><span class="sp-wkscant">Robot scan, '+wkLaneW(it.lane)+'</span><span class="sp-wkbar" aria-hidden="true"><span class="sp-wkrest"></span></span><span class="sp-wkscanw">'
   +(w?'<span>'+w.keep+'</span><span>Results at '+w.rs+'</span>':'<span>No hour of this shift is free for it</span>')+wkMark('m-wait','Not added yet')+'</span></div>'}
 return '<div class="pl-task plan sp-wknewcard" data-wk="new" data-wkvt style="--vt:wk-'+vt+'-0"><b><i class="kind k-own" aria-hidden="true"></i><span class="sp-wknewt">'+(it.name.trim()?wkEsc(it.name):'New job')+'</span></b><span class="meta">'+wkJobSub(it.people,it.hours)+'</span>'+wkMark('m-wait','Not added yet')+'</div>'}

/* Her scan once added: drawn as the plan's scans are, a line at the head of its shift in its lane, with its hours and the hour of
   its results. After sending it runs at its hours like theirs. */
function wkMyScanInfo(R,c){const P=R.P,G=WK_GIVEN,fz=c.lane==='fwd',w=[c.from,c.end],res=c.results,t=R.sent?R.t:-1e9,at=x=>x<w[0]-WK_EPS?'not':x<w[1]-WK_EPS?'run':x<res-WK_EPS?'wait':'in',st=at(t),prog=x=>Math.max(0,Math.min(1,(x-w[0])/(w[1]-w[0])));
 const locs=fz?G.pallets:G.back,noun=fz?'destinations':'locations',keep=wkClock(w[0])+' to '+wkClock(w[1])+', trucks keep out',done=locs+' '+noun+' scanned, '+wkClock(w[0])+' to '+wkClock(w[1]);
 const rs='Results at '+(Math.floor(res/24)===Math.floor(w[0]/24)?wkClock(res):wkAt(res));let find=null;
 if(st==='in'){const ws=P.waves.filter(x=>!x.look&&x.parts.length&&P.seenNight(x)&&P.seenNight(x).id===c.id);let a=0,b=0;
  for(const x of ws)x.parts.forEach((y,k)=>{const o=R.st&&R.st[x.id+':'+k];if(o)a+=o.seen;b+=y.n});
  /* What the plan's own scan would have said: the waves it sees, or the checks it sees, or the rescan's count */
  const chk=fz?(P.fwd&&P.fwd.parts.length&&P.seenNight(P.fwd)&&P.seenNight(P.fwd).id===c.id?['fwd:0']:[]):P.back&&P.back.parts.length&&P.seenNight(P.back)&&P.seenNight(P.back).id===c.id?P.back.parts.map((y,k)=>'back:'+k):[];
  const cs=chk.reduce((x,k)=>{const o=R.st&&R.st[k];return o?[x[0]+o.seen,x[1]+o.n]:x},[0,0]);
  find=ws.length?['m-ok',(ws.length>1?'Waves '+ws.map(x=>x.wave).join(' and '):'Wave '+ws[0].wave)+' seen, '+Math.min(a,b)+' of '+b]
   :!fz&&c.why.includes('rescan')&&P.back&&P.back.actual?['m-new','Cleared '+WK_PL.cleared+', not '+P.back.estimate+': '+P.back.n+' to check']
   :cs[0]?['m-ok','Checks seen, '+cs[0]+' of '+cs[1]]:c.why.length?['m-ok','Nothing new']:[null,'Nothing new']}
 const lines=st==='not'?[[keep],[rs]]:st==='run'?[['Scanning, trucks keep out until '+wkClock(w[1]),1],[rs]]:st==='wait'?[['Scanned '+wkClock(w[0])+' to '+wkClock(w[1])],[rs]]:[[done]];
 return {key:'ms:'+c.id,mine:true,d:null,zone:c.lane,fz,w,res,st,p:st==='not'?0:st==='run'?prog(t):1,at,prog,locs,noun,find,done,lines,marks:st==='in'?[find,['m-hand','Placed by you']]:[['m-hand','Placed by you']],
  say:'Your robot scan of '+wkLaneW(c.lane)+'. '+(st==='not'?keep+'. '+rs+'.':st==='run'?'Scanning, trucks keep out until '+wkClock(w[1])+'. '+rs+'.':st==='wait'?'Scanned '+wkClock(w[0])+' to '+wkClock(w[1])+'. '+rs+'.':done+'. Results in at '+wkAt(res)+': '+find[1][0].toLowerCase()+find[1].slice(1)+'.')+' Placed by you.'}}
function wkMyScanLine(R,c){const s=wkMyScanInfo(R,c),pl=wkPlaySlot(R,s),k=wkTicksPer(s.locs),amb=wkRunsOf(s.locs,0,s.key);
 const words=(lines,marks)=>'<span class="sp-wkscanw">'+lines.map(([x,b])=>b?'<strong>'+x+'</strong>':'<span>'+x+'</span>').join('')+(marks||[]).map(f=>f[0]?wkMark(f[0],f[1]):'<span class="sp-wkfound">'+f[1]+'</span>').join('')+'</span>';
 const now=words(s.lines,s.marks);let cls=s.st,bar,txt=now,data='';
 if(pl){const S0=wkMyScanInfo({...R,t:pl.s0==='not'?s.w[0]-1:pl.s0==='run'?wkPlayNow.from:(s.w[1]+s.res)/2},c);cls=pl.s0+' sp-wkplay';
  data=' data-p0="'+(pl.p0*100)+'" data-p1="'+(s.p*100)+'" data-dl="'+pl.dl+'" data-du="'+pl.du+'" data-fin="'+pl.fin+'" data-to="'+s.st+'"';
  bar=wkTicks(s.locs,k,amb,s.st==='in'?['g','c']:['g']);txt=words(S0.lines,S0.marks).replace('class="sp-wkscanw"','class="sp-wkscanw sp-wkfrom"')+now.replace('class="sp-wkscanw"','class="sp-wkscanw sp-wkfin" hidden')}
 else bar=s.st==='not'?'':wkTicks(s.locs,k,amb,s.st==='in'?['c']:['g']);
 return '<button type="button" class="sp-wkscan sp-wkmyscan sp-wks-'+cls+(wkChosen(s.key)?' sp-wkchosen':'')+'" data-act="wkopen" data-wk="'+s.key+'"'+wkPopAttr(s.key)+' aria-label="'+s.say.replace(/"/g,'&quot;')+'"'+data+' data-wkvt style="--vt:wk-ms-'+c.id+'">'
  +'<span class="sp-wkscant">Robot scan, '+wkLaneW(c.lane)+'</span><span class="sp-wkbar" aria-hidden="true" style="--p:'+(pl?pl.p0:s.p)*100+'%">'+bar+'<span class="sp-wkrest"></span><span class="sp-wkcur"></span></span>'+txt+'</button>'}

/* The form: the new job, or one of hers opened again. The new one has the switch, "What it changes" and the two buttons at its
   foot; hers has its bin instead, and each change takes effect at once. */
function wkForm(R,it,mine){const V=wk.V,job=it.kind==='job',id=mine?it.id:'new',sh=wkAddShifts();
 const sel=(f,lab,opts,cur,cls)=>'<label for="sp-wkf-'+f+'">'+lab+'</label><select id="sp-wkf-'+f+'" data-wkf="'+f+'" data-id="'+id+'"'+(cls?' class="'+cls+'"':'')+'>'+opts.map(([v,t])=>'<option value="'+v+'"'+(String(v)===String(cur)?' selected':'')+'>'+t+'</option>').join('')+'</select>';
 const step=(f,lab,v,max,unit,less,more)=>'<label for="sp-wkf-'+f+'">'+lab+'</label><span class="sp-wkfline"><span class="sp-wkstep"><button type="button" data-act="wkfstep" data-f="'+f+'" data-d="-1" data-id="'+id+'" aria-label="'+less+'"'+(v<=1?' disabled':'')+'>'+WK_MINUS+'</button>'
  +'<input type="number" id="sp-wkf-'+f+'" data-wkf="'+f+'" data-id="'+id+'" min="1" max="'+max+'" step="1" value="'+v+'" inputmode="numeric" aria-describedby="sp-wkf-'+f+'u">'
  +'<button type="button" data-act="wkfstep" data-f="'+f+'" data-d="1" data-id="'+id+'" aria-label="'+more+'"'+(v>=max?' disabled':'')+'>'+WK_PLUS+'</button></span><span class="sp-wkfunit" id="sp-wkf-'+f+'u">'+unit+'</span></span>';
 const shifts=sel('shift','On shift',sh.map(i=>[i,wkAt(WK_SH[i])]),it.i);let fields,line;
 if(job){fields='<label for="sp-wkf-name">Name</label><input type="text" id="sp-wkf-name" data-wkf="name" data-id="'+id+'" maxlength="40" value="'+wkEsc(it.name)+'" autocomplete="off" spellcheck="false">'
   +sel('lane','Where',['fwd','back','dock'].map(l=>[l,WK_LANE[l]]),it.lane)+shifts+(wk.hours?wkHandsFrom(it,id):'')
   +step('people','People',it.people,wkCrewAt(it.i),'drivers','Fewer drivers','More drivers')+step('hours','For',it.hours,wkJobCap(it.lane,it.i,it.id),'hours each','Fewer hours','More hours');
  line=wkH(it.people*it.hours)+' of driver time, off the WMS queue.'}
 else{const fr=wkScanFroms(it.lane,it.i,it.id),w=it.from!==null?wkScanWords(V,it):null;
  fields=sel('lane','Where',['fwd','back'].map(l=>[l,WK_LANE[l]]),it.lane)+shifts
   +(fr.length&&w?'<label for="sp-wkf-from">From</label><span class="sp-wkfline"><select id="sp-wkf-from" data-wkf="from" data-id="'+id+'" class="sp-wkfshort">'+fr.map(h=>'<option value="'+h+'"'+(h===it.from?' selected':'')+'>'+wkClock(h)+'</option>').join('')+'</select><span class="sp-wkfunit">to '+wkClock(w.end)+', '+wkH(w.end-it.from)+'</span></span>':'');
  line=w?w.line:'No hour of this shift is free for a scan of '+wkLaneW(it.lane)+'.'}
 const head=mine?wkPhead('',job?'Your job':'Your robot scan',[['m-hand','Placed by you']],'','','<button type="button" class="sp-wkbin sp-wktipb" data-act="wkmydel" data-id="'+it.id+'" aria-label="Delete" data-tip="Delete">'+WK_BIN+'</button>')
  :wkPhead('','New job',null,'','<div class="seg sp-wkkind" role="group" aria-label="What you add">'+[['job','Your own job'],['scan','Robot scan']].map(([k,l])=>'<button type="button" data-act="wknkind" data-kind="'+k+'" aria-pressed="'+(it.kind===k)+'">'+l+'</button>').join('')+'</div>');
 const form=wkPsec('<div class="sp-wkform">'+fields+'</div><p class="sp-wkpline sp-wkfsum">'+line+'</p>');
 if(mine)return head+form;
 const ok=job?!!it.name.trim():it.from!==null;
 return head+form+wkPsec(wkNewPreview(R,it),'sp-wkfwhat')+'<div class="sp-wkpsec sp-wkffoot">'+btn('wknewcancel','Cancel','btn')+btn('wknewadd','Add to the plan','btn go',ok?'':'disabled')+'</div>'}
/* What it changes: the scheduler with it in, against the plan as it is now, in the lines of the Left undone popover. Up to four
   show; a link with the count of the rest unfolds them. */
function wkNewIn(it){const W=wk,cur={id:'wknow',name:'',from:wkBaseOf(W),hand:wkHandOf(W),rem:wkRemOf(W),add:[...wkAddOf(W),{...it,id:'new'}],order:[]};
 return wkRun({...W,mine:'wknow',mines:[cur],sent:null,ev:[]},WK_NOW)}
function wkNewPreview(R,it){const R1=wkNewIn(it),P0=R.P,P1=R1.P,G=WK_GIVEN,V=P0.V,L=[],notes=[],sh=x=>x&&x.parts.length?x.parts[0].i:9;
 const arrow=up=>'<svg class="sp-wkarr" viewBox="0 0 12 12" aria-hidden="true"><path d="'+(up?'M6 10V2.5M2.8 5.6 6 2.4l3.2 3.2':'M6 2v7.5M2.8 6.4 6 9.6l3.2-3.2')+'"/></svg>';
 const line=(nm,txt,good,up)=>'<li class="sp-wkuline"><span>'+nm+'</span><span class="sp-wkpd '+(good?'sp-wkbetter':'sp-wkworse')+'"><span>'+txt+'</span>'+(up===null?'':arrow(up))+'<span class="sp-sr">, '+(good?'a gain':'a loss')+'</span></span></li>';
 /* Her job over what the plan may take on its shift: she can still add it */
 if(it.kind==='job'&&P1.load[it.i]>V.take)L.push(line(wkAt(WK_SH[it.i]),P1.load[it.i]+' drivers, the plan may take '+V.take,false,null));
 /* The plan's own jobs that move */
 let moved=0;
 for(const id of ['fwd','look1','look2','w1','w2','back','setup','put']){const a=P0.byId[id],b=P1.byId[id];if(!a&&!b)continue;const ai=sh(a),bi=sh(b);if(ai===bi)continue;moved++;
  const n=wkShort(a||b),nm=wkCap(n)+(/s$/.test(n)?' go on':' goes on'),d=ai<9&&bi<9?WK_SH[bi]-WK_SH[ai]:null;
  L.push(line(nm,bi>=9?'after Monday 06:00':wkAt(WK_SH[bi])+(d===null?'':', '+(Math.abs(d)===24?'a day':wkH(Math.abs(d)))+(d>0?' later':' sooner')),bi<ai,bi>ai))}
 /* The figures that change */
 const all=P=>{const x=P.freeSteps.find(f=>f.n===G.pallets&&f.t<=WK_END);return x?x.t:null},qn=X=>wkQuestions(X).filter(q=>q.holder).length;
 const cmp=(nm,a,b,dir,h)=>{const r=v=>h?Math.round(v*10)/10:Math.round(v),d=Math.round((r(b)-r(a))*10)/10;if(Math.abs(d)<.05)return;const up=d>0,good=(up?1:-1)*dir>0,n=Math.abs(d);L.push(line(nm,(h?wkH(n):n)+(h?(up?' more':' less'):(up?' more':' fewer')),good,up))};
 cmp('Driver hours',P0.hours,P1.hours,-1,1);cmp('Saved on Monday',P0.saved,P1.saved,1,1);
 if(P0.moved!==P1.moved)cmp('Locations free for inbound',P0.moved,P1.moved,1,0);
 else{const a=all(P0),b=all(P1);if(a!==null&&b!==null&&Math.abs(a-b)>1e-6){const up=b>a;L.push(line('Locations free for inbound',wkH(Math.abs(b-a))+(up?' later':' sooner'),!up,up))}}
 cmp('Locations unchecked at the audit',P0.unchecked,P1.unchecked,-1,0);cmp('Questions for you',qn(R),qn(R1),-1,0);
 cmp('Off the WMS queue, '+wkAt(WK_SH[it.i]),P0.load[it.i],P1.load[it.i],-1,0);
 /* A scan: what its hour takes from a job with trucks in its lane on its shift */
 if(it.kind==='scan')for(const p of P1.list)if((p.trucks||wk.hours&&p.kind!=='own')&&p.lane===it.lane)p.parts.forEach(x=>{if(x.i!==it.i)return;const q=P0.byId[p.id],y=q&&q.parts.find(z=>z.i===it.i),n=wkShort(p);
  notes.push(wkCap(n)+(/s$/.test(n)?' are':' is')+' in '+wkLaneW(it.lane)+' then. '+(/s$/.test(n)?'They lose':'It loses')+' the hour and '+(y&&x.drivers>y.drivers?'need'+(/s$/.test(n)?'':'s')+' '+wkPl(x.drivers,'driver','drivers')+' now':'still need'+(/s$/.test(n)?'':'s')+' '+wkPl(x.drivers,'driver','drivers'))+'.')});
 if(!moved)notes.push('Nothing else moves.');
 if(wk.hours)L.unshift(...wkHMoves(R,R1,line));
 const more=L.length-4;
 return '<h3 class="sp-wkfh">What it changes</h3>'+(L.length?'<ul class="sp-wkulines">'+L.slice(0,wkNewMore?L.length:4).join('')+'</ul>':'')
  +(more>0?'<button type="button" class="sp-wkplsub sp-wkpldiff sp-wkumore" data-act="wknmore" aria-expanded="'+wkNewMore+'">'+(wkNewMore?'Show fewer':'Show '+more+' more')+wkIco('M4 6l4 4 4-4')+'</button>':'')
  +notes.map(n=>'<p class="sp-wkfnote">'+n+'</p>').join('')}
/* After sending: her job and her scan as they are, nothing to change */
function wkMineDetail(R,p){const o=R.st[p.id+':0'],x=p.parts[0];
 return wkPhead('k-own',wkEsc(p.own.name),wkPartMarks(R,p,0),'','<p class="sp-wkpline">'+WK_LANE[p.lane]+', the '+wkAt(WK_SH[x.i])+' shift. '+wkJobSub(p.own.people,p.each)+', '+wkH(x.n)+' of driver time.</p>')
  +wkPsec(wkProw('Done in one stage',R.sent?'At '+wkAt(R.t):'Not sent yet')+'<p class="sp-wkpline">'+(o&&o.state==='done'?'Reported by a person.':o&&o.state==='running'?'Assigned, no report yet.':'On a handheld when its shift starts.')+' Nothing is booked in the WMS for it, and no scan has to see it.</p>')}
function wkMyScanDetail(R,c){const s=wkMyScanInfo(R,c),G=WK_GIVEN,V=R.P.V,dl=(t,x)=>'<dt>'+t+'</dt><dd>'+x+'</dd>';
 const why={look1:'to look again at wave 1 destinations',look2:'to look again at wave 2 destinations',see1:'to see the moves of wave 1',see2:'to see the moves of wave 2',seefwd:'to see the forward checks',rescan:'to rescan the '+G.back+' disputed locations with fresh WMS data, which clears about '+V.clear+' in 10',seeback:'to see the back-aisle checks'};
 return wkPhead('','Your robot scan',s.marks,'','<dl class="sp-wkdl">'+dl('When',G.robots+' robots, on the '+wkAt(WK_SH[c.i])+' shift, '+wkClock(c.from)+' to '+wkClock(c.end)+'. Results at '+wkAt(c.results)+'.')
  +dl('What it keeps clear',WK_LANE[c.lane]+', clear of trucks from '+wkClock(c.from)+' to '+wkClock(c.end)+' ('+wkH(c.dur)+') while the robot is in it.')
  +dl('What the plan uses it for',c.why.length?wkCap(c.why.map(x=>why[x]).join('; '))+'.':'Nothing: the plan asks nothing of it.')
  +(s.st==='in'?dl('What it found',s.done+'. '+s.find[1]+'.'):'')+'</dl>')}

/* Starting a new job: from the bar, on the running shift in forward pick; from a lane cell, there */
function wkNewStart(lane,i,from,at){if(!wk||wk.sent)return;const d=$('wkdetail');
 if(wk.open==='new'){wk.open=null;wk.from=null;if(d&&d.open)d.close()}else if(wk.open)wkCloseDetail(false,true);
 wkPlansClose(false);wkLClose(false);wkRangeClose(false);
 wkNew=wkFix({kind:'job',name:'',lane:WK_LANE[lane]?lane:'fwd',i,people:1,hours:2,from:null,...(wk.hours?{at:Number.isFinite(at)?at:wkHandsMin(i)}:{})});wkNewMore=false;
 /* Step 31: opened from a slot, the card grows out of it, and the focus goes back to it (wkSlotOpen()) */
 wkSlotOpen(from,lane,i);wkMove(()=>{wkUpdate()},()=>{wkSlotMove(false);wkGoJob('new',from)})}
/* The switch keeps the shift. Dock has no scans, so a job started in Dock becomes a scan of forward pick. */
function wkNewKind(k){if(!wkNew||wkNew.kind===k)return;const it={...wkNew,kind:k};if(k==='scan'&&it.lane==='dock')it.lane='fwd';if(k==='scan'&&Number.isFinite(it.at))it.from=wkHandsNear(wkScanFroms(it.lane,it.i,it.id),it.at);wkNew=wkFix(it);
 wkPopHold++;wkMove(()=>{wkUpdate();$(k==='scan'?'wkf-lane':'wkf-name')?.focus({preventScroll:true})},wkPopShow)}
/* A field changed. On the new job the card follows; on hers the change is made at once, the bar says what changed, with Undo. */
function wkFieldSet(id,f,v,btnEl){
 const apply=it=>{if(f==='name')it.name=String(v);else if(f==='lane')it.lane=v;else if(f==='shift')it.i=+v;else it[f]=+v;return wkFix(it)};
 const focus=()=>{const e=btnEl&&!btnEl.isConnected?root.querySelector('#sp-wkdetail [data-act=wkfstep][data-f="'+f+'"][data-d="'+btnEl.dataset.d+'"]'):btnEl;if(e&&!e.disabled)e.focus({preventScroll:true});else $('wkf-'+f)?.focus({preventScroll:true})};
 if(id==='new'){if(!wkNew)return;if(f==='name'){wkNew.name=String(v).slice(0,40);return}
  const it=apply({...wkNew}),mv=it.lane!==wkNew.lane||it.i!==wkNew.i;wkNew=it;if(mv)wkGrow(it.i);
  wkPopHold++;if(mv)wkMove(()=>{wkUpdate();focus()},()=>{wkPopShow();focus()});else{wkUpdate();focus();wkPopShow()}return}
 const m=wkMineOf(wk,wk.mine),k=m&&m.add?m.add.findIndex(x=>x.id===id):-1;if(k<0)return;const was=m.add[k],it=apply({...was});
 if(JSON.stringify(it)===JSON.stringify(was)){focus();return}
 const snap=wkSnap(),job=it.kind==='job',who=job?'Your job':'Your robot scan',mv=it.lane!==was.lane||it.i!==was.i;
 const say=f==='name'?'Your job is now called '+it.name+'.':f==='lane'?who+' moved to '+wkLaneW(it.lane)+'.':f==='shift'?who+' moved to '+wkAt(WK_SH[it.i])+(job?'':', from '+wkClock(it.from))+'.'
  :f==='people'?'Your job takes '+wkPl(it.people,'driver','drivers')+'.':f==='hours'?'Your job takes '+wkH(it.hours)+' each.':f==='at'?'Your job starts at '+wkClock(it.at)+'.':'Your robot scan starts at '+wkClock(it.from)+'.';
 wkAnnounceUndo(say+wkESay(wkEW(snap),wkEWith(id,it),[was.i,it.i]),snap,who+' is back as it was.',null);
 /* A new name keeps the field as she left it; anything else draws the form again */
 if(f==='name'){m.add[k]=it;wkNoPopFill=true;try{wkUpdate()}finally{wkNoPopFill=false}return}
 wkPopHold++;wkMove(()=>{m.add[k]=it;if(mv)wkGrow(it.i);wkUpdate();focus()},()=>{wkPopShow();focus()})}
/* Add to the plan: a change like a removal. On a proposed plan it makes her own plan first. */
function wkNewAdd(){if(!wkNew||wk.sent)return;const it=wkFix({...wkNew});if(it.kind==='job'&&!it.name.trim())return;if(it.kind==='scan'&&it.from===null)return;
 const snap=wkSnap(),o=wkOwnPlan(),m=o.m;m.add=m.add||[];const id=wkNextId(it.kind);wk.addSeq={...(wk.addSeq||{}),[id[0]]:((wk.addSeq||{})[id[0]]||0)+1};
 const item=it.kind==='job'?{id,kind:'job',name:it.name.trim(),lane:it.lane,i:it.i,people:it.people,hours:it.hours,...(wk.hours?{at:Number.isFinite(it.at)?it.at:wkHandsMin(it.i)}:{})}:{id,kind:'scan',lane:it.lane,i:it.i,from:it.from};
 m.add.push(item);wkOrderAdd(m,id);
 wkAnnounceUndo((it.kind==='job'?'Job added.':'Robot scan added.')+(o.made?' This is your own plan now.':'')+wkESay(wkEW(snap),wk,[it.i]),snap,it.kind==='job'?'The job is out of the plan again.':'The robot scan is out of the plan again.',o.made?m.id:null);
 wkNew=null;wk.open=null;wk.from=null;wkPopMark();const d=$('wkdetail');if(d&&d.open)d.close();
 wkMove(()=>{wkUpdate()},()=>$('wkundo')?.focus({preventScroll:true}))}
/* Delete, from her job's or her scan's popover: it is gone, not left undone. With nothing of hers left she is back on the plan
   her own was made from. */
function wkMyDelete(id){const m=wkMineOf(wk,wk.mine);if(!m||wk.sent)return;const it=(m.add||[]).find(x=>x.id===id);if(!it)return;const snap=wkSnap(),job=it.kind==='job';
 const fold=wkFoldable(m,{add:m.add.filter(x=>x.id!==id)});
 wkAnnounceUndo((job?'Job deleted.':'Robot scan deleted.')+(fold?wkFoldSay(m):'')+wkESay(wkEW(snap),wkEWith(id,null),[it.i]),snap,job?'Your job is back in the plan.':'Your robot scan is back in the plan.',null);
 wkCloseDetail(false,true);wkMove(()=>{m.add=m.add.filter(x=>x.id!==id);m.order=m.order.filter(x=>x!==id);if(fold)wkFold(m);wkUpdate()},()=>$('wkundo')?.focus({preventScroll:true}))}
/* The fields: a list or a number is a change when it changes; the name, as she types, shows on the dashed card */
on('change',e=>{const t=e.target;if(!t.matches||!t.matches('[data-wkf]')||!wk||wk.sent)return;const f=t.dataset.wkf,id=t.dataset.id;let v=t.value;
 if(t.type==='number'){v=t.valueAsNumber;if(!Number.isFinite(v)){const it=id==='new'?wkNew:wkAddOf(wk).find(x=>x.id===id);t.value=it?it[f]:1;return}}
 if(f==='name'&&id!=='new'&&!String(v).trim()){const it=wkAddOf(wk).find(x=>x.id===id);if(it)t.value=it.name;return}
 wkFieldSet(id,f,v,null)});
on('input',e=>{const t=e.target;if(!t.matches||!t.matches('#sp-wkf-name')||t.dataset.id!=='new'||!wkNew)return;wkNew.name=t.value.slice(0,40);
 const c=root.querySelector('#sp-wkdiary [data-wk="new"] .sp-wknewt');if(c)c.textContent=wkNew.name.trim()?wkNew.name:'New job';
 const a=root.querySelector('#sp-wkdetail [data-act=wknewadd]');if(a)a.disabled=!wkNew.name.trim()});
/* Escape in her job's name drops what she typed, then closes as it always does */
on('keydown',e=>{const t=e.target;if(e.key!=='Escape'||!t.matches||!t.matches('#sp-wkf-name')||t.dataset.id==='new')return;const it=wkAddOf(wk).find(x=>x.id===t.dataset.id);if(it)t.value=it.name},true);
/* ===== Step 31: the New job slot (17 December) =====
   Every cell of forward pick, back aisles and dock that can still take a job ends with a slim "New job" slot, drawn in wkCells(),
   a real button named with its place and shift. Its room is kept for good by the styles between step 31's lines. Opened from a
   slot, the new job's card grows out of it, and on Cancel shrinks back into the slot of its cell: for the move the slot carries
   the card's name. The focus then goes back to the slot the form was opened from, or, if that slot is no longer there, to the new
   job's card. */
let wkSlotAt=null;
const wkSlotEl=s=>s?root.querySelector('#sp-wkdiary .sp-wkslot[data-addlane="'+s.lane+'"][data-addrow="'+s.i+'"]'):null;
const wkSlotVt=(e,vt)=>{if(!e)return;if(vt){e.style.viewTransitionName=vt;return}e.style.removeProperty('view-transition-name');if(!e.getAttribute('style'))e.removeAttribute('style')};
/* While a card grows out of its slot or shrinks back into it the root has sp-wkslotmove, so that move alone clips (step 31's styles) */
const wkSlotMove=on=>document.documentElement.classList.toggle('sp-wkslotmove',!!on);
function wkSlotOpen(from,lane,i){const sl=!!(from&&from.classList&&from.classList.contains('sp-wkslot'));wkSlotAt=sl?{lane,i}:null;
 root.querySelectorAll('#sp-wkdiary .sp-wkslot[style]').forEach(e=>wkSlotVt(e,''));
 if(sl&&!root.querySelector('#sp-wkdiary [data-wk="new"]')){wkSlotVt(from,'wk-'+wkNextId('job')+'-0');wkSlotMove(true)}}
/* On Cancel, read before the card goes: the slot it shrinks back into, and its name */
function wkSlotShrink(){const c=wkNew&&wkNew.kind==='job'&&root.querySelector('#sp-wkdiary .sp-wkcell>[data-wk="new"]');if(!c)return null;wkSlotMove(true);return {lane:wkNew.lane,i:wkNew.i,vt:c.style.getPropertyValue('--vt')}}
/* Inside the move, once the card has gone: that slot carries the card's name, and the focus goes back */
function wkSlotBack(s,focus){wkSlotVt(wkSlotEl(s),s&&s.vt);if(!focus)return;
 const t=[wkSlotEl(wkSlotAt),root.querySelector('#sp-wkdiary [data-wk="new"]')].find(x=>x&&x.getClientRects().length);if(t)t.focus({preventScroll:true})}
const wkSlotDone=s=>{wkSlotVt(wkSlotEl(s),'');wkSlotMove(false)};
on('click',e=>{const x=e.target.closest&&e.target.closest('#sp-wkdiary .sp-wkslot');if(!x||!wk||wk.sent)return;e.stopPropagation();wkNewStart(x.dataset.addlane,+x.dataset.addrow,x)});
/* The person at this page: for the weekend, the site manager. Elsewhere the menu says who it always says. */
function wkPersona(){const u=document.querySelector('.side-foot .user');if(!u)return;const site=caseName==='weekend'&&root&&root.isConnected;
 const want=site?'Site manager<small>North, Friday to Monday</small>':'Sam<small>Inventory lead, early shift</small>';if(u.innerHTML!==want)u.innerHTML=want}
/* Rows keep their place: each row gets the height the fullest state it can show needs, across both options before sending,
   every moment of the clock after, and the answers given. A row grows only when an answer adds something that does not fit. */
let wkCtx=null;
/* Heights, measured in a hidden box at the diary's width. Friday: every row as Fri 09:00 shows it before sending, for both
   options and every answer the site manager can give, so switching and answering move no row. The status, the line and the
   lanes' tops keep the height of the fullest moment of the weekend, so nothing above the diary moves. */
function wkMeasureBox(w,html,sel){const b=document.createElement('div');b.className='pl-lanes sp-wkcal';b.setAttribute('aria-hidden','true');b.style.cssText='position:absolute;left:-99999px;top:0;width:'+w+'px;visibility:hidden;pointer-events:none';
 b.innerHTML='<div class="sp-wksheet">'+html+'</div>';root.appendChild(b);const out=[...b.querySelectorAll(sel)].map(e=>Math.ceil(e.getBoundingClientRect().height));b.remove();return out}
function wkMeasure(){const host=$('wkdiary');if(!host||!host.clientWidth)return;
 const w=Math.max(960,host.clientWidth),base=JSON.stringify([wk.V,wk.rule,w,host.clientWidth,wk.show]);
 if(wk.friKey!==base){const keepHo=wk.ho,keepCtx=wkCtx,rows=new Map(),tps=new Set(),ANS={wave:['scan'],dock:['lend','keep'],clear:['yes','no']};
  wk.fri=null;wk.h22=null;wk.h22Key='';wk.ho=new Set();
  const tops=R=>{tps.add(wkTops(R,true))},row=(R,i)=>{const h=wkRow(R,i,true);if(!rows.has(h))rows.set(h,i)};
  try{for(const o of WK_OPTS){const qs=Object.values(wkRun({...wk,opt:o,sent:null,ans:{},ev:[],hand:{},mine:null},WK_NOW).Q).filter(q=>ANS[q.kind]);let combos=[{}];
    for(const q of qs){const n=[];for(const c of combos){n.push(c);for(const a of ANS[q.kind])n.push({...c,[q.id]:a})}combos=n}
    for(const ans of combos){let W={...wk,opt:o,ans,sent:null,ev:[],hand:{},mine:null};wkCtx=W;const R=wkRun(W,WK_NOW);tops(R);for(let i=0;i<10;i++)row(R,i);
     W={...wk,opt:o,ans,sent:{at:WK_NOW,opt:o},ev:[],hand:{},mine:null};wkCtx=W;for(const m of wkMoments(W))tops(wkRun(W,m.t))}
    for(const a of ['lend','keep']){const W={...wk,opt:o,ans:{},sent:{at:WK_NOW,opt:o},ev:[{k:'ans',q:'dock2',a,at:WK_SH[5],who:'sup',seq:1}],hand:{},mine:null};wkCtx=W;for(const m of wkMoments(W))if(m.t>=WK_SH[5]-WK_EPS)tops(wkRun(W,m.t))}}}
  finally{wkCtx=keepCtx;wk.ho=keepHo}
  const idx=[...rows.values()],hs=wkMeasureBox(w,[...rows.keys()].join(''),'.sp-wkrow'),fri=Array(10).fill(0);hs.forEach((h,k)=>{fri[idx[k]]=Math.max(fri[idx[k]],h)});
  wk.topsH=Math.max(0,...wkMeasureBox(w,[...tps].join(''),'.sp-wktops'));
  wk.fri=fri;wk.friKey=base}
 if(wk.sent&&wkIn22(wk.clock))wkMeasure22(w,host.clientWidth,base);else if(wk.sent)wkIdle22()}
/* The Sat 22:00 shift. Its row, the rows after it and the panel under it hold the room every press on the three screens can
   need, at every moment of the shift: the driver's three answers at 22:00 and at 22:04, the second report and what follows it,
   the supervisor's answers at 22:00 and at 22:04, and the pallet's question when the rule asks. Worked out when the clock
   first arrives on the shift, and again only if what happened before it changes. */
function wkVars22(){const D=WK_SH[5],T=WK_PL.report,pre=wk.ev.filter(e=>e.at<D-WK_EPS),s0=pre.reduce((m,e)=>Math.max(m,e.seq||0),0),ask=wk.rule.reach==='ask';
 const H=[[],[['put',D]],[['cant',D]],[['put',T]],[['cant',T]],[['again',T]],[['again',T],['put',T]],[['again',T],['cant',T]]];
 const K=[[],[['dock2','lend',D]],[['dock2','keep',D]],[['dock2','lend',T]],[['dock2','keep',T]]],out=[];
 for(const h of H)for(const k of K){const again=h.some(x=>x[0]==='again'),early=h.some(x=>x[1]===D);
     for(const f of again?[[],[['f03','hold',T]],[['f03','look',T]]]:[[]])for(const q of ask&&!early?[[],[['pal','alt',T]],[['pal','back',T]]]:[[]]){let n=s0;const ev=[...pre];
   for(const [k2,at] of h)ev.push({k:k2,at,seq:++n});for(const [id,a,at] of [...k,...f,...q])ev.push({k:'ans',q:id,a,at,who:'sup',seq:++n});out.push({...wk,ev,def:!again})}}
 return out}
/* Once the plan is sent, the Sat 22:00 shift's room is worked out while the page is idle, so the clock arrives there at once */
let wkIdleId=0;
function wkIdle22(){if(wkIdleId)return;const run=()=>{wkIdleId=0;if(leveling){wkIdle22();return}const host=$('wkdiary');
  if(!wk||!wk.sent||!wk.fri||!host||!host.clientWidth||caseName!=='weekend'||view!=='lanes')return;wkMeasure22(Math.max(960,host.clientWidth),host.clientWidth,wk.friKey)};
 wkIdleId=window.requestIdleCallback?requestIdleCallback(run,{timeout:4000}):setTimeout(run,1200)}
function wkMeasure22(w,vis,base){const key=base+JSON.stringify([wk.sent,wk.opt,wk.ans,wk.ev.filter(e=>e.at<WK_SH[5]-WK_EPS)]);if(wk.h22Key===key)return;
 const keepHo=wk.ho,keepCtx=wkCtx,rows=new Map(),tps=new Set();wk.h22=null;wk.ho=new Set();
 try{for(const W of wkVars22()){wkCtx=W;for(const m of wkMoments(W)){if(!wkIn22(m.t))continue;const R=wkRun(W,m.t);
   const h=wkRow(R,5,true);if(!rows.has(h))rows.set(h,5);tps.add(wkTops(R,true))}}}
 finally{wkCtx=keepCtx;wk.ho=keepHo}
 const idx=[...rows.values()],hs=wkMeasureBox(w,[...rows.keys()].join(''),'.sp-wkrow'),r22=Array(10).fill(0);hs.forEach((h,k)=>{r22[idx[k]]=Math.max(r22[idx[k]],h)});
 wk.topsH=Math.max(wk.topsH||0,...wkMeasureBox(w,[...tps].join(''),'.sp-wktops'));
 wk.h22={rows:r22};wk.h22Key=key}
/* Step 10. A press on one of the three screens keeps that screen where it was in the window: the page scrolls by as much as the
   screen would have moved, so what grows above it grows upward and the screen stays under the pointer. Under reduced motion the
   same, at once. */
function wkKeep(b){const s=b&&b.closest('.sp-wkscreen');if(!s)return ()=>{};const all=()=>[...root.querySelectorAll('.sp-wkscreens .sp-wkscreen')],k=all().indexOf(s),top=s.getBoundingClientRect().top;
 return ()=>{const n=all()[k];if(!n)return;const d=n.getBoundingClientRect().top-top;if(Math.abs(d)>.5)scrollBy({top:d,behavior:'instant'})}}
/* "Rules for this plan": the rule "A destination is not empty" on the Rules page, set for this plan and built like the other
   rules: its sentence, the plan folded to its moves, the board, Values, the three screens at Sat 22:04 for the values now set,
   a draft included, and Syntax. Saving sets the values for this plan; the weekend's run follows them. */
const WK_REACH={'2':'2 aisles',same:'the same aisle',ask:'do not look, ask'};
function wkRuleVals(){return wk.draft||wk.rule}
function wkRuleSentence(r){const v=t=>'<span class="pl-val">'+t+'</span>';
 return r.reach==='ask'?'When a driver reports that a destination is not empty, '+v('do not look')+' for another location: ask the shift supervisor, and above '+v(wkH(r.above))+' of Monday\'s saving ask the site manager. With no answer after '+v(r.wait+' min')+', the pallet goes back and the move waits.'
  :'When a driver reports that a destination is not empty, look for another location the last scan saw empty within '+v(WK_REACH[r.reach])+'. If there is one, send the pallet there and tell the supervisor. If not, ask the shift supervisor, and above '+v(wkH(r.above))+' of Monday\'s saving ask the site manager.'}
function wkRuleSyntax(r){const first='rule DestinationTaken(reach = '+(r.reach==='ask'?'none':WK_REACH[r.reach])+', ask_above = '+wkH(r.above)+', wait = '+r.wait+' min) on Move';
 return (wk.draft?'<mark>'+first+'</mark>':first)+'\n  when self.destination.found_full\n  if   free = nearest(empty by last scan, within: reach)\n  then send(self.pallet, to: free); tell(shift supervisor)\n  else ask(shift supervisor)\n       ask(site manager) if saving_at_risk &gt; ask_above\n  done wms confirms self and self.pallet observed by robot after the move\n  late wait: return(self.pallet); hold(self)'}
/* Step 24: the rule page has the plan's frame. Its bar at the foot of the window holds Discard and Save for this plan, and its
   one message, which is the page's status; "Back to the plan" in the small line is the one way back. */
let wkRuleSaid='';
function wkRuleBar(){const d=!!wk.draft;return btn('wkrdiscard','Discard','btn',d?'':'disabled')+btn('wkrsave','Save for this plan',d?'btn go':'btn',d?'':'disabled')}
function wkRuleMsg(){const m=wk.draft?'Changed, not saved yet. The plan still follows the saved values.':wkRuleSaid==='saved'?'Saved for this plan. The weekend follows these values.':wkRuleSaid==='discarded'?'The draft is discarded.':'No changes to save.',i=m.indexOf('. ');
 return i>0?'<strong>'+m.slice(0,i+1)+'</strong> '+m.slice(i+2):'<strong>'+m+'</strong>'}
const wkRuleChip=()=>wk.draft?'<span class="sp-wkchip sp-wkdraft"><i aria-hidden="true"></i>Draft</span>':'<span class="sp-wkchip sp-wksent"><i aria-hidden="true"></i>Set for this plan</span>';
const wkRuleHead=()=>'<p class="meta num sp-wksmall" id="sp-wkrst"><button type="button" class="sp-wkrtoplan" data-act="wkplan">'+wkIco('M10 3.5L5.5 8l4.5 4.5')+'<span>Back to the plan</span></button><span class="sp-wkrkind">'+WK_RULEICO+'<span>Rule</span></span><span class="sp-wkrchip" id="sp-wkrchip">'+wkRuleChip()+'</span></p>'
 +'<h1 class="sp-wktitle">A destination is not empty</h1><p class="sp-sentence sp-wkrsent" id="sp-wkrulesent">'+wkRuleSentence(wkRuleVals())+'</p>';
const wkRuleCommit=()=>'<div class="sp-wkcommit sp-wkrcommit" id="sp-wkrcommit"><p class="sp-wkmsg" id="sp-wkrmsg" role="status">'+wkRuleMsg()+'</p><div class="sp-wkcommitr" id="sp-wkrulebar">'+wkRuleBar()+'</div></div>';
/* The bar's place and the room under the page's last line, as the plan's (wkClockFit, wkBarRoom) */
function wkRuleFit(){const v=root&&root.querySelector('.sp-wkrule'),m=root&&root.closest('main'),b=$('wkrcommit');if(!v||!m)return;const cs=getComputedStyle(m);
 v.style.setProperty('--wkpadl',cs.paddingLeft);v.style.setProperty('--wkpadr',cs.paddingRight);v.style.setProperty('--wkbarl',Math.max(0,Math.round(m.getBoundingClientRect().left))+'px');
 const h=b?Math.ceil(b.getBoundingClientRect().height):0;if(h&&m.style.getPropertyValue('--wkbarh')!==h+'px')m.style.setProperty('--wkbarh',h+'px')}
const wkRuleBack=()=>$('wkrst')?.querySelector('[data-act=wkplan]')?.focus({preventScroll:true});
function wkRuleBoard(r){const v=t=>'<span class="pl-val">'+t+'</span>';
 /* Step 19: the box that asks has the look of a question in the plan, with the mark "Asks you" before its label; the box that
    acts on its own has the mark of "Placed by the system" */
 const node=(id,lb,text,cls='',mk='')=>'<div class="pl-step sp-node'+(cls?' '+cls:'')+'" data-node="'+id+'" role="group" tabindex="0" aria-label="'+lb+': '+text.replace(/<[^>]+>/g,'')+'"><span><span class="lb'+(mk?' sp-lbm '+mk:'')+'">'+(mk?'<i aria-hidden="true"></i>':'')+lb+'</span><br>'+text+'</span><i class="sp-ring sp-boxring" aria-hidden="true"></i></div>';
 const cond=(id,lb,text)=>'<div class="sp-node sp-cond" data-node="'+id+'" role="group" tabindex="0" aria-label="'+lb+': '+text.replace(/<[^>]+>/g,'')+'"><span class="sp-cicon" aria-hidden="true"><i class="sp-diamond"></i><i class="sp-ring"></i></span><span class="sp-cwords"><b>'+text+'</b><span class="lb">'+lb+'</span></span></div>';
 const fold=(id,a,b,cls='')=>'<div class="pl-fold sp-fold'+(cls?' '+cls:'')+'" data-lane="'+id+'"><span class="sp-foldtext"><b>'+a+'</b><span>'+b+'</span></span><i class="sp-dot"></i></div>';
 const P=wkRun(wk,WK_NOW).P,n1=P.w1?P.w1.n+' moves':P.inb?'None in Inbound only':'Not in this plan',n2=P.w2?P.w2.n+' moves':P.inb?'None in Inbound only':'Not in this plan';
 return '<div class="sp-boardscroll"><div class="sp-board sp-g-dest" data-links=\''+JSON.stringify(LINKS.dest)+'\'><div class="sp-tops" role="region" aria-label="The moves that share this rule" tabindex="0">'
  +fold('w1','Re-slot, wave 1',n1)+fold('w2','Re-slot, wave 2',n2)+fold('in','Inbound','Put-away moves')+fold('later','Any later move','Added to this plan','more')+'</div><svg class="sp-links" aria-hidden="true"></svg>'
  +node('dwhen','When','A driver reports a destination is not empty')
  +cond('dif','If',r.reach==='ask'?'Look for another location: '+v('no, ask'):'Another location the last scan saw empty is free within '+v(WK_REACH[r.reach]))
  +node('dthen','Then, on its own','Send the pallet there and tell the supervisor','','m-rule')
  +node('dother','Otherwise, it asks','The shift supervisor. Above '+v(wkH(r.above))+' of Monday\'s saving, the site manager','sp-asks','m-person')
  +node('ddone','Done when','The WMS confirms the move and the next scan sees the pallet')
  +node('dlate','If no answer','After '+v(r.wait+' min')+' the pallet goes back and the move waits','late')+'</div></div>'}
function wkRuleValues(r){return '<h3>Values</h3><div class="pl-field"><label for="sp-wkr-reach">Look for a free location within</label><select id="sp-wkr-reach" data-wkr="reach">'+Object.entries(WK_REACH).map(([k,t])=>'<option value="'+k+'"'+(r.reach===k?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'
 +'<div class="pl-field"><label for="sp-wkr-above">Ask the site manager above</label><span class="sp-unit"><input id="sp-wkr-above" type="number" min="0" max="14" step="0.1" value="'+r.above+'" data-wkr="above" aria-describedby="sp-wkr-aboveh"><span aria-hidden="true">h</span></span><small id="sp-wkr-aboveh">Of Monday\'s saving, '+WK_GIVEN.saving+' h in this plan</small></div>'
 +'<div class="pl-field"><label for="sp-wkr-wait">Wait for an answer</label><span class="sp-unit"><input id="sp-wkr-wait" type="number" min="5" max="60" step="5" value="'+r.wait+'" data-wkr="wait"><span aria-hidden="true">min</span></span></div>'}
/* The three screens at Sat 22:04 for the values now set, a draft included: a preview, so their buttons do nothing here */
function wkRulePreview(r){const W={...wk,rule:r,sent:{at:WK_NOW,opt:wk.opt},ev:[]},R=wkRun(W,WK_PL.report),keep=wkCtx;wkCtx=W;
 try{const H=R.hh,s=r.reach==='ask'?'Nobody may look for another place, so the supervisor is asked where the pallet goes'+(R.Q.pal&&R.Q.pal.sm?', and the site manager too: one pallet\'s share of Monday\'s saving, '+wkH(R.Q.pal.stake)+', is above '+wkH(r.above)+'.':'. At stake is one pallet\'s share of Monday\'s saving, '+wkH(WK_GIVEN.saving/WK_GIVEN.pallets)+', so the site manager is not asked.'):H&&H.dest===WK_PL.alt?WK_PL.last5[0][2]+' was planned empty and a driver finds it full. The last scan saw '+WK_PL.alt+' empty, '+WK_PL.altWhy+', so the pallet goes there. Nobody is asked.':'';
  return '<h3 id="sp-wkrph">Sat 22:04, on this rule</h3><p class="meta">'+(wk.draft?'With the draft. ':'')+s+'</p>'+(H?wkScreens(R,true):'<p class="meta">No move reaches 22:04 in this plan.</p>')}finally{wkCtx=keep}}
function wkRulePage(){const r=wkRuleVals();
 return '<div class="sp-wkrule"><div class="sp-bar"><p class="meta">The plan, folded to its moves. Every move into a location shares this rule.</p></div>'
  +'<div id="sp-wkruleboard">'+wkRuleBoard(r)+'</div>'
  +'<div class="sp-panels"><section class="panel pad" id="sp-wkrvalues">'+wkRuleValues(r)+'</section><section class="panel pad sp-syntaxpanel" aria-labelledby="sp-wkrsh"><h3 id="sp-wkrsh">Syntax</h3><pre class="pl-code" id="sp-wkrsyntax">'+wkRuleSyntax(r)+'</pre></section></div>'
  +'<section class="panel pad sp-wkrule2204" id="sp-wkrprev" aria-labelledby="sp-wkrph">'+wkRulePreview(r)+'</section>'+wkRuleCommit()+'</div>'}
function wkRuleUpdate(values){const r=wkRuleVals(),set=(id,h)=>{const e=$(id);if(e&&e.innerHTML!==h)e.innerHTML=h};if(values)$('wkrvalues').innerHTML=wkRuleValues(r);set('wkrulebar',wkRuleBar());set('wkrmsg',wkRuleMsg());set('wkrchip',wkRuleChip());$('wkrulesent').innerHTML=wkRuleSentence(r);$('wkruleboard').innerHTML=wkRuleBoard(r);$('wkrsyntax').innerHTML=wkRuleSyntax(r);$('wkrprev').innerHTML=wkRulePreview(r);drawLinks()}
/* Draw the weekend. The first time builds the view; after that only what is worked out changes, so fields keep their focus. */
function wkRender(){
 if(view==='dest'){const fresh=root.dataset.view!=='dest'||!$('body').querySelector('.sp-wkrule');root.classList.add('sp-wk');syncPage();root.dataset.view='dest';$('livenote').hidden=S.sc!=='live';wkPersona();
  if(fresh)wkRuleSaid='';
  if(barKey!=='wkrule'){barKey='wkrule';$('trail').innerHTML=wkRuleHead();$('level').innerHTML='';$('back').innerHTML='';const c=$('wkclock');if(c)c.hidden=true}
  $('stats').innerHTML='';$('strip').innerHTML='';$('drawer').innerHTML='';
  if(fresh){$('body').innerHTML=wkRulePage();drawLinks()}else wkRuleUpdate();wkRuleFit();$('notice').textContent=msg;return}
 const R=wkNow(),entering=root.dataset.view!=='lanes'||!root.classList.contains('sp-wk');
 root.classList.add('sp-wk');syncPage();root.dataset.view='lanes';$('livenote').hidden=S.sc!=='live';wkCals();if(entering)showCalsInMenu();wkPersona();
 if(barKey!=='wk'){barKey='wk';$('level').innerHTML=wkSegs();$('back').innerHTML=''}$('trail').innerHTML=wkHead(R);
 $('stats').innerHTML='';$('strip').innerHTML='';$('drawer').innerHTML='';
 if(wk.fresh||!$('body').querySelector('.sp-wkview')){wk.fresh=false;wk.open=null;wk.ghost=null;root.classList.remove('sp-wkghosted');$('level').innerHTML=wkSegs();$('body').innerHTML=wkView(R);wkPlansDraw();wkClockFit();wkMeasure();wkTopH();$('wkdiary').innerHTML=wkDiary(R)}else wkUpdate(R);
 $('notice').textContent=wkPlainMsg(msg);const wm=$('wkmsg');if(wm){wm.innerHTML=wkMsgHTML();wkBarFit()}demoSync(R)}
/* Step 16: the head and the card follow what is in view, so nothing keeps a reserved height */
const wkTopH=()=>{const b=$('wkline');if(b)b.style.minHeight=''};
/* The clock's bar sits above the plan. Before sending it is not shown: it has nothing to do on Friday. Once sent it sticks to
   the top of the window, and the view knows its height, so a row brought to the top, or anything focused, rests under it. */
function wkClockFit(){const v=root&&root.querySelector('.sp-wkview'),m=root&&root.closest('main');if(!v)return;
 if(m){const cs=getComputedStyle(m);v.style.setProperty('--wkpadl',cs.paddingLeft);v.style.setProperty('--wkpadr',cs.paddingRight);v.style.setProperty('--wkbarl',Math.max(0,Math.round(m.getBoundingClientRect().left))+'px')}
 wkBarRoom();wkBarFit();
 const ck=$('wkclock'),bar=ck&&ck.querySelector('.sp-wkslimbar'),slot=bar&&bar.querySelector('.sp-wkchipslot');
 if(slot&&slot.firstElementChild){slot.style.setProperty('--wkchipw',slot.firstElementChild.offsetWidth+'px');const on=ck.classList.contains('sp-wkchipon');
  ck.classList.add('sp-wknotr');ck.classList.remove('sp-wkchipon');const h0=bar.offsetHeight;ck.classList.add('sp-wkchipon');const h1=bar.offsetHeight;
  ck.classList.toggle('sp-wkchipon',on);void bar.offsetHeight;ck.classList.remove('sp-wknotr');wk.chipFits=h1<=h0}
 v.style.setProperty('--wkclock',wkClockH()+'px');wkSlimSync();wkLineFit()}
/* What rests under the slim line: the line and the lane names under it */
const wkClockH=()=>{const c=$('wkclock'),b=c&&c.querySelector('.sp-wkslimbar'),l=c&&c.querySelector('.sp-wklanesrow');return (b?b.offsetHeight:0)+(l?l.offsetHeight:0)};
/* Step 10, part 2. The figures out of sight slide the draft's slim line in, and the clock's extras; the lane names show under it
   while table rows are under it, and fade while an opened handover is; they follow the diary sideways */
let wkSlimRaf=0;
const wkSlimLater=()=>{if(!wkSlimRaf)wkSlimRaf=requestAnimationFrame(wkSlimSync)};
function wkSlimSync(){wkSlimRaf=0;if(!wk||!root||!root.isConnected||caseName!=='weekend'||view!=='lanes')return;const c=$('wkclock'),f=$('wkline'),dy=$('wkdiary'),v=root.querySelector('.sp-wkview');if(!c||!f||!dy||!v||v.hidden)return;
 const bar=c.querySelector('.sp-wkslimbar'),row=c.querySelector('.sp-wklanesrow'),inn=row&&row.querySelector('.sp-wklanesin');if(!bar||!row)return;
 const gone=f.getBoundingClientRect().bottom<=0,shown=gone;bar.inert=!shown;c.classList.remove('sp-wkstuck');
 /* Step 12, part 5: after sending, the line's own chip slides in with the hours saved so far and the questions, once the figures
    (and the plan line above them) have left the screen, where it fits without making the line taller */
 const slot=bar.querySelector('.sp-wkchipslot'),chipOn=false;c.classList.toggle('sp-wkchipon',chipOn);
 /* The clock's extras show only where they touch nothing else on the line: on a narrow window they stay away. They are judged
    where they rest, not where their slide has got to (step 12: a single jump of the page could leave them over the list of
    moments), and while the chip's slot opens or closes, what follows it is judged where it will rest */
 const sh=slot?(chipOn?parseFloat(slot.style.getPropertyValue('--wkchipw'))||0:-parseFloat(getComputedStyle(bar).columnGap)||0)-(slot.getBoundingClientRect().width+(parseFloat(getComputedStyle(slot).marginRight)||0)):0;
 const x=bar.querySelector('.sp-wkslimxin'),xr=x&&x.getBoundingClientRect(),xl=xr&&x.parentNode.getBoundingClientRect().left,clash=x&&[...bar.children].some(e=>{if(e.matches('.sp-wkslimx,.sp-grow,label,.sp-wklanesrow,.sp-wkchipslot'))return false;const r=e.getBoundingClientRect();return r.width&&r.right+sh>xl-12&&r.bottom>xr.top&&r.top<xr.bottom});
 c.classList.toggle('sp-wkgone',gone&&!clash);
 /* Step 12, part 3: the lane names row hangs from the line, so it moves with the line as it slides in; it is judged against
    where the line rests, not where its slide has got to */
 const cr=c.getBoundingClientRect(),br=bar.getBoundingClientRect(),bb=cr.top+bar.offsetTop+bar.offsetHeight,dr=dy.getBoundingClientRect(),tops=dy.querySelector('.sp-wktops'),tb=tops?tops.getBoundingClientRect().bottom:dr.top,lh=row.offsetHeight;
 row.style.left=(dr.left-br.left)+'px';row.style.width=dr.width+'px';
 if(inn){const shd=dy.querySelector('.sp-wksheet');inn.style.width=(shd?shd.offsetWidth:dy.clientWidth)+'px';inn.style.transform='translateX('+(-dy.scrollLeft)+'px)'}
 const lanes=shown&&tb<bb+1&&dr.bottom>bb+lh,under=lanes&&[...dy.querySelectorAll('.sp-wkopen>.sp-wkband')].some(e=>{const r=e.getBoundingClientRect();return r.top<bb+lh&&r.bottom>bb});
 c.classList.toggle('sp-wklanes',lanes&&!under)}
addEventListener('scroll',wkSlimLater,{passive:true});addEventListener('resize',()=>{if(wk&&root&&root.isConnected){wkClockFit();wkRuleFit()}});
on('scroll',e=>{if(e.target&&e.target.id==='sp-wkdiary')wkSlimLater()},true);
/* Step 14: the popover follows its job as the page or the plan scrolls, and as the window changes */
const wkPopLive=()=>wk&&wk.open&&root&&root.isConnected;
addEventListener('scroll',()=>{if(wkPopLive())wkPlace()},{passive:true});addEventListener('resize',()=>{if(wkPopLive())wkPlace()});
on('scroll',e=>{if(e.target&&e.target.id==='sp-wkdiary'&&wkPopLive())wkPlace()},true);
/* A click outside closes it. On another job or scan it moves there instead. Focus goes back to the job unless the click was on
   something that takes the focus itself */
document.addEventListener('click',e=>{if(!wkPopLive())return;const d=$('wkdetail'),t=e.target;if(!d||!d.open||d.classList.contains('sp-wkclosing')||!(t instanceof Element)||d.contains(t))return;
 if(t.closest('#sp-wkdiary [data-act=wkopen],#sp-wkdiary .sp-wkhscan[data-wkal],#sp-wkdiary [data-wk="new"],.sp-wkslot'))return;wkCloseDetail(!t.closest('button,a[href],input,select,textarea,summary,label'))},true);
/* Tab runs through the popover and on to what follows its job; Shift and Tab from its start goes back to the job. Both close it. */
on('keydown',e=>{if(e.key!=='Tab'||!wk||!wk.open)return;const d=e.target.closest&&e.target.closest('#sp-wkdetail');if(!d)return;
 const tabs=[...d.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]),a[href]')].filter(x=>x.getClientRects().length),a=document.activeElement;if(!tabs.length)return;
 if(e.shiftKey&&(a===tabs[0]||a===$('wkdh'))){e.preventDefault();wkCloseDetail(true);return}
 if(!e.shiftKey&&a===tabs.at(-1)&&wk.open==='new'){e.preventDefault();wkCloseDetail(true);return}
 if(!e.shiftKey&&a===tabs.at(-1)){e.preventDefault();const j=wkPopTarget(),all=[...root.querySelectorAll('#sp-wkdiary button:not([disabled])')],k=j?all.indexOf(j):-1;wkCloseDetail(false);(k>=0&&all[k+1]?all[k+1]:j)?.focus()}});
on('transitionend',e=>{if(e.target&&e.target.classList&&e.target.classList.contains('sp-wkchipslot')&&e.propertyName==='width')wkSlimLater()});
let wkNoPopFill=false;
function wkUpdate(R=wkNow()){wkCals();
 const a=document.activeElement,box=a&&a.closest&&a.closest('#sp-wkclock,#sp-trail,#sp-level,#sp-wkcommit,#sp-wkdiary,#sp-wkplans,#sp-wkqlist,#sp-wkjlist,#sp-wkulist,#sp-wkline,#sp-wkdetail'),keep=a&&root.contains(a)&&!a.matches('input,select')?(a.id?'#'+a.id:a.dataset.act?(box?'#'+box.id+' ':'')+['act','wk','q','a','opt','hh','row','id','f','d','kind'].map(k=>a.dataset[k]!==undefined?'[data-'+k+'="'+a.dataset[k]+'"]':'').join(''):''):'';
 const ck=$('wkclock');if(ck)ck.innerHTML=wkClockHTML();
 wkClockFit();
 if(barKey==='wk'&&view==='lanes')$('trail').innerHTML=wkHead(R);root.querySelectorAll('.sp-wkplanv').forEach(e=>{e.textContent=wkNameOf(wk)});
 $('wkline').innerHTML=wkLine(R);wkLineFit();$('wkcalrow').innerHTML=wkCalRow();wkBarDraw(R);
 wkMeasure();wkTopH();$('wkdiary').innerHTML=wkDiary(R);$('wkdiary').setAttribute('aria-label',wkDiaryName(R.t));wkKeyDraw();
 const rv=$('wkrange')?.querySelector('.sp-wkrangev'),rn=wkRangeName(wkRangeAt());if(rv&&rv.textContent!==rn)rv.textContent=rn;
 const fx=$('wkfacts');if(fx){const h=wk.sent?wkFacts(R):'';if(fx.innerHTML!==h)fx.innerHTML=h}
 /* The plan picker's sheet follows the values, unless someone types in one of its fields; the lists follow the answers */
 wkPlansDraw();if(wkLKind)wkLDraw();
 const d=$('wkdetail');if(d.open&&!d.classList.contains('sp-wkclosing')&&!wkNoPopFill){const h=wk.open&&wkDetail(R,wk.open);if(h){wkPopFill(d,h);wkPopMark();wkPlace()}else wkCloseDetail()}
 if(keep){const n=root.querySelector(keep);if(n&&n!==document.activeElement)n.focus({preventScroll:true})}
 wkSlimLater()}
/* A change moves the blocks to their new places with the level movement's timing; under reduced motion it is immediate */
/* The names stay on until the last of any overlapping moves has finished: a press that lands while the previous move still runs
   cuts that move short, and its end must not take the names away from the one now starting (step 9) */
let wkMoving=0;
/* Step 10: opening and closing a handover is the same move, faster (about 250 ms), with the band clipped as it grows */
let wkFast=0;
function wkMove(update,done,fast){
 /* Step 26: the slider moves the page without the view transition (wkPlain) */
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches||wkPlain){update();if(done)done();return}
 const html=document.documentElement;leveling++;wkMoving++;if(fast)wkFast++;html.classList.add('sp-leveling','sp-wkmove');html.classList.toggle('sp-wkfast',wkFast>0);
 const before=wkShownNow(),t=document.startViewTransition(()=>{update();wkMarkIn(before)});
 t.finished.finally(()=>{if(fast&&!--wkFast)html.classList.remove('sp-wkfast');if(!--wkMoving)html.classList.remove('sp-wkmove');if(!--leveling)html.classList.remove('sp-leveling','sp-aisling','sp-zooming','sp-plainfade');if(done)done()})}
/* Bring a row to the top of the window, smoothly, or at once under reduced motion */
function wkToRow(i){const r=root.querySelector('.sp-wkrow[data-shift="'+i+'"]');if(!r)return;
 scrollTo({top:Math.max(0,Math.round(r.getBoundingClientRect().top+scrollY-wkClockH())),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
/* Step 14, part 1: a job opens in a popover anchored to it, with a small arrow pointing at it, as an event does in a calendar app.
   About 372 px wide; not modal, so the plan stays in view and usable. It sits beside the job on the right, on the left when there
   is no room, inside the window and clear of the pinned line; where neither side has room it opens centred over the plan. One
   at a time: a click on another job moves it there. It follows its job as the page scrolls and closes when the job leaves the
   view. It grows out of the job from the arrow in about 160 ms and closes the same way; under reduced motion it just appears. */
const WK_POPW=372;let wkPopHold=0,wkPopTimer=0;
const wkReduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const wkPopTarget=()=>wk&&wk.open?root.querySelector('#sp-wkdiary [data-wk="'+wk.open+'"]'+(wk.at?'[data-wkat="'+wk.at+'"]':'')):null;
function wkPinned(){const c=$('wkclock'),b=c&&c.querySelector('.sp-wkslimbar'),lr=c&&c.querySelector('.sp-wklanesrow');if(!b||getComputedStyle(b).visibility==='hidden')return 0;
 return Math.max(0,b.getBoundingClientRect().bottom+(c.classList.contains('sp-wklanes')&&lr?lr.offsetHeight:0))}
function wkPopFill(d,h){const inn=d.querySelector('.sp-wkpopin'),st=inn?inn.scrollTop:0;d.innerHTML='<span class="sp-wkarrow" aria-hidden="true"></span><div class="sp-wkpopin">'+wkNW(wkHPop(h))+'</div>';d.querySelector('.sp-wkpopin').scrollTop=st}
function wkPopMark(){root.querySelectorAll('#sp-wkdiary .sp-wkchosen').forEach(e=>{e.classList.remove('sp-wkchosen');e.setAttribute('aria-expanded','false')});
 const j=wkPopTarget();if(j){j.classList.add('sp-wkchosen');j.setAttribute('aria-expanded','true')}}
function wkPlace(){const d=$('wkdetail');if(!d||!d.open||d.classList.contains('sp-wkclosing'))return;const job=wkPopTarget(),dy=$('wkdiary');
 if(!job||!dy){if(!wkPopHold)wkCloseDetail(d.contains(document.activeElement));return}
 const r=job.getBoundingClientRect(),dr=dy.getBoundingClientRect(),side=document.querySelector('.side'),sr=side&&getComputedStyle(side).position!=='fixed'?side.getBoundingClientRect():null;
 const top0=wkPinned()+8,bot0=wkFloor()-8,minL=Math.max(8,sr&&sr.right>0&&sr.right<innerWidth/2?sr.right+8:8),maxR=innerWidth-8,visL=Math.max(dr.left,minL-8),visR=Math.min(dr.right,maxR+8);
 if(!(r.bottom>top0+4&&r.top<bot0-4&&r.right>visL+4&&r.left<visR-4)&&!wkPopHold){wkCloseDetail(d.contains(document.activeElement));return}
 const W=Math.min(WK_POPW,maxR-minL),gap=12;d.style.width=W+'px';d.style.setProperty('--mh',Math.max(160,bot0-top0)+'px');
 let at='r',left=r.right+gap;if(left+W>maxR){if(r.left-gap-W>=minL){at='l';left=r.left-gap-W}else at='c'}
 const H=d.offsetHeight;let top,ay;
 if(at==='c'){left=Math.max(minL,Math.min(maxR-W,(visL+visR)/2-W/2));top=Math.max(top0,top0+(bot0-top0-H)/2);ay=H/2}
 else{const cy=Math.max(Math.max(r.top,top0)+14,Math.min((r.top+r.bottom)/2,Math.min(r.bottom,bot0)-14));top=Math.max(top0,Math.min(cy-Math.min(150,H/2),bot0-H));ay=Math.max(20,Math.min(H-20,cy-top))}
 d.style.left=Math.round(left)+'px';d.style.top=Math.round(top)+'px';d.dataset.side=at;d.style.setProperty('--ay',Math.round(ay)+'px')}
function wkOpenDetail(key,from){
 /* Step 18: opening anything else is Cancel for a new job: its dashed card goes */
 if(wk.open==='new'&&key!=='new'&&wkNew){wkNew=null;const dy=$('wkdiary');if(dy)dy.innerHTML=wkDiary(wkNow())}
 const d=$('wkdetail'),h=wkDetail(wkNow(),key);if(!h)return;
 wk.open=key;wk.from=from||null;wk.at=from&&from.dataset&&from.dataset.wkat||null;clearTimeout(wkPopTimer);d.classList.remove('sp-wkclosing','sp-wkgrow');wkPopFill(d,h);wkPopMark();
 if(!d.open)d.show();wkPlace();
 if(!wkReduced()){void d.offsetWidth;d.classList.add('sp-wkgrow')}
 /* Step 19: a new job opens with the cursor in its first field, Name, or Where for a robot scan; anything else on its title */
 const first=key==='new'&&wkNew?$(wkNew.kind==='scan'?'wkf-lane':'wkf-name'):null;(first||$('wkdh')).focus({preventScroll:true})}
function wkCloseDetail(focus=true,now=false){const d=$('wkdetail');if(!d)return;const f=wk.from,key=wk.open;wk.open=null;wk.from=null;wkPopMark();
 /* Step 18: closing a new job, by Escape, the X, Cancel or a click elsewhere, is Cancel: its dashed card goes */
 if(key==='new'&&wkNew){const s=wkSlotShrink();wkNew=null;wkMove(()=>{const dy=$('wkdiary');if(dy)dy.innerHTML=wkDiary(wkNow());wkSlotBack(s,focus)},()=>wkSlotDone(s))}
 if(d.open&&!d.classList.contains('sp-wkclosing')){if(now||wkReduced())d.close();
  else{d.classList.remove('sp-wkgrow');void d.offsetWidth;d.classList.add('sp-wkclosing');clearTimeout(wkPopTimer);wkPopTimer=setTimeout(()=>{if(d.classList.contains('sp-wkclosing')){d.classList.remove('sp-wkclosing');d.close()}},170)}}
 if(!focus||key==='new')return;const back=f&&f.isConnected?f:key?root.querySelector('[data-wk="'+key+'"]'):null;back?.focus({preventScroll:true})}
/* After a change made in the popover moves its job, the page brings the job back into view if the move took it out, and the
   popover goes with it */
function wkPopShow(){const done=()=>{wkPopHold=Math.max(0,wkPopHold-1);wkPlace()},j=wkPopTarget();if(!j){done();return}
 const r=j.getBoundingClientRect(),top0=wkPinned()+8,fl=wkFloor();if(r.top>=top0&&r.bottom<=fl-8||r.top>=top0&&r.top<fl-120){done();return}
 const y=Math.max(0,scrollY+r.top-top0-Math.max(0,Math.min(160,(fl-top0-r.height)/3)));
 if(wkReduced()){scrollTo({top:y,behavior:'auto'});done();return}
 let tm=0;const fin=()=>{clearTimeout(tm);removeEventListener('scrollend',fin);done()};addEventListener('scrollend',fin);tm=setTimeout(fin,1000);scrollTo({top:y,behavior:'smooth'})}
function wkAnnounce(what){msg=what;wkUndoSnap=null;wkUndoBack='';wkMsgRename=null;$('notice').textContent=wkPlainMsg(msg);const m=$('wkmsg');if(m)m.innerHTML=wkMsgHTML();wkBarFit()}
/* Step 17: a change she can take back: the sentence says what happened, and Undo (and Rename, for a plan just made) follow it
   until the sentence changes */
function wkAnnounceUndo(what,snap,back,rename){wkAnnounce(what);wkUndoSnap=snap;wkUndoBack=back;wkMsgRename=rename||null;const m=$('wkmsg');if(m)m.innerHTML=wkMsgHTML();wkBarFit()}
/* An answer before sending is the site manager's. After, it is an event at the clock's time, from whoever holds the question
   then; an answer given earlier than another to the same question writes that later one away. */
function wkAnswer(q,a){
 if(!wk.sent){if(a)wk.ans[q]=a;else delete wk.ans[q];return}
 const t=wk.clock,R=wkRun(wk,t),Q=R.Q[q];if(!Q)return;
 wk.ev=wk.ev.filter(e=>!(e.k==='ans'&&e.q===q&&e.at>t+WK_EPS));
 wk.ev.push({k:'ans',q,a:a||null,at:t,who:Q.holder||(Q.by?Q.by.who:'sm'),seq:++wk.seq})}
/* Step 11. The driver's handheld at the other moments. The first button reports the work: the handheld says Reported with the
   site time and, a moment later, the scenario moves to the next moment with the same move as Next, the handheld kept where it
   was in the window. It adds nothing to the replay. The other buttons are outside Saturday's story. */
function wkHH2(k,b){const t=wk.clock;
 /* The focus: on the sentence once it shows; on the report while it is said; then on the next task's first button, or Next.
    Step 20: "Go to Sat 22:00" is gone from the handheld; the demo remote's list of moments goes there. */
 const fx=sel=>root.querySelector(sel)?.focus({preventScroll:true}),onward=()=>fx('.sp-wkscreens .hh [data-hh=rep]')||root.querySelector('.sp-wkscreens .hh [data-hh=rep]')||fx('#sp-wkclock [data-act=wknext]:not([disabled])');
  if(k==='not'){wk.hhNote={t,k:'not'};const keep=wkKeep(b);wkMove(()=>{wkUpdate();keep();fx('.sp-wkscreens .hh .sp-wknotp')},null,true);wkAnnounce('Not part of this demo. The surprise plays on Saturday 22:00.');return}
 if(k!=='rep')return;wk.hhNote={t,k:'rep'};const keep=wkKeep(b),next=wkMoments().find(x=>x.t>t+WK_EPS);wkMove(()=>{wkUpdate();keep();fx('.sp-wkscreens .hh h2')},null,true);
 wkAnnounce('Reported '+wkClock(t)+'.'+(next?' Next: '+wkAt(next.t)+', '+next.w+'.':''));if(!next)return;
 clearTimeout(wkHHTimer);wkHHTimer=setTimeout(()=>{if(Math.abs(wk.clock-t)>WK_EPS)return;const h=root.querySelector('.sp-wkscreens .hh'),k2=wkKeep(h);wkGo(next.t,next.w,k2,onward)},700)}
/* The driver's handheld. "The location is not empty" at 22:00 plays the report the replay has at 22:04 */
function wkHH(k){const t=wk.clock,H=wkRun(wk,t).hh;if(!H)return '';
 if(k==='full'&&H.changed===null&&H.state==='todo'&&t<WK_PL.report-WK_EPS){wk.clock=WK_PL.report;return 'jump'}
 wk.ev=wk.ev.filter(e=>!(['put','cant','again'].includes(e.k)&&e.at>t+WK_EPS));
 wk.ev.push({k:k==='full'?'again':k,at:t,seq:++wk.seq});return k}
let wkHHTimer=0;
/* Step 12, part 4: after Next, Back or a moment, the live shift's line is in view. If it is not fully between the pinned line and the
   bottom of the window, its row comes to rest under the pinned line, as a row with an opened handover does; if it is, the page
   stays. With the live handover open, as before: a new live handover opens and comes to the top, the same one stays where it is */
/* Step 14, part 5: the running shift counts as in view only when its handover line and at least 200 px under it are in view,
   or all of it when it is shorter */
function wkShowLive(z){const row=root.querySelector('.sp-wkrow[data-shift="'+z+'"]'),l=row&&row.querySelector('.sp-wkbline');if(!l)return;const c=$('wkclock'),b=c&&c.querySelector('.sp-wkslimbar'),lr=c&&c.querySelector('.sp-wklanesrow');
 const top=b?b.getBoundingClientRect().bottom+(c.classList.contains('sp-wklanes')&&lr?lr.offsetHeight:0):0,r=l.getBoundingClientRect(),need=wk.hours?row.getBoundingClientRect().bottom:r.bottom+200;
 if(r.top<top-1||need>wkFloor()+1)wkToRow(z)}
/* Step 26: o.plain moves without the view transition and plays no scan, o.quiet says nothing, o.noview leaves the scroll as
   it is (the slider while it is dragged). Anything but the clock's own landing stops the playing clock. */
function wkGo(t,why,keep,after,o){o=o||{};if(!wkPlSelf)wkPlayMoved();const from=wk.clock,a=wkClockRow(from),z=wkClockRow(t),carry=a!==z&&wk.ho.has(a)&&!!wk.sent;clearTimeout(wkHHTimer);
 /* Step 15: the rows the move leaves out fold back up, the lowest first; a picked end the site time reaches gives way to this shift */
 const g1=wkRangeAt(t),fell=wk.range.k==='pick'&&g1.k==='shift';wkRangeClose(false);wkMarkOut(wkEndOf(t,g1));
 /* Step 14, part 3: moving on across a scan plays it; going back shows the earlier state */
 const play=t>from+WK_EPS&&!wkReduced()&&!o.plain;if(o.plain)wkPlain++;
 try{wkMove(()=>{wk.clock=t;wk.range=g1;wk.hhNote=null;if(carry)wk.ho.add(z);wkPlayNow=play?{from,to:t}:null;try{wkUpdate()}finally{wkPlayNow=null}if(play)wkPlayRun();else wkPlayId++;if(keep)keep()},()=>{if(after)after();if(keep||o.noview)return;if(carry)wkToRow(z);else if(!(a===z&&wk.ho.has(z)))wkShowLive(z)})}finally{if(o.plain)wkPlain--}
 if(!o.quiet)wkAnnounce(wkGoSay(t,why)+(fell?' This shift is in view again.':''))}
on('click',e=>{const b=e.target.closest('button[data-act^="wk"]');if(!b||!wk||!root.contains(b))return;e.stopPropagation();pause();const a=b.dataset.act;
 if(a==='wkopen'){const d=$('wkdetail');if(wk.open===b.dataset.wk&&d&&d.open&&!d.classList.contains('sp-wkclosing')){wkCloseDetail(true);return}wkOpenDetail(b.dataset.wk,b);return}
 if(a==='wkclose'){wkCloseDetail();return}
 if(a==='wkcal'){const k=b.dataset.wkcal;wkMove(()=>{wk.show[k]=!wk.show[k];wkCals();wkUpdate()});return}
 if(a==='wkans'&&b.closest('#sp-wksend')){wkSendAnswer(b.dataset.q,b.dataset.a||undefined);return}
 if(a==='wkans'){const q=b.dataset.q,v=b.dataset.a||undefined,keep=wkKeep(b),inPop=!!b.closest('#sp-wkdetail');if(inPop)wkPopHold++;wkMove(()=>{wkAnswer(q,v);wkUpdate();keep()},inPop?wkPopShow:null);
  const R=wkNow(),Q=wkQuestions(R).find(x=>x.id===q),A=Q&&Q.a.find(x=>x[0]===v);wkAnnounce(!v?'The question is open again.':A?A[1]+'. '+wkCap(String(A[3]||A[2]).replace(/<[^>]+>/g,'')).replace(/\.?$/,'.'):'Answered.');return}
 if(a==='wkcmp'){wk.cmp=!wk.cmp;wkMove(()=>{wkUpdate()});if(!wk.cmp)root.querySelector('#sp-wkstatus [data-act=wkcmp]')?.focus({preventScroll:true});return}
 if(a==='wkopt'){const o=b.dataset.opt;if(wk.sent)return;wkPlansClose(true);if(o===wkKeyOf(wk))return;const R0=wkNow(),c0=[0,1,2,3,4,5,6,7,8].map(i=>wkCells(R0,i));
  wkMove(()=>{wkSetPlan(o);const R1=wkNow(),i=c0.findIndex((c,k)=>wkCells(R1,k)!==c);if(i>=0&&!wkLv())wkGrow(i);wkUpdate()});wkAnnounce('Chosen: '+wkNameOf(wk,o)+'.');return}
 if(a==='wksend'){const d=$('wksend');wkSendQ=null;d.innerHTML=wkSendHTML(wkNow());d.returnValue='';if(!d.dataset.wkon){d.dataset.wkon='1';d.addEventListener('close',wkSendClosed)}d.showModal();const h=$('wksh'),body=d.querySelector('.sp-wksendbody');
  if(body)body.scrollTop=0;if(h&&document.activeElement!==h)h.focus({preventScroll:true});return}
 if(a==='wksq'){wkSendAsk(b.dataset.q);return}
 if(a==='wkcancel'){$('wksend').close('cancel');return}
 if(a==='wksendgo'){wkPlayMoved();const P=wkNow().P;wkSendQ=null;$('wksend').close('sent');wkMove(()=>{if(wk.ghost){wk.ghost=null;$('level').innerHTML=wkSegs()}wk.sent={at:WK_NOW,opt:wk.opt,key:wkKeyOf(wk)};wk.clock=WK_NOW;wkUpdate()});
  const n=P.list.reduce((s,p)=>s+p.parts.filter((x,k)=>!wkWaits(p)&&p.id!=='lend'&&WK_SH[x.i]<=WK_NOW).length,0);
  wkAnnounce('Sent to the floor. '+n+(n===1?' task went':' tasks went')+' to handhelds now.');
  requestAnimationFrame(()=>$('wkst')?.focus({preventScroll:true}));return}
 if(a==='wkback'||a==='wknext'){const M=wkMoments(),t=wk.clock,m=a==='wknext'?M.find(x=>x.t>t+WK_EPS):[...M].reverse().find(x=>x.t<t-WK_EPS);if(m)wkGo(m.t,m.w);return}
 if(a==='wkhh'&&!wkIn22(wk.clock)){wkHH2(b.dataset.hh,b);return}
 if(a==='wkphq'){const R=wkNow(),q=wkQuestions(R).find(x=>x.id===b.dataset.q),key=q&&wkQKey(q);if(key)wkGoJob(key,b);return}
 if(a==='wkplans'){if(wkPlansIsOpen()&&wkPlansFrom===b)wkPlansClose(true);else wkPlansOpen(b);return}
 /* Step 18 */
 if(a==='wknkind'){wkNewKind(b.dataset.kind);return}
 if(a==='wkfstep'){const id=b.dataset.id,f=b.dataset.f,it=id==='new'?wkNew:wkAddOf(wk).find(x=>x.id===id);if(it)wkFieldSet(id,f,(it[f]||0)+(+b.dataset.d),b);return}
 if(a==='wknewcancel'){wkCloseDetail(true);return}
 if(a==='wknewadd'){wkNewAdd();return}
 if(a==='wkmydel'){wkMyDelete(b.dataset.id);return}
 if(a==='wknmore'){wkNewMore=!wkNewMore;const d=$('wkdetail'),h=wk.open&&wkDetail(wkNow(),wk.open);if(d&&h){wkPopFill(d,h);wkPlace();$('wkdetail').querySelector('[data-act=wknmore]')?.focus({preventScroll:true})}return}
 /* Step 17 */
 if(a==='wkremove'){wkRemoveJob(b.dataset.id);return}
 if(a==='wkundo'){wkUndo();return}
 if(a==='wkrenamebar'){const k=wkMsgRename;if(!wkMineOf(wk,k))return;const c=wkPinned()>0?$('wkplan2'):$('wkplan1');if(c){if(!wkPlansIsOpen())wkPlansOpen(c);wkRenameStart(k)}return}
 if(a==='wkrename'){wkRenameStart(b.dataset.opt);return}
 if(a==='wkdelplan'){wkDeletePlan(b.dataset.opt);return}
 if(a==='wkplchg'){const k=b.dataset.opt;wkPlChg=wkPlChg===k?null:k;wkPlansDraw('[data-act="wkplchg"][data-opt="'+k+'"]');return}
 if(a==='wkundone'){if(wkLKind==='u'&&wkLFrom&&wkLFrom.id===b.id)wkLClose(true);else wkLOpen('u',b);return}
 if(a==='wkumore'){wkUMore=!wkUMore;wkLDraw();return}
 if(a==='wkucons'){const id=b.dataset.id;wkUCons=wkUCons===id?null:id;wkLDraw();return}
 if(a==='wkputback'){wkPutBack(b.dataset.id);return}
 if(a==='wkpldiff'){const o=b.dataset.opt,was=wkPlDiff===undefined?wkPlAuto.includes(o):wkPlDiff===o;wkPlDiff=was?null:o;wkPlansDraw('[data-act="wkpldiff"][data-opt="'+o+'"]');return}
 if(a==='wkqlist'||a==='wkjlist'){const k=a==='wkqlist'?'q':'j';if(wkLKind===k&&wkLFrom===b)wkLClose(true);else wkLOpen(k,b);return}
 if(a==='wklclose'){wkLClose(true);return}
 if(a==='wkqopen'){const q=b.dataset.q;wkQOpen=wkQOpen===q?null:q;wkLDraw();const t=wkQOpen&&$('wkqb-'+wkQOpen);if(t&&!wkReduced())wkUnfold(t,0);return}
 if(a==='wkqshow'){const R=wkNow(),q=wkQuestions(R).find(x=>x.id===b.dataset.q),key=q&&wkQKey(q);wkLClose(false);if(key)wkGoJob(key,null);return}
 if(a==='wkjgo'){const key=b.dataset.job;wkLClose(false);wkGoJob(key,null);return}
 if(a==='wkhh'){const k=b.dataset.hh,keep=wkKeep(b);let r='';wkMove(()=>{r=wkHH(k);wkUpdate();keep()});wkAnnounce(k==='put'?'The driver reported the move.':k==='cant'?'The driver could not do it. The move goes back and waits for the 02:00 scan.':'The driver reported the location full. The rule acted.');return}
 if(a==='wkhandback'){wkHandMove(b.dataset.hid,null);return}
 if(a==='wklevel'){const l=b.dataset.level;wkLevel(l,b.closest('#sp-level')?'#sp-level [data-level="'+l+'"]':'#sp-level [data-level="site"]');return}
 if(a==='wkghostback'){wkLevel('site','#sp-level [data-level="site"]');return}
 if(a==='wkrange'){if(wkRangeIsOpen())wkRangeClose(true);else wkRangeOpen();return}
 if(a==='wkrangeback'){wkRUI.view='list';wkRangeDraw('pick');return}
 if(a==='wkrday'){if(b.getAttribute('aria-disabled')!=='true')wkCalDay(+b.dataset.day);return}
 if(a==='wkrhour'){const e=+b.dataset.e;wkRangeSet(e>=WK_END-WK_EPS?{k:'deadline'}:{k:'pick',end:e});return}
 if(a==='wkrangeall'){wkRangeSet({k:'deadline'});return}
 if(a==='wkho'){const i=+b.dataset.row;wkMove(()=>{wk.ho.has(i)?wk.ho.delete(i):wk.ho.add(i);wkUpdate()},null,true);return}
 if(a==='wkassume'){wk.assume=!wk.assume;wkMove(()=>{wkUpdate()});return}
 if(a==='wkmore'){wk.more=!wk.more;wkPlansDraw('[data-act="wkmore"]');return}
 if(a==='wkrules'){if(wk.open)wkCloseDetail(false,true);wkPlansClose(false);wkLClose(false);levelMove(()=>{view='dest';barKey='';render();scrollTo({top:0,behavior:'instant'})},'fade');return}
 if(a==='wkplan'){const row=b.dataset.row===undefined?null:+b.dataset.row;if(row!==null)wkGrow(row);
  levelMove(()=>{view='lanes';barKey='';render();if(row!==null){const r=root.querySelector('.sp-wkrow[data-shift="'+row+'"]');if(r)scrollTo({top:Math.max(0,Math.round(r.getBoundingClientRect().top+scrollY-wkClockH())),behavior:'instant'})}},'fade');return}
 if(a==='wkrdiscard'){wk.draft=null;wkRuleSaid='discarded';wkRuleUpdate(true);wkRuleBack();wkAnnounce('The draft is discarded.');return}
 if(a==='wkrsave'){wk.rule={...wk.draft};wk.draft=null;wk.friKey='';wkRuleSaid='saved';wkRuleUpdate();wkRuleBack();wkAnnounce('Saved for this plan. The weekend follows these values.');return}
},true);
on('change',e=>{const f=e.target.closest?.('[data-wkv]');if(!f||!wk||wk.sent)return;const k=f.dataset.wkv;
 let v=f.tagName==='SELECT'?(k==='saving'||f.value==='end'?f.value:Number(f.value)):f.valueAsNumber;
 if(f.tagName!=='SELECT'&&(!f.validity.valid||!Number.isFinite(v))){f.value=wk.V[k];return}
 if(wk.V[k]===v)return;
 const P=wkRun({...wk,V:{...wk.V,[k]:v}},wk.clock).P;wkAnnounce('Worked out again: '+wk1(P.hours)+' driver hours for checks and re-slot.');
 wkMove(()=>{wk.V[k]=v;wkUpdate()})});
/* Step 9: a move by hand, or putting it back. The block and whatever moves with it travel; the sheet stays open where it is,
   and the focus stays on the list */
function wkHandMove(id,i){if(!wk||wk.sent||!WK_MOVABLE.includes(id))return;const R=wkNow(),pc=wkPlanChoice(R,id),cur=wkHandOf(wk),back=i===null||i===pc;
 if(back&&cur[id]===undefined)return;
 /* Step 17: the proposed plans never change. Her first move on one makes her own plan from it, and the move is made there. */
 const was=R.P.byId[id]&&R.P.byId[id].parts.length?wkAt(WK_SH[R.P.byId[id].parts[0].i]):'after Monday 06:00',snap=wkSnap(),o=wkOwnPlan(),m=o.m,h={...m.hand};
 if(back)delete h[id];else h[id]=i;wkOrderAdd(m,id);const fold=back&&wkFoldable(m,{hand:h});
 /* Step 16: read the plan as it is after the move, which the move itself may not have drawn yet */
 const p=wkPlan(m.from,wk.V,wk.ans,{},h,m.rem,m.add).byId[id],at=p&&p.parts.length?wkAt(WK_SH[p.parts[0].i]):'after Monday 06:00',nm=id==='fwd'?'The forward checks':id==='back'?'The back-aisle checks':'Wave '+id[1],is=id[0]==='w'?' is':' are';
 wkAnnounceUndo(o.made?WK_JOB[id][0]+' moved{{ to '+wkAt(WK_SH[i])+'}}. This is your own plan now.'
   :fold?nm+is+' back{{ on '+at+'}}.'+wkFoldSay(m):nm+(h[id]!==undefined?is+' on '+at+', placed by you.':is+' back on '+at+', where the plan had '+(id[0]==='w'?'it.':'them.')),snap,nm+is+' back on '+was+'.',o.made?m.id:null);
 wkPopHold++;wkMove(()=>{m.hand=h;if(fold)wkFold(m);wkUpdate();const s=$('wkhand');if(s)s.focus({preventScroll:true})},wkPopShow)}
on('change',e=>{if(e.target.id!=='sp-wkhand'||!wk)return;const v=Number(e.target.value);if(Number.isFinite(v))wkHandMove(e.target.dataset.hid,v)});
on('change',e=>{if(e.target.id!=='sp-wkjump'||!wk)return;const t=Number(e.target.value);if(!Number.isFinite(t))return;const m=wkMoments().find(x=>Math.abs(x.t-t)<WK_EPS);wkGo(t,m?m.w:'')});
on('change',e=>{const f=e.target.closest?.('[data-wkr]');if(!f||!wk)return;const k=f.dataset.wkr,cur=wkRuleVals();
 let v=k==='reach'?f.value:f.valueAsNumber;if(k!=='reach'&&(!f.validity.valid||!Number.isFinite(v))){f.value=cur[k];return}
 const d={...cur,[k]:v};wk.draft=JSON.stringify(d)===JSON.stringify(wk.rule)?null:d;wkRuleSaid='';
 const keep=f.id;wkRuleUpdate();const n=$(keep.replace('sp-',''));if(n)n.focus({preventScroll:true});wkAnnounce(wk.draft?'Draft: the screens at Sat 22:04 follow it.':'Back to the values saved for this plan.')});
/* ---- In the page ---- */
/* Step 23: the Shift plan opens on the weekend plan, Grocery site, Friday to Monday; the other three cases are chosen in the remote */
let inited=false,entry=null,caseName='weekend';
const firstReserve=()=>Object.keys(zones).find(l=>zones[l]==='Reserve');
const CASES=[['parcel','Dispatch check past its deadline'],['route','Delayed robot pass'],['scale','60 aisles, 58 share one rule'],['weekend','Grocery site, Friday to Monday']];
/* Step 10: the sample case sits at the foot of the page's menu, above Demo scenario, with its look, only while the Shift plan is open */
const sideCase=document.createElement('div');sideCase.className='sp-sidecase';sideCase.hidden=true;
sideCase.innerHTML='<label for="sp-scenario">Sample case</label><select id="sp-scenario">'+CASES.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>';
sideCase.querySelector('select').value=caseName;
/* Step 19: in the demo remote, above Demo scenario */
{const f=document.getElementById('demo-pick');if(f)f.insertBefore(sideCase,f.querySelector('label[for=scenario]'))}
function sideCaseSync(){const on=!!(root&&root.isConnected&&!isRuleView());if(sideCase.hidden===on)sideCase.hidden=!on;const s=$('scenario');if(s&&s.value!==caseName)s.value=caseName;demoSync()}
function shell(){return '<div class="sp" id="sp-app">'
 +'<div class="sp-head"><div class="ttabs sp-pills" role="group" aria-label="Views of the shift plan"><button type="button" data-act="plan" data-view="lanes" aria-pressed="false">Plan</button><button type="button" data-act="overview" data-view="overview" aria-pressed="false">Shift overview</button><button type="button" data-act="map" data-view="map" aria-pressed="false">Warehouse map</button></div>'
 +'</div>'
 +'<p class="sp-livenote" id="sp-livenote" hidden>The shift plan keeps its own sample data and its own clock. It does not follow the simulator yet.</p>'
 +'<div class="pl-bar" id="sp-bar"><div id="sp-trail"></div><div id="sp-level"></div><div class="sp-right"><span class="meta">Site time</span><b id="sp-clock" class="sp-clock"></b><span id="sp-back"></span></div></div>'
 +'<div id="sp-stats"></div><div id="sp-strip"></div><div id="sp-drawer"></div><div id="sp-body"></div>'
 +'<div class="sp-foot"><p id="sp-notice" role="status"></p><div class="acts"><span class="meta">Simulated shift, local time</span></div></div></div>'}
/* The page draws the shell; the plan binds to it right after, and keeps its state between visits */
function mount(kitView){const el=document.getElementById('sp-app');if(!el||el===root)return;
 root=el;for(const [t,f,c] of handlers)root.addEventListener(t,f,c);
 $('scenario').onchange=()=>{caseName=$('scenario').value;reset()};
 linkObserver.disconnect();linkObserver.observe($('body'));barKey='';
 const fromMenu=entry;entry=null;
 if(!inited){inited=true;reset()}
 if(kitView==='rules'&&caseName==='weekend')view='dest';
 else if(kitView==='rules'&&!isRuleView()){ruleLevel='area';originLane=firstReserve();item=null;nodePositions={};editorOpen=false;graphReturn='lanes';view='shared';queue=null;msg=''}
 else if(kitView==='shiftplan'&&(isRuleView()||fromMenu==='shiftplan'))view='lanes';
 render()}
const pageView=kitView=>{queueMicrotask(()=>mount(kitView));return shell()};
VIEWS.shiftplan=()=>pageView('shiftplan');VIEWS.rules=()=>pageView('rules');
SITEV.add('shiftplan');SITEV.add('rules');
/* Step 19: the demo remote's controls for the plan sit outside it, so they get their own listeners: Back, Next, the moments
   and Restart do what they did in the bar and under the plan */
const demoBox=document.getElementById('demo');
if(demoBox){demoBox.addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(!b||b.disabled||!root||!root.isConnected)return;const a=b.dataset.act;
  if(a==='reset'){pause();reset();return}
  /* Step 20: Now and Back to now, as they were on the page */
  if(a==='now'&&caseName!=='weekend'){pause();proposed=false;msg='';seek(startAt);return}
  if(a==='mapNow'&&view==='map'){pause();mapMinute=null;eventMinute=null;render();centerMapEvent();return}
  /* Step 26: Play and Pause, the speed, and the two buttons of a stop for a decision */
  /* Play and Pause; P or Play while a fast one runs stops it. The running fast one pressed again stops; the other switches. */
  if(a==='wkplay'&&wk&&wk.sent&&caseName==='weekend'&&view==='lanes'){if(wkClk.on)wkPlayHalt('pause');else wkPlayStart('play');return}
  if((a==='wkff'||a==='wkfb')&&wk&&wk.sent&&caseName==='weekend'&&view==='lanes'){const md=a.slice(2);if(wkClk.on&&wkClk.mode===md)wkPlayHalt('pause');else wkPlayStart(md);return}
  if(a==='wkreview'){wkReview();return}
  /* Continue goes on as it ran: playing, or fast forward */
  if(a==='wkcont'){wkPlayStart(wkClk.stop&&wkClk.stop.mode||'play');return}
  if((a==='wkback'||a==='wknext')&&wk&&wk.sent&&caseName==='weekend'&&view==='lanes'){pause();const M=wkMoments(),t=wk.clock,m=a==='wknext'?M.find(x=>x.t>t+WK_EPS):[...M].reverse().find(x=>x.t<t-WK_EPS);if(m)wkGo(m.t,m.w)}});
 demoBox.addEventListener('click',e=>{if(e.target.closest('#sp-play')&&root&&root.isConnected&&caseName!=='weekend')playClick()});
 demoBox.addEventListener('input',e=>{if(e.target.id==='sp-time'&&root&&root.isConnected&&caseName!=='weekend')timeInput(e)});
 demoBox.addEventListener('input',e=>{if(e.target.id!=='sp-mapSlider'||!root||!root.isConnected||view!=='map')return;pause();mapSlide(Number(e.target.value))});
 /* The map's list of events: the map goes to the event's time and picks it, as its mark did */
 demoBox.addEventListener('change',e=>{if(e.target.id!=='sp-mapjump'||!root||!root.isConnected||view!=='map')return;const x=mapEv[Number(e.target.value)];e.target.value='';if(!x)return;pause();mapMinute=x.minute;eventMinute=x.minute;mapPick=x.key;render();centerMapEvent()});
 /* Step 26: the slider for the site time */
 demoBox.addEventListener('input',e=>{if(e.target.id==='sp-wkslide'&&wk&&wk.sent&&wkPlCan())wkSlideInput(+e.target.value)});
 /* The speed: a change takes effect at once, also while the clock runs */
 demoBox.addEventListener('change',e=>{if(e.target.id!=='sp-wkspeed')return;const v=+e.target.value;if(WK_SPEEDS.some(x=>x[0]===v))wkClk.speed=v;wkDemoRefresh()});
 demoBox.addEventListener('change',e=>{if(e.target.id==='sp-wkslide'&&wk&&wk.sent)wkSlideDone(+e.target.value)});
 demoBox.addEventListener('pointerdown',e=>{if(e.target.id==='sp-wkslide')wkClk.drag=true});
 addEventListener('pointerup',()=>{wkClk.drag=false},true);addEventListener('pointercancel',()=>{wkClk.drag=false},true);
 demoBox.addEventListener('change',e=>{if(e.target.id!=='sp-wkjump'||!wk||!wk.sent||!root||!root.isConnected)return;const t=Number(e.target.value);if(!Number.isFinite(t))return;const m=wkMoments().find(x=>Math.abs(x.t-t)<WK_EPS);wkGo(t,m?m.w:'')})}
/* The calendars in the page's menu sit outside the plan, so they get their own listener */
const calBox=document.getElementById('sp-cals');
if(calBox)calBox.addEventListener('click',e=>{const b=e.target.closest('button[data-cal]');if(!b||!root||!root.isConnected)return;pause();const k=b.dataset.cal;show[k]=!show[k];render()});
if(calBox)calBox.addEventListener('click',e=>{const b=e.target.closest('button[data-wkcal]');if(!b||!root||!root.isConnected||!wk)return;const k=b.dataset.wkcal;wkMove(()=>{wk.show[k]=!wk.show[k];wkCals();wkUpdate()})});
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||!root||!root.isConnected||!wk||!$('wkdetail')?.open||document.querySelector('dialog[open]:modal'))return;e.preventDefault();wkCloseDetail()});
/* Shift plan and Rules in the page's menu. While the plan is on screen they act inside it, as its own menu did,
   so that Rules folds the plan into the rule and Shift plan folds it back. Otherwise the page opens them. */
const kitNav=document.querySelector('.side .nav');
if(kitNav)kitNav.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b||!['shiftplan','rules'].includes(b.dataset.v))return;
 if(!root||!root.isConnected){entry=b.dataset.v;return}
 e.stopPropagation();pause();
 if(caseName==='weekend'&&(view==='lanes'||view==='dest')){const to=b.dataset.v==='rules'?'dest':'lanes';if(view!==to)levelMove(()=>{view=to;barKey='';render()},'fade');return}
 if(b.dataset.v==='rules'){if(!isRuleView())changeScope(true,firstReserve())}
 else if(isRuleView()){graphReturn='lanes';if(zones[originLane])area=zones[originLane];changeScope(false)}
 else if(view!=='lanes'){view='lanes';queue=null;render()}},true);
/* The menu's person follows the page: the site manager for the weekend, as it always was elsewhere */
const appEl=document.getElementById('app');if(appEl)new MutationObserver(()=>{if(wk)wkPersona();sideCaseSync()}).observe(appEl,{childList:true});
/* Escape closes the aisle while no dialog is open */
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||!root||!root.isConnected||view!=='lanes'||level!=='aisle'||document.querySelector('dialog[open]'))return;e.preventDefault();pause();goLevel('area')});
})();

