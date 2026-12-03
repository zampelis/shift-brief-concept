// ===================== Start-up. Joined last by build.py, so every part above is defined. =====================
Object.assign(VIEWS,{locations,racks,coverage,log:logbook});
["trends","ask","watch","planning","safety","counts","signal","floormap","steel"].forEach(v=>{if(typeof window[v]==="function")VIEWS[v]=window[v]});
// "Show the whole site": on by default, off with ?core in the address
const CORE=/[?&]core\b/.test(location.search);
// The pages that stay when the whole site is hidden: Today, the logbook (Findings and Trends) and the handheld
const SHIFTV=new Set(["log","trends"]);
function setWhole(on){S.whole=on;$("#navSite").hidden=!on;$("#whole").checked=on;if(!on&&SITEV.has(S.view)&&!SHIFTV.has(S.view))go("brief")}
$("#whole").addEventListener("change",e=>{setWhole(e.target.checked);say(e.target.checked?"Showing the whole site":"Showing the shift pages only")});
setWhole(!CORE);
// A new demo scenario is a new morning: tasks made on the site pages go too, like the ones made from findings
$("#scenario").addEventListener("change",()=>{S.log=S.log.filter(l=>!l.site);S.stasks=[];S.tn=0;S.hhAll=false});
let RZ=innerWidth;addEventListener("resize",()=>{const w=innerWidth,cross=t=>(RZ<=t)!==(w<=t);if(SITEV.has(S.view)&&(cross(760)||cross(1000)||Math.abs(w-RZ)>200)){RZ=w;render()}else RZ=w});
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.v)));
$("#scenario").addEventListener("change",e=>{S.sc=e.target.value;S.findings=base();S.log=S.log.filter(l=>!l.fresh);S.sel="F1";S.cell=null;S.task=null;S.pulsed=false;S.sc==="live"?startLive():stopLive();go(S.sc==="normal"||S.sc==="empty"||S.sc==="live"?"brief":"finding")});
if(LOCAL&&/[?&]live\b/.test(location.search)){$("#scenario").value="live";S.sc="live";startLive()}
render();
