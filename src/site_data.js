// ===================== The site: one seeded data set behind one door =====================
// The pages under Site and Plan and ask read the site only through Site.* below, never the arrays.
// The seeded generator is the first source behind it. A live source from the simulator will be the second.

// One table of location states, with their words, shapes and rack colours. A new kind of result is added here.
// c3 is the colour of a box in the site in 3D: f a fill, h a hatch on white for not known, e and ew its edge, glyph a triangle on its face.
const STATES={
 match:{w:"Matches",mk:"m-match",cell:"",grp:"ok",c3:{f:"#D3D8E1"}},
 person:{w:"Needs a person: label not read",short:"Label not read",mk:"m-person",cell:"person",grp:"person",need:1,c3:{f:"#F7E3BE",e:"#B86E00",ew:1.5}},
 none:{w:"A pallet where the WMS lists none",short:"Pallet not listed",mk:"m-bad",cell:"flag",grp:"mismatch",need:1,c3:{f:"#B86E00",e:"#7A4A00",glyph:1}},
 gone:{w:"The listed pallet is not there",short:"Listed pallet missing",mk:"m-bad",cell:"flag",grp:"mismatch",need:1,c3:{f:"#B86E00",e:"#7A4A00",glyph:1}},
 other:{w:"A different pallet from the one listed",short:"Different pallet",mk:"m-bad",cell:"flag",grp:"mismatch",need:1,c3:{f:"#B86E00",e:"#7A4A00",glyph:1}},
 blocked:{w:"Could not scan",mk:"m-blk",cell:"blocked",grp:"unknown",c3:{h:"#6B7385",e:"#6B7385",ew:1.3}},
 noscan:{w:"Not scanned yet",mk:"m-unk",cell:"unscan",grp:"unknown",c3:{h:"#AEB5C3",e:"#AEB5C3"}},
 rule:{w:"Left out by rule",mk:"m-rule",cell:"rule",grp:"rule",c3:{f:"#FFFFFF",e:"#8A93A6",dash:[3,2]}}
};
const RES=["match","person","none","gone","other"]; // what a reading can find
const GRPW={ok:"Matches",person:"Needs a person",mismatch:"Does not match the WMS",unknown:"Not known",rule:"Left out by rule"};
const smk=(k,short)=>mk(STATES[k].mk,(short&&STATES[k].short)||STATES[k].w);

// The site clock. Day 0 is Thursday 26 November 2026, the site's today. Fixed data, never the computer's clock.
const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const dAt=o=>new Date(Date.UTC(2026,10,26+o));
const dayLong=o=>{const d=dAt(o);return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`};
const dayShort=o=>{const d=dAt(o);return `${DAYS[d.getUTCDay()].slice(0,3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0,3)}`};
const dayNum=o=>{const d=dAt(o);return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0,3)}`};
const hhmm=m=>pad(Math.floor(m/60)%24)+":"+pad(m%60);
const SITE_NOW={o:0,m:440}; // 07:20
const whenTxt=r=>!r?"No reading":r.o===0?`${hhmm(r.m)} today`:r.o===-1?`${hhmm(r.m)} yesterday`:`${dayLong(r.o)}, ${hhmm(r.m)}`;
const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
function ageTxt(r){if(!r)return "No reading";const d=(SITE_NOW.o-r.o)*1440+SITE_NOW.m-r.m;
 if(d<60)return plural(d,"minute");const h=Math.floor(d/60),m=d%60;
 if(h<24)return plural(h,"hour")+(m?" "+plural(m,"minute"):"");const dd=Math.floor(h/24),hh=h%24;return plural(dd,"day")+(hh?" "+plural(hh,"hour"):"")}
const ageMin=r=>r?(SITE_NOW.o-r.o)*1440+SITE_NOW.m-r.m:Infinity;

// Seeded numbers: the same site every time the page opens.
function hsh(i,s){let h=Math.imul((i+1)^0x9E3779B9,0x85EBCA6B)^Math.imul(s+7,0x27D4EB2F);h=Math.imul(h^(h>>>13),0xC2B2AE35);h^=h>>>16;h=Math.imul(h^(h>>>15),0x2C1B3C6D);h^=h>>>12;return (h>>>0)/4294967296}
const lab5=n=>String(n).padStart(5,"0");

// Products. 960 lines numbered 5001 to 5960, with invented names and three invented clients.
const ITEMS=[["Drinks","Oat drink 1 l","Heavy",""],["Drinks","Sparkling water 500 ml","Heavy",""],["Drinks","Still water 2 l","Heavy",""],["Drinks","Orange juice 1 l","Heavy",""],["Drinks","Apple juice 1 l","Heavy",""],["Drinks","Cola 330 ml","Medium",""],["Drinks","Tonic water 200 ml","Medium",""],["Drinks","Cold brew coffee 250 ml","Medium",""],["Drinks","Ginger beer 330 ml","Medium",""],["Drinks","Coconut water 500 ml","Medium",""],
 ["Dry food","Basmati rice 5 kg","Heavy",""],["Dry food","Penne 500 g","Medium",""],["Dry food","Porridge oats 1 kg","Medium",""],["Dry food","Plain flour 1.5 kg","Heavy",""],["Dry food","Red lentils 2 kg","Heavy",""],["Dry food","Chopped tomatoes 400 g","Heavy",""],["Dry food","Chickpeas 400 g","Heavy",""],["Dry food","Peanut butter 340 g","Medium",""],["Dry food","Cornflakes 500 g","Light",""],["Dry food","Granola 750 g","Light",""],["Dry food","Tea bags, 240","Light",""],["Dry food","Ground coffee 227 g","Light",""],["Dry food","Sunflower oil 1 l","Heavy",""],["Dry food","Sugar 1 kg","Heavy",""],["Dry food","Baked beans 415 g","Heavy",""],
 ["Household","Washing-up liquid 900 ml","Medium",""],["Household","Kitchen roll, 4 rolls","Light",""],["Household","Bin bags, 50","Light",""],["Household","Laundry pods, 38","Medium","Irritant"],["Household","Bleach 1.5 l","Heavy","Corrosive"],["Household","Dishwasher tablets, 60","Medium","Irritant"],["Household","Toilet tissue, 9 rolls","Light",""],["Household","Surface spray 750 ml","Medium","Irritant"],["Household","Oven cleaner 500 ml","Medium","Corrosive"],["Household","Air freshener 300 ml","Light","Flammable"],["Household","Fabric conditioner 1.3 l","Heavy",""],
 ["Personal care","Shampoo 400 ml","Medium",""],["Personal care","Shower gel 250 ml","Medium",""],["Personal care","Toothpaste 75 ml","Light",""],["Personal care","Deodorant 150 ml","Light","Flammable"],["Personal care","Hand soap 250 ml","Medium",""],["Personal care","Cotton pads, 100","Light",""],["Personal care","Hair spray 250 ml","Light","Flammable"],
 ["Pet","Dry dog food 12 kg","Heavy",""],["Pet","Cat litter 10 l","Heavy",""],["Pet","Wet cat food, 12 pouches","Medium",""],["Pet","Dog treats 500 g","Light",""],["Pet","Bird seed 2 kg","Medium",""]];
const VARS=[""," (own label)"," (organic)"," (value)"," (large pack)"," (multipack)"];
const CASES=[6,8,12,24];
const CLIENTS=["Client Alder","Client Birch","Client Cedar"];
const PTYPES=["Standard 1200 by 1000","Euro 1200 by 800","Hired pool pallet, blue","Hired pool pallet, red","Plastic 1200 by 1000"];

const Site=(()=>{
 let G=null;const subs=[],notes=new Map(),cache=new Map(),dayCache=new Map();
 const NL=960;
 function catalogue(){
  const C=[];for(let k=0;k<NL;k++){const it=ITEMS[k%ITEMS.length],cs=CASES[Math.floor(k/288)%4],h=hsh(k,501);
   C.push({k,no:5001+k,name:`${it[1]}${VARS[Math.floor(k/48)%6]}, case of ${cs}`,cat:it[0],weight:it[2],hazard:it[3]||"None",cases:cs,
    client:CLIENTS[h<.5?0:h<.8?1:2],vel:0})}
  // How often each line is picked. The six lines of finding F4 sit among the twenty most picked, exactly as base() says.
  const f4=base()[3].recs.map(r=>+r.says.replace(/\D/g,"")-5001),top=[58,52,49,45,43,41,40,38,37,36,35,33,32,31,29,28,27,26,25,24],at=[5,8,11,14,17,19];
  const used=new Set(f4),order=[];f4.forEach((k,j)=>{C[k].vel=top[at[j]]});
  let j=0;for(let p=0;p<20;p++){if(at.includes(p))continue;let k;do{k=(j*67+13)%NL;j++}while(used.has(k));used.add(k);C[k].vel=top[p]}
  for(let k=0;k<NL;k++)if(!used.has(k))order.push(k);
  order.sort((a,b)=>hsh(a,77)-hsh(b,77)).forEach((k,r)=>{C[k].vel=Math.round(22*Math.exp(-r/105)*10)/10});
  return C}

 function build(){
  const t0=performance.now();
  const zones=[["A","pick","Pick aisles"],["B","pick","Pick aisles"],["C","pick","Pick aisles"],["D","pick","Pick aisles"],["E","reserve","Reserve racking"],["F","block","Block stack"]].map(([id,kind,what])=>({id,kind,what,name:"Zone "+id}));
  const A=[],byId={},add=(z,n0,n1,bays,levels,kind)=>{for(let n=n0;n<=n1;n++)A.push({id:z+"-"+pad(n),zone:z,bays,levels,kind})};
  add("A",1,20,10,"ABCDE","pick");add("B",1,20,10,"ABCDE","pick");add("C",1,20,10,"ABCDE","pick");add("D",1,24,10,"ABCDE","pick");
  add("E",1,47,50,"ABCDEF","reserve");add("F",1,24,15,"A","block");
  ["A-09","A-10","A-11","A-12"].forEach(id=>{A.find(a=>a.id===id).levels="ABCDEF"});
  let N=0;A.forEach((a,k)=>{a.k=k;a.start=N;a.nl=a.levels.length;a.n=a.bays*a.nl;N+=a.n;byId[a.id]=a});
  // Last night's route, one robot, aisle by aisle. u is minutes after 22:00: the night runs from 0 to 600.
  const SEG=[["E",1,47,30,260],["F",1,22,264,285],["D",1,21,290,390],["A",1,19,397,451],["B",20,1,454,479],["C",20,3,480,490],["D",22,24,501,507]];
  SEG.forEach(([z,n0,n1,u0,u1])=>{const c=Math.abs(n1-n0)+1,st=c>1?(u1-u0)/(c-1):0;for(let k=0;k<c;k++)byId[z+"-"+pad(n0<=n1?n0+k:n0-k)].u=Math.round(u0+k*st)});
  byId["C-02"].u=491;byId["C-01"].u=492; // their usual place on the route; last night the aisles were closed
  const ai=new Uint16Array(N),bay=new Uint8Array(N),lv=new Uint8Array(N),cov=new Uint8Array(N),res=new Uint8Array(N),occ=new Uint8Array(N),fill=new Uint8Array(N),wfill=new Uint8Array(N);
  const rpl=new Uint8Array(N),f2=new Uint8Array(N),out=new Uint16Array(A.length),put=new Uint8Array(N),newl=new Uint8Array(N),why=new Uint8Array(N),chg=new Uint8Array(N),per=new Uint8Array(N),fixed=new Uint8Array(N),lag=new Uint8Array(N);
  const lab=new Uint32Array(N),wl=new Uint32Array(N),line=new Int16Array(N),qty=new Uint8Array(N),wqty=new Uint8Array(N),exp=new Uint8Array(N);
  const C=catalogue(),fast=C.slice().sort((x,y)=>y.vel-x.vel).map(c=>c.k);
  const labOf=i=>20000+(i*7919)%18700;let extra=40000;
  const I=c=>{const m=/^([A-Z])-(\d+)-(\d+)-([A-Z])$/.exec(c);if(!m)return -1;const a=byId[m[1]+"-"+m[2]];if(!a)return -1;const b=+m[3],l=a.levels.indexOf(m[4]);return b<1||b>a.bays||l<0?-1:a.start+(b-1)*a.nl+l};
  let face=0;
  for(const a of A)for(let b=1;b<=a.bays;b++)for(let l=0;l<a.nl;l++){const i=a.start+(b-1)*a.nl+l,pk=a.kind==="pick"&&l<2;ai[i]=a.k;bay[i]=b;lv[i]=l;
   const h=hsh(i,3);occ[i]=h<(a.kind==="reserve"?.84:a.kind==="block"?.8:pk?.94:.86)?1:0;
   if(pk){line[i]=(face*389)%NL;face++}else if(a.kind==="block")line[i]=fast[(a.k*7)%60];else line[i]=fast[Math.floor(Math.pow(hsh(i,6),2.2)*420)];
   const part=a.kind!=="block"&&!pk&&hsh(i,5)<.2;
   fill[i]=occ[i]?(pk?15+Math.floor(hsh(i,4)*85):part?18+Math.floor(hsh(i,4)*60):92+Math.floor(hsh(i,4)*9)):0;wfill[i]=fill[i];
   lab[i]=occ[i]?labOf(i):0;wl[i]=lab[i];exp[i]=2+Math.floor(hsh(i,8)*6);
   if(pk){wqty[i]=occ[i]?4+Math.floor(hsh(i,9)*C[line[i]].cases*4):0;const d=hsh(i,10);qty[i]=d<.08&&wqty[i]>3?Math.max(0,wqty[i]+Math.round((hsh(i,11)-.6)*14)):wqty[i]}
   else if(a.kind==="block"){wqty[i]=occ[i]?2+Math.floor(hsh(i,9)*3):0;const d=hsh(i,10);qty[i]=d<.07&&occ[i]?wqty[i]+(hsh(i,11)<.6?-1:1):wqty[i]}}
  // Site rules for slotting, kept by the generator so that Planning can check them:
  // corrosive and flammable lines only in aisles E-40 to E-47, no heavy line at the top level of reserve racking,
  // no food or drink directly below a corrosive line. A few seeded breaches are set further down.
  const HZ=C.filter(c=>c.hazard==="Corrosive"||c.hazard==="Flammable").map(c=>c.k),hzs=new Set(HZ),HZL=HZ.filter(k=>C[k].weight!=="Heavy");
  const okL=fast.filter(k=>!hzs.has(k)),okTop=okL.filter(k=>C[k].weight!=="Heavy");
  for(const a of A){if(a.kind!=="reserve")continue;const hzA=+a.id.slice(2)>=40;
   for(let j=0;j<a.n;j++){const i=a.start+j,h=hsh(i,6),top=lv[i]===a.nl-1;
    if(hzA)line[i]=(top?HZL:HZ)[Math.floor(h*(top?HZL:HZ).length)];
    else{const pool=top?okTop:okL;line[i]=pool[Math.floor(Math.pow(h,2.2)*Math.min(420,pool.length))]}}}
  const COR=C.filter(c=>c.hazard==="Corrosive").map(c=>c.k),HEAVY=C.filter(c=>c.weight==="Heavy"&&c.hazard==="None").map(c=>c.k),FOOD=C.filter(c=>c.cat==="Drinks"||c.cat==="Dry food").map(c=>c.k);
  const seedL=(cd,k)=>{const i=I(cd);occ[i]=1;fill[i]=93;lab[i]=labOf(i);wl[i]=lab[i];fixed[i]=1;line[i]=k};
  ["E-05-12-C","E-12-33-B","E-18-07-D","E-23-41-A","E-31-26-C","E-36-15-B"].forEach((cd,j)=>seedL(cd,HZ[(j*7)%HZ.length]));
  ["E-08-22-F","E-15-38-F","E-27-09-F","E-33-44-F","E-38-30-F"].forEach((cd,j)=>seedL(cd,HEAVY[(j*11)%HEAVY.length]));
  [["E-41-18-B","E-41-18-C"],["E-42-06-A","E-42-06-B"],["E-42-27-C","E-42-27-D"]].forEach(([lo,up],j)=>{seedL(up,COR[j%COR.length]);seedL(lo,FOOD[(j*13)%FOOD.length])});
  // Left out by rule
  const RULES=["Sprinkler heads block the camera's view of the top level","Quarantine lanes are counted by hand","Damaged-goods hold, kept off the robot's route","Reach-truck charging points stand in front of the bottom level"];
  const setRule=(i,r)=>{cov[i]=3;why[i]=r;fixed[i]=1};
  for(let n=44;n<=47;n++)for(let b=41;b<=50;b++)setRule(I(`E-${n}-${pad(b)}-F`),0);
  ["F-23","F-24"].forEach(id=>{const a=byId[id];for(let j=0;j<a.n;j++)setRule(a.start+j,1)});
  {const a=byId["A-20"];for(let j=0;j<a.n;j++)setRule(a.start+j,2)}
  for(let b=1;b<=10;b++)setRule(I(`D-01-${pad(b)}-A`),3);
  // Not scanned last night. Their most recent reading is from the night before.
  const MISSED=["Closed for floor cleaning, so the robot did not go in"];
  ["C-01","C-02"].forEach(id=>{const a=byId[id];a.missed=0;for(let j=0;j<a.n;j++){const i=a.start+j;cov[i]=2;why[i]=0;fixed[i]=1}});
  ["C-02-04-C","C-02-08-D"].forEach(c=>{const i=I(c);res[i]=1;occ[i]=1;fill[i]=96;lab[i]=labOf(i);wl[i]=lab[i];per[i]=3});
  // Could not scan
  const BLOCK=["A roll cage stands in front of the pick face","A roll cage below blocks the view","The load overhangs the beam at the top of the bay","A reach truck was parked in front","Pallets were waiting on the floor in front of the bay","Stretch wrap reflected the light","Netting in front of the bay","Too close to the end frame to see"];
  const setBlk=(i,r)=>{cov[i]=1;why[i]=r;fixed[i]=1};
  const F=base(),f1=F[0],f3=F[2],f4=F[3];
  const F2=new Set();F[1].recs.forEach((r,j)=>{const i=I(code("A-07",r.b,r.l));setBlk(i,j<3?0:1);occ[i]=1;F2.add(i);f2[i]=1});
  for(let j=0;j<byId["A-07"].n;j++)fixed[byId["A-07"].start+j]=1;
  setBlk(I("A-11-09-F"),2);
  for(let b=20;b<=24;b++)for(const l of "ABC")setBlk(I(`E-12-${pad(b)}-${l}`),3);
  for(let b=3;b<=5;b++)for(const l of "AB")setBlk(I(`D-09-${pad(b)}-${l}`),4);
  // Finding F1, exactly as base() defines it: eleven pallets the WMS lists as empty, nine in B-14 and two in B-12.
  const putT=new Map(),F1=new Set();
  ["B-14","B-12"].forEach(id=>{const a=byId[id];for(let j=0;j<a.n;j++){const i=a.start+j;fixed[i]=1;if(id==="B-14"){occ[i]=1;lab[i]=labOf(i);wl[i]=lab[i];fill[i]=95}}});
  const unbooked=(c,label,t)=>{const i=I(c);occ[i]=1;lab[i]=+label;wl[i]=0;res[i]=2;put[i]=1;chg[i]=1;fill[i]=97;putT.set(i,t);F1.add(i)};
  f1.recs.forEach(r=>unbooked(code("B-14",r.b,r.l),r.label,r.put));f1.other.forEach(o=>unbooked(o.loc,o.label,o.put));
  f1.empties.forEach(([b,l])=>{const i=I(code("B-14",b,l));occ[i]=0;lab[i]=0;wl[i]=0;res[i]=0});
  // F2's six pick faces hold their lines: only the view was blocked.
  // F3: part pallets of the same slow lines, 14 in C-03 and the other 14 in C-04.
  const slow=C.slice().sort((x,y)=>x.vel-y.vel).slice(0,30).map(c=>c.k);
  {const a=byId["C-03"];for(let j=0;j<a.n;j++){const i=a.start+j;fixed[i]=1;occ[i]=1;fill[i]=96;wfill[i]=96;lab[i]=labOf(i);wl[i]=lab[i]}}
  f3.recs.forEach((r,j)=>{const i=I(code("C-03",r.b,r.l)),s=parseInt(r.says);fill[i]=s-2;wfill[i]=s;line[i]=slow[j%7];exp[i]=r.b%2?2:3});
  f3.empties.forEach(([b,l])=>{const i=I(code("C-03",b,l));occ[i]=0;lab[i]=0;wl[i]=0;fill[i]=0;wfill[i]=0});
  [[1,"A"],[2,"A"],[3,"A"],[4,"A"],[5,"A"],[1,"B"],[2,"B"],[3,"B"],[4,"B"],[6,"B"],[1,"C"],[3,"C"],[4,"C"],[7,"C"]].forEach(([b,l],j)=>{const i=I(code("C-04",b,l));fixed[i]=1;occ[i]=1;lab[i]=labOf(i);wl[i]=lab[i];fill[i]=20+(j*7)%26;wfill[i]=fill[i]+2;line[i]=slow[j%7];exp[i]=f3.recs[j].b%2?2:3});
  // F4: six of the most-picked lines at the far end of D-22, and three free pick faces at the front.
  {const a=byId["D-22"];for(let j=0;j<a.n;j++){const i=a.start+j;fixed[i]=1;occ[i]=1;lab[i]=labOf(i);wl[i]=lab[i]}}
  f4.recs.forEach(r=>{const i=I(code("D-22",r.b,r.l));line[i]=+r.says.replace(/\D/g,"")-5001;fill[i]=60;wfill[i]=60});
  f4.empties.forEach(([b,l])=>{const i=I(code("D-22",b,l));occ[i]=0;lab[i]=0;wl[i]=0;fill[i]=0;wfill[i]=0;wqty[i]=0;qty[i]=0});
  // The task log's locations
  {const i=I("B-03-05-D");fixed[i]=1;occ[i]=1;wl[i]=labOf(i);lab[i]=extra++;res[i]=4;chg[i]=2}
  [I("D-04-02-A"),I("D-21-06-E")].forEach(i=>{fixed[i]=1;occ[i]=1;lab[i]=labOf(i);wl[i]=lab[i];res[i]=0});
  // Everything else: a seeded draw with exact totals, so every count on every page comes from these arrays.
  const keys=new Float64Array(N);
  const draw=(n,salt,w)=>{let m=0;for(let i=0;i<N;i++){keys[i]=Infinity;if(cov[i]===0&&!fixed[i]){const x=w(i);if(x>0){keys[i]=-Math.log(hsh(i,salt)||1e-9)/x;m++}}}
   if(!m)return [];const t=keys.slice().sort()[Math.min(n,m)-1],pick=[];for(let i=0;i<N;i++)if(keys[i]<=t)pick.push(i);
   pick.sort((x,y)=>keys[x]-keys[y]);const out=pick.slice(0,n);out.forEach(i=>{fixed[i]=1});return out};
  const zoneOf=i=>A[ai[i]].zone,kindOf=i=>A[ai[i]].kind;
  const pwf=i=>kindOf(i)==="reserve"?(lv[i]>=3?3:1.5):kindOf(i)==="block"?.8:lv[i]>=2?1:.6;
  const pw=new Float32Array(N);{let s=0,m=0;for(let i=0;i<N;i++)if(cov[i]===0){pw[i]=pwf(i);s+=pw[i];m++}for(let i=0;i<N;i++)pw[i]=pw[i]*m/s}
  draw(604,41,pwf).forEach((i,j)=>{res[i]=1;occ[i]=1;if(!lab[i]){lab[i]=labOf(i);fill[i]=94}per[i]=1+Math.floor(hsh(i,42)*5);if(j<10){put[i]=1;chg[i]=1;per[i]=1;wl[i]=lab[i]}});
  draw(93,43,i=>zoneOf(i)==="B"?7:zoneOf(i)==="D"?2:1).forEach((i,j)=>{res[i]=2;occ[i]=1;wl[i]=0;lab[i]=extra++;fill[i]=90+Math.floor(hsh(i,4)*10);
   if(j<19){put[i]=1;chg[i]=1}else chg[i]=zoneOf(i)==="B"?2+Math.floor(hsh(i,44)*6):2+Math.floor(hsh(i,44)*12)});
  draw(52,45,()=>1).forEach(i=>{res[i]=3;wl[i]=wl[i]||labOf(i);occ[i]=0;lab[i]=0;fill[i]=0;chg[i]=1+Math.floor(hsh(i,46)*10)});
  draw(15,47,()=>1).forEach((i,j)=>{res[i]=4;occ[i]=1;wl[i]=wl[i]||labOf(i);lab[i]=extra++;fill[i]=fill[i]||95;chg[i]=j<5?1:2+Math.floor(hsh(i,48)*9);if(j<5)put[i]=1});
  draw(22,49,()=>1).forEach(i=>{cov[i]=1;why[i]=5+Math.floor(hsh(i,50)*3)});
  // Last night's put-aways that matched, and older changes for the history
  draw(300,51,i=>occ[i]&&res[i]===0?1:0).forEach(i=>{put[i]=1;chg[i]=1});
  for(let i=0;i<N;i++){if(put[i]&&hsh(i,91)<.7)newl[i]=1;
   if(!chg[i]&&cov[i]!==3&&!F1.has(i)&&!F2.has(i)){const h=hsh(i,23);
    if(occ[i]&&h<.26){chg[i]=2+Math.floor(hsh(i,24)*13);if(hsh(i,26)<.68)rpl[i]=1}else if(!occ[i]&&h<.5)chg[i]=1+Math.floor(hsh(i,24)*14)}
   if(chg[i]>=2&&occ[i]&&res[i]===0&&hsh(i,25)<.08)lag[i]=1}
  [[4,"E",30,33],[9,"D",15,18]].forEach(([k,z,n0,n1])=>{for(let n=n0;n<=n1;n++)out[byId[z+"-"+pad(n)].k]|=1<<k});
  const fpk=[],fgk=[],fok=[];for(let k=0;k<32;k++){fpk.push(Math.max(0,(600-604*Math.max(0,1-k/5))/17800));fgk.push(Math.max(0,(52-52*Math.max(0,(10-k)/10))/17800));fok.push(Math.max(0,(16-16*Math.max(0,(10-k)/10))/17800))}
  const lay={zones,robots:["R1"],now:SITE_NOW,wmsRead:{o:0,m:421},night:{from:{o:-1,m:1350},to:{o:0,m:390}},
   aisles:A.map(a=>({id:a.id,zone:a.zone,bays:a.bays,levels:a.levels,kind:a.kind,scan:a.u!=null&&a.missed==null&&!(a.id==="A-20"||a.id==="F-23"||a.id==="F-24")?tOf(a.u,0):null,missed:a.missed!=null?MISSED[a.missed]:null,usual:a.u!=null?tOf(a.u,0):null})),
   jobs:SEG.map((s,j)=>({id:"J"+(j+1),robot:"R1",start:hhmm((1320+s[3])%1440),kind:"scan",aisles:A.filter(a=>a.zone===s[0]&&a.u!=null&&a.u>=Math.min(s[3],s[4])&&a.u<=Math.max(s[3],s[4])).map(a=>a.id)}))};
  G={N,A,byId,ai,bay,lv,cov,res,occ,fill,wfill,put,newl,why,chg,per,lab,wl,line,qty,wqty,exp,lag,rpl,f2,out,pw,fpk,fgk,fok,C,I,lay,putT,F1,F2,RULES,MISSED,BLOCK,ms:0};
  G.ms=Math.round(performance.now()-t0);return G}
 function tOf(u,k){const m=(1320+u)%1440;return {o:(1320+u>=1440?0:-1)-k,m}}
 const ensure=()=>G||build();
 const codeOf=i=>{const a=G.A[G.ai[i]];return `${a.id}-${pad(G.bay[i])}-${a.levels[G.lv[i]]}`};
 // The state shown for a location: coverage first, then the result of its most recent reading.
 const dst=i=>{const c=G.cov[i];return c===1?"blocked":c===2?"noscan":c===3?"rule":RES[G.res[i]]};
 const shown=i=>{const c=G.cov[i];return c===1?"blocked":c===3?"rule":RES[G.res[i]]}; // a location not scanned last night shows its older reading
 function pass(i,f){
  const c=G.cov[i],a=G.A[G.ai[i]];
  if(f.zone&&a.zone!==f.zone)return false;if(f.aisle&&a.id!==f.aisle)return false;
  if(c===3&&!(f.rule||f.state==="rule"))return false;
  if(f.night==="last"&&c!==0)return false;
  if(f.face&&!(a.kind==="pick"&&G.lv[i]<2))return false;if(f.kind&&a.kind!==f.kind)return false;
  if(f.line!=null&&G.line[i]!==f.line)return false;
  if(f.held&&!(G.occ[i]||G.wl[i]))return false;
  if(f.client&&!((G.occ[i]||G.wl[i])&&G.C[G.line[i]].client===f.client))return false;
  if(f.ptype!=null&&!((G.occ[i]||G.wl[i])&&c!==3&&pti(i)===f.ptype))return false;
  if(f.batch&&!(G.occ[i]&&batchOf(i)===f.batch))return false;
  if(f.exp!=null&&!(G.occ[i]&&hasExp(i)&&G.exp[i]===f.exp))return false;if(f.part&&!(c===0&&G.occ[i]&&G.fill[i]<50))return false;
  const s=f.state||"all",r=RES[G.res[i]];
  switch(s){
   case "all":return true;
   case "need":return (c===0||c===2)&&!!STATES[r].need;
   case "scanned":return c===0;case "blocked":return c===1;case "noscan":return c===2;case "rule":return c===3;
   case "mismatch":return (c===0||c===2)&&STATES[r].grp==="mismatch";
   case "occupied":return c===0&&G.occ[i]===1;case "empty":return c===0&&G.occ[i]===0;
   case "put":return c===0&&G.put[i]===1;case "newl":return c===0&&G.newl[i]===1;
   default:return (c===0||c===2)&&r===s}}
 const blank=()=>({n:0,st:{match:0,person:0,none:0,gone:0,other:0,blocked:0,noscan:0,rule:0},need:0,occupied:0,empty:0,unknown:0,fill:0,put:0,putOk:0,putBad:0,newl:0,stale:0});
 function addC(o,i){o.n++;const d=dst(i);o.st[d]++;const c=G.cov[i];
  if(c===2){o.stale++;if(STATES[RES[G.res[i]]].need)o.need++}else if(c===0&&STATES[d].need)o.need++;
  if(c===0){if(G.occ[i]){o.occupied++;o.fill+=G.fill[i]}else o.empty++;
   if(G.put[i]){o.put++;const r=RES[G.res[i]];if(r==="match")o.putOk++;else if(r==="none"||r==="other")o.putBad++}if(G.newl[i])o.newl++}else o.unknown++}
 // One night of one location's history, packed as state*4+occupancy (0 empty, 1 occupied, 2 not known). Night 0 is last night.
 const SN=["match","person","none","gone","other","blocked","noscan","rule"];
 function nightSt(i,k){
  const c=G.cov[i];
  if(k===0)return c===3?30:c===2?26:c===1?22:G.res[i]*4+G.occ[i];
  if(c===3)return 30;
  if(G.out[G.ai[i]]&(1<<k))return 26;
  if(G.f2[i])return k>=2&&k<=4?22:1;
  const r=G.res[i],ch=G.chg[i],o0=G.occ[i];
  if(c===2&&k===1)return r*4+o0;
  if(r===2)return k<ch?9:0;
  if(r===4)return k<ch?17:1;
  if(r===3)return k<ch?12:1;
  if(r===1&&k<(c===2?1:0)+G.per[i])return 5;
  const o=ch&&k>=ch?(G.rpl[i]?1:1-o0):o0;
  if(G.lag[i]&&k===ch-1)return 9; // put away and scanned before it was booked in, booked later
  const h=hsh(i,1000+k),fp=G.fpk[k]*G.pw[i];
  if(h<fp)return 5;
  if(h<fp+.0027)return 22;
  if(h<fp+.0027+G.fgk[k])return o?12:o;
  if(h<fp+.0027+G.fgk[k]+G.fok[k])return o?17:o;
  return o}
 function nightLab(i,k,v){if((v&3)!==1||(v>>2)===1)return 0;const r=G.res[i],ch=G.chg[i];
  if(k===0||(G.cov[i]===2&&k===1))return G.lab[i];
  if(r===4||r===3)return k<ch?G.lab[i]:G.wl[i];if(r===2)return k<ch?G.lab[i]:0;
  return ch&&k>=ch?60000+(i*13+ch)%30000:G.lab[i]||labOf2(i)}
 const labOf2=i=>20000+(i*7919)%18700;
 const pti=i=>{const pr=G.C[G.line[i]],h=hsh(i,62);return pr.client===CLIENTS[1]?(h<.8?1:4):pr.client===CLIENTS[2]?(h<.5?0:3):(h<.7?0:2)};
 const batchOf=i=>"L"+G.C[G.line[i]].no+"ABCDEFGH".charAt(Math.floor(hsh(i,63)*8)); // a batch belongs to one line
 const hasExp=i=>{const c=G.C[G.line[i]].cat;return c==="Drinks"||c==="Dry food"||c==="Pet"};
 function rec(i){
  let r=cache.get(i);if(r)return r;
  const a=G.A[G.ai[i]],b=G.bay[i],L=a.levels[G.lv[i]],cd=codeOf(i),c=G.cov[i],pr=G.C[G.line[i]],pk=a.kind==="pick"&&G.lv[i]<2;
  const k0=c===1||c===2?1:0,sh=a.kind==="reserve"?Math.floor((b-1)*5/a.bays):0;
  const at=k=>a.u!=null?tOf(a.u+sh+(k?Math.round((hsh(G.ai[i],300+k)-.5)*4):0),k):null;
  const res0=RES[G.res[i]],seen=c===3?null:at(k0),recv=seen?{o:seen.o,m:seen.m+(hsh(i,60)<.7?0:1)}:null;
  const wms=G.wl[i]?{label:lab5(G.wl[i]),text:"Pallet "+lab5(G.wl[i])}:{label:null,text:"Empty"};
  const sawTxt=st=>st==="person"?"A pallet, label not read":st==="gone"||(st==="match"&&!G.occ[i])?"Empty":"Pallet "+lab5(G.lab[i]);
  const reading=c===3?null:{seen,recv,robot:"R1",state:res0,saw:sawTxt(res0),label:res0==="person"||!G.occ[i]?null:lab5(G.lab[i]),fill:G.occ[i]?G.fill[i]:0,occ:G.occ[i]?"Occupied":"Empty"};
  const attempt=c===1?{seen:at(0),why:G.BLOCK[G.why[i]]}:null;
  const state=dst(i),show=shown(i),put=G.put[i]?(G.putT.get(i)||hhmm((1320+Math.max(0,Math.floor((a.u||300)*hsh(i,61))))%1440)):null;
  r={i,code:cd,aisle:a.id,zone:a.zone,bay:b,level:L,kind:a.kind,face:pk,state,show,stale:c===2,cov:["scanned","blocked","noscan","rule"][c],
   why:c===1?G.BLOCK[G.why[i]]:c===2?G.MISSED[G.why[i]]:c===3?G.RULES[G.why[i]]:null,
   wms,reading,attempt,age:c===3?"No reading":ageTxt(seen),ageMin:ageMin(seen),
   occ:c===0||c===2?(G.occ[i]?"Occupied":"Empty"):"Not known",fill:c===0&&G.occ[i]?G.fill[i]:null,wfill:G.wl[i]?G.wfill[i]:null,
   product:pr?{no:pr.no,name:pr.name,client:pr.client,cat:pr.cat,weight:pr.weight,hazard:pr.hazard,vel:pr.vel,cases:pr.cases}:null,
   put,newLabel:!!G.newl[i],ptype:G.occ[i]||G.wl[i]?PTYPES[pti(i)]:null,
   batch:G.occ[i]?batchOf(i):null,expiry:G.occ[i]&&hasExp(i)?MONTHS[G.exp[i]]+" 2027":null,
   cases:pk?{wms:G.wqty[i],seen:c===0?G.qty[i]:null}:null,stack:a.kind==="block"?{wms:G.wqty[i],seen:c===0?G.qty[i]:null}:null};
  r.sentence=sentence(r);
  Object.defineProperty(r,"hist",{get(){return history(i)}});
  Object.defineProperty(r,"note",{get(){return (notes.get(cd)||{}).note||""}});
  Object.defineProperty(r,"owner",{get(){return (notes.get(cd)||{}).owner||""}});
  cache.set(i,r);return r}
 function sentence(r){const rd=r.reading,t=rd&&rd.seen?hhmm(rd.seen.m):"",w=r.wms;
  const one=st=>st==="match"?(rd.occ==="Occupied"?`The robot read pallet ${rd.label} here at ${t}, the pallet the WMS lists.`:`The robot found this location empty at ${t}, as the WMS lists.`)
   :st==="person"?`The robot found a pallet here at ${t} but could not read its label. ${w.label?`The WMS lists pallet ${w.label}.`:"The WMS lists this location as empty."} A person needs to read the label.`
   :st==="none"?`The robot saw pallet ${rd.label} here at ${t}. The WMS lists this location as empty.`
   :st==="gone"?`The WMS lists pallet ${w.label} here, but the robot found the location empty at ${t}.`
   :`The robot read pallet ${rd.label} here at ${t}. The WMS lists pallet ${w.label}.`;
  if(r.cov==="rule")return `Left out by a rule: ${r.why.charAt(0).toLowerCase()+r.why.slice(1)}. The robot does not scan it, so what is here is not known.`;
  if(r.cov==="blocked")return `The robot could not see into this location at ${hhmm(r.attempt.seen.m)}: ${r.why.charAt(0).toLowerCase()+r.why.slice(1)}. What is here now is not known.`;
  if(r.cov==="noscan")return `Not scanned last night: ${r.why.charAt(0).toLowerCase()+r.why.slice(1)}. The most recent reading is from ${whenTxt(rd.seen)}. ${one(rd.state)}`;
  return one(rd.state)}
 // The last 14 readings of a location, newest first, with repeated results grouped into one entry.
 function history(i){const a=G.A[G.ai[i]],sh=a.kind==="reserve"?Math.floor((G.bay[i]-1)*5/a.bays):0,out=[];
  if(G.cov[i]===3)return {rows:[],groups:[]};
  for(let k=0;out.length<14&&k<30;k++){const v=nightSt(i,k),st=SN[v>>2];if(st==="noscan"||st==="rule")continue;const o=v&3,lb=nightLab(i,k,v);
   const seen=a.u!=null?tOf(a.u+sh+(k?Math.round((hsh(G.ai[i],300+k)-.5)*4):0),k):null;
   out.push({k,seen,state:st,occ:o===2?"Not known":o?"Occupied":"Empty",label:lb?lab5(lb):null})}
  const groups=[];out.forEach(x=>{const g=groups[groups.length-1];if(g&&g.state===x.state&&g.occ===x.occ&&g.label===x.label){g.n++;g.from=x.seen}else groups.push({state:x.state,occ:x.occ,label:x.label,n:1,from:x.seen,to:x.seen})});
  return {rows:out,groups}}
 // Site figures for one night, worked out from every location's own history so the trend and the list agree.
 function nightFig(k,zone){const key=k+"|"+(zone||"");if(dayCache.has(key))return dayCache.get(key);
  const o={k,scanned:0,blocked:0,noscan:0,rule:0,occupied:0,empty:0,fill:0,match:0,person:0,none:0,gone:0,other:0,put:0,putOk:0,putBad:0,newl:0};
  const zk=zone?G.A.filter(a=>a.zone===zone).map(a=>a.k):null,lo=zk?G.A[zk[0]].start:0,hi=zk?G.A[zk[zk.length-1]].start+G.A[zk[zk.length-1]].n:G.N;
  for(let i=lo;i<hi;i++){const v=nightSt(i,k),s=v>>2,oc=v&3;
   if(s===7){o.rule++;continue}if(s===6){o.noscan++;continue}if(s===5&&oc===2){o.blocked++;continue}
   o.scanned++;o[SN[s]]++;
   if(oc===1){o.occupied++;o.fill+=k===0||!(G.chg[i]&&k>=G.chg[i])?(G.fill[i]||90):60+Math.floor(hsh(i,64)*40)}else o.empty++;
   if(k===0?G.put[i]:G.chg[i]===k+1&&G.occ[i]){o.put++;if(s===0)o.putOk++;else if(s===2||s===4)o.putBad++;if(hsh(i,91+k*3)<.7)o.newl++}}
  dayCache.set(key,o);return o}
 function daily(n,zone){ensure();const out=[];const k14=[];
  for(let k=0;k<Math.min(n,14);k++)k14.push(nightFig(k,zone));
  // Older nights are kept only as site figures. They continue the fourteen nights above with a seeded drift.
  const base13=k14[k14.length-1];
  for(let k=0;k<n;k++){let o;
   if(k<14)o=k14[k];
   else{const d=1+(hsh(k,700)-.5)*.02+(k-13)*.0004,w=[1,.92,.88,1,1.04,1.06,1.02][(k+4)%7],x={};
    Object.keys(base13).forEach(q=>{x[q]=q==="k"?k:q==="rule"?base13.rule:Math.round(base13[q]*(q==="put"||q==="putOk"||q==="putBad"||q==="newl"?w*d:q==="none"?Math.max(.35,1-(k-13)*.004)*d:d))});o=x}
   out.push(Object.assign({o:-o.k,day:dayShort(-o.k)},o,{space:o.scanned?Math.round(o.fill/o.scanned):0,matchPct:o.scanned?Math.round(o.match/o.scanned*1000)/10:0,putAcc:o.putOk+o.putBad?Math.round(o.putOk/(o.putOk+o.putBad)*1000)/10:0,errors:o.person+o.none+o.gone+o.other}))}
  return out.reverse()}
 function searchAll(q,limit){ensure();q=String(q||"").trim();if(q.length<2)return {total:0,rows:[],q};
  const rows=[];let total=0;const push=(i,kind,text,at,len)=>{total++;if(rows.length<limit)rows.push({code:codeOf(i),kind,text,at,len})};
  const up=q.toUpperCase().replace(/\s+/g,"");
  const cm=/^[A-F](-?\d{1,2}(-\d{0,2}(-[A-F]?)?)?)?$/.test(up)||/^[A-F]-$/.test(up);
  if(cm){const norm=up.replace(/^([A-F])(\d)/,"$1-$2"),padd=norm.replace(/^([A-F]-)(\d)(?=-|$)/,"$10$2").replace(/^([A-F]-\d\d-)(\d)(?=-|$)/,"$10$2");
   for(let i=0;i<G.N;i++){if(G.cov[i]===3)continue;const c=codeOf(i);if(c.startsWith(padd))push(i,"location",c,0,padd.length);else if(c.startsWith(norm))push(i,"location",c,0,norm.length)}}
  if(/^\d{3,5}$/.test(q)){for(let i=0;i<G.N;i++){if(G.cov[i]===3&&!G.wl[i])continue;
    const L1=G.lab[i]?lab5(G.lab[i]):"",L2=G.wl[i]?lab5(G.wl[i]):"",p1=L1.indexOf(q),p2=L2.indexOf(q);
    if(p1>=0)push(i,"pallet","Pallet "+L1,7+p1,q.length);else if(p2>=0)push(i,"pallet","Listed: pallet "+L2,16+p2,q.length)}
   const ln=+q;if(ln>=5001&&ln<=5960&&q.length===4)for(let i=0;i<G.N;i++)if(G.line[i]===ln-5001&&(G.occ[i]||G.wl[i])&&G.cov[i]!==3)push(i,"product","Line "+q+", "+G.C[ln-5001].name,5,4)}
  if(!cm&&!/^\d+$/.test(q)){const lq=q.toLowerCase(),hit=G.C.filter(c=>c.name.toLowerCase().includes(lq)).map(c=>c.k),hs=new Set(hit);
   if(hs.size)for(let i=0;i<G.N;i++)if(hs.has(G.line[i])&&(G.occ[i]||G.wl[i])&&G.cov[i]!==3){const nm=G.C[G.line[i]].name;push(i,"product",nm,nm.toLowerCase().indexOf(lq),q.length)}}
  return {total,rows,q}}
 function products(f){ensure();f=f||{};const q=(f.text||"").toLowerCase();
  return G.C.filter(c=>(!q||c.name.toLowerCase().includes(q)||String(c.no).includes(q))&&(!f.client||c.client===f.client)&&(!f.cat||c.cat===f.cat)&&(!f.weight||c.weight===f.weight)&&(!f.hazard||c.hazard===f.hazard))
   .map(c=>Object.assign({},c))}
 function linesWhere(f){ensure();const m=new Map();for(let i=0;i<G.N;i++){if(!pass(i,f))continue;const k=G.line[i];if(k<0)continue;let e=m.get(k);if(!e)m.set(k,e=[]);e.push(codeOf(i))}return m}
 // ---- Safety checks: what the scan flagged for a person, and what people did about it ----
 const FPRI={tip:"High",rack:"High",pallet:"Medium",flue:"Medium",hyg:"Low"};
 const FSAW={tip:["The load at the top of the pallet leans out over the aisle","Cartons on the pallet have slid towards the aisle"],
  rack:["The front upright is bent at about knee height","The beam under this level is bent downwards","A beam safety lock is missing"],
  pallet:["A bottom board of the pallet is broken","A corner block of the pallet is split","The wrap on the load is torn"],
  hyg:["An empty pallet has been left in the location","A damaged item has been left in the location"],
  flue:["There is no gap between this pallet and the next","Two pallets are pushed together across the flue space"]};
 let FL=null;
 function flagsBuild(){ensure();if(FL)return FL;FL=[];let n=0;const story=new Set(["B-12","B-14","A-07","C-03","C-04","D-22","C-01","C-02"]);
  const add=o=>{const i=G.I(o.code);if(i<0)return;const r=rec(i),k=o.ago||0,sn=r.reading&&r.reading.seen?{o:r.reading.seen.o-k,m:r.reading.seen.m}:null;
   FL.push(Object.assign({id:"S"+pad(++n),pri:FPRI[o.kind],status:"new",saw:FSAW[o.kind][(i+n)%FSAW[o.kind].length],seen:sn,hist:[]},o))};
  const K=["rack","pallet","pallet","tip","hyg","flue","rack","pallet","hyg","flue","tip","rack","pallet","hyg","rack","flue","pallet","tip","hyg","rack","pallet","flue","hyg","rack","pallet","tip"];
  const cand=[];for(let i=0;i<G.N;i++)if(G.cov[i]===0&&G.occ[i]&&!story.has(G.A[G.ai[i]].id)&&G.res[i]===0)cand.push(i);
  cand.sort((x,y)=>hsh(x,800)-hsh(y,800)).slice(0,K.length).sort((x,y)=>x-y).forEach((i,j)=>add({kind:K[j],code:codeOf(i)}));
  const old=(kind,code,ago,status,x)=>add(Object.assign({kind,code,ago,status},x||{}));
  old("rack","E-19-24-A",1,"confirmed",{hist:[{at:"yesterday 08:40",what:"Confirmed by Sam"}]});
  old("flue","E-06-31-C",1,"confirmed",{hist:[{at:"yesterday 09:10",what:"Confirmed by Tom"}]});
  old("hyg","D-15-04-C",1,"confirmed",{hist:[{at:"yesterday 11:05",what:"Confirmed by Sam"}]});
  old("tip","A-11-09-F",2,"blind",{saw:"The load at the top of the bay overhangs the beam",owner:"Marek",hist:[{at:"Tuesday 08:50",what:"Confirmed by Sam"},{at:"yesterday 09:05",what:"Assigned to Marek: loose load in a top bay"},{at:"yesterday 10:30",what:"Marek reported it fixed: load re-strapped"},{at:"last night",what:"The scan could not see the load, so the fix is not checked"}]});
  old("pallet","D-21-06-E",2,"verified",{saw:"The wrap on the load is torn",owner:"Marek",hist:[{at:"Tuesday 08:55",what:"Confirmed by Sam"},{at:"yesterday 08:12",what:"Assigned to Marek: torn wrap on a pallet at height"},{at:"yesterday 09:40",what:"Marek reported it fixed"},{at:"last night",what:"The scan saw the wrap intact"}]});
  old("pallet","E-27-13-B",3,"dismissed",{reason:"Not a real issue: the photo misleads",hist:[{at:"Monday 08:30",what:"Dismissed by Tom: the board is intact, a shadow looked like a crack"}]});
  old("hyg","C-11-06-D",2,"dismissed",{saw:"An empty pallet has been left in the location",reason:"Within the site's limits",hist:[{at:"Tuesday 09:15",what:"Dismissed by Sam: it is a returns pallet waiting for collection"}]});
  old("flue","E-09-40-B",4,"dismissed",{reason:"Within the site's limits",hist:[{at:"Sunday 10:00",what:"Dismissed by Dan: the gap is within the site's limit"}]});
  return FL}
 const fcopy=f=>Object.assign({},f,{hist:f.hist.slice()});
 return {
  layout(){ensure();return G.lay},
  scannedOn(id,k){ensure();const a=G.byId[id];if(!a||a.u==null)return false;if(k===0)return a.missed==null;if(k<14&&(G.out[a.k]&(1<<k)))return false;return true},
  rows(f){ensure();f=f||{};const out=[];for(let i=0;i<G.N;i++){if(!pass(i,f))continue;const a=G.A[G.ai[i]];
   out.push({code:codeOf(i),aisle:a.id,zone:a.zone,kind:a.kind,bay:G.bay[i],level:a.levels[G.lv[i]],li:G.lv[i],top:G.lv[i]===a.nl-1,line:G.C[G.line[i]].no,occ:!!G.occ[i],listed:!!G.wl[i],cov:["scanned","blocked","noscan","rule"][G.cov[i]],show:shown(i),fill:G.fill[i]})}return out},
  flags(){return flagsBuild().map(fcopy)},
  flag(id){const f=flagsBuild().find(x=>x.id===id);return f?fcopy(f):null},
  review(id,p,what,at){const f=flagsBuild().find(x=>x.id===id);if(!f)return;Object.assign(f,p);if(what)f.hist.push({at,what});subs.forEach(fn=>{try{fn({flag:id,change:p})}catch(e){}})},
  location(cd){ensure();const i=G.I(String(cd||"").toUpperCase());return i<0?null:rec(i)},
  // For the site in 3D: one code a location, aisle by aisle, bay by bay, level by level, as the face of a rack shows it.
  // 0 matches, 1 empty, 2 needs a person, 3 does not match the WMS, 4 could not scan, 5 not scanned last night, 6 left out by rule
  faces(){ensure();if(G.faces)return G.faces;const codes=new Uint8Array(G.N),start=new Map();G.A.forEach(a=>start.set(a.id,a.start));
   for(let i=0;i<G.N;i++){const c=G.cov[i],r=G.res[i];codes[i]=c===2?5:c===1?4:c===3?6:r===0?(G.occ[i]?0:1):r===1?2:3}return G.faces={codes,start}},
  find(f){ensure();f=f||{};const out=[];for(let i=0;i<G.N;i++)if(pass(i,f))out.push(codeOf(i));return out},
  counts(f){ensure();f=f||{};const tot=blank(),by=f.by?{}:null;
   for(let i=0;i<G.N;i++){if(!pass(i,f))continue;addC(tot,i);if(by){const a=G.A[G.ai[i]],key=f.by==="zone"?a.zone:a.id;addC(by[key]||(by[key]=blank()),i)}}
   return by?Object.assign(tot,{by}):tot},
  daily,search:searchAll,products,linesWhere,
  line(no){ensure();const c=G.C[no-5001];return c?Object.assign({},c):null},
  clock(){return SITE_NOW},
  annotate(cd,p){const k=String(cd).toUpperCase(),o=Object.assign({},notes.get(k)||{},p);notes.set(k,o);subs.forEach(fn=>{try{fn({code:k,change:p})}catch(e){}})},
  onChange(fn){subs.push(fn)},
  buildMs(){return G?G.ms:null},
  _built(){return !!G}
 };
})();
// A few notes that people on the site have already written
Site.annotate("B-03-05-D",{note:"Reported fixed yesterday. Still the wrong pallet on this scan.",owner:"Priya"});
Site.annotate("C-02-04-C",{note:"Label torn on Monday. A reprint has been asked for.",owner:"Tom"});
Site.annotate("A-11-09-F",{note:"Load re-strapped yesterday morning.",owner:"Marek"});
