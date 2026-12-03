// ===================== The site in 3D: one component, used on Signal, Racks, Floor and Rack movement =====================
// A canvas drawn by our own code: no library, no network request, and the page stays one file. A simple camera turns,
// tilts and zooms a parallel projection. Racks are drawn from far to near, so a nearer rack covers a farther one.
// Each page hands it a scene: its aisles, and how to colour floor cells, boxes, marks or steel. Nothing moves on its own.

// Invented dimensions, in metres, kept in one place
const DIM={bay:2.7,level:1.6,rack:1.1,aisle:3,zoneGap:14,rowMax:200,box:{w:2.3,h:1.28,d:.92,lift:.12}};
const V3_OPEN={yaw:-35,pitch:35}; // how the view opens: turned about 35 degrees, looking down at about 35
const V3_CLOSE=7;                 // from this many pixels a metre, every location is drawn
const V3_GROUND="#E5E9EF",V3_GROUND_EDGE="#BEC5D1"; // the floor each zone stands on, and its hairline edge
const V3_SITE=4;                  // below this many pixels a metre the view is at site scale, and its lines are lighter
const V3P={};                     // per page, for the visit: the camera and the zone chosen
Object.assign(S,{V3M:{}});        // per page, for the visit: "3d" or "plan", once a person has chosen. No browser storage.
const v3On=p=>(S.V3M[p]||(innerWidth>=900?"3d":"plan"))==="3d";
const NAVY="#0B1A48",VIOLET="#5631EA";
const v3RM=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const v3Cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const v3Wrap=d=>((d+540)%360)-180;
function v3Mix(a,b,t){const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return "#"+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,"0")).join("")}
// Three strengths of one colour, so that a box reads as a solid: the top lightest, the faces along the aisle, the ends darkest
const v3Sh=c=>[v3Mix(c,"#FFFFFF",.42),c,v3Mix(c,NAVY,.17)];

// ---------- the 3D and Plan switch, and the panel that holds the view ----------
function v3Set(p,m){S.V3M[p]=m;render();const b=$(`.v3seg button[data-m="${m}"]`);if(b)b.focus();say(m==="3d"?"Showing the site in 3D":"Showing the plan")}
function v3Switch(p){const on=v3On(p);return `<div class="seg v3seg" role="group" aria-label="How the site is drawn"><button data-m="3d" aria-pressed="${on}" onclick="v3Set('${p}','3d')">3D</button><button data-m="plan" aria-pressed="${!on}" onclick="v3Set('${p}','plan')">Plan</button></div>`}
// ---------- the workspace on the four pages with the model ----------
// One toolbar row: the 3D and Plan switch, the page's own controls, the zone, "Zoom to selection" and "View controls",
// with the key at its right. Then the model, or the plan, with the column that belongs to it on the right.
const V3CTL=[["left","Turn left"],["right","Turn right"],["up","Tilt up","Look down more steeply"],["down","Tilt down","Look across more"],["above","From above"],["reset","Reset view"]];
function v3Work(p,o){const on=v3On(p),st=V3P[p]||{},z=st.zone||null,zs=o.zones||[];
 const zsel=on&&zs.length>1?`<label class="wsf"><span>Zone</span><select id="v3Z" onchange="v3Zone(this.value||null)"><option value="">Whole site</option>${zs.map(id=>`<option value="${id}"${z===id?" selected":""}>Zone ${id}</option>`).join("")}</select></label>`:"";
 const fit=on?`<button class="btn sm" id="v3Fit" onclick="v3FitSel()">${o.chosen?"Zoom to selection":z?"Zoom to zone":"Whole site"}</button>`:"";
 return `<div class="ws${on?" m3":""}"><div class="wsbar">${v3Switch(p)}${o.ctl||""}${zsel}${fit}${on?v3Ctl():""}${on&&o.key?`<div class="wskey">${o.key}</div>`:""}</div>
  <div class="wsgrid"><div class="wsmain">${on?`<div class="v3host" id="v3host"></div>`:o.plan}</div><aside class="panel wscol" id="wscol" aria-label="${o.colLabel}">${o.col}</aside></div></div>${o.after||""}`}
// "View controls" opens inside the window on every page that has it: a panel that would run past the window's edge
// moves back in, when it opens, after a redraw and when the window changes size.
const VCFIT=new Set(["steel","racks","floormap","signal"]);
function vctlFit(){const d=document.getElementById("v3VC"),p=d&&d.querySelector(".vctlp");if(!p)return;p.style.left="";
 if(!d.open||!VCFIT.has(S.view))return;const r=p.getBoundingClientRect(),vw=document.documentElement.clientWidth,m=8;
 let dx=0;if(r.right>vw-m)dx=vw-m-r.right;if(r.left+dx<m)dx=m-r.left;if(dx)p.style.left=dx+"px"}
function vctlHook(){const d=document.getElementById("v3VC");if(d&&VCFIT.has(S.view)){d.addEventListener("toggle",vctlFit);vctlFit()}}
addEventListener("resize",vctlFit);
function v3Ctl(){return `<details class="vctl" id="v3VC"${S.V3VC?" open":""} ontoggle="S.V3VC=this.open"><summary class="btn sm">View controls</summary>
 <div class="vctlp panel" role="group" aria-label="View controls"><div class="vctlb">${V3CTL.map(([k,t,h])=>`<button class="btn sm" onclick="v3Cmd('${k}')"${h?` title="${h}"`:""}>${t}</button>`).join("")}</div>
 <p class="meta" style="margin:.55rem 0 0">Drag the view to turn and tilt it. Shift and drag, or two fingers, move it. The wheel or a pinch zooms once the view has focus: click it, or move to it with Tab. With the view focused, the arrow keys turn and tilt, plus and minus zoom, and Home resets it.</p></div></details>`}
// The label of the fit button follows what is chosen, without drawing the page again
function v3FitLabel(){const b=$("#v3Fit"),v=V3,st=v3St();if(!b||!v||!v.sc)return;const n=(v.sc.marked?v.sc.marked():[]).length;b.textContent=n?"Zoom to selection":st&&st.zone?"Zoom to zone":"Whole site"}
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const d=$("#v3VC");if(d&&d.open&&d.contains(document.activeElement)){d.open=false;d.querySelector("summary").focus()}});

// ---------- placing the aisles: zones side by side in rows, as the plan arranges them ----------
// Each aisle is a rack with a strip of floor in front of it. A floor cell is the strip in front of one bay.
function v3Place(list){const zs=[],P=DIM.rack+DIM.aisle;list.forEach(a=>{let z=zs.find(x=>x.id===a.zone);if(!z)zs.push(z={id:a.zone,aisles:[]});z.aisles.push(a)});
 let x=0,y=0,rowD=0,H=0;const A=[];
 zs.forEach(z=>{const w=Math.max(...z.aisles.map(a=>a.bays))*DIM.bay,d=z.aisles.length*P;if(x>0&&x+w>DIM.rowMax){x=0;y+=rowD+DIM.zoneGap;rowD=0}
  Object.assign(z,{x0:x,y0:y,x1:x+w,y1:y+d,h:0});
  z.aisles.forEach((a,k)=>{const nl=String(a.levels).length,y0=y+k*P;z.h=Math.max(z.h,nl*DIM.level);H=Math.max(H,z.h);
   A.push(Object.assign({},a,{i:A.length,x0:x,x1:x+a.bays*DIM.bay,y0,y1:y0+DIM.rack,f1:y0+P,nl,h:nl*DIM.level}))});
  x+=w+DIM.zoneGap;rowD=Math.max(rowD,d)});
 return {A,zs,by:new Map(A.map(a=>[a.id,a])),x1:Math.max(...zs.map(z=>z.x1)),y1:Math.max(...zs.map(z=>z.y1)),H}}

// ---------- the camera: turn (yaw), tilt (pitch), zoom (pixels a metre) and the point on the floor it looks at ----------
function v3Cam(c,w,h){const r=Math.PI/180,cy=Math.cos(c.yaw*r),sy=Math.sin(c.yaw*r),cp=Math.cos(c.pitch*r),sp=Math.sin(c.pitch*r),s=c.s;
 return {cy,sy,cp,sp,s,w,h,ax:s*cy,bx:-s*sy,ay:s*sy*sp,by:s*cy*sp,cz:-s*cp,ox:w/2-s*(c.tx*cy-c.ty*sy),oy:h/2-s*sp*(c.tx*sy+c.ty*cy)}}
const v3P=(C,x,y,z)=>[C.ax*x+C.bx*y+C.ox,C.ay*x+C.by*y+C.cz*z+C.oy];
function v3Floor(C,sx,sy){const d=C.s*C.s*C.sp,u=sx-C.ox,v=sy-C.oy;return [(C.by*u-C.bx*v)/d,(C.ax*v-C.ay*u)/d]}
// The camera that shows the whole site, or one zone, at the present turn and tilt
function v3Fit(L,c,w,h,zone){const zs=zone?L.zs.filter(q=>q.id===zone):L.zs,o=Object.assign({},c);if(!zs.length||!w)return o;
 const C0=v3Cam(Object.assign({},c,{s:1,tx:0,ty:0}),0,0);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
 zs.forEach(q=>[[q.x0,q.y0],[q.x1,q.y0],[q.x0,q.y1],[q.x1,q.y1]].forEach(([x,y])=>[0,q.h].forEach(z=>{const p=v3P(C0,x,y,z);x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])})));
 const m=w<500?14:30;o.s=Math.max(.3,Math.min((w-2*m)/Math.max(1,x1-x0),(h-2*m-10)/Math.max(1,y1-y0)));
 const f=v3Floor(C0,(x0+x1)/2,(y0+y1)/2+4/o.s);o.tx=f[0];o.ty=f[1];return o}

// ---------- the rectangles every face is made of, projected ----------
function rZ(C,x0,x1,y0,y1,z){const a=C.cz*z+C.oy;return [C.ax*x0+C.bx*y0+C.ox,C.ay*x0+C.by*y0+a,C.ax*x1+C.bx*y0+C.ox,C.ay*x1+C.by*y0+a,C.ax*x1+C.bx*y1+C.ox,C.ay*x1+C.by*y1+a,C.ax*x0+C.bx*y1+C.ox,C.ay*x0+C.by*y1+a]}
function rY(C,x0,x1,y,z0,z1){const bx=C.bx*y+C.ox,by=C.by*y+C.oy;return [C.ax*x0+bx,C.ay*x0+by+C.cz*z0,C.ax*x1+bx,C.ay*x1+by+C.cz*z0,C.ax*x1+bx,C.ay*x1+by+C.cz*z1,C.ax*x0+bx,C.ay*x0+by+C.cz*z1]}
function rX(C,x,y0,y1,z0,z1){const ax=C.ax*x+C.ox,ay=C.ay*x+C.oy;return [C.bx*y0+ax,C.by*y0+ay+C.cz*z0,C.bx*y1+ax,C.by*y1+ay+C.cz*z0,C.bx*y1+ax,C.by*y1+ay+C.cz*z1,C.bx*y0+ax,C.by*y0+ay+C.cz*z1]}
// Each outline returns to its first corner rather than closing the path: a path of thousands of closed outlines
// is many times slower to fill and stroke
function poly(c,p){c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.lineTo(p[0],p[1])}
// A shape lying flat on the floor: points given in metres around a centre
function rFlat(C,cx,cy,pts){const o=[];for(let i=0;i<pts.length;i+=2){const x=cx+pts[i],y=cy+pts[i+1];o.push(C.ax*x+C.bx*y+C.ox,C.ay*x+C.by*y+C.oy)}return o}

// ---------- choosing: the drawn shapes are kept in drawing order and walked from near to far ----------
const PK={id:[],o:[],n:[],p:[],bb:[]};
function pkReset(){PK.id.length=0;PK.o.length=0;PK.n.length=0;PK.p.length=0;PK.bb.length=0}
let PKOFF=false; // while the view is being dragged nothing is chosen, so no shapes are kept
function pkAdd(id,pts){if(PKOFF)return;PK.id.push(id);PK.o.push(PK.p.length);PK.n.push(pts.length>>1);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 for(let i=0;i<pts.length;i+=2){const x=pts[i],y=pts[i+1];PK.p.push(x,y);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}PK.bb.push(x0,y0,x1,y1)}
function inPoly(P,o,n,x,y){let s=0;for(let k=0;k<n;k++){const ax=P[o+2*k],ay=P[o+2*k+1],j=(k+1)%n,bx=P[o+2*j],by=P[o+2*j+1],c=(bx-ax)*(y-ay)-(by-ay)*(x-ax);
 if(Math.abs(c)<1e-9)continue;const g=c>0?1:-1;if(!s)s=g;else if(g!==s)return false}return true}
function pkAt(x,y){for(let i=PK.id.length-1;i>=0;i--){const b=i*4;if(x<PK.bb[b]||x>PK.bb[b+2]||y<PK.bb[b+1]||y>PK.bb[b+3])continue;if(inPoly(PK.p,PK.o[i],PK.n[i],x,y))return PK.id[i]}return null}
// What a drawn shape stands for. Kinds: a floor cell, a bay of a far rack, a location, a mark on the floor, a piece of steel.
const v3Ref=id=>{if(id==null)return null;const k=Math.floor(id/1e6),r=id%1e6,v=V3;if(!v||!v.L)return null;
 if(k===1){const a=v.L.A[Math.floor(r/100)];if(!a)return null;const b=r%100,st=v.sc.floor(a.id,b);return {kind:"floor",aisle:a.id,bay:b,id,q:`floor:${a.id}:${b}`,state:st,word:(v.sc.cellStyles[st]||{}).w}}
 if(k===2){const a=v.L.A[Math.floor(r/100)];if(!a)return null;const b=r%100,st=v.sc.worst(a.id)[b-1];return {kind:"bay",aisle:a.id,bay:b,id,q:`bay:${a.id}:${b}`,state:v.sc.names[st],word:v.sc.styles[st].w}}
 if(k===3)return v.sc&&v.sc.locRef?v.sc.locRef(r,id):null;if(k===4)return v.sc&&v.sc.markRef?v.sc.markRef(r,id):null;if(k===5)return v.sc&&v.sc.memRef?v.sc.memRef(r,id):null;return null};

// Does a drawn thing answer a query? An aisle id finds any part of that aisle.
const v3Is=(r,q)=>r.q===q||r.aisle===q&&(r.kind==="bay"||r.kind==="loc"||r.kind==="member");
// ---------- hatching for not known, made once for each colour and screen ----------
const HATCH=new Map();
function v3Hatch(c,bg,fg){const d=V3.dpr,k=bg+fg+d;let p=HATCH.get(k);if(p)return p;const n=Math.round(6*d),t=document.createElement("canvas");t.width=t.height=n;const g=t.getContext("2d");
 g.fillStyle=bg;g.fillRect(0,0,n,n);g.strokeStyle=fg;g.lineWidth=1.6*d;g.beginPath();g.moveTo(-n,n);g.lineTo(n,-n);g.moveTo(0,n);g.lineTo(n,0);g.moveTo(0,2*n);g.lineTo(2*n,0);g.stroke();
 p=c.createPattern(t,"repeat");if(p.setTransform)p.setTransform(new DOMMatrix([1/d,0,0,1/d,0,0]));HATCH.set(k,p);return p}
// A style: {f: fill colour, or h: hatch line colour on white; e: edge colour; ew: edge width; dash}
function v3Fill(c,s,i){c.fillStyle=s.h?v3Hatch(c,["#FFFFFF","#F3F4F7","#E6E8EE"][i],s.h):s.sh[i]}
function v3Edge(c,s,far){c.strokeStyle=s.e||"rgba(11,26,72,.42)";c.lineWidth=far?.6:(s.ew||.8);c.setLineDash(s.dash&&!far?s.dash:[])}
const v3Style=o=>Object.assign({sh:o.f?v3Sh(o.f):null},o);

// ---------- the component: one canvas for the scene, one above it for marks, pointing and focus ----------
let V3=null;
function v3Node(){if(V3)return V3;const node=document.createElement("div");node.className="v3stage";
 node.innerHTML=`<canvas class="v3base" aria-hidden="true"></canvas><canvas class="v3over" tabindex="0" role="img" aria-describedby="v3keys"></canvas><span class="sr" id="v3keys">With the view focused, the arrow keys turn and tilt it, plus and minus zoom, and Home resets it.</span><div class="panel peek v3card" hidden></div>
  <div class="v3zoom" role="group" aria-label="Zoom the view"><button type="button" data-c="out" aria-label="Zoom out" title="Zoom out"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg></button><button type="button" data-c="in" aria-label="Zoom in" title="Zoom in"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9"/></svg></button><button type="button" data-c="reset" aria-label="Reset view" title="Reset view"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 6.2A5 5 0 1 1 3 9.6"/><path d="M2.8 2.8v3.6h3.6"/></svg></button></div>`;
 node.querySelector(".v3zoom").addEventListener("click",e=>{const b=e.target.closest("button");if(b)v3Cmd(b.dataset.c)});
 V3={node,base:node.querySelector(".v3base"),over:node.querySelector(".v3over"),card:node.querySelector(".v3card"),w:0,h:0,dpr:1,sc:null,L:null,Lkey:null,C:null,raf:0,want:true,
  ptr:new Map(),drag:null,hover:null,anim:null,moving:false,wheelT:0,first:{},times:{first:{},last:0,dragMax:0,frames:0,full:0}};
 V3.ctx=V3.base.getContext("2d");V3.octx=V3.over.getContext("2d");v3Bind(V3);addEventListener("resize",()=>{if(V3.node.isConnected&&v3Size())v3Req(true)});return V3}
const v3St=()=>V3&&V3.sc?V3P[V3.sc.page]:null;
function v3Size(){const v=V3,r=v.over.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1),w=Math.round(r.width),h=Math.round(r.height);
 if(w===v.w&&h===v.h&&d===v.dpr)return false;v.w=w;v.h=h;if(d!==v.dpr)HATCH.clear();v.dpr=d;
 [v.base,v.over].forEach(c=>{c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d))});return true}
// A page calls this after it renders: the view moves into the page's placeholder and keeps its camera
function v3Mount(sc){const host=$("#v3host");if(!host)return;const v=v3Node(),moved=v.node.parentNode!==host;if(moved)host.appendChild(v.node);
 const samePage=v.sc&&v.sc.page===sc.page,same=samePage&&v.sc.key===sc.key;if(!same){v.hover=null;v3Card(null)}if(!samePage){v.L=null;v.Lkey=null}
 v.sc=sc;if(!V3P[sc.page])V3P[sc.page]={cam:null,zone:null};v.over.setAttribute("aria-label",sc.alt());
 const resized=v3Size();if(!samePage)v.first[sc.page]=performance.now();
 // the racks in front of a pin are drawn pale, so a new pin needs the model drawn again, not only the outlines
 const pq=sc.pinRef?((sc.pinRef()||{}).q||""):"",pinSame=pq===v.pinq;v.pinq=pq;
 // the quick way, when only the outlines change; before the first frame of a page there is no layout yet, so draw it,
 // and anything to bring into view is brought once it is drawn
 if(same&&!resized&&v.C&&v.L&&pinSame){v3Over();if(sc.bring){const b=sc.bring;sc.bring=null;v3BringIn(b)}return}v3Req(true)}
const v3BringIn=b=>b.frame?v3FrameOn([b]):v3Bring(b);
function v3Req(full){const v=V3;v.want=full;if(v.raf)return;v.raf=requestAnimationFrame(()=>{v.raf=0;v3Frame()})}
function v3Frame(){const v=V3,st=v3St();if(!st||!v.node.isConnected)return;
 if(v.anim){const a=v.anim,t=Math.min(1,(performance.now()-a.t0)/a.dur),e=1-Math.pow(1-t,3),c=a.a,b=a.b;
  st.cam={yaw:v3Wrap(c.yaw+a.dy*e),pitch:c.pitch+(b.pitch-c.pitch)*e,s:Math.exp(Math.log(c.s)+(Math.log(b.s)-Math.log(c.s))*e),tx:c.tx+(b.tx-c.tx)*e,ty:c.ty+(b.ty-c.ty)*e};
  if(t>=1){v.anim=null;st.cam=Object.assign({},b);v3Draw(true)}else{v3Draw(false);v3Req(false)}return}
 v3Draw(v.want&&!v.drag)}

// ---------- drawing ----------
function v3Draw(full){const v=V3,sc=v.sc,st=v3St();if(!sc||!st||!v.w)return;const t0=performance.now();
 if(!v.L||v.Lkey!==sc.key){v.L=v3Place(sc.aisles());v.Lkey=sc.key;if(sc.prep)sc.prep(v.L)}
 const L=v.L;if(!L.A.length)return;
 if(!st.cam){st.cam=v3Fit(L,Object.assign({s:1,tx:0,ty:0},V3_OPEN),v.w,v.h,st.zone)}
 v.smin=v3Fit(L,st.cam,v.w,v.h,null).s*.5;
 const c=v.ctx,C=v3Cam(st.cam,v.w,v.h);v.C=C;c.setTransform(v.dpr,0,0,v.dpr,0,0);c.clearRect(0,0,v.w,v.h);c.lineJoin="round";pkReset();
 const small=L.A.length<=16,moving=!full&&!small;PKOFF=moving;v.fine=!moving;
 // the ground: each zone stands on a pale, cool grey floor with a hairline edge,
 // and each rack has a short, soft shadow at its foot on the sides that face the viewer
 c.beginPath();L.zs.forEach(z=>poly(c,rZ(C,z.x0-3,z.x1+3,z.y0-3,z.y1+3,0)));c.fillStyle=V3_GROUND;c.fill();c.strokeStyle=V3_GROUND_EDGE;c.lineWidth=.75;c.setLineDash([]);c.stroke();
 v3Shadows(c,C,L);
 if(sc.floor)v3Cells(c,C,L,sc);
 if(sc.marks)v3Marks(c,C,L,sc);
 // the racks, far to near: by the side of the aisle the camera looks from, then along the aisle, then up the levels
 const ord=L.A.slice().sort((a,b)=>(C.cy>0?a.y0-b.y0:b.y0-a.y0)||(C.sy>0?a.x0-b.x0:b.x0-a.x0));
 let nBox=0;const pin=sc.pinRef?sc.pinRef():null,pa=pin&&L.by.get(pin.aisle),ghosts=[];let past=false,pb=null;
 if(pa){const sh=v3Shapes(C,pin);pb=[1e9,1e9,-1e9,-1e9];sh.forEach(p=>{for(let i=0;i<p.length;i+=2){pb[0]=Math.min(pb[0],p[i]);pb[2]=Math.max(pb[2],p[i]);pb[1]=Math.min(pb[1],p[i+1]);pb[3]=Math.max(pb[3],p[i+1])}})}
 if(sc.pale)v3Pale(c,C,ord.filter(a=>v3Seen(C,a)));
 ord.forEach(a=>{if(sc.pale||!v3Seen(C,a))return;
  if(pa){if(a===pa)past=true;else if(past&&a.zone===pa.zone&&v3Over4(C,a,pb)){ghosts.push(a);return}}
  if(sc.boxes){const near=small||(!moving&&(st.zone===a.zone||C.s>=V3_CLOSE));if(near){v3Rack(c,C,a,sc);nBox+=a.bays*a.nl}else v3Block(c,C,a,sc)}
  else if(sc.steel)v3Steel(c,C,a,sc,moving)});
 if(ghosts.length)v3Pale(c,C,ghosts);v.ghosts=ghosts.map(a=>a.id);
 v3Labels(c,C,L,sc);
 const dt=performance.now()-t0;v.times.last=dt;v.times.frames++;v.lod=moving?"far":"full";v.nBox=nBox;
 if(moving)v.times.dragMax=Math.max(v.times.dragMax,dt);else v.times.full=dt;
 if(v.first[sc.page]&&!moving){v.times.first[sc.page]=Math.round(performance.now()-v.first[sc.page]);v.times.firstDraw=dt;v.first[sc.page]=0}
 v3Over();if(sc.bring&&!moving){const b=sc.bring;sc.bring=null;v3BringIn(b)}}
// The shadow at the foot of a rack: two short bands on the floor, darker at the foot, on the long side and the end the
// viewer can see. Under the coloured cells of Signal and the marks of Floor, which lie on top of the floor.
function v3Shadows(c,C,L){const vis=L.A.filter(a=>v3Seen(C,a));if(!vis.length)return;const sy=C.cy>0?1:-1,sx=C.sy>0?1:-1;
 [[0,.35,.11],[.35,.9,.05]].forEach(([d0,d1,al])=>{c.beginPath();vis.forEach(a=>{const fy=sy>0?a.y1:a.y0,ex=sx>0?a.x1:a.x0;
  poly(c,rZ(C,a.x0,a.x1,Math.min(fy+sy*d0,fy+sy*d1),Math.max(fy+sy*d0,fy+sy*d1),0));
  poly(c,rZ(C,Math.min(ex+sx*d0,ex+sx*d1),Math.max(ex+sx*d0,ex+sx*d1),a.y0,a.y1,0))});c.fillStyle=`rgba(11,26,72,${al})`;c.fill()})}
// Does this rack cover part of a box on the screen?
function v3Over4(C,a,b){const xs=[C.ax*a.x0,C.ax*a.x1],ys=[C.bx*a.y0,C.bx*a.y1],X0=C.ox+Math.min(...xs)+Math.min(...ys),X1=C.ox+Math.max(...xs)+Math.max(...ys);
 const u=[C.ay*a.x0,C.ay*a.x1],w=[C.by*a.y0,C.by*a.y1],Y0=C.oy+Math.min(...u)+Math.min(...w)+C.cz*a.h,Y1=C.oy+Math.max(...u)+Math.max(...w);return X1>b[0]&&X0<b[2]&&Y1>b[1]&&Y0<b[3]}
// Is any of this aisle, with its strip of floor, on the canvas?
function v3Seen(C,a){const xs=[C.ax*a.x0,C.ax*a.x1],ys=[C.bx*a.y0,C.bx*a.f1],X0=C.ox+Math.min(...xs)+Math.min(...ys),X1=C.ox+Math.max(...xs)+Math.max(...ys);
 const u=[C.ay*a.x0,C.ay*a.x1],w=[C.by*a.y0,C.by*a.f1],Y0=C.oy+Math.min(...u)+Math.min(...w)+C.cz*a.h,Y1=C.oy+Math.max(...u)+Math.max(...w);
 return X1>=-4&&X0<=C.w+4&&Y1>=-4&&Y0<=C.h+4}

// The racks drawn pale, as context: a veil the floor shows through. All the racks are drawn together, each face once,
// so that racks one behind another do not darken the floor further.
function v3Pale(c,C,as){if(!as.length)return;const fy=a=>C.cy>0?a.y1:a.y0,ex=a=>C.sy>0?a.x1:a.x0;
 [[a=>rZ(C,a.x0,a.x1,a.y0,a.y1,a.h),.05],[a=>rY(C,a.x0,a.x1,fy(a),0,a.h),.075],[a=>rX(C,ex(a),a.y0,a.y1,0,a.h),.11]].forEach(([f,al])=>{c.beginPath();as.forEach(a=>poly(c,f(a)));c.fillStyle=`rgba(11,26,72,${al})`;c.fill()});
 const site=C.s<V3_SITE;
 c.beginPath();as.forEach(a=>{for(let l=1;l<a.nl;l++){const p=rY(C,a.x0,a.x1,fy(a),l*DIM.level,l*DIM.level);c.moveTo(p[0],p[1]);c.lineTo(p[2],p[3])}});c.strokeStyle=site?"rgba(11,26,72,.08)":"rgba(11,26,72,.12)";c.lineWidth=.6;c.setLineDash([]);c.stroke();
 c.beginPath();as.forEach(a=>{poly(c,rZ(C,a.x0,a.x1,a.y0,a.y1,a.h));poly(c,rY(C,a.x0,a.x1,fy(a),0,a.h));poly(c,rX(C,ex(a),a.y0,a.y1,0,a.h))});c.strokeStyle=site?"rgba(11,26,72,.2)":"rgba(11,26,72,.3)";c.lineWidth=site?.6:.75;c.stroke()}

// The floor in front of each bay, coloured by the page's state for that cell
function v3Cells(c,C,L,sc){const S3=sc.cellStyles,groups={},runs={},bw=DIM.bay,cellPx=C.s*bw;
 L.A.forEach(a=>{const y0=a.y1,y1=a.f1;let r=null;for(let b=1;b<=a.bays;b++){const k=sc.floor(a.id,b);if(k==null){r=null;continue}const x0=a.x0+(b-1)*bw;
  (groups[k]||(groups[k]=[])).push([a,b]);if(r&&r.k===k)r.b1=b;else (runs[k]||(runs[k]=[])).push(r={a,k,b0:b,b1:b});if(!PKOFF)pkAdd(1e6+a.i*100+b,rZ(C,x0,x0+bw,y0,y1,0))}});
 Object.keys(groups).forEach(k=>{const s=S3[k];c.beginPath();runs[k].forEach(r=>poly(c,rZ(C,r.a.x0+(r.b0-1)*bw,r.a.x0+r.b1*bw,r.a.y1,r.a.f1,0)));v3Fill(c,s,1);c.fill();
  if(s.half){c.beginPath();groups[k].forEach(([a,b])=>{const x0=a.x0+(b-1)*bw;poly(c,rZ(C,x0,x0+bw,a.y1,a.y1+DIM.aisle/2,0))});c.fillStyle=s.half;c.fill()}
  if(s.bar&&cellPx>=9){c.beginPath();groups[k].forEach(([a,b])=>{const x0=a.x0+(b-1)*bw,m=a.y1+DIM.aisle/2;poly(c,rZ(C,x0+.45,x0+bw-.45,m-.2,m+.2,0))});c.fillStyle=s.bar;c.fill()}});
 if(cellPx>=5&&V3.fine){c.beginPath();L.A.forEach(a=>{for(let b=0;b<=a.bays;b++){const x=a.x0+b*bw,p=v3P(C,x,a.y1,0),q=v3P(C,x,a.f1,0);c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1])}
  const p=rZ(C,a.x0,a.x1,a.y1,a.f1,0);c.moveTo(p[0],p[1]);c.lineTo(p[2],p[3]);c.moveTo(p[4],p[5]);c.lineTo(p[6],p[7])});c.strokeStyle="rgba(255,255,255,.95)";c.lineWidth=cellPx>=14?1.2:.8;c.setLineDash([]);c.stroke()}}

// Marks lying flat on the floor, each in its own shape: filled, hollow or dashed by its state
const V3SHAPE={wet:n=>{const o=[];for(let i=0;i<16;i++){const t=i/16*Math.PI*2;o.push(Math.cos(t),Math.sin(t))}return o},leak:()=>[-1,-.82,1,-.82,0,1],slip:()=>[0,-1.05,1.05,0,0,1.05,-1.05,0]};
const v3MarkR=C=>Math.max(1.05,7.5/C.s/Math.max(.55,C.sp));
const v3MarkAt=(a,m,r)=>{const bw=DIM.bay,cy=(a.y1+a.f1)/2;return r>bw*.62?[[a.x0+(Math.min(...m.bays)-1+(m.bays.length)/2)*bw,cy]]:m.bays.map(b=>[a.x0+(b-.5)*bw,cy])};
function v3Marks(c,C,L,sc){const ms=sc.marks(),r=v3MarkR(C);
 ms.forEach((m,j)=>{const a=L.by.get(m.aisle);if(!a)return;const st=sc.markStyle(m),shape=V3SHAPE[m.kind]();
  v3MarkAt(a,m,r).forEach(([cx,cy])=>{const pts=[];for(let i=0;i<shape.length;i+=2)pts.push(shape[i]*r,shape[i+1]*r);const p=rFlat(C,cx,cy,pts);
   c.beginPath();poly(c,p);c.fillStyle=st.f;c.fill();c.strokeStyle=st.e;c.lineWidth=st.ew;c.setLineDash(st.dash||[]);c.stroke();c.setLineDash([]);pkAdd(4e6+j,p)})})}

// A far rack: one block, its side divided into bay columns that carry the worst state in each bay
function v3Block(c,C,a,sc){const bw=DIM.bay,fy=C.cy>0?a.y1:a.y0,eb=C.sy>0?a.bays:1,ex=C.sy>0?a.x1:a.x0,W=sc.worst(a.id),STY=sc.styles;
 const en=rX(C,ex,a.y0,a.y1,0,a.h);c.beginPath();poly(c,en);v3Fill(c,STY[W[eb-1]],2);c.fill();pkAdd(2e6+a.i*100+eb,en);
 // bays in a row with the same state are drawn as one stretch
 const runs=[];for(let b=0;b<a.bays;){let e=b;while(e+1<a.bays&&W[e+1]===W[b])e++;runs.push([b,e,W[b]]);b=e+1}
 [...new Set(W)].forEach(k=>{const s=STY[k];c.beginPath();runs.forEach(([b,e,kk])=>{if(kk===k)poly(c,rZ(C,a.x0+b*bw,a.x0+(e+1)*bw,a.y0,a.y1,a.h))});v3Fill(c,s,0);c.fill();
  c.beginPath();runs.forEach(([b,e,kk])=>{if(kk===k)poly(c,rY(C,a.x0+b*bw,a.x0+(e+1)*bw,fy,0,a.h))});v3Fill(c,s,1);c.fill()});
 if(!PKOFF)for(let b=0;b<a.bays;b++){const x0=a.x0+b*bw;pkAdd(2e6+a.i*100+b+1,rZ(C,x0,x0+bw,a.y0,a.y1,a.h));pkAdd(2e6+a.i*100+b+1,rY(C,x0,x0+bw,fy,0,a.h))}
 if(C.s*bw>=5&&V3.fine){c.beginPath();for(let b=1;b<a.bays;b++){const x=a.x0+b*bw,p=rY(C,x,x,fy,0,a.h),q=rZ(C,x,x,a.y0,a.y1,a.h);c.moveTo(p[0],p[1]);c.lineTo(p[6],p[7]);c.moveTo(q[0],q[1]);c.lineTo(q[6],q[7])}c.strokeStyle="rgba(255,255,255,.75)";c.lineWidth=.7;c.setLineDash([]);c.stroke()}
 // the outline: light at site scale, so that the states are what the eye finds first
 const thin=C.s*DIM.rack*C.sp<5,site=C.s<V3_SITE;c.beginPath();poly(c,rZ(C,a.x0,a.x1,a.y0,a.y1,a.h));poly(c,rY(C,a.x0,a.x1,fy,0,a.h));poly(c,en);
 c.strokeStyle=thin?"rgba(11,26,72,.13)":site?"rgba(11,26,72,.28)":"rgba(11,26,72,.5)";c.lineWidth=thin?.5:site?.6:.8;c.setLineDash([]);c.stroke()}

// A near rack: every location a box, open when empty. Ends first, level by level, then tops, the frame, then the faces along the aisle.
function v3Rack(c,C,a,sc){const B=DIM.box,bw=DIM.bay,lv=DIM.level,gx=(bw-B.w)/2,yb=a.y0+(DIM.rack-B.d)/2,yf=yb+B.d,fy=C.cy>0?yf:yb,plusX=C.sy>0,STY=sc.styles,K=sc.codes(a.id),nl=a.nl,open=sc.open;
 const id=(b,l)=>3e6+sc.locIndex(a.id,b,l),ks=[...new Set(K)].filter(k=>k!==open),X0=b=>a.x0+(b-1)*bw+gx,Z0=l=>l*lv+B.lift;
 for(let l=0;l<nl;l++)ks.forEach(k=>{let any=false;c.beginPath();for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]===k){any=true;poly(c,rX(C,plusX?X0(b)+B.w:X0(b),yb,yf,Z0(l),Z0(l)+B.h))}if(any){const s=STY[k];v3Fill(c,s,2);c.fill();v3Edge(c,s);c.stroke()}});
 ks.forEach(k=>{let any=false;c.beginPath();for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]===k){any=true;poly(c,rZ(C,X0(b),X0(b)+B.w,yb,yf,Z0(l)+B.h))}if(any){const s=STY[k];v3Fill(c,s,0);c.fill();v3Edge(c,s);c.stroke()}});
 // the frame: a beam under each level and an upright between bays, on the face along the aisle
 const ff=C.cy>0?a.y1:a.y0;c.beginPath();for(let l=0;l<=nl;l++){const p=rY(C,a.x0,a.x1,ff,l*lv,l*lv);c.moveTo(p[0],p[1]);c.lineTo(p[2],p[3])}
 for(let b=0;b<=a.bays;b++){const x=a.x0+b*bw,p=rY(C,x,x,ff,0,a.h);c.moveTo(p[0],p[1]);c.lineTo(p[6],p[7])}c.strokeStyle="rgba(11,26,72,.45)";c.lineWidth=.8;c.setLineDash([]);c.stroke();
 const glyph=C.s*B.h*C.cp>=9;
 ks.forEach(k=>{const s=STY[k];let any=false;c.beginPath();for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]===k){any=true;poly(c,rY(C,X0(b),X0(b)+B.w,fy,Z0(l),Z0(l)+B.h))}
  if(!any)return;v3Fill(c,s,1);c.fill();v3Edge(c,s);c.stroke();
  if(s.glyph&&glyph){c.beginPath();for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]===k){const x=X0(b)+B.w/2,z=Z0(l)+B.h/2,g=B.h*.3;poly(c,rY(C,x-g*1.1,x+g*1.1,fy,z-g,z-g).slice(0,4).concat(v3P(C,x,fy,z+g)))}c.fillStyle="#FFFFFF";c.fill()}});
 c.setLineDash([]);
 // what can be chosen, kept in the order drawn: ends, tops, then the faces along the aisle and the openings of empty locations
 for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]!==open)pkAdd(id(b,l),rX(C,plusX?X0(b)+B.w:X0(b),yb,yf,Z0(l),Z0(l)+B.h));
 for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)if(K[(b-1)*nl+l]!==open)pkAdd(id(b,l),rZ(C,X0(b),X0(b)+B.w,yb,yf,Z0(l)+B.h));
 for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++)pkAdd(id(b,l),rY(C,X0(b),X0(b)+B.w,fy,Z0(l),Z0(l)+B.h))}

// Zone names lie by each zone, aisle names stand at the end of each aisle. Upright on the screen, whatever the turn.
function v3Labels(c,C,L,sc){c.textBaseline="middle";c.lineJoin="round";const taken=[],narrow=C.w<600;
 // a label is left out where it would cover one already drawn
 const tx=(t,x,y,al,size,w)=>{c.font=`${w||600} ${size}px ShiftInter,Inter,system-ui,sans-serif`;const tw=c.measureText(t).width,x0=al==="left"?x:al==="right"?x-tw:x-tw/2,b=[x0-2,y-size/2-1,x0+tw+2,y+size/2+1];
  if(taken.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))return;taken.push(b);c.textAlign=al;c.lineWidth=3.2;c.strokeStyle="rgba(255,255,255,.92)";c.strokeText(t,x,y);c.fillStyle=NAVY;c.fillText(t,x,y)};
 if(L.zs.length>1)L.zs.forEach(z=>{const p=v3P(C,(z.x0+z.x1)/2,z.y0-4,0),q=v3P(C,(z.x0+z.x1)/2,z.y0-4,z.h);tx("Zone "+z.id,p[0],Math.min(p[1],q[1])-2,"center",narrow?11:13,700)});
 L.zs.forEach(z=>{const as=L.A.filter(a=>a.zone===z.id);if(!as.length)return;
  const end=a=>{const near=C.sy<=0,x=near?a.x0:a.x1,p=v3P(C,x,(a.y0+a.f1)/2,0),q=v3P(C,near?a.x1:a.x0,(a.y0+a.f1)/2,0);return [p,p[0]<=q[0]]};
  const e0=end(as[0])[0],e1=as[1]?end(as[1])[0]:null,gap=e1?Math.hypot(e1[0]-e0[0],e1[1]-e0[1]):99,every=Math.max(1,Math.ceil(13/Math.max(.1,gap)));
  if(every>1&&!(every<=3&&(v3St()||{}).zone===z.id))return;
  as.forEach((a,k)=>{if(k%every)return;const [p,left]=end(a);tx(a.id,p[0]+(left?-5:5),p[1],left?"right":"left",11,600)})})}

// ---------- the layer above: what is marked, what is pointed at ----------
function v3Over(){const v=V3,c=v.octx,C=v.C;if(!c)return;c.setTransform(v.dpr,0,0,v.dpr,0,0);c.clearRect(0,0,v.w,v.h);if(!C||!v.sc||!v.L)return;
 const ms=v.sc.marked?v.sc.marked():[];ms.filter(m=>!m.pin).forEach(m=>v3Outline(c,C,m,VIOLET,2.6,true));
 const h=v.hover!=null?v3Ref(v.hover):null;if(h)v3Outline(c,C,h,NAVY,2,false);
 v.pins=[];ms.filter(m=>m.pin).forEach(m=>v3Pin(c,C,m));v3FitLabel()}
// A pinned thing is drawn last: a violet outline, solid where it can be seen and dashed where a nearer rack hides it,
// and a small plate with its code above it
function v3Pin(c,C,r){const sh=v3Shapes(C,r);if(!sh.length)return;
 const mine=x=>x&&x.aisle===r.aisle&&(r.kind==="bay"?x.bay===r.bay:x.q===r.q);
 const seen=sh.some(p=>{let x=0,y=0;const n=p.length/2;for(let i=0;i<p.length;i+=2){x+=p[i];y+=p[i+1]}return mine(v3Ref(pkAt(x/n,y/n)))});r.seen=seen;
 c.beginPath();sh.forEach(p=>poly(c,p));c.fillStyle="rgba(86,49,234,.16)";c.fill();
 c.setLineDash(seen?[]:[5,4]);c.lineWidth=5;c.strokeStyle="rgba(255,255,255,.92)";c.stroke();c.lineWidth=2.6;c.strokeStyle=VIOLET;c.stroke();c.setLineDash([]);
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;sh.forEach(p=>{for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}});
 const t=r.plate||r.q;c.font="600 12px ShiftInter,Inter,system-ui,sans-serif";const tw=c.measureText(t).width,w=tw+16,h=22,cx=(x0+x1)/2,W=V3.w,H=V3.h;
 let up=y0-h-9>=4,bx=v3Cl(cx-w/2,4,W-w-4),by=up?y0-h-9:Math.min(H-h-4,y1+9);
 c.beginPath();c.moveTo(bx+4,by);c.arcTo(bx+w,by,bx+w,by+h,4);c.arcTo(bx+w,by+h,bx,by+h,4);c.arcTo(bx,by+h,bx,by,4);c.arcTo(bx,by,bx+w,by,4);c.closePath();
 c.fillStyle="#FFFFFF";c.fill();c.lineWidth=1.6;c.strokeStyle=VIOLET;c.stroke();
 const px=v3Cl(cx,bx+8,bx+w-8);c.beginPath();if(up){c.moveTo(px-5,by+h);c.lineTo(px+5,by+h);c.lineTo(px,by+h+6)}else{c.moveTo(px-5,by);c.lineTo(px+5,by);c.lineTo(px,by-6)}c.closePath();c.fillStyle=VIOLET;c.fill();
 c.fillStyle=NAVY;c.textAlign="center";c.textBaseline="middle";c.fillText(t,bx+w/2,by+h/2+.5);
 V3.pins.push({q:r.q,plate:t,seen,shape:[x0,y0,x1,y1].map(Math.round),box:[Math.min(x0,bx),Math.min(y0,by),Math.max(x1,bx+w),Math.max(y1,by+h)].map(Math.round)})}
// Where something is on the site, in metres: the box around it
function v3BoxOf(r){const v=V3,a=r&&v.L&&v.L.by.get(r.aisle);if(!a)return null;const bw=DIM.bay,lv=DIM.level;
 if(r.kind==="floor"){const b0=r.b0||r.bay,b1=r.b1||r.bay;return [a.x0+(b0-1)*bw,a.x0+b1*bw,a.y1,a.f1,0,0]}
 if(r.kind==="mark")return [a.x0+(Math.min(...r.bays)-1)*bw,a.x0+Math.max(...r.bays)*bw,a.y1,a.f1,0,0];
 if(r.kind==="bay")return [a.x0+(r.bay-1)*bw,a.x0+r.bay*bw,a.y0,a.y1,0,a.h];
 if(r.kind==="loc")return [a.x0+(r.bay-1)*bw,a.x0+r.bay*bw,a.y0,a.y1,r.li*lv,(r.li+1)*lv];
 if(r.kind==="member")return r.up?[a.x0+r.k*bw-.3,a.x0+r.k*bw+.3,a.y0,a.y1,0,a.h]:[a.x0+(r.bay-1)*bw,a.x0+r.bay*bw,a.y0,a.y1,r.li*lv,r.li*lv+.3];
 return [a.x0,a.x1,a.y0,a.y1,0,a.h]}
// Frame things with room around them: a few bays either side and the whole height of the rack, clear of the buttons on the model
function v3FrameOn(refs,minS){const v=V3,st=v3St();if(!v||!st||!v.C||!v.L)return;let B=null;
 refs.forEach(r=>{const b=v3BoxOf(r);if(!b)return;const a=v.L.by.get(r.aisle);b[4]=0;b[5]=Math.max(b[5],a.h);B=B?[Math.min(B[0],b[0]),Math.max(B[1],b[1]),Math.min(B[2],b[2]),Math.max(B[3],b[3]),0,Math.max(B[5],b[5])]:b});
 if(!B)return;const rx=Math.max(7,(B[1]-B[0])*.25),ry=Math.max(4,(B[3]-B[2])*.25);B[0]-=rx;B[1]+=rx;B[2]-=ry;B[3]+=ry;
 const cam=Object.assign({},v.anim?v.anim.b:st.cam),C0=v3Cam(Object.assign({},cam,{s:1,tx:0,ty:0}),0,0);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
 for(const x of [B[0],B[1]])for(const y of [B[2],B[3]])for(const z of [B[4],B[5]]){const p=v3P(C0,x,y,z);x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}
 cam.s=v3Cl(Math.min((v.w-80)/Math.max(1,x1-x0),(v.h-130)/Math.max(1,y1-y0)),Math.max(minS||0,v.smin||.3),40);
 const f=v3Floor(C0,(x0+x1)/2,(y0+y1)/2+16/cam.s);cam.tx=f[0];cam.ty=f[1];v3Go(cam)}
function v3FitSel(){const v=V3,st=v3St();if(!v||!st||!v.L||!v.C)return;const ms=v.sc&&v.sc.marked?v.sc.marked():[];
 if(!ms.length){v3Zone(st.zone||null);return}v3FrameOn(ms);say("Zoomed to what is chosen")}
function v3Shapes(C,r){const v=V3,L=v.L,a=r&&L&&L.by.get(r.aisle);if(!a)return [];const bw=DIM.bay,fy=C.cy>0?a.y1:a.y0,ex=C.sy>0?a.x1:a.x0;
 if(r.kind==="floor"){const b0=r.b0||r.bay,b1=r.b1||r.bay;return [rZ(C,a.x0+(b0-1)*bw,a.x0+b1*bw,a.y1,a.f1,0)]}
 if(r.kind==="bay"){const x0=a.x0+(r.bay-1)*bw;return [rZ(C,x0,x0+bw,a.y0,a.y1,a.h),rY(C,x0,x0+bw,fy,0,a.h)]}
 if(r.kind==="aisle")return [rZ(C,a.x0,a.x1,a.y0,a.y1,a.h),rY(C,a.x0,a.x1,fy,0,a.h),rX(C,ex,a.y0,a.y1,0,a.h)];
 if(r.kind==="loc"){const B=DIM.box,x0=a.x0+(r.bay-1)*bw+(bw-B.w)/2,yb=a.y0+(DIM.rack-B.d)/2,yf=yb+B.d,z0=r.li*DIM.level+B.lift,fb=C.cy>0?yf:yb;
  return [rZ(C,x0,x0+B.w,yb,yf,z0+B.h),rY(C,x0,x0+B.w,fb,z0,z0+B.h),rX(C,C.sy>0?x0+B.w:x0,yb,yf,z0,z0+B.h)]}
 if(r.kind==="mark"){const rr=v3MarkR(C),ring=V3SHAPE.wet().map(x=>x*rr*1.45);return v3MarkAt(a,r,rr).map(([cx,cy])=>rFlat(C,cx,cy,ring))}
 if(r.kind==="member"&&v.sc.memShapes)return v.sc.memShapes(C,a,r);return []}
function v3Outline(c,C,r,col,w,fill){const sh=v3Shapes(C,r);if(!sh.length)return;c.beginPath();sh.forEach(p=>poly(c,p));if(fill){c.fillStyle="rgba(86,49,234,.14)";c.fill()}
 c.lineWidth=w+2.4;c.strokeStyle="rgba(255,255,255,.9)";c.stroke();c.lineWidth=w;c.strokeStyle=col;c.stroke()}
// Bring something into view: move to it if it is off the canvas, and come closer if it is too small to see
function v3Bring(r){const v=V3,st=v3St();if(!v||!v.C||!v.L||!st||!r)return;const sh=v3Shapes(v.C,r);if(!sh.length)return;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 sh.forEach(p=>{for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}});
 const m=24,inside=x0>=m&&x1<=v.w-m&&y0>=m&&y1<=v.h-m,big=Math.max(x1-x0,y1-y0)>=36;if(inside&&big)return;
 const cam=Object.assign({},st.cam),f=v3Floor(v.C,(x0+x1)/2,(y0+y1)/2);cam.tx=f[0];cam.ty=f[1];
 const size=Math.max(x1-x0,y1-y0);if(size<90)cam.s=v3Cl(cam.s*Math.min(4,90/Math.max(1,size)),v.smin||.3,60);v3Go(cam)}

// ---------- the card for what is pointed at: the same card the flat view shows, with the state as a word ----------
function v3Card(r,at){const v=V3;if(!v)return;const k=v.card;if(!r||!v.sc||!v.sc.card){k.hidden=true;return}k.innerHTML=v.sc.card(r);k.hidden=false;
 const W=v.w,H=v.h,cw=k.offsetWidth,ch=k.offsetHeight;let x=at[0]+14,y=at[1]+14;if(x+cw>W-4)x=at[0]-cw-14;if(y+ch>H-4)y=at[1]-ch-14;k.style.left=Math.max(4,x)+"px";k.style.top=Math.max(4,y)+"px"}
function v3Hover(p){const v=V3;if(!v.C)return;const id=pkAt(p[0],p[1]),r=v3Ref(id);v.hover=r?id:null;v3Over();v3Card(r,p);v.over.style.cursor=r?"pointer":"grab";
 if(v.sc&&v.sc.hoverRow)v.sc.hoverRow(r)}

// ---------- moving the camera ----------
function v3Go(cam){const v=V3,st=v3St();if(!st)return;v.hover=null;v3Card(null);cam.s=v3Cl(cam.s,v.smin||.3,60);if(v.L){cam.tx=v3Cl(cam.tx,-30,v.L.x1+30);cam.ty=v3Cl(cam.ty,-30,v.L.y1+30)}
 if(v3RM()||!v.C){v.anim=null;st.cam=cam;v3Req(true);return}let dy=cam.yaw-st.cam.yaw;if(dy>180)dy-=360;if(dy<-180)dy+=360;
 v.anim={t0:performance.now(),dur:150,a:Object.assign({},st.cam),b:cam,dy};v3Req(false)}
function v3ZoomAt(cam,f,p){const v=V3,a=v3Floor(v3Cam(cam,v.w,v.h),p[0],p[1]);cam.s=v3Cl(cam.s*f,v.smin||.3,60);const b=v3Floor(v3Cam(cam,v.w,v.h),p[0],p[1]);cam.tx+=a[0]-b[0];cam.ty+=a[1]-b[1]}
function v3PanBy(cam,dx,dy){const v=V3,C=v3Cam(cam,v.w,v.h),a=v3Floor(C,0,0),b=v3Floor(C,dx,dy);cam.tx-=b[0]-a[0];cam.ty-=b[1]-a[1];
 if(v.L){cam.tx=v3Cl(cam.tx,-30,v.L.x1+30);cam.ty=v3Cl(cam.ty,-30,v.L.y1+30)}}
const V3SAY={left:"Turned left",right:"Turned right",up:"Tilted up",down:"Tilted down",in:"Zoomed in",out:"Zoomed out",above:"Seen from above",reset:"View reset"};
function v3Cmd(k){const v=V3,st=v3St();if(!v||!st||!st.cam||!v.L)return;const cam=Object.assign({},v.anim?v.anim.b:st.cam);
 if(k==="left")cam.yaw=v3Wrap(cam.yaw+15);else if(k==="right")cam.yaw=v3Wrap(cam.yaw-15);
 else if(k==="up")cam.pitch=Math.min(90,cam.pitch+10);else if(k==="down")cam.pitch=Math.max(12,cam.pitch-10);
 else if(k==="in")v3ZoomAt(cam,1.35,[v.w/2,v.h/2]);else if(k==="out")v3ZoomAt(cam,1/1.35,[v.w/2,v.h/2]);
 else if(k==="above")Object.assign(cam,v3Fit(v.L,Object.assign(cam,{yaw:0,pitch:90}),v.w,v.h,st.zone));
 else if(k==="reset"){st.zone=null;v3ZoneButtons();Object.assign(cam,v3Fit(v.L,Object.assign(cam,V3_OPEN),v.w,v.h,null))}
 v3Go(cam);say(V3SAY[k])}
function v3Zone(z){const v=V3,st=v3St();if(!v||!st||!v.L)return;st.zone=z||null;v3ZoneButtons();v3Go(v3Fit(v.L,st.cam,v.w,v.h,st.zone));v3FitLabel();say(z?`Showing zone ${z}, every location drawn`:"Showing the whole site")}
function v3ZoneButtons(){const z=(v3St()||{}).zone||"",s=$("#v3Z");if(s&&s.value!==z)s.value=z}
const v3Busy=()=>!!(V3&&(V3.drag||V3.anim));

// ---------- pointer, touch, wheel and keys ----------
function v3Bind(v){const o=v.over,loc=e=>{const r=o.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
 o.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&e.button!==0&&e.button!==1&&e.button!==2)return;const st=v3St();if(!st||!st.cam)return;
  try{o.setPointerCapture(e.pointerId)}catch(_){}const p=loc(e);v.ptr.set(e.pointerId,p);v.anim=null;
  if(v.ptr.size===1)v.drag={x:p[0],y:p[1],sx:p[0],sy:p[1],moved:false,pan:e.shiftKey||e.button===1||e.button===2};
  else{const [a,b]=[...v.ptr.values()];v.drag={pinch:true,moved:true,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]}}
  v3Card(null)});
 o.addEventListener("pointermove",e=>{const p=loc(e),d=v.drag;if(v.ptr.has(e.pointerId))v.ptr.set(e.pointerId,p);
  if(!d){v.hp=p;if(!v.hraf)v.hraf=requestAnimationFrame(()=>{v.hraf=0;v3Hover(v.hp)});return}
  const st=v3St();if(!st)return;const cam=st.cam;
  if(d.pinch){if(v.ptr.size<2)return;const [a,b]=[...v.ptr.values()],m=[(a[0]+b[0])/2,(a[1]+b[1])/2],dd=Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));
   v3PanBy(cam,m[0]-d.m[0],m[1]-d.m[1]);v3ZoomAt(cam,dd/d.d,m);d.m=m;d.d=dd;v3Req(false);return}
  if(!d.moved&&Math.hypot(p[0]-d.sx,p[1]-d.sy)<4)return;d.moved=true;const dx=p[0]-d.x,dy=p[1]-d.y;d.x=p[0];d.y=p[1];
  if(d.pan||e.shiftKey)v3PanBy(cam,dx,dy);else{cam.yaw=v3Wrap(cam.yaw-dx*.45);cam.pitch=v3Cl(cam.pitch+dy*.3,12,90)}
  v.hover=null;v3Req(false)});
 const end=e=>{const d=v.drag;v.ptr.delete(e.pointerId);if(!d)return;if(d.pinch){if(!v.ptr.size){v.drag=null;v3Req(true)}return}
  v.drag=null;if(!d.moved&&e.type==="pointerup"){const r=v3Ref(pkAt(d.sx,d.sy));if(r&&v.sc&&v.sc.choose)v.sc.choose(r);return}v3Req(true)};
 o.addEventListener("pointerup",end);o.addEventListener("pointercancel",end);
 o.addEventListener("pointerleave",()=>{if(v.drag)return;v.hover=null;v3Card(null);v3Over();if(v.sc&&v.sc.hoverRow)v.sc.hoverRow(null)});
 o.addEventListener("wheel",e=>{const st=v3St();if(!st||!st.cam||document.activeElement!==o)return;e.preventDefault();v.anim=null;v3ZoomAt(st.cam,Math.exp(-e.deltaY*(e.deltaMode?.05:.0016)),loc(e));
  v3Card(null);v3Req(false);clearTimeout(v.wheelT);v.wheelT=setTimeout(()=>v3Req(true),180)},{passive:false});
 o.addEventListener("keydown",e=>{const m={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down","+":"in","=":"in","-":"out",_:"out",Home:"reset"}[e.key];if(!m)return;e.preventDefault();v3Cmd(m)});
 o.addEventListener("contextmenu",e=>e.preventDefault());
 o.addEventListener("dblclick",e=>e.preventDefault())}

// ---------- a small hook for the checks: where something is drawn, what state it shows, and how long drawing took ----------
window.__site3d={
 info(){const v=V3,st=v3St();return v&&st?{page:v.sc.page,on:v.node.isConnected,lod:v.lod,zone:st.zone,cam:Object.assign({},st.cam),boxes:v.nBox,ghosts:(v.ghosts||[]).slice(),shapes:PK.id.length,times:JSON.parse(JSON.stringify(v.times)),w:v.w,h:v.h}:null},
 ready(){const v=V3;return !!(v&&v.node.isConnected&&v.C&&!v.raf&&!v.anim)},
 // the ground of a zone, as drawn: the floor just in front of its nearest rack, the shadow at that rack's foot,
 // and the white beyond the floor. Colours as [r,g,b], read from the canvas.
 ground(zone){const v=V3;if(!v||!v.C||!v.L)return null;const C=v.C,z=v.L.zs.find(x=>x.id===zone);if(!z)return null;const A=v.L.A.filter(a=>a.zone===zone),sy=C.cy>0?1:-1;
  const a=sy>0?A.reduce((m,x)=>x.y1>m.y1?x:m):A.reduce((m,x)=>x.y0<m.y0?x:m),fy=sy>0?a.y1:a.y0,xm=(a.x0+a.x1)/2;
  const px=(x,y)=>{const p=v3P(C,x,y,0),d=v.ctx.getImageData(Math.round(p[0]*v.dpr),Math.round(p[1]*v.dpr),1,1).data;return [d[0],d[1],d[2],d[3]]};
  const sx=C.sy>0?1:-1,cx=(sx>0?z.x1:z.x0)+sx*1.5,cy=(sy>0?z.y1:z.y0)+sy*1.5;
  return {floor:px(xm,fy+sy*2.2),shadow:px(xm,fy+sy*.12),margin:px(cx,cy),beyond:px(cx+sx*5,cy+sy*5)}},
 // is the middle of every face of something covered by something nearer, as drawn now?
 hidden(q){const v=V3;if(!v||!v.C||!v.sc||!v.sc.refOf)return null;const r=v.sc.refOf(q);if(!r)return null;const sh=v3Shapes(v.C,r);if(!sh.length)return null;
  return !sh.some(p=>{let x=0,y=0;const n=p.length/2;for(let i=0;i<p.length;i+=2){x+=p[i];y+=p[i+1]}const h=v3Ref(pkAt(x/n,y/n));return h&&h.aisle===r.aisle&&h.q===r.q})},
 // what is pinned, as drawn: its code, whether any of it can be seen, and its box with the plate, in the page's pixels
 pins(){const v=V3;if(!v||!v.pins)return [];const r=v.over.getBoundingClientRect();return v.pins.map(p=>({q:p.q,plate:p.plate,seen:p.seen,shape:[p.shape[0]+r.left,p.shape[1]+r.top,p.shape[2]+r.left,p.shape[3]+r.top].map(Math.round),box:[p.box[0]+r.left,p.box[1]+r.top,p.box[2]+r.left,p.box[3]+r.top].map(Math.round)}))},
 // q: "B-14" an aisle, "B-14-06-C" a location, "floor:B-14:6" a floor cell, "mark:P1" a mark, "member:E-27-U18" a piece of steel
 find(q){const v=V3;if(!v||!v.C)return null;const r=v.over.getBoundingClientRect();
  // a whole pixel inside the shape that nothing nearer covers: the middle first, then points between the middle and each corner
  for(let i=PK.id.length-1;i>=0;i--){const ref=v3Ref(PK.id[i]);if(!ref||!v3Is(ref,q))continue;
   const o=PK.o[i],n=PK.n[i];let cx=0,cy=0;for(let k=0;k<n;k++){cx+=PK.p[o+2*k];cy+=PK.p[o+2*k+1]}cx/=n;cy/=n;
   const cand=[[cx,cy]];for(let k=0;k<n;k++)cand.push([(cx+PK.p[o+2*k])/2,(cy+PK.p[o+2*k+1])/2]);
   for(const [x,y] of cand){const X=Math.round(r.left+x),Y=Math.round(r.top+y),lx=X-r.left,ly=Y-r.top;
    if(lx<1||ly<1||lx>v.w-1||ly>v.h-1||pkAt(lx,ly)!==PK.id[i])continue;return {x:X,y:Y,state:ref.state,word:ref.word,kind:ref.kind,aisle:ref.aisle}}}return null},
 show(q){const v=V3;if(!v||!v.sc||!v.sc.refOf)return false;const r=v.sc.refOf(q);if(!r)return false;v3Bring(r);return true},
 // how many faces are drawn for something: three for a box, one for the opening of an empty location
 parts(q){let n=0;for(let i=0;i<PK.id.length;i++){const r=v3Ref(PK.id[i]);if(r&&r.q===q)n++}return n},
 // the state something is drawn with, whether or not a nearer rack hides it
 state(q){for(let i=PK.id.length-1;i>=0;i--){const r=v3Ref(PK.id[i]);if(r&&r.q===q)return r.state}return null},
 cells(aisle){const v=V3;if(!v||!v.sc||!v.sc.floor)return [];const a=v.L&&v.L.by.get(aisle);if(!a)return [];return rng(1,a.bays).map(b=>v.sc.floor(aisle,b))},
 marks(){const v=V3;return v&&v.sc&&v.sc.marks?v.sc.marks().map(m=>({id:m.id,aisle:m.aisle,bays:m.bays.slice(),state:v.sc.markStyle(m).k})):[]},
 marked(){const v=V3;return v&&v.sc&&v.sc.marked?v.sc.marked().map(m=>m.q||m.key):[]},
 // Frames as a drag draws them, each one finished on the canvas before the clock stops, then one full frame
 bench(n){const v=V3,st=v3St();if(!v||!st)return null;const flush=()=>v.ctx.getImageData(0,0,1,1),cam0=Object.assign({},st.cam);let worst=0,sum=0;flush();
  for(let i=0;i<(n||16);i++){v.drag={moved:true};st.cam.yaw=v3Wrap(st.cam.yaw-3);const t=performance.now();v3Draw(false);flush();const d=performance.now()-t;worst=Math.max(worst,d);sum+=d}
  v.drag=null;st.cam=cam0;const t=performance.now();v3Draw(true);flush();const full=performance.now()-t;
  return {dragWorst:+worst.toFixed(1),dragMean:+(sum/(n||16)).toFixed(1),full:+full.toFixed(1),lod:v.lod,boxes:v.nBox}}};

// ===================== The scenes: what each page asks the view to draw =====================
const v3Zones=A=>[...new Set(A.map(a=>a.zone))].filter(z=>z!=="live");
const v3Scroll=()=>{const s=V3&&V3.node;if(s&&s.isConnected)s.scrollIntoView({block:"nearest",behavior:v3RM()?"auto":"smooth"})};

// ---------- Signal: the racks pale, the floor in front of each bay coloured by its signal ----------
const SG3={good:v3Style({f:"#D9EEE0",w:"Good"}),weak:v3Style({f:"#FBEBCB",half:"#C27A0E",w:"Weak"}),none:v3Style({f:"#B42318",bar:"#FFFFFF",w:"No signal"}),unk:v3Style({h:"#8A93A6",w:"Not known"})};
const SGMK={none:"m-red",weak:"m-weak",good:"m-ok",unk:"m-unk"};
function sig3(){const D=Site.signal({per:S.SG.per}),A=propAisles(),bring=S.SG.bring;S.SG.bring=null;
 const run=(a,b)=>D.runs.find(x=>x.aisle===a&&b>=x.b0&&b<=x.b1);
 const ref=k=>{if(!k)return null;const [a,b0,b1]=k.split("|");return {kind:"floor",aisle:a,b0:+b0,b1:+b1,key:k,q:"run:"+k}};
 return {page:"signal",key:D,pale:true,small:A.length<=16,aisles:()=>A,floor:(a,b)=>{const r=D.byId.get(a);return r?r.cells[b-1]:null},cellStyles:SG3,
  card:r=>{const x=run(r.aisle,r.bay);return `<h4>${plate(r.aisle)} bay ${pad(r.bay)}</h4>${mk(SGMK[r.state],SIGW[r.state])}${x&&x.b1>x.b0?`<p>Part of a stretch: ${baysTxt(rng(x.b0,x.b1))}.</p>`:""}`},
  choose:r=>sigChoose(r.aisle,r.bay),marked:()=>S.SG.sel?[ref(S.SG.sel)]:[],refOf:q=>ref(q.replace(/^run:/,"")),bring:ref(bring),
  alt:()=>`The site in 3D, an angled model that can be turned. ${A.length} aisles are drawn as pale racks, and the floor in front of each bay is coloured by its signal: ${n0(D.counts.none)} bays with no signal, ${n0(D.counts.weak)} weak, ${n0(D.counts.unk)} not known, the rest good. The same content is in the list beside the view.`}}
function sig3Show(k){S.SG.sel=k;S.SG.bring=k;render();v3Scroll();const b=document.getElementById("sg3-"+k.replace(/\|/g,"-"));if(b)b.focus({preventScroll:true});
 const [a,b0,b1]=k.split("|");say(`${a} ${baysTxt(rng(+b0,+b1))} marked in the 3D view`)}

// A small box for the key, in a state's three strengths, drawn the way the view draws it
let V3IC=0;
function v3Icon(o,open){const s=v3Style(o||{}),id="v3h"+(++V3IC),fill=i=>s.h?`url(#${id})`:s.sh[i],edge=s.e||"rgba(11,26,72,.55)",dash=s.dash?` stroke-dasharray="2 1.5"`:"";
 if(open)return `<svg class="v3i" viewBox="0 0 18 15" aria-hidden="true"><path d="M2 5 9 1.5 16 5 9 8.5 2 5 2 11 9 14.5 16 11 16 5M9 8.5 9 14.5" fill="none" stroke="#8A93A6" stroke-width="1" stroke-dasharray="2 1.5"/></svg>`;
 return `<svg class="v3i" viewBox="0 0 18 15" aria-hidden="true">${s.h?`<defs><pattern id="${id}" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.4" height="3.4" fill="#fff"/><rect width="1.2" height="3.4" fill="${s.h}"/></pattern></defs>`:""}<path d="M2 5 9 1.5 16 5 9 8.5Z" fill="${fill(0)}"/><path d="M2 5 9 8.5 9 14.5 2 11Z" fill="${fill(2)}"/><path d="M9 8.5 16 5 16 11 9 14.5Z" fill="${fill(1)}"/><path d="M2 5 9 1.5 16 5 9 8.5 2 5 2 11 9 14.5 16 11 16 5M9 8.5 9 14.5" fill="none" stroke="${edge}" stroke-width="${s.ew>1?1.3:.8}"${dash}/>${s.glyph?`<path d="M10.6 12.4 14.4 10.5 12.9 7.6Z" fill="#fff"/>`:""}</svg>`}

// ---------- Racks: the warehouse model, every location a box coloured by last night's result, or tonight's in live mode ----------
const RK3N=["match","empty","person","none","blocked","stale","rule"]; // the codes Site.faces() gives
const RK3W=()=>[STATES.match.w,"Empty, as expected",STATES.person.w,GRPW.mismatch,STATES.blocked.w,isLive()?"Not scanned yet":"Not scanned last night",STATES.rule.w];
const RK3MK=["m-match","m-match","m-person","m-bad","m-blk","m-unk","m-rule"];
const RK3RANK=[3,2,6,7,5,4,1]; // which result a far bay column carries: the one that most needs someone
let RK3=null;
function rk3Data(){if(RK3)return RK3;const F=Site.faces(),lay=Site.layout(),worst=new Map(),count=new Array(7).fill(0),W=RK3W();
 lay.aisles.forEach(a=>{const nl=a.levels.length,s=F.start.get(a.id),w=new Uint8Array(a.bays);
  for(let b=0;b<a.bays;b++){let best=-1,bk=0;for(let l=0;l<nl;l++){const k=F.codes[s+b*nl+l];count[k]++;if(RK3RANK[k]>best){best=RK3RANK[k];bk=k}}w[b]=bk}worst.set(a.id,w)});
 // an empty location is left open in a near rack; a far bay with nothing in it is drawn white
 const styles=[STATES.match.c3,{f:"#FFFFFF",e:"#B5BBC8",open:1},STATES.person.c3,STATES.none.c3,STATES.blocked.c3,STATES.noscan.c3,STATES.rule.c3].map((o,i)=>v3Style(Object.assign({w:W[i]},o)));
 return RK3={F,lay,worst,count,styles,starts:lay.aisles.map(a=>F.start.get(a.id)),nl:new Map(lay.aisles.map(a=>[a.id,a.levels.length])),rec:new Map(lay.aisles.map(a=>[a.id,a])),by:Site.counts({rule:true,by:"aisle"}).by}}
function rk3(){const R=rk3Data(),F=R.F,lay=R.lay;
 const locRef=(i,id)=>{let lo=0,hi=R.starts.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(R.starts[m]<=i)lo=m;else hi=m-1}
  const a=lay.aisles[lo],nl=a.levels.length,j=i-R.starts[lo],b=Math.floor(j/nl)+1,l=j%nl,k=F.codes[i],cd=code(a.id,b,a.levels[l]);
  return {kind:"loc",aisle:a.id,bay:b,li:l,level:a.levels[l],code:cd,q:cd,id,state:RK3N[k],word:R.styles[k].w}};
 return {page:"racks",key:isLive()?"racks|"+SITEV0:"racks",boxes:true,open:1,styles:R.styles,names:RK3N,aisles:()=>lay.aisles,
  codes:id=>{const s=F.start.get(id);return F.codes.subarray(s,s+R.rec.get(id).bays*R.nl.get(id))},
  locIndex:(id,b,l)=>F.start.get(id)+(b-1)*R.nl.get(id)+l,worst:id=>R.worst.get(id),locRef,
  card:r=>r.kind==="loc"?peekHTML(r.code):rk3BayCard(r),
  // a click pins: a location at full detail, a bay from far away. It never moves the camera.
  choose:r=>r.kind==="loc"?rk3Pin(r.code):r.kind==="bay"?rk3PinBay(r.aisle,r.bay):null,
  pinRef:rk3PinRef,marked:()=>{const o=[],p=rk3PinRef();if(p)o.push(p);if(S.R.hl&&!(p&&p.aisle===S.R.hl&&p.kind!=="loc"))o.push({kind:"aisle",aisle:S.R.hl,q:"aisle:"+S.R.hl});return o},
  refOf:q=>{const x=q.replace(/^aisle:/,"");return R.rec.has(x)?{kind:"aisle",aisle:x}:Site.location(q)?rk3LocRef(q):null},
  bring:(()=>{const b=S.R.bring;S.R.bring=null;return b?Object.assign(rk3LocRef(b)||{},{frame:true}):null})(),
  hoverRow:r=>rk3Chip(r&&r.aisle),
  alt:()=>`The site in 3D, an angled model that can be turned. ${lay.aisles.length} aisles are drawn as racks and every location as a box, coloured by ${tnP()} result: ${n0(R.count[3])} do not match the WMS, ${n0(R.count[2])} need a person, ${n0(R.count[4]+R.count[5])} are not known, ${n0(R.count[6])} are left out by rule, and ${n0(R.count[1])} are empty and left open. From far away each bay shows the result in it that most needs someone. Choosing a location pins it, and its record appears beside the view. The same content is in the breakdown beside the view and in the list of aisles below it.`}}
function rk3BayCard(r){return `<h4>${plate(r.aisle)} bay ${pad(r.bay)}</h4>${rk3BayBody(r.aisle,r.bay)}`}
function rk3BayBody(aid,bay){const R=rk3Data(),a=R.rec.get(aid),nl=a.levels.length,s=R.F.start.get(a.id)+(bay-1)*nl,n=new Array(7).fill(0);
 for(let l=0;l<nl;l++)n[R.F.codes[s+l]]++;const k=R.worst.get(a.id)[bay-1],W=RK3W();
 const parts=[3,2,4,5,6,0,1].filter(i=>n[i]).map(i=>`${n[i]} ${[" match"," empty"," need a person"," do not match the WMS"," could not be scanned"," not scanned "+(isLive()?"yet":"last night")," left out by rule"][i].trim()}`);
 return `${mk(RK3MK[k],W[k])}<p>In this bay: ${parts.join(", ")}.</p><p>${esc(tileLabel(a,R.by[a.id]).replace(/^Aisle [^.]+\. /,""))}</p>`}
// ---------- pinning on Racks: the pinned location's neighbours and record sit in the column beside the model ----------
function rk3LocRef(cd){const R=rk3Data(),r=Site.location(cd);if(!r)return null;const a=R.rec.get(r.aisle),li=a.levels.indexOf(r.level),i=R.F.start.get(a.id)+(r.bay-1)*a.levels.length+li,k=R.F.codes[i];
 return {kind:"loc",aisle:a.id,bay:r.bay,li,level:r.level,code:r.code,q:r.code,id:3e6+i,state:RK3N[k],word:R.styles[k].w,pin:true,plate:r.code}}
function rk3PinRef(){const p=S.R.pin;if(!p)return null;if(p.code)return rk3LocRef(p.code);return {kind:"bay",aisle:p.aisle,bay:p.bay,q:`bay:${p.aisle}:${p.bay}`,pin:true,plate:`${p.aisle} bay ${pad(p.bay)}`}}
const rk3HadFocus=()=>!!(V3&&document.activeElement===V3.over);
function rk3Refocus(had){if(had&&V3&&V3.over.isConnected)V3.over.focus({preventScroll:true})}
function rk3Pin(cd){const r=Site.location(cd);if(!r)return;const had=rk3HadFocus();S.R.pin={code:r.code};render();rk3Refocus(had);say(`${r.code} pinned: ${low(STATES[r.show].w)}. Its record is beside the model.`)}
function rk3PinBay(aid,b){const had=rk3HadFocus();S.R.pin={aisle:aid,bay:b};render();rk3Refocus(had);say(`${aid} bay ${pad(b)} pinned. What is in it is beside the model.`)}
function rk3Unpin(){const p=S.R.pin;S.R.pin=null;render();if(V3&&V3.over.isConnected)V3.over.focus({preventScroll:true});else if(p){const t=document.querySelector(`.at[data-aisle="${p.code?Site.location(p.code).aisle:p.aisle}"]`);if(t)t.focus()}say("Nothing pinned. The site summary is back.")}
function rk3Every(aid,b){v3FrameOn([{kind:"bay",aisle:aid,bay:b}],V3_CLOSE+.5);say(`Every location of ${aid} bay ${pad(b)} is drawn`)}
function rk3PinCol(cd){const r=Site.location(cd),a=aisleRec(r.aisle),b0=Math.max(1,r.bay-3),b1=Math.min(a.bays,r.bay+3);
 return `<div class="pinc"><div class="pinh"><h2 id="pinH" tabindex="-1">${r.code} and its neighbours</h2><button class="btn sm" onclick="rk3Unpin()" aria-label="Close ${r.code} and bring the site summary back">Close</button></div>
  <div class="fwrap pinface" id="pinwrap">${siteFace(a,{from:b0,to:b1,sel:r.code,cols:b1-b0+1,mini:1})}</div>
  <p class="hint" style="margin:.35rem 0 .8rem">Bays ${pad(b0)} to ${pad(b1)}. Choose a neighbour to pin it instead, the levels the model hides included.</p>
  <div class="pinrec">${locRecord(r.code,"pin")}</div></div>`}
function rk3BayCol(aid,b){return `<div class="pinc"><div class="pinh"><h2 id="pinH" tabindex="-1">${plate(aid)} bay ${pad(b)}</h2><button class="btn sm" onclick="rk3Unpin()" aria-label="Close ${aid} bay ${pad(b)} and bring the site summary back">Close</button></div>
  <div class="bayc">${rk3BayBody(aid,b)}</div>
  <div class="acts" style="margin-top:.8rem"><button class="btn sm" onclick="rk3Every('${aid}',${b})">Show every location</button><button class="btn sm" onclick="rkAisleGo('${aid}')">Open the aisle from the front</button></div></div>`}
// Without the mouse: "Show in 3D" on a location record opens Racks with that location pinned and brought into view
function rk3Show(cd){const r=Site.location(cd);if(!r)return;S.V3M.racks="3d";S.R.aisle=null;S.R.loc=null;S.R.pin={code:r.code};S.R.bring=r.code;go("racks");
 const h=$("#pinH");if(h)h.focus({preventScroll:true});say(`${r.code} pinned and shown in 3D`)}
// The neighbours in the column: choosing one moves the pin; the arrow keys move between them
function mountPinFace(){const w=$("#pinwrap");if(!w)return;
 w.addEventListener("click",e=>{const c=e.target.closest(".cell");if(!c)return;rk3Pin(c.dataset.code);const s=$('#pinwrap .cell[aria-pressed="true"]');if(s)s.focus({preventScroll:true})});
 w.addEventListener("keydown",e=>{const c=e.target.closest(".cell");if(!c||!/^Arrow/.test(e.key))return;e.preventDefault();
  const all=[...w.querySelectorAll(".cell")],r=Site.location(c.dataset.code),a=aisleRec(r.aisle),lv=a.levels;let b=r.bay,l=lv.indexOf(r.level);
  if(e.key==="ArrowRight")b++;else if(e.key==="ArrowLeft")b--;else if(e.key==="ArrowUp")l++;else l--;
  const n=all.find(x=>x.dataset.code===code(a.id,b,lv[l]));if(n){all.forEach(x=>{x.tabIndex=-1});n.tabIndex=0;n.focus()}})}
// Esc closes what is pinned, unless a field is being typed in
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||S.view!=="racks"||!S.R.pin||S.R.aisle||S.R.loc)return;const t=e.target;
 if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;const d=$("#v3VC");if(d&&d.open&&d.contains(t))return;e.preventDefault();rk3Unpin()});
function rk3Key(){const R=rk3Data(),W=RK3W();return `<div class="key">${[3,2,4,5,6,0,1].map(k=>`<span>${v3Icon(R.styles[k],k===1)}${W[k]}: ${n0(R.count[k])}</span>`).join("")}</div>`}
function rk3Chips(){const R=rk3Data(),lay=R.lay;
 return `<h3 class="v3chips-h">Aisles</h3><p class="meta" style="margin:0">Choose an aisle to see its face from the front. Moving to one marks it in the view. The small number is how many of its locations need someone.</p>
 ${lay.zones.map(z=>`<p class="v3chips-z">${z.name}</p><ul class="v3chips" aria-label="${z.name}">${lay.aisles.filter(a=>a.zone===z.id).map(a=>{const k=R.by[a.id];
  return `<li><button class="v3chip${S.R.hl===a.id?" on":""}" data-aisle="${a.id}" aria-label="${esc(tileLabel(a,k))}" onclick="rkAisleGo('${a.id}')" onfocus="rk3Hl('${a.id}',true)" onmouseenter="rk3Hl('${a.id}')">${a.id}${k.need?`<small aria-hidden="true">${k.need}</small>`:""}</button></li>`}).join("")}</ul>`).join("")}`}
function rk3Hl(id,bring){S.R.hl=id;rk3Chip(id);if(V3&&V3.sc&&V3.sc.page==="racks"){v3Over();if(bring)v3Bring({kind:"aisle",aisle:id})}}
function rk3Chip(id){document.querySelectorAll(".v3chip.on").forEach(b=>b.classList.remove("on"));if(id){const b=document.querySelector(`.v3chip[data-aisle="${id}"]`);if(b)b.classList.add("on")}}

// ---------- Floor: the racks pale, each mark flat on its strip of floor, in its own shape ----------
const FM3={on:v3Style({f:"#B42318",e:"#7A1710",ew:1.2,k:"on"}),gone:v3Style({f:"#FFFFFF",e:"#1C7448",ew:2.2,k:"gone"}),unk:v3Style({f:"#FFFFFF",e:"#5B6479",ew:1.6,dash:[4,3],k:"unk"})};
const fm3k=m=>m.st.on?"on":m.st.k==="gone"?"gone":"unk";
function fm3(){const ms=Site.floor(),A=propAisles(),bring=S.FM.bring;S.FM.bring=null;
 const ref=m=>m?{kind:"mark",aisle:m.aisle,bays:m.bays,id:m.id,q:"mark:"+m.id,state:fm3k(m),word:m.st.w}:null;
 return {page:"floormap",key:JSON.stringify([A.map(a=>a.id+":"+a.bays),ms.map(m=>[m.id,m.kind,m.st.w,m.aisle,m.bays])]),pale:true,small:A.length<=16,aisles:()=>A,
  marks:()=>ms,markStyle:m=>FM3[fm3k(m)],markRef:j=>ref(ms[j]),
  card:r=>{const m=ms.find(x=>x.id===r.id);return m?`<h4>${flIcon(m.kind,m.st.on?"fm-on":m.st.k==="gone"?"fm-gone":"fm-unk")} ${FLK[m.kind].w}, ${m.id}</h4><p>${plate(m.aisle)} ${baysTxt(m.bays)}</p>${fmMark(m.st)}`:""},
  choose:r=>fmOpen(r.id),marked:()=>{const m=ms.find(x=>x.id===S.FM.sel);return m?[ref(m)]:[]},refOf:q=>ref(ms.find(x=>"mark:"+x.id===q)),bring:ref(ms.find(x=>x.id===bring)),
  alt:()=>`The site in 3D, an angled model that can be turned. ${A.length} aisles are drawn as pale racks. ${ms.length} mark${ms.length===1?" lies":"s lie"} on the floor in front of the bays where ${ms.length===1?"it was":"they were"} found, each in its own shape: filled when on the floor ${tnW()}, hollow when gone, dashed when not checked. The same marks are in the list beside the view.`}}
function fm3Key(ms){const n=k=>ms.filter(m=>m.kind===k).length,s=k=>ms.filter(m=>fm3k(m)===k).length;
 return `<div class="key"><span>${flIcon("wet","fm-on")}Wet patch: ${n("wet")}</span><span>${flIcon("leak","fm-on")}Leak from above: ${n("leak")}</span><span>${flIcon("slip","fm-on")}Slippery: ${n("slip")}</span>
  <span>${flIcon("wet","fm-on")}Filled, on the floor ${tnW()}: ${s("on")}</span><span>${flIcon("wet","fm-gone")}Hollow, gone: ${s("gone")}</span><span>${flIcon("wet","fm-unk")}Dashed, not checked: ${s("unk")}</span></div>`}

// ---------- Rack movement: the steel itself, each upright and beam coloured by its state ----------
const ST3N=["steady","load","unk","moved","over","movedover"];
let ST3S=null;
const st3Styles=()=>ST3S||(ST3S=[{f:"#DCEBE1",e:"#A3C8B0"},{f:"#E3E6EC",e:"#8A93A6"},{h:"#6B7385",e:"#6B7385",ew:1.2},{f:"#F2C46D",e:"#B86E00",ew:1.4},{f:"#B42318",e:"#7A1710"},{f:"#B42318",e:"#7A1710",glyph:1}].map((o,i)=>v3Style(Object.assign({w:STS[ST3N[i]].w},o))));
// Each member's state, as codes: an upright at each bay boundary, a beam under each location
function st3Data(D){if(D.v3)return D.v3;const A=propAisles(),idx=new Map(ST3N.map((k,i)=>[k,i])),by=new Map();
 A.forEach(a=>by.set(a.id,{ups:new Uint8Array(a.bays+1),beams:new Uint8Array(a.bays*a.levels.length),worst:new Uint8Array(a.bays)}));
 const rank=k=>STS[ST3N[k]].r;
 D.list.forEach(({m,k})=>{const x=by.get(m.aisle);if(!x)return;const c=idx.get(k),a=A.find(q=>q.id===m.aisle);
  const bays=m.kind==="beam"?[m.bay]:[m.k,m.k+1].filter(b=>b>=1&&b<=a.bays);if(m.kind==="beam")x.beams[(m.bay-1)*a.levels.length+m.li]=c;else x.ups[m.k]=c;
  bays.forEach(b=>{if(rank(c)>rank(x.worst[b-1]))x.worst[b-1]=c})});
 return D.v3={by,A}}
// Steel is thin: every member is drawn once one is wide enough to see, from about six pixels a metre. Before that, and in a zone
// as large as E, each bay carries the state in it that most needs someone. Members are drawn a little thicker than real steel.
const V3_STEEL=6;
function v3Steel(c,C,a,sc,moving){const near=sc.small||(!moving&&C.s>=V3_STEEL);if(!near)return v3Block(c,C,a,sc);
 const bw=DIM.bay,lv=DIM.level,T=.22,U=.16,STY=sc.styles,X=sc.member(a.id),nl=a.nl,plusX=C.sy>0,fy=C.cy>0?a.y1:a.y0;
 const ux=k=>a.x0+k*bw,sx0=b=>a.x0+(b-1)*bw+U,sx1=b=>a.x0+b*bw-U;
 const group=(list,face)=>{const g={};list.forEach(x=>{(g[x[0]]||(g[x[0]]=[])).push(x)});Object.keys(g).forEach(k=>{const s=STY[k];c.beginPath();g[k].forEach(x=>poly(c,x[1]));v3Fill(c,s,face);c.fill();v3Edge(c,s);c.stroke()});c.setLineDash([])};
 // ends of the uprights, then the tops of beams and uprights, then the faces along the aisle
 const ends=[],tops=[],fronts=[],up=[],bm=[];
 for(let k=0;k<=a.bays;k++){const s=X.ups[k],e=rX(C,plusX?ux(k)+U:ux(k)-U,a.y0,a.y1,0,a.h),t=rZ(C,ux(k)-U,ux(k)+U,a.y0,a.y1,a.h),f=rY(C,ux(k)-U,ux(k)+U,fy,0,a.h);ends.push([s,e]);tops.push([s,t]);fronts.push([s,f]);up.push([k,e,t,f])}
 for(let l=0;l<nl;l++)for(let b=1;b<=a.bays;b++){const s=X.beams[(b-1)*nl+l],t=rZ(C,sx0(b),sx1(b),a.y0,a.y1,l*lv+T),f=rY(C,sx0(b),sx1(b),fy,l*lv,l*lv+T);tops.push([s,t]);fronts.push([s,f]);bm.push([b,l,t,f])}
 group(ends,2);group(tops,0);group(fronts,1);
 if(!PKOFF){up.forEach(([k,e,t,f])=>{const id=5e6+a.i*1000+k;pkAdd(id,e);pkAdd(id,t);pkAdd(id,f)});bm.forEach(([b,l,t,f])=>{const id=5e6+a.i*1000+100+(b-1)*nl+l;pkAdd(id,t);pkAdd(id,f)})}}
function st3(){const D=Site.steel({from:S.ST.from,to:S.ST.to}),X=st3Data(D),A=X.A,STY=st3Styles();
 const memRef=(r,id)=>{const ai=Math.floor(r/1000),j=r%1000,v=V3,a=v&&v.L&&v.L.A[ai];if(!a)return null;const nl=a.levels.length;
  const mid=j<100?`${a.id}-U${pad(j)}`:`${a.id}-${pad(Math.floor((j-100)/nl)+1)}-${a.levels[(j-100)%nl]}`,x=X.by.get(a.id),code=j<100?x.ups[j]:x.beams[j-100];
  return {kind:"member",aisle:a.id,member:mid,q:"member:"+mid,id,state:ST3N[code],word:STY[code].w,up:j<100,k:j<100?j:null,bay:j<100?null:Math.floor((j-100)/nl)+1,li:j<100?null:(j-100)%nl}};
 const n=a=>{const x=D.by.get(a.id);return STORD.filter(k=>k!=="steady"&&k!=="load").reduce((s,k)=>s+x.c[k],0)};
 return {page:"steel",key:D,steel:true,small:A.length<=16,styles:STY,names:ST3N,aisles:()=>A,member:id=>X.by.get(id),worst:id=>X.by.get(id).worst,memRef,
  memShapes:(C,a,r)=>{const bw=DIM.bay,fy=C.cy>0?a.y1:a.y0;if(r.up){const x=a.x0+r.k*bw;return [rZ(C,x-.16,x+.16,a.y0,a.y1,a.h),rY(C,x-.16,x+.16,fy,0,a.h)]}
   const z=r.li*DIM.level;return [rZ(C,a.x0+(r.bay-1)*bw,a.x0+r.bay*bw,a.y0,a.y1,z+.22),rY(C,a.x0+(r.bay-1)*bw,a.x0+r.bay*bw,fy,z,z+.22)]},
  card:r=>{if(r.kind==="member"){const M=Site.member(r.member);if(!M)return "";const v=x=>x.known?`${x.mm} mm`:"not known";
    return `<h4>${M.m.kind==="beam"?"Beam under":"Upright"} ${esc(r.member)}</h4>${stMk(M.k)}<p>${esc(nightLabel(S.ST.from))}: ${v(M.A)}. ${esc(nightLabel(S.ST.to))}: ${v(M.B)}.</p>`}
   const x=D.by.get(r.aisle),k=ST3N[X.by.get(r.aisle).worst[r.bay-1]];return `<h4>${plate(r.aisle)} bay ${pad(r.bay)}</h4>${stMk(k)}<p>${esc(STORD.filter(q=>q!=="steady"&&x.c[q]).map(q=>`${x.c[q]} ${low(STS[q].w)}`).join(", ")||"Everything steady")} in the aisle.</p>`},
  choose:r=>stAisleGo(r.aisle),marked:()=>{const o=[];if(S.ST.pick){const r=st3MemRef(S.ST.pick);if(r)o.push(r)}if(S.ST.hl)o.push({kind:"aisle",aisle:S.ST.hl,q:"aisle:"+S.ST.hl});return o},
  refOf:q=>q.startsWith("member:")?st3MemRef(q.slice(7)):({kind:"aisle",aisle:q.replace(/^aisle:/,"")}),hoverRow:r=>st3Row(r&&r.aisle,r&&r.member),
  bring:(()=>{const b=S.ST.bring;S.ST.bring=null;return b?Object.assign(st3MemRef(b)||{},{frame:true}):null})(),
  alt:()=>`The site in 3D, an angled model that can be turned. ${A.length} aisles are drawn as their steel, each upright and beam coloured by how far it moved between ${nightLabel(S.ST.from).toLowerCase()} and ${nightLabel(S.ST.to).toLowerCase()}: ${D.tot.movedover+D.tot.over} past the limit, ${D.tot.moved} moved, ${D.tot.unk} not known, the rest steady${isLive()?"":" or with a changed load"}. From far away each bay shows the state in it that most needs someone. The counts and the members are beside the view, and the aisles below it.`}}
function st3Key(D){const STY=st3Styles();return `<div class="key">${["movedover","over","moved","unk","load","steady"].filter(k=>isLive()?k!=="load":true).map(k=>{const i=ST3N.indexOf(k);return `<span>${v3Icon(STY[i])}${STS[k].w}: ${n0(D.tot[k])}</span>`}).join("")}</div>`}
function st3Chips(D){const A=propAisles(),zs=[...new Set(A.map(a=>a.zone))];
 return `<h3 class="v3chips-h">Aisles</h3><p class="meta" style="margin:0">Choose an aisle to see its face. Moving to one marks it in the view. The small number is how many of its members are not steady or not known.</p>
 ${zs.map(z=>`${z==="live"?"":`<p class="v3chips-z">Zone ${z}</p>`}<ul class="v3chips" aria-label="${z==="live"?"Aisles":"Zone "+z}">${A.filter(a=>a.zone===z).map(a=>{const x=D.by.get(a.id),n=STORD.filter(k=>k!=="steady"&&k!=="load").reduce((s,k)=>s+x.c[k],0);
  return `<li><button class="v3chip${S.ST.hl===a.id?" on":""}" data-aisle="${a.id}" aria-label="${esc(`Aisle ${a.id}: ${STS[x.worst].w}.`)}" onclick="stAisleGo('${a.id}')" onfocus="st3Hl('${a.id}',true)" onmouseenter="st3Hl('${a.id}')">${a.id}${n?`<small aria-hidden="true">${n}</small>`:""}</button></li>`}).join("")}</ul>`).join("")}`}
function st3Hl(id,bring){S.ST.hl=id;st3Row(id);if(V3&&V3.sc&&V3.sc.page==="steel"){v3Over();if(bring)v3Bring({kind:"aisle",aisle:id})}}
function st3Row(id,mem){document.querySelectorAll(".v3chip.on,.ctable tr.on3,.mrow.hov").forEach(b=>b.classList.remove("on","on3","hov"));if(id){const b=document.querySelector(`.v3chip[data-aisle="${id}"]`);if(b)b.classList.add("on");const t=document.querySelector(`.ctable button[data-aisle="${id}"]`);if(t)t.closest("tr").classList.add("on3")}
 const m=mem&&document.querySelector(`.mrow[data-mem="${mem}"]`);if(m){m.classList.add("hov");m.scrollIntoView({block:"nearest"})}}
// A member by its name: an upright at a bay boundary (E-27-U18) or the beam under a location (E-33-21-C)
function st3MemRef(id){const A=propAisles();let m=String(id).match(/^(.+)-U(\d+)$/);
 if(m){const a=A.find(x=>x.id===m[1]);return a?{kind:"member",aisle:a.id,member:id,q:"member:"+id,up:true,k:+m[2]}:null}
 m=String(id).match(/^(.+)-(\d+)-([A-Z])$/);if(m){const a=A.find(x=>x.id===m[1]);return a?{kind:"member",aisle:a.id,member:id,q:"member:"+id,up:false,bay:+m[2],li:a.levels.indexOf(m[3])}:null}return null}
