// ===================== Step 19: the demo remote (16 December) =====================
// The product's pages carry nothing that exists only to run the demo: Back, Next and the moments of the weekend's clock,
// Restart, the Sample case and Demo scenario pickers and the script of the replay live in one small floating panel, #demo
// in src/head.html. The shift plan fills its clock and its script and says what the page in view has (data-clock,
// data-restart, data-script on the panel, then demoLayout()). This file shows and hides it, moves it and keeps its place.
// Keys: D shows and hides it, N is Next and B is Back, also while it is hidden; none of them while the cursor is in a field
// or a list, while a sheet covers the page, or with Ctrl, Alt or Cmd held. Step 26: P is Play and Pause, under the same
// conditions, and R and F fast backward and fast forward; and the six keys work while the focus is on the slider for the site
// time or on the speed list, as letters do nothing there. It is open when the page first opens. Hidden, and
// its place, are kept for the tab in session storage where the browser allows it (a file address may refuse), else in memory.
(()=>{
 const d=document.getElementById("demo");if(!d)return;
 const head=document.getElementById("demo-head"),hide=document.getElementById("demo-hide"),hint=document.getElementById("demo-hint"),hintb=hint.querySelector("button");
 const cases=document.getElementById("demo-cases"),scr=document.getElementById("demo-scriptbtn");
 const KEY="shift-brief-demo",GAP=16;let mem={};
 const load=()=>{try{const v=JSON.parse(sessionStorage.getItem(KEY)||"null");if(v&&typeof v==="object")return v}catch(e){}return mem};
 const st=load();let shown=!st.hidden,pos=Number.isFinite(st.x)&&Number.isFinite(st.y)?{x:st.x,y:st.y}:null,drag=null,fade=0;
 const keep=()=>{mem={hidden:!shown,x:pos?pos.x:null,y:pos?pos.y:null};try{sessionStorage.setItem(KEY,JSON.stringify(mem))}catch(e){}};
 const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
 const vw=()=>document.documentElement.clientWidth||innerWidth,vh=()=>document.documentElement.clientHeight||innerHeight;
 // The bar at the foot of the window, where the page has one (the weekend plan): the remote rests above it
 const barTop=()=>{const b=document.getElementById("sp-wkcommit");if(!b||!b.getClientRects().length)return vh();const r=b.getBoundingClientRect();return r.top>vh()/2?r.top:vh()};
 // Its place: dragged, it stays where it was put, inside the window; otherwise at the lower right, above the bar. Step 26:
 // above the bar it is at most as tall as the room above the bar, and scrolls inside itself beyond that
 function place(){if(d.hidden)return;
  if(pos){d.style.maxHeight="";const w=d.offsetWidth,h=d.offsetHeight,x=Math.max(0,Math.min(pos.x,vw()-w)),y=Math.max(0,Math.min(pos.y,vh()-h));d.style.left=x+"px";d.style.top=y+"px";d.style.right="auto";d.style.bottom="auto"}
  else{const b=Math.max(GAP,vh()-barTop()+GAP);d.style.left=d.style.top="auto";d.style.right=GAP+"px";d.style.bottom=b+"px";d.style.maxHeight=Math.max(160,vh()-b-GAP)+"px"}}
 // What shows, by what the page in view has; the folds say whether they are open
 function layout(){cases.setAttribute("aria-expanded",d.classList.contains("dr-cases")?"true":"false");scr.setAttribute("aria-expanded",d.classList.contains("dr-scr")?"true":"false");place()}
 window.demoLayout=layout;
 function show(on){if(on===shown)return;shown=on;keep();clearTimeout(fade);hint.hidden=on;
  if(on){d.hidden=false;if(!reduced()){d.classList.add("dr-out");void d.offsetWidth}d.classList.remove("dr-out");layout();return}
  // Hidden with its own button: the focus goes to the line that brings it back, or to the page
  if(d.contains(document.activeElement))(hintb.getClientRects().length?hintb:document.getElementById("app")).focus({preventScroll:true});
  if(reduced()){d.hidden=true;return}d.classList.add("dr-out");fade=setTimeout(()=>{if(!shown)d.hidden=true},170)}
 hide.addEventListener("click",()=>show(false));
 hintb.addEventListener("click",()=>show(true));
 cases.addEventListener("click",()=>{d.classList.toggle("dr-cases");layout()});
 scr.addEventListener("click",()=>{d.classList.toggle("dr-scr");layout()});
 // Dragged by its head
 head.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest("button"))return;const r=d.getBoundingClientRect();
  drag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};head.setPointerCapture(e.pointerId);d.classList.add("dr-drag");e.preventDefault()});
 head.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;pos={x:e.clientX-drag.dx,y:e.clientY-drag.dy};place();pos={x:parseFloat(d.style.left),y:parseFloat(d.style.top)}});
 const drop=e=>{if(!drag||e.pointerId!==drag.id)return;drag=null;d.classList.remove("dr-drag");keep()};
 head.addEventListener("pointerup",drop);head.addEventListener("pointercancel",drop);
 addEventListener("resize",place);
 // The keys
 const field=t=>!!(t&&t.closest&&t.id!=="sp-wkslide"&&t.id!=="sp-wkspeed"&&t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role=listbox],[role=combobox],[role=textbox],[role=option],[role=slider]'));
 const vis=e=>{if(!e||!e.getClientRects().length)return false;const s=getComputedStyle(e);return s.visibility!=="hidden"&&s.display!=="none"};
 const sheet=()=>{let m=null;try{m=document.querySelector("dialog[open]:modal")}catch(e){}return !!m||[...document.querySelectorAll(".sheetbg,[aria-modal=true]")].some(vis)};
 document.addEventListener("keydown",e=>{if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;const k=(e.key||"").toLowerCase();
  if(!["d","n","b","p","r","f"].includes(k))return;if(field(e.target)||sheet())return;
  if(k==="d"){e.preventDefault();if(!e.repeat)show(!shown);return}
  if("prf".includes(k)&&e.repeat){e.preventDefault();return}
  const b=d.querySelector('[data-act="'+{n:"wknext",b:"wkback",p:"wkplay",r:"wkfb",f:"wkff"}[k]+'"]');if(b&&!b.disabled){e.preventDefault();b.click()}});
 // The page as it opens: open, unless it was hidden in this tab before
 hint.hidden=shown;if(!shown)d.hidden=true;layout();
 const app=document.getElementById("app");if(app)new MutationObserver(()=>requestAnimationFrame(place)).observe(app,{childList:true});
})();
