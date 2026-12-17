/* Clean-room test rig — 3D scene, HMI and control wiring.
   World units are centimetres: x along the 1.0 m box (−50 … +50, partition at 0),
   y up (0 … 50), z across (−25 … +25, front face at +25).
   The plant room (x < 0) holds the AHU and the parallel heat-recovery air-pump unit
   exactly as in the earlier model; the clean room is x > 0. */
(function(){
"use strict";
if(!window.THREE){document.querySelector('.legend').insertAdjacentHTML('beforeend','<p class="sub" style="margin-top:8px">3D library could not load.</p>');return;}

/* Stale-cache guard. GitHub Pages lets browsers keep files for up to 10 minutes, so right after an update
   an old cached page can meet this newer script (or the other way round) and the scene fails to start.
   The page names the build it belongs to; on a mismatch, load it once more under a fresh URL. */
var BUILD='2026-12-17-4';
var appEl=document.getElementById('app'), pageBuild=appEl?appEl.getAttribute('data-build'):null;
if(pageBuild!==BUILD){
  var q=new URLSearchParams(location.search);
  if(q.get('b')!==BUILD){ q.set('b',BUILD); location.replace(location.pathname+'?'+q.toString()+location.hash); return; }
  // a fresh load still brought an older page: say so instead of failing half-way
  var lg=document.querySelector('.legend');
  if(lg) lg.insertAdjacentHTML('beforeend','<p class="sub" style="margin-top:8px;color:var(--bad)">This page is an older cached copy. '+
    'Press Ctrl+Shift+R (Cmd+Shift+R on a Mac) to load the latest version.</p>');
  return;
}

/* ---------------------------------------------------------------- tokens */
var css = getComputedStyle(document.documentElement);
function tok(n){ return css.getPropertyValue(n).trim(); }
function col(n){ return new THREE.Color(tok(n)); }
var T = {};
function readTokens(){
  css = getComputedStyle(document.documentElement);
  T.fresh=col('--fresh'); T.ret=col('--return'); T.mix=col('--mix'); T.refrig=col('--refrig');
  T.scene=col('--scene'); T.floor=col('--floor'); T.metal=col('--metal');
  T.metalDark=col('--metal-dark'); T.glass=col('--glass'); T.ink=tok('--ink');
  T.panel=tok('--panel-solid'); T.inkDim=tok('--ink-dim');
  T.acrylic=col('--acrylic'); T.pcb=col('--pcb'); T.copper=col('--copper');
  T.sigIn=col('--sig-in'); T.sigOut=col('--sig-out'); T.contam=col('--contam');
  T.tCold=col('--t-cold'); T.tMid=col('--t-mid'); T.tHot=col('--t-hot');
  T.good=tok('--good'); T.warn=tok('--warn'); T.bad=tok('--bad');
  T.dark = document.documentElement.getAttribute('data-theme')==='dark' ||
    (document.documentElement.getAttribute('data-theme')!=='light' &&
     window.matchMedia('(prefers-color-scheme:dark)').matches);
}
readTokens();

/* ------------------------------------------------------------- renderer  */
var canvas = document.getElementById('scene');
var stage  = document.getElementById('stage');
var renderer = new THREE.WebGLRenderer({canvas:canvas, antialias:true, preserveDrawingBuffer:false});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio||1));
renderer.outputEncoding = THREE.sRGBEncoding;

var scene = new THREE.Scene();
scene.background = T.scene.clone();

var camera = new THREE.PerspectiveCamera(40, 2, 0.5, 2000);
var VIEWS = {
  iso:   {t:[-2,16,0],   theta:0.62, phi:1.10, r:158},
  front: {t:[0,24,0],    theta:0.0,  phi:1.45, r:118},   // the default: the whole box centred, seen from the front (r is fitted to the screen)
  top:   {t:[0,10,0],    theta:0.0,  phi:0.12, r:150},
  plant: {t:[-27,5,-1],  theta:0.34, phi:0.78, r:50},
  clean: {t:[24,20,0],   theta:0.42, phi:1.18, r:92},
  hmi:   {t:[-38,41.5,27], theta:0.0, phi:1.45, r:28}
};
var target = new THREE.Vector3().fromArray(VIEWS.front.t);
var targetGoal = target.clone();
var cam = {theta:VIEWS.front.theta, phi:VIEWS.front.phi, r:VIEWS.front.r};
var camGoal = {theta:cam.theta, phi:cam.phi, r:cam.r};
function placeCamera(){
  var sp=Math.sin(cam.phi);
  camera.position.set(target.x+cam.r*sp*Math.sin(cam.theta),
                      target.y+cam.r*Math.cos(cam.phi),
                      target.z+cam.r*sp*Math.cos(cam.theta));
  camera.lookAt(target);
}

/* ---------------------------------------------------------------- lights */
var hemi=new THREE.HemisphereLight(0xffffff,0x404a55,0.85); scene.add(hemi);
var key =new THREE.DirectionalLight(0xffffff,0.75); key.position.set(60,110,90); scene.add(key);
var fill=new THREE.DirectionalLight(0xffffff,0.30); fill.position.set(-90,40,-70); scene.add(fill);
function tuneLights(){
  hemi.intensity=T.dark?0.50:0.85; key.intensity=T.dark?0.55:0.75; fill.intensity=T.dark?0.26:0.30;
}
tuneLights();

/* ---------------------------------------------- plant group and transform */
/* The earlier model is ~40 units long (louvres to duct ends). K scales it so the
   AHU's supply and return connections meet the partition and the recovery unit's
   louvres sit on the box's left wall. */
var K=1.1, XO=-20.74, YO=5.64, ZO=3.0;
var plant=new THREE.Group(); plant.scale.setScalar(K); plant.position.set(XO,YO,ZO);
plant.userData.asm='Plant room'; scene.add(plant);
function C2W(x,y,z){ return new THREE.Vector3(XO+K*x, YO+K*y, ZO+K*z); }
function W2C(x,y,z){ return new THREE.Vector3((x-XO)/K, (y-YO)/K, (z-ZO)/K); }
function tag(o,name){ o.userData.part=name; return o; }

/* fresh-air louvre: moved to the compressor intake on the left wall (model units) */
var LZU=W2C(0,0,-14).z, LYU=W2C(0,22,0).y;

/* ======================================================================
   AHU + heat-recovery air-pump unit, in the earlier 3D model's own units; the whole
   group is scaled into the plant-room half of the box (see K, XO, YO, ZO).
   Hazardous-material design: the AHU is a single-deck 100 % fresh-air unit. There is no
   mixing box, no recirculation, no extract deck and no heat-recovery core in the AHU;
   the only exhaust path is the air-pump unit's copper plate core (non-contact).
   ====================================================================== */
/* ------------------------------------------------------------- materials */
function std(c,o){ o=o||{}; return new THREE.MeshStandardMaterial({
  color:c, metalness:o.m!==undefined?o.m:0.55, roughness:o.r!==undefined?o.r:0.45,
  transparent:!!o.t, opacity:o.o!==undefined?o.o:1, side:o.side||THREE.FrontSide,
  depthWrite:o.dw!==undefined?o.dw:true, emissive:o.e||0x000000,
  emissiveIntensity:o.ei!==undefined?o.ei:1});}

var M = {
  panel : std(T.metal.clone(), {m:0.62,r:0.34,t:true,o:0.22,side:THREE.DoubleSide,dw:false}),
  frame : std(T.metalDark.clone(), {m:0.75,r:0.32}),
  inner : std(T.metal.clone(), {m:0.40,r:0.60,side:THREE.DoubleSide}),
  copper: std(new THREE.Color('#b9712f'), {m:0.9,r:0.3}),
  fin   : std(new THREE.Color('#aab6c0'), {m:0.5,r:0.55,t:true,o:0.85,side:THREE.DoubleSide}),
  coilHot : std(new THREE.Color('#d9541a'), {m:0.35,r:0.5,e:0x5a1d00,ei:0.75,t:true,o:0.78,side:THREE.DoubleSide}),
  coilCold: std(new THREE.Color('#1878cf'), {m:0.35,r:0.5,e:0x001f3d,ei:0.75,t:true,o:0.78,side:THREE.DoubleSide}),
  coilIdle: std(new THREE.Color('#8e9aa6'), {m:0.4,r:0.6,t:true,o:0.45,side:THREE.DoubleSide}),
  filter: std(new THREE.Color('#8e9aa6'), {m:0.1,r:0.9}),
  duct  : std(T.metal.clone(), {m:0.5,r:0.5,t:true,o:0.16,side:THREE.DoubleSide,dw:false}),
  refrig: std(T.refrig.clone(), {m:0.6,r:0.35,e:0x150a30,ei:0.5}),
  base  : std(T.metalDark.clone(), {m:0.7,r:0.4})
};

/* ------------------------------------------------------------- envelope  */
var unit=new THREE.Group(); plant.add(unit); unit.userData.asm='AHU';
var explodables=[], labels=[], casingParts=[], spinners=[];
var L=20.0, H=4.6, D=3.4;
var X0=-L/2, X1=L/2, Y0=-H/2, Y1=H/2, Z0=-D/2, Z1=D/2;
var YS=-1.12, YE=1.12;          // supply deck centre line (YE: the old extract deck, now removed)
var YT=0.0;                     // roof of the single-deck 100 % fresh-air AHU
var YC=(Y0+YT)/2, HC=YT-Y0;     // casing centre line and height

/* the parallel heat-recovery air-pump unit, standing behind the AHU */
var MX0=-20.5, MX1=-9.0, MXC=(MX0+MX1)/2;
var MY=-0.6, MZ=-8.5, MH=2.6, MD=3.2;
var MZU=MZ+0.85, MZL=MZ-0.85;   // the two lanes that cross inside the core

function box(w,h,d,mat){ return new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); }
function at(o,x,y,z){ o.position.set(x,y,z); return o; }

(function frame(){
  var t=0.14, g=new THREE.Group();
  function bar(w,h,d,x,y,z){ g.add(at(box(w,h,d,M.frame),x,y,z)); }
  [[Y0,Z0],[Y0,Z1],[YT,Z0],[YT,Z1]].forEach(function(p){ bar(L,t,t,0,p[0],p[1]); });
  [[X0,Z0],[X0,Z1],[X1,Z0],[X1,Z1]].forEach(function(p){ bar(t,HC,t,p[0],YC,p[1]); });
  [[X0,Y0],[X0,YT],[X1,Y0],[X1,YT]].forEach(function(p){ bar(t,t,D,p[0],p[1],0); });
  [-9.2,-8.0,-4.1,-2.6,-1.5,1.2,3.0,5.0,6.9,8.2].forEach(function(x){
    bar(t*0.8,HC,t*0.8,x,YC,Z0); bar(t*0.8,HC,t*0.8,x,YC,Z1);
  });
  tag(g,'AHU frame'); unit.add(g);
})();

function panel(w,h,d,x,y,z,dir){
  var m=box(w,h,d,M.panel.clone()); at(m,x,y,z);
  tag(m,'AHU casing panel'); unit.add(m); casingParts.push(m);
  explodables.push({obj:m, dir:dir.clone(), base:m.position.clone(), scale:3.6});
}
panel(L,HC,0.06, 0,YC,Z1, new THREE.Vector3(0,0,1));
panel(L,HC,0.06, 0,YC,Z0, new THREE.Vector3(0,0,-1));
panel(L,0.06,D, 0,YT,0, new THREE.Vector3(0,1,0));
panel(L,0.06,D, 0,Y0,0, new THREE.Vector3(0,-1,0));

/* --- base / machine compartment --- */
(function(){
  var g=new THREE.Group();
  g.add(at(box(L,0.30,D,M.base),0,Y0-0.17,0));
  g.add(at(box(5.8,1.70,D-0.4,M.base.clone()),-5.2,Y0-1.20,0));
  var comp=new THREE.Mesh(new THREE.CylinderGeometry(0.52,0.52,1.25,28), M.frame);
  at(comp,-6.2,Y0-1.15,0.35); g.add(comp);
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.56,0.56,0.16,28),M.base),-6.2,Y0-0.48,0.35));
  g.add(at(box(0.9,0.26,0.26,M.refrig),-4.2,Y0-0.55,0.8));
  [-8.6,-3.0,3.0,8.6].forEach(function(x){
    [Z0+0.5,Z1-0.5].forEach(function(z){ g.add(at(box(0.3,0.34,0.3,M.frame),x,Y0-2.2,z)); });
  });
  tag(g,'Base, machine compartment & R32 compressor'); unit.add(g);
  labels.push({text:'Scroll compressor', sub:'R32 · inverter driven',
    anchor:new THREE.Vector3(-6.2,Y0-1.15,0.35), off:new THREE.Vector3(-1.0,-1.0,1.6)});
  labels.push({text:'4-way reversing valve', sub:'heating ⇄ cooling', tier:'aux',
    anchor:new THREE.Vector3(-4.2,Y0-0.55,0.8), off:new THREE.Vector3(1.9,-1.2,1.4)});
})();

/* --- filtration --- */
function preFilter(x,y,label,sub,tier){
  var g=new THREE.Group();
  g.add(at(box(0.09,2.05,D-0.45,M.frame),x-0.14,y,0));
  for(var i=0;i<13;i++){
    var p=at(box(0.22,0.17,D-0.6,M.filter),x,y-0.96+i*0.16,0);
    p.rotation.z=(i%2?1:-1)*0.52; g.add(p);
  }
  g.add(at(box(0.09,2.05,D-0.45,M.frame),x+0.14,y,0));
  tag(g,label); unit.add(g);
  explodables.push({obj:g, dir:new THREE.Vector3(0,y>0?1:-1,0.4).normalize(), base:new THREE.Vector3(0,0,0), scale:3.1});
  labels.push({text:label, sub:sub||'ISO Coarse 60 % panel', tier:tier,
    anchor:new THREE.Vector3(x,y,0), off:new THREE.Vector3(-0.6,y>0?1.5:-1.5,1.6)});
}
function bagFilter(x,y,label){
  var g=new THREE.Group();
  g.add(at(box(0.16,2.0,D-0.5,M.frame),x,y,0));
  for(var i=0;i<9;i++){
    var p=at(box(0.80,0.20,D-0.6,M.filter),x+0.48,y-0.88+i*0.22,0);
    p.rotation.z=(i%2?1:-1)*0.14; g.add(p);
  }
  g.add(at(box(0.10,2.0,D-0.5,M.frame),x+0.92,y,0));
  tag(g,label); unit.add(g);
  explodables.push({obj:g, dir:new THREE.Vector3(0,y>0?1:-1,0.35).normalize(), base:new THREE.Vector3(0,0,0), scale:2.6});
  labels.push({text:label, sub:'ePM1 55 % bag',
    anchor:new THREE.Vector3(x+0.45,y,0), off:new THREE.Vector3(0.7,y>0?1.5:-1.5,1.6)});
}
function hepaFilter(x,y,label){
  var g=new THREE.Group();
  g.add(at(box(0.10,2.10,D-0.40,M.frame),x-0.18,y,0));          // gasketed holding frame
  var pm=std(new THREE.Color('#cfd6dc'),{m:0.1,r:0.9,t:true,o:0.95,side:THREE.DoubleSide});
  for(var i=0;i<26;i++) g.add(at(box(0.40,1.86,0.025,pm),x+0.12,y,-1.30+i*0.104));
  g.add(at(box(0.46,0.08,D-0.45,M.frame),x+0.12,y+0.96,0));
  g.add(at(box(0.46,0.08,D-0.45,M.frame),x+0.12,y-0.96,0));
  [-1,1].forEach(function(s){
    [-1,1].forEach(function(t){
      var c=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.5,10),M.frame);
      c.rotation.z=Math.PI/2; at(c,x+0.12,y+s*0.78,t*1.28); g.add(c);   // clamping screws
    });
  });
  tag(g,label); unit.add(g);
  explodables.push({obj:g, dir:new THREE.Vector3(0,-1,0.45).normalize(), base:new THREE.Vector3(0,0,0), scale:2.8});
  labels.push({text:label, sub:'H13 · 99.95 % @ MPPS · scan-tested',
    anchor:new THREE.Vector3(x+0.1,y,0), off:new THREE.Vector3(0.9,-2.0,1.5)});
}

preFilter(-8.7, YS, 'Outdoor-air pre-filter');
preFilter(-2.0, YS, 'Panel filter', 'ISO ePM10 50 % · 100 % fresh air');
bagFilter( 0.3, YS, 'Bag filter');
hepaFilter( 7.0, YS, 'HEPA final filter');

/* --- 100 % fresh-air plenum where the mixing box and the AHU core used to be --- */
(function freshPlenum(){
  var g=new THREE.Group();
  var vm=std(T.glass.clone(),{m:0.4,r:0.6,t:true,o:0.35,side:THREE.DoubleSide});
  [-6.8,-4.6].forEach(function(x){ for(var j=0;j<4;j++){ var b=box(0.05,0.42,D-0.8,vm); at(b,x,YS-0.7+j*0.47,0); b.rotation.z=0.35; g.add(b); } });
  tag(g,'Fresh-air plenum + turning vanes'); unit.add(g);
  labels.push({text:'100 % fresh air',sub:'no mixing box · no recirculation · no exhaust in the AHU',
    anchor:new THREE.Vector3(-5.7,YS+0.6,0), off:new THREE.Vector3(-1.2,2.2,1.5)});
})();

/* --- coils --- */
function coil(x,y,id,z,sz,host){
  z=z||0; sz=sz||1; host=host||unit;
  var g=new THREE.Group();
  var fins=new THREE.InstancedMesh(new THREE.BoxGeometry(0.80,1.75,0.02), M.fin, 26);
  var mtx=new THREE.Matrix4();
  for(var i=0;i<26;i++){ mtx.makeTranslation(0,0,(-1.25+i*0.1)*sz); fins.setMatrixAt(i,mtx); }
  g.add(fins); g.userData.fins=fins;
  for(var cx=0;cx<3;cx++) for(var cy=0;cy<5;cy++){
    var t=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.055,2.7*sz,10),M.copper);
    t.rotation.x=Math.PI/2; at(t,-0.26+cx*0.26,-0.7+cy*0.35,0); g.add(t);
  }
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,1.9,14),M.copper),0,0,1.42*sz));
  g.add(at(box(1.1,1.95,(D-0.5)*sz,std(T.glass.clone(),{m:0.3,r:0.6,t:true,o:0.1,side:THREE.DoubleSide,dw:false})),0,0,0));
  g.add(at(box(1.2,0.08,(D-0.5)*sz,M.inner),0,-1.0,0));
  g.userData.id=id; tag(g,'Coil: '+id);
  g.position.set(x,y,z);
  host.add(g);
  explodables.push({obj:g, dir:new THREE.Vector3(0,y>0?1:-1,0.5).normalize(),
    base:new THREE.Vector3(x,y,z), scale:2.4});
  return g;
}
var coilPreheat = coil(-0.9, YS, 'preheat');
var coilCooling = coil( 1.9, YS, 'cooling');
var coilReheat  = coil( 3.8, YS, 'reheat');
var coilExtract = coil(-17.3, MY, 'extract', MZL, 0.52);  // lives in the recovery unit
var lblPre ={text:'Pre-heat coil', sub:'air pump condenser',
  anchor:new THREE.Vector3(-0.9,YS,0), off:new THREE.Vector3(-1.4,-1.9,1.4)};
var lblCool={text:'Cooling coil', sub:'idle in heating mode',
  anchor:new THREE.Vector3(1.9,YS,0), off:new THREE.Vector3(0.1,-2.3,1.4)};
var lblRe  ={text:'Reheat coil', sub:'idle in heating mode',
  anchor:new THREE.Vector3(3.8,YS,0), off:new THREE.Vector3(1.6,-1.9,1.4)};
var lblExt ={text:'Exhaust-air coil', sub:'air pump evaporator',
  anchor:new THREE.Vector3(-17.3,MY,MZL), off:new THREE.Vector3(-0.8,1.9,-0.8)};
labels.push(lblPre,lblCool,lblRe,lblExt);

/* --- fans --- */
function fan(x,y,dirSign,label){
  var g=new THREE.Group(), rotor=new THREE.Group();
  var hub=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.27,0.52,20),M.frame);
  hub.rotation.z=Math.PI/2; rotor.add(hub);
  var bm=std(T.metal.clone(),{m:0.65,r:0.35,side:THREE.DoubleSide});
  for(var i=0;i<9;i++){
    var a=i/9*Math.PI*2, b=box(0.26,0.92,0.07,bm);
    b.position.set(0, Math.cos(a)*0.64, Math.sin(a)*0.64);
    b.rotation.x=-a; b.rotateY(0.55*dirSign); rotor.add(b);
  }
  at(rotor,x,y,0); g.add(rotor);
  spinners.push({obj:rotor, axis:'x', rate:dirSign*5.2, id:label});
  var cone=new THREE.Mesh(new THREE.CylinderGeometry(1.08,0.78,0.5,28,1,true),
    std(T.metal.clone(),{m:0.6,r:0.4,t:true,o:0.4,side:THREE.DoubleSide}));
  cone.rotation.z=Math.PI/2; at(cone,x-dirSign*0.55,y,0); g.add(cone);
  var ring=new THREE.Mesh(new THREE.TorusGeometry(1.08,0.05,8,32),M.frame);
  ring.rotation.y=Math.PI/2; at(ring,x-dirSign*0.8,y,0); g.add(ring);
  g.add(at(box(0.5,0.42,0.42,M.frame),x+dirSign*0.45,y,0));
  g.add(at(box(1.9,0.1,0.1,M.frame),x,y-0.98,0));
  tag(g,label); unit.add(g);
  explodables.push({obj:g, dir:new THREE.Vector3(dirSign*0.6,y>0?0.8:-0.8,0.3).normalize(), base:new THREE.Vector3(0,0,0), scale:2.6});
  labels.push({text:label, sub:'EC plug fan · VSD',
    anchor:new THREE.Vector3(x,y,0), off:new THREE.Vector3(dirSign*0.5,y>0?1.6:-1.6,1.5)});
}
fan( 5.9, YS,  1, 'Supply fan');

/* --- dampers on the four openings --- */
function damper(x,y,label,sub){
  var g=new THREE.Group();
  var bm=std(T.metalDark.clone(),{m:0.7,r:0.4,side:THREE.DoubleSide});
  for(var i=0;i<6;i++){
    var b=box(0.06,0.30,D-0.7,bm); at(b,x,y-0.80+i*0.32,0); b.rotation.z=0.55; g.add(b);
  }
  g.add(at(box(0.12,0.10,D-0.6,M.frame),x,y+1.0,0));
  g.add(at(box(0.12,0.10,D-0.6,M.frame),x,y-1.0,0));
  tag(g,label); unit.add(g);
  labels.push({text:label, sub:sub, tier:'aux',
    anchor:new THREE.Vector3(x,y,0), off:new THREE.Vector3(x<0?-1.7:1.7,y>0?1.3:-1.3,1.2)});
}
damper(X0+0.2, YS, 'Fresh-air inlet', 'from the air-pump Cu core');
damper(X1-0.2, YS, 'Supply air to the clean room', 'duct connection');

/* --- ductwork --- */
var ducts=new THREE.Group(); tag(ducts,'AHU duct connections');
[[-1,YS],[1,YS]].forEach(function(p){
  var d=box(3.4,2.1,D-0.4,M.duct); at(d,p[0]*(L/2+1.7),p[1],0); ducts.add(d);
  var e=new THREE.LineSegments(new THREE.EdgesGeometry(d.geometry),
    new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.55}));
  e.position.copy(d.position); ducts.add(e);
});
unit.add(ducts);

/* --- auxiliaries --- */
var aux=new THREE.Group(); unit.add(aux);
var doors=new THREE.Group(); unit.add(doors);

(function eliminator(){
  var g=new THREE.Group();
  var bm=std(T.glass.clone(),{m:0.4,r:0.5,t:true,o:0.62,side:THREE.DoubleSide});
  for(var i=0;i<12;i++){
    var b=box(0.30,1.80,0.05,bm); at(b,2.9,YS,-1.32+i*0.24);
    b.rotation.y=(i%2?0.55:-0.55); g.add(b);
  }
  g.add(at(box(0.44,0.07,D-0.5,M.inner),2.9,YS-0.96,0));
  tag(g,'Droplet eliminator'); aux.add(g);
  explodables.push({obj:g,dir:new THREE.Vector3(0,-1,0.4).normalize(),base:new THREE.Vector3(0,0,0),scale:2.2});
  labels.push({text:'Droplet eliminator',sub:'carry-over protection',tier:'aux',
    anchor:new THREE.Vector3(2.9,YS,0),off:new THREE.Vector3(-0.2,-2.4,1.2)});
})();

function attenuator(x,y,label){
  var g=new THREE.Group();
  var sm=std(T.metal.clone(),{m:0.25,r:0.85,t:true,o:0.55,side:THREE.DoubleSide});
  for(var i=0;i<4;i++) g.add(at(box(1.30,1.86,0.22,sm),x,y,-1.05+i*0.70));
  g.add(at(box(1.34,0.07,D-0.5,M.inner),x,y+(y>0?0.98:-0.98),0));
  tag(g,label); aux.add(g);
  explodables.push({obj:g,dir:new THREE.Vector3(x>0?1:-1,0,0.3).normalize(),base:new THREE.Vector3(0,0,0),scale:2.4});
  labels.push({text:label,sub:'splitter attenuator',tier:'aux',
    anchor:new THREE.Vector3(x,y,0),off:new THREE.Vector3(x>0?1.5:-1.5,y>0?1.5:-1.5,1.2)});
}
attenuator( 8.2, YS, 'Supply attenuator');

function sensor(x,y,z,text,sub){
  var g=new THREE.Group();
  g.add(at(box(0.17,0.28,0.17,M.frame),x,y,z));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.8,8),M.frame),x,y-0.5,z));
  tag(g,'Sensor: '+text); aux.add(g);
  labels.push({text:text,sub:sub,tier:'aux',anchor:new THREE.Vector3(x,y,z),
    off:new THREE.Vector3(0,y>0?1.3:-1.4,1.1)});
}
sensor(-9.4, YS+0.85, 0.75, 'TT-109 off the Cu core', 'fresh air after the non-contact pre-cooling');
/* rig additions in the same style: the two coil-leaving sensors */
sensor(-0.25, YS+0.85, 0.75, 'TT-103 after pre-heat', 'pre-heat coil control');
sensor( 3.35, YS+0.85,-0.75, 'TT-104 off cooling coil', 'cooling coil control');

/* --- ΔP transmitters on every filter and on the supply fan (PDT-102 … 106). They sit on a sensor-hub board on the
   AHU roof (I²C mux 2, TCA9548A 0x71); silicone impulse tubes run down the front to a tap before (+) and after (−)
   each filter and the fan. Real sizes: the AHU is drawn at 1.1 cm per unit, so they look large on it. */
var PDTS=[
  /* tag, callout, sub, body x, + tap x, − tap x, body w, h, d (AHU units) */
  ['PDT-103','PDT-103 pre-filter ΔP','SDP810 · 0–500 Pa · clean 40 / final 150 Pa',-8.7,-9.3,-8.2,1.8,0.9,1.27],
  ['PDT-104','PDT-104 panel filter ΔP','SDP810 · clean 40 / final 150 Pa',-2.4,-2.5,-1.6,1.8,0.9,1.27],
  ['PDT-105','PDT-105 bag filter ΔP','SDP810 · clean 80 / final 250 Pa',0.55,0.0,1.31,1.8,0.9,1.27],
  ['PDT-106','PDT-106 supply fan ΔP','DLHR-L10D · ±2.5 kPa · fan proving',4.55,4.8,6.72,1.36,0.75,1.1],
  ['PDT-102','PDT-102 HEPA final filter ΔP','SDP810 · clean 145 / final 450 Pa',6.55,6.72,7.45,1.8,0.9,1.27]
];
var HUB={x0:-9.95,x1:8.6,y:YT+0.12,mux:-5.5};
(function ahuDpHub(){
  var g=new THREE.Group(); tag(g,'AHU sensor hub: I²C mux 2 (TCA9548A 0x71)');
  g.add(at(box(HUB.x1-HUB.x0,0.1,1.6,std(new THREE.Color('#11643c'),{m:0.3,r:0.5})),(HUB.x0+HUB.x1)/2,HUB.y-0.05,0));
  g.add(at(box(0.55,0.14,0.55,std(new THREE.Color('#1d2328'),{m:0.2,r:0.6})),HUB.mux,HUB.y+0.07,0.2));
  aux.add(g);
  labels.push({text:'AHU sensor hub',sub:'I²C mux 2 · TCA9548A 0x71 · PDT-102 … 106',tier:'aux',
    anchor:new THREE.Vector3(HUB.mux,HUB.y+0.1,0),off:new THREE.Vector3(-1.6,3.2,1.2)});
  var bodyM=std(new THREE.Color('#e9eef2'),{m:0.1,r:0.55}), lcdM=std(new THREE.Color('#123528'),{m:0.1,r:0.4,e:0x0d3a24,ei:0.6});
  var tubeM=std(new THREE.Color('#cfdde6'),{m:0,r:0.6,t:true,o:0.85}), tapM=std(T.metal.clone(),{m:0.8,r:0.3});
  var up=new THREE.Vector3(0,1,0);
  function seg(gr,a,b,r){ var d=b.clone().sub(a), L=d.length(); if(L<1e-4) return;
    var c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,L,8),tubeM);
    c.quaternion.setFromUnitVectors(up,d.normalize()); c.position.copy(a).add(b).multiplyScalar(0.5); gr.add(c); }
  PDTS.forEach(function(p,i){
    var x=p[3], w=p[6], h=p[7], d=p[8], by=HUB.y, sg=new THREE.Group();
    tag(sg,p[0]+' transmitter ('+p[2].split(' · ')[0]+')');
    sg.add(at(box(w,h,d,bodyM),x,by+h/2,0));
    sg.add(at(box(w*0.55,h*0.45,0.03,lcdM),x,by+h*0.55,d/2+0.02));            // local LCD
    aux.add(sg);
    var tb=new THREE.Group(); tag(tb,p[0]+' impulse tubes + taps');
    var zr=Z1+0.3+0.1*i, yl=YS+0.62-0.1*i;                                  // each pair on its own level, so none cross
    [[x-w*0.3,p[4]],[x+w*0.3,p[5]]].forEach(function(q){
      var a=new THREE.Vector3(q[0],by+h*0.3,d/2), b=new THREE.Vector3(q[0],by+h*0.3,zr), c=new THREE.Vector3(q[0],yl,zr),
          e=new THREE.Vector3(q[1],yl,zr), f=new THREE.Vector3(q[1],yl,Z1+0.04);
      seg(tb,a,b,0.07); seg(tb,b,c,0.07); seg(tb,c,e,0.07); seg(tb,e,f,0.07);
      var t=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.18,10),tapM); t.rotation.x=Math.PI/2; at(t,q[1],yl,Z1+0.06); tb.add(t);
    });
    aux.add(tb);
    labels.push({text:p[1],sub:p[2],tier:'aux',anchor:new THREE.Vector3(x,by+h,0),off:new THREE.Vector3((i-2)*0.5,2.1+0.7*(i%2),0.9)});
  });
})();

(function controlPanel(){
  var g=new THREE.Group();
  g.add(at(box(1.7,1.9,0.26,M.frame),9.0,YC,Z1+0.22));
  g.add(at(box(1.5,1.7,0.03,std(T.metalDark.clone(),{m:0.4,r:0.6})),9.0,YC,Z1+0.37));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.4,10),M.inner),9.7,YC,Z1+0.4));
  tag(g,'AHU control panel'); aux.add(g);
  labels.push({text:'Control panel',sub:'BMS + EC fan drives',tier:'aux',
    anchor:new THREE.Vector3(9.0,YC,Z1+0.3),off:new THREE.Vector3(1.6,1.6,1.0)});
})();

(function weatherLouvres(){
  var bm=std(T.metalDark.clone(),{m:0.6,r:0.5,side:THREE.DoubleSide});
  [[LZU,LYU]].forEach(function(q){                  // fresh-air intake only: no exhaust leaves through this wall
    var z=q[0], yy=q[1], lg=new THREE.Group(); tag(lg,'Fresh-air louvre + bird mesh');
    for(var i=0;i<6;i++){
      var b=box(0.20,0.16,1.45,bm); at(b,MX0-5.6,yy-0.55+i*0.22,z);
      b.rotation.z=0.72; lg.add(b);
    }
    var mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.45),
      std(T.metal.clone(),{m:0.6,r:0.5,t:true,o:0.3,side:THREE.DoubleSide}));
    mesh.rotation.y=Math.PI/2; at(mesh,MX0-5.45,yy,z); lg.add(mesh); ducts.add(lg);
  });
  labels.push({text:'Weather louvre + bird mesh',sub:'fresh-air compressor intake',tier:'aux',
    anchor:new THREE.Vector3(MX0-5.6,LYU,LZU),off:new THREE.Vector3(1.6,1.9,-0.8)});
  var fm=std(new THREE.Color('#5d6b78'),{m:0.1,r:0.95,t:true,o:0.85,side:THREE.DoubleSide});
  [[-1,YS],[1,YS]].forEach(function(p){
    for(var k=0;k<3;k++) ducts.add(at(box(0.07,2.2+k*0.06,D-0.3+k*0.05,fm), p[0]*(L/2+0.3+k*0.09), p[1], 0));
  });
})();

(function accessDoors(){
  var dm=new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.8});
  function door(x,y,w){
    var g=new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x-w/2,y-0.95,Z1+0.05), new THREE.Vector3(x+w/2,y-0.95,Z1+0.05),
      new THREE.Vector3(x+w/2,y+0.95,Z1+0.05), new THREE.Vector3(x-w/2,y+0.95,Z1+0.05),
      new THREE.Vector3(x-w/2,y-0.95,Z1+0.05)]);
    doors.add(new THREE.Line(g,dm));
    var h1=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.26,10),M.frame);
    h1.rotation.x=Math.PI/2; at(h1,x+w/2-0.22,y,Z1+0.13); doors.add(h1);
  }
  [[-8.6,1.5],[-5.7,2.2],[-3.3,1.9],[-0.6,2.4],[2.1,2.0],[4.6,1.9],[7.5,2.3],[9.3,1.2]]
    .forEach(function(s){ door(s[0],YS,s[1]); });
})();

/* ============ parallel heat-recovery air-pump unit (the HRV package) === */
var modUnit=new THREE.Group(); plant.add(modUnit); modUnit.userData.asm='Heat-recovery air-pump unit';
modUnit.add(coilExtract);                       // the evaporator sits in its exhaust lane
(function(){
  var ML=MX1-MX0, t2=0.12;
  var gm=std(T.metal.clone(),{m:0.62,r:0.34,t:true,o:0.20,side:THREE.DoubleSide,dw:false});
  modUnit.add(at(box(ML,MH,0.06,gm.clone()),MXC,MY,MZ+MD/2));
  modUnit.add(at(box(ML,MH,0.06,gm.clone()),MXC,MY,MZ-MD/2));
  modUnit.add(at(box(ML,0.06,MD,gm.clone()),MXC,MY+MH/2,MZ));
  modUnit.add(at(box(ML,0.06,MD,gm.clone()),MXC,MY-MH/2,MZ));
  [[MY-MH/2,MZ-MD/2],[MY-MH/2,MZ+MD/2],[MY+MH/2,MZ-MD/2],[MY+MH/2,MZ+MD/2]].forEach(function(p){
    modUnit.add(at(box(ML,t2,t2,M.frame),MXC,p[0],p[1])); });
  [[MX0,MZ-MD/2],[MX0,MZ+MD/2],[MX1,MZ-MD/2],[MX1,MZ+MD/2]].forEach(function(p){
    modUnit.add(at(box(t2,MH,t2,M.frame),p[0],MY,p[1])); });
  [[MX0,MY-MH/2],[MX0,MY+MH/2],[MX1,MY-MH/2],[MX1,MY+MH/2]].forEach(function(p){
    modUnit.add(at(box(t2,t2,MD,M.frame),p[0],p[1],MZ)); });

  // the two lanes are separated either side of the core, which is what makes the X crossing
  var dm=std(T.metal.clone(),{m:0.4,r:0.6,t:true,o:0.45,side:THREE.DoubleSide});
  modUnit.add(at(box((MXC-1.5)-MX0,MH-0.2,0.05,dm),(MX0+(MXC-1.5))/2,MY,MZ));
  modUnit.add(at(box(MX1-(MXC+1.5),MH-0.2,0.05,dm),((MXC+1.5)+MX1)/2,MY,MZ));

  // non-contact crossflow core, set on the diagonal (same look as the first design). The plates are
  // copper (Cu-ETP), polished to a surface roughness Ra ≤ 0.8 µm: smooth and cleanable, nothing sticks.
  // They stack horizontally: one stream takes the odd layers, the other the even layers, so the
  // exhaust never touches the fresh air; it only pre-cools / pre-heats it through the plates.
  var coreG=new THREE.Group();
  var cm=std(T.glass.clone(),{m:0.55,r:0.4,t:true,o:0.40,side:THREE.DoubleSide});
  for(var i=0;i<11;i++) coreG.add(at(box(2.2,0.035,2.2,cm),0,-0.95+i*0.19,0));
  coreG.add(at(box(2.2,MH-0.5,2.2,std(T.glass.clone(),{m:0.3,r:0.6,t:true,o:0.10,side:THREE.DoubleSide,dw:false})),0,0,0));
  coreG.rotation.y=Math.PI/4; at(coreG,MXC,MY,MZ); tag(coreG,'Cu plate core (Ra ≤ 0.8 µm)'); modUnit.add(coreG);
  explodables.push({obj:coreG,dir:new THREE.Vector3(0,1,0),base:new THREE.Vector3(MXC,MY,MZ),scale:2.6});
  labels.push({text:'Cu plate core',sub:'copper plates · Ra ≤ 0.8 µm · no air contact',
    anchor:new THREE.Vector3(MXC,MY+1.2,MZ),off:new THREE.Vector3(0,2.0,-1.0)});

  // inlet filters, one on each incoming lane
  function modFilter(x,z,label){
    var g=new THREE.Group();
    g.add(at(box(0.10,MH-0.5,1.45,M.frame),x-0.13,0,0));
    for(var i=0;i<9;i++){
      var p=at(box(0.22,0.15,1.35,M.filter),x,-0.62+i*0.155,0);
      p.rotation.z=(i%2?1:-1)*0.5; g.add(p);
    }
    g.add(at(box(0.10,MH-0.5,1.45,M.frame),x+0.13,0,0));
    at(g,0,MY,z); tag(g,label); modUnit.add(g);
    explodables.push({obj:g,dir:new THREE.Vector3(0,1,0),base:new THREE.Vector3(0,MY,z),scale:2.2});
    labels.push({text:label,sub:'ISO Coarse panel',tier:'aux',
      anchor:new THREE.Vector3(x,MY,z),off:new THREE.Vector3(0,1.7,-0.9)});
  }
  modFilter(MX0+1.5, MZU, 'Fresh-air filter');
  modFilter(MX1-1.5, MZU, 'Exhaust filter');

  // the two fans, both on the leaving lanes, as on the reference unit
  function modFan(x,z,dirSign,label){
    var g=new THREE.Group(), rotor=new THREE.Group();
    var hub=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,0.36,16),M.frame);
    hub.rotation.z=Math.PI/2; rotor.add(hub);
    var bm=std(T.metal.clone(),{m:0.65,r:0.35,side:THREE.DoubleSide});
    for(var i=0;i<9;i++){
      var a=i/9*Math.PI*2, b=box(0.18,0.62,0.05,bm);
      b.position.set(0,Math.cos(a)*0.44,Math.sin(a)*0.44);
      b.rotation.x=-a; b.rotateY(0.55*dirSign); rotor.add(b);
    }
    g.add(rotor); spinners.push({obj:rotor,axis:'x',rate:dirSign*5.0,id:label});
    var ring=new THREE.Mesh(new THREE.TorusGeometry(0.74,0.045,8,28),M.frame);
    ring.rotation.y=Math.PI/2; at(ring,-dirSign*0.4,0,0); g.add(ring);
    g.add(at(box(0.34,0.3,0.3,M.frame),dirSign*0.38,0,0));
    at(g,x,MY,z); tag(g,label); modUnit.add(g);
    explodables.push({obj:g,dir:new THREE.Vector3(dirSign,0.5,0).normalize(),
      base:new THREE.Vector3(x,MY,z),scale:2.2});
    labels.push({text:label,sub:'EC fan',
      anchor:new THREE.Vector3(x,MY,z),off:new THREE.Vector3(dirSign*0.8,-1.7,-0.9)});
  }
  modFan(MX1-1.5, MZL,  1, 'Tempered-air fan');
  modFan(MX0+1.4, MZL, -1, 'FAN-103 exhaust fan');

  // control box and power feed, drawn on top as on the reference
  modUnit.add(tag(at(box(1.1,0.55,0.8,M.frame),MXC+2.2,MY+MH/2+0.3,MZ+0.4),'Recovery unit control box'));
  modUnit.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.0,10),M.frame),MXC+3.1,MY+MH/2+0.5,MZ+0.4));
  labels.push({text:'Recovery unit control',sub:'interlocked with the AHU',tier:'aux',
    anchor:new THREE.Vector3(MXC+2.2,MY+MH/2+0.3,MZ+0.4),off:new THREE.Vector3(1.9,1.4,-0.6)});

  // spigots at both ends
  [[MX0-0.5,MZU],[MX0-0.5,MZL],[MX1+0.5,MZU],[MX1+0.5,MZL]].forEach(function(p){
    modUnit.add(tag(at(box(1.0,MH-0.6,1.5,M.duct),p[0],MY,p[1]),'Recovery unit spigot'));
  });

  labels.push({text:'Heat-recovery air-pump unit',sub:'the only exhaust path · non-contact pre-cooling',
    anchor:new THREE.Vector3(MXC,MY+MH/2,MZ),off:new THREE.Vector3(-3.4,2.9,-1.2)});
})();

/* --- refrigerant pipework --- */
var refrig=new THREE.Group(), refrigCurves=[];
(function(){
  function run(points,r){
    var cv=new THREE.CatmullRomCurve3(points.map(function(p){return new THREE.Vector3(p[0],p[1],p[2]);}));
    refrig.add(new THREE.Mesh(new THREE.TubeGeometry(cv,72,r||0.075,10,false),M.refrig));
    refrigCurves.push(cv); return cv;
  }
  var zf=Z1+0.35;
  run([[-6.2,Y0-0.45,0.35],[-6.2,Y0-0.30,zf],[-4.6,Y0-0.15,zf],[-2.6,Y0-0.6,zf],[-0.9,YS-1.2,zf],[-0.9,YS,Z1-0.1]]);
  run([[-0.9,YS+0.4,Z1-0.1],[-0.2,YS+0.6,zf],[0.6,Y0-0.9,zf],[1.9,YS-1.3,zf],[1.9,YS,Z1-0.1]]);
  // liquid line: coils → liquid receiver → filter-drier → sight glass → EEV → the recovery unit's exhaust coil
  run([[3.8,YS,Z1-0.1],[3.0,YS-1.3,zf],[0.9,Y0-1.3,zf],[-0.7,Y0-1.35,zf],[-1.7,Y0-1.45,zf],[-2.45,Y0-1.47,zf],[-3.2,Y0-1.5,zf],
       [-7.6,Y0-1.3,0.4],[-10.5,Y0-0.9,-3.4],[-14.5,MY-1.0,-6.6],[-17.3,MY-0.9,MZL+0.5],[-17.3,MY,MZL+0.4]]);
  // suction line back from the recovery unit, through the suction accumulator, to the compressor
  run([[-17.3,MY+0.5,MZL+0.4],[-19.8,MY+0.4,-6.4],[-15.0,MY-1.3,-4.2],
       [-9.4,Y0-1.4,-1.4],[-8.3,Y0-1.55,1.3],[-7.3,Y0-1.2,zf],[-6.7,Y0-0.5,1.3],[-6.2,Y0-0.45,0.35]],0.09);
  refrig.add(at(box(0.34,0.34,0.34,M.frame),-3.2,Y0-1.5,zf));
  labels.push({text:'Electronic expansion valve', sub:'superheat control', tier:'aux',
    anchor:new THREE.Vector3(-3.2,Y0-1.5,zf), off:new THREE.Vector3(0.4,-1.1,0.9)});

  /* Where the refrigerant comes from and where it is kept. The R32 is weighed in through the Schrader
     charging ports at commissioning (design charge ≈ 40 g) and never vented. While running, the liquid
     receiver holds the surplus liquid, and the suction accumulator catches liquid that the evaporator
     has not boiled off (mode change, defrost) so the compressor only takes in vapour. For service the
     charge is pumped down into the receiver, or recovered into a recovery cylinder. */
  var shell=std(new THREE.Color('#3d4650'),{m:0.55,r:0.45}), brass=std(new THREE.Color('#b8923a'),{m:0.85,r:0.3});
  function vessel(name,x,y,z,r,h){
    var g=new THREE.Group(); tag(g,name);
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,24),shell),x,y,z));
    [1,-1].forEach(function(sg){ var cap=new THREE.Mesh(new THREE.SphereGeometry(r,24,12,0,Math.PI*2,0,Math.PI/2),shell);
      if(sg<0) cap.rotation.x=Math.PI; at(cap,x,y+sg*h/2,z); g.add(cap); });
    return g;
  }
  // liquid receiver, with its rotalock outlet valve and a level sight glass
  var rcv=vessel('R32 liquid receiver',-0.7,Y0-1.3,zf,0.3,0.8);
  rcv.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.11,0.32,12),brass),-0.7,Y0-0.66,zf));
  var lvl=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.05,16),std(new THREE.Color('#9fd8f5'),{m:0.1,r:0.1,e:0x1d5f86,ei:0.6}));
  lvl.rotation.x=Math.PI/2; at(lvl,-0.7,Y0-1.42,zf+0.3); rcv.add(lvl);
  refrig.add(rcv);
  // suction accumulator (U-tube inside), between the 4-way valve and the compressor suction
  refrig.add(vessel('R32 suction accumulator',-7.3,Y0-1.2,zf,0.34,0.9));
  // bi-flow filter-drier and sight glass with moisture indicator, ahead of the EEV
  var dr=new THREE.Group(); tag(dr,'R32 filter-drier (bi-flow)');
  var drb=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.14,0.62,16),M.copper); drb.rotation.z=Math.PI/2; at(drb,-1.7,Y0-1.45,zf); dr.add(drb);
  refrig.add(dr);
  var sg=new THREE.Group(); tag(sg,'R32 sight glass + moisture indicator');
  sg.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.22,16),brass),-2.45,Y0-1.47,zf));
  var eye=new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,0.04,16),std(new THREE.Color('#22c55e'),{m:0.1,r:0.2,e:0x0b5a24,ei:0.8}));
  eye.rotation.x=Math.PI/2; at(eye,-2.45,Y0-1.47,zf+0.13); sg.add(eye);
  refrig.add(sg);
  // Schrader charging / service ports: liquid side on the receiver outlet, suction side at the accumulator inlet
  [['R32 charging port (liquid side)',-1.15,Y0-1.38],['R32 charging port (suction side)',-7.85,Y0-1.42]].forEach(function(c){
    var g=new THREE.Group(); tag(g,c[0]);
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,0.34,10),brass),c[1],c[2]+0.17,zf));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,0.12,12),std(new THREE.Color('#1d4ed8'),{m:0.3,r:0.5})),c[1],c[2]+0.38,zf));  // cap
    refrig.add(g);
  });
  labels.push({text:'Liquid receiver', sub:'stores the R32 charge · pump-down vessel',
    anchor:new THREE.Vector3(-0.7,Y0-0.95,zf), off:new THREE.Vector3(0.9,-1.6,1.5)});
  labels.push({text:'Suction accumulator', sub:'catches liquid · protects the compressor',
    anchor:new THREE.Vector3(-7.3,Y0-0.8,zf), off:new THREE.Vector3(-1.2,-1.7,1.5)});
  labels.push({text:'Filter-drier + sight glass', sub:'bi-flow · moisture indicator', tier:'aux',
    anchor:new THREE.Vector3(-2.1,Y0-1.45,zf), off:new THREE.Vector3(-0.2,-1.9,1.2)});
  labels.push({text:'Charging ports', sub:'Schrader valves · R32 weighed in here', tier:'aux',
    anchor:new THREE.Vector3(-1.15,Y0-1.0,zf), off:new THREE.Vector3(1.6,-0.6,1.0)});
  tag(refrig,'R32 refrigerant pipework'); unit.add(refrig);
})();

/* earlier-model labels live in model units; flag them so they are mapped to the world */
labels.forEach(function(l){ l.space='c'; });
/* ===================================================================== RIG */
var rig=new THREE.Group(); rig.userData.asm='Rig'; scene.add(rig);
var BX=50, BY=50, BZ=25, TH=0.5;                 // outer half-length, height, half-depth, acrylic
function W(x,y,z){ return new THREE.Vector3(x,y,z); }

/* -------------------------------------------------------- materials */
var MR={
  acrylic: new THREE.MeshStandardMaterial({color:T.acrylic.clone(),metalness:0,roughness:0.08,
    transparent:true,opacity:0.12,side:THREE.DoubleSide,depthWrite:false}),
  acrylicEdge: new THREE.LineBasicMaterial({color:T.acrylic.clone(),transparent:true,opacity:0.85}),
  pvc: new THREE.MeshStandardMaterial({color:T.metal.clone(),metalness:0.1,roughness:0.25,
    transparent:true,opacity:0.20,side:THREE.DoubleSide,depthWrite:false}),
  alu: std(new THREE.Color('#2b3137'),{m:0.7,r:0.4}),
  steel: std(new THREE.Color('#c9d1d8'),{m:0.85,r:0.28}),
  white: std(new THREE.Color('#eef1f4'),{m:0.1,r:0.55}),
  blue: std(new THREE.Color('#2e6db4'),{m:0.45,r:0.4}),
  black: std(new THREE.Color('#15191d'),{m:0.3,r:0.6}),
  pcb: std(T.pcb.clone(),{m:0.15,r:0.55}),
  copper: std(T.copper.clone(),{m:0.85,r:0.3}),
  chip: std(new THREE.Color('#1c1f22'),{m:0.2,r:0.5}),
  term: std(new THREE.Color('#1f8a4c'),{m:0.1,r:0.6}),
  screen: new THREE.MeshBasicMaterial({color:0xffffff}),
  led: new THREE.MeshBasicMaterial({color:0xf3f7ff})
};

/* ------------------------------------------------- acrylic enclosure */
var box3d=new THREE.Group(); box3d.userData.asm='Acrylic enclosure'; rig.add(box3d);
var wallParts=[];
function wall(name,w,h,d,x,y,z,dir){
  var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),MR.acrylic); at(m,x,y,z); tag(m,name);
  m.renderOrder=1;
  var e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),MR.acrylicEdge); m.add(e);
  box3d.add(m); wallParts.push({obj:m,dir:dir,base:m.position.clone()});
  return m;
}
wall('Acrylic base plate',2*BX,TH,2*BZ, 0,TH/2,0, W(0,-1,0));
wall('Acrylic roof',2*BX,TH,2*BZ, 0,BY-TH/2,0, W(0,1,0));
wall('Acrylic back wall',2*BX,BY-2*TH,TH, 0,BY/2,-BZ+TH/2, W(0,0,-1));
wall('Acrylic front wall',2*BX,BY-2*TH,TH, 0,BY/2,BZ-TH/2, W(0,0,1));
wall('Acrylic left wall (outdoor side)',TH,BY-2*TH,2*BZ-2*TH, -BX+TH/2,BY/2,0, W(-1,0,0));
wall('Acrylic right wall',TH,BY-2*TH,2*BZ-2*TH, BX-TH/2,BY/2,0, W(1,0,0));
var partition=wall('Acrylic partition wall',TH,BY-2*TH,2*BZ-2*TH, 0,BY/2,0, W(0,0,0));
var CEIL=40;                                         // clean-room false ceiling (underside)
wall('Clean-room false ceiling',BX-TH*1.5,TH,2*BZ-2*TH, (BX-TH/2+TH/2)/2,CEIL+TH/2,0, W(0,0.6,0));

/* aluminium base frame + levelling feet */
(function base(){
  var g=new THREE.Group(); tag(g,'Aluminium base frame'); g.userData.asm='Acrylic enclosure';
  [[0,-BZ+1],[0,BZ-1]].forEach(function(p){ g.add(at(box(2*BX,2,2,MR.alu),p[0],-1,p[1])); });
  [[-BX+1,0],[0,0],[BX-1,0]].forEach(function(p){ g.add(at(box(2,2,2*BZ-4,MR.alu),p[0],-1,p[1])); });
  [[-BX+2,-BZ+2],[-BX+2,BZ-2],[BX-2,-BZ+2],[BX-2,BZ-2]].forEach(function(p){
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.9,1.2,20),MR.black),p[0],-2.6,p[1]));
  });
  rig.add(g);
})();

/* floor grid + soft contact shadow: the same look as the earlier simulators (display only, not exported) */
var floorGrid;
(function floor(){
  var cv=document.createElement('canvas'); cv.width=cv.height=256;
  var ctx=cv.getContext('2d'), gr=ctx.createRadialGradient(128,128,10,128,128,126);
  gr.addColorStop(0,'rgba(0,0,0,0.42)'); gr.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gr; ctx.fillRect(0,0,256,256);
  var sh=new THREE.Mesh(new THREE.PlaneGeometry(160,80),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false}));
  sh.rotation.x=-Math.PI/2; sh.position.set(0,-3.18,0); sh.userData.noExport=true; scene.add(sh);
  floorGrid=new THREE.GridHelper(480,48,T.floor.clone(),T.floor.clone());
  floorGrid.material.vertexColors=false; floorGrid.material.color=T.floor.clone();
  floorGrid.material.transparent=true; floorGrid.material.opacity=0.35;
  floorGrid.position.y=-3.25; floorGrid.userData.noExport=true; scene.add(floorGrid);
})();

/* clean-room door on the front face */
(function door(){
  var g=new THREE.Group(); tag(g,'Clean-room access door'); g.userData.asm='Acrylic enclosure';
  var z=BZ+0.05, x0=30, x1=48, y0=3, y1=37;          // the pass box and the staging bench take the wall to its left
  var dm=new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.9});
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([W(x0,y0,z),W(x1,y0,z),W(x1,y1,z),W(x0,y1,z),W(x0,y0,z)]),dm));
  [y0+5,y1-5].forEach(function(y){
    var h=new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.45,4,12),MR.steel); at(h,x0+0.4,y,z+0.4); g.add(h);
  });
  var hd=at(box(0.8,6,0.8,MR.steel),x1-2.5,(y0+y1)/2,z+1.1); g.add(hd);
  g.add(at(box(0.6,0.6,1.0,MR.steel),x1-2.5,(y0+y1)/2+2.4,z+0.5));
  g.add(at(box(0.6,0.6,1.0,MR.steel),x1-2.5,(y0+y1)/2-2.4,z+0.5));
  rig.add(g);
})();

/* ------------------------------------------------------------- ducts */
var rigDucts=new THREE.Group(); rigDucts.userData.asm='Ductwork'; rig.add(rigDucts);
function roundedPath(pts,bend){
  var cp=new THREE.CurvePath(), v=pts.map(function(p){return W(p[0],p[1],p[2]);});
  var cur=v[0].clone();
  for(var i=1;i<v.length;i++){
    var a=v[i-1], b=v[i], c=v[i+1];
    if(!c){ cp.add(new THREE.LineCurve3(cur.clone(),b.clone())); break; }
    var d1=b.clone().sub(a), d2=c.clone().sub(b);
    var r=Math.min(bend, d1.length()*0.45, d2.length()*0.45);
    var p1=b.clone().sub(d1.normalize().multiplyScalar(r)), p2=b.clone().add(d2.normalize().multiplyScalar(r));
    if(cur.distanceTo(p1)>1e-3) cp.add(new THREE.LineCurve3(cur.clone(),p1));
    cp.add(new THREE.QuadraticBezierCurve3(p1,b.clone(),p2));
    cur=p2;
  }
  return cp;
}
/* Every air duct is rectangular. r is the round duct the airflow was sized for (calculations §11):
   the rectangle w × h = 2.2 r × 1.55 r has the same friction loss (Huebscher equivalent diameter
   De = 1.30 (w h)^0.625 / (w + h)^0.25 ≈ 2 r). Each straight run is one box section; sections overlap
   at the corners like mitred elbows. Width stays horizontal, height vertical; a vertical run keeps
   the width of the run before it. */
var DUCT_W=2.2, DUCT_H=1.55;
function duct(name,pts,r,mat,group,bend,wh){
  var w=wh?wh[0]:DUCT_W*r, h=wh?wh[1]:DUCT_H*r, e=Math.max(w,h)/2;     // wh: an explicit section where space is tight
  var g=new THREE.Group(); tag(g,name);
  var v=pts.map(function(p){ return W(p[0],p[1],p[2]); });
  var side=null, k;
  for(k=0;k<v.length-1;k++){ var d0=v[k+1].clone().sub(v[k]).normalize(); if(Math.abs(d0.y)<0.9){ side=W(d0.z,0,-d0.x).normalize(); break; } }
  if(!side) side=W(0,0,1);
  var edgeMat=new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.5});
  for(k=0;k<v.length-1;k++){
    var a=v[k], b=v[k+1], dv=b.clone().sub(a), L=dv.length(); if(L<1e-3) continue;
    var n=dv.clone().divideScalar(L), ax;
    if(Math.abs(n.y)<0.9){ ax=W(n.z,0,-n.x).normalize(); side=ax.clone(); } else ax=side.clone();
    var ay=new THREE.Vector3().crossVectors(n,ax).normalize();
    var e0=k>0?e:0, e1=k<v.length-2?e:0;
    var sec=new THREE.Mesh(new THREE.BoxGeometry(w,h,L+e0+e1),mat||MR.pvc);
    sec.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax,ay,n));
    sec.position.copy(a).addScaledVector(n,(L+e1-e0)/2);
    sec.userData.cad={type:'rseg',wall:0.15};
    if(!g.children.length) sec.userData.cad.duct={pts:pts.map(function(p){ return [p[0],p[1],p[2]]; }),r:r,w:w,h:h};   // centre line for the calculations
    sec.renderOrder=2; sec.add(new THREE.LineSegments(new THREE.EdgesGeometry(sec.geometry),edgeMat));
    g.add(sec);
  }
  g.userData.curve=roundedPath(pts,bend||r*1.6); g.userData.r=r; g.userData.rect=[w,h];   // reused by the duct-airflow layer
  (group||rigDucts).add(g);
  return g;
}
function rectDuct(name,w,h,d,x,y,z){
  var m=at(box(w,h,d,MR.pvc),x,y,z); m.renderOrder=2; tag(m,name);
  var e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),
    new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.55}));
  m.add(e); rigDucts.add(m); return m;
}
function flangeRing(name,x,y,z,r,axis){             // rectangular wall sleeve flange around a duct
  var w=DUCT_W*r+0.5, h=DUCT_H*r+0.5, t=0.4, g=new THREE.Group(); tag(g,name);
  g.add(at(box(t,t,w+2*t,MR.steel),0,h/2+t/2,0)); g.add(at(box(t,t,w+2*t,MR.steel),0,-h/2-t/2,0));
  g.add(at(box(t,h,t,MR.steel),0,0,w/2+t/2)); g.add(at(box(t,h,t,MR.steel),0,0,-w/2-t/2));
  if(axis==='y') g.rotation.z=Math.PI/2; else if(axis==='z') g.rotation.y=Math.PI/2;
  at(g,x,y,z); rigDucts.add(g); return g;
}

var MBIBO={bag:std(new THREE.Color('#e8f2f8'),{m:0,r:0.35,t:true,o:0.45,side:THREE.DoubleSide,dw:false}),
  pack:std(new THREE.Color('#e9edf1'),{m:0.05,r:0.9}), ring:std(new THREE.Color('#9aa7b2'),{m:0.85,r:0.3})};
/* key world points from the earlier model */
var P_AHU_OA = C2W(-13.4,YS,0), P_AHU_SUP=C2W(13.4,YS,0);
var P_HR_EXIN=C2W(MX1+0.5,MY,MZU);                     // the air-pump unit's exhaust inlet spigot (the only exhaust path)
var P_HR_TOUT=C2W(MX1+0.5,MY,MZL);                     // … and its tempered fresh-air outlet spigot
var TEMPR=[[P_HR_TOUT.x,P_HR_TOUT.y,P_HR_TOUT.z],[-24.8,P_HR_TOUT.y,P_HR_TOUT.z],[-24.8,P_HR_TOUT.y,-1.0],[-34.6,P_HR_TOUT.y,-1.0],[-34.6,P_AHU_OA.y,2.6]];
var P_HR_FRESH=C2W(MX0-1.0,MY,MZU), P_HR_EXH=C2W(MX0-1.0,MY,MZL);
/* FAN-103B (exhaust bypass) on a wall shelf beside the fresh-air compressor; the common exhaust stack at the
   front-right takes both exhausts (FAN-103 normal, FAN-103B bypass), each through a backdraft damper */
var BYP={y:22, z:-5.415, x0:-42.4, x1:-36, fx:-43.6, rx:-46.4, ty:40, sx:-7.5, sz:10, top:62, jy:45, fy:54.5};   // fy: H13 final filter on the stack
var EXR=[[P_HR_EXH.x+0.1,P_HR_EXH.y,P_HR_EXH.z],[-48.4,P_HR_EXH.y,P_HR_EXH.z],[-48.4,P_HR_EXH.y,-21],[-48.4,BYP.jy,-21],
         [BYP.sx,BYP.jy,-21],[BYP.sx,BYP.jy,BYP.sz-0.8]];
var HX=-46.5, HY=11;                                   // fresh-air header line
var COMP={x:-42.5,y:22,z:-14};                         // fresh-air compressor (volute centre)

/* fresh-air header: compressor → recovery air-pump unit + AHU */
duct('Compressor discharge',[[COMP.x,17.6,-11.3],[COMP.x,13.6,-11.3],[COMP.x-2.6,HY,-11.3],[HX+0.2,HY,-11.3]],1.1);
duct('Fresh-air header',[[HX,HY,-12.4],[HX,HY,3.4]],1.15);
/* the air-pump unit's lanes now carry all the fresh air and all the exhaust: tall, narrow sections that fit
   its spigots (1.6 × 2.2 cm), so the velocity stays near 5 m/s */
var LANE=[1.6,2.2];
duct('Header → recovery unit (fresh lane)',[[HX,HY,P_HR_FRESH.z],[HX,P_HR_FRESH.y,P_HR_FRESH.z],[P_HR_FRESH.x-0.2,P_HR_FRESH.y,P_HR_FRESH.z]],0.75,null,null,null,LANE);
duct('Core bypass: header → AHU (baseline test)',[[HX,HY,P_AHU_OA.z],[HX,P_AHU_OA.y,P_AHU_OA.z],[P_AHU_OA.x+0.3,P_AHU_OA.y,P_AHU_OA.z]],1.0);
/* the connections the earlier model drew only as air: recovery unit → AHU, and the exhaust run */
(function transfer(){
  var LNr=0.62;
  function cduct(name,pts,r,wh){
    var w=pts.map(function(p){ var v=C2W(p[0],p[1],p[2]); return [v.x,v.y,v.z]; });
    return duct(name,w,r*K,null,null,null,wh);
  }
  /* tempered air leaves the unit, runs towards the partition first, then behind the AHU to its intake,
     so it never crosses the exhaust inlet */
  duct('Tempered-air duct: recovery unit → AHU',TEMPR,LNr*K,null,null,null,LANE);
  /* the air-pump unit's exhaust no longer leaves through the outdoor wall next to the fresh-air intake:
     it climbs in the back-left corner, runs along the top of the plant room and joins the common roof
     stack at the front-right, as far from the intake as the room allows */
  duct('Exhaust: air-pump unit → roof stack',EXR,0.6*K,null,null,null,LANE);
})();
/* supply: AHU supply connection → boot → riser → through the partition → ceiling void */
var RZ=8.5, RX=-4.5, RY=44.5;
var STN={pt:28.6, p:33.2, t:36.6};                                // supply-air station heights on the riser: PT-103, PDT-107, TT/MT-105
rectDuct('Supply boot',3.0,2.32,8.7, -4.5,P_AHU_SUP.y,5.7);
/* the riser feeds the bag-in/bag-out supply terminals: ceiling terminal 1, the LAF hood over the filler, and
   ceiling terminals 2 + 3 above and just behind the operator (down-flow over the operator to exhaust terminal 3) */
var LAF={x0:25.6,x1:35.4,z0:-15.4,z1:7.4,y0:24,y1:27.6};       // unidirectional-flow hood over the filler
var NZ={x:30.0,z:-3.4,y:19.8,a:4.0};                            // LAF first-air nozzle: 40 × 40 mm outlet over the needles, exit just above the RABS
var CT={x:44.5, z:[-5.2,3.2], a:7.2, tx:39.5};                  // ceiling terminals 2 + 3: centre x, centre z's, face size, riser tee
duct('Supply riser',[[RX,P_AHU_SUP.y+1.1,RZ],[RX,RY,RZ],[0.6,RY,RZ],[8,RY,RZ],[8,RY,0],[CT.tx,RY,0]],1.4);
duct('Terminal drop 1 (ceiling)',[[14,RY,0],[14,CEIL+1.4,0]],1.0);
duct('LAF supply drop',[[30.5,RY,0],[30.5,RY-1.4,-4],[30.5,LAF.y1+0.2,-4]],1.1);
CT.z.forEach(function(z,i){                                      // tee at the end of the riser, one drop per terminal
  duct('Terminal drop '+(i+2)+' (ceiling, above the operator)',[[CT.tx,RY,0],[CT.tx,RY,z],[CT.x,RY,z],[CT.x,CEIL+1.4,z]],0.85);
});
flangeRing('Partition sleeve: supply',0,RY,RZ,1.4,'x');
/* exhaust: low-level BIBO HEPA exhaust terminals in the partition → collector → PT-102 → DV-101 →
   straight to the air-pump unit (Cu core). Nothing goes back to the AHU. */
var GRILLE=[[6.9,3],[6.9,-13]];                                // low-level exhaust terminals in the partition: centre y, z
var T3={y:4.15, z:-1, hx:51.3, dz:-26.3};                       // exhaust terminal 3: low on the right wall, behind the operator;
                                                                // its BIBO housing sits outside the wall (x hx), its duct runs outside the back wall (z dz)
var EXY=11, EXZ=P_HR_EXIN.z, DVX=-23.5;                          // exhaust main height, line, diverter position
duct('Exhaust collector A (behind the partition)',[[-1.75,9.6,GRILLE[0][1]],[-1.75,EXY,GRILLE[0][1]],[-1.75,EXY,EXZ-0.9]],0.85);
duct('Exhaust collector B (behind the partition)',[[-1.75,9.6,GRILLE[1][1]],[-1.75,EXY,GRILLE[1][1]],[-1.75,EXY,EXZ+0.9]],0.85);
duct('Exhaust collector C (right wall, behind the operator)',[[T3.hx,T3.y,T3.z-3.5],[T3.hx,T3.y,T3.dz],[-1.75,T3.y,T3.dz],[-1.75,EXY,T3.dz],[-1.75,EXY,GRILLE[1][1]]],0.85);
duct('Exhaust main: clean room → DV-101',[[-1.75,EXY,EXZ],[DVX+1.4,EXY,EXZ]],0.75,null,null,null,LANE);
duct('Exhaust: DV-101 → air-pump unit (Cu core)',[[DVX-1.4,EXY,EXZ],[-27.2,EXY,EXZ],[-27.2,P_HR_EXIN.y,EXZ],[P_HR_EXIN.x+0.45,P_HR_EXIN.y,EXZ]],0.75,null,null,null,LANE);
/* the exhaust bypass climbs from DV-101 to FAN-103B on a shelf beside the fresh-air compressor (serviced from the
   outdoor-wall side); its discharge rises and runs to the one roof stack at the front-right, far from the fresh-air
   intake (a contaminated discharge must never be drawn back into the fresh air). Every bit of exhaust has already
   passed an H14 BIBO exhaust terminal at the room wall before DV-101; above the roof, after both routes have joined,
   the H13 final filter on the stack cleans it once more before it leaves. */
duct('Exhaust bypass: DV-101 → FAN-103B',[[DVX,EXY+1.4,EXZ],[DVX,BYP.y,EXZ],[BYP.x0,BYP.y,BYP.z]],0.75,null,null,null,LANE);
duct('Bypass discharge: FAN-103B → roof stack',[[BYP.fx-1.2,BYP.y,BYP.z],[BYP.rx,BYP.y,BYP.z],[BYP.rx,BYP.ty,BYP.z],[BYP.sx,BYP.ty,BYP.z],
  [BYP.sx,BYP.ty,BYP.sz],[BYP.sx,BYP.top,BYP.sz]],0.75,null,null,null,LANE);
flangeRing('Roof sleeve: common exhaust stack',BYP.sx,BY-TH/2,BYP.sz,0.75,'y');
/* contaminated-exhaust protection: PT-102 watches the exhaust on its way to the air pump; if it carries
   particles (a release in the room, or a leaking exhaust-terminal filter) L3 throws DV-101 and the exhaust
   bypasses the air pump through FAN-103B to the common roof stack, never through the Cu core, so nothing can
   cross into the fresh air. DV-101 is spring return: with no power it rests on the bypass (fail-safe). */
var exhSafe=new THREE.Group(); exhSafe.userData.asm='Exhaust safety: PT-102 + DV-101 + FAN-103B bypass'; rig.add(exhSafe);
var DVBLADE;
(function exhaustSafety(){
  var top=EXY+LANE[1]/2;
  var pt=new THREE.Group(); tag(pt,'PT-102 exhaust particle sensor');
  pt.add(at(box(3.0,2.6,2.2,MR.white),-17,top+1.3,EXZ));
  pt.add(at(box(2.0,1.0,0.12,MR.black),-17,top+1.6,EXZ+1.12));
  pt.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,1.6,10),MR.steel),-17.8,top-0.2,EXZ));     // sample probe into the duct
  exhSafe.add(pt);
  var tt=new THREE.Group(); tag(tt,'TT-107 exhaust air T (DS18B20)');
  tt.add(at(box(0.9,0.9,0.9,MR.white),-14.2,top+0.45,EXZ)); exhSafe.add(tt);
  var dv=new THREE.Group(); tag(dv,'DV-101 diverter damper + spring-return actuator');
  dv.add(at(box(2.8,2.8,2.4,MR.steel),DVX,EXY+0.3,EXZ));
  dv.add(at(box(1.8,1.8,1.3,MR.black),DVX,EXY+0.3,EXZ+2.0));                                              // 24 V spring-return actuator
  dv.add(at(box(0.5,0.5,0.4,std(new THREE.Color('#f59e0b'),{m:0.2,r:0.5})),DVX+0.5,EXY+0.9,EXZ+2.7));     // position indicator
  DVBLADE=at(box(2.4,0.12,1.9,MR.alu),DVX,EXY+0.3,EXZ); dv.add(DVBLADE);
  exhSafe.add(dv);
  var fb=new THREE.Group(); tag(fb,'FAN-103B exhaust-bypass fan');
  fb.add(at(box(2.4,4.4,4.4,MR.blue),BYP.fx,BYP.y,BYP.z));
  var mo=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,1.6,20),MR.alu); mo.rotation.x=Math.PI/2; at(mo,BYP.fx,BYP.y,BYP.z+3.0); fb.add(mo);
  exhSafe.add(fb);
  var cap=new THREE.Mesh(new THREE.ConeGeometry(2.2,1.4,4),MR.steel); cap.rotation.y=Math.PI/4; at(cap,BYP.sx,BYP.top+1.6,BYP.sz); tag(cap,'Exhaust stack rain cap');
  /* H13 final filter on the common stack, above the roof: both exhausts (Cu core and bypass) pass it last.
     Bag-in/bag-out housing, the bag ring on the front; tapered inlet and outlet to the stack */
  var fh=new THREE.Group(); tag(fh,'Stack H13 final filter (BIBO housing)');
  fh.add(at(box(6,5,6,MR.steel),BYP.sx,BYP.fy,BYP.sz));
  [-1,1].forEach(function(d){ var t=new THREE.Mesh(new THREE.CylinderGeometry(d<0?2.9:1.2,d<0?1.2:2.9,1.2,4),MR.steel); t.rotation.y=Math.PI/4;
    at(t,BYP.sx,BYP.fy+d*3.1,BYP.sz); fh.add(t); });
  fh.add(at(box(4.6,3.6,0.3,MR.white),BYP.sx,BYP.fy,BYP.sz+3.15));                       // access cover
  var rg=new THREE.Mesh(new THREE.TorusGeometry(1.2,0.25,8,20),MR.black); at(rg,BYP.sx,BYP.fy,BYP.sz+3.4); fh.add(rg);   // bag ring
  fh.add(at(box(0.4,0.4,0.4,std(new THREE.Color('#1f9d55'),{m:0.1,r:0.5})),BYP.sx+2.6,BYP.fy+2.1,BYP.sz+3.1));        // H13 grade tag
  exhSafe.add(fh);
  var st=new THREE.Group(); tag(st,'FAN-103B wall shelf');                         // on the outdoor wall, beside FAN-101
  st.add(at(box(8,0.5,6.6,MR.alu),-45.2,BYP.y-3.25,BYP.z));
  st.add(at(box(0.5,5.5,6.6,MR.alu),-BX+TH+0.25,BYP.y-5.75,BYP.z));
  var br2=box(0.5,8,0.5,MR.alu); br2.rotation.z=-0.72; at(br2,-BX+3.9,BYP.y-6.6,BYP.z); st.add(br2);
  exhSafe.add(st);
  [['Backdraft damper: normal exhaust',BYP.sx,BYP.jy,BYP.sz-1.6,0],['Backdraft damper: exhaust bypass',BYP.sx-2,BYP.ty,BYP.z,1]].forEach(function(q){
    var g=new THREE.Group(); tag(g,q[0]); g.add(at(box(q[4]?0.5:2.0,2.6,q[4]?2.0:0.5,MR.steel),q[1],q[2],q[3]));
    var bl=box(q[4]?0.1:1.6,1.9,q[4]?1.6:0.1,MR.alu); bl.rotation[q[4]?'z':'x']=0.5; at(bl,q[1],q[2],q[3]); g.add(bl); exhSafe.add(g); });
  exhSafe.add(cap);
})();

/* --------------------------------------------- fresh-air compressor */
var compRotor=new THREE.Group();
(function compressor(){
  var g=new THREE.Group(); tag(g,'FAN-101 fresh-air compressor'); g.userData.asm='Fresh-air compressor';
  var vol=new THREE.Mesh(new THREE.CylinderGeometry(4.2,4.2,3.6,40),MR.blue); vol.rotation.z=Math.PI/2;
  at(vol,COMP.x,COMP.y,COMP.z); g.add(vol);
  // scroll outlet, tangential and downward
  g.add(at(box(3.6,5.6,3.0,MR.blue),COMP.x,COMP.y-3.0,COMP.z+2.75));
  g.add(at(box(3.0,0.5,2.4,MR.steel),COMP.x,COMP.y-5.9,COMP.z+2.75));
  // inlet bell + intake duct to the wall louvre
  var bell=new THREE.Mesh(new THREE.TorusGeometry(2.0,0.45,12,32),MR.steel); bell.rotation.y=Math.PI/2;
  at(bell,COMP.x-2.0,COMP.y,COMP.z); g.add(bell);
  var intake=box(5.0,3.4,3.4,MR.pvc); at(intake,COMP.x-4.5,COMP.y,COMP.z); intake.userData.cad={type:'rseg',wall:0.15}; g.add(intake);
  // motor on the far side
  var mot=new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.2,5.2,28),MR.alu); mot.rotation.z=Math.PI/2;
  at(mot,COMP.x+4.6,COMP.y,COMP.z); g.add(mot);
  for(var i=0;i<6;i++){
    var fn=new THREE.Mesh(new THREE.TorusGeometry(2.2,0.12,6,28),MR.alu); fn.rotation.y=Math.PI/2;
    at(fn,COMP.x+2.8+i*0.75,COMP.y,COMP.z); g.add(fn);
  }
  var cap=new THREE.Mesh(new THREE.CylinderGeometry(1.6,2.2,0.8,28),MR.black); cap.rotation.z=-Math.PI/2;
  at(cap,COMP.x+7.6,COMP.y,COMP.z); g.add(cap);
  g.add(at(box(2.0,1.2,1.6,MR.black),COMP.x+4.6,COMP.y+2.6,COMP.z));          // driver box
  g.add(at(box(3.0,2.3,2.6,MR.alu),COMP.x+4.6,COMP.y-3.35,COMP.z));            // motor foot
  // impeller (spins with the PWM speed)
  for(var b=0;b<10;b++){
    var bl=box(0.3,1.5,0.18,MR.steel), a=b/10*Math.PI*2;
    bl.position.set(0,Math.cos(a)*2.4,Math.sin(a)*2.4); bl.rotation.x=-a; bl.rotateZ(0.5); compRotor.add(bl);
  }
  compRotor.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,1.2,20),MR.steel),0,0,0));
  compRotor.children[compRotor.children.length-1].rotation.z=Math.PI/2;
  compRotor.position.set(COMP.x+0.4,COMP.y,COMP.z); g.add(compRotor);
  // wall bracket + shelf
  g.add(at(box(14.4,0.5,5.6,MR.alu),-42.3,COMP.y-4.75,COMP.z-1.8));
  g.add(at(box(0.5,6,5.6,MR.alu),-BX+TH+0.25,COMP.y-2.0,COMP.z-1.8));
  var br=box(0.5,9.2,0.5,MR.alu); br.rotation.z=-0.72; at(br,-BX+3.9,COMP.y-8.0,COMP.z-3.8); g.add(br);
  // intake hood on the outside of the left wall
  g.add(at(box(2.6,6.0,6.0,MR.steel),-BX-1.3,COMP.y+0.6,COMP.z));
  g.add(at(box(0.3,4.6,4.6,std(T.metal.clone(),{m:0.6,r:0.5,t:true,o:0.4,side:THREE.DoubleSide})),-BX-2.65,COMP.y,COMP.z));
  rig.add(g);
})();

/* ------------------------------------------------------- clean room */
var clean=new THREE.Group(); clean.userData.asm='Clean room'; rig.add(clean);
var DIFF=[[14,0]];
/* Bag-in/bag-out (BIBO) HEPA housing: stainless body, H14 pack, a clamped filter-change port with its
   PVC change bag on the ring, so a used filter is bagged out without anyone touching it. ax is the
   air direction ('x','y','z'); bag is the side the change port is on ('+x','-z' …). */
function bibo(name,cx,cy,cz,w,h,d,bag,host){
  var g=new THREE.Group(); tag(g,name);
  g.add(at(box(w,h,d,MR.steel),cx,cy,cz));
  var sx=bag[1]==='x'?(bag[0]==='+'?1:-1):0, sy=bag[1]==='y'?(bag[0]==='+'?1:-1):0, sz=bag[1]==='z'?(bag[0]==='+'?1:-1):0;
  var px=cx+sx*(w/2+0.25), py=cy+sy*(h/2+0.25), pz=cz+sz*(d/2+0.25), rr=Math.min(sx?Math.min(h,d):(sy?Math.min(w,d):Math.min(w,h)),6)*0.32;
  var ring=new THREE.Mesh(new THREE.TorusGeometry(rr,0.22,8,28),MBIBO.ring);
  if(sx) ring.rotation.y=Math.PI/2; else if(sy) ring.rotation.x=Math.PI/2;
  at(ring,px,py,pz); g.add(ring);
  var bg=new THREE.Mesh(new THREE.SphereGeometry(rr,18,12),MBIBO.bag); bg.scale.set(sx?1.4:0.95,sy?1.4:0.95,sz?1.4:0.95);
  bg.position.set(px+sx*rr*0.9,py+sy*rr*0.9-(sy?0:rr*0.25),pz+sz*rr*0.9); g.add(bg);
  var lv=box(0.35,0.35,1.6,MBIBO.ring); at(lv,px+sx*0.3+(sx?0:rr+0.6),py+sy*0.3,pz+sz*0.3); g.add(lv);   // clamp lever
  (host||clean).add(g); return g;
}
/* perforated stainless grille (round holes on a square pitch) on every terminal face */
var PERF_TEX=(function(){
  var cv=document.createElement('canvas'); cv.width=cv.height=64; var c=cv.getContext('2d');
  c.fillStyle='#e8edf1'; c.fillRect(0,0,64,64); c.fillStyle='#3a4552';
  for(var i=0;i<4;i++) for(var j=0;j<4;j++){ c.beginPath(); c.arc(8+i*16,8+j*16,4.2,0,Math.PI*2); c.fill(); }
  var t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=4; return t;
})();
function hepaFace(name,cx,cy,cz,a,b,normal,host){              // perforated grille seen from the room
  // normal 'x': a = height (y), b = width (z) · 'y': a = x, b = z · 'z': a = x, b = y
  var g=new THREE.Group(); tag(g,name);
  var tex=PERF_TEX.clone(); tex.needsUpdate=true; tex.repeat.set(Math.max(1,a/1.1),Math.max(1,b/1.1));
  var mt=new THREE.MeshStandardMaterial({map:tex,metalness:0.55,roughness:0.4});
  mt.userData.cadColor=new THREE.Color('#d4dbe1');               // the CAD export keeps a plain stainless colour
  var plate=normal==='x'?box(0.3,a,b,mt):(normal==='y'?box(a,0.3,b,mt):box(a,b,0.3,mt));
  g.add(at(plate,cx,cy,cz));
  var fr=0.5, fm=MR.steel;                                         // frame
  if(normal==='y'){ g.add(at(box(a+fr,0.4,fr,fm),cx,cy,cz-b/2)); g.add(at(box(a+fr,0.4,fr,fm),cx,cy,cz+b/2));
    g.add(at(box(fr,0.4,b,fm),cx-a/2,cy,cz)); g.add(at(box(fr,0.4,b,fm),cx+a/2,cy,cz)); }
  else if(normal==='x'){ g.add(at(box(0.4,fr,b+fr,fm),cx,cy-a/2,cz)); g.add(at(box(0.4,fr,b+fr,fm),cx,cy+a/2,cz));
    g.add(at(box(0.4,a,fr,fm),cx,cy,cz-b/2)); g.add(at(box(0.4,a,fr,fm),cx,cy,cz+b/2)); }
  (host||clean).add(g); return g;
}
/* ceiling terminal 1: H14 BIBO housing in the ceiling void, filter face flush with the false ceiling */
DIFF.forEach(function(d,i){
  bibo('Ceiling BIBO HEPA terminal '+(i+1)+' (H14)',d[0],CEIL+2.2,d[1],8.6,3.6,8.6,'+z');
  hepaFace('Ceiling terminal '+(i+1)+' face screen',d[0],CEIL-0.15,d[1],8.6,8.6,'y');
});
/* LAF hood over the vial filler: H14 BIBO pack fed with 100 % fresh air from the riser (no fan, no recirculation).
   The hood's base is closed except for a 40 × 40 mm first-air nozzle over the needles: the same 40 % of the supply
   (2.4 m³/h) leaves it at about 0.42 m/s, inside the EU GMP Annex 1 guidance of 0.36–0.54 m/s for Grade A, and the
   Ø12 mm SP-101 probe beside the needles samples isokinetically at 2.83 L/min. Clear PVC skirts guide it to the RABS. */
(function lafHood(){
  var cx=(LAF.x0+LAF.x1)/2, cz=(LAF.z0+LAF.z1)/2, w=LAF.x1-LAF.x0, d=LAF.z1-LAF.z0;
  bibo('LAF hood: H14 BIBO filter housing',cx,(LAF.y0+LAF.y1)/2,cz,w,LAF.y1-LAF.y0,d,'-z');
  var bp=new THREE.Group(); tag(bp,'LAF hood: base plate with the nozzle opening');
  var xa=cx-(w-0.6)/2, xb=cx+(w-0.6)/2, za=cz-(d-0.6)/2, zb=cz+(d-0.6)/2, h2=NZ.a/2, py=LAF.y0-0.15;
  [[xa,NZ.x-h2,za,zb],[NZ.x+h2,xb,za,zb],[NZ.x-h2,NZ.x+h2,za,NZ.z-h2],[NZ.x-h2,NZ.x+h2,NZ.z+h2,zb]].forEach(function(r){
    bp.add(at(box(r[1]-r[0],0.3,r[3]-r[2],MR.steel),(r[0]+r[1])/2,py,(r[2]+r[3])/2)); });
  clean.add(bp);
  var nz=new THREE.Group(); tag(nz,'LAF first-air nozzle 40 × 40 mm'); var nh=LAF.y0-0.3-NZ.y, ny=NZ.y+nh/2, t=0.15;
  [-1,1].forEach(function(sg){ nz.add(at(box(NZ.a+2*t,nh,t,MR.steel),NZ.x,ny,NZ.z+sg*(h2+t/2)));
                               nz.add(at(box(t,nh,NZ.a,MR.steel),NZ.x+sg*(h2+t/2),ny,NZ.z)); });
  clean.add(nz);
  hepaFace('LAF first-air nozzle: honeycomb outlet',NZ.x,NZ.y+0.15,NZ.z,NZ.a,NZ.a,'y');
  var g=new THREE.Group(); tag(g,'LAF hood: PVC skirts + hangers');
  var sk=std(new THREE.Color('#dbeef7'),{m:0.05,r:0.05,t:true,o:0.18,side:THREE.DoubleSide,dw:false});
  var sh=4.4, sy=LAF.y0-sh/2-0.3;
  [[cx,LAF.z0,w,0.15],[cx,LAF.z1,w,0.15]].forEach(function(q){ var m_=at(box(q[2],sh,q[3],sk),q[0],sy,q[1]); m_.renderOrder=2; g.add(m_); });
  [[LAF.x0,cz],[LAF.x1,cz]].forEach(function(q){ var m_=at(box(0.15,sh,d,sk),q[0],sy,q[1]); m_.renderOrder=2; g.add(m_); });
  [[LAF.x0+1,LAF.z0+1],[LAF.x0+1,LAF.z1-1],[LAF.x1-1,LAF.z0+1],[LAF.x1-1,LAF.z1-1]].forEach(function(q){
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,CEIL-LAF.y1,8),MR.steel),q[0],(CEIL+LAF.y1)/2,q[1])); });
  clean.add(g);
})();
/* ceiling terminals 2 + 3: H14 BIBO housings in the ceiling void, above and just behind the operator. Clean air comes
   down over the operator (head and shoulders first), so what the operator sheds is carried down to exhaust terminal 3
   at the foot of the wall behind them, away from the filler; the LAF hood keeps the Grade A first air over the product.
   Bagged out from the ceiling void, like terminal 1. 72 × 72 mm faces: the same face velocity as terminal 1. */
CT.z.forEach(function(z,i){
  bibo('Ceiling BIBO HEPA terminal '+(i+2)+' (H14)',CT.x,CEIL+1.9,z,CT.a,3.0,CT.a,i?'+z':'-z');
  hepaFace('Ceiling terminal '+(i+2)+' face screen',CT.x,CEIL-0.15,z,CT.a,CT.a,'y');
});
/* low-level exhaust terminals in the partition: H14 BIBO housings on the plant-room side, so a
   contaminated filter is bagged out from outside the clean room */
GRILLE.forEach(function(gr,i){
  var y=gr[0], z=gr[1];
  hepaFace('Low-level exhaust terminal '+(i+1)+' face screen',TH/2+0.2,y,z,5.4,7.0,'x');
  bibo('Exhaust BIBO HEPA terminal '+(i+1)+' (H14)',-1.6,y,z,2.6,5.4,7.0,i?'-z':'+z',rigDucts);
});
/* exhaust terminal 3: low on the right wall, right behind the operator and under ceiling terminals 2 + 3, so what the
   operator sheds is taken straight down and out. Its H14 BIBO housing is outside the wall (bagged out from outside the
   clean room); collector C runs outside the right and back walls and enters the plant room to join collector B. */
hepaFace('Low-level exhaust terminal 3 face screen',BX-TH-0.2,T3.y,T3.z,5.4,7.0,'x');
bibo('Exhaust BIBO HEPA terminal 3 (H14)',T3.hx,T3.y,T3.z,2.6,5.4,7.0,'+z',rigDucts);
(function ledPanel(){
  var m=at(box(22,0.3,6,MR.led),24,CEIL-0.25,-15); tag(m,'LED clean-room luminaire'); clean.add(m);
})();

/* ------------------------------------------------------ PCB + HMI */
var ctrl=new THREE.Group(); ctrl.userData.asm='Controls and HMI'; rig.add(ctrl);
var PCB={x0:-30,x1:-12,y0:27,y1:39,z:-BZ+TH+1.6};       // on the back wall, components face into the box
var pcbTex=(function(){
  var cv=document.createElement('canvas'); cv.width=1080; cv.height=720;
  var c=cv.getContext('2d'); pcbTex_draw(c,cv.width,cv.height);
  var t=new THREE.CanvasTexture(cv); t.anisotropy=4; return t;
})();
function pcbTex_draw(c,w,h){
  c.fillStyle='#0f5a35'; c.fillRect(0,0,w,h);
  c.strokeStyle='rgba(214,170,90,.85)'; c.lineCap='round';
  // traces: bus lines from the MCU to the edge connectors
  for(var i=0;i<16;i++){
    var x=60+i*62; c.lineWidth=5;
    c.beginPath(); c.moveTo(540,330); c.lineTo(540+(x-540)*0.4,470); c.lineTo(x,560); c.lineTo(x,h-40); c.stroke();
  }
  for(var j=0;j<6;j++){ c.lineWidth=7; c.beginPath(); c.moveTo(120+j*150,40); c.lineTo(120+j*150,150); c.lineTo(540,250); c.stroke(); }
  c.fillStyle='rgba(214,170,90,.9)';
  for(var k=0;k<16;k++){ c.beginPath(); c.arc(60+k*62,h-34,13,0,Math.PI*2); c.fill(); }
  c.fillStyle='#f1f5f2'; c.font='bold 34px IBM Plex Mono, monospace';
  c.fillText('CLEAN-ROOM RIG CTRL  v1.0',260,705-40-610);
  c.font='22px IBM Plex Mono, monospace';
  ['FT101','FT102','1W-A','1W-B','I2C','FAN101','FAN102','FAN103','SV101','CMP101','RV101','EEV101','HTR101','I2C-2','CLEAN','PDT101']
    .forEach(function(s,i){ c.save(); c.translate(52+i*62,h-60); c.rotate(-Math.PI/2); c.fillText(s,0,0); c.restore(); });
  c.fillText('ESP32-S3',470,300); c.fillText('ACS712 ×3',760,170); c.fillText('24V IN',40,120); c.fillText('HMI UART',880,60);
  c.strokeStyle='#f1f5f2'; c.lineWidth=2; c.strokeRect(14,14,w-28,h-28);
}
(function pcb(){
  var g=new THREE.Group(); tag(g,'Main controller PCB');
  var w=PCB.x1-PCB.x0, h=PCB.y1-PCB.y0, cx=(PCB.x0+PCB.x1)/2, cy=(PCB.y0+PCB.y1)/2;
  var board=new THREE.Mesh(new THREE.BoxGeometry(w,h,0.16),[MR.pcb,MR.pcb,MR.pcb,MR.pcb,
    new THREE.MeshStandardMaterial({map:pcbTex,metalness:0.15,roughness:0.55}),MR.pcb]);
  at(board,cx,cy,PCB.z); g.add(board);
  var zf=PCB.z+0.08;                                   // component side, towards the clear front wall
  function comp(mesh,x,y,dz){ mesh.position.set(x,y,zf+dz); g.add(mesh); return mesh; }
  comp(box(2.6,1.8,0.32,MR.steel),cx,cy+0.6,0.16);                         // ESP32-S3 module can
  comp(box(3.0,2.4,0.1,MR.chip),cx,cy+0.4,0.05);
  [0,1,2].forEach(function(i){                                             // ACS712 current sensors
    comp(box(0.6,0.5,0.18,MR.chip),PCB.x1-4.2+i*1.3,PCB.y1-3.5,0.09);
    comp(box(1.0,0.8,0.8,MR.term),PCB.x1-4.2+i*1.3,PCB.y1-2.0,0.4);
  });
  [0,1,2,3].forEach(function(i){                                           // MOSFET drivers + heatsinks
    comp(box(0.8,1.2,0.35,MR.chip),PCB.x0+2+i*1.6,cy+2.4,0.18);
    comp(box(1.2,1.6,0.25,MR.steel),PCB.x0+2+i*1.6,cy+3.6,0.55);
  });
  var ind=new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.7,0.7,18),MR.black); ind.rotation.x=Math.PI/2;
  comp(ind,PCB.x0+1.8,PCB.y1-2.2,0.35);                                    // buck converter
  for(var c2=0;c2<3;c2++){ var cap=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,1.0,14),MR.black);
    cap.rotation.x=Math.PI/2; comp(cap,PCB.x0+3.4+c2*0.9,PCB.y1-2.2,0.5); }
  comp(box(0.9,0.9,0.12,MR.chip),cx+3.2,cy+0.4,0.06);                      // TCA9548A I²C mux
  comp(box(16.6,0.9,0.8,MR.black),cx,PCB.y0+0.8,0.4);                      // edge connectors (harness)
  comp(box(2.4,0.9,1.0,MR.term),PCB.x0+1.8,PCB.y1-0.9,0.5);                // 24 V terminal
  comp(box(2.0,0.7,0.8,MR.black),PCB.x1-2,PCB.y1-0.8,0.4);                 // HMI header
  window.__leds=[];
  ['#22c55e','#f59e0b','#ef4444'].forEach(function(cl,i){
    var l=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.2,0.2),new THREE.MeshBasicMaterial({color:cl}));
    comp(l,cx-3+i*0.6,PCB.y1-0.8,0.1); window.__leds.push(l);
  });
  [[PCB.x0+0.6,PCB.y0+0.6],[PCB.x1-0.6,PCB.y0+0.6],[PCB.x0+0.6,PCB.y1-0.6],[PCB.x1-0.6,PCB.y1-0.6]].forEach(function(p){
    var s=new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.25,1.5,10),MR.steel); s.rotation.x=Math.PI/2;
    at(s,p[0],p[1],PCB.z-0.83); g.add(s);
  });
  ctrl.add(g);
})();
var hmiTex, hmiCanvas, hmiScreenMesh;
(function hmi(){
  var g=new THREE.Group(); tag(g,'HMI-101 7-inch touch screen');
  hmiCanvas=document.createElement('canvas'); hmiCanvas.width=800; hmiCanvas.height=450;
  hmiTex=new THREE.CanvasTexture(hmiCanvas); hmiTex.anisotropy=4;
  var face=new THREE.Group();
  face.add(at(box(17.4,10.6,1.0,MR.black),0,0,0));
  hmiScreenMesh=new THREE.Mesh(new THREE.PlaneGeometry(15.4,8.66),new THREE.MeshBasicMaterial({map:hmiTex}));
  hmiScreenMesh.position.set(0,0,0.52); face.add(hmiScreenMesh); tag(hmiScreenMesh,'HMI-101 display');
  face.position.set(-38,41.5,BZ+1.6); face.rotation.x=-0.12; g.add(face);
  [[-6,-3],[6,-3],[-6,3],[6,3]].forEach(function(p){
    var s=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,1.2,10),MR.steel); s.rotation.x=Math.PI/2;
    at(s,-38+p[0],41.5+p[1],BZ+0.6); g.add(s);
  });
  ctrl.add(g);
})();
(function psu(){
  var g=new THREE.Group(); tag(g,'24 V DC power supply');
  g.add(at(box(9,3.2,5,MR.steel),-40,TH+1.6,-20));
  for(var i=0;i<8;i++) g.add(at(box(0.25,2.4,4.2,MR.alu),-43.6+i*1.0,TH+3.3,-20));
  var cb=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,4.6,10),MR.black); cb.rotation.z=Math.PI/2;
  at(cb,-46.8,TH+1.6,-20); g.add(cb);
  ctrl.add(g);
})();
/* small sensor bodies the earlier model did not have */
(function rigSensors(){
  function body(name,w,h,d,x,y,z,mat){ var m=at(box(w,h,d,mat||MR.white),x,y,z); tag(m,name); ctrl.add(m); return m; }
  body('TT-101/MT-101 fresh-air T+RH (SHT31)',1.4,1.4,1.0,HX-1.6,HY+0.4,-1.2);
  body('FT-101 fresh-air flow (D6F)',1.6,1.2,1.2,HX-1.6,HY+0.2,1.4,MR.black);
  body('FT-102 supply airflow (D6F)',1.6,1.2,1.2,RX,20,RZ+1.9,MR.black);
  body('MT-106 room T+RH (SHT31)',3,4,1.2,44,22,-BZ+TH+0.6);
  body('PDT-101 room ΔP (SDP810)',1.2,3,2.6,TH/2+0.6,30,-19);
  var tb=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,2.4,8),MR.pvc); tb.rotation.z=Math.PI/2;
  at(tb,-0.5,30.8,-19); tag(tb,'PDT-101 reference tube'); ctrl.add(tb);
  body('TT-108 exhaust T (DS18B20)',0.8,0.8,0.8,C2W(-18.3,0,0).x,C2W(0,MY+MH/2,0).y+0.4,C2W(0,0,MZL).z);
  /* supply-air station on the riser, after the AHU and FT-102, just before the supply enters the clean room (the vial-
     filling room): PT-103 particles on an isokinetic probe, PDT-107 duct static pressure, TT-105/MT-105 T + RH */
  var fz=RZ+1.54;                                                   // the riser's front face
  body('PT-103 supply-air particle counter (SPS30)',4.1,4.1,1.2,RX,STN.pt,fz+0.75);
  var pr=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,2.2,10),MR.steel); pr.rotation.x=Math.PI/2;
  at(pr,RX,STN.pt-1.4,fz-0.4); tag(pr,'PT-103 isokinetic sample probe'); ctrl.add(pr);
  body('PDT-107 supply-duct static pressure (SDP810)',1.4,2.0,1.0,RX,STN.p,fz+0.55);
  var tp=new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,0.9,8),MR.pvc); tp.rotation.x=Math.PI/2;
  at(tp,RX-0.35,STN.p-0.5,fz-0.05); tag(tp,'PDT-107 static tap'); ctrl.add(tp);
  body('TT-105/MT-105 supply T+RH (SHT31 probe)',1.4,1.4,1.0,RX,STN.t,fz+0.55);
  var st=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.16,1.7,8),MR.steel); st.rotation.x=Math.PI/2;
  at(st,RX,STN.t,fz-0.35); tag(st,'TT-105/MT-105 probe stem'); ctrl.add(st);
})();

/* ================================================= clean-room equipment
   Human scale in the clean room is about 1:7 (the 14 cm bench is a 1 m bench),
   so the operator is 25 cm tall and the machine sizes follow from that. */
var CR={};                                         // animated parts, driven by updateCleanRoom()

/* staging bench on the front wall, right beside the pass box: material goes pass box → bench → filler
   infeed in a few steps, and the bench stays out of the air path to the low-level exhausts
   (at the back-left it stood right in front of exhaust terminal 2) */
(function bench(){
  var g=new THREE.Group(); tag(g,'Staging bench + vial tray');
  var x=23, z=19.6, h=13;
  g.add(at(box(12,0.6,8,MR.steel),x,h,z));
  g.add(at(box(10.6,0.4,6.4,MR.steel),x,4,z));
  [[-5.4,-3.4],[-5.4,3.4],[5.4,-3.4],[5.4,3.4]].forEach(function(p){
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.45,h-0.5,12),MR.steel),x+p[0],(h-0.5)/2+0.5,z+p[1]));
  });
  g.add(at(box(7,0.5,4.4,MR.white),x-1.0,h+0.55,z));
  var vg=std(new THREE.Color('#bfe6ff'),{m:0.1,r:0.1,t:true,o:0.6});
  for(var i=0;i<4;i++) for(var j=0;j<2;j++)
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,1.6,14),vg),x-4.1+i*1.5,h+1.6,z-1.0+j*2.0));
  clean.add(g);
})();

/* ------------------------------------------------ pass box (stand-alone, not wired to the rig PCB) */
var PBX={x0:6,x1:16,y0:12.5,y1:22.5,zi:18,zo:28};   // body; the front wall sits at z 24.5…25
(function passBox(){
  var g=new THREE.Group(); tag(g,'Pass box'); g.userData.asm='Clean room';
  var cx=(PBX.x0+PBX.x1)/2, cy=(PBX.y0+PBX.y1)/2, cz=(PBX.zi+PBX.zo)/2;
  var W_=PBX.x1-PBX.x0, H_=PBX.y1-PBX.y0, D_=PBX.zo-PBX.zi, t=0.3;
  // stainless shell, open at both ends for the doors
  g.add(at(box(W_,t,D_,MR.steel),cx,PBX.y1-t/2,cz));
  g.add(at(box(W_,t,D_,MR.steel),cx,PBX.y0+t/2,cz));
  g.add(at(box(t,H_,D_,MR.steel),PBX.x0+t/2,cy,cz));
  g.add(at(box(t,H_,D_,MR.steel),PBX.x1-t/2,cy,cz));
  // wall flange on both faces of the acrylic
  [BZ-TH-0.15,BZ+0.15].forEach(function(z){
    g.add(at(box(W_+2,0.6,0.3,MR.steel),cx,PBX.y1+0.7,z)); g.add(at(box(W_+2,0.6,0.3,MR.steel),cx,PBX.y0-0.7,z));
    g.add(at(box(0.6,H_+2,0.3,MR.steel),PBX.x0-0.7,cy,z)); g.add(at(box(0.6,H_+2,0.3,MR.steel),PBX.x1+0.7,cy,z));
  });
  // perforated shelf and a transfer container on it
  g.add(at(box(W_-0.8,0.25,D_-1.2,MR.white),cx,PBX.y0+2.6,cz));
  CR.pbItem=at(box(3.2,2.0,2.6,std(new THREE.Color('#d9e6f2'),{m:0.1,r:0.5})),cx,PBX.y0+3.8,cz+1.5); g.add(CR.pbItem);
  // UV lamp under the roof
  CR.uvMat=new THREE.MeshStandardMaterial({color:new THREE.Color('#b9a6ff'),emissive:new THREE.Color('#7c4dff'),emissiveIntensity:0.05});
  var uv=new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.25,D_-2,12),CR.uvMat); uv.rotation.x=Math.PI/2;
  at(uv,cx,PBX.y1-0.9,cz); g.add(uv);
  // two doors on vertical hinges, each with a window and handle
  function door(z,dirZ,name){
    var piv=new THREE.Group(); piv.position.set(PBX.x0+0.2,cy,z);
    var d=new THREE.Group(); tag(d,name);
    d.add(at(box(W_-0.4,H_-0.4,0.3,MR.steel),(W_-0.4)/2,0,0));
    d.add(at(box(W_-4.4,H_-4.6,0.36,std(new THREE.Color('#cfe8f5'),{m:0.1,r:0.05,t:true,o:0.45})),(W_-0.4)/2,0.4,0));
    d.add(at(box(0.5,2.6,0.5,MR.alu),W_-1.6,0,dirZ*0.45));
    piv.add(d); g.add(piv); return piv;
  }
  CR.pbOuter=door(PBX.zo+0.15,1,'Pass box outer door');
  CR.pbInner=door(PBX.zi-0.15,-1,'Pass box inner door');
  // interlock lamps on both faces
  CR.pbLamps=[];
  [[PBX.zo+0.35,'outer'],[PBX.zi-0.35,'inner']].forEach(function(q){
    var gl=new THREE.MeshBasicMaterial({color:0x22c55e}), rl=new THREE.MeshBasicMaterial({color:0xef4444});
    var a=at(new THREE.Mesh(new THREE.BoxGeometry(0.7,0.5,0.2),gl),cx-0.6,PBX.y1+1.5,q[0]);
    var b=at(new THREE.Mesh(new THREE.BoxGeometry(0.7,0.5,0.2),rl),cx+0.6,PBX.y1+1.5,q[0]);
    g.add(a); g.add(b); CR.pbLamps.push({side:q[1],green:a,red:b});
  });
  // support legs inside the clean room
  [PBX.x0+0.5,PBX.x1-0.5].forEach(function(x){
    g.add(at(box(0.5,PBX.y0-TH,0.5,MR.steel),x,TH+(PBX.y0-TH)/2,PBX.zi+0.6));
  });
  clean.add(g);
})();

/* ------------------------------------------------ vial filling machine (stand-alone, not wired to the rig PCB) */
/* The filler and the operator stand next to the right wall. They are built in the filler's own frame
   (VF, OP: line along x, glove side +z) and turned a quarter turn, so the line runs along the wall and
   the operator's back faces the right wall (ceiling terminals 2 + 3 above, exhaust terminal 3 at the foot of the wall):
   FW() maps the frame to the world. */
var VF={x0:24,x1:48,z0:-11.5,z1:-0.5,deck:10.9,cz:-6}, FTX=36.5, FTZ=32;
function FW(x,y,z){ return W(z+FTX,y,FTZ-x); }
(function filler(){
  var g=new THREE.Group(); tag(g,'Vial filling machine'); g.userData.asm='Clean room';
  var cx=(VF.x0+VF.x1)/2, L=VF.x1-VF.x0, D=VF.z1-VF.z0;
  var poly=std(new THREE.Color('#dbeef7'),{m:0.05,r:0.05,t:true,o:0.16,side:THREE.DoubleSide,dw:false});
  // cabinet on levelling feet
  [[VF.x0+1.5,VF.z0+1.8],[VF.x0+1.5,VF.z1-2],[VF.x1-1.5,VF.z0+1.8],[VF.x1-1.5,VF.z1-2]].forEach(function(p){
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.6,1.0,12),MR.black),p[0],TH+0.5,p[1]));
  });
  g.add(at(box(L,8.9,D,MR.steel),cx,TH+1+4.45,VF.cz));
  [-6,0,6].forEach(function(dx){ g.add(at(box(5.2,6.4,0.15,std(new THREE.Color('#aeb8c2'),{m:0.8,r:0.3})),cx+dx,TH+5.6,VF.z1+0.08)); });
  g.add(at(box(L,0.4,D,MR.steel),cx,VF.deck-0.2,VF.cz));                                // deck
  // open RABS: polycarbonate walls on a stainless frame, glove ports in front
  var rh=8.2, ry=VF.deck+rh/2;
  [[cx,ry,VF.z1-0.15,L,rh,0.3],[cx,ry,VF.z0+0.15,L,rh,0.3]].forEach(function(p){ var m=at(box(p[3],p[4],p[5],poly),p[0],p[1],p[2]); m.renderOrder=2; g.add(m); });
  [[VF.x0+0.15,ry,VF.cz],[VF.x1-0.15,ry,VF.cz]].forEach(function(p){ var m=at(box(0.3,rh,D-0.6,poly),p[0],p[1],p[2]); m.renderOrder=2; g.add(m); });
  [[VF.x0,VF.z0],[VF.x0,VF.z1],[VF.x1,VF.z0],[VF.x1,VF.z1]].forEach(function(p){ g.add(at(box(0.4,rh,0.4,MR.steel),p[0],ry,p[1])); });
  [VF.z0,VF.z1].forEach(function(z){ g.add(at(box(L,0.4,0.4,MR.steel),cx,VF.deck+rh,z)); });
  [VF.x0,VF.x1].forEach(function(x){ g.add(at(box(0.4,0.4,D,MR.steel),x,VF.deck+rh,VF.cz)); });
  CR.ports=[31.5,34.5,38.5,41.5];
  CR.ports.forEach(function(x){
    g.add(at(new THREE.Mesh(new THREE.TorusGeometry(1.0,0.25,10,28),MR.steel),x,VF.deck+4.4,VF.z1));
    var gl=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.75,2.6,14),std(new THREE.Color('#2a2f36'),{m:0.1,r:0.8}));
    gl.rotation.x=Math.PI/2; at(gl,x,VF.deck+4.1,VF.z1-1.4); g.add(gl);
  });
  // infeed turntable and outfeed accumulation table
  function table(x,r,name){
    var t=new THREE.Group(); t.position.set(x,VF.deck+0.2,VF.cz); tag(t,name);
    t.add(at(new THREE.Mesh(new THREE.CylinderGeometry(r,r,0.35,40),MR.steel),0,0,0));
    var rim=new THREE.Mesh(new THREE.TorusGeometry(r,0.12,8,40),MR.steel); rim.rotation.x=Math.PI/2; at(rim,0,0.5,0); t.add(rim);
    g.add(t); return t;
  }
  CR.infeed=table(VF.x0+3.3,2.7,'Infeed turntable'); CR.outfeed=table(VF.x1-2.6,2.2,'Outfeed accumulation table');
  // conveyor between them
  CR.cv={x0:VF.x0+6.0,x1:VF.x1-4.8,y:VF.deck+0.15};
  g.add(at(box(CR.cv.x1-CR.cv.x0,0.3,1.6,MR.black),(CR.cv.x0+CR.cv.x1)/2,CR.cv.y,VF.cz));
  [-1,1].forEach(function(s){ g.add(at(box(CR.cv.x1-CR.cv.x0,0.5,0.15,MR.steel),(CR.cv.x0+CR.cv.x1)/2,CR.cv.y+0.6,VF.cz+s*0.95)); });
  // filling station: gantry, needle carriage, product tank, peristaltic pump
  CR.fillX=34.5; CR.stopX=40.5;
  [VF.cz-2.6,VF.cz+2.6].forEach(function(z){ g.add(at(box(0.6,6.4,0.6,MR.steel),CR.fillX,VF.deck+3.2,z)); });
  g.add(at(box(0.8,0.8,5.8,MR.steel),CR.fillX,VF.deck+6.4,VF.cz));
  CR.needles=new THREE.Group(); tag(CR.needles,'Filling needle carriage');
  CR.needles.add(at(box(1.0,1.0,2.4,MR.alu),0,0,0));
  for(var n=0;n<4;n++){ CR.needles.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,2.0,8),MR.steel),0,-1.5,-0.9+n*0.6)); }
  CR.needles.position.set(CR.fillX,VF.deck+4.7,VF.cz); g.add(CR.needles);
  var tank=new THREE.Group(); tag(tank,'Product holding tank');
  tank.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.4,3.6,24),MR.steel),0,0,0));
  tank.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.4,24,12),MR.steel),0,1.8,0));
  tank.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,1.2,10),MR.steel),0,-2.2,0));
  tank.position.set(30.0,VF.deck+2.6,VF.z0+2.1); g.add(tank);
  var pump=new THREE.Group(); tag(pump,'Peristaltic dosing pump');
  pump.add(at(box(2.2,2.0,1.6,MR.white),0,0,0));
  var rot=new THREE.Mesh(new THREE.CylinderGeometry(0.75,0.75,0.3,18),MR.alu); rot.rotation.x=Math.PI/2; at(rot,0,0.1,0.95); pump.add(rot);
  pump.position.set(32.9,VF.deck+1.0,VF.z0+2.1); g.add(pump); CR.pumpRotor=rot;
  var hose=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    W(30.0,VF.deck+0.6,VF.z0+3.2),W(31.4,VF.deck+0.6,VF.z0+3.3),W(32.9,VF.deck+2.1,VF.z0+2.9),
    W(34.2,VF.deck+6.0,VF.cz-1.6),W(CR.fillX,VF.deck+5.4,VF.cz-0.8)]),40,0.12,8,false),
    std(new THREE.Color('#e9eef3'),{m:0.0,r:0.4,t:true,o:0.85}));
  tag(hose,'Product hose'); g.add(hose);
  // stoppering station: vibratory bowl, chute and press head
  var bowl=new THREE.Group(); tag(bowl,'Stopper vibratory bowl');
  bowl.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.9,2.4,16),MR.alu),0,-1.6,0));
  bowl.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.2,1.4,32),MR.steel),0,0.35,0));
  CR.bowlX=43.5; bowl.position.set(CR.bowlX,VF.deck+3.1,-9.6); g.add(bowl); CR.bowl=bowl;
  var chute=new THREE.Mesh(new THREE.BoxGeometry(0.6,1,0.25),MR.steel); tag(chute,'Stopper chute');
  limb(chute,W(42.3,VF.deck+3.6,-8.6),W(40.9,VF.deck+1.9,-6.7)); g.add(chute);
  [VF.cz-2.4,VF.cz+2.4].forEach(function(z){ g.add(at(box(0.5,5.2,0.5,MR.steel),CR.stopX,VF.deck+2.6,z)); });
  g.add(at(box(0.7,0.7,5.4,MR.steel),CR.stopX,VF.deck+5.2,VF.cz));
  CR.press=at(box(1.2,1.0,1.4,MR.alu),CR.stopX,VF.deck+3.6,VF.cz); tag(CR.press,'Stopper press head'); g.add(CR.press);
  // light tower and the machine's own panel
  CR.beacon=[];
  ['#22c55e','#f59e0b','#ef4444'].forEach(function(c,i){
    var m=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.8,14),new THREE.MeshStandardMaterial({color:new THREE.Color(c),emissive:new THREE.Color(c),emissiveIntensity:0.1}));
    at(m,VF.x1-0.9,VF.deck+rh+1.0+i*0.85,VF.z0+0.9); g.add(m); CR.beacon.push(m);
  });
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,1.2,8),MR.steel),VF.x1-0.9,VF.deck+rh+0.4,VF.z0+0.9));
  var pan=at(box(3.6,2.4,0.3,MR.black),VF.x1-3.2,8.3,VF.z1+0.25); pan.rotation.x=-0.18; tag(pan,'Filler operator panel'); g.add(pan);
  // vials: glass body, product, stopper
  var glass=std(new THREE.Color('#cfeaff'),{m:0.1,r:0.05,t:true,o:0.5}), prod=std(new THREE.Color('#f0b44c'),{m:0,r:0.3,t:true,o:0.85}),
      stop=std(new THREE.Color('#6f7b86'),{m:0.1,r:0.7});
  function vial(){
    var v=new THREE.Group(); tag(v,'Vial');
    v.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,1.4,14),glass),0,0.7,0));
    var l=at(new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.7,12),prod),0,0.4,0); v.add(l);
    var s=at(new THREE.Mesh(new THREE.CylinderGeometry(0.46,0.46,0.35,12),stop),0,1.55,0); v.add(s);
    v.userData.liq=l; v.userData.stop=s; return v;
  }
  CR.vials=[]; CR.pitch=1.3;
  var nv=Math.floor((CR.cv.x1-CR.cv.x0)/CR.pitch);
  for(var i=0;i<nv;i++){ var v=vial(); v.userData.u=i*CR.pitch; g.add(v); CR.vials.push(v); }
  [[CR.infeed,1.85,8,false],[CR.outfeed,1.45,7,true]].forEach(function(q){
    for(var k=0;k<q[2];k++){
      var a=k/q[2]*Math.PI*2, v=vial(); v.position.set(Math.cos(a)*q[1],0.2,Math.sin(a)*q[1]);
      v.userData.liq.visible=q[3]; v.userData.stop.visible=q[3]; q[0].add(v);
    }
  });
  g.rotation.y=Math.PI/2; g.position.set(FTX,0,FTZ);           // along the right wall
  clean.add(g); CR.filler=g;
})();

/* ------------------------------------------------ gowned operator */
var OP={x:33,z:6.4}, OPW=FW(33,0,6.4);                         // filler frame / world
(function operator(){
  var g=new THREE.Group(); tag(g,'Operator (Grade B gown)'); g.userData.asm='Clean room';
  var suit=std(new THREE.Color('#f1f4f7'),{m:0.0,r:0.85}), boot=std(new THREE.Color('#d5dde5'),{m:0,r:0.8}),
      mask=std(new THREE.Color('#9fd3f2'),{m:0,r:0.7}), gog=std(new THREE.Color('#1d2a35'),{m:0.3,r:0.2}),
      glove=std(new THREE.Color('#5b4fd6'),{m:0,r:0.6}), skin=std(new THREE.Color('#c99a7a'),{m:0,r:0.7});
  function ell(rx,ry,rz,x,y,z,mat){ var m=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),mat); m.scale.set(rx,ry,rz); m.position.set(x,y,z); g.add(m); return m; }
  function cyl(rx,h,rz,x,y,z,mat,rt){ var m=new THREE.Mesh(new THREE.CylinderGeometry(rt||1,1,1,20),mat); m.scale.set(rx,h,rz); m.position.set(x,y,z); g.add(m); return m; }
  [-1.2,1.2].forEach(function(dx){
    g.add(at(box(1.7,1.3,3.0,boot),dx,TH+0.65,-0.3));                    // overshoe boots
    cyl(1.05,10.6,1.05,dx,TH+1.3+5.3,0,suit);                             // legs
  });
  ell(2.6,1.6,1.7,0,12.4,0,suit);                                         // hips
  cyl(2.7,8.4,1.65,0,16.6,0,suit,0.98);                                   // torso
  ell(3.0,1.5,1.8,0,20.6,0,suit);                                         // shoulders
  g.add(at(box(0.18,7.2,0.1,std(new THREE.Color('#9aa7b4'),{m:0.3,r:0.5})),0,16.6,-1.66));  // zip
  g.add(at(box(1.2,0.8,0.12,std(new THREE.Color('#1273cc'),{m:0.1,r:0.5})),1.1,19.0,-1.68)); // badge
  cyl(0.65,1.2,0.65,0,21.8,0,skin);                                        // neck
  ell(1.75,2.05,1.85,0,23.6,0,suit);                                      // hood over the head
  cyl(2.2,1.8,1.6,0,21.7,0,suit,0.7);                                     // hood cape
  g.add(at(box(2.5,0.85,0.5,gog),0,24.0,-1.7));                           // goggles
  g.add(at(box(2.0,1.05,0.45,mask),0,22.9,-1.65));                        // face mask
  // arms reaching into the RABS glove ports (two limb segments each)
  CR.arms=[];
  [[-1,CR.ports[0]],[1,CR.ports[1]]].forEach(function(q){
    var up=new THREE.Mesh(new THREE.CylinderGeometry(0.75,0.8,1,14),suit), lo=new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.72,1,14),suit),
        hand=new THREE.Mesh(new THREE.SphereGeometry(0.62,14,10),glove), sh=new THREE.Mesh(new THREE.SphereGeometry(0.85,14,10),suit);
    g.add(up); g.add(lo); g.add(hand); g.add(sh);
    CR.arms.push({s:q[0],port:q[1],up:up,lo:lo,hand:hand,sh:sh});
  });
  g.position.set(OPW.x,0,OPW.z); g.rotation.y=Math.PI/2;          // back to the right wall: ceiling terminals 2 + 3 above, exhaust terminal 3 at its foot
  clean.add(g); CR.op=g;
})();
function limb(m,a,b){
  var d=b.clone().sub(a), L=d.length();
  m.position.copy(a).addScaledVector(d,0.5); m.scale.set(1,L,1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
}
function poseArms(t){
  CR.arms.forEach(function(a,i){
    var sh=new THREE.Vector3(a.s*2.85,20.5,-0.2);
    var hand=new THREE.Vector3(a.port-OP.x+0.25*Math.sin(t*1.7+i*2.1),VF.deck+4.4+0.25*Math.sin(t*2.3+i),VF.z1-OP.z-0.6);
    var el=sh.clone().lerp(hand,0.5).add(new THREE.Vector3(a.s*0.9,-2.0,0));
    a.sh.position.copy(sh); limb(a.up,sh,el); limb(a.lo,el,hand); a.hand.position.copy(hand);
  });
}

/* ------------------------------------------------ animation */
CR.t=0; CR.pb={state:'ready · both doors locked',innerOpen:false,transfers:0,lastC:0};
function smooth(x){ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); }
function updateCleanRoom(dt,run){
  CR.t+=dt; var t=CR.t;
  var v=run?1.3:0;                                   // conveyor speed, cm/s (one vial per pitch)
  var span=CR.cv.x1-CR.cv.x0;
  CR.vials.forEach(function(m){
    m.userData.u=(m.userData.u+v*dt)%span;
    var x=CR.cv.x0+m.userData.u; m.position.set(x,CR.cv.y+0.15,VF.cz);
    m.userData.liq.visible=x>CR.fillX+0.3; m.userData.stop.visible=x>CR.stopX+0.3;
  });
  CR.infeed.rotation.y+=dt*0.5*(run?1:0); CR.outfeed.rotation.y-=dt*0.45*(run?1:0);
  // needles dip when a vial sits under them; the press head follows the stopper station
  var ph=((CR.vials[0].userData.u-(CR.fillX-CR.cv.x0))%CR.pitch+CR.pitch)%CR.pitch/CR.pitch;
  var dip=run?Math.sin(Math.PI*smooth(1-Math.abs(ph-0.5)*2.2)):0;
  CR.needles.position.y=VF.deck+4.7-1.5*dip;
  var ps=((CR.vials[0].userData.u-(CR.stopX-CR.cv.x0))%CR.pitch+CR.pitch)%CR.pitch/CR.pitch;
  CR.press.position.y=VF.deck+3.6-0.9*(run?Math.sin(Math.PI*smooth(1-Math.abs(ps-0.5)*2.2)):0);
  CR.pumpRotor.rotation.z-=dt*4*(run?1:0);
  CR.bowl.position.x=CR.bowlX+(run?0.04*Math.sin(t*60):0);
  CR.beacon[0].material.emissiveIntensity=run?1.2:0.1; CR.beacon[2].material.emissiveIntensity=run?0.1:1.2;
  // pass box transfer cycle, 40 s: idle → outer door → UV → inner door → idle (doors interlocked)
  var c=t%40, oA=0, iA=0, uv=0, item=c>=12.5&&c<26.5;   // item put in through the outer door, taken out through the inner
  if(c>=10&&c<18) oA=smooth((c-10)/2)*(1-smooth((c-15)/2));
  else if(c>=18&&c<24) uv=1;
  else if(c>=24&&c<32) iA=smooth((c-24)/2)*(1-smooth((c-29)/2));
  CR.pbOuter.rotation.y=-oA*1.45; CR.pbInner.rotation.y=iA*1.45;
  if(c<CR.pb.lastC) CR.pb.transfers++;
  CR.pb.lastC=c; CR.pb.innerOpen=iA>0.05;
  CR.pb.state=oA>0.01?'outer door open · inner locked':(iA>0.01?'inner door open · outer locked':(uv?'UV cycle · both doors locked':'ready · both doors locked'));
  CR.pbItem.visible=item; CR.uvMat.emissiveIntensity=0.05+uv*1.6;
  CR.pbLamps.forEach(function(l){
    var mayOpen=uv?false:(l.side==='outer'?iA<0.01:oA<0.01);
    l.green.visible=mayOpen; l.red.visible=!mayOpen;
  });
  poseArms(t);
}
updateCleanRoom(0,true);

/* ------------------------------------------------ PT-101 air particle sensor */
/* laser particle counter on the back wall with a 2-port sampling manifold: one port samples
   room air, the other runs a sample tube to an isokinetic probe beside the filling needles */
var PT={x:30,y:16,z:-BZ+TH+0.8};
(function particleSensor(){
  var g=new THREE.Group(); tag(g,'PT-101 air particle sensor'); g.userData.asm='Controls and HMI';
  g.add(at(box(3.2,4.2,1.6,MR.white),PT.x,PT.y,PT.z));
  g.add(at(box(2.2,1.2,0.12,MR.black),PT.x,PT.y+0.8,PT.z+0.82));
  CR.ptLed=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.25,0.12),new THREE.MeshBasicMaterial({color:0x22c55e}));
  at(CR.ptLed,PT.x+1.1,PT.y-1.4,PT.z+0.82); g.add(CR.ptLed);
  g.add(at(box(2.4,0.7,1.0,MR.alu),PT.x,PT.y+2.45,PT.z));                                    // manifold
  [-0.7,0.7].forEach(function(dx){ g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.8,10),MR.steel),PT.x+dx,PT.y+3.2,PT.z)); });
  var fun=new THREE.Mesh(new THREE.CylinderGeometry(0.6,0.2,0.7,16,1,true),MR.steel); at(fun,PT.x-0.7,PT.y+4.6,PT.z); g.add(fun);   // room-air port
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,0.9,8),MR.steel),PT.x-0.7,PT.y+3.9,PT.z));
  // isokinetic probe at the fill point, facing the first air, and its sample tube over the RABS
  var pr=new THREE.Group(); tag(pr,'PT-101 isokinetic probe');
  pr.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.14,0.9,16,1,true),MR.steel),0,0.45,0));
  pr.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.12,1.4,8),MR.steel),0,-0.7,0));
  pr.position.copy(FW(35.6,VF.deck+2.6,-7.8)); g.add(pr);
  function fw(x,y,z){ var v=FW(x,y,z); return [v.x,v.y,v.z]; }
  var tube=new THREE.Mesh(new THREE.TubeGeometry(roundedPath([fw(35.6,VF.deck+1.2,-7.8),fw(35.6,VF.deck+0.9,-10.5),
    fw(35.6,VF.deck+8.7,-10.7),fw(35.6,VF.deck+8.9,-12.3),[23.6,PT.y+3.6,-8.0],[PT.x-0.7,PT.y+3.6,-20.5],[PT.x+0.7,PT.y+3.6,PT.z]],0.9),80,0.13,8,false),
    std(new THREE.Color('#e6eef4'),{m:0,r:0.4,t:true,o:0.8}));
  tag(tube,'PT-101 sample tube'); g.add(tube);
  ctrl.add(g);
})();

/* ------------------------------------------------ GMP classification sample ports SP-101 … SP-103 */
/* Three capped bulkhead ports (Ø12 mm holes) in the back wall for a calibrated ISO 21501-4 particle counter that stays
   outside the box. SP-101 takes the sample from a probe at the fill point, beside the PT-101 probe, facing the LAF
   first air; SP-102 lets the counter's HEPA-filtered exhaust back in at low level near exhaust terminal 2, so the count
   takes no air out of the room; SP-103 samples the room centre from a fixed probe. All stay capped when no counter is connected. */
(function samplePorts(){
  var capM=std(new THREE.Color('#dc2626'),{m:0.1,r:0.5});
  function port(name,x,y){
    var g=new THREE.Group(); tag(g,name); g.userData.asm='Clean room';
    var body=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.55,2.4,16),MR.steel); body.rotation.x=Math.PI/2; g.add(at(body,x,y,-BZ+TH/2));
    [-BZ+TH+0.18,-BZ-0.18].forEach(function(z){
      var n=new THREE.Mesh(new THREE.CylinderGeometry(0.95,0.95,0.36,6),MR.steel); n.rotation.x=Math.PI/2; g.add(at(n,x,y,z)); });
    var cap=new THREE.Mesh(new THREE.CylinderGeometry(0.72,0.72,0.6,16),capM); cap.rotation.x=Math.PI/2; g.add(at(cap,x,y,-BZ-1.15));
    clean.add(g); return g;
  }
  var SP1={x:24,y:16}, SP2={x:8,y:10}, SP3={x:12,y:13}, P3={x:12,y:15.6,z:-6};
  var g1=port('SP-101 sample port (ISO 21501-4 counter, fill point)',SP1.x,SP1.y);
  // probe beside the PT-101 probe at the fill point, facing the first air, and its sample tube to SP-101
  var pr=new THREE.Group(); tag(pr,'SP-101 fill-point sample probe');
  pr.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.15,0.9,16,1,true),MR.steel),0,0.45,0));
  pr.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,1.4,8),MR.steel),0,-0.7,0));
  pr.position.copy(FW(36.8,VF.deck+2.6,-7.8)); g1.add(pr);
  var p0=FW(36.8,VF.deck+1.2,-7.8);
  var tube=new THREE.Mesh(new THREE.TubeGeometry(roundedPath([[p0.x,p0.y,p0.z],[p0.x-2.7,p0.y-0.3,p0.z],[p0.x-2.9,21.0,p0.z],
    [p0.x-4.6,21.2,p0.z],[22.8,21.0,p0.z-4.2],[24.0,21.0,-20.0],[SP1.x,SP1.y,-22.6],[SP1.x,SP1.y,-BZ+TH+0.3]],0.9),90,0.14,8,false),
    std(new THREE.Color('#fde7e7'),{m:0,r:0.4,t:true,o:0.85}));
  tag(tube,'SP-101 sample tube'); g1.add(tube);
  var g2=port('SP-102 return port (counter exhaust, HEPA-filtered)',SP2.x,SP2.y);
  // short elbow inside that turns the returned air down, towards the low-level exhaust terminals
  var el=new THREE.Mesh(new THREE.TubeGeometry(roundedPath([[SP2.x,SP2.y,-BZ+TH+0.3],[SP2.x,SP2.y,-BZ+TH+1.6],[SP2.x,SP2.y-1.8,-BZ+TH+1.6]],0.6),16,0.3,10,false),MR.steel);
  tag(el,'SP-102 return elbow'); g2.add(el);
  // SP-103: fixed probe in the middle of the Grade B area at working height on a stainless lance from the back wall,
  // so the room is counted without opening the door
  var g3=port('SP-103 room sample port (ISO 21501-4 counter, room centre)',SP3.x,SP3.y);
  var pr3=new THREE.Group(); tag(pr3,'SP-103 room sample probe');
  pr3.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.15,0.9,16,1,true),MR.steel),0,0.45,0));
  pr3.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,1.4,8),MR.steel),0,-0.7,0));
  pr3.position.set(P3.x,P3.y,P3.z); g3.add(pr3);
  var ln=new THREE.Mesh(new THREE.TubeGeometry(roundedPath([[SP3.x,SP3.y,-BZ+TH+0.3],[SP3.x,SP3.y,P3.z],[SP3.x,P3.y-1.4,P3.z]],0.5),40,0.16,8,false),MR.steel);
  tag(ln,'SP-103 sample lance'); g3.add(ln);
  var sup=new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,SP3.y-0.16-TH,8),MR.steel); at(sup,SP3.x,(SP3.y-0.16+TH)/2,P3.z-1.2);
  tag(sup,'SP-103 lance support'); g3.add(sup);
})();

/* ------------------------------------------------ containment zones (display only, not exported) */
/* Each zone is a translucent volume with a floor footprint and a solid colour badge (GRADE A, GRADE B …).
   Badges keep a constant size on screen, like the sensor tags, and grow with the Large readings mode. */
var zoneGroup=new THREE.Group(); zoneGroup.userData.noExport=true; scene.add(zoneGroup);
var ZONES=[
  {t:'GRADE A',s:'ISO 5 · first air from the LAF nozzle at the needles',c:'#16a34a',bc:'#15803d',o:0.22,f:0.45,
   b:[NZ.x-NZ.a/2,VF.deck,NZ.z-NZ.a/2,NZ.x+NZ.a/2,NZ.y,NZ.z+NZ.a/2],at:[LAF.x1+1.5,LAF.y1+1.6,LAF.z0+2]},
  {t:'GRADE B',s:'ISO 7 in operation · +15 Pa',c:'#2563eb',bc:'#1d4ed8',o:0.07,f:0.22,
   b:[TH/2+0.1,TH,-BZ+TH,BX-TH,CEIL,BZ-TH],at:[30,3.5,17]},
  {t:'PASS BOX',s:'airlock · interlocked doors + UV',c:'#d97706',bc:'#b45309',o:0.26,f:0.5,
   b:[PBX.x0,PBX.y0,PBX.zi,PBX.x1,PBX.y1,PBX.zo],at:[(PBX.x0+PBX.x1)/2,PBX.y0-2.6,PBX.zo+0.5]},
  {t:'UNCLASSIFIED',s:'plant room · 0 Pa reference',c:'#64748b',bc:'#475569',o:0.04,f:0.18,
   b:[-BX+TH,TH,-BZ+TH,-TH/2-0.1,BY-TH,BZ-TH],at:[-30,3.5,17]}
];
var zoneBadges=[], ZB_SCALE=0.00050, zoneBadgeK=1;
function makeZoneBadge(title,sub,color){
  var dpr=2,pad=12,fs=30,ss=19, cv=document.createElement('canvas'), c=cv.getContext('2d');
  c.font='700 '+fs+'px "IBM Plex Sans", sans-serif'; var w=c.measureText(title).width;
  c.font='500 '+ss+'px "IBM Plex Mono", monospace'; w=Math.max(w,c.measureText(sub).width);
  var Wd=Math.ceil(w+pad*2), Hh=Math.ceil(fs+ss+pad*2+2);
  cv.width=Wd*dpr; cv.height=Hh*dpr; c.scale(dpr,dpr);
  c.fillStyle=color; roundRect(c,0,0,Wd,Hh,7); c.fill();
  c.strokeStyle='rgba(255,255,255,0.75)'; c.lineWidth=2; roundRect(c,2.5,2.5,Wd-5,Hh-5,5); c.stroke();
  c.textBaseline='top'; c.fillStyle='#ffffff';
  c.font='700 '+fs+'px "IBM Plex Sans", sans-serif'; c.fillText(title,pad,pad-3);
  c.fillStyle='rgba(255,255,255,0.9)'; c.font='500 '+ss+'px "IBM Plex Mono", monospace'; c.fillText(sub,pad,pad+fs);
  var tex=new THREE.CanvasTexture(cv); tex.anisotropy=4;
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,sizeAttenuation:false}));
  sp.renderOrder=10.5; sp.userData.wh=[Wd,Hh];        // above the name labels (10), under the live readings (11)
  sp.scale.set(Wd*ZB_SCALE*zoneBadgeK,Hh*ZB_SCALE*zoneBadgeK,1);
  return sp;
}
function scaleZoneBadges(k){
  zoneBadgeK=k;
  zoneBadges.forEach(function(sp){ sp.scale.set(sp.userData.wh[0]*ZB_SCALE*k,sp.userData.wh[1]*ZB_SCALE*k,1); });
}
function buildZones(){
  while(zoneGroup.children.length){ var c=zoneGroup.children.pop(); if(c.geometry) c.geometry.dispose(); if(c.material){ if(c.material.map) c.material.map.dispose(); c.material.dispose(); } }
  zoneBadges=[];
  ZONES.forEach(function(z){
    var b=z.b, w=b[3]-b[0], h=b[4]-b[1], d=b[5]-b[2];
    var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:new THREE.Color(z.c),transparent:true,opacity:z.o,depthWrite:false,side:THREE.DoubleSide}));
    m.position.set(b[0]+w/2,b[1]+h/2,b[2]+d/2); m.renderOrder=4; zoneGroup.add(m);
    var e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:new THREE.Color(z.c),transparent:true,opacity:0.9}));
    e.position.copy(m.position); zoneGroup.add(e);
    var fl=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({color:new THREE.Color(z.c),transparent:true,opacity:z.f,depthWrite:false,side:THREE.DoubleSide}));
    fl.rotation.x=-Math.PI/2; fl.position.set(b[0]+w/2,b[1]+0.06,b[2]+d/2); fl.renderOrder=3; zoneGroup.add(fl);   // zone footprint, read like a zoning plan
    var sp=makeZoneBadge(z.t,z.s,z.bc); sp.position.set(z.at[0],z.at[1],z.at[2]); zoneGroup.add(sp); zoneBadges.push(sp);
  });
}

/* the recovery unit floats in the earlier model; on the rig it stands on four posts */
(function hrPosts(){
  var g=new THREE.Group(); tag(g,'Recovery unit support posts'); g.userData.asm='Heat-recovery air-pump unit';
  var bot=C2W(0,MY-MH/2,0).y;
  [[MX0+0.3,MZ-MD/2+0.3],[MX0+0.3,MZ+MD/2-0.3],[MX1-0.3,MZ-MD/2+0.3],[MX1-0.3,MZ+MD/2-0.3]].forEach(function(p){
    var w=C2W(p[0],0,p[1]);
    g.add(at(box(0.5,bot-TH,0.5,MR.alu),w.x,TH+(bot-TH)/2,w.z));
  });
  rig.add(g);
})();

/* ========================================================== air paths */
/* vertices: [x,y,z,radius,colourKey,temperatureKey] in world cm.
   colourKey f/r/m = fresh / exhaust / supply; temperatureKey names an air state of the model */
var RW=1.12, RN=0.72, LN=0.58;
function cw(list){ return list.map(function(p){ var v=C2W(p[0],p[1],p[2]); return [v.x,v.y,v.z,p[3]*K,p[4],p[5]]; }); }
var TRAIN_C=[
  [-2.6,YS,0,0.88,'f','t1'],[-2.0,YS,0,0.86,'f','t1'],[-0.9,YS,0,0.80,'f','t1'],[0.3,YS,0,0.86,'m','ph'],
  [1.2,YS,0,0.86,'m','ph'],[1.9,YS,0,0.78,'m','ph'],[2.9,YS,0,0.76,'m','cc'],[3.8,YS,0,0.78,'m','cc'],
  [4.8,YS,0,0.84,'m','rh'],[5.5,YS,0,RN,'m','rh'],[5.9,YS,0,0.45,'m','rh'],[6.5,YS,0,0.95,'m','sup'],
  [7.1,YS,0,0.74,'m','sup'],[8.2,YS,0,0.82,'m','sup'],[9.1,YS,0,0.95,'m','sup'],[10.0,YS,0,0.95,'m','sup'],[13.2,YS,0,0.9,'m','sup']];
var PATHS={
  comp: [[-55,22,-14,1.8,'f','oa'],[-49.5,22,-14,1.5,'f','oa'],[-45,22,-14,1.4,'f','oa'],[-42.6,22,-14,1.0,'f','oa'],
         [-42.5,25.0,-13.0,1.0,'f','oa'],[-42.5,24.4,-10.6,1.0,'f','oa'],[-42.5,19,-11.3,1.0,'f','oa'],
         [-42.5,13.8,-11.3,0.85,'f','oa'],[-44.9,HY,-11.3,0.85,'f','oa'],[HX,HY,-11.3,0.85,'f','oa'],[HX,HY,P_HR_FRESH.z,0.85,'f','oa']],
  hr:   [[HX,HY,P_HR_FRESH.z,0.6,'f','oa'],[HX,P_HR_FRESH.y,P_HR_FRESH.z,0.6,'f','oa'],[P_HR_FRESH.x,P_HR_FRESH.y,P_HR_FRESH.z,0.6,'f','oa']].concat(cw([
         [MX0+1.5,MY,MZU,LN,'f','oa'],[MXC-1.9,MY,MZU,LN,'f','oa'],[MXC-1.1,MY+0.50,MZ+0.60,0.34,'f','oa'],
         [MXC,MY+0.50,MZ,0.34,'f','oa'],[MXC+1.1,MY+0.50,MZ-0.60,0.34,'f','t1'],[MXC+1.9,MY,MZL,LN,'f','t1'],
         [MX1-2.2,MY,MZL,LN,'f','t1'],[MX1-1.5,MY,MZL,0.42,'f','t1']]).concat(TEMPR.map(function(p,i){
         return [p[0],p[1],p[2],i===TEMPR.length-1?0.9:0.6,'f','t1']; }))),
  direct:[[HX,HY,P_HR_FRESH.z,0.85,'f','oa'],[HX,HY,P_AHU_OA.z,0.85,'f','oa'],[HX,P_AHU_OA.y,P_AHU_OA.z,0.8,'f','oa'],
         [P_AHU_OA.x+0.2,P_AHU_OA.y,P_AHU_OA.z,0.8,'f','oa']],
  supply: cw([[-13.2,YS,0,RW,'f','tin'],[-10.6,YS,0,RW,'f','tin'],[-9.8,YS,0,1.00,'f','tin'],[-8.7,YS,0,0.90,'f','tin'],
         [-7.1,YS,0,0.84,'f','tin'],[-5.7,YS,0,0.80,'f','tin'],[-4.3,YS,0,0.84,'f','t2'],[-3.9,YS,0,0.88,'f','t2']].concat(TRAIN_C)),
  /* exhaust: low-level BIBO terminals → collector → PT-102 → DV-101 → Cu core (or the FAN-103B bypass) */
  exA: [[0.6,GRILLE[0][0],GRILLE[0][1],1.0,'r','ret'],[-1.6,GRILLE[0][0],GRILLE[0][1],1.0,'r','ret'],[-1.75,EXY,GRILLE[0][1],0.8,'r','ret'],[-1.75,EXY,EXZ,0.8,'r','ret']],
  exC: [[BX-TH-0.6,T3.y,T3.z,1.0,'r','ret'],[T3.hx,T3.y,T3.z,1.0,'r','ret'],[T3.hx,T3.y,T3.z-3.5,0.8,'r','ret'],[T3.hx,T3.y,T3.dz,0.8,'r','ret'],
        [-1.75,T3.y,T3.dz,0.8,'r','ret'],[-1.75,EXY,T3.dz,0.8,'r','ret'],[-1.75,EXY,GRILLE[1][1],0.8,'r','ret'],[-1.75,EXY,EXZ,0.8,'r','ret']],
  exB: [[0.6,GRILLE[1][0],GRILLE[1][1],1.0,'r','ret'],[-1.6,GRILLE[1][0],GRILLE[1][1],1.0,'r','ret'],[-1.75,EXY,GRILLE[1][1],0.8,'r','ret'],[-1.75,EXY,EXZ,0.8,'r','ret']],
  exMain: [[-1.75,EXY,EXZ,0.75,'r','ret'],[-14.2,EXY,EXZ,0.75,'r','ret'],[-17,EXY,EXZ,0.75,'r','ret'],[DVX,EXY,EXZ,0.75,'r','ret']],
  exCore: [[DVX,EXY,EXZ,0.6,'r','r1'],[-27.2,EXY,EXZ,0.6,'r','r1'],[-27.2,P_HR_EXIN.y,EXZ,0.6,'r','r1'],[P_HR_EXIN.x+0.4,P_HR_EXIN.y,EXZ,0.55,'r','r1']].concat(cw([
         [MX1+0.6,MY,MZU,0.5,'r','r1'],[MX1-1.5,MY,MZU,LN,'r','r1'],
         [MXC+1.9,MY,MZU,LN,'r','r1'],[MXC+1.1,MY-0.50,MZ+0.60,0.34,'r','r1'],[MXC,MY-0.50,MZ,0.34,'r','r1'],
         [MXC-1.1,MY-0.50,MZ-0.60,0.34,'r','r2'],[MXC-1.9,MY,MZL,LN,'r','r2'],[-17.3,MY,MZL,0.46,'r','r2'],
         [MX0+1.4,MY,MZL,0.42,'r','exh']])).concat(EXR.map(function(p){ return [p[0],p[1],p[2],0.6,'r','exh']; }),
         [[BYP.sx,BYP.jy,BYP.sz,0.6,'r','exh'],[BYP.sx,BYP.top,BYP.sz,0.9,'r','exh'],[BYP.sx,BYP.top+6,BYP.sz,1.6,'r','exh']]),
  exByp: [[DVX,EXY+0.6,EXZ,0.6,'c','ret'],[DVX,BYP.y,EXZ,0.6,'c','ret'],[BYP.x1,BYP.y,BYP.z,0.6,'c','ret'],
         [BYP.x0,BYP.y,BYP.z,0.6,'c','ret'],[BYP.fx-1.2,BYP.y,BYP.z,0.6,'c','ret'],[BYP.rx,BYP.y,BYP.z,0.6,'c','ret'],
         [BYP.rx,BYP.ty,BYP.z,0.6,'c','ret'],[BYP.sx,BYP.ty,BYP.z,0.6,'c','ret'],[BYP.sx,BYP.ty,BYP.sz,0.6,'c','ret'],
         [BYP.sx,BYP.top,BYP.sz,0.9,'c','ret'],[BYP.sx,BYP.top+6,BYP.sz,1.6,'c','ret']]
};
var RISER0=[[P_AHU_SUP.x-0.2,P_AHU_SUP.y,P_AHU_SUP.z,1.0,'m','sup'],[RX,P_AHU_SUP.y,4.6,1.0,'m','sup'],[RX,P_AHU_SUP.y,RZ,1.0,'m','sup'],
  [RX,P_AHU_SUP.y+2.5,RZ,1.1,'m','sup'],[RX,RY,RZ,1.1,'m','sup'],[0.5,RY,RZ,1.1,'m','sup'],[8,RY,RZ,1.1,'m','sup'],
  [8,RY,0,1.1,'m','sup'],[14,RY,0,1.0,'m','sup']];
PATHS.riserA=RISER0.concat([[14,CEIL+1.4,0,0.9,'m','sup'],[14,CEIL+0.2,0,1.1,'m','sup']]);
PATHS.riserB=RISER0.concat([[30.5,RY,0,1.0,'m','sup'],[CT.tx,RY,0,1.0,'m','sup'],[CT.tx,RY,CT.z[0],0.8,'m','sup'],[CT.x,RY,CT.z[0],0.8,'m','sup'],[CT.x,CEIL+1.4,CT.z[0],0.8,'m','sup'],[CT.x,CEIL+0.2,CT.z[0],1.0,'m','sup']]);
PATHS.riserD=RISER0.concat([[30.5,RY,0,1.0,'m','sup'],[CT.tx,RY,0,1.0,'m','sup'],[CT.tx,RY,CT.z[1],0.8,'m','sup'],[CT.x,RY,CT.z[1],0.8,'m','sup'],[CT.x,CEIL+1.4,CT.z[1],0.8,'m','sup'],[CT.x,CEIL+0.2,CT.z[1],1.0,'m','sup']]);
PATHS.riserC=RISER0.concat([[30.5,RY,0,1.0,'m','sup'],[30.5,RY-1.4,-4,0.9,'m','sup'],[30.5,LAF.y1+0.4,-4,0.9,'m','sup'],[30.5,LAF.y0+0.8,-4,1.2,'m','sup']]);
function GZ(z){ return z>-5?GRILLE[0][1]:GRILLE[1][1]; }      // nearest partition exhaust terminal
PATHS.room=[];
DIFF.forEach(function(d){
  [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(dr){
    var xd=d[0], zd=d[1], dist;
    if(dr[0]>0) dist=BX-TH-xd; else if(dr[0]<0) dist=xd-TH/2; else dist=BZ-TH;
    var reach=Math.max(3,dist-3.5);
    var x2=xd+dr[0]*reach, z2=zd+dr[1]*reach;
    if(x2>PBX.x0-3 && x2<PBX.x1+3 && z2>PBX.zi-4) x2=PBX.x1+4;     // go round the pass box
    var gz=GZ(z2), gy=GRILLE[0][0];
    PATHS.room.push([[xd,CEIL-0.6,zd,1.4,'m','sup'],[xd+dr[0]*5.5,CEIL-1.6,zd+dr[1]*5.5,2.2,'m','sup'],
      [x2,CEIL-5,z2,3.0,'m','room'],[x2,24,z2,3.6,'m','room'],[x2,9,z2,3.4,'r','room'],
      [Math.min(7,Math.max(x2,4)),5.0,(z2+gz)/2,2.6,'r','room'],[3.2,gy,gz,1.8,'r','ret'],[0.6,gy,gz,1.4,'r','ret']]);
  });
});
/* LAF first air: straight down out of the 40 × 40 mm nozzle onto the filling needles,
   then off the back of the filler and out at low level */
[NZ.x-1,NZ.x+1].forEach(function(x){ [NZ.z-1,NZ.z+1].forEach(function(z){
  var gz=GZ(z), gy=GRILLE[0][0];
  PATHS.room.push([[x,NZ.y-0.2,z,0.8,'m','sup'],[x,VF.deck+5.0,z,1.0,'m','sup'],[x,VF.deck+2.2,z,1.4,'m','sup'],
    [x-5,VF.deck-1.5,z,2.4,'m','room'],[16,4.6,(z+gz)/2,2.6,'r','room'],[3.2,gy,gz,1.8,'r','ret'],[0.6,gy,gz,1.4,'r','ret']]);
}); });
/* ceiling terminals 2 + 3: down over the operator; most of it goes on down behind the operator's legs into exhaust
   terminal 3 at the foot of the right wall, the rest along the floor beside the filler to the partition terminals */
CT.z.forEach(function(z){ [-2.2,0,2.2].forEach(function(d){
  var x=CT.x+d, gz=z>0?GRILLE[0][1]:GRILLE[1][1], gy=GRILLE[0][0];
  PATHS.room.push([[x,CEIL-0.6,z,1.3,'m','sup'],[x,CEIL-4.5,z,1.9,'m','sup'],[x+0.8,24,z*0.85,2.4,'m','room'],
    [46+d*0.4,12,(z+T3.z)/2,2.4,'m','room'],[47.6,T3.y+0.6,T3.z+(z>0?1.6:-1.6),1.8,'r','room'],[BX-TH-0.6,T3.y,T3.z,1.3,'r','ret']]);
  PATHS.room.push([[x,CEIL-0.6,z,1.3,'m','sup'],[x-1,CEIL-5,z*1.2,2.0,'m','sup'],[x-2.5,18,z>0?7+d:-11+d,2.6,'m','room'],
    [38,6,z>0?10:-18,3.0,'m','room'],[20,5,z>0?8:-19,2.8,'r','room'],[3.2,gy,gz,1.8,'r','ret'],[0.6,gy,gz,1.4,'r','ret']]);
}); });
/* contamination: particles shed by the operator are swept past the sides of the filler at low level,
   under the LAF first air, and out through the low-level exhausts; plus what the pass box lets in */
PATHS.contam=[[OPW.x,20,OPW.z,2.2,'c','room'],[OPW.x-2.5,14,OPW.z+4,2.8,'c','room'],[37,8,10,3.2,'c','room'],
  [20,5,8,2.8,'c','room'],[3.2,GRILLE[0][0],GRILLE[0][1],1.6,'c','ret'],[0.6,GRILLE[0][0],GRILLE[0][1],1.2,'c','ret']];
PATHS.contam2=[[OPW.x+0.5,17,OPW.z-1,2.2,'c','room'],[OPW.x-2,9,OPW.z-6,3.0,'c','room'],[37,5,-18,3.2,'c','room'],
  [18,4.5,-19,2.6,'c','room'],[3.2,GRILLE[1][0],GRILLE[1][1],1.6,'c','ret'],[0.6,GRILLE[1][0],GRILLE[1][1],1.2,'c','ret']];
PATHS.pbx=[[(PBX.x0+PBX.x1)/2,(PBX.y0+PBX.y1)/2,PBX.zi-0.5,1.6,'c','room'],[10,12,PBX.zi-5,2.4,'c','room'],
  [8,5,8,2.8,'c','room'],[3.2,GRILLE[0][0],GRILLE[0][1],1.6,'c','ret'],[0.6,GRILLE[0][0],GRILLE[0][1],1.2,'c','ret']];
/* what the operator sheds low down goes straight back into exhaust terminal 3 behind the legs */
PATHS.contam3=[[OPW.x+0.6,13,OPW.z+0.8,2.0,'c','room'],[OPW.x+2.4,7,OPW.z+0.4,2.2,'c','room'],[46.8,T3.y+0.4,T3.z,1.8,'c','room'],
  [BX-TH-0.6,T3.y,T3.z,1.3,'c','ret'],[T3.hx,T3.y,T3.z,1.0,'c','ret']];

/* polyline with arc-length table and a perpendicular frame per segment */
function mkPath(pts){
  var v=[],r=[],ck=[],tk=[],cum=[0],n1=[],n2=[],total=0;
  pts.forEach(function(p){ v.push(W(p[0],p[1],p[2])); r.push(p[3]); ck.push(p[4]); tk.push(p[5]); });
  for(var i=0;i<v.length-1;i++){
    var d=v[i+1].clone().sub(v[i]), L=d.length(); total+=L; cum.push(total);
    d.normalize();
    var up=Math.abs(d.y)>0.9?W(1,0,0):W(0,1,0);
    var a=new THREE.Vector3().crossVectors(d,up).normalize(), b=new THREE.Vector3().crossVectors(d,a).normalize();
    n1.push(a); n2.push(b);
  }
  var p={v:v,r:r,ck:ck,tk:tk,cum:cum,total:total,n1:n1,n2:n2,pts:pts,
    col:v.map(function(){return new THREE.Color();})};
  ALLPATHS.push(p); return p;
}
var ALLPATHS=[];
function segAt(p,s){
  var cum=p.cum,i=1;
  while(i<cum.length-1 && cum[i]<s) i++;
  var span=cum[i]-cum[i-1]||1;
  return {i:i, t:Math.max(0,Math.min(1,(s-cum[i-1])/span))};
}

/* ---------------------------------------------------------- streams */
function makeDot(){
  var cv=document.createElement('canvas'); cv.width=cv.height=64;
  var ctx=cv.getContext('2d');
  var g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(0.35,'rgba(255,255,255,0.85)'); g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g; ctx.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(cv);
}
var dotTex=makeDot();
var airGroup=new THREE.Group(); scene.add(airGroup);
var MOBILE=window.innerWidth<760;
function stream(name,paths,count,flowKey,opt){
  opt=opt||{};
  count=Math.round(count*(MOBILE?0.55:1));
  var ps=paths.map(mkPath);
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
  geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(count*3),3));
  var mat=new THREE.PointsMaterial({size:opt.size||0.5,map:dotTex,vertexColors:true,
    transparent:true,opacity:0.98,depthWrite:false,sizeAttenuation:true});
  var pts=new THREE.Points(geo,mat); pts.renderOrder=5; pts.frustumCulled=false; airGroup.add(pts);
  var P=[];
  for(var i=0;i<count;i++){
    var k=Math.floor(Math.random()*ps.length), ang=Math.random()*6.283, rr=Math.sqrt(Math.random());
    P.push({k:k,s:Math.random()*ps[k].total,oa:Math.cos(ang)*rr,ob:Math.sin(ang)*rr,ph:Math.random()*6.283,sp:0.85+Math.random()*0.3});
  }
  return {name:name,paths:ps,parts:P,geo:geo,mat:mat,obj:pts,count:count,flow:flowKey,
    vk:opt.vk||7,fadeIn:!!opt.fadeIn,fadeOut:!!opt.fadeOut};
}
var STREAMS=[
  stream('comp',[PATHS.comp],460,'Qfa',{fadeIn:true}),
  stream('hr',[PATHS.hr],440,'Qhr',{size:0.42}),
  stream('direct',[PATHS.direct],240,'Qdir'),
  stream('supply',[PATHS.supply],620,'Qfa',{size:0.42}),
  stream('riser',[PATHS.riserA,PATHS.riserB,PATHS.riserC,PATHS.riserD],760,'Qsup',{vk:9}),
  stream('room',PATHS.room,1700,'Qsup',{size:0.85,vk:11}),
  stream('ret',[PATHS.exA,PATHS.exB,PATHS.exC],420,'Qret'),
  stream('exmain',[PATHS.exMain],300,'Qex',{size:0.42}),
  stream('stale',[PATHS.exCore],460,'Qcore',{size:0.42,fadeOut:true}),
  stream('byp',[PATHS.exByp],360,'Qbyp',{size:0.42,fadeOut:true}),
  stream('contam',[PATHS.contam,PATHS.contam2,PATHS.contam3],360,'Qcont',{size:0.6,vk:6,fadeIn:true}),
  stream('pbx',[PATHS.pbx],160,'Qpbx',{size:0.6,vk:8,fadeIn:true})
];
var _v=new THREE.Vector3(), _c=new THREE.Color();
function tempColor(t,out){
  if(t<=21){ var a=Math.max(0,Math.min(1,(t+5)/26)); return out.copy(T.tCold).lerp(T.tMid,a); }
  var b=Math.max(0,Math.min(1,(t-21)/24)); return out.copy(T.tMid).lerp(T.tHot,b);
}
var colorMode='stream';
function streamColor(k,out){ return out.copy(k==='f'?T.fresh:(k==='r'?T.ret:(k==='c'?T.contam:T.mix))); }
function refreshPathColors(states){
  ALLPATHS.forEach(function(p){
    for(var i=0;i<p.v.length;i++){
      if(colorMode==='temp' && states && p.ck[i]!=='c') tempColor(states[p.tk[i]]!==undefined?states[p.tk[i]]:21,p.col[i]);
      else streamColor(p.ck[i],p.col[i]);
    }
  });
}
function updateStream(st,dt,speed,flows){
  var pos=st.geo.attributes.position.array, cols=st.geo.attributes.color.array;
  var q=flows[st.flow]||0, ff=Math.max(0,Math.min(3,q/flows.ref));
  st.obj.visible=!testDim && (st.name==='contam'||st.name==='pbx'?contamVisible:airVisible) && q>0.02;
  if(st.name==='contam') st.geo.setDrawRange(0,Math.round(st.count*(flows.contamFrac||1)));
  for(var i=0;i<st.count;i++){
    var pp=st.parts[i], p=st.paths[pp.k], tot=p.total;
    var g=segAt(p,pp.s), j=g.i, t=g.t;
    var rad=p.r[j-1]+(p.r[j]-p.r[j-1])*t;
    pp.s += dt*speed*ff*pp.sp*st.vk/Math.max(0.5,Math.min(rad,4));
    if(pp.s>tot){ pp.s-=tot; pp.k=Math.floor(Math.random()*st.paths.length); }
    _v.lerpVectors(p.v[j-1],p.v[j],t);
    var w=0.86+0.14*Math.sin(time*2.2+pp.ph), n1=p.n1[j-1], n2=p.n2[j-1];
    pos[i*3]  =_v.x+(n1.x*pp.oa+n2.x*pp.ob)*rad*w;
    pos[i*3+1]=_v.y+(n1.y*pp.oa+n2.y*pp.ob)*rad*w;
    pos[i*3+2]=_v.z+(n1.z*pp.oa+n2.z*pp.ob)*rad*w;
    _c.copy(p.col[j-1]).lerp(p.col[j],t);
    var e=1;
    if(st.fadeIn) e=Math.min(1,pp.s/4); if(st.fadeOut) e=Math.min(e,(tot-pp.s)/4);
    e=Math.max(0,e); e=e*e*(3-2*e);
    cols[i*3]=_c.r*e; cols[i*3+1]=_c.g*e; cols[i*3+2]=_c.b*e;
  }
  st.geo.attributes.position.needsUpdate=true;
  st.geo.attributes.color.needsUpdate=true;
}
var airVisible=true, contamVisible=true, testDim=false;   // testDim: the smoke test hides the airflow dots so the fog shows

/* ---------------------------------------------- coloured air columns */
var ribbons=new THREE.Group(); scene.add(ribbons);
var RIBS=['comp','hr','direct','supply','riserA','riserB','riserC','riserD','exA','exB','exC','exMain','exCore','exByp'];
var ribbonMeshes=[];
/* the airflow each column carries: a column hides when its air stops (e.g. no exhaust into the Cu core while DV-101 diverts) */
var RIBQ={comp:'Qfa',hr:'Qhr',direct:'Qdir',supply:'Qfa',riserA:'Qsup',riserB:'Qsup',riserC:'Qsup',riserD:'Qsup',exA:'Qret',exB:'Qret',exC:'Qret',exMain:'Qex',exCore:'Qcore',exByp:'Qbyp'};
function showRibbons(fl){ for(var i=0;i<ribbonMeshes.length;i++){ var r=ribbonMeshes[i]; r.visible=(fl[r.userData.q]||0)>0.02; } }
function buildRibbons(){
  while(ribbons.children.length){ var c=ribbons.children.pop(); c.geometry.dispose(); c.material.dispose();
    var ix=ALLPATHS.indexOf(c.userData.path); if(ix>=0) ALLPATHS.splice(ix,1); }
  ribbonMeshes=[];
  RIBS.forEach(function(k){
    var p=mkPath(PATHS[k]);
    var cv=new THREE.CatmullRomCurve3(p.v,false,'centripetal');
    var avg=p.r.reduce(function(a,b){return a+b;},0)/p.r.length;
    var segs=Math.max(40,Math.round(p.total*1.5)), rs=12;
    var geo=new THREE.TubeGeometry(cv,segs,avg*0.55,rs,false);
    var colors=new Float32Array(geo.attributes.position.count*3);
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    var m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0.16,depthWrite:false}));
    m.renderOrder=3; m.userData.path=p; m.userData.segs=segs; m.userData.rs=rs; m.userData.q=RIBQ[k]; ribbons.add(m); ribbonMeshes.push(m);
  });
}
function colorRibbons(){
  ribbonMeshes.forEach(function(m){
    var p=m.userData.path, segs=m.userData.segs, rs=m.userData.rs, arr=m.geometry.attributes.color.array;
    for(var i=0;i<=segs;i++){
      var g=segAt(p,p.total*i/segs); _c.copy(p.col[g.i-1]).lerp(p.col[g.i],g.t);
      for(var j=0;j<=rs;j++){ var o=(i*(rs+1)+j)*3; arr[o]=_c.r; arr[o+1]=_c.g; arr[o+2]=_c.b; }
    }
    m.geometry.attributes.color.needsUpdate=true;
  });
}
buildRibbons();

/* ------------------------------------------------------------ arrows */
var arrows=new THREE.Group(); scene.add(arrows);
var arrowDefs=[
  {p:[-57,22,-14], rz:-Math.PI/2, c:'fresh'},
  {p:[14,35.6,0], rz:Math.PI, c:'mix'},
  {p:[NZ.x,NZ.y-1.5,NZ.z-1.0], rz:Math.PI, c:'mix'},
  {p:[CT.x,CEIL-4.4,CT.z[0]], rz:Math.PI, c:'mix'},
  {p:[CT.x,CEIL-4.4,CT.z[1]], rz:Math.PI, c:'mix'},
  {p:[BYP.sx,BYP.top+4.5,BYP.sz], rz:0, c:'ret'},
  {p:[3.4,GRILLE[0][0]+4.6,GRILLE[0][1]], rz:Math.PI/2, c:'ret'},
  {p:[3.4,GRILLE[1][0]+4.6,GRILLE[1][1]], rz:Math.PI/2, c:'ret'},
  {p:[45.6,T3.y+0.2,T3.z+5.6], rz:-Math.PI/2, c:'ret'}
];
function buildArrows(){
  while(arrows.children.length){ var c=arrows.children.pop(); c.geometry.dispose(); c.material.dispose(); }
  arrowDefs.forEach(function(d){
    var m=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.6,22),
      new THREE.MeshBasicMaterial({color:d.c==='fresh'?T.fresh:(d.c==='ret'?T.ret:T.mix),transparent:true,opacity:0.85}));
    m.position.set(d.p[0],d.p[1],d.p[2]); m.rotation.z=d.rz; arrows.add(m);
  });
}
buildArrows();

/* ------------------------------------------------- refrigerant flow */
var refDots=(function(){
  var per=24,n=refrigCurves.length*per;
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
  var mat=new THREE.PointsMaterial({size:0.42,map:dotTex,color:T.refrig.clone(),
    transparent:true,opacity:0.95,depthWrite:false,sizeAttenuation:true});
  var pts=new THREE.Points(geo,mat); pts.renderOrder=6; pts.frustumCulled=false; unit.add(pts);
  return {geo:geo,mat:mat,obj:pts,per:per,t:0};
})();
function updateRefrig(dt,speed,dir){
  refDots.t=(refDots.t+dt*speed*0.08)%1;
  var arr=refDots.geo.attributes.position.array,k=0,v=new THREE.Vector3();
  for(var c=0;c<refrigCurves.length;c++) for(var i=0;i<refDots.per;i++){
    refrigCurves[c].getPointAt((i/refDots.per+refDots.t*dir+10)%1, v);
    arr[k++]=v.x; arr[k++]=v.y; arr[k++]=v.z;
  }
  refDots.geo.attributes.position.needsUpdate=true;
}

/* ========================================================== PCB wiring */
/* every sensor and actuator is reached by a flat FR4 strip (copper tracks on it)
   that leaves the edge connector of the main board — no loose wires */
var aw=function(x,y,z){ return C2W(x,y,z); };
var DEV=[
  /* tag, signal dir, riser foot x, riser foot z, top y, riser face ('z' or 'x'), PCB channel, label */
  ['TT-101','in', HX-1.6,-1.2, HY-0.3],
  ['FT-101','in', HX-1.6, 1.4, HY-0.3],
  ['FAN-101','out',COMP.x+4.6,-11.2,COMP.y],
  ['TT-109','in', aw(-9.4,0,0).x,5.2,aw(0,YS+0.85,0).y],
  ['EEV-101','out',aw(-3.2,0,0).x,5.7,aw(0,Y0-1.5,0).y],
  ['TT-103','in', aw(-0.25,0,0).x,5.2,aw(0,YS+0.85,0).y],
  ['CMP-101','out',aw(-6.2,0,0).x,4.9,aw(0,Y0-1.15,0).y],
  ['TT-104','in', aw(3.35,0,0).x,5.2,aw(0,YS+0.85,0).y],
  ['HTR-101','out',aw(3.8,0,0).x+0.6,5.2,aw(0,YS,0).y],
  ['I²C-2','in', aw(HUB.mux,0,0).x,5.3,aw(0,HUB.y+0.1,0).y],
  ['FAN-102','out',aw(6.35,0,0).x-0.3,5.2,aw(0,YS,0).y],
  ['PDT-102','in', aw(7.0,0,0).x+0.5,5.3,aw(0,YS+0.55,0).y],
  ['TT-105','in', RX+1.6,RZ+3.2,STN.t],
  ['FT-102','in', RX,11.3,20],
  ['TT-107','in', -14.2,EXZ+1.0,EXY+0.6],
  ['PT-102','in', -17,EXZ+1.6,EXY+1.6],
  ['DV-101','out',DVX,EXZ+2.7,EXY-0.6],
  ['FAN-103','out',aw(MX0+1.02,0,0).x,-4.2,aw(0,MY,0).y],
  ['FAN-103B','out',BYP.fx,BYP.z+2.6,BYP.y-2.2],
  ['TT-108','in', aw(-18.3,0,0).x+0.3,-4.2,aw(0,MY+MH/2,0).y+0.4],
  ['TT-106','in', 44,-BZ+TH+0.6,20,'z'],
  ['PDT-101','in', TH/2+0.25,-17.5,28.5,'x'],
  ['PSU','in', -37.2,-17.3,TH+3.2],
  ['PT-101','in', PT.x+0.8, -BZ+TH+0.6, PT.y-2.1]
];
var traceGroup=new THREE.Group(); traceGroup.userData.asm='PCB wiring harness'; rig.add(traceGroup);
/* the harness starts hidden so every part stays in view for an audience; Wiring On (W key) shows it.
   The CAD export always includes it. */
var wiringOn=false; traceGroup.visible=false;
var trTexU, trTexV;
(function(){
  function mk(vert){
    var cv=document.createElement('canvas'); cv.width=64; cv.height=64; var c=cv.getContext('2d');
    c.fillStyle='#11643c'; c.fillRect(0,0,64,64); c.fillStyle='#d6a24f';
    for(var i=0;i<4;i++){ var o=8+i*14; if(vert) c.fillRect(o,0,5,64); else c.fillRect(0,o,64,5); }
    var t=new THREE.CanvasTexture(cv); t.anisotropy=4; return t;
  }
  trTexU=mk(false); trTexV=mk(true);
})();
var stripMatU=new THREE.MeshStandardMaterial({map:trTexU,metalness:0.3,roughness:0.5});
var stripMatV=new THREE.MeshStandardMaterial({map:trTexV,metalness:0.3,roughness:0.5});
var SIGS=[];
function strip(name,pts,face){
  var g=new THREE.Group(); tag(g,'PCB strip: '+name);
  var Wd=0.55, Th=0.1;
  for(var i=0;i<pts.length-1;i++){
    var a=pts[i], b=pts[i+1], d=b.clone().sub(a), L=d.length(); if(L<1e-3) continue;
    var ax=Math.abs(d.x)>1e-3?'x':(Math.abs(d.y)>1e-3?'y':'z');
    var thin = ax==='y' ? (face||'z') : 'y';
    var dims={x:Wd,y:Wd,z:Wd}; dims[ax]=L+Wd; dims[thin]=Th;
    var runU = (thin==='y') ? ax==='x' : (thin==='z' ? ax==='x' : ax==='z');
    var m=new THREE.Mesh(new THREE.BoxGeometry(dims.x,dims.y,dims.z), runU?stripMatU:stripMatV);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.userData.strip={ax:ax,thin:thin,L:L+Wd,Th:Th}; g.add(m);
  }
  traceGroup.add(g);
}
DEV.forEach(function(d,i){
  var px=PCB.x0+0.9+i*0.78, yf=TH+0.07+0.022*i, lane=-22.0+0.6*i;
  var fx=d[2], fz=d[3], ty=d[4];
  var pts=[W(px,PCB.y0+0.4,PCB.z+0.25),W(px,yf,PCB.z+0.25),W(px,yf,lane),W(fx,yf,lane),W(fx,yf,fz),W(fx,ty,fz)];
  strip(d[0],pts,d[5]);
  SIGS.push({tag:d[0],dir:d[1],pts:pts,len:0});
});
/* mux 2 spurs: the bus onto the hub board, and on to the supply-air station (PDT-107, PT-103) on the riser */
(function(){
  var hy=aw(0,HUB.y+0.1,0).y, hx=aw(HUB.mux,0,0).x, ex=aw(HUB.x1,0,0).x, zc=aw(0,0,0).z, sx=RX-2.4, fz=RZ+1.54;
  var spurs=[
    ['I²C-2 hub',[W(hx,hy,5.3),W(hx,hy,zc+0.9)]],
    ['PDT-107',[W(ex,hy,zc),W(sx,hy,zc),W(sx,hy,RZ),W(sx,STN.p,RZ),W(sx,STN.p,fz+0.55),W(RX-0.7,STN.p,fz+0.55)]],
    ['PT-103',[W(sx,STN.pt,RZ),W(sx,STN.pt,fz+0.75),W(RX-2.05,STN.pt,fz+0.75)]]
  ];
  spurs.forEach(function(sp){ strip(sp[0],sp[1],'x'); SIGS.push({tag:sp[0],dir:'in',pts:sp[1],len:0}); });
})();
/* HMI ribbon: board top edge → through the front wall → screen */
(function(){
  var hz=BZ-TH-0.4, hy=BY-TH-0.4;
  var pts=[W(-13.5,PCB.y1-0.2,PCB.z+0.25),W(-13.5,hy,PCB.z+0.25),W(-13.5,hy,hz),W(-38,hy,hz),W(-38,45.6,hz),W(-38,45.6,BZ+1.2)];
  strip('HMI-101',pts,'z'); SIGS.push({tag:'HMI-101',dir:'out',pts:pts,len:0});
})();
var sigDots=(function(){
  var per=3, n=SIGS.length*per;
  SIGS.forEach(function(s){ var c=[0]; for(var i=1;i<s.pts.length;i++) c.push(c[i-1]+s.pts[i].distanceTo(s.pts[i-1])); s.cum=c; s.len=c[c.length-1]; });
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
  geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3),3));
  var mat=new THREE.PointsMaterial({size:0.9,map:dotTex,vertexColors:true,transparent:true,opacity:1,depthWrite:false});
  var pts=new THREE.Points(geo,mat); pts.renderOrder=7; pts.frustumCulled=false; pts.visible=false; scene.add(pts);
  return {geo:geo,obj:pts,per:per,t:0};
})();
function updateSignals(dt){
  sigDots.t+=dt;
  var pos=sigDots.geo.attributes.position.array, col=sigDots.geo.attributes.color.array, k=0;
  SIGS.forEach(function(s,si){
    var c=s.dir==='in'?T.sigIn:T.sigOut;
    for(var j=0;j<sigDots.per;j++){
      var u=((sigDots.t*7+j*s.len/sigDots.per+si*3.1)%s.len);
      if(s.dir==='in') u=s.len-u;
      var i=1; while(i<s.cum.length-1 && s.cum[i]<u) i++;
      var t=(u-s.cum[i-1])/((s.cum[i]-s.cum[i-1])||1);
      _v.lerpVectors(s.pts[i-1],s.pts[i],t);
      pos[k*3]=_v.x; pos[k*3+1]=_v.y+0.12; pos[k*3+2]=_v.z;
      col[k*3]=c.r; col[k*3+1]=c.g; col[k*3+2]=c.b; k++;
    }
  });
  sigDots.geo.attributes.position.needsUpdate=true; sigDots.geo.attributes.color.needsUpdate=true;
}

/* ================================================== air flow in the ducts */
/* A glowing core inside every duct, with chevrons that travel in the flow direction. The speed follows
   the live airflow of that duct; the colour follows the air colour mode (by stream or by temperature).
   Display only: the group is skipped by the CAD export. */
var ductFlow=new THREE.Group(); ductFlow.userData.noExport=true; scene.add(ductFlow);
var ductFlowOn=true, DUCTFLOW=[];
function makeFlowTex(){
  var cv=document.createElement('canvas'); cv.width=128; cv.height=64;
  var c=cv.getContext('2d');
  c.fillStyle='rgba(255,255,255,0.20)'; c.fillRect(0,0,128,64);              // the air itself
  var g=c.createLinearGradient(8,0,92,0);                                     // streak trailing each chevron
  g.addColorStop(0,'rgba(255,255,255,0)'); g.addColorStop(1,'rgba(255,255,255,0.55)');
  c.fillStyle=g; c.fillRect(8,26,84,12);
  c.fillStyle='rgba(255,255,255,0.98)';                                       // chevron pointing downstream (+u)
  c.beginPath(); c.moveTo(80,12); c.lineTo(104,32); c.lineTo(80,52); c.lineTo(88,32); c.closePath(); c.fill();
  var t=new THREE.CanvasTexture(cv); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=4;
  return t;
}
var flowTex0=makeFlowTex();
/* q: flow key from flows(); share: part of that flow in this duct; ck/tk: stream colour + air state */
function addDuctFlow(curve,r,q,share,ck,tk){
  var len=curve.getLength(), tex=flowTex0.clone(); tex.needsUpdate=true;
  tex.repeat.set(Math.max(1,len/4.5),2);
  var mat=new THREE.MeshBasicMaterial({map:tex,color:0xffffff,transparent:true,opacity:0.95,depthWrite:false,side:THREE.DoubleSide});
  var mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(16,Math.round(len*1.5)),r,12,false),mat);
  mesh.renderOrder=3; ductFlow.add(mesh);
  DUCTFLOW.push({mesh:mesh,tex:tex,mat:mat,q:q,share:share||1,ck:ck,tk:tk});
}
var DUCTAIR={
  'Compressor discharge':['Qfa',1,'f','oa'],
  'Fresh-air header':['Qfa',1,'f','oa'],
  'Header → recovery unit (fresh lane)':['Qhr',1,'f','oa'],
  'Core bypass: header → AHU (baseline test)':['Qdir',1,'f','oa'],
  'Tempered-air duct: recovery unit → AHU':['Qhr',1,'f','t1'],
  'Exhaust: air-pump unit → roof stack':['Qcore',1,'r','exh'],
  'Supply riser':['Qsup',1,'m','sup'],
  'Terminal drop 1 (ceiling)':['Qsup',0.25,'m','sup'],
  'Terminal drop 2 (ceiling, above the operator)':['Qsup',0.175,'m','sup'],
  'Terminal drop 3 (ceiling, above the operator)':['Qsup',0.175,'m','sup'],
  'LAF supply drop':['Qsup',0.4,'m','sup'],
  'Exhaust collector A (behind the partition)':['Qret',0.333,'r','ret'],
  'Exhaust collector B (behind the partition)':['Qret',0.667,'r','ret'],
  'Exhaust collector C (right wall, behind the operator)':['Qret',0.333,'r','ret'],
  'Exhaust main: clean room → DV-101':['Qex',1,'r','ret'],
  'Exhaust: DV-101 → air-pump unit (Cu core)':['Qcore',1,'r','r1'],
  'Exhaust bypass: DV-101 → FAN-103B':['Qbyp',1,'c','ret'],
  'Bypass discharge: FAN-103B → roof stack':['Qbyp',1,'c','ret']
};
var DUCTCONTAM={'Exhaust collector A (behind the partition)':1,'Exhaust collector B (behind the partition)':1,
  'Exhaust collector C (right wall, behind the operator)':1,'Exhaust main: clean room → DV-101':1,
  'Exhaust bypass: DV-101 → FAN-103B':1,'Bypass discharge: FAN-103B → roof stack':1};
rigDucts.children.forEach(function(d){
  var k=DUCTAIR[d.userData.part]; if(!k || !d.userData.curve) return;
  addDuctFlow(d.userData.curve,d.userData.r*0.62,k[0],k[1],k[2],k[3]);       // the rectangle's inscribed core
  if(DUCTCONTAM[d.userData.part]){ var e=DUCTFLOW[DUCTFLOW.length-1]; e.dyn=true; e.ck0=e.ck; }
});
/* contaminated case: while DV-101 is on the bypass the whole exhaust route (terminals → DV-101 → FAN-103B → stack)
   turns pink; in normal running it is orange */
var CONTAMPATHS=['exA','exB','exC','exMain','exByp'], dvPink=null;
function contamRoute(on){
  if(on===dvPink) return; dvPink=on;
  ALLPATHS.forEach(function(p){
    for(var k=0;k<CONTAMPATHS.length;k++) if(p.pts===PATHS[CONTAMPATHS[k]]){
      if(!p.ck0) p.ck0=p.ck.slice();
      for(var i=0;i<p.ck.length;i++) p.ck[i]=on?'c':p.ck0[i];
    }
  });
  DUCTFLOW.forEach(function(d){ if(d.dyn) d.ck=on?'c':d.ck0; });
  refreshPathColors(m.a); colorRibbons(); colorDuctFlow();
}
function line3(pts){ var cp=new THREE.CurvePath(); for(var i=0;i<pts.length-1;i++) cp.add(new THREE.LineCurve3(W(pts[i][0],pts[i][1],pts[i][2]),W(pts[i+1][0],pts[i+1][1],pts[i+1][2]))); return cp; }
// the straight runs that are boxes or open cylinders rather than swept ducts
addDuctFlow(line3([[-BX-1.2,COMP.y,COMP.z],[COMP.x-2.2,COMP.y,COMP.z]]),1.15,'Qfa',1,'f','oa');                         // louvre → compressor
addDuctFlow(roundedPath([[P_AHU_SUP.x+0.2,P_AHU_SUP.y,P_AHU_SUP.z],[RX,P_AHU_SUP.y,P_AHU_SUP.z+0.6],[RX,P_AHU_SUP.y,RZ]],1.2),0.85,'Qsup',1,'m','sup');  // supply boot
function colorDuctFlow(){
  var states=m.a;
  DUCTFLOW.forEach(function(d){
    if(colorMode==='temp' && states) tempColor(states[d.tk]!==undefined?states[d.tk]:21,d.mat.color);
    else streamColor(d.ck,d.mat.color);
  });
}
function updateDuctFlow(dt,speed,fl){
  var ref=Math.max(fl.ref||1,0.5);
  DUCTFLOW.forEach(function(d){
    var q=(fl[d.q]||0)*d.share, ff=Math.max(0,Math.min(3,q/ref));
    d.mesh.visible=q>0.02;
    d.tex.offset.x-=dt*speed*ff*2.2;                  // −offset moves the chevrons downstream
  });
}

/* ============================================================== labels */
function roundRect(ctx,x,y,w,h,rr){
  ctx.beginPath(); ctx.moveTo(x+rr,y); ctx.lineTo(x+w-rr,y); ctx.quadraticCurveTo(x+w,y,x+w,y+rr);
  ctx.lineTo(x+w,y+h-rr); ctx.quadraticCurveTo(x+w,y+h,x+w-rr,y+h); ctx.lineTo(x+rr,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-rr); ctx.lineTo(x,y+rr); ctx.quadraticCurveTo(x,y,x+rr,y); ctx.closePath();
}
function makeLabelSprite(text,sub,scale){
  var dpr=2,pad=14,fs=30,ss=21,w=0;
  var cv=document.createElement('canvas'),ctx=cv.getContext('2d');
  ctx.font='600 '+fs+'px "IBM Plex Sans", sans-serif'; w=ctx.measureText(text).width;
  ctx.font='400 '+ss+'px "IBM Plex Mono", monospace'; w=Math.max(w,ctx.measureText(sub||'').width);
  var Wd=Math.ceil(w+pad*2), Hh=sub?Math.ceil(fs+ss+pad*2+6):Math.ceil(fs+pad*2);
  cv.width=Wd*dpr; cv.height=Hh*dpr; ctx.scale(dpr,dpr);
  ctx.fillStyle=T.dark?'rgba(14,20,27,0.88)':'rgba(255,255,255,0.90)';
  ctx.strokeStyle=T.dark?'rgba(130,155,180,0.45)':'rgba(40,60,80,0.25)'; ctx.lineWidth=1.5;
  roundRect(ctx,0,0,Wd,Hh,5); ctx.fill(); ctx.stroke();
  ctx.fillStyle=T.ink; ctx.textBaseline='top';
  ctx.font='600 '+fs+'px "IBM Plex Sans", sans-serif'; ctx.fillText(text,pad,pad-2);
  if(sub){ ctx.fillStyle=T.inkDim; ctx.font='400 '+ss+'px "IBM Plex Mono", monospace'; ctx.fillText(sub,pad,pad+fs+2); }
  var tex=new THREE.CanvasTexture(cv); tex.anisotropy=4;
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,sizeAttenuation:false}));
  sp.renderOrder=10; sp.scale.set(Wd*scale,Hh*scale,1);
  return sp;
}
var RIGLABELS=[
  {text:'Fresh-air compressor',sub:'FAN-101 · 100 % fresh air, once through',a:W(COMP.x,COMP.y+4.2,COMP.z),o:W(-3,9,3)},
  {text:'Fresh-air header',sub:'→ air-pump Cu core (bypass only for the baseline test)',a:W(HX,HY+1.2,-4),o:W(-9,6,10),tier:'plant'},
  {text:'AHU · 100 % fresh air',sub:'no mixing box, no recirculation, no exhaust inside',a:C2W(1,YT,0),o:W(9,6,13)},
  {text:'Heat-recovery air-pump unit',sub:'Cu plate core · the only exhaust path',a:C2W(MXC,MY+MH/2,MZ),o:W(-6,13,-8)},
  {text:'Supply riser',sub:'FT-102 airflow → 4 BIBO HEPA terminals',a:W(RX,22,RZ),o:W(6,3,9)},
  {text:'Supply-air station',sub:'before the clean room · TT/MT-105 · PDT-107 · PT-103',a:W(RX,STN.p,RZ+2.6),o:W(-12,7,6)},
  {text:'Ceiling BIBO HEPA terminal 1',sub:'H14 · bag-in/bag-out from the ceiling void',a:W(14,CEIL-0.4,0),o:W(-3,-6,13)},
  {text:'LAF hood over the filler',sub:'H14 BIBO · 40 × 40 mm first-air nozzle · ≈ 0.42 m/s at the needles',a:W(LAF.x1,LAF.y1,LAF.z1),o:W(4,6,10)},
  {text:'Ceiling BIBO HEPA terminals 2 + 3',sub:'H14 · above the operator · down to exhaust terminal 3',a:W(CT.x,CEIL-0.4,CT.z[1]+CT.a/2),o:W(3,5,12)},
  {text:'Low-level exhaust terminals',sub:'H14 BIBO · straight to the air pump',a:W(0.6,GRILLE[0][0]+2,GRILLE[0][1]),o:W(9,-1,12)},
  {text:'Exhaust terminal 3',sub:'H14 BIBO · low on the wall behind the operator',a:W(BX-TH,T3.y+2,T3.z+3.5),o:W(6,-2,12)},
  {text:'PT-102 exhaust particles',sub:'diverts dirty exhaust before the air pump',a:W(-17,EXY+3.2,EXZ),o:W(4,8,6),tier:'plant'},
  {text:'DV-101 diverter',sub:'three-way · spring return · fail-safe to the bypass',a:W(DVX,EXY+1.4,EXZ+1.6),o:W(-3,6,8),tier:'plant'},
  {text:'FAN-103B exhaust bypass',sub:'contaminated exhaust skips the Cu core · out through the common roof stack',a:W(BYP.fx,BYP.y+3,BYP.z),o:W(4,9,9),tier:'plant'},
  {text:'Clean room',sub:'ACH = supply airflow ÷ room volume',a:W(26,30,-16),o:W(-4,14,-6),tier:'aux'},
  {text:'HMI-101 touch screen',sub:'7-inch · every set point',a:W(-38,46.8,BZ+2),o:W(-6,6,6),tier:'plant'},
  {text:'Main controller PCB',sub:'ESP32-S3 · 3 × ACS712 current',a:W(-21,PCB.y1,PCB.z+0.3),o:W(3,7,3),tier:'plant'},
  {text:'PCB wiring harness',sub:'flat FR4 strips, no loose wires',a:W(-8,TH+0.3,-14),o:W(18,-4,-6),tier:'plant',wire:true},
  {text:'Exhaust outlet: common roof stack',sub:'both exhausts · H13 final filter · rain cap · far from the fresh-air intake',a:W(BYP.sx,BYP.top+2.3,BYP.sz),o:W(6,3,6)},
  {text:'Acrylic enclosure',sub:'1000 × 500 × 500 mm · 5 mm PMMA',a:W(BX,BY,BZ),o:W(8,2,8)},
  {text:'Vial filling machine',sub:'along the right wall · open RABS under the LAF',a:FW(44,VF.deck+8.4,VF.z0),o:W(-6,9,-6)},
  {text:'Pass box',sub:'material transfer · interlocked doors + UV',a:W((PBX.x0+PBX.x1)/2,PBX.y1+0.3,BZ),o:W(-8,7,6)},
  {text:'Operator',sub:'under ceiling terminals 2 + 3 · down-flow to exhaust terminal 3',a:W(OPW.x,25.6,OPW.z),o:W(5,6,9)},
  {text:'Air particle sensor',sub:'PT-101 · room air + fill-point probe',a:W(PT.x,PT.y+2.1,PT.z),o:W(-2,18,4)},
  {text:'Sample ports SP-101 … SP-103',sub:'ISO 21501-4 counter outside: fill-point + room probes, filtered return',a:W(16,16,-BZ),o:W(-9,-4,4)},
  {text:'24 V DC supply',sub:'feeds the PCB',a:W(-40,TH+3.2,-20),o:W(-5,-5,-4),tier:'aux'},
  {text:'Room T + RH',sub:'MT-106 · SHT31',a:W(44,24,-BZ+TH+1.2),o:W(4,6,4),tier:'aux'},
  {text:'Room pressure',sub:'PDT-101 · SDP810',a:W(TH/2+1.2,31.5,-19),o:W(5,5,-2),tier:'aux'}
];
var labelGroup=new THREE.Group(); scene.add(labelGroup);
var leaderMat=new THREE.LineBasicMaterial({color:T.metalDark.clone(),transparent:true,opacity:0.9});
var labelMode='off', REACH=2.0;   // labels start on None
function buildLabels(){
  while(labelGroup.children.length){
    var c=labelGroup.children.pop();
    if(c.material && c.material!==leaderMat){ if(c.material.map) c.material.map.dispose(); c.material.dispose(); }
    if(c.geometry) c.geometry.dispose();
  }
  if(labelMode==='off') return;
  function put(anchor,pos,text,sub,scale){
    var sp=makeLabelSprite(text,sub,scale); sp.position.copy(pos); labelGroup.add(sp);
    var knee=anchor.clone().lerp(pos,0.72); knee.y=pos.y;
    labelGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([anchor.clone(),knee,pos.clone()]),leaderMat));
    var dot=new THREE.Mesh(new THREE.SphereGeometry(0.22,10,8),new THREE.MeshBasicMaterial({color:leaderMat.color}));
    dot.position.copy(anchor); dot.renderOrder=9; labelGroup.add(dot);
  }
  RIGLABELS.forEach(function(d){
    if(d.tier==='aux' && labelMode!=='all') return;
    if(d.tier==='plant' && labelMode==='key') return;
    if(d.wire && !wiringOn) return;               // no harness label while the wiring is hidden
    put(d.a,d.a.clone().add(d.o),d.text,d.sub,0.00052);
  });
  if(labelMode==='plant'||labelMode==='all'){
    labels.forEach(function(d){
      if(d.tier==='aux' && labelMode!=='all') return;
      var a=C2W(d.anchor.x,d.anchor.y,d.anchor.z);
      put(a,a.clone().add(d.off.clone().multiplyScalar(REACH*K)),d.text,d.sub,0.00040);
    });
  }
}
function refreshLabels(){ buildLabels(); labelGroup.visible=labelMode!=='off'; }

/* ---------------------------------------------------- live sensor tags */
var tagGroup=new THREE.Group(); scene.add(tagGroup);
var TAGDEF=[
  ['TT-101',W(HX-1.8,HY+3.4,-1.6),'in'], ['FT-101',W(HX-1.8,HY-3.2,2.4),'in'],
  ['FAN-101',W(COMP.x+1,COMP.y+6.6,COMP.z+2),'out'],
  ['TT-109',C2W(-9.4,YT+1.6,0.8),'in'], ['TT-103',C2W(-0.25,YT+3.3,0),'in'],
  ['TT-104',C2W(3.35,YT+1.6,0),'in'], ['TT-105',W(RX-8,STN.t+1.4,RZ+3),'in'],
  ['PDT-107',W(RX-8,STN.p,RZ+3),'in'], ['PT-103',W(RX-8,STN.pt-1.4,RZ+3),'in'],
  ['PDT-F',C2W(-5.4,YT+5.4,0),'in'], ['PDT-106',C2W(3.2,YT+5.4,0),'in'],
  ['TT-107',W(-12.6,EXY+3.6,EXZ+2),'in'], ['PDT-102',C2W(8.2,YT+3.1,0.5),'in'],
  ['PT-102',W(-18,EXY+6.4,EXZ),'in'], ['DV-101',W(DVX-3,EXY+5.2,EXZ+3),'out'],
  ['FAN-103B',W(BYP.fx,BYP.y+4.8,BYP.z+2.5),'out'], ['FAN-102',C2W(5.0,Y0-2.9,Z1+0.9),'out'],
  ['CMP-101',C2W(-6.6,Y0-3.3,Z1+1.2),'out'], ['FAN-103',C2W(MX0+1.4,MY+MH/2+2.4,MZL),'out'],
  ['TT-108',C2W(-18.3,MY+MH/2+2.6,MZL),'in'],
  ['FT-102',W(RX+0.5,24,RZ+3.4),'in'], ['TT-106',W(42,28,-21),'in'], ['PDT-101',W(4,35,-19),'in'],
  ['ACH',W(20,30,4),'calc'], ['CT',W(-21,PCB.y0-2.4,PCB.z+1.2),'in'], ['PT-101',W(PT.x-7,PT.y+1,PT.z+2),'in']
];
var TAGS=TAGDEF.map(function(d){
  var cv=document.createElement('canvas'); cv.width=600; cv.height=176;     // 2× so the Large readings stay sharp
  var tex=new THREE.CanvasTexture(cv); tex.anisotropy=4;
  // constant on-screen size, so tags stay readable from the whole-box view to close-ups
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,sizeAttenuation:false}));
  var big=d[0]==='ACH'; sp.scale.set(big?0.15:0.105,big?0.044:0.031,1); sp.position.copy(d[1]); sp.renderOrder=11;
  tagGroup.add(sp);
  return {id:d[0],kind:d[2],cv:cv,tex:tex,sp:sp,last:''};
});
function drawTag(t,line1,line2,state){
  var key=line1+'|'+line2+'|'+state+'|'+T.dark; if(key===t.last) return; t.last=key;
  var c=t.cv.getContext('2d'), w=300, h=88;
  c.setTransform(2,0,0,2,0,0); c.clearRect(0,0,w,h);
  c.fillStyle=T.dark?'rgba(10,15,21,0.92)':'rgba(255,255,255,0.94)';
  roundRect(c,2,2,w-4,h-4,10); c.fill();
  c.lineWidth=3; c.strokeStyle=state==='alarm'?T.bad:(t.kind==='out'?tok('--sig-out'):(t.kind==='calc'?tok('--mix'):tok('--sig-in')));
  roundRect(c,2,2,w-4,h-4,10); c.stroke();
  c.fillStyle=T.inkDim; c.font='600 24px "IBM Plex Mono", monospace'; c.textBaseline='top'; c.fillText(line1,14,8);
  c.fillStyle=T.ink; c.font='600 34px "IBM Plex Mono", monospace'; c.fillText(line2,14,40);
  t.tex.needsUpdate=true;
}

/* ============================================================ the model */
var m=RigModel.create({season:'summer'}), P=m.P, P0=RigModel.defaults();
var MODE={
  winter:{dir:1, coils:{preheat:'hot',cooling:'idle',reheat:'hot',extract:'cold'},
    lbl:{preheat:['Pre-heat coil','air pump condenser'],cooling:['Cooling coil','idle in heating mode'],
         reheat:['Reheat coil','PTC trim heater'],extract:['Exhaust-air coil','air pump evaporator']}},
  summer:{dir:-1, coils:{preheat:'idle',cooling:'cold',reheat:'hot',extract:'hot'},
    lbl:{preheat:['Pre-heat coil','idle in cooling mode'],cooling:['Cooling coil','air pump evaporator'],
         reheat:['Reheat coil','desuperheater + PTC trim'],extract:['Exhaust-air coil','air pump condenser']}}
};
var state={season:'summer',casing:'ghost',explode:0,speed:1,simSpeed:10,doors:true,refrig:true,ducts:true,spin:true,playing:true};
var COILS={preheat:coilPreheat,cooling:coilCooling,reheat:coilReheat,extract:coilExtract};
var COILLBL={preheat:lblPre,cooling:lblCool,reheat:lblRe,extract:lblExt};
var coilMat={};
Object.keys(COILS).forEach(function(k){ coilMat[k]={hot:M.coilHot.clone(),cold:M.coilCold.clone(),idle:M.coilIdle}; });
function coilRoles(){
  var d=MODE[state.season].coils, r={};
  Object.keys(d).forEach(function(k){ r[k]=d[k]; });
  if(!m.recovery){ r.extract='idle'; }
  return r;
}
function applySeason(){
  var d=MODE[state.season];
  m.season=state.season;
  loadFields();
  var roles=coilRoles();
  Object.keys(COILS).forEach(function(k){
    COILS[k].userData.fins.material=coilMat[k][roles[k]];
    COILLBL[k].text=d.lbl[k][0]; COILLBL[k].sub=d.lbl[k][1];
  });
  if(!m.recovery){
    COILLBL.preheat.sub=state.season==='winter'?'electric (baseline test)':'idle in cooling mode';
    COILLBL.cooling.sub=state.season==='summer'?'plain chiller (baseline test)':'idle in heating mode';
    COILLBL.extract.sub='off — recovery bypassed';
  }
  document.getElementById('lblCoil').textContent=state.season==='winter'?'After pre-heat set point °C':'Off-coil set point °C';
  refreshLabels(); syncModePill();
}
function applyCasing(){
  casingParts.forEach(function(o){
    if(state.casing==='off'){ o.visible=false; }
    else { o.visible=true; o.material.opacity=state.casing==='solid'?0.78:0.2; }
  });
  doors.visible = state.doors && state.casing!=='off';
}
function applyBox(v){
  MR.acrylic.opacity=v==='frost'?0.38:0.12; MR.acrylic.roughness=v==='frost'?0.85:0.08;
  box3d.visible=v!=='off'; MR.acrylic.needsUpdate=true;
}
function applyExplode(){
  var a=state.explode;
  explodables.forEach(function(e){
    var s=(e.scale||2.5)*a;
    e.obj.position.set(e.base.x+e.dir.x*s, e.base.y+e.dir.y*s, e.base.z+e.dir.z*s);
  });
  wallParts.forEach(function(w){ w.obj.position.copy(w.base).addScaledVector(w.dir,a*26); });
  casingParts.forEach(function(o){
    if(state.casing!=='off') o.material.opacity=(state.casing==='solid'?0.78:0.2)*(1-a*0.75);
  });
  ribbons.visible = document.getElementById('cbRibbon').checked && a<0.25;
}

/* ---------------------------------------------------------- formatting */
function f1(v){ return (Math.round(v*10)/10).toFixed(1); }
function f0(v){ return String(Math.round(v)); }
function f2(v){ return (Math.round(v*100)/100).toFixed(2); }
function sgn(v,d){ var s=(d===0?f0(v):(d===2?f2(v):f1(v))); return (v<0?'−':'')+s.replace('-',''); }
function tC(v){ return sgn(v)+' °C'; }
function hms(t){ t=Math.floor(t); var h=Math.floor(t/3600), mi=Math.floor(t%3600/60), s=t%60;
  return (h<10?'0':'')+h+':'+(mi<10?'0':'')+mi+':'+(s<10?'0':'')+s; }
function kfmt(v){ v=Math.max(0,v); return v>=1e6?(v/1e6).toFixed(2)+'M':(v>=1e4?Math.round(v/1e3)+'k':(v>=1e3?(v/1e3).toFixed(1)+'k':String(Math.round(v)))); }
/* EU GMP Annex 1 (2022) / ISO 14644-1 airborne particle limits per m³, in operation */
function gradeOf(c05,c5){
  if(c05<=3520&&c5<=29) return {g:'A',iso:'ISO 5',short:'Grade A · ISO 5'};
  if(c05<=352000&&c5<=2930) return {g:'B',iso:'ISO 7',short:'Grade B in op · ISO 7'};
  if(c05<=3520000&&c5<=29300) return {g:'C',iso:'ISO 8',short:'Grade C in op · ISO 8'};
  return {g:'—',iso:'> ISO 8',short:'above Grade C'};
}
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

/* ====================================================================== HMI */
var $=function(id){ return document.getElementById(id); };
var hmiEl=$('hmi');
/* sensors and actuators, with the board channel each one uses */
var IO=[
  ['TT-101','Fresh-air temperature',function(){return sgn(m.s.TT101)+' °C';},'SHT31 on the fresh-air header','I²C mux ch0 · 0x44','in'],
  ['MT-101','Fresh-air humidity',function(){return f0(m.s.MT101)+' %';},'SHT31','I²C mux ch0','in'],
  ['FT-101','Fresh-air flow',function(){return f2(m.s.FT101)+' m³/h';},'Omron D6F-W04A1 air velocity','ADC1_CH0 · GPIO1','in'],
  ['TT-109','Fresh air off the Cu core (pre-cooled / pre-heated)',function(){return sgn(m.s.TT109)+' °C';},'DS18B20 probe at the AHU inlet','1-Wire A · GPIO15','in'],
  ['TT-103','Air after pre-heat',function(){return sgn(m.s.TT103)+' °C';},'DS18B20 probe','1-Wire A · GPIO15','in'],
  ['TT-104','Air off the cooling coil',function(){return sgn(m.s.TT104)+' °C';},'DS18B20 probe','1-Wire A · GPIO15','in'],
  ['TT-105','Supply-air temperature, supply-air station before the clean room',function(){return sgn(m.s.TT105)+' °C';},'SHT31 probe in the supply riser','I²C mux ch1 · 0x44','in'],
  ['MT-105','Supply-air humidity, supply-air station',function(){return f0(m.s.MT105)+' %';},'SHT31 (same probe)','I²C mux ch1','in'],
  ['FT-102','Final supply airflow',function(){return f2(m.s.FT102)+' m³/h';},'Omron D6F-W04A1 in the riser','ADC1_CH1 · GPIO2','in'],
  ['PDT-101','Clean-room pressure',function(){return sgn(m.s.PDT101)+' Pa';},'Sensirion SDP810-125Pa','I²C mux ch2 · 0x25','in'],
  ['PDT-102','AHU H13 HEPA final filter ΔP (final 450 Pa)',function(){return f0(m.s.PDT102)+' Pa';},'Sensirion SDP810-500Pa on the AHU sensor hub','I²C mux ch3 · 0x25','in'],
  ['PDT-103','AHU pre-filter ΔP (final 150 Pa)',function(){return f0(m.s.PDT103)+' Pa';},'Sensirion SDP810-500Pa on the AHU sensor hub','I²C mux 2 ch0 · 0x25','in'],
  ['PDT-104','AHU panel filter ΔP (final 150 Pa)',function(){return f0(m.s.PDT104)+' Pa';},'Sensirion SDP810-500Pa on the AHU sensor hub','I²C mux 2 ch1 · 0x25','in'],
  ['PDT-105','AHU bag filter ΔP (final 250 Pa)',function(){return f0(m.s.PDT105)+' Pa';},'Sensirion SDP810-500Pa on the AHU sensor hub','I²C mux 2 ch2 · 0x25','in'],
  ['PDT-106','Supply fan FAN-102 pressure rise (fan proving)',function(){return f0(m.s.PDT106)+' Pa';},'All Sensors DLHR-L10D ±2.5 kPa on the AHU sensor hub','I²C mux 2 ch3 · 0x29','in'],
  ['PDT-107','Supply-duct static pressure before the clean room',function(){return f0(m.s.PDT107)+' Pa';},'Sensirion SDP810-500Pa at the supply-air station','I²C mux 2 ch4 · 0x25','in'],
  ['PT-103','Supply-air particles ≥0.5 µm after the AHU HEPA',function(){return kfmt(m.s.PT103)+' /m³';},'Sensirion SPS30 on an isokinetic probe in the riser (indicative)','I²C mux 2 ch5 · 0x69','in'],
  ['TT-106','Clean-room temperature',function(){return sgn(m.s.TT106)+' °C';},'SHT31','I²C mux ch4 · 0x44','in'],
  ['MT-106','Clean-room humidity',function(){return f0(m.s.MT106)+' %';},'SHT31','I²C mux ch4','in'],
  ['TT-107','Exhaust air to the air pump',function(){return sgn(m.s.TT107)+' °C';},'DS18B20 probe on the exhaust main','1-Wire B · GPIO16','in'],
  ['TT-108','Exhaust after the air-pump coil',function(){return sgn(m.s.TT108)+' °C';},'DS18B20 probe','1-Wire B · GPIO16','in'],
  ['CT-101','Current: air-pump compressor',function(){return f2(m.s.CT101)+' A';},'ACS712-05B on the PCB','ADC1_CH3 · GPIO4','in'],
  ['CT-102','Current: fans',function(){return f2(m.s.CT102)+' A';},'ACS712-05B on the PCB','ADC1_CH4 · GPIO5','in'],
  ['CT-103','Current: PTC reheat',function(){return f2(m.s.CT103)+' A';},'ACS712-05B on the PCB','ADC1_CH5 · GPIO6','in'],
  ['VT-101','DC bus voltage',function(){return f1(m.s.VT101)+' V';},'100 k / 10 k divider','ADC1_CH6 · GPIO7','in'],
  ['PT-101','Airborne particles ≥0.5 / ≥5.0 µm: room · fill point',function(){return kfmt(m.s.PT101)+' · '+kfmt(m.s.PT101A)+' /m³';},'Sensirion SPS30 ×2 (indicative), 2-port manifold: room air + fill-point probe. Classification: ISO 21501-4 counter via SP-101 (fill point) + SP-103 (room)','I²C mux ch5 · 0x69','in'],
  ['PT-102','Exhaust particles ≥0.5 µm, before DV-101',function(){return kfmt(m.s.PT102)+' /m³ · trip '+kfmt(P.pxTrip);},'Sensirion SPS30 on the exhaust main (indicative)','I²C mux ch7 · 0x69','in'],
  ['ACH','Air changes per hour',function(){return f1(m.kpi.ach)+' /h';},'FT-102 ÷ clean-room volume','calculated','calc'],
  ['FAN-101','Fresh-air compressor speed',function(){return f0(m.act.fa*100)+' %';},'24 V BLDC centrifugal blower','PWM GPIO38 · tach GPIO10','out'],
  ['FAN-102','Supply fan speed',function(){return f0(m.act.sf*100)+' %';},'24 V EC plug fan','PWM GPIO39 · tach GPIO11','out'],
  ['FAN-103','Exhaust fan (air-pump unit) / FAN-103B (exhaust bypass)',function(){return f0(m.act.ef*100)+' % · '+(m.act.dv>0.5?'FAN-103B':'FAN-103');},'2 × 24 V EC fan, one PWM; DV-101 end switch powers the fan of the open path','PWM GPIO40 · tach GPIO12','out'],
  ['DV-101','Exhaust three-way diverter: air pump ⇄ FAN-103B bypass',function(){return m.act.dv>0.5?'bypass':(m.act.dv<0.05?'to air pump':'moving '+f0(m.act.dv*100)+' %');},'24 V spring-return on/off actuator + SPDT end switch (fail-safe: bypass)','MOSFET · GPIO21','out'],
  ['CMP-101','Air-pump compressor',function(){return f0(m.act.cmp*100)+' %';},'24 V BLDC R32 compressor + driver','0–5 V via PWM-RC · GPIO41','out'],
  ['RV-101','Reversing valve',function(){return m.season==='winter'?'heating':'cooling';},'4-way valve coil','relay · GPIO42','out'],
  ['EEV-101','Expansion valve',function(){return f0(80+m.act.cmp*400)+' steps';},'stepper EEV','STEP/DIR · GPIO13/14','out'],
  ['HTR-101','Reheat PTC element',function(){return f0(m.act.rh*100)+' %';},'24 V PTC heater','MOSFET PWM · GPIO47','out'],
  ['HMI-101','Touch screen',function(){return 'online';},'7-inch HMI display','UART TX17 / RX18','out']
];
function ioIndex(tag){ for(var i=0;i<IO.length;i++) if(IO[i][0]===tag) return i; return -1; }

/* KPI bar */
var KPIS=[
  ['ach','Clean-room ACH','m'],['dp','Room pressure','g'],['rt','Room temp','m'],['rrh','Room RH','m'],
  ['pt','Particles ≥0.5 µm','r'],['q','Supply airflow','m'],['fa','Fresh air','f'],['pw','Power now','p'],['red','Energy saving','g'],['co2','CO₂ footprint','r']
];
$('kbar').innerHTML=KPIS.map(function(k){
  return '<div class="kp '+k[2]+'"><div class="n">'+k[1]+'</div><div class="v" id="k-'+k[0]+'">–</div><div class="d" id="kd-'+k[0]+'">&nbsp;</div></div>';
}).join('');

/* Overview mimic */
$('pane-ov').innerHTML='<svg class="mimic" viewBox="0 0 1110 252" role="img" aria-label="Rig overview mimic">'+
 /* lines: fresh (through the air-pump Cu core; the straight line is the baseline-test bypass) */
 '<path class="ln lf" d="M50 110H76M108 110H190"/><path class="ln lf" d="M190 110V165H215"/><path class="ln lf" d="M355 165H375V110H400"/>'+
 '<path class="ln lf" d="M190 110H375" stroke-dasharray="4 4" opacity=".55"/><text x="282" y="104" text-anchor="middle" class="lb">bypass (baseline)</text>'+
 /* supply */
 '<path class="ln lm" d="M400 110H880"/><path class="ln lm" d="M880 110H902V40H1060V60M972 40V60"/>'+
 /* exhaust: room → exhaust HEPA (H14 BIBO terminals at the room wall: all return air is filtered here) → PT-102 → DV-101
    three-way valve → air-pump unit → H13 final filter → common stack. Contaminated case: DV-101 flips → FAN-103B → along the bottom → the same common
    stack (one outlet, one rain cap). The bypass route is always drawn: grey dashed on standby, solid pink while
    DV-101 is on it; the normal exhaust is orange. */
 '<path class="ln lr" d="M930 196H905V205H640" id="m-exm"/><path class="ln lr" d="M640 205H355" id="m-exa"/><path class="ln lr" d="M215 205H34" id="m-exb"/>'+
 '<path class="ln lr" d="M34 205H10" id="m-stk"/>'+
 '<path class="ln lc off" d="M640 205V234H34V205" id="m-bypl"/>'+
 '<path class="flow" id="fl-f" d="M50 110H190V165H215M355 165H375V110H400"/><path class="flow" id="fl-s" d="M400 110H880H902V40H1060"/><path class="flow" id="fl-r" d="M930 196H905V205H640"/><path class="flow" id="fl-ra" d="M640 205H355M215 205H10"/><path class="flow" id="fl-rb" d="M640 205V234H34V205H10"/>'+
 /* compressor */
 '<circle cx="92" cy="110" r="16" class="box"/><path d="M82 104l20 12M82 116l20-12" stroke="var(--ink-dim)" stroke-width="2"/>'+
 '<text x="92" y="146" text-anchor="middle" class="lb">FAN-101</text><text x="92" y="161" text-anchor="middle" class="val" id="m-fan101">–</text>'+
 '<text x="8" y="96" class="lb">Outdoor</text>'+
 '<rect class="tag" x="118" y="62" width="104" height="32" rx="4"/><text x="126" y="75" class="lb">TT-101 · MT-101</text><text x="126" y="89" class="val" id="m-tt101">–</text>'+
 '<rect class="tag" x="226" y="62" width="84" height="32" rx="4"/><text x="234" y="75" class="lb">FT-101</text><text x="234" y="89" class="val" id="m-ft101">–</text>'+
 /* recovery unit */
 '<rect class="box" x="215" y="146" width="140" height="78" rx="4"/><text x="285" y="140" text-anchor="middle" class="lb">Air-pump unit · Cu core</text>'+
 '<path d="M265 160l40 40M305 160l-40 40" stroke="var(--copper,#b9712f)" stroke-width="3"/>'+
 '<rect x="238" y="194" width="12" height="22" fill="var(--refrig)" opacity=".55"/>'+
 '<text x="322" y="182" class="val" id="m-hr">–</text>'+
 '<text x="8" y="160" class="lb">Exhaust</text><text x="8" y="174" class="lb">stack</text>'+
 '<rect class="tag" x="116" y="170" width="80" height="30" rx="4"/><text x="122" y="182" class="lb">TT-108</text><text x="122" y="195" class="val" id="m-tt108">–</text>'+
 /* AHU: 100 % fresh air, no mixing box, no core */
 '<rect class="unit" x="400" y="66" width="480" height="96" rx="6"/><text x="408" y="60" class="lb">AHU · 100 % fresh air</text>'+
 '<path d="M420 96v28M428 96v28M436 96v28" stroke="var(--ink-dim)" stroke-width="2"/><text x="428" y="152" text-anchor="middle" class="lb">Filters</text>'+
 '<text x="500" y="93" text-anchor="middle" class="lb">no mixing</text><text x="500" y="106" text-anchor="middle" class="lb">no recirc.</text>'+
 '<rect x="550" y="96" width="16" height="28" fill="var(--return)" opacity=".7" id="m-phc"/><text x="558" y="152" text-anchor="middle" class="lb">Pre-heat</text>'+
 '<rect x="602" y="96" width="16" height="28" fill="var(--fresh)" opacity=".7" id="m-ccc"/><text x="610" y="152" text-anchor="middle" class="lb">Cool</text>'+
 '<rect x="652" y="96" width="16" height="28" fill="var(--return)" opacity=".7" id="m-rhc"/><text x="660" y="152" text-anchor="middle" class="lb">Reheat</text>'+
  '<circle cx="768" cy="110" r="14" class="box"/><path d="M760 104l16 12M760 116l16-12" stroke="var(--ink-dim)" stroke-width="2"/><text x="768" y="152" text-anchor="middle" class="lb">Fan</text>'+
 '<rect x="814" y="94" width="18" height="32" class="box"/><path d="M818 98l10 4-10 4 10 4-10 4 10 4-10 4" stroke="var(--ink-dim)" fill="none"/><text x="823" y="152" text-anchor="middle" class="lb">HEPA</text>'+
 '<text x="558" y="138" text-anchor="middle" class="val" id="m-ph">–</text>'+
 '<text x="610" y="138" text-anchor="middle" class="val" id="m-cc">–</text><text x="660" y="138" text-anchor="middle" class="val" id="m-rh">–</text>'+
 '<text x="768" y="138" text-anchor="middle" class="val" id="m-sf">–</text>'+
 '<text x="404" y="179" class="val" id="m-dps">–</text>'+
 '<text x="823" y="138" text-anchor="middle" class="val" id="m-hepa">–</text>'+
 '<rect class="tag" x="440" y="14" width="84" height="32" rx="4"/><text x="448" y="27" class="lb">TT-109 core</text><text x="448" y="41" class="val" id="m-tt109">–</text>'+
 '<rect class="tag" x="530" y="14" width="84" height="32" rx="4"/><text x="538" y="27" class="lb">TT-103 pre</text><text x="538" y="41" class="val" id="m-tt103">–</text>'+
 '<rect class="tag" x="620" y="14" width="84" height="32" rx="4"/><text x="628" y="27" class="lb">TT-104 coil</text><text x="628" y="41" class="val" id="m-tt104">–</text>'+
 '<path d="M482 46V100M572 46V100M662 46V100" stroke="var(--line)" stroke-dasharray="2 3"/>'+
 /* supply-air station on the riser, before the clean room */
 '<rect class="tag" x="712" y="4" width="122" height="30" rx="4"/><text x="720" y="16" class="lb">TT-105 · MT-105</text><text x="720" y="29" class="val" id="m-tt105">–</text>'+
 '<rect class="tag" x="838" y="4" width="62" height="30" rx="4"/><text x="846" y="16" class="lb">PDT-107</text><text x="846" y="29" class="val" id="m-pdt107">–</text>'+
 '<rect class="tag" x="998" y="4" width="106" height="30" rx="4" id="m-pt103b"/><text x="1006" y="16" class="lb">PT-103 supply</text><text x="1006" y="29" class="val" id="m-pt103">–</text>'+
 '<text x="716" y="50" class="lb">supply-air station (riser)</text>'+
 '<rect class="tag" x="910" y="4" width="84" height="30" rx="4"/><text x="918" y="16" class="lb">FT-102</text><text x="918" y="29" class="val" id="m-ft102">–</text>'+
 /* exhaust safety: PT-102, DV-101, FAN-103B bypass */
 '<rect class="tag" x="790" y="219" width="108" height="32" rx="4" id="m-pt102b"/><text x="798" y="232" class="lb">PT-102 exhaust</text><text x="798" y="246" class="val" id="m-pt102">–</text>'+
 '<rect class="tag" x="680" y="219" width="96" height="32" rx="4"/><text x="688" y="232" class="lb">TT-107 exhaust</text><text x="688" y="246" class="val" id="m-tt107">–</text>'+
 /* exhaust HEPA at the room wall (the H14 BIBO exhaust terminals): every bit of return air is filtered before it reaches
    the air pump or, if contaminated, the FAN-103B bypass. The H13 final filter on the common stack is the last stage. */
 '<rect x="922" y="184" width="16" height="24" class="box"/><path d="M926 187l8 3-8 3 8 3-8 3 8 3-8 3" stroke="var(--ink-dim)" fill="none"/>'+
 '<text x="916" y="181" text-anchor="end" class="lb">Exhaust H14 ×3</text>'+
 '<rect x="12" y="196" width="18" height="18" class="box"/><path d="M15 199l12 3-12 3 12 3-12 3" stroke="var(--ink-dim)" fill="none"/>'+
 '<text x="8" y="190" class="lb">H13 final</text>'+
 /* DV-101 three-way valve: inlet from the room (right), port to the Cu core (left), port to the bypass (down).
    Open ports carry the stream colour, the shut port is solid grey; the vane flips from the core port to the bypass port. */
 '<path class="vp n" id="m-v3i" d="M654 196L654 214L640 205Z"/><path class="vp n" id="m-v3a" d="M626 196L626 214L640 205Z"/>'+
 '<path class="vp x" id="m-v3b" d="M631 220L649 220L640 205Z"/>'+
 '<line x1="640" y1="205" x2="652" y2="205" class="vv" id="m-v3v" transform="rotate(180 640 205)"/><circle cx="640" cy="205" r="3" class="vc"/>'+
 '<text x="636" y="190" text-anchor="end" class="lb">DV-101</text>'+
 '<text x="644" y="190" text-anchor="start" class="val" id="m-dv">–</text>'+
 '<circle cx="587" cy="234" r="9" class="box"/><path d="M581 230l12 8M581 238l12-8" stroke="var(--ink-dim)" stroke-width="2"/>'+
 '<text x="587" y="251" text-anchor="middle" class="lb hz" id="m-bypt">FAN-103B</text>'+
 '<text x="44" y="250" class="lb hz" id="m-bypc">contaminated route → stack</text>'+
 /* colour key for the exhaust routes */
 '<rect x="912" y="217" width="16" height="5" rx="1" fill="var(--return)"/><text x="934" y="223" class="lg">normal exhaust → Cu core</text>'+
 '<rect x="912" y="230" width="16" height="5" rx="1" fill="var(--contam)"/><text x="934" y="236" class="lg">contaminated → bypass</text>'+
 '<path d="M914 242L914 250L922 246Z" class="vp x"/><text x="934" y="249" class="lg">DV-101 port shut</text>'+
 /* clean room */
 '<rect class="box" x="930" y="60" width="172" height="150" rx="4"/>'+
 '<rect x="962" y="60" width="20" height="5" fill="var(--mix)"/><rect x="1050" y="60" width="20" height="5" fill="var(--mix)"/><rect x="1097" y="96" width="5" height="40" fill="var(--mix)"/>'+
 '<text x="1016" y="86" text-anchor="middle" class="lb">Clean room · 4 BIBO HEPA</text>'+
 '<text x="1016" y="120" text-anchor="middle" class="val" style="font-size:22px" id="m-ach">–</text>'+
 '<text x="1016" y="146" text-anchor="middle" id="m-room">–</text><text x="1016" y="166" text-anchor="middle" id="m-dp">–</text>'+
 '<text x="1016" y="188" text-anchor="middle" class="lb" id="m-vol">–</text>'+
 '</svg>';

/* Sensors table */
$('pane-sn').innerHTML='<table class="sens"><thead><tr><th>Tag</th><th>Measures / drives</th><th>Value</th><th>Device</th><th>PCB channel</th><th></th></tr></thead><tbody>'+
  IO.map(function(r,i){ return '<tr><td class="tg">'+r[0]+'</td><td>'+esc(r[1])+'</td><td class="v" id="io-'+i+'">–</td><td>'+esc(r[3])+'</td><td class="tg">'+esc(r[4])+'</td><td><span class="io '+(r[5]==='out'?'out':'in')+'">'+(r[5]==='out'?'OUT':(r[5]==='calc'?'CALC':'IN'))+'</span></td></tr>'; }).join('')+
  '</tbody></table>';

/* Control loops */
var LOOPS=[
  {k:'L1',pv:function(){return f2(m.s.FT102)+' m³/h';},sp:function(){return f2(P.flow)+' m³/h';},out:'FAN-102 supply fan',sens:'FT-102'},
  {k:'L2',pv:function(){return f2(m.s.FT101)+' m³/h';},sp:function(){return f2(m.s.FT102)+' m³/h (= FT-102, 100 % OA)';},out:'FAN-101 fresh-air compressor',sens:'FT-101'},
  {k:'L3',pv:function(){return kfmt(m.s.PT102)+' /m³';},sp:function(){return 'trip > '+kfmt(P.pxTrip)+' · reset < '+kfmt(P.pxReset);},out:'DV-101 exhaust diverter',sens:'PT-102',
   meta:'2-position: trip after 5 s above the trip level, back to the air pump after 60 s below the reset level. Manual: < 50 % = air pump, ≥ 50 % = bypass.'},
  {k:'L4',pv:function(){return tC(m.season==='winter'?m.s.TT103:m.s.TT104);},sp:function(){return tC(m.coilSP||P[m.season].coil);},out:'CMP-101 air-pump compressor',sens:'TT-103 / TT-104'},
  {k:'L5',pv:function(){return tC(m.s.TT105);},sp:function(){return tC(m.supSP);},out:'HTR-101 reheat coil',sens:'TT-105'},
  {k:'L6',pv:function(){return f0(m.s.MT106)+' % RH';},sp:function(){return 'limit '+f0(P.rh)+' % RH';},out:'cooling-coil reset (summer dehumidification · no humidifier)',sens:'MT-106'},
  {k:'L7',pv:function(){return sgn(m.s.PDT101)+' Pa';},sp:function(){return '+'+f0(P.dp)+' Pa';},out:'FAN-103 / FAN-103B exhaust fan',sens:'PDT-101'},
  {k:'L8',pv:function(){return tC(m.s.TT106);},sp:function(){return P.tctl==='room'?tC(P[m.season].room):'off (fixed supply set point)';},out:'supply set point of L5 (and the coil set point)',sens:'TT-106'}
];
$('pane-lp').innerHTML='<div class="loops">'+LOOPS.map(function(l){
  var L=m.loops[l.k];
  return '<div class="loop" data-k="'+l.k+'"><h4>'+l.k+' · '+esc(L.name)+'</h4>'+
    '<div class="meta">sensor '+l.sens+' → '+esc(l.out)+' · '+(l.meta?esc(l.meta):'PI Kp '+L.kp+' Ti '+L.ti+' s')+'</div>'+
    '<div class="pv"><span>PV <b id="lp-pv-'+l.k+'">–</b></span><span>SP <b id="lp-sp-'+l.k+'">–</b></span><span>OUT <b id="lp-out-'+l.k+'">–</b></span></div>'+
    '<div class="bar"><i id="lp-bar-'+l.k+'" style="width:0%"></i></div>'+
    '<div class="am"><div class="seg"><button data-am="auto" aria-pressed="true">Auto</button><button data-am="man" aria-pressed="false">Manual</button></div>'+
    '<input type="range" min="0" max="100" value="0" aria-label="'+l.k+' manual output" disabled></div></div>';
}).join('')+'</div>';
Array.prototype.forEach.call(document.querySelectorAll('.loop'),function(card){
  var k=card.dataset.k, L=m.loops[k], rng=card.querySelector('input[type=range]');
  card.querySelector('.seg').addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    Array.prototype.forEach.call(card.querySelectorAll('.seg button'),function(x){ x.setAttribute('aria-pressed',String(x===b)); });
    L.man=b.dataset.am==='man'; rng.disabled=!L.man;
    if(L.man){ L.mv=L.out; rng.value=Math.round(L.out*100); }
  });
  rng.addEventListener('input',function(){ L.mv=+rng.value/100; });
});

/* Energy & CO₂ */
$('pane-en').innerHTML='<div class="energy">'+
  '<div class="card"><h4>Current sensors</h4>'+
    '<div class="kv"><span>CT-101 air-pump compressor</span><b id="e-ct1">–</b></div>'+
    '<div class="kv"><span>CT-102 fans</span><b id="e-ct2">–</b></div>'+
    '<div class="kv"><span>CT-103 PTC reheat</span><b id="e-ct3">–</b></div>'+
    '<div class="kv"><span>Controls (board + HMI)</span><b id="e-ctl">–</b></div>'+
    '<div class="kv"><span>VT-101 bus</span><b id="e-vt">–</b></div>'+
    '<div class="kv"><span>Total input</span><b id="e-tot">–</b></div></div>'+
  '<div class="card"><h4>Now vs. no heat recovery</h4><div class="big" id="e-red">–</div>'+
    '<div class="cmp"><div class="r"><span>This rig</span><span class="t"><i id="e-bar-a" style="background:var(--mix)"></i></span><b id="e-pa">–</b></div>'+
    '<div class="r"><span>Baseline</span><span class="t"><i id="e-bar-b" style="background:var(--return)"></i></span><b id="e-pb">–</b></div></div>'+
    '<p class="note">Baseline = the same rig, 100 % fresh air, same airflow and set points, with the Cu core bypassed: electric pre-heat in winter, a plain chiller (COP <span id="e-copb">–</span>) in summer, electric reheat.</p></div>'+
  '<div class="card"><h4>Energy counters</h4>'+
    '<div class="kv"><span>Measured energy</span><b id="e-wh">–</b></div>'+
    '<div class="kv"><span>Baseline energy (twin)</span><b id="e-whb">–</b></div>'+
    '<div class="kv"><span>Saved</span><b id="e-whs">–</b></div>'+
    '<div class="kv"><span>A/B test: recovery on, avg</span><b id="e-abh">–</b></div>'+
    '<div class="kv"><span>A/B test: baseline, avg</span><b id="e-abb">–</b></div>'+
    '<div class="kv"><span>A/B measured reduction</span><b id="e-abr">–</b></div>'+
    '<div class="btns" style="margin-top:6px"><button class="btn" id="btnEreset" type="button">Reset counters</button></div>'+
    '<p class="note">For a measured A/B result, run a while with <b>Recovery on</b>, then switch to <b>Baseline test</b> at the same conditions.</p></div>'+
  '<div class="card"><h4>Carbon footprint</h4>'+
    '<div class="kv"><span>Now</span><b id="e-co2h">–</b></div>'+
    '<div class="kv"><span>Baseline now</span><b id="e-co2hb">–</b></div>'+
    '<div class="kv"><span>Emitted so far</span><b id="e-co2">–</b></div>'+
    '<div class="kv"><span>Avoided so far</span><b id="e-co2s">–</b></div>'+
    '<div class="kv"><span>Rig, per year</span><b id="e-co2y">–</b></div>'+
    '<div class="kv"><span>Scaled to 5 000 m³/h, saved per year</span><b id="e-scale">–</b></div>'+
    '<p class="note">CO₂ = electrical energy × grid factor (<span id="e-ef">–</span> kg/kWh, editable). The scale-up multiplies the thermal saving by the airflow ratio and is indicative only.</p></div>'+
  '<div class="card"><h4>Air pump + recovery</h4>'+
    '<div class="kv"><span id="e-copl">COP</span><b id="e-cop">–</b></div>'+
    '<div class="kv"><span>Coil duty</span><b id="e-qhp">–</b></div>'+
    '<div class="kv"><span>Compressor input</span><b id="e-w">–</b></div>'+
    '<div class="kv"><span>Recovered by the Cu plate core</span><b id="e-qrec">–</b></div>'+
    '<div class="kv"><span>Desuperheater reheat (free)</span><b id="e-dsh">–</b></div>'+
    '<div class="kv"><span>To outdoor condenser</span><b id="e-out">–</b></div>'+
    '<div class="kv"><span>Refrigerant</span><b>R32 · A2L · GWP 675</b></div>'+
    '<div class="kv"><span>Charge (design)</span><b>≈ 40 g · 27 kg CO₂e</b></div>'+
    '<p class="note">Charged through the Schrader ports at commissioning, by weight. While running, the surplus liquid sits in the liquid receiver; the suction accumulator keeps liquid out of the compressor. For service the charge is pumped down into the receiver or recovered into a cylinder, never vented.</p></div>'+
  '<div class="card"><h4>Air changes per hour</h4><div class="big" id="e-ach">–</div>'+
    '<p class="note" id="e-achf">–</p>'+
    '<div class="kv"><span>Room (net)</span><b id="e-dims">–</b></div>'+
    '<div class="kv"><span>Floor area</span><b id="e-area">–</b></div>'+
    '<div class="kv"><span>Typical band</span><b id="e-iso">–</b></div>'+
    '<p class="note">ACH divides the airflow by the room <b>volume</b> (m³/h ÷ m³ = 1/h). Divided by floor area it would give m/h, which is not an air-change rate.</p></div>'+
  '</div>';
$('btnEreset').addEventListener('click',function(){ RigModel.resetEnergy(m); });

/* Trends: one chart per unit (never two scales on one chart) against SIMULATED time.
   The model samples every 2 s of simulated time and keeps the last 12 h; the window is picked here.
   Each chart is drawn at its real pixel size (no stretched text) and, when a window holds more samples
   than the chart has pixels, reduced to the min and max of every pixel column, so no peak is lost.
   Dashed lines are set points and limits; they follow the values you enter. */
var TRW={w:900,frozen:false,at:0};
var PRINT={'--s1':'#2a78d6','--s2':'#eb6834','--s3':'#1baf7a','--s4':'#d99400','--s5':'#d6457f','--s6':'#7c5cf0','--s7':'#0891b2','--bad':'#c6302f','--good':'#1a8a4a'};
var CHARTS=[
  {id:'ts',title:'Supply and room temperature (L5 · L8)',unit:'°C',dec:2,ser:[['TT105','TT-105 supply','--s1'],['SUPSP','supply set point','--s1',1],['TT106','TT-106 room','--s2'],['ROOMSP','room set point','--s2',1]]},
  {id:'tf',title:'Fresh-air path temperatures',unit:'°C',dec:2,ser:[['TT101','TT-101 fresh air','--s4'],['TT109','TT-109 off the Cu core','--s1'],['TT103','TT-103 after pre-heat','--s2'],['TT104','TT-104 off the cooling coil','--s3'],['COILSP','coil set point','--s6',1]]},
  {id:'te',title:'Exhaust temperatures',unit:'°C',dec:2,ser:[['TT107','TT-107 exhaust in','--s2'],['TT108','TT-108 after the air-pump coil','--s1']]},
  {id:'rh',title:'Relative humidity',unit:'%',dec:1,ser:[['MT101','MT-101 fresh air','--s4'],['MT105','MT-105 supply','--s1'],['MT106','MT-106 room','--s2'],['RHSP','room RH set point','--s2',1]]},
  {id:'pw',title:'Electrical power',unit:'W',dec:1,zero:1,ser:[['P','this rig','--s3'],['Pb','baseline twin (no recovery)','--s2']]},
  {id:'sv',title:'Power saving against the baseline twin',unit:'%',dec:1,zero:1,ser:[['RED','saving','--s3']]},
  {id:'hr',title:'Heat moved by the Cu plate core',unit:'W',dec:2,zero:1,ser:[['QREC','Cu core','--s1']]},
  {id:'cop',title:'Air-pump COP (winter) / EER (summer)',unit:'',dec:2,zero:1,ser:[['COP','COP / EER','--s4']]},
  {id:'en',title:'Electrical energy since the last reset',unit:'Wh',dec:2,zero:1,ser:[['EA','this rig','--s3'],['EB','baseline twin','--s2']]},
  {id:'co',title:'CO₂ emissions',unit:'g/h',dec:2,zero:1,ser:[['CO','this rig','--s3'],['COB','baseline twin','--s2']]},
  {id:'q',title:'Airflows',unit:'m³/h',dec:2,zero:1,ser:[['QS','FT-102 supply','--s1'],['QSP','supply set point','--s1',1],['QF','FT-101 fresh air','--s2'],['QE','exhaust fans','--s3']]},
  {id:'ach',title:'Clean-room air changes',unit:'1/h',dec:1,zero:1,ser:[['ACH','ACH = FT-102 ÷ V','--s1']]},
  {id:'flt',title:'AHU filter ΔP (PDT-103 · 104 · 105 · 102)',unit:'Pa',dec:0,zero:1,ser:[['D103','PDT-103 pre-filter','--s4'],['D104','PDT-104 panel','--s1'],['D105','PDT-105 bag','--s3'],['D102','PDT-102 HEPA','--s2']],lim:[[150,'pre / panel final'],[250,'bag final'],[450,'HEPA final']]},
  {id:'fan',title:'Supply fan ΔP and supply-duct pressure (PDT-106 · PDT-107)',unit:'Pa',dec:0,zero:1,ser:[['D106','PDT-106 fan rise','--s1'],['D107','PDT-107 duct before the clean room','--s2']]},
  {id:'ps',title:'Supply air after the AHU HEPA ≥0.5 µm (PT-103)',unit:'/m³',dec:0,zero:1,ser:[['PS','PT-103 supply','--s1']],lim:[[3520,'A19 limit']]},
  {id:'dp',title:'Clean-room pressure (PDT-101)',unit:'Pa',dec:2,ser:[['DP','PDT-101','--s1'],['DPSP','set point','--s1',1]]},
  {id:'pr',title:'Room particles ≥0.5 µm (PT-101)',unit:'/m³',dec:0,zero:1,ser:[['PR','PT-101 room','--s1']],lim:[[352000,'Grade B in operation (Annex 1)']]},
  {id:'pa',title:'Fill-point particles ≥0.5 µm (PT-101)',unit:'/m³',dec:0,zero:1,ser:[['PA','PT-101 fill point','--s3']],lim:[[3520,'Grade A (Annex 1)']]},
  {id:'px',title:'Exhaust particles before DV-101 (PT-102)',unit:'/m³',dec:0,zero:1,ser:[['PX','PT-102 exhaust','--s4'],['TRIP','trip level','--bad',1],['RST','reset level','--good',1]]},
  {id:'act',title:'Actuator outputs',unit:'%',dec:0,zero:1,ser:[['USF','FAN-102 supply','--s1'],['UFA','FAN-101 fresh air','--s2'],['UEF','FAN-103 exhaust','--s6'],['UDV','DV-101 to HEPA','--s3'],['UCM','CMP-101 air pump','--s4'],['URH','HTR-101 reheat','--s5']]}
];
function fin(v){ return typeof v==='number' && isFinite(v); }
function grp(v,dec){ var s=Math.abs(v).toFixed(dec), p=s.split('.'); p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,' '); return (v<0?'−':'')+p.join('.'); }
function vfmt(c,v){ return fin(v)?grp(v,c.dec)+(c.unit?' '+c.unit:''):'—'; }
function tLbl(t,sec){ t=Math.round(t); var h=Math.floor(t/3600), mi=Math.floor(t%3600/60), s=t%60;
  return h+':'+(mi<10?'0':'')+mi+(sec?':'+(s<10?'0':'')+s:''); }
function niceStep(span,n){ var r=span/n, p=Math.pow(10,Math.floor(Math.log10(r))), f=r/p; return (f<1.5?1:(f<3?2:(f<7?5:10)))*p; }
function tickTxt(v,step){ if(Math.abs(v)<step*1e-6) v=0; var a=Math.abs(v);
  if(a>=1e6) return grp(v/1e6,step>=1e6?0:1)+'M'; if(a>=1e4) return grp(v/1e3,step>=1e3?0:1)+'k';
  return grp(v,Math.max(0,Math.min(3,-Math.floor(Math.log10(step)+1e-9)))); }
/* the samples inside the window (binary search on time) */
function trendSlice(){
  var d=m.trend, n=d.length; if(n<2) return null;
  var tEnd=TRW.frozen?Math.min(TRW.at,d[n-1].t):d[n-1].t, lo=0, hi=n-1, j1=n-1;
  if(TRW.frozen){ while(lo<hi){ var mid=(lo+hi+1)>>1; if(d[mid].t<=tEnd) lo=mid; else hi=mid-1; } j1=lo; lo=0; hi=j1; }
  var tStart=tEnd-TRW.w;
  while(lo<hi){ var md=(lo+hi)>>1; if(d[md].t<tStart) lo=md+1; else hi=md; }
  if(j1-lo<1) return null;
  return {d:d,i0:lo,i1:j1,x0:d[lo].t,x1:d[j1].t};
}
/* polyline points of one series; NaN breaks the line; min/max per pixel column when there are too many samples */
function serSegs(sl,key,X,Y,cols){
  var d=sl.d, segs=[], cur=[], i, v;
  if(sl.i1-sl.i0+1<=cols*2){
    for(i=sl.i0;i<=sl.i1;i++){ v=d[i][key];
      if(!fin(v)){ if(cur.length) segs.push(cur); cur=[]; continue; }
      cur.push(X(d[i].t).toFixed(1)+','+Y(v).toFixed(1)); }
  } else {
    var b=-1, mn, mx, tmn, tmx;
    var flush=function(){ if(b<0) return; if(tmn<=tmx){ cur.push(X(tmn).toFixed(1)+','+Y(mn).toFixed(1)); if(tmx!==tmn) cur.push(X(tmx).toFixed(1)+','+Y(mx).toFixed(1)); }
      else { cur.push(X(tmx).toFixed(1)+','+Y(mx).toFixed(1)); cur.push(X(tmn).toFixed(1)+','+Y(mn).toFixed(1)); } b=-1; };
    var span=Math.max(sl.x1-sl.x0,1e-9);
    for(i=sl.i0;i<=sl.i1;i++){ v=d[i][key]; var t=d[i].t;
      if(!fin(v)){ flush(); if(cur.length) segs.push(cur); cur=[]; continue; }
      var px=Math.floor((t-sl.x0)/span*cols);
      if(px!==b){ flush(); b=px; mn=mx=v; tmn=tmx=t; }
      else { if(v<mn){ mn=v; tmn=t; } if(v>mx){ mx=v; tmx=t; } } }
    flush();
  }
  if(cur.length) segs.push(cur);
  return segs;
}
/* one chart as SVG markup. o: {W,H,col(name)->colour, ink, dim, grid, font, fs, print} */
function chartSvg(c,sl,o){
  var d=sl.d, lo=Infinity, hi=-Infinity, i;
  for(i=sl.i0;i<=sl.i1;i++) c.ser.forEach(function(s){ var v=d[i][s[0]]; if(fin(v)){ if(v<lo) lo=v; if(v>hi) hi=v; } });
  if(lo===Infinity){ lo=0; hi=1; }
  (c.lim||[]).forEach(function(l){ lo=Math.min(lo,l[0]); hi=Math.max(hi,l[0]); });
  if(c.zero) lo=Math.min(lo,0);
  var minSpan=4*Math.pow(10,-c.dec); if(hi-lo<minSpan){ var mid=(hi+lo)/2; lo=mid-minSpan/2; hi=mid+minSpan/2; if(c.zero&&lo<0&&mid>=0){ hi-=lo; lo=0; } }
  var pad=(hi-lo)*0.06; hi+=pad; if(!(c.zero&&lo>=0)) lo-=pad;
  var step=niceStep(hi-lo,4); lo=Math.floor(lo/step+1e-9)*step; hi=Math.ceil(hi/step-1e-9)*step;
  var L=o.fs*4.6, R=o.print?18:10, T=o.top||8, B=o.fs*2.9, W=o.W, H=o.H, X0=L, X1=W-R, Y0=T, Y1=H-B;
  var xs=sl.x0, xe=Math.max(sl.x1,sl.x0+1);
  function X(t){ return X0+(X1-X0)*(t-xs)/(xe-xs); }
  function Y(v){ return Y1-(Y1-Y0)*(v-lo)/(hi-lo); }
  var h='<g font-family="'+o.font+'" font-size="'+o.fs+'">';
  for(var v=lo; v<=hi+step*1e-6; v+=step){ var y=Y(v).toFixed(1);
    h+='<line x1="'+X0+'" x2="'+X1+'" y1="'+y+'" y2="'+y+'" stroke="'+o.grid+'" stroke-width="1"/>'+
       '<text class="yt" data-y="'+y+'" x="'+(X0-5)+'" y="'+(+y+o.fs*0.35).toFixed(1)+'" text-anchor="end" fill="'+o.dim+'">'+tickTxt(v,step)+'</text>'; }
  var tsteps=[2,5,10,15,30,60,120,300,600,900,1800,3600,7200,10800,21600,43200], maxT=Math.max(2,Math.floor((X1-X0)/(o.fs*7))), ts=tsteps[tsteps.length-1];
  for(i=0;i<tsteps.length;i++){ if((xe-xs)/tsteps[i]<=maxT){ ts=tsteps[i]; break; } }
  for(var tt=Math.ceil(xs/ts)*ts; tt<=xe+1e-6; tt+=ts){ var x=X(tt).toFixed(1);
    h+='<line x1="'+x+'" x2="'+x+'" y1="'+Y0+'" y2="'+Y1+'" stroke="'+o.grid+'" stroke-width="1"/>'+
       '<text x="'+x+'" y="'+(Y1+o.fs*1.3).toFixed(1)+'" text-anchor="middle" fill="'+o.dim+'">'+tLbl(tt,ts<60||(xe-xs)<300)+'</text>'; }
  h+='<rect x="'+X0+'" y="'+Y0+'" width="'+(X1-X0)+'" height="'+(Y1-Y0)+'" fill="none" stroke="'+o.dim+'" stroke-width="1"/>';
  h+='<text x="'+((X0+X1)/2)+'" y="'+(H-o.fs*0.35).toFixed(1)+'" text-anchor="middle" fill="'+o.dim+'">simulated time (h:mm'+((xe-xs)<300?':ss':'')+')</text>';
  if(c.unit) h+='<text transform="translate('+(o.fs*1.0).toFixed(1)+','+((Y0+Y1)/2).toFixed(1)+') rotate(-90)" text-anchor="middle" fill="'+o.dim+'">'+c.unit+'</text>';
  (c.lim||[]).forEach(function(l){ var yl=Y(l[0]).toFixed(1);
    h+='<line x1="'+X0+'" x2="'+X1+'" y1="'+yl+'" y2="'+yl+'" stroke="'+o.col('--bad')+'" stroke-width="1.3" stroke-dasharray="6 4"/>'+
       '<text x="'+(X1-4)+'" y="'+(yl-4)+'" text-anchor="end" fill="'+o.col('--bad')+'">'+l[1]+' '+grp(l[0],0)+(c.unit?' '+c.unit:'')+'</text>'; });
  var cid='cp-'+(o.print?'p':'s')+'-'+c.id;
  h+='<clipPath id="'+cid+'"><rect x="'+X0+'" y="'+(Y0-2)+'" width="'+(X1-X0)+'" height="'+(Y1-Y0+4)+'"/></clipPath><g clip-path="url(#'+cid+')">';
  var cols=Math.max(10,Math.round(X1-X0));
  c.ser.forEach(function(s){
    serSegs(sl,s[0],X,Y,cols).forEach(function(seg){
      if(seg.length===1){ var p=seg[0].split(','); h+='<circle data-k="'+s[0]+'" cx="'+p[0]+'" cy="'+p[1]+'" r="1.6" fill="'+o.col(s[2])+'"/>'; return; }
      h+='<polyline data-k="'+s[0]+'" points="'+seg.join(' ')+'" fill="none" stroke="'+o.col(s[2])+'" stroke-width="'+(s[3]?1.4:2)+'"'+(s[3]?' stroke-dasharray="6 4"':'')+' stroke-linejoin="round" stroke-linecap="round"/>';
    });
  });
  h+='</g></g>';
  return {svg:h,map:{X0:X0,X1:X1,Y0:Y0,Y1:Y1,xs:xs,xe:xe}};
}
function legendHtml(c){ return c.ser.map(function(s,j){
  return '<span><i style="background:var('+s[2]+')'+(s[3]?';background:repeating-linear-gradient(90deg,var('+s[2]+') 0 4px,transparent 4px 7px)':'')+'"></i>'+s[1]+' <b id="lgv-'+c.id+'-'+j+'">—</b></span>'; }).join(''); }
var SCREEN={col:function(n){ return 'var('+n+')'; },ink:'var(--ink)',dim:'var(--ink-dim)',grid:'var(--line-soft)',font:'var(--f-mono)',fs:10};
$('pane-tr').innerHTML='<div class="trbar">'+
  '<span class="lbl">Window</span><div class="seg" id="segTrw">'+[[300,'5 min'],[900,'15 min'],[3600,'1 h'],[14400,'4 h'],[43200,'12 h']].map(function(w){
    return '<button type="button" data-v="'+w[0]+'" aria-pressed="'+(w[0]===TRW.w)+'">'+w[1]+'</button>'; }).join('')+'</div>'+
  '<button class="hbtn" id="trFreeze" type="button" aria-pressed="false">Freeze graphs</button>'+
  '<button class="hbtn" id="trPng" type="button">All graphs → PNG</button>'+
  '<button class="hbtn" id="trCsv" type="button">Graph data → CSV</button>'+
  '<button class="hbtn" id="trClear" type="button">Clear graphs</button>'+
  '<span class="st" id="trInfo"></span></div>'+
  '<div class="trends">'+CHARTS.map(function(c){
  return '<div class="chart" id="ch-'+c.id+'"><div class="chd"><h4>'+c.title+(c.unit?' <small>('+c.unit+')</small>':'')+'</h4>'+
    '<span class="cbt"><button type="button" data-png="'+c.id+'" title="Save this graph as a PNG image">PNG</button>'+
    '<button type="button" data-big="'+c.id+'" title="Enlarge this graph" aria-pressed="false">⤢</button></span></div>'+
    '<div class="lg">'+legendHtml(c)+'</div><svg></svg><div class="tip" hidden></div></div>';
}).join('')+'</div><p class="note">Simulated time on the x axis; one sample every 2 s of simulated time, the last 12 h kept. Dashed lines are set points and limits. '+
  'Hover a graph to read the values at that moment; Freeze holds the graphs still (the rig keeps running) for screenshots. Live values are in the legends.</p>';
function drawCharts(force){
  var sl=trendSlice();
  setText('trInfo',m.trend.length+' samples · '+tLbl(m.trend.length?m.trend[0].t:0,1)+' → '+tLbl(m.trend.length?m.trend[m.trend.length-1].t:0,1)+(TRW.frozen?' · FROZEN at '+tLbl(TRW.at,1):''));
  if(!sl) return;
  if(TRW.frozen && !force && TRW._drawn) return;
  TRW._drawn=true;
  CHARTS.forEach(function(c){
    var el=$('ch-'+c.id), svg=el.querySelector('svg'), W=Math.max(200,Math.round(svg.clientWidth||300)), H=Math.max(100,Math.round(svg.clientHeight||150));
    var r=chartSvg(c,sl,{W:W,H:H,col:SCREEN.col,ink:SCREEN.ink,dim:SCREEN.dim,grid:SCREEN.grid,font:SCREEN.font,fs:SCREEN.fs});
    svg.setAttribute('viewBox','0 0 '+W+' '+H);
    svg.innerHTML=r.svg+'<line class="xh" x1="0" x2="0" y1="'+r.map.Y0+'" y2="'+r.map.Y1+'" stroke="var(--ink-dim)" stroke-width="1" visibility="hidden"/>';
    c._map=r.map; c._W=W; c._sl=sl;
    var last=sl.d[sl.i1];
    c.ser.forEach(function(s,j){ setText('lgv-'+c.id+'-'+j,vfmt(c,last[s[0]])); });
  });
}
function nearest(sl,t){ var d=sl.d, lo=sl.i0, hi=sl.i1; while(lo<hi){ var md=(lo+hi)>>1; if(d[md].t<t) lo=md+1; else hi=md; }
  if(lo>sl.i0 && Math.abs(d[lo-1].t-t)<Math.abs(d[lo].t-t)) lo--; return d[lo]; }
CHARTS.forEach(function(c){
  var el=$('ch-'+c.id), svg=el.querySelector('svg'), tip=el.querySelector('.tip');
  svg.addEventListener('pointermove',function(e){
    var mp=c._map, sl=c._sl; if(!mp||!sl) return;
    var r=svg.getBoundingClientRect(), x=(e.clientX-r.left)/r.width*c._W;
    if(x<mp.X0||x>mp.X1){ tip.hidden=true; return; }
    var best=nearest(sl,mp.xs+(x-mp.X0)/(mp.X1-mp.X0)*(mp.xe-mp.xs));
    var bx=mp.X0+(mp.X1-mp.X0)*(best.t-mp.xs)/(mp.xe-mp.xs), xh=svg.querySelector('.xh');
    if(xh){ xh.setAttribute('x1',bx); xh.setAttribute('x2',bx); xh.setAttribute('visibility','visible'); }
    tip.hidden=false;
    tip.innerHTML='<div>t = '+hms(best.t)+' ('+grp(best.t,0)+' s)</div>'+c.ser.map(function(s){
      return '<div><i style="display:inline-block;width:10px;height:2px;background:var('+s[2]+');vertical-align:middle;margin-right:5px"></i>'+s[1]+' <b>'+vfmt(c,best[s[0]])+'</b></div>'; }).join('');
    var tx=e.clientX-el.getBoundingClientRect().left+12; if(tx>el.clientWidth-200) tx-=220;
    tip.style.left=Math.max(4,tx)+'px'; tip.style.top='38px';
  });
  svg.addEventListener('pointerleave',function(){ tip.hidden=true; var xh=svg.querySelector('.xh'); if(xh) xh.setAttribute('visibility','hidden'); });
});
seg('segTrw',function(v){ TRW.w=+v; TRW._drawn=false; drawCharts(true); });
$('trFreeze').addEventListener('click',function(){
  TRW.frozen=!TRW.frozen; TRW.at=m.t; TRW._drawn=false;
  this.setAttribute('aria-pressed',String(TRW.frozen)); this.textContent=TRW.frozen?'Unfreeze graphs':'Freeze graphs'; drawCharts(true);
});
$('trClear').addEventListener('click',function(){ m.trend.length=0; TRW._drawn=false; drawCharts(true); });
$('pane-tr').addEventListener('click',function(e){
  var b=e.target.closest('button'); if(!b) return;
  if(b.dataset.big){ var el=$('ch-'+b.dataset.big), on=!el.classList.contains('big'); el.classList.toggle('big',on); b.setAttribute('aria-pressed',String(on)); TRW._drawn=false; drawCharts(true); }
  if(b.dataset.png){ var c=CHARTS.filter(function(x){ return x.id===b.dataset.png; })[0]; var sl=trendSlice(); if(c&&sl) chartPng([c],sl,'cleanroom-rig-graph-'+c.id); }
});
$('trPng').addEventListener('click',function(){ var sl=trendSlice(); if(sl) chartPng(CHARTS,sl,'cleanroom-rig-graphs'); });
$('trCsv').addEventListener('click',function(){
  var sl=trendSlice(); if(!sl) return;
  var keys=[], head=['time_s','time_h:mm:ss'];
  CHARTS.forEach(function(c){ c.ser.forEach(function(s){ if(keys.indexOf(s[0])<0){ keys.push(s[0]); head.push(s[1]+(c.unit?' ('+c.unit+')':'')); } }); });
  var lines=[head.map(csvCell).join(',')];
  for(var i=sl.i0;i<=sl.i1;i++){ var p=sl.d[i]; lines.push([r2(p.t),tLbl(p.t,1)].concat(keys.map(function(k){ return fin(p[k])?Math.round(p[k]*1000)/1000:''; })).join(',')); }
  saveBlob('cleanroom-rig-graph-data-'+stamp()+'.csv',new Blob(['﻿'+lines.join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
});
/* graphs → PNG: white background, fixed print colours, title, run details, legend with the value at the end of the window */
function runLine(sl){ return 'Clean-room heat-recovery rig · '+(m.season==='winter'?'winter':'summer')+' · '+(m.recovery?'heat recovery on':'baseline test')+' · '+
  (P.tctl==='room'?'room set point '+P[m.season].room+' °C':'fixed supply '+P[m.season].sup+' °C')+' · exhaust '+(m.act.dv>0.5?'→ bypass':'→ Cu core')+
  ' · simulated '+tLbl(sl.x0,1)+' → '+tLbl(sl.x1,1); }
function chartBlock(c,sl,W,H){
  var fs=13, legend=c.ser.map(function(s){ return {s:s,txt:s[1]+': '+vfmt(c,sl.d[sl.i1][s[0]])}; });
  var rows=[], row=[], wRow=0, maxW=W-40;
  legend.forEach(function(l){ var w=l.txt.length*fs*0.56+34; if(wRow+w>maxW&&row.length){ rows.push(row); row=[]; wRow=0; } row.push(l); wRow+=w; }); if(row.length) rows.push(row);
  var top=44+rows.length*20;
  var r=chartSvg(c,sl,{W:W,H:H,top:top,col:function(n){ return PRINT[n]||'#333'; },ink:'#121c26',dim:'#4a5866',grid:'#e3e8ee',font:'Arial, Helvetica, sans-serif',fs:fs,print:1});
  var h='<rect width="'+W+'" height="'+H+'" fill="#fff"/><text x="20" y="26" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="bold" fill="#121c26">'+esc(c.title)+(c.unit?' ('+esc(c.unit)+')':'')+'</text>';
  rows.forEach(function(rw,k){ var x=20, y=48+k*20;
    rw.forEach(function(l){ var col=PRINT[l.s[2]]||'#333';
      h+='<line x1="'+x+'" x2="'+(x+22)+'" y1="'+(y-4)+'" y2="'+(y-4)+'" stroke="'+col+'" stroke-width="'+(l.s[3]?1.6:2.6)+'"'+(l.s[3]?' stroke-dasharray="5 3"':'')+'/>'+
         '<text x="'+(x+28)+'" y="'+y+'" font-family="Arial, Helvetica, sans-serif" font-size="'+fs+'" fill="#121c26">'+esc(l.txt)+'</text>';
      x+=l.txt.length*fs*0.56+34; }); });
  return h+r.svg;
}
function chartPng(list,sl,name){
  var W=list.length>1?820:1000, H=list.length>1?380:470, cols=list.length>1?2:1, rows=Math.ceil(list.length/cols), head=list.length>1?70:46;
  var TW=W*cols, TH=head+rows*H+24;
  var s='<svg xmlns="http://www.w3.org/2000/svg" width="'+TW+'" height="'+TH+'" viewBox="0 0 '+TW+' '+TH+'"><rect width="'+TW+'" height="'+TH+'" fill="#fff"/>';
  if(list.length>1) s+='<text x="20" y="32" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="#121c26">HMI-101 trends</text>';
  s+='<text x="20" y="'+(list.length>1?56:30)+'" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="#4a5866">'+esc(runLine(sl))+' · exported '+esc(new Date().toLocaleString())+'</text>';
  list.forEach(function(c,i){ s+='<g transform="translate('+((i%cols)*W)+','+(head+Math.floor(i/cols)*H)+')">'+chartBlock(c,sl,W,H)+'</g>'; });
  s+='<text x="20" y="'+(TH-8)+'" font-family="Arial, Helvetica, sans-serif" font-size="11" fill="#7a8794">Dashed lines: set points and limits. Grade limits: EU GMP Annex 1 (2022) Table 5, particles ≥0.5 µm in operation.</text></svg>';
  svgToPng(s,TW,TH,list.length>1?1.5:2,name+'-'+stamp()+'.png');
}
function svgToPng(svg,W,H,k,name){
  var img=new Image();
  img.onload=function(){ var cv=document.createElement('canvas'); cv.width=Math.round(W*k); cv.height=Math.round(H*k);
    var g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height); g.drawImage(img,0,0,cv.width,cv.height);
    cv.toBlob(function(b){ saveBlob(name,b); },'image/png'); };
  img.onerror=function(){ alert('Could not build the image in this browser.'); };
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
function saveBlob(name,blob){
  var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1500);
}

/* Alarms */
function drawAlarms(){
  var h='<div class="alist">';
  if(!m.alarms.length) h+='<div class="arow ok"><span class="ic">✓</span><span class="t">—</span><span class="t">OK</span><span>No active alarms</span><span></span></div>';
  m.alarms.forEach(function(a){ h+='<div class="arow '+a.sev+'"><span class="ic">!</span><span class="t">ACTIVE</span><span class="t">'+a.id+'</span><span>'+esc(a.text)+'</span><span class="t">'+a.sev+'</span></div>'; });
  h+='</div><p class="note" style="margin:10px 0 4px">Event log</p><div class="alist">';
  m.alarmLog.slice(0,14).forEach(function(a){
    h+='<div class="arow '+(a.kind==='cleared'?'ok':a.sev)+'"><span class="ic">'+(a.kind==='cleared'?'✓':'!')+'</span><span class="t">'+hms(a.t)+'</span><span class="t">'+a.id+'</span><span>'+esc(a.text)+'</span><span class="t">'+a.kind+'</span></div>';
  });
  if(!m.alarmLog.length) h+='<div class="arow ok"><span class="ic"></span><span class="t">—</span><span class="t"></span><span>No events yet</span><span></span></div>';
  $('pane-al').innerHTML=h+'</div>';
}

/* Contamination containment strategy: the barriers, each with its live state */
var BARRIERS=[
  {t:'Pressure cascade',d:'The clean room is held above the plant room and the lab, so any leak flows outward and outside air cannot get in. PDT-101 drives the exhaust fans (L7).'},
  {t:'100 % fresh air, BIBO HEPA on every terminal',d:'Once-through fresh air only: nothing is recirculated. Pre-filter, panel and ePM1 bag filters and an H13 HEPA in the AHU, each watched by its own ΔP transmitter (PDT-103, 104, 105, 102); PT-103 counts the supply air after the AHU HEPA, before the clean room. Then an H14 bag-in/bag-out HEPA at every supply terminal (3 ceiling terminals, LAF hood) and every exhaust terminal (2 in the partition, 1 low on the right wall), and an H13 BIBO final filter on the common exhaust stack. Used filters are bagged out without being touched.'},
  {t:'Dilution and recovery',d:'A high air-change rate dilutes what people and the process shed. Recovery to 1 % of a peak takes 4.6 ÷ ACH hours.'},
  {t:'LAF first air at the fill point (Grade A)',d:'The filler runs under its own LAF hood (H14 BIBO, fed with 100 % fresh air). A 40 × 40 mm first-air nozzle blows it straight down onto the needles at about 0.42 m/s (EU GMP Annex 1 guidance 0.36–0.54 m/s). Down-flow first air reaches the needles before anything else, then sweeps down and away.'},
  {t:'Operator and product protection: down-flow over the operator',d:'Ceiling terminals 2 + 3 blow clean air down over the operator; exhaust terminal 3 at the foot of the wall behind the operator takes it straight out, so what the operator sheds goes down and away from the filler. The RABS barrier and the LAF hood keep product dust away from the operator\'s breathing zone.'},
  {t:'Material transfer through the pass box',d:'Two interlocked doors that never open together, with a UV cycle between them. The clean room is never open to the lab.'},
  {t:'People: gowning and glove ports',d:'Grade B gown: hood, goggles, mask, overshoes, sterile gloves. Hands enter the RABS only through the glove ports; no open-door interventions.'},
  {t:'Heat recovery without cross-contamination',d:''},
  {t:'Contaminated exhaust: PT-102 → DV-101 → bypass',d:'Every bit of exhaust is filtered by the H14 BIBO exhaust terminals at the room wall before PT-102 and DV-101, and again by the H13 final filter on the common stack, whichever route it takes. PT-102 watches the exhaust before it reaches the air pump. A high count (a release in the room or a leaking exhaust filter) throws DV-101: the exhaust bypasses the air pump through FAN-103B to the common roof stack and never goes through the Cu core, so nothing can cross into the fresh air; the HMI mimic shows this route in pink while DV-101 is on it (normal exhaust in orange). DV-101 is spring return, so with no power it rests on the bypass.'},
  {t:'Monitoring, alert and action limits',d:'PT-101 counts continuously at the fill point and in the room (indicative SPS30s). Alert at 70 % of a limit: investigate. Action at the limit: stop filling, clean, re-qualify. The ISO 14644-1 classification uses a calibrated ISO 21501-4 counter through SP-101 (fill point), SP-103 (room) and SP-102 (filtered return).'}
];
var LIMITS=[['A','3 520','29','3 520','29','ISO 5'],['B','3 520','29','352 000','2 930','ISO 7'],
            ['C','352 000','2 930','3 520 000','29 300','ISO 8'],['D','3 520 000','29 300','not set','not set','—']];
$('pane-ct').innerHTML='<div class="ct">'+
  '<div class="ct-top"><div class="ct-sum"><span class="stt" id="ct-pill">–</span><b id="ct-sum">–</b></div>'+
  '<button class="hbtn" id="ctZones" type="button" aria-pressed="false">Show zones in 3D</button></div>'+
  '<div class="ct-kpis">'+[['r05','Room ≥0.5 µm'],['r5','Room ≥5.0 µm'],['a05','Fill point ≥0.5 µm'],['a5','Fill point ≥5.0 µm'],['dp','Room pressure'],['rec','Recovery 100:1']]
    .map(function(k){ return '<div class="ck"><div class="n">'+k[1]+'</div><div class="v" id="ct-k-'+k[0]+'">–</div><div class="d" id="ct-kd-'+k[0]+'">&nbsp;</div></div>'; }).join('')+'</div>'+
  '<div class="ct-list">'+BARRIERS.map(function(b,i){
    return '<div class="cbar"><span class="stt" id="ct-s-'+i+'">–</span><div><h5>'+(i+1)+' · '+esc(b.t)+'</h5><p id="ct-d-'+i+'">'+esc(b.d)+'</p></div><b id="ct-v-'+i+'">–</b></div>'; }).join('')+'</div>'+
  '<p class="note" style="margin:6px 0 2px">Airborne particle limits per m³, EU GMP Annex 1 (2022) and ISO 14644-1. The rig\'s clean room is Grade B; the fill point under the RABS is Grade A. The grades shown here come from the SPS30s and are indicative: the classification is done with a calibrated ISO 21501-4 counter through sample ports SP-101 … SP-103.</p>'+
  '<div style="overflow-x:auto"><table class="sens ct-lim"><thead><tr><th>Grade</th><th>At rest ≥0.5 µm</th><th>At rest ≥5.0 µm</th><th>In operation ≥0.5 µm</th><th>In operation ≥5.0 µm</th><th>ISO (in op.)</th><th>This rig now</th></tr></thead><tbody>'+
  LIMITS.map(function(r){ return '<tr><td class="tg">'+r[0]+'</td><td class="v">'+r[1]+'</td><td class="v">'+r[2]+'</td><td class="v">'+r[3]+'</td><td class="v">'+r[4]+'</td><td>'+r[5]+'</td><td class="v" id="ct-g-'+r[0]+'">—</td></tr>'; }).join('')+
  '</tbody></table></div></div>';
$('ctZones').addEventListener('click',function(){ var cb=$('cbZones'); cb.checked=!cb.checked; cb.dispatchEvent(new Event('change')); });
var STT={ok:['ok','✓ OK'],warn:['warn','! CHECK'],bad:['bad','✕ ACTION']};
function setStt(id,st){ var el=$(id); if(!el) return; el.className='stt '+STT[st][0]; if(el.textContent!==STT[st][1]) el.textContent=STT[st][1]; }
function lvl(v,lim){ return v>lim?'bad':(v>0.7*lim?'warn':'ok'); }
function worst(a){ return a.indexOf('bad')>=0?'bad':(a.indexOf('warn')>=0?'warn':'ok'); }
function updateContainment(){
  var s=m.s, a=m.a, k=m.kpi, P_=P, st=[], v=[], d={};
  var dp=s.PDT101; st[0]=dp>=10?'ok':(dp>=5?'warn':'bad'); v[0]=sgn(dp)+' Pa (set +'+f0(P_.dp)+')';
  var ida={}; m.alarms.forEach(function(x){ ida[x.id]=1; });
  st[1]=ida.A19?'bad':((ida.A09||ida.A15||ida.A16||ida.A17)?'warn':'ok');
  v[1]='after the AHU HEPA '+kfmt(s.PT103)+' /m³ (PT-103) · filter ΔP '+f0(s.PDT103)+' / '+f0(s.PDT104)+' / '+f0(s.PDT105)+' / '+f0(s.PDT102)+' Pa';
  var ach=k.ach, rec=ach>0.1?4.6/ach*60:Infinity; st[2]=ach>=40?'ok':(ach>=20?'warn':'bad');
  v[2]=f1(ach)+' ACH · 100:1 in '+(isFinite(rec)?f1(rec)+' min':'—');
  st[3]=worst([lvl(s.PT101A,3520),lvl(s.PT101A5,29)]); v[3]=kfmt(s.PT101A)+' /m³ · ≥5 µm '+f0(s.PT101A5);
  st[4]='ok'; v[4]='2 ceiling terminals over the operator · 3 low exhausts (2 partition, 1 behind the operator)';
  st[5]='ok'; v[5]=CR.pb.state+' · '+CR.pb.transfers+' transfers';
  st[6]='ok'; v[6]='operator working through the gloves';
  if(!m.recovery){ st[7]='ok'; v[7]='core bypassed: no transfer'; d[7]='In the baseline test the fresh air bypasses the Cu core, so exhaust and fresh air cannot meet.'; }
  else { st[7]='ok'; v[7]='Cu plate core: no air contact'; d[7]='The exhaust only pre-cools (summer) or pre-heats (winter) the fresh air through sealed copper plates (Ra ≤ 0.8 µm, smooth and cleanable). The two streams never touch, there is no mixing box and no exhaust air enters the AHU.'; }
  var ids={}; m.alarms.forEach(function(x){ ids[x.id]=1; });
  var dvx=m.act.dv;
  st[8]=s.PT102>P_.pxTrip?'bad':(dvx>0.5||s.PT102>P_.pxReset?'warn':'ok');
  v[8]=dvx>0.5?'diverted to the bypass · PT-102 '+kfmt(s.PT102)+' /m³':(dvx>0.05?'DV-101 moving':'to the air pump · PT-102 '+kfmt(s.PT102)+' /m³');
  st[9]=(ids.A11||ids.A12)?'bad':(ids.A10?'warn':'ok'); v[9]=(ids.A11||ids.A12||ids.A10)?'limit exceeded: see Alarms':'within alert limits';
  BARRIERS.forEach(function(b,i){ setStt('ct-s-'+i,st[i]); setText('ct-v-'+i,v[i]); if(d[i]) setText('ct-d-'+i,d[i]); });
  var all=worst(st); setStt('ct-pill',all);
  var bad=BARRIERS.filter(function(b,i){ return st[i]!=='ok'; }).map(function(b){ return b.t.charAt(0).toLowerCase()+b.t.slice(1); });
  var room=gradeOf(s.PT101,s.PT101R5), fill=gradeOf(s.PT101A,s.PT101A5);
  setText('ct-sum',bad.length?('Check: '+bad.join(', ')+'.'):('Contained. Room '+room.short+', fill point '+fill.short+'.'));
  setText('ct-k-r05',kfmt(s.PT101)); setText('ct-kd-r05','/m³ · limit 352k (B in op)');
  setText('ct-k-r5',f0(s.PT101R5)); setText('ct-kd-r5','/m³ · limit 2 930');
  setText('ct-k-a05',kfmt(s.PT101A)); setText('ct-kd-a05','/m³ · limit 3 520 (A)');
  setText('ct-k-a5',f0(s.PT101A5)); setText('ct-kd-a5','/m³ · limit 29');
  setText('ct-k-dp',sgn(dp)+' Pa'); setText('ct-kd-dp','vs plant room and lab');
  setText('ct-k-rec',isFinite(rec)?f1(rec)+' min':'—'); setText('ct-kd-rec','Annex 1 guide: 15-20 min');
  setText('ct-g-A','fill point '+kfmt(s.PT101A)+' / '+f0(s.PT101A5)); setText('ct-g-B','room '+kfmt(s.PT101)+' / '+f0(s.PT101R5));
}

/* ================================================== pre-count tests in 3D (HMI tab "Pre-count tests")
   The four tests of the commissioning guide §8 step 6, done before the ISO 14644-1 count: the HEPA leak scan
   (on the bench), room pressure (door shut, then opened), LAF speed at the first-air nozzle, and the smoke test.
   Display only: noExport keeps the test gear out of the CAD files. */
var testGroup=new THREE.Group(); testGroup.userData.noExport=true; scene.add(testGroup);
var TST={cur:null,i:0,t:0,st:0,k:0,gen:0,queue:[],res:{},leak:false,live:{},acc:{}};
function readout(w){                                          // floating instrument display
  var cv=document.createElement('canvas'); cv.width=384; cv.height=128;
  var tx=new THREE.CanvasTexture(cv), sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,depthTest:false,transparent:true}));
  sp.renderOrder=30; sp.scale.set(w,w/3,1); testGroup.add(sp); sp.visible=false;
  sp.userData.set=function(a,b,col){
    var c=cv.getContext('2d'); c.clearRect(0,0,384,128);
    c.fillStyle='rgba(11,17,24,0.92)'; roundRect(c,3,3,378,122,12); c.fill();
    c.strokeStyle=col||'#3ccf7a'; c.lineWidth=3; c.stroke();
    c.textBaseline='middle'; c.fillStyle=col||'#3ccf7a'; c.font='600 46px "IBM Plex Mono", monospace'; c.fillText(a,18,46);
    c.fillStyle='#b8c7d6'; c.font='21px "IBM Plex Mono", monospace'; c.fillText(b||'',18,100); tx.needsUpdate=true; };
  return sp;
}
/* fog: soft points that ride a polyline, widen and fade; four age bands give the fading without per-point alpha */
function poly(pts){ var v=pts.map(function(p){ return W(p[0],p[1],p[2]); }), cum=[0];
  for(var i=1;i<v.length;i++) cum.push(cum[i-1]+v[i].distanceTo(v[i-1]));
  return {v:v,cum:cum,total:cum[cum.length-1]}; }
function polyAt(p,s,out){ var i=1; while(i<p.cum.length-1 && p.cum[i]<s) i++;
  var t=Math.max(0,Math.min(1,(s-p.cum[i-1])/((p.cum[i]-p.cum[i-1])||1))); return out.copy(p.v[i-1]).lerp(p.v[i],t); }
function Fog(cap,sizes,ops){
  var f={P:[],B:[],cap:cap}; sizes=sizes||[0.9,1.6,2.4,3.2]; ops=ops||[0.7,0.5,0.32,0.15];
  for(var i=0;i<4;i++){
    var g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(cap*3),3)); g.setDrawRange(0,0);
    var pt=new THREE.Points(g,new THREE.PointsMaterial({size:sizes[i],map:dotTex,color:0xffffff,transparent:true,opacity:ops[i],depthWrite:false,sizeAttenuation:true}));
    pt.frustumCulled=false; pt.renderOrder=9; testGroup.add(pt); f.B.push(pt);
  }
  return f;
}
function fogColor(f,c){ f.B.forEach(function(b){ b.material.color.copy(c); }); }
function fogEmit(f,path,n,o){
  for(var i=0;i<n && f.P.length<f.cap;i++) f.P.push({p:path,s:0,age:0,life:o.life||9,sp:(o.sp||8)*(0.8+Math.random()*0.4),
    ox:Math.random()-0.5,oy:Math.random()-0.5,oz:Math.random()-0.5,spr:o.spread||1.5,sw:o.swirl||0,ph:Math.random()*6.28,j:o.jit||0.3});
}
var _fv=new THREE.Vector3();
function fogTick(f,dt){
  var cnt=[0,0,0,0], arr=f.B.map(function(b){ return b.geometry.attributes.position.array; });
  for(var i=f.P.length-1;i>=0;i--){
    var q=f.P[i]; q.age+=dt; q.s+=q.sp*(1-0.85*q.sw)*dt;
    if(q.age>q.life || q.s>=q.p.total){ f.P.splice(i,1); continue; }
    var a=q.age/q.life, k=Math.min(3,Math.floor(a*4)), o=cnt[k]*3, A=arr[k];
    polyAt(q.p,q.s,_fv);
    var sp=q.j+q.spr*Math.min(1,q.s/Math.max(q.p.total,1))+q.sw*4*a;     // the plume widens downstream
    A[o]=_fv.x+q.ox*sp+q.sw*Math.sin(q.ph+q.age*2.2)*3*a;                 // weak air: the fog curls and hangs
    A[o+1]=_fv.y+q.oy*sp*0.6+q.sw*a*2.5;
    A[o+2]=_fv.z+q.oz*sp+q.sw*Math.cos(q.ph+q.age*1.7)*3*a;
    cnt[k]++;
  }
  f.B.forEach(function(b,k){ b.geometry.setDrawRange(0,cnt[k]); b.geometry.attributes.position.needsUpdate=true; });
}
function fogClear(f){ f.P.length=0; f.B.forEach(function(b){ b.geometry.setDrawRange(0,0); }); }
function fogTone(){ var c=T.scene; return (0.299*c.r+0.587*c.g+0.114*c.b)>0.5?new THREE.Color('#5f7387'):new THREE.Color('#eef3f8'); }
var FOG=Fog(1600,[1.3,2.3,3.4,4.6],[0.85,0.6,0.38,0.18]), PUFF=Fog(600,[1.0,1.7,2.5,3.3],[0.9,0.65,0.4,0.18]);
function fogRate(key,rate,dt){ TST.acc[key]=(TST.acc[key]||0)+rate*dt; var n=Math.floor(TST.acc[key]); TST.acc[key]-=n; return n; }
var TMAT={dark:std(new THREE.Color('#2a3138'),{m:0.3,r:0.55}),orange:std(new THREE.Color('#e8792b'),{m:0.2,r:0.5}),
  hose:std(new THREE.Color('#d8dee4'),{m:0.05,r:0.6}),glow:new THREE.MeshBasicMaterial({color:0xff7a2e})};

/* --- 1 · HEPA leak test on the bench: test box + fan, smoke upstream, the H14 filter on top, counter probe above */
var HB={x:74,z:8,y0:-3.2,bw:14,bh:16,a:7.2};
HB.top=HB.y0+HB.bh; HB.face=HB.top+1.7;
var hepaGear=new THREE.Group(); hepaGear.visible=false; testGroup.add(hepaGear);
var HPR=new THREE.Group(), hose=null, hmap=null, hmapCtx=null;
(function(){
  var g=hepaGear, x=HB.x, z=HB.z, y0=HB.y0, bw=HB.bw, bh=HB.bh, a=HB.a;
  var clear=new THREE.MeshStandardMaterial({color:T.acrylic.clone(),transparent:true,opacity:0.16,roughness:0.1,side:THREE.DoubleSide,depthWrite:false});
  var bx=at(box(bw,bh,bw,clear),x,y0+bh/2,z); bx.add(new THREE.LineSegments(new THREE.EdgesGeometry(bx.geometry),MR.acrylicEdge)); g.add(bx);
  g.add(at(box(bw+1,0.6,bw+1,MR.steel),x,HB.top+0.3,z));                      // top plate, the filter sits on it
  var cv=document.createElement('canvas'); cv.width=cv.height=64; var c=cv.getContext('2d');
  c.fillStyle='#f4f6f8'; c.fillRect(0,0,64,64); c.fillStyle='#d3dae1'; for(var i=0;i<64;i+=8) c.fillRect(i,0,3,64);
  var pt=new THREE.CanvasTexture(cv); pt.wrapS=pt.wrapT=THREE.RepeatWrapping; pt.repeat.set(a/0.6,1);
  g.add(at(box(a,1.4,a,new THREE.MeshStandardMaterial({map:pt,roughness:0.8})),x,HB.top+1.0,z));   // pleated H14 pack
  [[0,-1],[0,1],[-1,0],[1,0]].forEach(function(d){                         // filter frame
    g.add(at(box(d[0]?0.6:a+1.2,1.8,d[0]?a:0.6,MR.steel),x+d[0]*(a/2+0.3),HB.top+0.9,z+d[1]*(a/2+0.3))); });
  var hc=document.createElement('canvas'); hc.width=hc.height=128; hmapCtx=hc.getContext('2d');
  hmap=new THREE.CanvasTexture(hc);
  var hm=new THREE.Mesh(new THREE.PlaneGeometry(a,a),new THREE.MeshBasicMaterial({map:hmap,transparent:true,depthWrite:false}));
  hm.rotation.x=-Math.PI/2; hm.position.set(x,HB.face+0.04,z); hm.renderOrder=6; g.add(hm);
  var fn=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,3,28),TMAT.dark); fn.rotation.z=Math.PI/2; at(fn,x-bw/2-1.5,y0+6,z); g.add(fn);   // test fan
  HB.blades=new THREE.Group(); HB.blades.position.set(x-bw/2-3.1,y0+6,z);
  for(var b=0;b<5;b++){ var bl=at(box(0.2,2.6,0.9,MR.steel),0,1.3,0); var hb=new THREE.Group(); hb.add(bl); hb.rotation.x=b*Math.PI*2/5; HB.blades.add(hb); }
  g.add(HB.blades);
  var pen=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,6,12),TMAT.hose); pen.rotation.x=Math.PI/2; at(pen,x+3.5,y0+2.4,z+bw/2+2); g.add(pen);   // smoke source
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.45,12,8),TMAT.glow),x+3.5,y0+2.4,z+bw/2-1));
  g.add(at(box(7,4.5,6,TMAT.dark),x+13,y0+2.25,z+3));                      // ISO 21501-4 particle counter
  g.add(at(box(4.6,2.4,0.1,new THREE.MeshBasicMaterial({color:0x0b1118})),x+12.6,y0+2.6,z+6.05));
  HPR.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.75,1.0,16,1,true),MR.steel),0,0.5,0));   // isokinetic probe, mouth down
  HPR.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,3,10),MR.steel),0,2.5,0));
  g.add(HPR);
  hose=new THREE.Mesh(new THREE.BufferGeometry(),TMAT.hose); g.add(hose);
  HB.read=readout(11); HB.read.position.set(x+13,y0+11,z+3); hepaGear.add(HB.read);
})();
function hoseTo(){ var p=HPR.position, c=W(HB.x+13,HB.y0+3,HB.z+3);
  var pts=[W(p.x,p.y+4,p.z),W(p.x,p.y+7,p.z),W((p.x+c.x)/2+2,Math.max(p.y,c.y)+4,(p.z+c.z)/2+3),W(c.x-3.6,c.y,c.z)];
  hose.geometry.dispose(); hose.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,0.24,6,false); }
function hepaPaint(u,v,pct){
  var px=(u/HB.a+0.5)*128, py=(v/HB.a+0.5)*128, c=hmapCtx;
  c.fillStyle=pct>0.01?'rgba(230,57,53,0.85)':(pct>0.003?'rgba(240,166,48,0.6)':'rgba(60,207,122,0.32)');
  c.beginPath(); c.arc(px,py,7,0,7); c.fill(); hmap.needsUpdate=true; }
function hepaScanPath(){                                    // serpentine strokes (overlapping), then the edges and the seal
  var a=HB.a, h=a/2, s=[], n=10, e=h-0.25;
  for(var r=0;r<n;r++){ var v=-h+0.36+r*(a-0.72)/(n-1); if(r%2) s.push([e,v],[-e,v]); else s.push([-e,v],[e,v]); }
  s.push([-e,h-0.1],[-h+0.1,h-0.1],[-h+0.1,-h+0.1],[h-0.1,-h+0.1],[h-0.1,h-0.1],[-h+0.1,h-0.1]);
  var cum=[0]; for(var i=1;i<s.length;i++) cum.push(cum[i-1]+Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]));
  return {p:s,cum:cum,total:cum[cum.length-1]};
}
function scanSeg(S,d){ var i=1; while(i<S.cum.length-1 && S.cum[i]<d) i++; return i-1; }
function scanAt(S,d){ var i=1; while(i<S.cum.length-1 && S.cum[i]<d) i++;
  var t=Math.max(0,Math.min(1,(d-S.cum[i-1])/((S.cum[i]-S.cum[i-1])||1)));
  return [S.p[i-1][0]+(S.p[i][0]-S.p[i-1][0])*t, S.p[i-1][1]+(S.p[i][1]-S.p[i-1][1])*t]; }
var BOXSMOKE=[poly([[HB.x+3.5,HB.y0+2.4,HB.z+HB.bw/2-1.5],[HB.x+1.5,HB.y0+6,HB.z+2],[HB.x-1,HB.y0+11,HB.z-1],[HB.x,HB.top-0.6,HB.z]]),
  poly([[HB.x+3.5,HB.y0+2.4,HB.z+HB.bw/2-1.5],[HB.x-3,HB.y0+5,HB.z+1],[HB.x-2,HB.y0+10,HB.z+3],[HB.x+1,HB.top-0.6,HB.z-1]])];

/* --- 2 · room pressure: a door leaf for the test and a handheld manometer on the front wall */
var doorPivot=new THREE.Group(); doorPivot.position.set(48,0,BZ+0.3); doorPivot.visible=false; testGroup.add(doorPivot);
(function(){
  var lm=new THREE.MeshStandardMaterial({color:T.acrylic.clone(),transparent:true,opacity:0.4,roughness:0.1,side:THREE.DoubleSide,depthWrite:false});
  var leaf=at(box(18,34,0.4,lm),-9,20,0); leaf.add(new THREE.LineSegments(new THREE.EdgesGeometry(leaf.geometry),new THREE.LineBasicMaterial({color:0xf0a630}))); doorPivot.add(leaf);
  doorPivot.add(at(box(0.8,6,0.8,MR.steel),-17,20,0.7));
})();
var manoGear=new THREE.Group(); manoGear.visible=false; testGroup.add(manoGear);
(function(){
  var x=22, y=27, z=BZ+1.6;
  manoGear.add(at(box(5,8,1.6,new THREE.MeshStandardMaterial({color:'#f0b429',roughness:0.6})),x,y,z));
  manoGear.add(at(box(3.8,2.6,0.1,new THREE.MeshBasicMaterial({color:0x0b1118})),x,y+1.6,z+0.85));
  function tube(pts){ manoGear.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(function(p){ return W(p[0],p[1],p[2]); })),20,0.2,6,false),TMAT.hose)); }
  tube([[x+1,y+4,z],[x+2,y+7,z+1],[x+3.6,y+7,BZ+1.2],[x+3.6,y+6,BZ+0.3]]);                 // + : the room, through a test port
  manoGear.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.6,12),MR.steel),x+3.6,y+6,BZ+0.1));
  tube([[x-1,y+4,z],[x-2.2,y+5.5,z+1],[x-3,y+1,z+2.4],[x-3,y-4,z+2.6]]);                     // − : open to the lab
  HB.mano=readout(10); HB.mano.position.set(x,y+11,z+1); manoGear.add(HB.mano);
})();
var DOORPUFF=[]; for(var dp_i=0;dp_i<7;dp_i++){ var dx=32+dp_i*2.3, dy=6+((dp_i*13)%28);
  DOORPUFF.push(poly([[dx,dy,BZ-5],[dx,dy,BZ+0.5],[dx+2,dy+1,BZ+7],[dx+4,dy+2,BZ+13]])); }

/* --- 3 · LAF speed: hot-wire anemometer probe 20 mm below the nozzle outlet */
var lafGear=new THREE.Group(); lafGear.visible=false; testGroup.add(lafGear);
var LPR=new THREE.Group(); lafGear.add(LPR);
(function(){
  var rod=new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,14,10),MR.steel); rod.rotation.x=Math.PI/2; at(rod,0,0,7.2); LPR.add(rod);
  LPR.add(at(box(0.36,0.36,0.5,TMAT.orange),0,0,0.1));                  // sensor window at the tip
  var hd=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,6,14),TMAT.dark); hd.rotation.x=Math.PI/2; at(hd,0,0,17); LPR.add(hd);
  var sq=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([W(-2,0,-2),W(2,0,-2),W(2,0,2),W(-2,0,2)]),
    new THREE.LineBasicMaterial({color:0xf0a630})); sq.position.set(NZ.x,NZ.y-2,NZ.z); lafGear.add(sq);   // the 40 × 40 mm measuring plane
  HB.laf=readout(7); HB.laf.position.set(NZ.x+5.5,NZ.y+2.5,NZ.z+3); lafGear.add(HB.laf);
  HB.dots=[]; for(var i=0;i<6;i++){ var d=new THREE.Mesh(new THREE.SphereGeometry(0.28,10,8),new THREE.MeshBasicMaterial({color:0x3ccf7a})); d.visible=false; lafGear.add(d); HB.dots.push(d); }
})();
var LAFPTS=[[0,0],[-1,-1],[1,-1],[-1,1],[1,1]], LAFF=[1.05,0.97,1.0,0.96,0.99];
function lafMean(){ return 0.4*Math.max(0,m.s.FT102)/3600/((NZ.a/100)*(NZ.a/100)); }   // the LAF takes 40 % of the supply through 40 × 40 mm

/* --- 4 · smoke test: fog paths at the nozzle, the needles, the operator, the pass box and the room door */
function lowEx(z){ var gz=GZ(z), gy=GRILLE[0][0]; return [[16,4.6,(z+gz)/2],[3.2,gy,gz],[0.6,gy,gz]]; }
var SMK={nozzle:[],needle:[],operator:[],passbox:[],door:[]};
[[-2,0],[2,0],[0,-2],[0,2]].forEach(function(d){ var x=NZ.x+d[0], z=NZ.z+d[1];
  SMK.nozzle.push(poly([[x,NZ.y-0.3,z],[x,VF.deck+5,z],[x,VF.deck+2.2,z],[x-5,VF.deck-1.5,z]].concat(lowEx(z)))); });
[[-1.6,-1],[1.6,1],[-1.6,1],[1.6,-1]].forEach(function(d){ var x=NZ.x+d[0], z=NZ.z+d[1];
  SMK.needle.push(poly([[x,VF.deck+3.6,z],[x,VF.deck+2.2,z],[x-5,VF.deck-1.5,z]].concat(lowEx(z)))); });
function xyz(path){ return path.map(function(p){ return [p[0],p[1],p[2]]; }); }
SMK.operator=[poly(xyz(PATHS.contam)),poly(xyz(PATHS.contam2)),poly(xyz(PATHS.contam3))];
SMK.passbox=[poly(xyz(PATHS.pbx))];
SMK.door=[poly([[39,22,BZ-2.5],[38,12,18],[30,6,12]].concat(lowEx(10)))];
var SMKSRC={nozzle:W(NZ.x,NZ.y-0.3,NZ.z),needle:W(NZ.x,VF.deck+3.6,NZ.z),operator:W(OPW.x,20,OPW.z),
  passbox:W((PBX.x0+PBX.x1)/2,(PBX.y0+PBX.y1)/2,PBX.zi-0.5),door:W(39,22,BZ-2.5)};
var smokeGear=new THREE.Group(); smokeGear.visible=false; testGroup.add(smokeGear);
var WAND=new THREE.Group(); smokeGear.add(WAND);
(function(){ var w=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,7,10),TMAT.dark); w.rotation.z=Math.PI/2.6; at(w,3,1.4,0); WAND.add(w);
  WAND.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.4,10,8),TMAT.orange),0,0,0));
  HB.smk=readout(9); smokeGear.add(HB.smk); })();

/* --- test sequences: each test is a list of phases {s: step text, dur (real s) or until(), k: simulation speed} */
function camTo(t,theta,phi,r){ VIEWS.custom={t:t,theta:theta,phi:phi,r:r}; camTouched=true; goView('custom'); }
function rnd(a){ return (Math.random()*2-1)*a; }
var TESTS=[
  {id:'hepa',t:'HEPA leak test (each H14, on the bench)',eq:'ISO 21501-4 counter, test box + fan, smoke source',pass:'≤ 0.01 % of upstream at every point',
   d:'The filter sits on a test box with a fan; smoke ≥ 10⁷ /m³ upstream. The counter probe scans the clean face 1–3 cm away in overlapping strokes, then the frame edges and the seal.'},
  {id:'dp',t:'Room pressure',eq:'PDT-101 + digital manometer 0–100 Pa',pass:'+15 ±2 Pa, steady 5 min; A02 on door open',
   d:'Door shut, system running, 10 min to settle; PDT-101 checked against a handheld manometer, three readings over 5 min. Then the door is opened: A02 must come up, and the pressure must recover once it is shut.'},
  {id:'laf',t:'LAF speed at the first-air nozzle',eq:'hot-wire anemometer, Ø3 mm probe',pass:'0.36–0.54 m/s, each within ±20 % of the mean',
   d:'20 mm below the 40 × 40 mm outlet: the centre and the middle of each quarter, 15 s average each, then once at needle height. Change the supply flow (Inputs) to see it fail.'},
  {id:'smoke',t:'Smoke test (airflow visualisation)',eq:'water-fog generator, video',pass:'down onto the needles, then to the low exhausts',
   d:'Water fog at the nozzle edge and beside the needles, then near the operator, at the pass-box inner door and at the room door. It must go down and away to the low exhausts, never towards the filler. The fog itself lifts PT-101 (and its alarms) for a while, so 15 min to clear, then PT-101 is checked.'}
];
function seqHepa(){
  var S=hepaScanPath(), L=TST.live, sp=2.5*4;               // 2.5 cm/s scan speed, shown 4× faster
  L.Cu=0; L.max=0; L.at=null; L.leak=TST.leak?(Math.random()<0.5?[rnd(2.4),rnd(2.4)]:[HB.a/2-0.1,rnd(2.6)]):null;
  return [
    {s:'Test box: fan on, smoke into the box',dur:1.6,enter:function(){ hepaGear.visible=true; hmapCtx.clearRect(0,0,128,128); hmap.needsUpdate=true;
       HPR.position.set(HB.x+HB.a/2+2.5,HB.face+5,HB.z); hoseTo(); HB.read.visible=true; HB.read.userData.set('—','counter warming up','#8ca0b3');
       camTo([HB.x+5,HB.top-4,HB.z+2],0.3,1.12,58); }},
    {s:'Upstream challenge (counter on the box port)',dur:2.4,tick:function(dt,t){ L.Cu=1.2e7*(0.98+0.04*Math.random())*Math.min(1,t/1.6);
       HB.read.userData.set(L.Cu.toExponential(2).replace('e+','e'),'/m³ upstream · need ≥ 1e7','#49aeff'); }},
    {s:'Scanning the face in overlapping strokes, 1–3 cm away',until:function(t){ return t*sp>=S.total; },tick:function(dt,t){
       var d=Math.min(S.total,t*sp), q=scanAt(S,d), u=q[0], v=q[1];
       HPR.position.set(HB.x+u,HB.face+2,HB.z+v); hoseTo();
       var r=L.Cu*1e-5*(0.4+Math.random()*1.2);
       if(L.leak){ var dd=Math.hypot(u-L.leak[0],v-L.leak[1]); r+=L.Cu*0.004*Math.exp(-dd*dd/0.2); }
       var pct=r/L.Cu*100; if(pct>L.max){ L.max=pct; if(pct>0.01) L.at=[u,v]; }
       hepaPaint(u,v,pct);
       HB.read.userData.set(kfmt(r)+' /m³',(pct<0.001?'<0.001':pct.toFixed(pct<0.1?3:2))+' % of upstream',pct>0.01?'#ff6b6b':'#3ccf7a');
       TST.step2=d>S.cum[19]?'edges and seal':'stroke '+Math.min(10,1+Math.floor(scanSeg(S,d)/2))+' of 10';
       if(L.leak) fogEmit(FOG,LEAKJET,fogRate('jet',25,dt),{sp:5,life:3,spread:0.4,jit:0.1}); }},
    {s:'Result',dur:0.5,exit:function(){
       var ok=L.max<=0.01;
       TST.res.hepa={ok:ok,v:'max '+L.max.toFixed(4)+' % of upstream ('+kfmt(L.Cu)+' /m³)',
         note:ok?'no leak: fit the filter':'leak '+(Math.abs(L.at[0])>HB.a/2-0.3||Math.abs(L.at[1])>HB.a/2-0.3?'at the frame seal':'in the media')+' at '+f0((L.at[0]+HB.a/2)*10)+' × '+f0((L.at[1]+HB.a/2)*10)+' mm: reseal with polyurethane and retest'};
       HB.read.userData.set(ok?'PASS':'FAIL','max '+L.max.toFixed(4)+' %',ok?'#3ccf7a':'#ff6b6b'); }}
  ];
}
var LEAKJET=null;
function seqDp(){
  var L=TST.live; L.r=[]; L.min=99; L.a02=false; L.rec=null; L.ang=0; L.on=m.on;
  function mano(){ return (m.x.dp||0)+0.2+rnd(0.15); }
  function show(){ var v=mano(); L.m=v; HB.mano.userData.set(sgn(v)+' Pa','PDT-101 '+sgn(m.s.PDT101)+' Pa',Math.abs(v-15)<=2?'#3ccf7a':'#f0a630'); }
  return [
    {s:'Door shut, system running: settling 10 min',k:60,until:function(){ return TST.st>=600; },enter:function(){
       doorPivot.visible=true; doorPivot.rotation.y=0; m.doorOpen=false; manoGear.visible=true; HB.mano.visible=true;
       camTo([30,20,BZ+4],0.62,1.3,68); },tick:show},
    {s:'Three readings over 5 min',k:60,until:function(){ return TST.st>=300; },tick:function(){ show();
       if(L.r.length<3 && TST.st>=(L.r.length+1)*100) L.r.push([m.s.PDT101,L.m]); }},
    {s:'Door opened: watching for alarm A02',k:4,until:function(){ return L.a02 || TST.st>=90; },enter:function(){ m.doorOpen=true; },
     tick:function(dt){ show(); L.ang=Math.min(1.25,L.ang+dt*1.4); doorPivot.rotation.y=L.ang; L.min=Math.min(L.min,m.s.PDT101);
       L.a02=m.alarms.some(function(x){ return x.id==='A02'; });
       var n=m.a.Qsup>0.3?fogRate('door',90*L.ang/1.25,dt):0;
       for(var j=0;j<n;j++) fogEmit(PUFF,DOORPUFF[Math.floor(Math.random()*DOORPUFF.length)],1,{sp:9,life:2.6,spread:2.2,jit:0.6}); }},
    {s:'Door shut: pressure recovering',k:4,until:function(){ return (m.s.PDT101>=13 && TST.st>3) || TST.st>=240; },enter:function(){ m.doorOpen=false; },
     tick:function(dt){ show(); L.ang=Math.max(0,L.ang-dt*1.4); doorPivot.rotation.y=L.ang; },exit:function(){ L.rec=m.s.PDT101>=13?TST.st:null; }},
    {s:'Result',dur:0.5,exit:function(){
       var inb=L.r.length===3 && L.r.every(function(r){ return r[0]>=13&&r[0]<=17&&Math.abs(r[0]-r[1])<=1; });
       var ok=inb && L.a02 && L.rec!=null;
       TST.res.dp={ok:ok,v:L.r.map(function(r){ return sgn(r[0])+'/'+sgn(r[1]); }).join(' · ')+' Pa (PDT-101/manometer)',
         note:!L.on?'the system was stopped: start it and repeat':(ok?'A02 on door open (lowest '+sgn(L.min)+' Pa), back to +13 Pa in '+f0(L.rec)+' s':
           (!inb?'pressure outside +15 ±2 Pa or the two instruments disagree by more than 1 Pa':(!L.a02?'A02 did not come up with the door open':'did not recover after the door was shut')))};
       HB.mano.userData.set(ok?'PASS':'FAIL',L.r.length?'readings '+L.r.map(function(r){ return f1(r[0]); }).join(' / '):'',ok?'#3ccf7a':'#ff6b6b'); }}
  ];
}
function seqLaf(){
  var L=TST.live, ph=[], park=W(NZ.x,NZ.y-2,NZ.z+12), from=park.clone(); L.v=[]; L.nh=null;
  ph.push({s:'Anemometer to the nozzle; LAF set by FT-102',dur:1.2,enter:function(){ lafGear.visible=true; HB.laf.visible=true;
     HB.dots.forEach(function(d){ d.visible=false; }); LPR.position.copy(park); camTo([NZ.x,NZ.y-2.5,NZ.z],-0.5,1.22,32);
     HB.laf.userData.set('— m/s','FT-102 '+f2(m.s.FT102)+' m³/h','#8ca0b3'); }});
  LAFPTS.concat([[0,0,1]]).forEach(function(q,i){
    var nh=q.length>2, to=W(NZ.x+q[0],NZ.y-(nh?6:2),NZ.z+q[1]), acc=0, n=0;
    ph.push({s:nh?'At needle height (60 mm below the outlet)':'Point '+(i+1)+' of 5, 20 mm below the outlet',dur:0.7,
      enter:function(){ from.copy(LPR.position); },tick:function(dt,t){ LPR.position.copy(from).lerp(to,smooth(t/0.7)); }});
    ph.push({s:nh?'Needle height: 15 s average':'Point '+(i+1)+': 15 s average',dur:1.7,enter:function(){ acc=0; n=0; },tick:function(){
      var v=lafMean()*(nh?0.95:LAFF[i])*(1+rnd(0.04)); acc+=v; n++;
      HB.laf.userData.set(f2(v)+' m/s',(nh?'needle height':'point '+(i+1)+'/5')+' · avg '+f2(acc/n),v>=0.36&&v<=0.54?'#3ccf7a':'#f0a630'); },
      exit:function(){ var a=n?acc/n:0; if(nh) L.nh=a; else { L.v.push(a); var d=HB.dots[i]; d.position.copy(to); d.visible=true;
        d.material.color.set(a>=0.36&&a<=0.54?0x3ccf7a:0xff6b6b); } }});
  });
  ph.push({s:'Result',dur:0.5,exit:function(){
    var mean=L.v.reduce(function(a,b){ return a+b; },0)/L.v.length;
    var ok=L.v.every(function(v){ return v>=0.36&&v<=0.54&&Math.abs(v-mean)<=0.2*mean; });
    TST.res.laf={ok:ok,v:L.v.map(f2).join(' · ')+' m/s (mean '+f2(mean)+')',
      note:(ok?'in range':(mean<0.36?'too slow: raise the supply flow or the LAF share':(mean>0.54?'too fast: lower the supply flow':'uneven: check the honeycomb')))+' · needle height '+f2(L.nh)+' m/s'+(L.nh<0.36?' (below 0.36: lengthen the nozzle)':'')};
    HB.laf.userData.set(ok?'PASS':'FAIL','mean '+f2(mean)+' m/s',ok?'#3ccf7a':'#ff6b6b'); }});
  return ph;
}
function seqSmoke(){
  // L.pre: the normal room level, the steady count from what people and the process shed
  var L=TST.live; L.pre=P.gen*60/Math.max(P.flow,0.5); L.peak=0; L.flowOk=m.on && (m.a.Qsup||0)>=0.8*Math.max(P.flow,0.5); L.lafOk=lafMean()>=0.36&&lafMean()<=0.54;
  L.dpOk=m.s.PDT101>=10; L.on=m.on;
  function src(key,txt,view,dur,lafPart){ return {s:txt,dur:dur,enter:function(){ smokeGear.visible=true; WAND.position.copy(SMKSRC[key]); HB.smk.visible=true;
      HB.smk.position.copy(SMKSRC[key]).add(W(-6,6,4)); HB.smk.scale.set(view||key!=='nozzle'&&key!=='needle'?14:9,(view||key!=='nozzle'&&key!=='needle'?14:9)/3,1); HB.smk.userData.set('fog on',txt.split(':')[0].toLowerCase(),'#eef3f8'); if(view) camTo(view[0],view[1],view[2],view[3]); TST.gen=2e5; },
    tick:function(dt){ L.peak=Math.max(L.peak,m.s.PT101); var q=Math.max(0,Math.min(1.3,(m.a.Qsup||0)/Math.max(P.flow,0.5))), sw=L.flowOk?(lafPart&&!L.lafOk?0.5:0):1;
      var ps=SMK[key], n=fogRate('smk',lafPart?90:120,dt); for(var j=0;j<n;j++) fogEmit(FOG,ps[Math.floor(Math.random()*ps.length)],1,{sp:(lafPart?13:8)*Math.max(q,0.15),life:lafPart?7:9,spread:lafPart?1.6:2.6,swirl:sw,jit:0.4}); },
    exit:function(){ TST.gen=0; }}; }
  var near=[[NZ.x,15,NZ.z],-0.5,1.2,38], room=[[25,17,3],0.2,1.25,82];
  return [
    {s:'Fog generator ready (water fog, video running)',dur:0.8,enter:function(){ testDim=true; fogColor(FOG,fogTone()); camTo(near[0],near[1],near[2],near[3]); }},
    src('nozzle','Nozzle edge: must go straight down onto the needles',null,5,true),
    src('needle','Beside the needles: down and away, no back-flow',null,4.5,true),
    src('operator','Near the operator: down to exhaust terminal 3',room,4.5,false),
    src('passbox','Pass-box inner door: down to the partition exhausts',null,4,false),
    src('door','Room door: down and away, never towards the filler',null,4,false),
    {s:'Fog clearing',dur:3,enter:function(){ HB.smk.visible=false; WAND.visible=false; },exit:function(){ WAND.visible=true; }},
    {s:'Waiting 15 min for the room to clear (PT-101)',k:90,enter:function(){ testDim=false; },until:function(){ return TST.st>=900; },tick:function(){ L.post=m.s.PT101; }},
    {s:'Result',dur:0.5,exit:function(){
      var clear=m.s.PT101<=1.3*L.pre, ok=L.flowOk&&L.lafOk&&L.dpOk&&clear;
      TST.res.smoke={ok:ok,v:'PT-101 peak '+kfmt(L.peak)+' → '+kfmt(m.s.PT101)+' /m³ after 15 min (normal '+kfmt(L.pre)+')',
        note:!L.on?'no airflow: the system was stopped, the fog hung in the room':(!L.flowOk?'supply flow too low: the fog drifted':(!L.lafOk?'weak first air: the fog curled at the nozzle':
          (!L.dpOk?'room pressure low: fog could come in at the door':(!clear?'PT-101 not back to normal yet: wait longer':'straight down onto the needles, then to the low exhausts'))))};
      HB.smk.visible=false; }}
  ];
}
var SEQ={hepa:seqHepa,dp:seqDp,laf:seqLaf,smoke:seqSmoke};
function testStart(id){
  testEnd(true);
  if(!state.playing) $('btnPlay').click();
  [hepaGear,doorPivot,manoGear,lafGear,smokeGear].forEach(function(g){ g.visible=false; });
  fogClear(FOG); fogClear(PUFF); TST.live={}; delete TST.res[id];
  fogColor(FOG,fogTone()); fogColor(PUFF,T.fresh);
  TST.cur={id:id,ph:SEQ[id]()}; TST.i=-1; testNext();
  if(id==='hepa' && TST.live.leak){ var lk=TST.live.leak; LEAKJET=poly([[HB.x+lk[0],HB.face,HB.z+lk[1]],[HB.x+lk[0],HB.face+5,HB.z+lk[1]],[HB.x+lk[0]+1,HB.face+12,HB.z+lk[1]+0.5]]); }
  updateTests(true);
}
function testNext(){
  var c=TST.cur; if(!c) return;
  var p=c.ph[TST.i]; if(p && p.exit) p.exit();
  TST.i++; TST.t=0; TST.st=0; TST.step2='';
  if(TST.i>=c.ph.length){ TST.cur=null; TST.k=0; TST.gen=0; m.doorOpen=false;
    if(TST.queue.length) testStart(TST.queue.shift()); else updateTests(true); return; }
  p=c.ph[TST.i]; TST.k=p.k||0; if(p.enter) p.enter(); updateTests(true);
}
function testEnd(keepQueue){
  testDim=false; TST.acc={};
  TST.cur=null; TST.k=0; TST.gen=0; m.doorOpen=false; doorPivot.rotation.y=0; if(!keepQueue) TST.queue=[];
}
function testTick(dt){                                   // called every frame while the simulation plays
  var c=TST.cur;
  if(c){ var p=c.ph[TST.i]; TST.t+=dt; TST.st+=dt*(TST.k||state.simSpeed);
    if(p.tick) p.tick(dt,TST.t);
    if(p.until?p.until(TST.t):TST.t>=p.dur) testNext(); }
  if(hepaGear.visible){ HB.blades.rotation.x+=dt*18;
    if(TST.cur && TST.cur.id==='hepa') fogEmit(FOG,BOXSMOKE[Math.random()<0.5?0:1],fogRate('box',70,dt),{sp:6,life:4,spread:3.5,jit:0.6}); }
  fogTick(FOG,dt); fogTick(PUFF,dt);
}
/* HMI pane */
STT.run=['run','▶ RUNNING']; STT.idle=['','NOT RUN']; STT.pass=['ok','✓ PASS']; STT.fail=['bad','✕ FAIL'];
$('pane-ts').innerHTML='<div class="ct ts">'+
  '<div class="ct-top"><div class="ct-sum"><span class="stt" id="ts-pill">–</span><b id="ts-sum">–</b></div>'+
  '<div class="ts-btns"><button class="hbtn" id="tsAll" type="button">Run all four</button><button class="hbtn" id="tsStop" type="button">Stop · clear</button></div></div>'+
  '<p class="note" id="ts-now" style="margin:0">Commissioning guide §8 step 6: do these four tests, in this order, before the ISO 14644-1 count (step 5). Each one runs in the 3D view; the simulation speeds up for the waiting times.</p>'+
  '<div class="ct-list">'+TESTS.map(function(x,i){
    return '<div class="cbar"><span class="stt" id="ts-s-'+x.id+'">–</span><div><h5>'+(i+1)+' · '+esc(x.t)+'</h5><p>'+esc(x.d)+'</p>'+
      '<div class="ts-act"><button class="hbtn" type="button" data-run="'+x.id+'">Run in 3D</button>'+
      (x.id==='hepa'?'<label class="ts-opt"><input type="checkbox" id="tsLeak"> add a pinhole leak</label>':'')+'</div></div><b id="ts-v-'+x.id+'">–</b></div>'; }).join('')+'</div>'+
  '<div style="overflow-x:auto"><table class="sens ct-lim"><thead><tr><th>Pre-count test</th><th>Equipment</th><th>Pass</th><th>Reading</th><th>Result</th></tr></thead><tbody>'+
  TESTS.map(function(x){ return '<tr><td>'+esc(x.t)+'</td><td>'+esc(x.eq)+'</td><td>'+esc(x.pass)+'</td><td class="v" id="ts-r-'+x.id+'">—</td><td id="ts-q-'+x.id+'">—</td></tr>'; }).join('')+
  '</tbody></table></div></div>';
$('pane-ts').addEventListener('click',function(e){ var b=e.target.closest('[data-run]'); if(b){ TST.queue=[]; testStart(b.dataset.run); } });
$('tsLeak').addEventListener('change',function(){ TST.leak=this.checked; });
$('tsAll').addEventListener('click',function(){ TST.queue=['dp','laf','smoke']; testStart('hepa'); });
$('tsStop').addEventListener('click',function(){ testEnd(false); fogClear(FOG); fogClear(PUFF);
  [hepaGear,doorPivot,manoGear,lafGear,smokeGear].forEach(function(g){ g.visible=false; }); updateTests(true); });
function updateTests(){
  var done=0, pass=0;
  TESTS.forEach(function(x){
    var r=TST.res[x.id], run=TST.cur&&TST.cur.id===x.id;
    setStt('ts-s-'+x.id,run?'run':(r?(r.ok?'pass':'fail'):'idle'));
    if(r){ done++; if(r.ok) pass++; }
    var p=run?TST.cur.ph[TST.i]:null;
    setText('ts-v-'+x.id,run?(p.s+(TST.step2?' · '+TST.step2:'')+(TST.k?' · simulation '+TST.k+'×':'')):(r?r.v+' · '+r.note:'not run yet'));
    setText('ts-r-'+x.id,r?r.v:'—'); setText('ts-q-'+x.id,r?(r.ok?'PASS':'FAIL')+' · '+r.note:'—');
  });
  setStt('ts-pill',TST.cur?'run':(done===4?(pass===4?'pass':'fail'):'idle'));
  setText('ts-sum',TST.cur?('Running: '+TESTS.filter(function(x){ return x.id===TST.cur.id; })[0].t+(TST.queue.length?' (then '+TST.queue.length+' more)':'')):
    (done===4?(pass===4?'All four passed: ready for the ISO 14644-1 count.':pass+' of 4 passed: fix and repeat the failed test before counting.'):done+' of 4 done'));
}

/* tab switching + collapse */
var activePane='ov';
$('hmiTabs').addEventListener('click',function(e){
  var b=e.target.closest('button'); if(!b) return;
  Array.prototype.forEach.call(this.querySelectorAll('button'),function(x){ x.setAttribute('aria-selected',String(x===b)); });
  activePane=b.dataset.p;
  Array.prototype.forEach.call(document.querySelectorAll('.pane'),function(p){ p.classList.toggle('on',p.id==='pane-'+activePane); });
  updateHMI(true);
});
function setHmiOpen(open){
  if(open && hmiEl.hidden) setHmiHidden(false);
  hmiEl.classList.toggle('collapsed',!open);
  $('btnHmi').textContent=open?'Collapse':'Open HMI';
  $('btnHmi').setAttribute('aria-expanded',String(open));
  setTimeout(resize,30);
}
$('btnHmi').addEventListener('click',function(){ setHmiOpen(hmiEl.classList.contains('collapsed')); });
/* pull-tabs: hide the whole HMI dock (bottom) or the control rail (top right), e.g. when presenting */
function setHmiHidden(h){
  hmiEl.hidden=h; var b=$('hmiTab');
  b.setAttribute('aria-expanded',String(!h)); b.title=h?'Show the HMI dock':'Hide the HMI dock';
  b.querySelector('span').textContent=h?'Show HMI-101 · Rig controller':'Hide HMI-101';
  setTimeout(resize,30);
}
$('hmiTab').addEventListener('click',function(){ setHmiHidden(!hmiEl.hidden); });
function setRailHidden(h){
  $('stage').classList.toggle('railHidden',h); var b=$('railTab');
  b.setAttribute('aria-expanded',String(!h)); b.title=h?'Show the control panel':'Hide the control panel';
  b.querySelector('span').textContent=h?'Operating mode · controls':'Hide controls';
}
$('railTab').addEventListener('click',function(){ setRailHidden(!$('stage').classList.contains('railHidden')); });
function setLegendHidden(h){
  $('stage').classList.toggle('legendHidden',h); var b=$('legTab');
  b.setAttribute('aria-expanded',String(!h)); b.title=h?'Show the legend':'Hide the legend';
  b.querySelector('span').textContent=h?'Clean-room test rig':'Hide';
}
$('legTab').addEventListener('click',function(){ setLegendHidden(!$('stage').classList.contains('legendHidden')); });
$('btnRun').addEventListener('click',function(){ m.on=!m.on; syncModePill(); });
function syncModePill(){
  $('pRun').className='pill '+(m.on?'run':'stop'); $('pRunT').textContent=m.on?'RUN':'STOPPED';
  $('btnRun').textContent=m.on?'Stop system':'Start system';
  $('pMode').textContent=(state.season==='winter'?'WINTER':'SUMMER')+' · '+(m.recovery?'RECOVERY ON':'BASELINE TEST');
}

function setText(id,v){ var el=$(id); if(el && el.textContent!==v) el.textContent=v; }
function isoBand(a){
  if(a>=240) return 'ISO 5 range (240–480 /h)'; if(a>=150) return 'ISO 6 range (150–240 /h)';
  if(a>=60) return 'ISO 7 range (60–90 /h)'; if(a>=20) return 'ISO 8 range (20–40 /h)'; return 'below ISO 8 guidance';
}
function updateHMI(force){
  var s=m.s, k=m.kpi, a=m.a, pw=m.pw, S=P[m.season];
  setText('clock','t = '+hms(m.t)+' · '+(TST.k?TST.k+'× (test)':state.simSpeed+'×'));
  // KPI bar
  setText('k-ach',f1(k.ach)); setText('kd-ach','/h · '+f2(s.FT102)+' ÷ '+RigModel.ROOM.V.toFixed(4)+' m³');
  setText('k-dp',sgn(s.PDT101)+' Pa'); setText('kd-dp','set +'+f0(P.dp)+' Pa');
  setText('k-rt',tC(s.TT106)); setText('kd-rt',(P.tctl==='room'?'set '+tC(P[m.season].room)+' · ':'')+'supply '+tC(s.TT105));
  setText('k-rrh',f0(s.MT106)+' %'); setText('kd-rrh',(m.season==='winter'?'not controlled · ':'limit ')+f0(P.rh)+' %');
  setText('k-pt',kfmt(s.PT101)+' /m³'); setText('kd-pt',gradeOf(s.PT101,s.PT101R5).short+' · fill pt '+kfmt(s.PT101A));
  setText('k-q',f2(s.FT102)+' m³/h'); setText('kd-q','set '+f2(P.flow));
  setText('k-fa',f0(k.f*100)+' %'); setText('kd-fa',f2(s.FT101)+' m³/h');
  setText('k-pw',f1(pw.total)+' W'); setText('kd-pw',f2(pw.total/P.volt)+' A @ '+f0(P.volt)+' V');
  setText('k-red',(m.recovery?f0(k.red*100):'0')+' %'); setText('kd-red','baseline '+f1(pw.base)+' W');
  setText('k-co2',f1(k.co2h)+' g/h'); setText('kd-co2','saves '+f1(Math.max(0,k.co2hBase-k.co2h))+' g/h');
  var al=m.alarms.length; $('pAl').hidden=!al; setText('pAlT',al+' alarm'+(al===1?'':'s')); $('pAl').className='pill al';
  if(hmiEl.classList.contains('collapsed') && !force) return;
  if(activePane==='ov'){
    setText('m-fan101',f0(m.act.fa*100)+' %'); setText('m-tt101',tC(s.TT101)+' · '+f0(s.MT101)+' %'); setText('m-ft101',f2(s.FT101)+' m³/h');
    setText('m-hr',!m.recovery?'bypass':(m.act.dv>0.5?'no exhaust':f0(P.e1)+' %'));
    setText('m-tt108',tC(s.TT108));
    setText('m-ph',f0((m.season==='winter'?m.act.cmp:0)*100)+'%');
    setText('m-cc',f0((m.season==='summer'?m.act.cmp:0)*100)+'%'); setText('m-rh',f0(m.act.rh*100)+'%');
    setText('m-sf',f0(m.act.sf*100)+'%'); setText('m-hepa',f0(s.PDT102)+' Pa');
    setText('m-dps','ΔP pre '+f0(s.PDT103)+' · panel '+f0(s.PDT104)+' · bag '+f0(s.PDT105)+' · fan '+f0(s.PDT106)+' · HEPA '+f0(s.PDT102)+' Pa');
    var aid={}; m.alarms.forEach(function(x){ aid[x.id]=1; });
    $('m-dps').style.fill=(aid.A09||aid.A15||aid.A16||aid.A17||aid.A18)?'var(--bad)':'';
    setText('m-pdt107',f0(s.PDT107)+' Pa'); setText('m-pt103',kfmt(s.PT103)+' /m³');
    $('m-pt103b').style.stroke=aid.A19?'var(--bad)':'';
    setText('m-tt109',tC(s.TT109)); setText('m-tt103',tC(s.TT103)); setText('m-tt104',tC(s.TT104));
    setText('m-tt105',tC(s.TT105)+' · '+f0(s.MT105)+' %'); setText('m-ft102',f2(s.FT102)+' m³/h'); setText('m-tt107',tC(s.TT107));
    setText('m-pt102',kfmt(s.PT102)+' /m³'); setText('m-dv',m.act.dv>0.5?'→ bypass':'→ air pump');
    var dvH=m.act.dv>0.5;                                   // DV-101 on the bypass: nothing flows to the air pump
    $('m-bypl').classList.toggle('off',!dvH); $('m-exa').classList.toggle('off',dvH); $('m-exb').classList.toggle('off',dvH);
    $('m-bypt').classList.toggle('on',dvH); $('m-bypc').classList.toggle('on',dvH);
    ['m-exm','m-stk'].forEach(function(id){ var c=$(id).classList; c.toggle('lc',dvH); c.toggle('lr',!dvH); });   // the whole contaminated route turns pink
    var dvp=Math.max(0,Math.min(1,m.act.dv));
    $('m-v3i').setAttribute('class','vp '+(dvH?'c':'n')); $('m-v3a').setAttribute('class','vp '+(dvH?'x':'n')); $('m-v3b').setAttribute('class','vp '+(dvH?'c':'x'));
    $('m-v3v').setAttribute('transform','rotate('+(180-90*dvp).toFixed(1)+' 640 205)');   // the vane follows the actuator stroke
    $('m-dv').style.fill=dvH?'var(--contam)':'';
    setText('m-ach',f1(k.ach)+' ACH'); setText('m-room',tC(s.TT106)+' · '+f0(s.MT106)+' % RH');
    setText('m-dp',sgn(s.PDT101)+' Pa'); var gr=gradeOf(s.PT101,s.PT101R5); setText('m-vol','PT-101 '+kfmt(s.PT101)+'/m³ · '+(gr.g==='—'?'> Grade C':'Grade '+gr.g));
    $('m-phc').setAttribute('opacity',String(0.2+0.8*(m.season==='winter'?m.act.cmp:0)));
    $('m-ccc').setAttribute('opacity',String(0.2+0.8*(m.season==='summer'?m.act.cmp:0)));
    $('m-rhc').setAttribute('opacity',String(0.2+0.8*m.act.rh));
    $('fl-f').style.opacity=a.Qfa>0.05?'.85':'0'; $('fl-s').style.opacity=a.Qsup>0.05?'.85':'0'; $('fl-r').style.opacity=a.Qsup>0.05?'.85':'0';
    $('fl-ra').style.opacity=a.Qsup>0.05&&!dvH?'.85':'0'; $('fl-rb').style.opacity=a.Qsup>0.05&&dvH?'.85':'0';
  } else if(activePane==='ts'){
    updateTests();
  } else if(activePane==='sn'){
    IO.forEach(function(r,i){ setText('io-'+i,r[2]()); });
  } else if(activePane==='lp'){
    LOOPS.forEach(function(l){
      var L=m.loops[l.k];
      setText('lp-pv-'+l.k,l.pv()); setText('lp-sp-'+l.k,l.sp());
      var o=l.k==='L3'?f0(L.out*90)+'°':(l.k==='L6'&&m.season==='summer'?'−'+f1(6*L.out)+' K':(l.k==='L8'?'supply SP '+tC(m.supSP):f0(L.out*100)+' %'));
      setText('lp-out-'+l.k,o+(L.man?' (manual)':'')); $('lp-bar-'+l.k).style.width=(L.out*100).toFixed(0)+'%';
    });
  } else if(activePane==='en'){
    var V=P.volt, E=m.E;
    setText('e-ct1',f2(s.CT101)+' A · '+f1(s.CT101*V)+' W'); setText('e-ct2',f2(s.CT102)+' A · '+f1(s.CT102*V)+' W');
    setText('e-ct3',f2(s.CT103)+' A · '+f1(s.CT103*V)+' W'); setText('e-ctl',f1(pw.ctl)+' W');
    setText('e-vt',f1(s.VT101)+' V'); setText('e-tot',f1(pw.total)+' W');
    setText('e-red',m.recovery?(f0(k.red*100)+' % less power'):'Baseline test running');
    var mx=Math.max(pw.total,pw.base,1);
    $('e-bar-a').style.width=(pw.total/mx*100).toFixed(1)+'%'; $('e-bar-b').style.width=(pw.base/mx*100).toFixed(1)+'%';
    setText('e-pa',f1(pw.total)+' W'); setText('e-pb',f1(pw.base)+' W'); setText('e-copb',f1(P.cop));
    setText('e-wh',f1(E.act)+' Wh'); setText('e-whb',f1(E.base)+' Wh'); setText('e-whs',f1(E.base-E.act)+' Wh · '+(E.base>0?f0((1-E.act/E.base)*100):'0')+' %');
    var ah=E.ab.hr.t>0?E.ab.hr.wh/(E.ab.hr.t/3600):0, ab=E.ab.base.t>0?E.ab.base.wh/(E.ab.base.t/3600):0;
    setText('e-abh',E.ab.hr.t>0?f1(ah)+' W ('+hms(E.ab.hr.t)+')':'not run yet');
    setText('e-abb',E.ab.base.t>0?f1(ab)+' W ('+hms(E.ab.base.t)+')':'not run yet');
    setText('e-abr',(ah>0&&ab>0)?f0((1-ah/ab)*100)+' %':'run both modes');
    setText('e-co2h',f1(k.co2h)+' g CO₂/h'); setText('e-co2hb',f1(k.co2hBase)+' g CO₂/h');
    setText('e-co2',f1(E.co2)+' g'); setText('e-co2s',f1(Math.max(0,E.co2base-E.co2))+' g');
    setText('e-co2y',f1(k.annualKWh*P.ef)+' kg/yr ('+f0(k.annualKWh)+' kWh)');
    var savedKWh=Math.max(0,k.annualBaseKWh-k.annualKWh)*k.scale;
    setText('e-scale',f0(savedKWh/1000)+' MWh · '+f1(savedKWh*P.ef/1000)+' t CO₂');
    setText('e-ef',f2(P.ef));
    setText('e-copl',m.recovery?(m.season==='winter'?'Heating COP':'Cooling EER'):(m.season==='winter'?'Electric pre-heat':'Plain chiller COP'));
    setText('e-cop',f1(pw.cop)); setText('e-qhp',f1(pw.Qhp)+' W'); setText('e-w',f1(pw.W)+' W');
    setText('e-qrec',f1(pw.Qrec)+' W'); setText('e-dsh',f1(pw.Qdsh)+' W'); setText('e-out',f1(pw.Qout)+' W');
    setText('e-ach',f1(k.ach)+' /h');
    setText('e-achf','ACH = Q ÷ V = '+f2(s.FT102)+' m³/h ÷ '+RigModel.ROOM.V.toFixed(4)+' m³');
    var R=RigModel.ROOM; setText('e-dims',(R.L*1000).toFixed(0)+' × '+(R.W*1000).toFixed(0)+' × '+(R.H*1000).toFixed(0)+' mm');
    setText('e-area',R.A.toFixed(3)+' m²'); setText('e-iso',isoBand(k.ach));
  } else if(activePane==='ct'){ updateContainment();
  } else if(activePane==='tr'){ drawCharts(); }
  else if(activePane==='al'){ drawAlarms(); }
  else if(activePane==='in'){ hiSync(); }
}

/* the 3D screen on the front of the box mirrors the HMI */
function drawScreen(){
  var c=hmiCanvas.getContext('2d'), w=hmiCanvas.width, h=hmiCanvas.height, s=m.s, k=m.kpi;
  c.fillStyle='#0b1118'; c.fillRect(0,0,w,h);
  c.fillStyle='#16212c'; c.fillRect(0,0,w,46);
  c.fillStyle='#e7eef5'; c.font='600 22px "IBM Plex Mono", monospace'; c.textBaseline='middle';
  c.fillText('HMI-101  CLEAN-ROOM RIG',16,24);
  c.fillStyle=m.on?'#3ccf7a':'#ff6b6b'; c.beginPath(); c.arc(w-150,23,8,0,7); c.fill();
  c.fillStyle='#8ca0b3'; c.font='18px "IBM Plex Mono", monospace'; c.fillText(m.on?'RUN':'STOP',w-134,24);
  c.fillText(m.season==='winter'?'WIN':'SUM',w-78,24);
  var tiles=[['ACH',f1(k.ach),'/h','#2fd6b4'],['ROOM ΔP',sgn(s.PDT101),'Pa','#3ccf7a'],['ROOM T',sgn(s.TT106),'°C','#49aeff'],
             ['ROOM RH',f0(s.MT106),'%','#49aeff'],['POWER',f1(m.pw.total),'W','#a68bff'],['SAVING',m.recovery?f0(k.red*100):'0','%','#3ccf7a']];
  tiles.forEach(function(t,i){
    var x=16+(i%3)*258, y=60+Math.floor(i/3)*110;
    c.fillStyle='#121a23'; c.fillRect(x,y,246,98);
    c.fillStyle=t[3]; c.fillRect(x,y,5,98);
    c.fillStyle='#8ca0b3'; c.font='600 17px "IBM Plex Mono", monospace'; c.fillText(t[0],x+16,y+20);
    c.fillStyle='#e7eef5'; c.font='600 40px "IBM Plex Mono", monospace'; c.fillText(t[1],x+16,y+62);
    var wv=c.measureText(t[1]).width;
    c.fillStyle='#8ca0b3'; c.font='20px "IBM Plex Mono", monospace'; c.fillText(t[2],x+16+wv+8,y+66);
  });
  // temperature chain
  var chain=[['OA',s.TT101],['CORE',s.TT109],['PRE',s.TT103],['COIL',s.TT104],['SUP',s.TT105],['ROOM',s.TT106]];
  chain.forEach(function(t,i){
    var x=16+i*128, y=292;
    var col=new THREE.Color(); tempColor(t[1],col);
    c.fillStyle='#'+col.getHexString(); c.fillRect(x,y,118,8);
    c.fillStyle='#8ca0b3'; c.font='600 16px "IBM Plex Mono", monospace'; c.fillText(t[0],x,y+28);
    c.fillStyle='#e7eef5'; c.font='600 22px "IBM Plex Mono", monospace'; c.fillText(sgn(t[1])+'°',x,y+56);
  });
  c.fillStyle=m.alarms.length?'#ff6b6b':'#3ccf7a'; c.font='600 18px "IBM Plex Mono", monospace';
  c.fillText(m.alarms.length?('ALARM '+m.alarms[0].id+' '+m.alarms[0].text).slice(0,62):'NO ACTIVE ALARMS',16,h-24);
  hmiTex.needsUpdate=true;
}

/* tags in the scene */
function updateTags(){
  var s=m.s, A=m.act, alarmIds={}; m.alarms.forEach(function(a){ alarmIds[a.id]=1; });
  var map={
    'TT-101':['TT-101 · MT-101',sgn(s.TT101)+'° '+f0(s.MT101)+'%'], 'FT-101':['FT-101 fresh',f2(s.FT101)+' m³/h'],
    'FAN-101':['FAN-101 comp.',f0(A.fa*100)+' %'], 'TT-109':['TT-109 off Cu core',sgn(s.TT109)+' °C'],
    'TT-103':['TT-103 pre-heat',sgn(s.TT103)+' °C'], 'TT-104':['TT-104 coil',sgn(s.TT104)+' °C'],
    'TT-105':['TT-105 supply',sgn(s.TT105)+'° '+f0(s.MT105)+'%'], 'TT-107':['TT-107 exhaust',sgn(s.TT107)+' °C'],
    'PDT-102':['PDT-102 HEPA',f0(s.PDT102)+' Pa'], 'PT-102':['PT-102 exhaust',kfmt(s.PT102)+' /m³'],
    'PDT-F':['PDT-103/104/105',f0(s.PDT103)+'·'+f0(s.PDT104)+'·'+f0(s.PDT105)+' Pa'], 'PDT-106':['PDT-106 fan ΔP',f0(s.PDT106)+' Pa'],
    'PDT-107':['PDT-107 duct',f0(s.PDT107)+' Pa'], 'PT-103':['PT-103 supply',kfmt(s.PT103)+' /m³'],
    'DV-101':['DV-101 diverter',A.dv>0.5?'→ bypass':'→ air pump'], 'FAN-103B':['FAN-103B bypass',f0((A.dv>0.5?A.ef:0)*100)+' %'],
    'FAN-102':['FAN-102 supply',f0(A.sf*100)+' %'], 'CMP-101':['CMP-101 R32',f0(A.cmp*100)+' %'],
    'FAN-103':['FAN-103 exhaust',f0((A.dv>0.5?0:A.ef)*100)+' %'], 'TT-108':['TT-108 exhaust',sgn(s.TT108)+' °C'],
    'FT-102':['FT-102 supply',f2(s.FT102)+' m³/h'], 'TT-106':['TT-106 · MT-106',sgn(s.TT106)+'° '+f0(s.MT106)+'%'],
    'PDT-101':['PDT-101 room',sgn(s.PDT101)+' Pa'], 'ACH':['ACH = Q ÷ V',f1(m.kpi.ach)+' /h'],
    'CT':['CT-101…103',f2(s.CT101+s.CT102+s.CT103)+' A'],
    'PT-101':['PT-101 ≥0.5 µm',kfmt(s.PT101)+' · A '+kfmt(s.PT101A)]
  };
  TAGS.forEach(function(t){
    var d=map[t.id]; if(!d) return;
    var al=(t.id==='PT-102'&&alarmIds.A06)||(t.id==='DV-101'&&A.dv>0.5)||(t.id==='PT-101'&&(alarmIds.A11||alarmIds.A12))||(t.id==='PDT-101'&&(alarmIds.A02||alarmIds.A03))||(t.id==='TT-108'&&alarmIds.A05)||(t.id==='FT-102'&&alarmIds.A01)
      ||(t.id==='PDT-F'&&(alarmIds.A15||alarmIds.A16||alarmIds.A17))||(t.id==='PDT-102'&&alarmIds.A09)||(t.id==='PDT-106'&&alarmIds.A18)||(t.id==='PT-103'&&alarmIds.A19);
    drawTag(t,d[0],d[1],al?'alarm':'');
  });
}

/* actuator visuals: fans, damper blades, coils, refrigerant, bypass */
var _q=new THREE.Quaternion(), _up=new THREE.Vector3(0,1,0);
function actuatorVisuals(){
  var A=m.act;
  if(DVBLADE) DVBLADE.rotation.z=A.dv*Math.PI/4;           // DV-101 blade: flat = to the air pump, tilted = up to the bypass
  var roles=coilRoles();
  var out={preheat:m.season==='winter'?A.cmp:0,cooling:m.season==='summer'?A.cmp:0,reheat:A.rh,
           extract:m.recovery&&A.dv<0.5?A.cmp:0};
  Object.keys(COILS).forEach(function(k){
    var mt=coilMat[k][roles[k]]; if(roles[k]==='idle') return;
    var o=Math.max(0,Math.min(1,out[k]));
    mt.emissiveIntensity=0.15+1.4*o; mt.opacity=0.45+0.4*Math.min(1,o*2);
  });
  var leds=window.__leds; if(leds){
    leds[0].visible=Math.sin(time*6)>0;
    var anyMan=Object.keys(m.loops).some(function(k){ return m.loops[k].man; });
    leds[1].visible=anyMan; leds[2].visible=m.alarms.length>0;
  }
}
var SPIN={'Supply fan':'sf','Tempered-air fan':'fa','FAN-103 exhaust fan':'efc'};

/* ============================================================= controls */
function seg(id,fn){
  var el=document.getElementById(id);
  el.addEventListener('click',function(ev){
    var b=ev.target.closest('button'); if(!b) return;
    Array.prototype.forEach.call(el.querySelectorAll('button'),function(x){ x.setAttribute('aria-pressed',String(x===b)); });
    fn(b.dataset.v);
  });
}
function clearSeg(id){ Array.prototype.forEach.call(document.querySelectorAll('#'+id+' button'),function(x){ x.setAttribute('aria-pressed','false'); }); }
seg('segSeason',function(v){ state.season=v; applySeason(); });
seg('segRec',function(v){ m.recovery=v==='on'; applySeason(); });
seg('segColor',function(v){ colorMode=v; $('keysStream').hidden=v==='temp'; $('keysTemp').hidden=v!=='temp'; refreshPathColors(m.a); colorRibbons(); colorDuctFlow(); });
/* hazard tests: a powder release at the filler (60 s), or a leaking exhaust-terminal HEPA */
$('btnRelease').addEventListener('click',function(){ m.release=60; });
$('btnLeak').addEventListener('click',function(){ m.hepaLeak=!m.hepaLeak; this.setAttribute('aria-pressed',String(m.hepaLeak)); });
/* the AHU's H13 leaks (0.5 % penetration): PT-103 at the supply-air station sees it before the clean room (A19) */
$('btnAhuLeak').addEventListener('click',function(){ m.ahuLeak=!m.ahuLeak; this.setAttribute('aria-pressed',String(m.ahuLeak)); });
/* like Model A: clean exhaust goes through the Cu core; contaminated exhaust makes PT-102 trip and DV-101 send it to the
   FAN-103B bypass (5 s), and once it is clean again DV-101 waits 60 s below the reset level before going back */
seg('segExh',function(v){
  m.exContam=v==='dirty';
  if(v==='clean'){ m.release=0; m.hepaLeak=false; $('btnLeak').setAttribute('aria-pressed','false'); }
});
function hazText(){
  var px=m.s.PT102, tr=m.P.pxTrip, rs=m.P.pxReset, out=m.loops.L3.out, dv=m.act.dv;
  var t='PT-102 '+kfmt(px)+' /m³ · ';
  if(out<0.5 && dv<0.02) t+=px>tr?'over the trip level · DV-101 to the bypass in '+Math.max(0,5-m._tripT).toFixed(0)+' s':'clean · exhaust → Cu core';
  else if(out>=0.5 && dv<0.98) t+='DV-101 moving → bypass';
  else if(out<0.5) t+='DV-101 moving → Cu core';
  else t+=px<rs?'clean again · back to the Cu core in '+Math.ceil(Math.max(0,60-m._holdT))+' s':'contaminated · exhaust → bypass · recovery off';
  return (m.release>0?'release '+Math.ceil(m.release)+' s · ':'')+t;
}
seg('segCase',function(v){ state.casing=v; applyCasing(); applyExplode(); });
seg('segBox',function(v){ applyBox(v); });
seg('segLabels',function(v){ labelMode=v; refreshLabels(); });
/* front view (the default): the camera distance and aim at which the whole box (1.0 × 0.5 × 0.5 m, feet and roof
   stack included) fits the part of the 3D view that no panel covers, and sits in its middle. Wide screens: between
   the legend (left) and the control panel (right), below the top buttons, above the bottom bar. Phones: below the legend. */
function fitFront(){
  var v=VIEWS.front, base=v.t0||(v.t0=v.t.slice()), c2=camera.clone(), pts=[], sr=stage.getBoundingClientRect();
  var W=sr.width||1, H=sr.height||1, wide=window.innerWidth>760, st=$('stage');
  function rect(el,hiddenCls){ if(!el||el.hidden||(hiddenCls&&st.classList.contains(hiddenCls))) return null; var r=el.getBoundingClientRect(); return r.width&&r.height?r:null; }
  var lg=rect(document.querySelector('.legend'),'legendHidden'), rl=wide?rect($('rail'),'railHidden'):null;
  var L=0, Rr=0, T=wide?54:8, B=wide?64:56;
  if(wide){ if(lg) L=Math.min(lg.right-sr.left, W*0.32); if(rl) Rr=Math.min(sr.right-rl.left, W*0.32); }
  else { if(lg) T=Math.min(lg.bottom-sr.top+8, H*0.5);
    var bt=[document.querySelector('.rdg'),document.querySelector('.hrbar')].map(function(e){ return rect(e); }).filter(Boolean).map(function(r){ return r.top; });
    if(bt.length) B=Math.max(B, Math.min(sr.bottom-Math.min.apply(null,bt)+6, H*0.45)); }
  var x0=-1+2*(L+8)/W, x1=1-2*(Rr+8)/W, y1=1-2*T/H, y0=-1+2*B/H;     // free band in NDC
  [-BX-1,BX+1].forEach(function(x){ [-2,BY+7].forEach(function(y){ [-BZ-1,BZ+1].forEach(function(z){ pts.push(new THREE.Vector3(x,y,z)); }); }); });
  function proj(r,tx,ty,tz){ var sp=Math.sin(v.phi), tg=new THREE.Vector3(tx,ty,tz);
    c2.position.set(tx+r*sp*Math.sin(v.theta),ty+r*Math.cos(v.phi),tz+r*sp*Math.cos(v.theta)); c2.lookAt(tg); c2.updateMatrixWorld(); c2.updateProjectionMatrix();
    var e={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,back:false};
    pts.forEach(function(p){ var q=p.clone().project(c2); if(q.z>=1) e.back=true; e.x0=Math.min(e.x0,q.x); e.x1=Math.max(e.x1,q.x); e.y0=Math.min(e.y0,q.y); e.y1=Math.max(e.y1,q.y); });
    return e; }
  var lo=30, hi=1200;
  for(var i=0;i<34;i++){ var mid=(lo+hi)/2, e=proj(mid,base[0],base[1],base[2]);
    if(!e.back && e.x1-e.x0<=(x1-x0)*0.94 && e.y1-e.y0<=(y1-y0)*0.94) hi=mid; else lo=mid; }
  var e2=proj(hi,base[0],base[1],base[2]), hH=Math.tan(20*Math.PI/180)*hi, hW=hH*c2.aspect;
  var dx=((x0+x1)/2-(e2.x0+e2.x1)/2)*hW, dy=((y0+y1)/2-(e2.y0+e2.y1)/2)*hH;   // move the aim so the box centre lands in the band centre
  v.r=hi; v.t=[base[0]-dx*Math.cos(v.theta), base[1]-dy, base[2]+dx*Math.sin(v.theta)];
}
function goView(v,instant){
  if(v==='front') fitFront();
  var d=VIEWS[v]; if(!d) return;
  camGoal.theta=d.theta; camGoal.phi=d.phi; camGoal.r=d.r; targetGoal.fromArray(d.t);
  if(instant){ cam.theta=d.theta; cam.phi=d.phi; cam.r=d.r; target.copy(targetGoal); }
}
seg('segView',function(v){ clearSeg('segZoom'); goView(v); });
seg('segZoom',function(v){ clearSeg('segView'); goView(v); });
var rngExp=$('rngExp'), rngSpd=$('rngSpd'), rngSim=$('rngSim');
rngExp.addEventListener('input',function(){ state.explode=+rngExp.value/100; setText('valExp',rngExp.value+' %'); applyExplode(); });
rngSpd.addEventListener('input',function(){ state.speed=+rngSpd.value/100; setText('valSpd',state.speed.toFixed(1)+'×'); });
rngSim.addEventListener('input',function(){ state.simSpeed=+rngSim.value; setText('valSim',state.simSpeed+'×'); });
function cb(id,fn){ $(id).addEventListener('change',function(e){ fn(e.target.checked); }); }
cb('cbAir',function(v){ airVisible=v; });
cb('cbRibbon',function(v){ ribbons.visible=v && state.explode<0.25; });
cb('cbArrows',function(v){ arrows.visible=v; });
cb('cbTags',function(v){ setReadings(v?(readMode==='off'?'on':readMode):'off'); });
/* live readings in the 3D view: Hide / Show / Large (large tags for presenting to an audience).
   The on-stage control, the R key and the "Live sensor tags" box all drive the same state. */
var readMode='off';   // live readings start hidden
function setReadings(v){
  readMode=v; $('cbTags').checked=v!=='off';
  var k=v==='big'?1.9:1;
  TAGS.forEach(function(t){ var big=t.id==='ACH'; t.sp.scale.set((big?0.15:0.105)*k,(big?0.044:0.031)*k,1); });
  scaleZoneBadges(v==='big'?1.5:1);
  Array.prototype.forEach.call(document.querySelectorAll('#segRead button'),function(x){ x.setAttribute('aria-pressed',String(x.dataset.v===v)); });
  if(v!=='off') updateTags();
}
seg('segRead',setReadings);
document.addEventListener('keydown',function(e){
  var k=(e.key||'').toLowerCase();
  if(e.ctrlKey||e.metaKey||e.altKey||(k!=='r'&&k!=='z'&&k!=='d'&&k!=='w')) return;
  var tg=e.target, tn=tg&&tg.tagName; if(tn==='INPUT'||tn==='SELECT'||tn==='TEXTAREA'||(tg&&tg.isContentEditable)) return;
  if(k==='r') setReadings({on:'big',big:'off',off:'on'}[readMode]);
  else if(k==='z') setZones(!zoneGroup.visible);
  else if(k==='w') setWiring(!wiringOn);
  else setDuctAir(!ductFlowOn);
});
/* PCB wiring harness (FR4 strips + signal pulses): hidden until shown. The on-stage Wiring control,
   the W key and the "PCB wiring" box all drive the same state. */
function setWiring(v){
  wiringOn=v; traceGroup.visible=v; $('cbPcb').checked=v;
  sigDots.obj.visible=v && $('cbSignals').checked;
  Array.prototype.forEach.call(document.querySelectorAll('#segWire button'),function(x){ x.setAttribute('aria-pressed',String((x.dataset.v==='on')===v)); });
  Array.prototype.forEach.call(document.querySelectorAll('.keyWire'),function(x){ x.hidden=!v; });   // legend: PCB signal colours
  if(labelMode!=='off') refreshLabels();
}
cb('cbPcb',setWiring);
seg('segWire',function(v){ setWiring(v==='on'); });
cb('cbSignals',function(v){ sigDots.obj.visible=v && wiringOn; });
cb('cbModule',function(v){ modUnit.visible=v; });
cb('cbAux',function(v){ aux.visible=v; });
cb('cbDoors',function(v){ state.doors=v; doors.visible=v && state.casing!=='off'; });
cb('cbRefrig',function(v){ state.refrig=v; refrig.visible=v; refDots.obj.visible=v; });
cb('cbDucts',function(v){ state.ducts=v; ducts.visible=v; rigDucts.visible=v; });
cb('cbSpin',function(v){ state.spin=v; });
cb('cbContam',function(v){ contamVisible=v; });
/* containment zones: the on-stage toggle, the Z key, the "Containment zones" box and the
   Containment screen's button all drive the same state */
function setZones(v){
  zoneGroup.visible=v; $('cbZones').checked=v;
  Array.prototype.forEach.call(document.querySelectorAll('#segZones button'),function(x){ x.setAttribute('aria-pressed',String((x.dataset.v==='on')===v)); });
  var b=$('ctZones'); if(b){ b.textContent=v?'Hide zones in 3D':'Show zones in 3D'; b.setAttribute('aria-pressed',String(v)); }
}
cb('cbZones',setZones);
seg('segZones',function(v){ setZones(v==='on'); });
/* air flow in the ducts: on-stage toggle, the D key and the "Air flow in ducts" box */
function setDuctAir(v){
  ductFlowOn=v; $('cbDuctAir').checked=v;
  Array.prototype.forEach.call(document.querySelectorAll('#segDuct button'),function(x){ x.setAttribute('aria-pressed',String((x.dataset.v==='on')===v)); });
}
cb('cbDuctAir',setDuctAir);
seg('segDuct',function(v){ setDuctAir(v==='on'); });
var btnPlay=$('btnPlay');
btnPlay.addEventListener('click',function(){
  state.playing=!state.playing;
  btnPlay.textContent=state.playing?'Pause':'Play';
  btnPlay.setAttribute('aria-pressed',String(state.playing));
});
var railToggle=$('railToggle'), rail=$('rail');
function syncRail(){
  if(window.innerWidth<=760){ rail.hidden=railToggle.getAttribute('aria-expanded')!=='true'; }
  else { rail.hidden=false; }
}
railToggle.addEventListener('click',function(){
  var open=railToggle.getAttribute('aria-expanded')==='true';
  railToggle.setAttribute('aria-expanded',String(!open));
  railToggle.textContent=!open?'Close':'Controls';
  syncRail();
});

/* ------------------------------------------------- editable design values */
var FIELDS=[
  ['inFlow','flow',false,0.5,20],['inE1','e1',false,0,90],['inTrip','pxTrip',false,10,1e6],['inReset','pxReset',false,1,1e6],
  ['inRh','rh',false,20,70],['inDp','dp',false,0,50],['inFload','fload',false,0,150],
  ['inGain','gain',false,0,40],['inGen','gen',false,0,200000],['inAmb','amb',false,0,45],['inUa','ua',false,0,20],['inVolt','volt',false,5,60],
  ['inEf','ef',false,0,1.5],['inCop','cop',false,1,8],['inHours','hours',false,100,8760],
  ['inOat','oat',true,-30,55],['inOrh','orh',true,0,100],['inRoomT','room',true,10,35],['inCoil','coil',true,4,40],['inSup','sup',true,8,40]
];
function loadFields(){
  FIELDS.forEach(function(f){ $(f[0]).value=f[2]?P[state.season][f[1]]:P[f[1]]; });
  syncTctl();
}
/* temperature control: room set point (L8 cascade resets the supply set point) or a fixed supply set point */
function syncTctl(){
  var room=P.tctl==='room';
  $('inRoomT').disabled=!room; $('inSup').disabled=room;
  $('lblSup').textContent=room?'Final supply set point °C (set by the room loop)':'Final supply set point °C';
  Array.prototype.forEach.call(document.querySelectorAll('#segTctl button'),function(b){ b.setAttribute('aria-pressed',String(b.dataset.v===P.tctl)); });
}
seg('segTctl',function(v){ P.tctl=v; syncTctl(); });
FIELDS.forEach(function(f){
  var el=$(f[0]);
  el.addEventListener('input',function(){
    var v=parseFloat(el.value); if(isNaN(v)) return;
    v=Math.max(f[3],Math.min(f[4],v));
    if(f[2]) P[state.season][f[1]]=v; else P[f[1]]=v;
  });
  el.addEventListener('blur',function(){ loadFields(); });
});
$('btnReset').addEventListener('click',function(){
  var d=RigModel.defaults();
  Object.keys(d).forEach(function(k){ if(typeof d[k]==='object') Object.assign(P[k],d[k]); else P[k]=d[k]; });
  loadFields();
});

/* ------------------------------------------ HMI tab "Inputs & set points": every input in one place.
   It edits the same model parameters as the side panel, and each follows the other. */
var HIN={
  oat:['Outdoor air temperature','°C','TT-101',function(){ return tC(m.s.TT101); }],
  orh:['Outdoor air relative humidity','%','MT-101',function(){ return f0(m.s.MT101)+' %'; }],
  room:['Clean-room temperature set point (L8)','°C','TT-106',function(){ return tC(m.s.TT106)+(P.tctl==='room'?'':' · L8 off'); }],
  coil:['Coil set point — winter: after pre-heat · summer: off the cooling coil (L4)','°C','TT-103 / TT-104',function(){ return tC(m.season==='winter'?m.s.TT103:m.s.TT104)+' · active SP '+tC(m.coilSP); }],
  sup:['Final supply-air set point (L5)','°C','TT-105',function(){ return tC(m.s.TT105)+' · active SP '+tC(m.supSP)+(P.tctl==='room'?' (set by L8)':''); }],
  flow:['Supply airflow set point (L1)','m³/h','FT-102',function(){ return f2(m.s.FT102)+' m³/h · '+f1(m.kpi.ach)+' ACH'; }],
  rh:['Clean-room RH limit (L6 dehumidifies above it in summer; no humidifier)','%','MT-106',function(){ return f1(m.s.MT106)+' %'+(m.season==='winter'?' · not controlled in winter':''); }],
  fload:['Filter loading: AHU filters + terminal HEPAs (0 clean … 100 final ΔP)','%','PDT-102 … 107',function(){ return 'FAN-102 '+f0(m.act.sf*100)+' % · '+f0(m.s.PDT106)+' Pa · '+f1(m.pw.sf)+' W'; }],
  dp:['Clean-room pressure set point (L7)','Pa','PDT-101',function(){ return sgn(m.s.PDT101)+' Pa'; }],
  e1:['Cu plate core effectiveness','%','HX-101',function(){ return m.recovery&&m.act.dv<0.5?f1(m.pw.Qrec)+' W moved':'no exhaust on the core'; }],
  pxTrip:['PT-102 trip level, particles ≥0.5 µm (L3)','/m³','PT-102',function(){ return kfmt(m.s.PT102)+' /m³'; }],
  pxReset:['PT-102 reset level (60 s below it)','/m³','DV-101',function(){ return m.act.dv>0.5?'exhaust → bypass':'exhaust → Cu core'; }],
  gain:['Room heat gain (operator, lights, equipment)','W','',null],
  gen:['Particles shed in the room, ≥0.5 µm','/min','PT-101',function(){ return kfmt(m.s.PT101)+' /m³ in the room'; }],
  amb:['Lab air around the box','°C','',null],
  ua:['Box envelope UA','W/K','',null],
  volt:['DC bus voltage','V','VT-101',function(){ return f1(m.s.VT101)+' V'; }],
  ef:['Grid emission factor','kg CO₂/kWh','',function(){ return f1(m.kpi.co2h)+' g CO₂/h now'; }],
  cop:['Baseline chiller COP (twin without recovery)','–','',null],
  hours:['Operating hours per year','h/yr','',function(){ return f0(m.kpi.annualKWh)+' kWh/yr'; }]
};
var FMAP={}; FIELDS.forEach(function(f){ FMAP[f[1]]=f; });
function rv(v){ return Math.abs(v)>=1e4?grp(v,0):String(v); }
function hiInput(k,s){ var f=FMAP[k];
  return '<input type="number" id="hi-'+k+(s?'-'+s:'')+'" data-k="'+k+'"'+(s?' data-s="'+s+'"':'')+' min="'+f[3]+'" max="'+f[4]+'" step="'+($(f[0]).getAttribute('step')||'any')+'" aria-label="'+esc(HIN[k][0]+(s?' ('+s+')':''))+'">'; }
function hiMirror(id){ return '<div class="seg" data-mirror="'+id+'">'+Array.prototype.map.call($(id).querySelectorAll('button'),function(b){
  return '<button type="button" data-v="'+b.dataset.v+'" aria-pressed="false">'+esc(b.textContent)+'</button>'; }).join('')+'</div>'; }
function hiRow(l,h){ return '<div class="hrow"><span class="hl">'+l+'</span><div class="hc">'+h+'</div></div>'; }
function hiTable(keys){ return '<table class="sens hin-t"><thead><tr><th>Input / set point</th><th>Tag</th><th>Value</th><th>Unit</th><th>Range</th><th>Live now</th></tr></thead><tbody>'+
  keys.map(function(k){ var f=FMAP[k]; return '<tr><td>'+esc(HIN[k][0])+'</td><td class="tg">'+HIN[k][2]+'</td><td>'+hiInput(k)+'</td><td>'+HIN[k][1]+'</td><td class="rg">'+rv(f[3])+' … '+rv(f[4])+'</td><td class="v" id="hiNow-'+k+'"></td></tr>'; }).join('')+'</tbody></table>'; }
var SEAS=['oat','orh','room','coil','sup'], AIRK=['flow','rh','dp','fload','e1','pxTrip','pxReset','gain','gen'], BOXK=['amb','ua','volt','ef','cop','hours'];
$('pane-in').innerHTML='<div class="hin">'+
  '<div class="hin-bar"><button class="hbtn" id="hiCopy" type="button">Copy all inputs (paste into Excel / Word)</button>'+
  '<button class="hbtn" id="hiCsv" type="button">Inputs → CSV</button><button class="hbtn" id="hiReset" type="button">Reset to design values</button>'+
  '<span class="note">Changes apply at once and also show in the side panel. A value outside its range is limited to the range.</span></div>'+
  '<div class="hin-grid">'+
  '<section class="card"><h4>Operating mode</h4>'+
    hiRow('System','<button class="hbtn" id="hiRun" type="button"></button>')+
    hiRow('Simulation','<button class="hbtn" id="hiPlay" type="button"></button><input type="range" id="hiSim" min="1" max="120" step="1" aria-label="Simulation speed"><b id="hiSimV"></b>')+
    hiRow('Season',hiMirror('segSeason'))+hiRow('Heat recovery',hiMirror('segRec'))+
    hiRow('Temperature control',hiMirror('segTctl'))+hiRow('Exhaust (PT-102 → DV-101)',hiMirror('segExh'))+
    hiRow('Hazard tests','<button class="hbtn" id="hiRelease" type="button">Powder release at the filler (60 s)</button><button class="hbtn" id="hiLeak" type="button" aria-pressed="false">Exhaust HEPA leak</button><button class="hbtn" id="hiAhuLeak" type="button" aria-pressed="false">AHU HEPA leak</button>')+
    '<div class="st" id="hiHaz"></div></section>'+
  '<section class="card"><h4>Temperatures and outdoor air · per season</h4><table class="sens hin-t hin-s"><thead><tr><th>Input / set point</th><th>Tag</th><th class="cw">Winter</th><th class="cs">Summer</th><th>Unit</th><th>Range</th><th>Live now (running season)</th></tr></thead><tbody>'+
    SEAS.map(function(k){ var f=FMAP[k]; return '<tr><td>'+esc(HIN[k][0])+'</td><td class="tg">'+HIN[k][2]+'</td><td class="cw">'+hiInput(k,'winter')+'</td><td class="cs">'+hiInput(k,'summer')+'</td><td>'+HIN[k][1]+'</td><td class="rg">'+rv(f[3])+' … '+rv(f[4])+'</td><td class="v" id="hiNow-'+k+'"></td></tr>'; }).join('')+
    '</tbody></table><p class="note" id="hiTnote"></p></section>'+
  '<section class="card"><h4>Air, clean room and containment</h4>'+hiTable(AIRK)+'</section>'+
  '<section class="card"><h4>Box, energy and CO₂</h4>'+hiTable(BOXK)+'</section>'+
  '</div></div>';
function setIfIdle(el,v){ if(el && document.activeElement!==el && String(el.value)!==String(v)) el.value=v; }
function hiSync(){
  if(!$('hi-flow')) return;
  FIELDS.forEach(function(f){
    setIfIdle($(f[0]),f[2]?P[state.season][f[1]]:P[f[1]]);
    if(f[2]){ setIfIdle($('hi-'+f[1]+'-winter'),P.winter[f[1]]); setIfIdle($('hi-'+f[1]+'-summer'),P.summer[f[1]]); }
    else setIfIdle($('hi-'+f[1]),P[f[1]]);
  });
  var room=P.tctl==='room';
  ['winter','summer'].forEach(function(s){ $('hi-room-'+s).disabled=!room; $('hi-sup-'+s).disabled=room; });
  setText('hiTnote',room?'Room set point mode: L8 moves the supply set point to hold the room temperature; the fixed supply set point is not used.':
    'Fixed supply mode: L5 holds the supply air at the supply set point; the room temperature follows from the room heat gain.');
  Array.prototype.forEach.call(document.querySelectorAll('#pane-in [data-mirror]'),function(mr){
    var src=$(mr.dataset.mirror);
    Array.prototype.forEach.call(mr.querySelectorAll('button'),function(b){
      var sb=src.querySelector('button[data-v="'+b.dataset.v+'"]'), on=sb?sb.getAttribute('aria-pressed'):'false';
      if(b.getAttribute('aria-pressed')!==on) b.setAttribute('aria-pressed',on); });
  });
  $('pane-in').setAttribute('data-season',state.season);
  setText('hiRun',m.on?'Running · stop system':'Stopped · start system'); setText('hiPlay',state.playing?'Pause':'Play');
  setIfIdle($('hiSim'),state.simSpeed); setText('hiSimV',state.simSpeed+'× real time');
  $('hiLeak').setAttribute('aria-pressed',String(!!m.hepaLeak)); $('hiAhuLeak').setAttribute('aria-pressed',String(!!m.ahuLeak)); setText('hiHaz',hazText());
  Object.keys(HIN).forEach(function(k){ var fn=HIN[k][3]; setText('hiNow-'+k,fn?fn():'—'); });
}
var _loadFields=loadFields;
loadFields=function(){ _loadFields(); hiSync(); };
$('pane-in').addEventListener('click',function(e){
  var b=e.target.closest('button'); if(!b) return;
  var mr=b.closest('[data-mirror]');
  if(mr){ var t=$(mr.dataset.mirror).querySelector('button[data-v="'+b.dataset.v+'"]'); if(t) t.click(); }
  else if(b.id==='hiRun') $('btnRun').click();
  else if(b.id==='hiPlay') $('btnPlay').click();
  else if(b.id==='hiRelease') $('btnRelease').click();
  else if(b.id==='hiLeak') $('btnLeak').click();
  else if(b.id==='hiAhuLeak') $('btnAhuLeak').click();
  else if(b.id==='hiReset') $('btnReset').click();
  else if(b.id==='hiCopy') copyRows(inputRows());
  else if(b.id==='hiCsv') saveBlob('cleanroom-rig-inputs-'+stamp()+'.csv',new Blob(['﻿'+inputRows().map(function(r){ return r.map(csvCell).join(','); }).join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
  hiSync();
});
$('pane-in').addEventListener('input',function(e){
  var el=e.target;
  if(el.id==='hiSim'){ var rs=$('rngSim'); rs.value=el.value; rs.dispatchEvent(new Event('input')); setText('hiSimV',state.simSpeed+'× real time'); return; }
  var k=el.dataset&&el.dataset.k; if(!k) return;
  var f=FMAP[k], v=parseFloat(el.value); if(isNaN(v)) return;
  v=Math.max(f[3],Math.min(f[4],v));
  if(f[2]) P[el.dataset.s][k]=v; else P[k]=v;
  hiSync();
});
$('pane-in').addEventListener('focusout',function(){ setTimeout(hiSync,0); });
FIELDS.forEach(function(f){ $(f[0]).addEventListener('input',function(){ hiSync(); }); });
function inputRows(){
  var r=[['Input / set point','Tag','Winter','Summer','Value','Unit','Live now']];
  r.push(['Simulated time','','','',hms(m.t)+' ('+r2(m.t)+' s)','',''],['System','','','',m.on?'running':'stopped','',''],
    ['Season running','','','',state.season,'',''],['Heat recovery','','','',m.recovery?'on':'baseline test','',''],
    ['Temperature control','','','',P.tctl==='room'?'room set point (L8 cascade)':'fixed supply set point','',''],
    ['Exhaust scenario','PT-102 / DV-101','','',m.exContam?'contaminated':'clean','',m.act.dv>0.5?'exhaust → bypass':'exhaust → Cu core']);
  SEAS.forEach(function(k){ r.push([HIN[k][0],HIN[k][2],P.winter[k],P.summer[k],'',HIN[k][1],HIN[k][3]?HIN[k][3]():'']); });
  AIRK.concat(BOXK).forEach(function(k){ r.push([HIN[k][0],HIN[k][2],'','',P[k],HIN[k][1],HIN[k][3]?HIN[k][3]():'']); });
  return r;
}

/* ------------------------------------------- capture: copy the values of a screen, save it as PNG, full screen */
var TABNAME={ov:'Overview',in:'Inputs & set points',sn:'Sensors',lp:'Control loops',en:'Energy & CO₂',ct:'Containment',ts:'Pre-count tests',tr:'Trends',al:'Alarms',dl:'Data log'};
function txt(el){ return el?el.textContent.replace(/\s+/g,' ').trim():''; }
function paneRows(p){
  var el=$('pane-'+p), r=[];
  if(p==='in') return inputRows();
  if(p==='ov'||p==='dl'){
    r.push(['KPI','Value','Detail']);
    Array.prototype.forEach.call(document.querySelectorAll('#kbar .kp'),function(k){ r.push([txt(k.querySelector('.n')),txt(k.querySelector('.v')),txt(k.querySelector('.d'))]); });
    r.push([]); r.push(['Reading (data-log column)','Value','']);
    LOGCOLS.forEach(function(c){ r.push([c[0],String(c[1]()),'']); });
    if(p==='dl') r.unshift(['Data log',txt($('dlStat')),'']);
    return r;
  }
  if(p==='tr'){ var sl=trendSlice(); r.push(['Graph','Series','Value at '+(sl?tLbl(sl.x1,1):'—'),'Unit']);
    if(sl) CHARTS.forEach(function(c){ c.ser.forEach(function(s){ var v=sl.d[sl.i1][s[0]]; r.push([c.title,s[1],fin(v)?grp(v,c.dec):'—',c.unit]); }); });
    return r; }
  if(p==='lp'){ r.push(['Loop','PV','SP','OUT','Mode','Tuning / logic']);
    LOOPS.forEach(function(l){ var L=m.loops[l.k]; r.push([l.k+' · '+L.name,txt($('lp-pv-'+l.k)),txt($('lp-sp-'+l.k)),txt($('lp-out-'+l.k)),L.man?'manual':'auto',l.meta||('PI Kp '+L.kp+' Ti '+L.ti+' s')]); });
    return r; }
  if(p==='en'){ r.push(['Section','Item','Value']);
    Array.prototype.forEach.call(el.querySelectorAll('.card'),function(c){ var h=txt(c.querySelector('h4'));
      Array.prototype.forEach.call(c.querySelectorAll('.kv'),function(k){ r.push([h,txt(k.querySelector('span')),txt(k.querySelector('b'))]); });
      Array.prototype.forEach.call(c.querySelectorAll('.cmp .r'),function(k){ r.push([h,txt(k.firstElementChild),txt(k.querySelector('b'))]); });
      var big=c.querySelector('.big'); if(big) r.push([h,'',txt(big)]); });
    return r; }
  if(p==='ct'){ r.push(['Item','Value','Detail']);
    Array.prototype.forEach.call(el.querySelectorAll('.ck'),function(k){ r.push([txt(k.querySelector('.n')),txt(k.querySelector('.v')),txt(k.querySelector('.d'))]); });
    Array.prototype.forEach.call(el.querySelectorAll('.cbar'),function(k){ r.push([txt(k.querySelector('h5')),txt(k.querySelector('b')),txt(k.querySelector('.stt'))]); });
    Array.prototype.forEach.call(el.querySelectorAll('table tr'),function(tr){ r.push(Array.prototype.map.call(tr.children,txt)); });
    return r; }
  if(p==='ts'){ Array.prototype.forEach.call(el.querySelectorAll('table tr'),function(tr){ r.push(Array.prototype.map.call(tr.children,txt)); }); return r; }
  if(p==='al'){ r.push(['','State','Alarm','Text','Severity']);
    Array.prototype.forEach.call(el.querySelectorAll('.arow'),function(a){ r.push(Array.prototype.map.call(a.children,txt)); }); return r; }
  Array.prototype.forEach.call(el.querySelectorAll('table tr'),function(tr){ var c=Array.prototype.map.call(tr.children,txt); if(c[c.length-1]==='in'||c[c.length-1]==='out'||c[c.length-1]==='calc'||c[c.length-1]==='') c.pop(); r.push(c); });
  return r;
}
function runInfo(){ return [['Clean-room heat-recovery rig · HMI-101 · '+TABNAME[activePane]],['Simulated time '+hms(m.t)+' ('+r2(m.t)+' s) · '+txt($('pMode'))+' · '+(P.tctl==='room'?'room set point '+P[m.season].room+' °C':'fixed supply set point '+P[m.season].sup+' °C')],['Exported '+new Date().toLocaleString()],[]]; }
function hmiToast(t){ var el=$('hmiToast'); el.textContent=t; el.hidden=false; clearTimeout(el._t); el._t=setTimeout(function(){ el.hidden=true; },2200); }
function copyRows(rows){
  var t=rows.map(function(r){ return r.map(function(c){ return String(c==null?'':c).replace(/[\t\n]/g,' '); }).join('\t'); }).join('\n');
  function done(ok){ hmiToast(ok?'Copied '+rows.length+' rows · paste into Excel or Word':'Copy blocked by the browser — use the CSV or PNG buttons'); }
  function fallback(){ var ta=document.createElement('textarea'); ta.value=t; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select();
    var ok=false; try{ ok=document.execCommand('copy'); }catch(e){} ta.remove(); done(ok); }
  if(navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function(){ done(true); },fallback); else fallback();
}
/* a table of values as a PNG (white, printable) */
function tablePng(rows,name){
  var cv=document.createElement('canvas'), g=cv.getContext('2d'), fs=14, lh=19, padX=10, maxCol=440, k=2;
  g.font=fs+'px Arial, Helvetica, sans-serif';
  var nc=0; rows.forEach(function(r){ nc=Math.max(nc,r.length); });
  function wrap(s,w){ s=String(s==null?'':s); if(g.measureText(s).width<=w) return [s]; var words=s.split(' '), out=[], line='';
    words.forEach(function(wd){ var tr=line?line+' '+wd:wd; if(g.measureText(tr).width>w&&line){ out.push(line); line=wd; } else line=tr; }); if(line) out.push(line); return out; }
  var cw=[]; for(var c=0;c<nc;c++){ var w=40; rows.forEach(function(r){ if(r.length>1&&r[c]!=null) w=Math.max(w,Math.min(maxCol,g.measureText(String(r[c])).width)); }); cw.push(w+2*padX); }
  var W=Math.max(700,cw.reduce(function(a,b){ return a+b; },0)+40), lay=[], y=20;
  rows.forEach(function(r,i){
    if(r.length<=1){ lay.push({y:y,title:r[0]||'',h:r[0]?(i===0?34:24):10}); y+=r[0]?(i===0?34:24):10; return; }
    var cells=r.map(function(v,j){ return wrap(v,cw[j]-2*padX); }), n=1; cells.forEach(function(x){ n=Math.max(n,x.length); });
    lay.push({y:y,cells:cells,h:n*lh+8}); y+=n*lh+8; });
  var H=y+20; cv.width=W*k; cv.height=H*k; g.scale(k,k);
  g.fillStyle='#fff'; g.fillRect(0,0,W,H); g.textBaseline='top';
  var firstTable=true;
  lay.forEach(function(L,i){
    if(L.title!==undefined){ g.fillStyle=i===0?'#121c26':'#4a5866'; g.font=(i===0?'bold 20px':'14px')+' Arial, Helvetica, sans-serif'; g.fillText(L.title,20,L.y+4); return; }
    var head=i>0 && lay[i-1].title!==undefined;
    if(head){ g.fillStyle='#e9eef3'; g.fillRect(20,L.y,W-40,L.h); } else if(i%2){ g.fillStyle='#f6f8fa'; g.fillRect(20,L.y,W-40,L.h); }
    g.strokeStyle='#d5dde5'; g.beginPath(); g.moveTo(20,L.y+L.h+0.5); g.lineTo(W-20,L.y+L.h+0.5); g.stroke();
    var x=20; L.cells.forEach(function(lines,j){ g.fillStyle='#121c26'; g.font=(head?'bold ':'')+fs+'px Arial, Helvetica, sans-serif';
      lines.forEach(function(s,q){ g.fillText(s,x+padX,L.y+4+q*lh); }); x+=cw[j]; });
  });
  cv.toBlob(function(b){ saveBlob(name,b); },'image/png');
}
/* the Overview mimic (an SVG) with its colours inlined, on the panel colour */
function mimicPng(name){
  var src=document.querySelector('#pane-ov svg.mimic'); if(!src) return;
  var cl=src.cloneNode(true), a=src.querySelectorAll('*'), b=cl.querySelectorAll('*');
  var props=['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity','font-family','font-size','font-weight','letter-spacing','text-anchor','dominant-baseline','text-transform','visibility','display'];
  for(var i=0;i<a.length;i++){ var cs=getComputedStyle(a[i]), st=''; props.forEach(function(p){ st+=p+':'+cs.getPropertyValue(p)+';'; }); b[i].setAttribute('style',st); b[i].removeAttribute('class');
    // the web fonts are not available inside an exported image: keep every label exactly as wide as on screen
    if(a[i].tagName==='text' && a[i].getComputedTextLength && a[i].textContent.trim()){ var tl=a[i].getComputedTextLength(); if(tl>0){ b[i].setAttribute('textLength',tl.toFixed(1)); b[i].setAttribute('lengthAdjust','spacingAndGlyphs'); } } }
  var vb=src.viewBox.baseVal, W=vb.width, H=vb.height+56, bg=getComputedStyle(document.body).getPropertyValue('--panel-solid')||'#fff', ink=getComputedStyle(document.body).getPropertyValue('--ink')||'#000';
  cl.setAttribute('x','0'); cl.setAttribute('y','50'); cl.setAttribute('width',W); cl.setAttribute('height',vb.height);
  var s='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><rect width="'+W+'" height="'+H+'" fill="'+bg+'"/>'+
    '<text x="12" y="22" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="bold" fill="'+ink+'">HMI-101 overview · '+esc(txt($('pMode')))+' · t = '+hms(m.t)+'</text>'+
    '<text x="12" y="42" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="'+ink+'" opacity=".7">exported '+esc(new Date().toLocaleString())+'</text>'+
    new XMLSerializer().serializeToString(cl)+'</svg>';
  svgToPng(s,W,H,2,name);
}
$('btnCopy').addEventListener('click',function(){ copyRows(runInfo().concat(paneRows(activePane))); });
$('btnPng').addEventListener('click',function(){
  var nm='cleanroom-rig-'+activePane+'-'+stamp()+'.png';
  if(activePane==='tr'){ var sl=trendSlice(); if(sl) chartPng(CHARTS,sl,'cleanroom-rig-graphs'); else hmiToast('No graph data yet'); }
  else if(activePane==='ov') mimicPng(nm);
  else tablePng(runInfo().concat(paneRows(activePane)),nm);
  hmiToast('Saving a PNG of '+TABNAME[activePane]);
});
function setHmiMax(on){
  if(on){ setHmiOpen(true); }
  hmiEl.classList.toggle('max',on); $('btnMax').setAttribute('aria-pressed',String(on)); $('btnMax').textContent=on?'Exit full screen':'Full screen';
  TRW._drawn=false; setTimeout(function(){ resize(); updateHMI(true); },40);
}
$('btnMax').addEventListener('click',function(){ setHmiMax(!hmiEl.classList.contains('max')); });
document.addEventListener('keydown',function(e){ if(e.key==='Escape' && hmiEl.classList.contains('max')) setHmiMax(false); });
window.addEventListener('resize',function(){ TRW._drawn=false; });

/* --------------------------------------------------------- orbit input */
var drag=null,pinch=null,down=null;
var ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
var camTouched=false;   // until the viewer moves the camera, the default view keeps fitting the screen
canvas.addEventListener('pointerdown',function(e){
  camTouched=true;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===2}; down={x:e.clientX,y:e.clientY};
});
canvas.addEventListener('pointermove',function(e){
  if(drag){
    var dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.x=e.clientX; drag.y=e.clientY;
    if(drag.pan){
      var right=new THREE.Vector3().setFromMatrixColumn(camera.matrix,0);
      var up=new THREE.Vector3().setFromMatrixColumn(camera.matrix,1);
      var k=cam.r*0.0016;
      target.addScaledVector(right,-dx*k); target.addScaledVector(up,dy*k); targetGoal.copy(target);
    } else {
      camGoal.theta-=dx*0.006;
      camGoal.phi=Math.max(0.08,Math.min(Math.PI-0.08,camGoal.phi-dy*0.006));
    }
    return;
  }
  var r=canvas.getBoundingClientRect();
  ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  ray.setFromCamera(ndc,camera);
  canvas.style.cursor=ray.intersectObject(hmiScreenMesh).length?'pointer':'';
});
canvas.addEventListener('pointerup',function(e){
  if(down && Math.abs(e.clientX-down.x)+Math.abs(e.clientY-down.y)<5){
    var r=canvas.getBoundingClientRect();
    ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    ray.setFromCamera(ndc,camera);
    if(ray.intersectObject(hmiScreenMesh).length){ setHmiOpen(true); $('hmiTabs').querySelector('[data-p="ov"]').click(); }
  }
  drag=null; down=null;
});
['pointercancel','pointerleave'].forEach(function(ev){ canvas.addEventListener(ev,function(){ drag=null; }); });
canvas.addEventListener('contextmenu',function(e){ e.preventDefault(); });
canvas.addEventListener('wheel',function(e){
  e.preventDefault(); camTouched=true;
  camGoal.r=Math.max(14,Math.min(320,camGoal.r*(1+Math.sign(e.deltaY)*0.09)));
},{passive:false});
canvas.addEventListener('touchstart',function(e){
  if(e.touches.length===2){
    pinch=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY); drag=null;
  }
},{passive:true});
canvas.addEventListener('touchmove',function(e){
  if(e.touches.length===2&&pinch){
    var d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
    camGoal.r=Math.max(14,Math.min(320,camGoal.r*(pinch/d))); pinch=d;
  }
},{passive:true});
canvas.addEventListener('touchend',function(){ pinch=null; });

function resize(){
  var w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h) return;
  renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix();
  if(!camTouched && $('segView').querySelector('[data-v="front"]').getAttribute('aria-pressed')==='true') goView('front',true);
  syncRail();
}
window.addEventListener('resize',resize);

/* ---------------------------------------------------------------- theme */
function retheme(){
  readTokens(); tuneLights();
  scene.background=T.scene.clone();
  floorGrid.material.color.copy(T.floor);
  M.panel.color=T.metal.clone(); M.frame.color=T.metalDark.clone();
  M.inner.color=T.metal.clone(); M.base.color=T.metalDark.clone();
  M.duct.color=T.metal.clone(); M.refrig.color=T.refrig.clone();
  MR.acrylic.color=T.acrylic.clone(); MR.acrylicEdge.color=T.acrylic.clone(); MR.pvc.color=T.metal.clone();
  MR.pcb.color=T.pcb.clone(); MR.copper.color=T.copper.clone();
  refDots.mat.color=T.refrig.clone(); leaderMat.color=T.metalDark.clone();
  buildRibbons(); buildArrows(); dvPink=null; contamRoute(m.act.dv>0.5);   // rebuilt ribbons get the current route colours
  ribbons.visible=$('cbRibbon').checked && state.explode<0.25;
  arrows.visible=$('cbArrows').checked;
  TAGS.forEach(function(t){ t.last=''; });
  refreshLabels(); buildZones();
}
if(window.matchMedia){
  var mq=window.matchMedia('(prefers-color-scheme:dark)');
  if(mq.addEventListener) mq.addEventListener('change',retheme);
}
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});


/* ------------------------------------------------------------- data log: CSV for the thesis */
var LOG={on:false,every:10,last:-1e9,rows:[],max:200000,dur:0,t0:0};
function r2(v){ return v==null||isNaN(v)?'':Math.round(v*100)/100; }
var LOGCOLS=[
  ['time_s',function(){return r2(m.t);}],['season',function(){return m.season;}],['heat_recovery',function(){return m.recovery?'on':'baseline';}],
  ['temp_control',function(){return P.tctl;}],['exhaust_route',function(){return m.act.dv>0.5?'bypass':'Cu core';}],
  ['outdoor_T_C',function(){return r2(m.s.TT101);}],['outdoor_RH_pct',function(){return r2(m.s.MT101);}],['fresh_air_m3h',function(){return r2(m.s.FT101);}],
  ['fresh_off_Cu_core_T_C',function(){return r2(m.s.TT109);}],['after_preheat_T_C',function(){return r2(m.s.TT103);}],['after_cooling_coil_T_C',function(){return r2(m.s.TT104);}],
  ['coil_SP_C',function(){return r2(m.coilSP);}],['supply_T_C',function(){return r2(m.s.TT105);}],['supply_SP_C',function(){return r2(m.supSP);}],
  ['supply_RH_pct',function(){return r2(m.s.MT105);}],['supply_airflow_m3h',function(){return r2(m.s.FT102);}],['supply_airflow_SP_m3h',function(){return r2(P.flow);}],
  ['room_T_C',function(){return r2(m.s.TT106);}],['room_SP_C',function(){return P.tctl==='room'?r2(P[m.season].room):'';}],['room_RH_pct',function(){return r2(m.s.MT106);}],
  ['room_RH_SP_pct',function(){return r2(P.rh);}],['room_pressure_Pa',function(){return r2(m.s.PDT101);}],['room_pressure_SP_Pa',function(){return r2(P.dp);}],['HEPA_dP_Pa',function(){return r2(m.s.PDT102);}],
  ['PDT103_prefilter_dP_Pa',function(){return r2(m.s.PDT103);}],['PDT104_panel_filter_dP_Pa',function(){return r2(m.s.PDT104);}],
  ['PDT105_bag_filter_dP_Pa',function(){return r2(m.s.PDT105);}],['PDT106_supply_fan_dP_Pa',function(){return r2(m.s.PDT106);}],
  ['PDT107_supply_duct_P_Pa',function(){return r2(m.s.PDT107);}],['filter_loading_pct',function(){return r2(P.fload);}],
  ['exhaust_in_T_C',function(){return r2(m.s.TT107);}],['exhaust_out_T_C',function(){return r2(m.s.TT108);}],['exhaust_airflow_m3h',function(){return r2(m.a.Qex);}],
  ['Cu_core_heat_W',function(){return r2(m.pw.Qrec);}],['room_particles_per_m3',function(){return Math.round(m.s.PT101||0);}],['fill_point_particles_per_m3',function(){return Math.round(m.s.PT101A||0);}],
  ['PT102_exhaust_particles_per_m3',function(){return Math.round(m.s.PT102||0);}],['PT102_trip_per_m3',function(){return r2(P.pxTrip);}],['PT102_reset_per_m3',function(){return r2(P.pxReset);}],['PT103_supply_particles_per_m3',function(){return Math.round(m.s.PT103||0);}],['ACH_per_h',function(){return r2(m.kpi.ach);}],
  ['supply_fan_pct',function(){return r2(m.act.sf*100);}],['fresh_fan_pct',function(){return r2(m.act.fa*100);}],['exhaust_fan_pct',function(){return r2(m.act.ef*100);}],
  ['DV101_pct',function(){return r2(m.act.dv*100);}],['compressor_pct',function(){return r2(m.act.cmp*100);}],['reheat_pct',function(){return r2(m.act.rh*100);}],
  ['air_pump_COP',function(){return m.act.cmp>0.01?r2(m.pw.cop):'';}],['power_W',function(){return r2(m.pw.total);}],['baseline_power_W',function(){return r2(m.pw.base);}],
  ['saving_pct',function(){return r2(m.kpi.red*100);}],['CO2_g_per_h',function(){return r2(m.kpi.co2h);}],['CO2_baseline_g_per_h',function(){return r2(m.kpi.co2hBase);}],
  ['energy_Wh',function(){return r2(m.E.act);}],['baseline_energy_Wh',function(){return r2(m.E.base);}],
  ['alarms',function(){return m.alarms.map(function(a){return a.id||a[0];}).join(' ');}]
];
function logTick(){
  if(!LOG.on) return;
  if(LOG.dur>0 && m.t-LOG.t0>=LOG.dur-1e-6){ setLog(false); return; }        // the chosen logging duration has passed
  if(m.t-LOG.last<LOG.every-1e-6) return;
  LOG.last=m.t; LOG.rows.push(LOGCOLS.map(function(c){ return c[1](); }));
  if(LOG.rows.length>=LOG.max) setLog(false);
}
function csvCell(v){ v=String(v); return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }
function download(name,text){
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})); a.download=name;
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500);
}
function stamp(){ var d=new Date(); function p(x){return (x<10?'0':'')+x;} return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes()); }
function logEvery(){ var v=parseFloat($('dlEvery').value); return isFinite(v)?Math.max(0.1,Math.min(3600,v)):10; }
function logDur(){ var v=parseFloat($('dlDur').value); return isFinite(v)&&v>0?Math.min(1e6,v)*60:0; }
function setLog(on){
  LOG.on=on; if(on){ LOG.every=logEvery(); LOG.dur=logDur(); LOG.t0=m.t; LOG.last=-1e9; }
  $('dlStart').textContent=on?'Stop logging':'Start logging'; $('dlStart').setAttribute('aria-pressed',String(on));
}
function inputsCsv(){
  var rows=[['parameter','value']];
  rows.push(['season',m.season],['heat_recovery',m.recovery?'on':'baseline'],['temp_control',P.tctl],['exhaust_scenario',m.exContam?'contaminated':'clean'],['simulated_time_s',r2(m.t)]);
  Object.keys(P).forEach(function(k){ var v=P[k]; if(v&&typeof v==='object') Object.keys(v).forEach(function(j){ rows.push([k+'.'+j,v[j]]); }); else rows.push([k,v]); });
  return rows;
}
/* ------------------------------------------------------- PDF reports: data log and snapshot */
/* label, unit and group of every data-log column (used by the PDF reports) */
var LOGMETA={
  time_s:['Simulated time','s','mode'],season:['Season','','mode'],heat_recovery:['Heat recovery','','mode'],temp_control:['Temperature control','','mode'],
  exhaust_route:['Exhaust route (DV-101)','','mode'],alarms:['Active alarms','','mode'],
  outdoor_T_C:['TT-101 outdoor air','°C','t'],fresh_off_Cu_core_T_C:['TT-109 fresh air off the Cu core','°C','t'],after_preheat_T_C:['TT-103 after pre-heat','°C','t'],
  after_cooling_coil_T_C:['TT-104 off the cooling coil','°C','t'],coil_SP_C:['Coil set point (active)','°C','t'],supply_T_C:['TT-105 supply air','°C','t'],
  supply_SP_C:['Supply set point (active)','°C','t'],room_T_C:['TT-106 clean room','°C','t'],room_SP_C:['Room set point','°C','t'],
  exhaust_in_T_C:['TT-107 exhaust in','°C','t'],exhaust_out_T_C:['TT-108 exhaust after the air-pump coil','°C','t'],
  outdoor_RH_pct:['MT-101 outdoor RH','%','a'],supply_RH_pct:['MT-105 supply RH','%','a'],room_RH_pct:['MT-106 room RH','%','a'],room_RH_SP_pct:['Room RH limit (L6, summer)','%','a'],
  PDT103_prefilter_dP_Pa:['PDT-103 AHU pre-filter ΔP','Pa','a'],PDT104_panel_filter_dP_Pa:['PDT-104 AHU panel filter ΔP','Pa','a'],
  PDT105_bag_filter_dP_Pa:['PDT-105 AHU bag filter ΔP','Pa','a'],PDT106_supply_fan_dP_Pa:['PDT-106 supply fan pressure rise','Pa','a'],
  PDT107_supply_duct_P_Pa:['PDT-107 supply duct before the clean room','Pa','a'],filter_loading_pct:['Filter loading (input)','%','a'],
  PT103_supply_particles_per_m3:['PT-103 supply air after the AHU HEPA ≥0.5 µm','/m³','c'],
  fresh_air_m3h:['FT-101 fresh air','m³/h','a'],supply_airflow_m3h:['FT-102 supply air','m³/h','a'],supply_airflow_SP_m3h:['Supply airflow set point','m³/h','a'],
  exhaust_airflow_m3h:['Exhaust airflow','m³/h','a'],ACH_per_h:['Air changes per hour','1/h','a'],room_pressure_Pa:['PDT-101 room pressure','Pa','a'],
  room_pressure_SP_Pa:['Room pressure set point','Pa','a'],HEPA_dP_Pa:['PDT-102 HEPA ΔP','Pa','a'],
  room_particles_per_m3:['PT-101 room particles ≥0.5 µm','/m³','c'],fill_point_particles_per_m3:['PT-101 fill-point particles ≥0.5 µm','/m³','c'],
  PT102_exhaust_particles_per_m3:['PT-102 exhaust particles ≥0.5 µm','/m³','c'],PT102_trip_per_m3:['PT-102 trip level','/m³','c'],PT102_reset_per_m3:['PT-102 reset level','/m³','c'],
  DV101_pct:['DV-101 position (100 = bypass)','%','c'],
  supply_fan_pct:['FAN-102 supply fan','%','u'],fresh_fan_pct:['FAN-101 fresh-air fan','%','u'],exhaust_fan_pct:['FAN-103 exhaust fan','%','u'],
  compressor_pct:['CMP-101 air-pump compressor','%','u'],reheat_pct:['HTR-101 reheat','%','u'],
  Cu_core_heat_W:['Heat moved by the Cu core','W','e'],air_pump_COP:['Air-pump COP / EER','–','e'],power_W:['Electrical power, this rig','W','e'],
  baseline_power_W:['Electrical power, baseline twin','W','e'],saving_pct:['Power saving','%','e'],CO2_g_per_h:['CO₂, this rig','g/h','e'],
  CO2_baseline_g_per_h:['CO₂, baseline twin','g/h','e'],energy_Wh:['Energy since reset, this rig','Wh','e'],baseline_energy_Wh:['Energy since reset, baseline twin','Wh','e']
};
var LOGGROUPS=[['t','Temperatures and set points'],['a','Humidity, airflow and pressure'],['c','Particles and containment'],['u','Actuator outputs'],['e','Energy, COP and CO₂']];
/* graph series → data-log column */
var LOGKEY={TT101:'outdoor_T_C',TT109:'fresh_off_Cu_core_T_C',TT103:'after_preheat_T_C',TT104:'after_cooling_coil_T_C',COILSP:'coil_SP_C',TT105:'supply_T_C',SUPSP:'supply_SP_C',
  TT106:'room_T_C',ROOMSP:'room_SP_C',TT107:'exhaust_in_T_C',TT108:'exhaust_out_T_C',MT101:'outdoor_RH_pct',MT105:'supply_RH_pct',MT106:'room_RH_pct',RHSP:'room_RH_SP_pct',
  P:'power_W',Pb:'baseline_power_W',RED:'saving_pct',QREC:'Cu_core_heat_W',COP:'air_pump_COP',EA:'energy_Wh',EB:'baseline_energy_Wh',CO:'CO2_g_per_h',COB:'CO2_baseline_g_per_h',
  QS:'supply_airflow_m3h',QSP:'supply_airflow_SP_m3h',QF:'fresh_air_m3h',QE:'exhaust_airflow_m3h',ACH:'ACH_per_h',DP:'room_pressure_Pa',DPSP:'room_pressure_SP_Pa',
  PR:'room_particles_per_m3',PA:'fill_point_particles_per_m3',PX:'PT102_exhaust_particles_per_m3',TRIP:'PT102_trip_per_m3',RST:'PT102_reset_per_m3',
  USF:'supply_fan_pct',UFA:'fresh_fan_pct',UEF:'exhaust_fan_pct',UDV:'DV101_pct',UCM:'compressor_pct',URH:'reheat_pct',
  D102:'HEPA_dP_Pa',D103:'PDT103_prefilter_dP_Pa',D104:'PDT104_panel_filter_dP_Pa',D105:'PDT105_bag_filter_dP_Pa',
  D106:'PDT106_supply_fan_dP_Pa',D107:'PDT107_supply_duct_P_Pa',PS:'PT103_supply_particles_per_m3'};
var REP={title:'Clean-room heat-recovery rig: data log report',by:'Eng. Kariem Moussa',sup:'Dr. Eng. Ahmed Maher',inst:'German International University · Department of Pharmaceutical Engineering',notes:''};
try{ var _rp=JSON.parse(localStorage.getItem('rig-report')||'null'); if(_rp) Object.keys(REP).forEach(function(k){ if(typeof _rp[k]==='string') REP[k]=_rp[k]; }); }catch(e){}
var LOGO_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256"><rect width="64" height="64" rx="14" fill="#0a1119"/><rect x="19" y="19" width="26" height="26" rx="3" transform="rotate(45 32 32)" fill="none" stroke="#e9f0f7" stroke-width="3"/><path d="M8 27H56" stroke="#49aeff" stroke-width="4" stroke-linecap="round"/><path d="M8 37H56" stroke="#ff9143" stroke-width="4" stroke-linecap="round"/></svg>';
var PDFLIB=null, SIMVER=(function(){ var v=/^(\d{4}-\d{2}-\d{2})-(\d+)$/.exec(BUILD); return v?v[1]+' update '+v[2]:BUILD; })();   // e.g. 2026-10-15 update 13
function loadPdfLib(cb){
  if(PDFLIB) return cb(PDFLIB);
  function add(src,next){ var s=document.createElement('script'); s.src=src; s.onload=next; s.onerror=function(){ hmiToast('Could not load the PDF library'); setText('dlPdfSt',''); }; document.head.appendChild(s); }
  add('assets/vendor/jspdf.umd.min.js?b='+BUILD,function(){ add('assets/vendor/jspdf.plugin.autotable.min.js?b='+BUILD,function(){ PDFLIB=window.jspdf; cb(PDFLIB); }); });
}
function svgDataUrl(svg,W,H,k){ return new Promise(function(res){ var img=new Image(); img.onload=function(){ var cv=document.createElement('canvas'); cv.width=Math.round(W*k); cv.height=Math.round(H*k);
  var g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height); g.drawImage(img,0,0,cv.width,cv.height); res(cv.toDataURL('image/png')); };
  img.onerror=function(){ res(null); }; img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg); }); }
/* the PDF's built-in fonts carry Latin-1 only */
function pt(s){ return String(s==null?'':s).replace(/₂/g,'2').replace(/[→⇄]/g,'->').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/[−–—]/g,'-').replace(/Δ/g,'d').replace(/ε/g,'e')
  .replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[•]/g,'-').replace(/ /g,' ').replace(/[^\x00-\xff]/g,'?'); }
function num(v){ var x=parseFloat(v); return isFinite(x)?x:NaN; }
function fmtv(v,unit){ if(!isFinite(v)) return '-'; var a=Math.abs(v), d=unit==='/m³'?0:(a>=1000?0:(a>=100?1:2)); return grp(v,d).replace('−','-'); }
var ACC=[18,115,204], INK=[18,28,38], DIM=[90,104,118];
function newDoc(kind){
  var J=PDFLIB.jsPDF, doc=new J({unit:'mm',format:'a4',orientation:'portrait',compress:true});
  doc.setProperties({title:pt(REP.title),subject:kind,author:pt(REP.by),creator:'Clean-room heat-recovery rig simulator '+SIMVER});
  return doc;
}
function heading(doc,y,t,need){
  var H=doc.internal.pageSize.getHeight();
  if(y+(need||30)>H-18){ doc.addPage('a4',doc.internal.pageSize.getWidth()>doc.internal.pageSize.getHeight()?'landscape':'portrait'); y=26; }
  doc.setFont('helvetica','bold'); doc.setFontSize(12.5); doc.setTextColor.apply(doc,ACC); doc.text(pt(t),14,y);
  doc.setDrawColor.apply(doc,ACC); doc.setLineWidth(0.4); doc.line(14,y+1.8,40,y+1.8);
  doc.setTextColor.apply(doc,INK); return y+7;
}
function cover(doc,kind,rows,logo){
  var W=doc.internal.pageSize.getWidth(), y=27;
  doc.setFillColor(10,17,25); doc.roundedRect(14,y,W-28,34,2,2,'F');
  if(logo) doc.addImage(logo,'PNG',19,y+5,24,24);
  doc.setTextColor(233,240,247); doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.text(doc.splitTextToSize(pt(REP.title),W-28-40),48,y+12);
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(160,184,204); doc.text(pt(kind),48,y+27);
  doc.setDrawColor(73,174,255); doc.setLineWidth(1.2); doc.line(48,y+30.5,90,y+30.5); doc.setDrawColor(255,145,67); doc.line(92,y+30.5,134,y+30.5);
  doc.autoTable({startY:y+39,theme:'plain',body:rows.map(function(r){ return [pt(r[0]),pt(r[1])]; }),margin:{left:14,right:14,top:26,bottom:18},
    styles:{fontSize:9,cellPadding:{top:1.1,bottom:1.1,left:1,right:1},textColor:INK},columnStyles:{0:{fontStyle:'bold',cellWidth:44,textColor:DIM}}});
  var yy=doc.lastAutoTable.finalY+3;
  if(REP.notes){ doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor.apply(doc,DIM); doc.text('Notes',15,yy+3);
    doc.setFont('helvetica','normal'); doc.setTextColor.apply(doc,INK); var nl=doc.splitTextToSize(pt(REP.notes),W-28-44); doc.text(nl,59,yy+3); yy+=nl.length*4+3; }
  return yy+4;
}
function decorate(doc,kind,logo){
  var n=doc.getNumberOfPages();
  for(var i=1;i<=n;i++){ doc.setPage(i); var W=doc.internal.pageSize.getWidth(), H=doc.internal.pageSize.getHeight();
    if(logo) doc.addImage(logo,'PNG',14,7,9,9);
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor.apply(doc,INK); doc.text('HR·HVAC · Clean-room heat-recovery air-pump rig',26,10.6);
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc,DIM); doc.text(pt('Sustainable heat-recovery air pump in HVAC systems of pharmaceutical facilities · '+REP.inst),26,14.6,{maxWidth:W-26-60});
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor.apply(doc,ACC); doc.text(pt(kind),W-14,10.6,{align:'right'});
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc,DIM); doc.text(new Date().toLocaleString(),W-14,14.6,{align:'right'});
    doc.setDrawColor(73,174,255); doc.setLineWidth(0.6); doc.line(14,18.5,W/2,18.5); doc.setDrawColor(255,145,67); doc.line(W/2,18.5,W-14,18.5);
    doc.setDrawColor(200,210,220); doc.setLineWidth(0.2); doc.line(14,H-12,W-14,H-12);
    doc.setFontSize(7); doc.setTextColor.apply(doc,DIM);
    doc.text(pt('Simulated data from the rig model (version '+SIMVER+'): model results, not measurements. Prepared by '+REP.by+'.'),14,H-8);
    doc.text('Page '+i+' of '+n,W-14,H-8,{align:'right'}); }
}
function tableOpts(extra){ var o={theme:'striped',margin:{left:14,right:14,top:26,bottom:18},styles:{fontSize:8,cellPadding:1.3,textColor:INK,lineColor:[220,228,236]},
  headStyles:{fillColor:INK,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[244,247,250]}}; Object.keys(extra||{}).forEach(function(k){ o[k]=extra[k]; }); return o; }
function kpiRows(){ return Array.prototype.map.call(document.querySelectorAll('#kbar .kp'),function(k){ return [pt(txt(k.querySelector('.n'))),pt(txt(k.querySelector('.v'))),pt(txt(k.querySelector('.d')))]; }); }
function modeLine(){ return (m.season==='winter'?'Winter heating':'Summer cooling')+' · '+(m.recovery?'heat recovery on':'baseline test (no recovery)')+' · '+
  (P.tctl==='room'?'room set point '+P[m.season].room+' °C (L8)':'fixed supply set point '+P[m.season].sup+' °C')+' · exhaust '+(m.exContam?'contaminated':'clean'); }
/* graphs into the PDF, two per row */
function addCharts(doc,y,sl,note){
  var list=CHARTS.filter(function(c){ return c.ser.some(function(s){ for(var i=sl.i0;i<=sl.i1;i++) if(fin(sl.d[i][s[0]])) return true; return false; }); });
  var W=820,H=380,w=(doc.internal.pageSize.getWidth()-28-6)/2,h=w*H/W, jobs=list.map(function(c){
    return svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">'+chartBlock(c,sl,W,H)+'</svg>',W,H,2); });
  return Promise.all(jobs).then(function(imgs){
    y=heading(doc,y,'Graphs',h+20);
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor.apply(doc,DIM); doc.text(pt(note),14,y); y+=3;
    imgs.forEach(function(im,i){ var col=i%2; if(col===0 && y+h>doc.internal.pageSize.getHeight()-16){ doc.addPage('a4','portrait'); y=26; }
      if(im) doc.addImage(im,'PNG',14+col*(w+6),y,w,h); if(col===1||i===imgs.length-1) y+=h+4; });
    return y;
  });
}
function spacing(rows){ var lo=Infinity, hi=0; for(var i=1;i<rows.length;i++){ var g=num(rows[i][0])-num(rows[i-1][0]); if(g<lo) lo=g; if(g>hi) hi=g; }
  return hi-lo<0.02?'one every '+grp(lo,lo<1?2:(lo<10?1:0))+' s of simulated time':'intervals of '+grp(lo,2)+' to '+grp(hi,2)+' s of simulated time'; }
function buildLogPdf(){
  var rows=LOG.rows; if(rows.length<2){ hmiToast('Start logging first: the log needs at least 2 rows'); return; }
  setText('dlPdfSt','building the PDF…');
  loadPdfLib(function(){ svgDataUrl(LOGO_SVG,256,256,1).then(function(logo){
    var idx={}; LOGCOLS.forEach(function(c,i){ idx[c[0]]=i; });
    var t0=num(rows[0][0]), t1=num(rows[rows.length-1][0]), kind='Data log report';
    var doc=newDoc(kind);
    var y=cover(doc,kind,[['Prepared by',REP.by],['Supervisor',REP.sup],['Institution',REP.inst],['Exported',new Date().toLocaleString()],
      ['Logged period','simulated '+hms(t0)+' to '+hms(t1)+' ('+grp(t1-t0,0)+' s)'],['Records',rows.length+' rows, '+spacing(rows)+', '+LOGCOLS.length+' columns'],
      ['Operating mode at the end',modeLine()],['Simulator version',SIMVER]],logo);
    y=heading(doc,y,'Key performance indicators at the end of the log');
    doc.autoTable(tableOpts({startY:y,head:[['Indicator','Value','Detail']],body:kpiRows(),columnStyles:{0:{cellWidth:46},1:{cellWidth:36,fontStyle:'bold'}}}));
    y=heading(doc,doc.lastAutoTable.finalY+8,'Operating conditions and set points');
    doc.autoTable(tableOpts({startY:y,head:[inputRows()[0].map(pt)],body:inputRows().slice(1).map(function(r){ return r.map(pt); }),styles:{fontSize:7.5,cellPadding:1.1,textColor:INK}}));
    y=heading(doc,doc.lastAutoTable.finalY+8,'Summary statistics of the logged data',40);
    var st=[];
    LOGGROUPS.forEach(function(g){ st.push([{content:pt(g[1]),colSpan:6,styles:{fontStyle:'bold',fillColor:[228,236,244]}}]);
      LOGCOLS.forEach(function(c){ var me=LOGMETA[c[0]]; if(!me||me[2]!==g[0]) return; var j=idx[c[0]], mn=Infinity, mx=-Infinity, sum=0, n=0, last=NaN;
        rows.forEach(function(r){ var v=num(r[j]); if(isFinite(v)){ mn=Math.min(mn,v); mx=Math.max(mx,v); sum+=v; n++; last=v; } });
        st.push([pt(me[0]),pt(me[1]),n?fmtv(mn,me[1]):'-',n?fmtv(sum/n,me[1]):'-',n?fmtv(mx,me[1]):'-',n?fmtv(last,me[1]):'-']); }); });
    doc.autoTable(tableOpts({startY:y,head:[['Quantity','Unit','Min','Mean','Max','Last']],body:st,columnStyles:{0:{cellWidth:70},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}},
      didParseCell:function(c){ if(c.section==='head'&&c.column.index>=2) c.cell.styles.halign='right'; }}));
    var d=rows.map(function(r){ var o={t:num(r[0])}; Object.keys(LOGKEY).forEach(function(k){ o[k]=num(r[idx[LOGKEY[k]]]); }); return o; });
    var sl={d:d,i0:0,i1:d.length-1,x0:d[0].t,x1:d[d.length-1].t};
    addCharts(doc,doc.lastAutoTable.finalY+8,sl,'Drawn from the '+rows.length+' logged rows. Dashed lines: set points and limits. Grade limits: EU GMP Annex 1 (2022), particles >=0.5 µm in operation.').then(function(){
      /* the logged data, one landscape table per group */
      var MAXR=1000, sel=[];
      if(rows.length<=MAXR) sel=rows.map(function(r,i){ return i; });
      else for(var q=0;q<MAXR;q++) sel.push(Math.round(q*(rows.length-1)/(MAXR-1)));
      LOGGROUPS.concat([['mode','Operating mode and alarms']]).forEach(function(g,gi){
        doc.addPage('a4','landscape');
        var cols=LOGCOLS.filter(function(c){ var me=LOGMETA[c[0]]; return me && me[2]===g[0] && c[0]!=='time_s'; });
        var yy=heading(doc,26,'Logged data '+(gi+1)+'/6: '+g[1]);
        if(gi===0 && rows.length>MAXR){ doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(178,107,0);
          doc.text(pt('The log has '+rows.length+' rows; these tables show '+MAXR+' evenly spaced rows (first and last included). Every row is in the CSV download.'),14,yy); yy+=4; }
        doc.autoTable(tableOpts({startY:yy,head:[['Time (h:mm:ss)','t (s)'].concat(cols.map(function(c){ var me=LOGMETA[c[0]]; return pt(me[0]+(me[1]&&me[1]!=='–'?' ('+me[1]+')':'')); }))],
          body:sel.map(function(i){ var r=rows[i]; return [tLbl(num(r[0]),1),String(r[0])].concat(cols.map(function(c){ var v=r[idx[c[0]]], x=num(v), u=LOGMETA[c[0]][1]; return v===''?'-':(isFinite(x)&&typeof v==='number'?grp(x,u==='/m³'?0:2).replace('−','-'):pt(v)); })); }),
          styles:{fontSize:cols.length>9?6.3:6.8,cellPadding:0.65,textColor:INK,halign:'right'},headStyles:{fillColor:INK,textColor:255,fontStyle:'bold',halign:'center',fontSize:6.6},
          columnStyles:{0:{halign:'left'}}}));
      });
      decorate(doc,kind,logo);
      doc.save('cleanroom-rig-log-report-'+stamp()+'.pdf'); setText('dlPdfSt','PDF saved ('+doc.getNumberOfPages()+' pages)'); hmiToast('Data log PDF saved');
    });
  }); });
}
function buildSnapPdf(){
  setText('dlPdfSt','building the PDF…');
  loadPdfLib(function(){ svgDataUrl(LOGO_SVG,256,256,1).then(function(logo){
    var kind='Snapshot report', doc=newDoc(kind), sl=trendSlice();
    var y=cover(doc,kind,[['Prepared by',REP.by],['Supervisor',REP.sup],['Institution',REP.inst],['Exported',new Date().toLocaleString()],
      ['Snapshot at','simulated time '+hms(m.t)+' ('+grp(m.t,0)+' s)'],['Operating mode',modeLine()],['Simulator version',SIMVER]],logo);
    y=heading(doc,y,'Key performance indicators');
    doc.autoTable(tableOpts({startY:y,head:[['Indicator','Value','Detail']],body:kpiRows(),columnStyles:{0:{cellWidth:46},1:{cellWidth:36,fontStyle:'bold'}}}));
    y=heading(doc,doc.lastAutoTable.finalY+8,'Operating conditions and set points');
    doc.autoTable(tableOpts({startY:y,head:[inputRows()[0].map(pt)],body:inputRows().slice(1).map(function(r){ return r.map(pt); }),styles:{fontSize:7.5,cellPadding:1.1,textColor:INK}}));
    y=heading(doc,doc.lastAutoTable.finalY+8,'Readings at t = '+hms(m.t),40);
    var rd=[];
    LOGGROUPS.concat([['mode','Operating mode and alarms']]).forEach(function(g){ rd.push([{content:pt(g[1]),colSpan:3,styles:{fontStyle:'bold',fillColor:[228,236,244]}}]);
      LOGCOLS.forEach(function(c){ var me=LOGMETA[c[0]]; if(!me||me[2]!==g[0]) return; var v=c[1](), x=num(v);
        rd.push([pt(me[0]),typeof v==='number'&&isFinite(x)?fmtv(x,me[1]):pt(v===''?'-':v),pt(me[1])]); }); });
    doc.autoTable(tableOpts({startY:y,head:[['Quantity','Value','Unit']],body:rd,columnStyles:{0:{cellWidth:95},1:{halign:'right',fontStyle:'bold'}},didParseCell:function(c){ if(c.section==='head'&&c.column.index===1) c.cell.styles.halign='right'; }}));
    y=heading(doc,doc.lastAutoTable.finalY+8,'Alarms',30);
    var al=m.alarms.map(function(a){ return ['ACTIVE',a.id,pt(a.text),a.sev]; }).concat(m.alarmLog.slice(0,20).map(function(a){ return [a.kind+' at '+hms(a.t),a.id,pt(a.text),a.sev]; }));
    if(!al.length) al=[['-','-','No active alarms and no alarm events','-']];
    doc.autoTable(tableOpts({startY:y,head:[['State','Alarm','Text','Severity']],body:al,columnStyles:{0:{cellWidth:34},1:{cellWidth:14},3:{cellWidth:18}}}));
    var after=sl?addCharts(doc,doc.lastAutoTable.finalY+8,sl,'Graph window: simulated '+tLbl(sl.x0,1)+' to '+tLbl(sl.x1,1)+' (as on the Trends tab). Dashed lines: set points and limits.'):Promise.resolve();
    after.then(function(){ decorate(doc,kind,logo); doc.save('cleanroom-rig-snapshot-'+stamp()+'.pdf'); setText('dlPdfSt','PDF saved ('+doc.getNumberOfPages()+' pages)'); hmiToast('Snapshot PDF saved'); });
  }); });
}
$('pane-dl').innerHTML='<div class="dlog">'+
  '<p class="note">Records every sensor, actuator, set point and KPI of the running simulation in simulated time. Set the season, mode and design values, let the readings settle (Trends tab), then start logging. Raise the simulation speed to log long periods quickly.</p>'+
  '<div class="row"><label>Log every <input id="dlEvery" type="number" min="0.1" max="3600" step="any" value="10"> s of simulated time</label>'+
  '<div class="seg" id="segEvery">'+[[1,'1 s'],[5,'5 s'],[10,'10 s'],[30,'30 s'],[60,'1 min'],[300,'5 min']].map(function(x){
    return '<button type="button" data-v="'+x[0]+'" aria-pressed="'+(x[0]===10)+'">'+x[1]+'</button>'; }).join('')+'</div>'+
  '<label>Stop after <input id="dlDur" type="number" min="0" step="any" value="0"> min (0 = no limit)</label></div>'+
  '<div class="row">'+
  '<button class="hbtn" id="dlStart" type="button" aria-pressed="false">Start logging</button>'+
  '<button class="hbtn" id="dlClear" type="button">Clear log</button><span class="st" id="dlStat">not logging · 0 rows</span></div>'+
  '<fieldset class="rep"><legend>PDF report details</legend>'+
  '<label class="w">Report title <input id="repTitle" type="text"></label>'+
  '<label>Prepared by <input id="repBy" type="text"></label><label>Supervisor <input id="repSup" type="text"></label>'+
  '<label class="w">Institution <input id="repInst" type="text"></label>'+
  '<label class="w">Notes (test purpose, conditions…) <textarea id="repNotes" rows="2"></textarea></label></fieldset>'+
  '<div class="row"><b class="dlh">PDF report</b><button class="hbtn on" id="dlPdf" type="button">Download log (PDF)</button>'+
  '<button class="hbtn on" id="dlSnapPdf" type="button">Download snapshot (PDF)</button><span class="st" id="dlPdfSt"></span></div>'+
  '<div class="row"><b class="dlh">Raw data</b><button class="hbtn" id="dlCsv" type="button">Download log (CSV)</button>'+
  '<button class="hbtn" id="dlSnap" type="button">Download snapshot (CSV)</button></div>'+
  '<p class="note">The log PDF has the title block with the logo, the key results, the set points, min / mean / max of every quantity, the graphs drawn from the logged data and the logged values in tables. '+
  'The snapshot PDF has every reading at this moment, the set points, the alarms and the graphs on the Trends tab. The CSV files hold the same data for Excel, MATLAB or Python ('+LOGCOLS.length+' columns: '+LOGCOLS.map(function(c){return c[0];}).join(', ')+').</p></div>';
[['repTitle','title'],['repBy','by'],['repSup','sup'],['repInst','inst'],['repNotes','notes']].forEach(function(f){
  var el=$(f[0]); el.value=REP[f[1]];
  el.addEventListener('input',function(){ REP[f[1]]=el.value; try{ localStorage.setItem('rig-report',JSON.stringify(REP)); }catch(e){} });
});
$('dlStart').addEventListener('click',function(){ setLog(!LOG.on); });
seg('segEvery',function(v){ $('dlEvery').value=v; LOG.every=logEvery(); });
$('dlEvery').addEventListener('input',function(){ LOG.every=logEvery();                       // applies at once, also while logging
  Array.prototype.forEach.call(document.querySelectorAll('#segEvery button'),function(b){ b.setAttribute('aria-pressed',String(+b.dataset.v===LOG.every)); }); });
$('dlDur').addEventListener('input',function(){ LOG.dur=logDur(); });
$('dlClear').addEventListener('click',function(){ LOG.rows=[]; LOG.last=-1e9; });
$('dlCsv').addEventListener('click',function(){
  var lines=[LOGCOLS.map(function(c){return c[0];}).join(',')].concat(LOG.rows.map(function(r){ return r.map(csvCell).join(','); }));
  download('cleanroom-rig-log-'+stamp()+'.csv',lines.join('\n')+'\n');
});
$('dlSnap').addEventListener('click',function(){
  var rows=inputsCsv(); rows.push(['','']); rows.push(['reading','value']);
  LOGCOLS.forEach(function(c){ rows.push([c[0],c[1]()]); });
  download('cleanroom-rig-snapshot-'+stamp()+'.csv',rows.map(function(r){ return r.map(csvCell).join(','); }).join('\n')+'\n');
});
$('dlPdf').addEventListener('click',buildLogPdf);
$('dlSnapPdf').addEventListener('click',buildSnapPdf);
setInterval(function(){
  var n=LOG.rows.length, span=n>1?LOG.rows[n-1][0]-LOG.rows[0][0]:0;
  $('dlStat').textContent=(LOG.on?'logging every '+LOG.every+' s'+(LOG.dur>0?' · stops in '+hms(Math.max(0,LOG.dur-(m.t-LOG.t0))):''):'not logging')+' · '+n+' rows'+(n>1?' · '+hms(span)+' of simulated time':'');
},500);

/* ------------------------------------------------------- CAD export hook */
/* Serialises every visible solid (world cm) so tools/build_cad.py can rebuild the
   same model as STEP solids for SolidWorks. Lines, sprites and particles are skipped. */
window.__rigExportCAD=function(){
  var wireShown=traceGroup.visible; traceGroup.visible=true;   // the harness is always part of the CAD, shown or not
  scene.updateMatrixWorld(true);
  var out=[], pos=new THREE.Vector3(), quat=new THREE.Quaternion(), scl=new THREE.Vector3(), mtx=new THREE.Matrix4();
  function visible(o){ for(var p=o;p;p=p.parent){ if(!p.visible || p.userData.noExport) return false; } return true; }
  function partOf(o){ for(var p=o;p;p=p.parent){ if(p.userData && p.userData.part) return p.userData.part; } return 'Misc'; }
  function asmOf(o){ for(var p=o;p;p=p.parent){ if(p.userData && p.userData.asm) return p.userData.asm; } return 'Rig'; }
  function matOf(mm){ var mt=Array.isArray(mm)?mm[4]||mm[0]:mm; var c=mt.userData&&mt.userData.cadColor?mt.userData.cadColor:((mt.map&&!mt.isMeshBasicMaterial)?T.pcb:(mt.color||new THREE.Color(1,1,1)));
    return {c:[+c.r.toFixed(3),+c.g.toFixed(3),+c.b.toFixed(3)],o:mt.transparent?+mt.opacity.toFixed(2):1}; }
  function push(o,geo,matrix){
    matrix.decompose(pos,quat,scl);
    var g={t:geo.type,p:geo.parameters||{}}, rec={part:partOf(o),asm:asmOf(o),geo:g,
      pos:[pos.x,pos.y,pos.z],quat:[quat.x,quat.y,quat.z,quat.w],scl:[scl.x,scl.y,scl.z],mat:matOf(o.material)};
    if(o.userData.cad) g.cad=o.userData.cad;
    if(geo.type==='TubeGeometry' && !g.cad){
      var path=geo.parameters.path, pts=[];
      for(var i=0;i<=40;i++){ var v=path.getPointAt(i/40); pts.push([v.x,v.y,v.z]); }
      g.cad={type:'sweep',pts:pts,r:geo.parameters.radius,local:true};
    }
    if(g.p.path) g.p={radius:g.p.radius};
    out.push(rec);
  }
  scene.traverse(function(o){
    if(!o.isMesh || !visible(o)) return;
    if(labelGroup===o.parent || ribbons===o.parent || arrows===o.parent) return;
    if(o.isInstancedMesh){
      for(var i=0;i<o.count;i++){ o.getMatrixAt(i,mtx); push(o,o.geometry,new THREE.Matrix4().multiplyMatrices(o.matrixWorld,mtx)); }
      return;
    }
    push(o,o.geometry,o.matrixWorld);
    var st=o.userData.strip;
    if(st){                                    // the copper tracks the strip texture shows
      o.getWorldPosition(pos);
      [-0.16,0,0.16].forEach(function(off){
        var d={x:0.07,y:0.07,z:0.07}, c=[pos.x,pos.y,pos.z];
        d[st.ax]=st.L-0.1; d[st.thin]=0.035;
        var across=['x','y','z'].filter(function(k){ return k!==st.ax && k!==st.thin; })[0];
        var ix={x:0,y:1,z:2};
        c[ix[across]]+=off; c[ix[st.thin]]+=st.Th/2+0.0175;
        out.push({part:partOf(o)+' copper',asm:asmOf(o),geo:{t:'BoxGeometry',p:{width:d.x,height:d.y,depth:d.z}},
          pos:c,quat:[0,0,0,1],scl:[1,1,1],mat:{c:[T.copper.r,T.copper.g,T.copper.b],o:1}});
      });
    }
  });
  traceGroup.visible=wireShown;
  return out;
};

/* ----------------------------------------------------------------- loop */
/* Pass box. The box holds about 1 L of lab air (10⁷ /m³ ≥0.5 µm: 10 000 particles). The room is 15 Pa above the box,
   so when the inner door opens, room air flows into the box; about a quarter of the box air mixes into the room:
   2 500 particles per transfer, at 10 transfers an hour. The amount per transfer is fixed in simulated time, so the
   room count does not depend on the animation or simulation speed (the door animation itself runs every 40 s). */
var PB_N=2500, PB_PER_H=10, pbLeft=0, pbNow=0, pbWas=false;
function pbGen(dt,sdt){
  var open=CR.pb.innerOpen, vs=Math.max(state.speed,0.05);
  if(open && !pbWas){ pbNow=PB_N*Math.min(1,40*(TST.k||state.simSpeed)/vs/(3600/PB_PER_H)); pbLeft=pbNow; }
  pbWas=open;
  if(!open || pbLeft<=0 || sdt<=0) return 0;
  var p=Math.min(pbLeft,pbNow*dt*vs/7.4); pbLeft-=p; return p*60/sdt;   // released over the ≈7.4 s the inner door is open
}
var clock=new THREE.Clock(), time=0, uiT=1, scrT=1, colT=1;
if(window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches){
  state.playing=false; btnPlay.textContent='Play'; btnPlay.setAttribute('aria-pressed','false');
}
function flows(){
  var a=m.a;
  return {ref:Math.max(P.flow,0.5),Qfa:a.Qfa||0,Qhr:a.Qhr||0,Qdir:a.Qdir||0,Qrec:0,
    Qsup:a.Qsup||0,Qret:Math.max(0,(a.Qsup||0)-(a.Qleak||0)),Qex:a.Qex||0,Qcore:a.Qcore||0,Qbyp:a.Qbyp||0,
    // operator contamination rides the room air; how much of it shows follows the room count.
    // The pass box sheds only while its inner door is open.
    Qcont:m.on?(a.Qsup||0):0, contamFrac:Math.max(0.15,Math.min(1,(a.Cp||0)/200000)),
    Qpbx:CR.pb.innerOpen?Math.max(P.flow,0.5)*1.2:0};
}
function frame(){
  requestAnimationFrame(frame);
  var dt=Math.min(clock.getDelta(),0.05);
  time+=dt;
  cam.theta+=(camGoal.theta-cam.theta)*0.12;
  cam.phi  +=(camGoal.phi-cam.phi)*0.12;
  cam.r    +=(camGoal.r-cam.r)*0.12;
  target.lerp(targetGoal,0.12);
  placeCamera();
  var far=cam.r>36;                                       // close-ups (e.g. the HMI view) read better without callouts
  labelGroup.visible = labelMode!=='off' && far;
  tagGroup.visible = $('cbTags').checked && far && cam.r<125;   // whole-box view: values are on the HMI
  ductFlow.visible = ductFlowOn && rigDucts.visible && state.explode<0.25;
  if(state.playing){
    var sdt=dt*(TST.k||state.simSpeed), n=Math.min(400,Math.max(1,Math.ceil(sdt/0.05)));
    testTick(dt);                                        // a pre-count test in progress (HMI Pre-count tests tab)
    m.extGen=pbGen(dt,sdt)+TST.gen;                       // pass-box transfer: a short burst of particles; smoke-test fog
    for(var i=0;i<n;i++){ RigModel.step(m,sdt/n); logTick(); }
    contamRoute(m.act.dv>0.5);
    var fl=flows(); showRibbons(fl);
    for(var j=0;j<STREAMS.length;j++) updateStream(STREAMS[j],dt,state.speed,fl);
    if(ductFlow.visible) updateDuctFlow(dt,state.speed,fl);
    var cmpOn=m.act.cmp>0.01 && (m.recovery || m.season==='summer');
    refDots.obj.visible=state.refrig && cmpOn;
    if(state.refrig && cmpOn) updateRefrig(dt,state.speed*(0.4+m.act.cmp),MODE[state.season].dir);
    if(state.spin){
      spinners.forEach(function(s){
        if(s.obj.visible===false) return;
        var k=SPIN[s.id], u=k==='efc'?m.act.ef*(1-m.act.dv):(k?m.act[k]:1);
        s.obj.rotation[s.axis]+=dt*s.rate*state.speed*u*1.6;
      });
      compRotor.rotation.x+=dt*14*m.act.fa*state.speed;
    }
    if(sigDots.obj.visible) updateSignals(dt);
    updateCleanRoom(dt*state.speed,m.on);
    var ptc=m.alarms.some(function(x){ return x.id==='A11'||x.id==='A12'; })?0xef4444:(m.alarms.some(function(x){ return x.id==='A10'; })?0xf59e0b:0x22c55e);
    CR.ptLed.material.color.setHex(ptc); CR.ptLed.visible=!m.on || (time%1.2)<0.9;   // PT-101 status LED blinks while sampling
    actuatorVisuals();
  }
  uiT+=dt; scrT+=dt; colT+=dt;
  if(uiT>0.25){ uiT=0; updateHMI(); if(tagGroup.visible) updateTags();
    setText('valHaz',hazText()); }
  if(scrT>0.5){ scrT=0; drawScreen(); }
  if(colorMode==='temp' && colT>0.4){ colT=0; refreshPathColors(m.a); colorRibbons(); colorDuctFlow(); }
  if(!hmiEl.classList.contains('max')) renderer.render(scene,camera);   // full-screen HMI covers the 3D view: the rig keeps running, the 3D is not drawn
}

if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ refreshLabels(); buildZones(); TAGS.forEach(function(t){ t.last=''; }); });
for(var w0=0;w0<1800;w0++) RigModel.step(m,0.05);              // 90 s: let the loops and the room particle count settle before the first frame
refreshPathColors(m.a); colorRibbons(); colorDuctFlow();
applySeason(); applyCasing(); applyExplode(); applyBox('clear'); buildZones(); setZones($('cbZones').checked);
if(window.innerHeight<480 || window.innerWidth<760) setHmiOpen(false);   // open by default, also inside the project website's viewer; only phones and very short windows start collapsed
resize(); goView('front',true);                                  // open centred on the whole box
setTimeout(function(){ if(!camTouched) goView('front'); },700);   // again once the share bar is in place (eased)
var fl0=flows(); for(var s0=0;s0<STREAMS.length;s0++) updateStream(STREAMS[s0],0,0,fl0);
updateDuctFlow(0,0,fl0); setDuctAir($('cbDuctAir').checked);
updateRefrig(0,0,1); updateSignals(0); actuatorVisuals(); updateHMI(true); updateTags(); drawScreen();
window.__rig={model:m,goView:goView,view:function(){ return {front:VIEWS.front,aspect:camera.aspect,cam:cam,stage:[stage.clientWidth,stage.clientHeight],canvas:[canvas.width,canvas.height,canvas.clientWidth]}; },state:state,zones:zoneGroup,ductFlow:ductFlow,build:BUILD,tests:TST,setView:function(d){ VIEWS.custom=d; goView('custom',true); }};
frame();
})();
