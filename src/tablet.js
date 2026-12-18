// Tablet mode: the class tab on <html>. ?tablet in the address: always on; ?desktop: always off. Otherwise on for a
// touch-first screen (pointer: coarse) 700 px or wider. A narrow window with a mouse stays in desktop mode, with the
// rail. It follows the window as it is resized or turned, with no reload, and keeps what is on screen. The styles are
// all in tablet.css, under .tab; the menu's are in menu.css.
const TAB_Q=/[?&]tablet(?:[=&]|$)/.test(location.search)?"on":/[?&]desktop(?:[=&]|$)/.test(location.search)?"off":null;
const TAB_COARSE=matchMedia("(pointer: coarse)");
function tabWanted(){if(TAB_Q)return TAB_Q==="on";return TAB_COARSE.matches&&innerWidth>=700}
// The menu, full or the rail (the class rail on <html>), in both modes. Below 1200 px wide the rail is the default, from
// 1200 the full menu. The button at the top of the menu changes it, and that choice wins and is kept: in the browser's
// storage where it can be used, otherwise for as long as the page is open. Below 1000 px there is no room for the full
// menu, so it is the rail; under 700 px in desktop mode the menu is the bar at the top of the phone layout.
const MENU_KEY="shift-brief-menu";let MENU_MEM=null;
function menuPref(){try{const v=localStorage.getItem(MENU_KEY);if(v==="rail"||v==="full")return v}catch(e){}return MENU_MEM}
function menuKeep(v){MENU_MEM=v;try{localStorage.setItem(MENU_KEY,v)}catch(e){}}
function railWanted(){const w=innerWidth;if(w<700&&!document.documentElement.classList.contains("tab"))return false;if(w<1000)return true;const p=menuPref();return p?p==="rail":w<1200}
function menuSync(){const h=document.documentElement,on=railWanted(),b=document.getElementById("railBtn");
 if(b){const lab=on?"Expand the menu":"Collapse the menu";b.setAttribute("aria-expanded",on?"false":"true");b.setAttribute("aria-label",lab);b.title=lab;b.hidden=innerWidth<1000}
 if(h.classList.contains("rail")===on)return false;h.classList.toggle("rail",on);menuFoot(on);navFade();return true}
function menuToggle(){menuKeep(document.documentElement.classList.contains("rail")?"full":"rail");if(menuSync()){tabRedraw();dispatchEvent(new Event("resize"))}navShowCurrent()}
// In the rail, the person's round picture is a button that opens a small panel with the name and the whole site (since
// step 19 the demo scenario is in the demo remote). It exists only while the menu is the rail.
function menuFoot(on){const foot=document.querySelector(".side-foot");if(!foot)return;let b=document.getElementById("tuser");
 if(on&&!b){foot.insertAdjacentHTML("beforebegin",`<button type="button" class="tuser" id="tuser" aria-expanded="false" aria-controls="${foot.id}" aria-label="Sam, inventory lead, early shift. Show the whole site"></button>`);
  b=document.getElementById("tuser");b.addEventListener("click",()=>tabPanel(b.getAttribute("aria-expanded")!=="true"))}
 if(!on&&b){tabPanel(false);b.remove()}}
function tabPanel(open,back){const b=document.getElementById("tuser"),foot=document.querySelector(".side-foot");if(!b||!foot)return;
 b.setAttribute("aria-expanded",open?"true":"false");foot.classList.toggle("open",open);if(!open&&back)b.focus()}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.querySelector(".side-foot.open")){e.preventDefault();e.stopImmediatePropagation();tabPanel(false,true)}},true);
document.addEventListener("pointerdown",e=>{if(document.querySelector(".side-foot.open")&&!e.target.closest(".side-foot,#tuser"))tabPanel(false)});
function tabSync(){const h=document.documentElement,on=tabWanted();let ch=false;if(h.classList.contains("tab")!==on){h.classList.toggle("tab",on);ch=true}
 if(menuSync())ch=true;return ch}
// What was laid out for the other mode is drawn again: the Site pages, whose lists and drawings are sized by script,
// as when the window crosses 760 or 1000 px.
function tabRedraw(){if(typeof render==="function"&&typeof SITEV!=="undefined"&&SITEV.has(S.view))render()}
// The list of pages scrolls between the name and the foot. The edge that has more fades out, and the item of the page
// shown is kept in view.
function navFade(){const n=document.querySelector(".nav");if(!n)return;const sc=n.scrollHeight>n.clientHeight+1;
 n.classList.toggle("ft",sc&&n.scrollTop>1);n.classList.toggle("fb",sc&&n.scrollTop+n.clientHeight<n.scrollHeight-1)}
function navShowCurrent(){const s=document.querySelector(".nav"),b=[...document.querySelectorAll('.nav button[aria-current]')].find(x=>x.getClientRects().length);
 if(!s||!b||s.scrollHeight<=s.clientHeight+1){navFade();return}const sr=s.getBoundingClientRect(),br=b.getBoundingClientRect(),m=48,off=br.top-sr.top+s.scrollTop;
 if(br.top<sr.top+m)s.scrollTop=off+br.height<=s.clientHeight-m?0:off-m;else if(br.bottom>sr.bottom-m)s.scrollTop=off+br.height-s.clientHeight+m;navFade()}
const TAB_NAV=document.querySelector(".nav");
if(TAB_NAV){new MutationObserver(navShowCurrent).observe(TAB_NAV,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-current","hidden"]});
 TAB_NAV.addEventListener("scroll",navFade,{passive:true})}
const RAIL_BTN=document.getElementById("railBtn");if(RAIL_BTN)RAIL_BTN.addEventListener("click",menuToggle);
addEventListener("resize",()=>{if(tabSync())tabRedraw();navShowCurrent()});
// A screen that turns from pointer to touch at the same size: redraw, then tell the drawings, as after a resize.
TAB_COARSE.addEventListener("change",()=>{if(tabSync()){tabRedraw();dispatchEvent(new Event("resize"))}});
tabSync();navShowCurrent();
