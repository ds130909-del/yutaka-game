// お化けタクシーの3D。index.html のゲーム本体から World.* を呼ぶ。
// 単位はメートル。車（カメラ）は原点に止まり、街と客のほうが +z へ流れてくる。
const World=(()=>{
const T=THREE,TAU=Math.PI*2,V=(x,y,z)=>new T.Vector3(x,y,z),C=h=>new T.Color(h);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const hash=n=>{const x=Math.sin(n*127.1+31.7)*43758.5;return x-Math.floor(x)};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const LANE=-1.55,EYE=V(LANE+.36,1.36,0),GX=-3.85,UNIT=6.2; // 車線の中央、運転手の目、客の立つ位置、z 1あたりのm
const LEN=30,CHUNKS=5,WL=-6.1,WR=5.6; // 街の一区画、左右の壁
const PEOPLE={suit:2878,denim:2644,jacket:2262,stripe:2167,office:2717,dress:2904,kimono:3294,granny:2966};
let decoy,R,scene,cam,comp,fin,bloom,small,env,mats,chunks=[],lampRig,head,hemi,sun,sky,moon,car,mirrorMesh,cab,cabCam,cabRT,puddle,drips,flames=[],flameL,props=[],watch=[],near=[],W=1,H=1,ratio=1,last=0,slow=0;
// 歩き。x: 足の運びの位相、y: 歩幅の強さ 0-1。骨がないので、頂点を脚と腕の位置で振る
const gait={value:new T.Vector2()},gaitOn=q=>{q.uniforms.gait=gait;q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nuniform vec2 gait;').replace('#include <project_vertex>',`{float gs=length(modelMatrix[0].xyz);vec3 gp=transformed*gs;float side=smoothstep(-.06,.06,gp.x)*2.-1.,hip=max(0.,.88-gp.y),low=1.-smoothstep(.1,.5,gp.y);
float arm=smoothstep(.17,.25,abs(gp.x))*smoothstep(.6,.72,gp.y)*(1.-smoothstep(1.05,1.35,gp.y)),sw=sin(gait.x)*side,li=max(0.,cos(gait.x)*side);
gp.z+=gait.y*(sw*.24*hip*(1.-arm)-li*.14*low-sw*.09*arm);gp.y+=gait.y*li*.07*low;transformed=gp/gs;}
#include <project_vertex>`)};
const people={},cut={value:0},shd={value:0},FACE=['eyes','clear','wet','fire'],NIGHT={top:C('#020206'),low:C('#1c0b0d'),fog:C('#080709')},DAWN={top:C('#1d4478'),low:C('#e8834a'),fog:C('#8c6a62')};

function canvas(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c}
function ctex(c,srgb=true,rep){const t=new T.CanvasTexture(c);if(srgb)t.encoding=T.sRGBEncoding;t.anisotropy=4;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...rep)}return t}
const imgs={};
function tex(n,srgb,rx,ry){const t=new T.Texture(imgs[n]);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=4;if(srgb)t.encoding=T.sRGBEncoding;t.needsUpdate=true;return t}
const std=o=>new T.MeshStandardMaterial(o);
function mesh(g,m,x=0,y=0,z=0,o){const k=new T.Mesh(g,m);k.position.set(x,y,z);o?.add(k);return k}
const box=(w,h,d)=>new T.BoxGeometry(w,h,d);

// ---- 建物の壁（窓・1階の店・看板）。左右の壁に貼る 10m×12m の絵を、色と発光の2枚で描く
const SHOP=[['居酒屋 ほたる','#a3261b','#fff3dc'],['喫茶 みなと','#3c2a1e','#f0d9a8'],['くすり','#e9efe9','#17805c'],['中華そば','#b3231a','#ffe9b0'],['理容室','#e8ebee','#20468c'],['クリーニング','#1f4f86','#ffffff'],['花の店','#33533b','#f4ead6'],['酒','#20242c','#f2d27a']];
function facade(s){
  const PX=100,w=1000,h=1200,h2=k=>hash(s*91.7+k),wall=[['#7d766c'],['#8f8a80'],['#6a5a50'],['#9a9690'],['#59606a'],['#84705c']][s%6][0],shop=SHOP[s%SHOP.length],open=h2(1)<.35;
  const glow=canvas(w,h,g=>{g.fillStyle='#000';g.fillRect(0,0,w,h)}),e=glow.getContext('2d');
  const col=canvas(w,h,g=>{
    g.drawImage(imgs.wall,0,0,w,h);g.globalCompositeOperation='multiply';g.fillStyle=wall;g.fillRect(0,0,w,h);g.globalCompositeOperation='source-over';
    if(s%3==0){g.strokeStyle='#0003';g.lineWidth=1.5;for(let y=0;y<h;y+=9){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}for(let y=0;y<h;y+=9)for(let x=(y/9%2)*11;x<w;x+=22){g.fillStyle=`rgba(0,0,0,${hash(x*3+y*7+s)*.13})`;g.fillRect(x,y,22,9);g.fillStyle='#0002';g.fillRect(x,y,1.5,9)}}
    const n=2+(s%2),cw=w/n;
    for(let r=0;r<3;r++)for(let i=0;i<n;i++){
      const ww=cw*(.5+h2(5)*.18),hh=150,x=i*cw+(cw-ww)/2,y=60+r*290+(h2(8)*30|0),on=h2(20+r*5+i)<.18,warm=h2(40+r*5+i)<.62;
      g.fillStyle='#0008';g.fillRect(x-9,y-9,ww+18,hh+22);g.fillStyle='#b9bdc0';g.fillRect(x-5,y-5,ww+10,hh+10);
      const G=g.createLinearGradient(x,y,x+ww,y+hh);G.addColorStop(0,'#10161d');G.addColorStop(.5,'#1e2832');G.addColorStop(1,'#0b0f14');g.fillStyle=G;g.fillRect(x,y,ww,hh);
      const cur=.24+h2(60+r*3+i)*.4,cl=on?(warm?'#e3bd85':'#c9d3d4'):'#4a4e52';
      for(const[a,b]of[[x,x+ww*cur*.7],[x+ww*(1-cur*.5),x+ww]]){g.fillStyle=cl;g.globalAlpha=.75;g.fillRect(a,y,b-a,hh);g.globalAlpha=1;for(let q=a;q<b;q+=9){g.fillStyle='#0002';g.fillRect(q,y,4,hh)}}
      if(on){const E=e.createLinearGradient(0,y,0,y+hh);E.addColorStop(0,warm?'#ffcf8c':'#d7e6ea');E.addColorStop(1,warm?'#8a5a2a':'#6a7d84');e.fillStyle=E;e.fillRect(x,y,ww,hh);e.fillStyle='#0007';e.fillRect(x,y,ww*cur*.7,hh);e.fillRect(x+ww*(1-cur*.5),y,ww*cur*.5,hh);if(h2(80+r+i)<.4){e.fillStyle='#000a';e.beginPath();e.arc(x+ww*.55,y+hh*.62,17,0,TAU);e.fill();e.fillRect(x+ww*.55-28,y+hh*.72,56,60)}}
      g.fillStyle='#8d9194';g.fillRect(x+ww/2-3,y,6,hh);e.fillStyle='#000';e.fillRect(x+ww/2-3,y,6,hh);
      const S=g.createLinearGradient(0,y+hh,0,y+hh+110);S.addColorStop(0,'#0005');S.addColorStop(1,'#0000');g.fillStyle=S;for(let q=0;q<4;q++)g.fillRect(x+hash(q+r+s)*ww,y+hh+8,5+q*3,110)}
    // 1階
    const y0=h-330;g.fillStyle='#23262a';g.fillRect(0,y0,w,330);
    g.fillStyle=shop[1];g.fillRect(20,y0+8,w-40,78);g.fillStyle=shop[2];g.font='700 56px "Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';g.textAlign='center';g.textBaseline='middle';g.fillText(shop[0],w/2,y0+49);
    if(open){e.save();e.fillStyle=shop[1];e.globalAlpha=.55;e.fillRect(20,y0+8,w-40,78);e.globalAlpha=.9;e.fillStyle=shop[2];e.font=g.font;e.textAlign='center';e.textBaseline='middle';e.fillText(shop[0],w/2,y0+49);e.restore()}
    for(const[a,b]of[[30,w*.63],[w*.67,w-30]]){const y1=y0+100,H=230;
      if(open){for(const q of[g,e]){const G=q.createLinearGradient(0,y1,0,h);G.addColorStop(0,'#fff0cf');G.addColorStop(.45,'#d9aa6a');G.addColorStop(1,'#54371c');q.fillStyle=G;q.globalAlpha=q==e?.85:1;q.fillRect(a,y1,b-a,H);q.globalAlpha=1;
          for(let k=0;k<4;k++)for(let x=a+10;x<b-14;x+=15+hash(x+k)*16){q.fillStyle=['#7a2f22','#35524f','#c08a3e','#e2d6bd','#40352c'][hash(x*3+k+s)*5|0];q.globalAlpha=.75;const z=20+hash(x+k*9)*28;q.fillRect(x,y1+70+k*46-z*.6,11,z)}q.globalAlpha=1;
          q.fillStyle='#1b1512';for(let x=a;x<=b;x+=(b-a)/3)q.fillRect(x-4,y1,8,H);q.fillRect(a,y1,b-a,7);
          if(s%2==0){q.fillStyle=shop[1];for(let x=a;x<b-20;x+=(b-a)/5)q.fillRect(x+3,y1,(b-a)/5-6,62)}}}
      else{for(let y=y1;y<h;y+=11){const G=g.createLinearGradient(0,y,0,y+11);G.addColorStop(0,'#9b9f9f');G.addColorStop(.7,'#777c7d');G.addColorStop(1,'#33373a');g.fillStyle=G;g.fillRect(a,y,b-a,11)}for(let q=0;q<26;q++){g.fillStyle=`rgba(${q%2?'60,38,22':'20,22,24'},${hash(q+s)*.16})`;g.fillRect(a+hash(q*3+s)*(b-a),y1+hash(q*7)*120,6+hash(q)*30,H)}}}
    const F=g.createLinearGradient(0,h-60,0,h);F.addColorStop(0,'#0000');F.addColorStop(1,'#000a');g.fillStyle=F;g.fillRect(0,h-60,w,60);
  });
  return std({map:ctex(col),emissive:0xffffff,emissiveMap:ctex(glow),emissiveIntensity:.28,normalMap:mats.wallN,normalScale:new T.Vector2(.12,.12),roughness:.8,envMapIntensity:.35,userData:{open,shop}});
}
function sign(s){const[k,a,b]=SHOP[s%SHOP.length],t=k.replace(' ','');const c=canvas(96,420,(g,w,h)=>{g.fillStyle=a;g.fillRect(0,0,w,h);g.strokeStyle=b;g.lineWidth=4;g.strokeRect(6,6,w-12,h-12);g.fillStyle=b;g.textAlign='center';g.textBaseline='middle';const z=Math.min(64,380/t.length);g.font=`700 ${z}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif`;[...t].forEach((q,i)=>g.fillText(q,w/2,h/2+(i-(t.length-1)/2)*z*1.08))});const m=ctex(c);return new T.MeshStandardMaterial({map:m,emissive:0xffffff,emissiveMap:m,emissiveIntensity:.3})}
function pool(r,g,b,a){return new T.MeshBasicMaterial({map:ctex(canvas(128,128,(q)=>{const G=q.createRadialGradient(64,64,0,64,64,64);G.addColorStop(0,`rgba(${r},${g},${b},1)`);G.addColorStop(.35,`rgba(${r},${g},${b},.4)`);G.addColorStop(1,`rgba(${r},${g},${b},0)`);q.fillStyle=G;q.fillRect(0,0,128,128)})),transparent:true,opacity:a,blending:T.AdditiveBlending,depthWrite:false,fog:true})}

function buildMats(){
  mats={wallN:tex('wall_n',false,1,1),
    road:std({map:tex('asphalt',true,3,LEN/2.6),normalMap:tex('asphalt_n',false,3,LEN/2.6),normalScale:new T.Vector2(.9,.9),roughness:.62,color:0xb0b0b0,envMapIntensity:.7}),
    walk:std({map:tex('paving',true,1.4,LEN/2),normalMap:tex('paving_n',false,1.4,LEN/2),roughness:.82,color:0xb8b4ac,envMapIntensity:.5}),
    kerb:std({map:tex('wall',true,LEN/2,.2),color:0x9a9a96,roughness:.85}),paint:std({color:0xb9b9b2,roughness:.6,map:tex('asphalt',true,.3,2),emissive:0x2a2a28}),
    dark:std({color:0x16191c,roughness:.6,metalness:.4}),pole:std({color:0x77756f,roughness:.9,map:tex('wall',true,.3,3)}),steel:std({color:0x8d9296,roughness:.4,metalness:.7}),
    white:std({color:0xc9ccca,roughness:.6}),rail:std({color:0xd8d8d2,roughness:.45}),wire:new T.LineBasicMaterial({color:0x050607}),
    lamp:new T.MeshBasicMaterial({color:C('#ffd9a0').multiplyScalar(6)}),warm:pool(255,190,110,.1),cool:pool(180,215,255,.13),rubber:std({color:0x0b0c0d,roughness:.9})};
}
function vending(o,x,z,ry){
  const c=canvas(256,460,(g,w,h)=>{g.fillStyle='#e7ecef';g.fillRect(0,0,w,h);g.fillStyle='#fbfeff';g.fillRect(14,20,w-28,250);for(let r=0;r<3;r++)for(let i=0;i<8;i++){const k=hash(r*9+i+x);g.fillStyle=['#b3271f','#1f5c98','#2f7d46','#d8a427','#6a3b22','#ece6d8'][k*6|0];g.beginPath();g.roundRect(22+i*27,38+r*80,20,48,5);g.fill();g.fillStyle='#d92f22';g.fillRect(24+i*27,92+r*80,16,6)}g.fillStyle='#20262b';g.fillRect(150,290,80,60);g.fillRect(30,378,w-60,48);g.fillStyle='#2f6fae';g.fillRect(14,284,120,70)});
  const m=ctex(c),f=new T.MeshStandardMaterial({map:m,emissive:0xffffff,emissiveMap:m,emissiveIntensity:.55});
  const g=new T.Group();mesh(box(1,1.83,.7),[mats.white,mats.white,mats.white,mats.white,f,mats.white],0,.915,0,g);const p=mesh(new T.PlaneGeometry(4,3),mats.cool,0,.03,1.2,g);p.rotation.x=-Math.PI/2;g.position.set(x,.15,z);g.rotation.y=ry;o.add(g)}
function chunk(i,fac,signs){
  const g=new T.Group(),plane=(w,m,x,y)=>{const p=mesh(new T.PlaneGeometry(w,LEN),m,x,y,0,g);p.rotation.x=-Math.PI/2;p.receiveShadow=true;return p};
  plane(6.5,mats.road,0,0);plane(3,mats.walk,-4.75,.15);plane(2.5,mats.walk,4.5,.15);
  mesh(box(.16,.17,LEN),mats.kerb,-3.27,.08,0,g);mesh(box(.16,.17,LEN),mats.kerb,3.27,.08,0,g);
  for(let z=-LEN/2+1.5;z<LEN/2;z+=6){const p=mesh(new T.PlaneGeometry(.14,3),mats.paint,0,.008,z,g);p.rotation.x=-Math.PI/2}
  for(const x of[-3.02,3.02]){const p=mesh(new T.PlaneGeometry(.12,LEN),mats.paint,x,.008,0,g);p.rotation.x=-Math.PI/2}
  const mh=mesh(new T.CircleGeometry(.33,28),mats.steel,-.9+i*.35,.009,-6+i*2,g);mh.rotation.x=-Math.PI/2;
  for(const s of[0,1])for(let k=0;k<3;k++){
    const f=fac[(i*5+k*2+s*3)%fac.length],z=-LEN/2+5+k*10,h=[12,10.6,13.2][(i+k+s)%3],x=s?WR:WL,d=s?1:-1;
    const b=mesh(box(6,h,9.9),mats.wallSide,x+d*3,h/2+.15,z,g),p=mesh(new T.PlaneGeometry(9.9,12),f,x-d*.01,6.15,z,g);p.rotation.y=-d*Math.PI/2;p.receiveShadow=true;if(h<12){p.scale.y=h/12;p.position.y=h/2+.15}
    if(f.userData.open){const q=mesh(new T.PlaneGeometry(3.4,9),mats.warm,x-d*1.2,.17,z,g);q.rotation.x=-Math.PI/2;mesh(box(.75,.1,9),mats.dark,x-d*.38,2.86,z,g)}
    // ベランダと室外機
    if((i+k+s)%2)for(const y of[3.3,6.1,8.9])if(y<h-1.6){mesh(box(.95,.12,8.6),mats.kerb,x-d*.47,y,z,g);for(let q=-4.2;q<=4.2;q+=.28)mesh(rod,mats.steel,x-d*.92,y+.5,z+q,g);mesh(box(.05,.05,8.6),mats.steel,x-d*.92,y+1,z,g);mesh(box(.3,.55,.75),mats.white,x-d*.3,y+.36,z+2.6-k,g)}
    else mesh(box(.32,.58,.8),mats.white,x-d*.18,3.4,z-3+k,g);
    if(hash(i*3+k+s*7)<.7){const q=mesh(box(.75,3.1,.16),[mats.dark,mats.dark,mats.dark,mats.dark,signs[(i+k*3+s)%signs.length],signs[(i+k*3+s)%signs.length]],x-d*.55,5.4,z+4.4,g)}}
  if(i%2==0)vending(g,WL+.42,4.6,Math.PI/2);if(i%3==1)vending(g,WR-.42,-5,-Math.PI/2);
  // 電柱、変圧器、電線
  for(const z of[-7.5]){mesh(new T.CylinderGeometry(.13,.18,9.5,12),mats.pole,-5.75,4.8,z,g).castShadow=true;mesh(box(1.7,.09,.09),mats.steel,-5.4,8.9,z,g);mesh(box(1.4,.09,.09),mats.steel,-5.4,8.2,z,g);mesh(new T.CylinderGeometry(.24,.24,.7,14),mats.steel,-5.4,7.4,z,g);
    const pts=[];for(const[x,y]of[[-6.1,8.95],[-5.6,8.95],[-4.7,8.95],[-5.9,8.25],[-4.85,8.25],[-5.5,6.7]])for(let k=0;k<16;k++)for(const q of[k,k+1])pts.push(V(x,y-Math.sin(q/16*Math.PI)*.75,z+q/16*LEN-LEN));for(let k=0;k<12;k++)for(const q of[k,k+1])pts.push(V(lerp(-5.6,5.6,q/12),8.4-Math.sin(q/12*Math.PI)*.5-q*.12,z+q*.3));g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),mats.wire));
    const st=mesh(new T.PlaneGeometry(.3,1),signs[(i+3)%signs.length],-5.56,2.2,z+.02,g);st.rotation.y=.2}
  // 右の街灯
  const l=new T.Group();mesh(new T.CylinderGeometry(.055,.08,6,10),mats.dark,0,3,0,l);mesh(box(1.5,.06,.06),mats.dark,-.7,6,0,l);mesh(box(.55,.05,.16),mats.lamp,-1.3,5.94,0,l);const pl=mesh(new T.PlaneGeometry(8,9),mats.warm,-2,.012-.13,0,l);pl.rotation.x=-Math.PI/2;l.position.set(3.7,.15,5);g.add(l);
  // 歩道の柵（客が立つ側は空ける）
  for(let z=-LEN/2+1;z<LEN/2-1;z+=2.2){const r=new T.Group();for(const q of[-.8,.8])mesh(rod2,mats.rail,0,.4,q,r);for(const y of[.45,.78]){const a=mesh(rod3,mats.rail,0,y,0,r);a.rotation.x=Math.PI/2}r.position.set(3.55,.15,z);g.add(r)}
  g.traverse(o=>{if(o.isMesh){o.matrixAutoUpdate=false;o.updateMatrix()}});return g;
}
const rod=new T.CylinderGeometry(.012,.012,1,5),rod2=new T.CylinderGeometry(.03,.03,.8,8),rod3=new T.CylinderGeometry(.03,.03,1.7,8);

// 1区画の部品を材質ごとにまとめて、描画の回数を減らす
function bake(g){
  g.updateMatrixWorld(true);const by=new Map(),out=new T.Group();
  g.traverse(o=>{if(o.isLineSegments){out.add(new T.LineSegments(o.geometry,o.material));return}if(!o.isMesh)return;const ms=Array.isArray(o.material)?o.material:[o.material],geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrixWorld);
    const gr=ms.length>1?o.geometry.groups:[{start:0,count:geo.attributes.position.count,materialIndex:0}];
    for(const q of gr){const m=ms[q.materialIndex];if(!by.has(m))by.set(m,{p:[],n:[],u:[],rec:false});const b=by.get(m);b.rec=b.rec||o.receiveShadow;b.p.push(geo.attributes.position.array.slice(q.start*3,(q.start+q.count)*3));b.n.push(geo.attributes.normal.array.slice(q.start*3,(q.start+q.count)*3));b.u.push(geo.attributes.uv.array.slice(q.start*2,(q.start+q.count)*2))}});
  const cat=a=>{const n=new Float32Array(a.reduce((s,x)=>s+x.length,0));let i=0;for(const x of a){n.set(x,i);i+=x.length}return n};
  for(const[m,b]of by){const q=new T.BufferGeometry();q.setAttribute('position',new T.BufferAttribute(cat(b.p),3));q.setAttribute('normal',new T.BufferAttribute(cat(b.n),3));q.setAttribute('uv',new T.BufferAttribute(cat(b.u),2));const k=new T.Mesh(q,m);k.receiveShadow=b.rec;if(m.blending==T.AdditiveBlending)k.renderOrder=2;out.add(k)}
  return out;
}

function buildEnv(){
  // 車体や肌に映り込む夜の街
  const c=canvas(1024,512,(g,w,h)=>{const G=g.createLinearGradient(0,0,0,h);G.addColorStop(0,'#05080f');G.addColorStop(.5,'#1a2029');G.addColorStop(.52,'#0c0e11');G.addColorStop(1,'#060708');g.fillStyle=G;g.fillRect(0,0,w,h);
    for(let i=0;i<120;i++){const x=hash(i)*w,y=h*(.3+hash(i+50)*.2),s=3+hash(i+9)*14;g.fillStyle=['#ffcf8c','#fff0d0','#ffb163','#cfe2f2','#e0533a'][hash(i+77)*5|0];g.globalAlpha=.35+hash(i+3)*.6;g.fillRect(x,y,s,s*(.6+hash(i+4)*1.8))}
    g.globalAlpha=1;for(let i=0;i<7;i++){const x=(i+.5)*w/7,G=g.createRadialGradient(x,150,0,x,150,46);G.addColorStop(0,'#fff');G.addColorStop(.2,'#ffe1ae');G.addColorStop(1,'#ffce8800');g.fillStyle=G;g.fillRect(x-50,100,100,100)}});
  const bl=canvas(1024,512,g=>{g.filter='blur(5px)';g.drawImage(c,0,0)});const t=ctex(bl);t.mapping=T.EquirectangularReflectionMapping;const p=new T.PMREMGenerator(R);env=p.fromEquirectangular(t).texture;p.dispose();
}
function buildCar(){
  car=new T.Group();car.position.x=LANE;scene.add(car);
  const paint=new T.MeshPhysicalMaterial({color:0x0a0f18,roughness:.4,metalness:.5,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.5});
  const g=new T.PlaneGeometry(1.62,1.0,40,24);g.rotateX(-Math.PI/2);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),u=(.5-z);let y=.93-Math.pow(Math.abs(x)/.81,4)*.1-Math.pow(u,2.6)*.15;y+=.008*smooth(.3,.42,Math.abs(x));p.setY(i,y)}g.computeVertexNormals();
  const front=new T.Group();front.visible=false;car.add(front); // ボンネット、計器盤、ハンドルは画面をふさぐので出さない
  mesh(g,paint,0,0,-1.32,front);
  const cl=std({color:0x17181a,roughness:.75,envMapIntensity:.35}),dash=new T.Shape();dash.moveTo(-.1,0);dash.lineTo(.42,0);dash.quadraticCurveTo(.47,.0,.45,-.09);dash.lineTo(.4,-.4);dash.lineTo(-.1,-.4);
  const dg=new T.ExtrudeGeometry(dash,{depth:1.56,bevelEnabled:false,curveSegments:10});dg.rotateY(-Math.PI/2);mesh(dg,cl,.78,.985,-.86,front);
  mesh(box(.42,.07,.3),cl,.36,1.02,-.6,front);
  const wh=mesh(new T.TorusGeometry(.185,.016,14,60),std({color:0x101112,roughness:.55}),.36,.93,-.42,front);wh.rotation.x=-.45;mesh(box(.34,.045,.02),cl,0,-.01,0,wh);mesh(new T.CylinderGeometry(.055,.06,.03,24),cl,0,0,0,wh).rotation.x=Math.PI/2;
  for(const s of[-1,1]){const a=mesh(box(.07,1.05,.09),cl,s*.8,1.35,-.62,car);a.rotation.x=.72;a.rotation.z=s*.1}
  mesh(box(1.7,.06,.5),cl,0,1.74,-.12,car);
  // 客の側のドアと窓。停まって左を向いたときだけ見える
  const dr=new T.Group(),px=-.8;mesh(box(.09,.62,1.75),cl,px,.6,.6,dr);mesh(box(.13,.05,1.75),cl,px+.02,.935,.6,dr);mesh(box(.1,.09,1.9),cl,px,1.75,.6,dr);mesh(box(.09,.95,.1),cl,px,1.3,1.42,dr).rotation.x=.25;mesh(box(.09,.9,.1),cl,px,1.33,-.2,dr);
  mesh(box(.05,.07,.26),cl,px+.07,.84,.45,dr);mesh(box(.02,.02,.12),mats.steel,px+.1,.86,.62,dr);
  const gl=mesh(new T.PlaneGeometry(1.7,.85),new T.MeshStandardMaterial({color:0x8fa6b4,transparent:true,opacity:.07,roughness:.05,envMapIntensity:3,depthWrite:false}),px,1.33,.6,dr);gl.rotation.y=Math.PI/2;gl.renderOrder=4;
  // 汚れと水滴のついた窓ガラス。全体にうっすら汚れ、手でぬぐった跡(h)のところだけ客の目元がくっきり見える。r: 汚れの濃さ、g: 水滴の光、b: 街灯の映り込み
    // 土ぼこりのむら。粗い雑音から細かい雑音へ重ねる
  const dust=(q,w,h,s)=>{q.imageSmoothingQuality='high';for(let k=0,n=4;k<7;k++,n*=2){const c=canvas(n*2,n,(g,a,b)=>{const d=g.createImageData(a,b);for(let i=0;i<a*b;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=hash(i*1.37+k*71+s)*255;d.data[i*4+3]=255}g.putImageData(d,0,0)});q.globalAlpha=k?.42-k*.035:1;q.drawImage(c,0,0,w,h)}q.globalAlpha=1};
  const grime=canvas(1024,512,(q,w,h)=>{dust(q,w,h,3);q.globalCompositeOperation='multiply';q.fillStyle='rgb(255,110,0)';q.fillRect(0,0,w,h);q.globalCompositeOperation='source-over';
    q.lineCap='round';for(let i=0;i<30;i++){let x=hash(i+11)*w,y=hash(i+31)*h*.6;const e=y+60+hash(i+7)*260;q.strokeStyle=`rgba(50,15,0,${.12+hash(i+3)*.25})`;q.lineWidth=1+hash(i)*3.5;q.beginPath();q.moveTo(x,y);while(y<e){y+=14;x+=(hash(y+i)-.5)*5;q.lineTo(x,y)}q.stroke()}
    for(let i=0;i<900;i++){const x=hash(i+.3)*w,y=hash(i+.7)*h,r=.8+Math.pow(hash(i+.5),5)*8,a=.1+hash(i+.9)*.3;q.beginPath();q.ellipse(x,y,r,r*(.8+hash(i+.1)*.45),hash(i)*3,0,TAU);q.fillStyle=`rgba(70,25,0,${a*.6})`;q.fill();q.strokeStyle=`rgba(200,150,0,${a})`;q.lineWidth=.6+hash(i+.2);q.stroke()} // 雨粒が乾いた輪じみ
    q.globalCompositeOperation='lighter';for(const[x,y,r]of[[150,120,110],[330,70,60],[880,110,90],[760,60,45]]){const G=q.createRadialGradient(x,y,0,x,y,r);G.addColorStop(0,'rgba(0,0,255,.7)');G.addColorStop(.25,'rgba(0,0,255,.25)');G.addColorStop(1,'rgba(0,0,255,0)');q.fillStyle=G;q.fillRect(x-r,y-r,r*2,r*2)}});
  car.pane=mesh(new T.PlaneGeometry(1.7,.85),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{m:{value:ctex(grime,false,[1,1])},h:{value:new T.Vector2(.6,.4)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform sampler2D m;uniform vec2 h;
void main(){vec3 d=texture2D(m,u).rgb;vec2 p=(u-h)*vec2(2.,1.);float n=smoothstep(.28,.72,d.r),st=smoothstep(.3,.7,texture2D(m,vec2(p.x*.22+.4,(p.y+p.x*.16)*2.4+.5)).r);float e=length(vec2(p.x,p.y+p.x*.16)/vec2(.23,.085))+(d.r-.5)*.5+(st-.5)*.5;float c=1.-smoothstep(.65,1.3,e);
float low=1.-smoothstep(.05,.8,u.y);
vec3 k=mix(vec3(.017,.018,.018),vec3(.085,.071,.053),n*(.45+.55*low))+vec3(.14,.12,.09)*max(0.,d.g-.3)+vec3(.42,.2,.07)*d.b*(.2+.35*n);float a=mix(.12+.16*n+.16*low,.03+.07*st+.04*n,c);
vec2 q=min(u,1.-u)*vec2(2.,1.);float s=1.-smoothstep(.035,.06,min(q.x,q.y));gl_FragColor=vec4(mix(k,vec3(.006),s),mix(a,1.,s));}`}),px+.005,1.33,.6,dr);car.pane.rotation.y=Math.PI/2;car.pane.renderOrder=4.4;
  // フロントガラス。ワイパーの届かない縁と下のほうに土ぼこりが残る
  mesh(new T.PlaneGeometry(2,1),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{m:{value:car.pane.material.uniforms.m.value}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform sampler2D m;
void main(){vec3 d=texture2D(m,u).rgb;float n=smoothstep(.3,.72,d.r);vec2 p=(u-.5)*vec2(2.,1.);float r=min(length(p-vec2(-.42,-.52)),length(p-vec2(.3,-.52)));
float o=smoothstep(.68,.82,r+(d.r-.5)*.12),low=1.-smoothstep(.1,.4,u.y);float a=.03+.07*n+o*(.12+.3*n)+low*.16*n;a*=smoothstep(0.,.3,u.y);
gl_FragColor=vec4(vec3(.06,.051,.04)*(.6+.8*n),a);}`}),0,1.4,-.95,car).renderOrder=3;
  // 雨のときの窓。ワイパーが通るたびに粒が消え、また溜まっていく。腕の付け根と振れ角は shader と合わせる
  car.wet=mesh(new T.PlaneGeometry(2,1),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},a:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform float t,a;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float since(vec2 p,vec2 c){vec2 d=p-c;if(length(d)>.86)return 9.;float g=atan(d.y,-d.x);if(g<0.||g>2.3)return 9.;float k=acos(1.-2.*g/2.3)/6.28318*2.1;return min(mod(t-k,2.1),mod(t-2.1+k,2.1));}
vec4 drops(vec2 p,float n,float sw,float sd){vec2 q=p*n,i=floor(q),f=fract(q)-.5;float h=hs(i+sd),r=.12+.26*h*h;vec2 c=(vec2(hs(i+sd+3.),hs(i+sd+7.))-.5)*(.9-2.*r);vec2 d=(f-c)*vec2(1.15,.9);float on=step(hs(i+sd+11.),a*.85)*smoothstep(h*1.5,h*1.5+.12,sw),e=length(d)/r;
float m=on*(1.-smoothstep(.8,1.,e));return vec4(vec3(.05+.34*smoothstep(.1,.9,-d.y/r)+.5*(1.-smoothstep(.0,.3,length(d/r-vec2(-.25,.4))))),m);}
void main(){vec2 p=(u-.5)*vec2(2.,1.);float sw=min(since(p,vec2(-.42,-.52)),since(p,vec2(.3,-.52)));vec4 k=drops(p,26.,sw,1.),l=drops(p+3.3,58.,sw,5.);k=mix(l,k,step(.01,k.a));
float film=a*.1*(1.-smoothstep(0.,.25,sw));gl_FragColor=vec4(mix(vec3(.13,.15,.17),k.rgb*vec3(.72,.8,.9),k.a),max(k.a*.5,film)*smoothstep(0.,.22,u.y));}`}),0,1.4,-.94,car);car.wet.renderOrder=3.2;
  const wm=new T.MeshBasicMaterial({color:0x020203,fog:false});car.wipers=[-.42,.3].map(x=>{const g=new T.Group();g.position.set(x,.88,-.955);const b=mesh(box(.84,.012,.008),wm,-.42,0,0,g);b.renderOrder=3.3;car.add(g);return g});
  // 客の息で曇った窓。下のほうだけ曇り、少しずつ晴れる
  const fogC=canvas(512,256,(q,w,h)=>{const G=q.createLinearGradient(0,h*.5,0,h);G.addColorStop(0,'#ffffff00');G.addColorStop(.6,'#ffffff99');G.addColorStop(1,'#ffffffe6');q.fillStyle=G;q.fillRect(0,0,w,h);q.globalCompositeOperation='destination-out';for(let i=0;i<34;i++){const x=hash(i+11)*w,y=hash(i+31)*h*.6;q.globalAlpha=.12+hash(i+5)*.25;q.fillRect(x,y,1.5+hash(i)*2.5,30+hash(i+7)*120)}});
  car.breath=mesh(new T.PlaneGeometry(1.7,.85),new T.MeshBasicMaterial({map:ctex(fogC),color:0x56626a,transparent:true,opacity:0,depthWrite:false,fog:false}),px+.01,1.33,.6,dr);car.breath.rotation.y=Math.PI/2;car.breath.renderOrder=4.5;
  // 窓ごしに吐きかけた息。口元から白く広がり、縁から消えていく。目元はうっすら残す
  car.puff=mesh(new T.PlaneGeometry(1.7,.85),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{m:car.pane.material.uniforms.m,h:car.pane.material.uniforms.h,a:{value:0},r:{value:.1}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform sampler2D m;uniform vec2 h;uniform float a,r;
void main(){vec3 d=texture2D(m,u).rgb;vec2 p=(u-h+vec2(0.,.15))*vec2(2.,1.);float e=length(p*vec2(.85,1.))/r+(d.r-.5)*.45;float f=1.-smoothstep(.25,1.,e);
gl_FragColor=vec4(vec3(.42,.47,.5)*(.85+.3*d.r),f*a*(.88-.3*smoothstep(.2,.6,d.g)));}`}),px+.012,1.33,.6,dr);car.puff.rotation.y=Math.PI/2;car.puff.renderOrder=4.6;
  {const l=new T.PointLight(0xff8a1c,0,8,1.3);scene.add(l);car.wink={l,a:0}}
  dr.visible=false;car.add(dr);car.door=dr;car.dome=new T.PointLight(0xc9dcc4,0,2.6,1.3);car.dome.position.set(-.42,.86,.42);car.add(car.dome);
  // 料金メーター
  const mt=canvas(256,96,(q,w,h)=>{q.fillStyle='#0a0202';q.fillRect(0,0,w,h)});car.meter=ctex(mt);const mm=mesh(box(.17,.065,.05),[cl,cl,cl,cl,new T.MeshBasicMaterial({map:car.meter}),cl],-.06,1.03,-.52,front);mm.rotation.y=.35;
  // 防眩ミラー
  const sh=(w,h,r)=>{const s=new T.Shape(),x=w/2,y=h/2;s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.absarc(x-r,-y+r,r,-Math.PI/2,0);s.lineTo(x,y-r);s.absarc(x-r,y-r,r,0,Math.PI/2);s.lineTo(-x+r,y);s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);s.lineTo(-x,-y+r);s.absarc(-x+r,-y+r,r,Math.PI,1.5*Math.PI);return s};
  const rm=new T.Group();const hs=mesh(new T.ExtrudeGeometry(sh(.262,.142,.03),{depth:.02,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:4}),std({color:0x0d0e0f,roughness:.35}),0,0,-.024,rm);mesh(new T.CylinderGeometry(.01,.01,.12,10),cl,0,.11,-.03,rm);
  cabRT=new T.WebGLRenderTarget(960,500,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(960,500,T.UnsignedIntType)});const sg=new T.ShapeGeometry(sh(.25,.13,.026),12),u=sg.attributes.uv,q=sg.attributes.position;for(let i=0;i<u.count;i++)u.setXY(i,q.getX(i)/.25+.5,q.getY(i)/.13+.5);
  mirrorMesh=mesh(sg,new T.MeshBasicMaterial({map:cabRT.texture,fog:false}),0,0,.003,rm);rm.position.set(.02,1.6,-.52);rm.lookAt(V(EYE.x-LANE,EYE.y,EYE.z));rm.rotateY(-.03);const vl=mesh(new T.PlaneGeometry(6,4),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0,depthWrite:false,fog:false}),0,0,-.07,rm);vl.renderOrder=5;car.veil=vl;car.add(rm);car.mirror=rm;
}
function buildCab(){
  cab=new T.Scene();cab.background=C('#07090c');cab.environment=env;
  const cl=std({color:0x0f0e0e,roughness:.6,envMapIntensity:.5,normalMap:mats.wallN,normalScale:new T.Vector2(.1,.1)}),trim=std({color:0x08090b,roughness:.8,envMapIntensity:.3});
  const rb=(w,h,d,r)=>{const s=new T.Shape(),x=w/2-r,y=h/2-r;s.absarc(x,y,r,0,Math.PI/2);s.absarc(-x,y,r,Math.PI/2,Math.PI);s.absarc(-x,-y,r,Math.PI,1.5*Math.PI);s.absarc(x,-y,r,1.5*Math.PI,TAU);const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:5,curveSegments:10});g.computeVertexNormals();return g};
  for(const x of[-.44,.44])mesh(rb(.8,.72,.14,.1),cl,x,.72,-.42,cab).receiveShadow=true;
  for(const x of[-.44,.44])mesh(rb(.26,.17,.07,.05),cl,x,1.2,-.36,cab);
  mesh(box(3,.05,.7),trim,0,1.06,-.72,cab);mesh(box(3,.3,.6),trim,0,1.72,-.6,cab);for(const s of[-1,1]){mesh(box(.3,1.6,1.2),trim,s*1.05,1.1,-.5,cab);mesh(box(.14,.8,.1),trim,s*.82,1.35,-.95,cab).rotation.z=s*.35}
  const bk=canvas(1024,320,(g,w,h)=>{g.fillStyle='#0a0e14';g.fillRect(0,0,w,h);g.filter='blur(3px)';for(let i=0;i<90;i++){const r=6+hash(i)*20,x=hash(i+20)*w,y=h*(.28+hash(i+40)*.5);g.fillStyle=['#ffc27a','#ffe7bf','#ff9a4d','#cfe2f2','#ff4a36'][hash(i+60)*5|0];g.globalAlpha=.16+hash(i+80)*.5;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()}});
  cab.back=mesh(new T.PlaneGeometry(3.4,1.06),new T.MeshBasicMaterial({map:ctex(bk)}),0,1.42,-1.6,cab);
  const k=new T.SpotLight(0xffd9ab,2.6,6,.7,.7,1.2);k.position.set(.5,1.72,.75);k.target.position.set(0,1.05,-.2);k.castShadow=true;k.shadow.mapSize.set(1024,1024);k.shadow.bias=-.0006;k.shadow.normalBias=.01;cab.add(k,k.target);cab.key=k;
  cab.rim=new T.PointLight(0x9fc4ff,.9,4,1.5);cab.rim.position.set(-.8,1.5,-.9);cab.add(cab.rim);cab.low=new T.PointLight(0xc4e0d8,0,2.2,1.4);cab.low.position.set(.12,.86,1.12);cab.add(cab.low);cab.fill=new T.HemisphereLight(0x8c97a8,0x2a2018,.4);cab.add(cab.fill);
  cabCam=new T.PerspectiveCamera(23,960/500,.05,20);cabCam.position.set(0,1.28,1.35);cabCam.lookAt(0,1.13,-.2);
}
const SK=n=>n=='skin'||n=='face';
const FL=`varying vec2 u;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 p=u*2.-1.;p.y+=.45;float w=(n(vec2(p.x*2.,p.y*2.-t*1.7))-.5)*(p.y+.4)*.75;p.x+=w;float r=length(vec2(p.x,p.y<0.?p.y:p.y*.42))/.42;float a=smoothstep(1.,0.,r);vec3 c=mix(vec3(.05,.25,1.),vec3(.5,.95,1.),smoothstep(.1,.6,a));c=mix(c,vec3(1.),smoothstep(.55,.95,a));gl_FragColor=vec4(c*.9,a*a*(3.-2.*a));}`;
function buildExtras(){
  // 客のそばの街灯。影はこの光で落ちる
  lampRig=new T.Group();mesh(new T.CylinderGeometry(.06,.09,5.6,12),mats.dark,-1.15,2.8,-2.3,lampRig);mesh(box(1.3,.06,.07),mats.dark,-.55,5.6,-2.3,lampRig);mesh(box(.6,.06,.2),mats.lamp,.05,5.55,-2.3,lampRig);
  const s=new T.SpotLight(0xffd3a0,4.6,13,.62,.6,1.1);s.position.set(.05,5.5,-2.3);s.target.position.set(.15,0,.5);s.castShadow=true;s.shadow.mapSize.set(1024,1024);s.shadow.camera.near=1.5;s.shadow.camera.far=9;s.shadow.bias=-.0004;s.shadow.normalBias=.012;s.shadow.radius=2.5;lampRig.add(s,s.target);lampRig.spot=s;
  const beam=new T.Mesh(new T.ConeGeometry(2.5,5.3,40,1,true),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:'varying float y;varying vec3 n,v;void main(){y=uv.y;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying float y;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.5);gl_FragColor=vec4(vec3(1.,.8,.55)*.16*f*y*y,1.);}'}));beam.position.set(.1,2.95,-1.6);beam.rotation.x=.18;lampRig.add(beam);lampRig.beam=beam;scene.add(lampRig);
  puddle=new T.Group();const wat=mesh(new T.CircleGeometry(.62,48),std({color:0x020304,roughness:.03,metalness:.2,envMapIntensity:2.6,transparent:true,opacity:.86}),0,.158,.12,puddle);wat.rotation.x=-Math.PI/2;wat.scale.y=.62;
  drips=new T.InstancedMesh(new T.SphereGeometry(.0058,8,6),new T.MeshStandardMaterial({color:0xcfe4ee,roughness:.02,envMapIntensity:4,emissive:0x1a2226}),46);puddle.add(drips);scene.add(puddle);
  for(let i=0;i<2;i++){const m=new T.ShaderMaterial({uniforms:{t:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:FL});flames.push(mesh(new T.PlaneGeometry(.5,.75),m,0,0,0,scene))}
  flameL=new T.PointLight(0x4aa8ff,0,5,1.6);scene.add(flameL);
  // 客の手前に置く物。遠くでは足元を隠し、近づくと横にずれて見えてくる。PLACES と同じ並び
  const bd=std({roughness:.8,map:ctex(canvas(192,256,(g,w,h)=>{g.fillStyle='#8f897b';g.fillRect(0,0,w,h);g.strokeStyle='#3a1512';g.lineWidth=8;g.strokeRect(8,8,w-16,h-16);g.fillStyle='#5a1410';g.font='700 62px "Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';g.textAlign='center';g.textBaseline='middle';g.fillText('本日',w/2,85);g.fillText('終了',w/2,168)}))});
  props=[
    q=>{mesh(box(.6,.84,.07),bd,0,.42,0,q).rotation.x=-.12;for(const[x,z]of[[-.2,-.28],[.16,-.3]])mesh(new T.SphereGeometry(.22,14,10),mats.rubber,x,.2,z,q)},
    q=>{mesh(box(.46,.8,.28),mats.stone,0,.4,0,q);for(let k=0;k<4;k++)mesh(new T.PlaneGeometry(.85,.7),mats.grass,0,.33,-.24+k*.16,q)},
    q=>{mesh(cyl(.3,.3,.86,24),mats.red,0,.43,0,q);for(const y of[.25,.6])mesh(cyl(.305,.305,.1,24),mats.paint,0,y,0,q)},
    q=>{mesh(box(.62,.4,.5),mats.wood,0,.2,0,q);mesh(box(.58,.4,.46),mats.wood,.01,.61,0,q).rotation.y=.12},
    q=>{mesh(box(.64,.2,.6),mats.stone,0,.1,0,q);mesh(box(.54,.66,.4),mats.stone,0,.53,0,q)}
  ].map(f=>{const q=new T.Group();f(q);q.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});q.position.set(0,.15,1.7);q.visible=false;lampRig.add(q);return q});
  // 客のうしろに立つ人影。人間の客にも出る
  decoy=mesh(new T.PlaneGeometry(.68,1.7),mats.woman.clone(),-.95,1,-1.6,lampRig);decoy.visible=false;
  // 反対側の歩道に立ち、近づくと消える人影
  for(let i=0;i<CHUNKS;i++)watch.push(mesh(new T.PlaneGeometry(.68,1.7),mats.woman.clone(),4.6,1,0,scene));
}

async function load(on){
  const files=[...['asphalt','asphalt_n','paving','paving_n','wall','wall_n'].map(n=>['tex/'+n+'.jpg',n,260]),...Object.keys(PEOPLE).map(n=>['people/'+n+'.glb',n,PEOPLE[n]]),...Object.keys(PEOPLE).flatMap(n=>[['_dead',90],['_bump',70],['_deadskin',20]].map(([q,k])=>['people/'+n+q+'.webp',n+q,k])),['people/eye_dead.webp','eye_dead',9]],total=files.reduce((s,f)=>s+f[2]*1024,0),got={};
  const tick=()=>on(Math.min(.99,Object.values(got).reduce((a,b)=>a+b,0)/total));
  const grab=async([u,n])=>{const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);const rd=r.body.getReader(),b=[];let k=0;for(;;){const{done,value}=await rd.read();if(done)break;b.push(value);k+=value.length;got[n]=k;tick()}const a=new Uint8Array(k);k=0;for(const x of b){a.set(x,k);k+=x.length}return a.buffer};
  const bufs=await Promise.all(files.map(grab));
  await Promise.all(files.map(async([u,n],i)=>{if(u.endsWith('.glb'))return;const m=new Image();m.src=URL.createObjectURL(new Blob([bufs[i]],{type:u.endsWith('.jpg')?'image/jpeg':'image/webp'}));await m.decode();imgs[n]=m}));
  init();
  const bm=window.createImageBitmap;window.createImageBitmap=undefined;const L=new T.GLTFLoader();window.createImageBitmap=bm;
  for(let i=0;i<files.length;i++){const[u,n]=files[i];if(!u.endsWith('.glb'))continue;window.createImageBitmap=undefined;const g=await new Promise((a,b)=>L.parse(bufs[i],'',a,b));window.createImageBitmap=bm;person(n,g.scene)}
  on(1);
}
// 影だけを薄くしていくための材質
const depthM=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});depthM.onBeforeCompile=q=>{q.uniforms.shd=shd;gaitOn(q);q.fragmentShader=q.fragmentShader.replace('void main() {','uniform float shd;void main() {if(fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))<shd)discard;')};depthM.clone=()=>depthM;
function person(n,g){
  const dt=(q,c)=>{const t=tex(n+q,c,1,1);t.flipY=false;return t},dead={face:dt('_dead',true),skin:dt('_deadskin',true)},bump=dt('_bump',false);deadEye??=(()=>{const t=tex('eye_dead',true,1,1);t.flipY=false;return t})();const p={g,m:[],dead,pre:new T.Group()},skinM=new T.MeshBasicMaterial({colorWrite:false,transparent:true});skinM.onBeforeCompile=gaitOn;
  g.traverse(o=>{if(!o.isMesh)return;const s=o.material,k=o.name;const m=new T.MeshStandardMaterial({name:k,map:s.map,color:s.color,roughness:s.roughness,alphaTest:s.alphaTest,transparent:s.transparent,side:s.side,depthWrite:!(k=='strand'||k=='veil'),envMapIntensity:k=='eye'?1.6:SK(k)?.55:.4});if(m.map)m.map.anisotropy=8;
    if(k=='face'){m.bumpMap=bump;m.bumpScale=.0022} // 毛穴、しわ、唇の縦じわ
    if(k=='cloth'){m.normalMap=mats.wallN;m.normalScale.set(.12,.12)}
    m.userData={c:m.color.clone(),r:m.roughness,a:m.alphaTest,t:m.transparent,map:m.map};m.onBeforeCompile=q=>{q.uniforms.cut=cut;gaitOn(q);q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nvarying float wy;').replace('#include <project_vertex>','#include <project_vertex>\nwy=(modelMatrix*vec4(transformed,1.)).y;');q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nvarying float wy;uniform float cut;').replace('#include <dithering_fragment>','#include <dithering_fragment>\nfloat lift=max(0.,cut-1.),fd=mix(1.,smoothstep(.2+lift,.4+lift*1.6,wy),min(cut,1.));if(fd<.02)discard;gl_FragColor.a*=fd;')};
    o.customDepthMaterial=depthM;o.material=m;o.castShadow=!s.transparent;o.receiveShadow=true;o.frustumCulled=false;o.renderOrder=k=='strand'||k=='veil'?1.3:1;p.m.push(o)});
  // 透ける体の奥の面が見えないよう、先に奥行きだけ描く
  for(const o of p.m)if(!o.material.transparent&&!o.name.startsWith('collar')){const q=new T.Mesh(o.geometry,skinM);q.name=o.name;q.scale.copy(o.scale);q.morphTargetInfluences=o.morphTargetInfluences;q.renderOrder=.5;q.frustumCulled=false;p.pre.add(q)}
  p.pre.visible=false;g.add(p.pre);
  // 目の位置。黒い眼窩と、車内での顔の高さ合わせに使う
  const eye=p.m.find(o=>o.name=='eye'),ep=eye.geometry.attributes.position,MA=eye.geometry.morphAttributes.position,md=MA[1],k=eye.scale.x;p.sock=[];
  for(const seat of[0,1]){const gr=new T.Group(),pt=[];for(let i=0;i<ep.count;i++)pt.push(V(ep.getX(i)+seat*md.getX(i),ep.getY(i)+seat*md.getY(i),ep.getZ(i)+seat*md.getZ(i)).multiplyScalar(k));
    const mid=pt.reduce((a,q)=>a+q.x,0)/pt.length,yaw=seat?0:.24;
    for(const s of[-1,1]){const bb=new T.Box3().setFromPoints(pt.filter(q=>(q.x-mid)*s>0)),c=bb.getCenter(V(0,0,0)),e=mesh(new T.SphereGeometry(1,24,16),std({color:0x000000,roughness:.5,envMapIntensity:.12}),c.x+Math.sin(yaw)*(seat?.012:.014),c.y+(seat?-.0005:.0012),c.z+Math.cos(yaw)*(seat?.012:.014),gr);e.scale.set(.0165,seat?.0118:.0125,.0075);e.rotation.y=yaw+s*.2;const tl=new T.Vector3();let n=0,lo=0;for(let i=0;i<ep.count;i++)if((pt[i].x-mid)*s>0){tl.x+=MA[5].getX(i);tl.y+=MA[5].getY(i);tl.z+=MA[5].getZ(i);lo+=MA[2].getY(i);n++}e.userData={p:e.position.clone(),d:tl.multiplyScalar(k/n)};if(seat){p.eyeY=c.y;p.eyeS=c.y+lo*k/n}}
    gr.visible=false;g.add(gr);p.sock.push(gr)}
g.visible=false;scene.add(g);people[n]=p;
}
// 雪の夜。白い息、降る雪、雪をかぶった地面
let breath=[],snowM=null,snowMap=null,snowOn=false;
function buildSnow(){
  const m=pool(225,235,245,1);m.fog=false;for(let i=0;i<7;i++){const b=mesh(new T.PlaneGeometry(1,1),m.clone(),0,0,0,scene);b.visible=false;b.renderOrder=2.4;breath.push(b)}
  const N=2600,p=new Float32Array(N*12),e=new Float32Array(N*8),ix=[];for(let i=0;i<N;i++){const a=[hash(i+.23),hash(i+.51),hash(i+.87)];for(let k=0;k<4;k++){p.set(a,(i*4+k)*3);e.set([k%2?1:-1,k>1?1:-1],(i*4+k)*2)}ix.push(i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('e',new T.BufferAttribute(e,2));g.setIndex(ix);
  snowM=mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},z:{value:0},c:{value:new T.Vector3()}},vertexShader:`attribute vec2 e;uniform float t,z;uniform vec3 c;varying float o;varying vec2 q;
void main(){vec3 s=position;q=e;float sp=.8+.5*s.x;vec3 p=vec3((fract(s.x*7.31+s.y)-.5)*18.+sin(t*.8+s.z*40.)*.35,7.*fract(s.y-t*sp/7.),4.-26.*fract(s.z-z/26.));p.x+=c.x;
vec4 v=viewMatrix*vec4(p,1.);float d=-v.z;v.xy+=e*(.012+.016*s.z);o=(1.-smoothstep(14.,25.,d))*smoothstep(.6,1.8,d)*(.5+.5*smoothstep(1.,5.,p.y));
if(abs(p.x-c.x)<1.25&&p.z>-2.4)o=0.;gl_Position=projectionMatrix*v;}`,fragmentShader:'varying float o;varying vec2 q;void main(){float a=o*(1.-smoothstep(.25,1.,length(q)));if(a<.01)discard;gl_FragColor=vec4(vec3(.62,.66,.72),a*.85);}'}),0,0,0,scene);snowM.frustumCulled=false;snowM.renderOrder=2.5;snowM.visible=false;
  snowMap=ctex(canvas(512,512,(g,w,h)=>{g.fillStyle='#dfe5ec';g.fillRect(0,0,w,h);for(let k=0;k<900;k++){const v=hash(k*1.7);g.fillStyle=v<.5?'#c2ccd8':'#f6f9fc';g.globalAlpha=.10+hash(k)*.16;g.beginPath();g.ellipse(hash(k*2.3)*w,hash(k*3.1)*h,6+hash(k*4.7)*34,4+hash(k*5.9)*15,hash(k)*3,0,TAU);g.fill()}}),true,[2,6]);
}
function snow(s,now){
  const on=!!s.snow;if(on&&!snowM)buildSnow();if(!snowM)return;snowM.visible=on&&s.mode!='mirror';const u=snowM.material.uniforms;u.t.value=now%900;u.z.value=(s.scroll*UNIT)%26;u.c.value.set(LANE,0,0);
  if(on!=snowOn){snowOn=on;for(const[k,c]of[['road',0x7d848c],['walk',0xc9ced6],['verge',0xc9ced6],['soil',0xb9bfc8]]){const m=mats[k];m.userData.m0??=m.map;m.userData.c0??=m.color.getHex();m.map=on?snowMap:m.userData.m0;m.color.set(on?c:m.userData.c0)}}
  if(on)scene.fog.density+=.006;
}
function breathe(o,s,gx,gy,gz,atDoor,amt,now){
  if(amt<.02||!breath.length)return;const hx=gx+(atDoor?.12:.1),hy=(atDoor?0:gy)+cur.eyeY-.1,dx=cam.position.x-hx,dz=cam.position.z-gz,L=Math.hypot(dx,dz),far=clamp(L/6,1,1.7),rx=dz/L,rz=-dx/L; // r は画面の右向き
  breath.forEach((b,i)=>{const n=breath.length,p=(now*.4+hash(o.id))%1*1.25-i*.055,a=p<0?0:smooth(0,.1,p)*(1-smooth(.35,1,p));b.visible=a>.02;const w=.05+p*.34;b.position.set(hx+dx/L*.14+rx*w,hy-.02+p*p*.1+Math.sin(i*2.1)*.015,gz+dz/L*.14+rz*w);b.scale.setScalar((.07+p*.24)*far*(1-i/n*.25));b.quaternion.copy(cam.quaternion);b.material.opacity=a*amt*(atDoor?.3:.42)});
}
// 対向車。こちら(+z)を向いて走ってくる
let onc=null;
function buildOnc(){
  const root=new T.Group(),kinds=[],blk=std({color:0x08090a,roughness:.7}),chrome=std({color:0x9aa0a4,roughness:.25,metalness:.9,envMapIntensity:1.4}),glass=new T.MeshStandardMaterial({color:0x05080b,roughness:.06,envMapIntensity:2.2,transparent:true,opacity:.72}),blk2=std({color:0x07090b,roughness:.12,envMapIntensity:.9}),seat=std({color:0x3a3834,roughness:.9}),lampM=new T.MeshBasicMaterial({color:C('#fff2d8').multiplyScalar(6),fog:false}),tail=new T.MeshBasicMaterial({color:C('#ff1c10').multiplyScalar(2.2),fog:false});
  const slab=(pts,w,m,g,b=.06)=>{const s=new T.Shape(pts.map(p=>new T.Vector2(p[0],p[1]))),e=new T.ExtrudeGeometry(s,{depth:w-b*2,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:6});e.translate(0,0,-(w-b*2)/2);e.rotateY(-Math.PI/2);return mesh(e,m,0,0,0,g)}; // 横顔(前が+)を車幅ぶん押し出す
  const make=(truck,col,sign)=>{const g=new T.Group(),paint=new T.MeshPhysicalMaterial({color:col,roughness:.35,metalness:.35,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.3}),w=truck?1.48:1.7,F=truck?1.65:2.2;
    if(truck){slab([[1.6,.35],[1.6,1.0],[1.32,1.75],[.35,1.78],[.35,.35]],w,paint,g);slab([[1.67,1.08],[1.445,1.68],[.5,1.7],[.5,1.08]],w-.14,blk2,g,.01);slab([[1.45,1.1],[1.28,1.6],[.55,1.62],[.55,1.1]],w+.02,blk2,g,.01);slab([[.25,.55],[.25,1.0],[-1.65,1.0],[-1.65,.55]],w,paint,g,.02);mesh(box(w,.18,3.1),blk,0,.42,0,g)}
    else{slab([[2.15,.32],[2.18,.62],[1.95,.8],[1.0,.92],[-1.6,.95],[-2.15,.85],[-2.15,.32]],w,paint,g);slab([[.95,.95],[.25,1.4],[-1.05,1.43],[-1.75,.96]],w-.2,sign?Object.assign(glass.clone(),{opacity:.3}):glass,g,.05);slab([[.2,1.4],[.1,1.46],[-1.0,1.48],[-1.12,1.41]],w-.24,paint,g,.03);for(const s of[-1,1]){mesh(box(.06,.7,.07),paint,s*(w/2-.13),1.18,.6,g).rotation.x=-1.0}
      for(const x of[-.38,.38]){mesh(box(.5,.62,.14),seat,x,.95,-.2,g);mesh(box(.26,.18,.1),seat,x,1.3,-.24,g)}}
    // 顔まわり。前照灯、グリル、番号札、バンパー
    for(const s of[-1,1]){const l=mesh(new T.SphereGeometry(.1,18,12),lampM,s*(w/2-.26),truck?.72:.68,F-.05,g);l.scale.set(1.35,.8,.5);mesh(box(.12,.12,.04),tail,s*(w/2-.16),.75,-(truck?1.68:2.2),g);mesh(box(.2,.13,.1),paint,s*(w/2+.09),truck?1.12:1.0,truck?1.35:.72,g);
      for(const z of truck?[1.05,-1.05]:[1.35,-1.35]){const t=mesh(new T.CylinderGeometry(.31,.31,.2,26),mats.rubber,s*(w/2-.09),.31,z,g);t.rotation.z=Math.PI/2;const h=mesh(new T.CylinderGeometry(.19,.19,.21,20),chrome,s*(w/2-.085),.31,z,g);h.rotation.z=Math.PI/2}}
    mesh(box(w*.5,.13,.05),blk,0,truck?.7:.66,F-.02,g);mesh(box(w*.52,.02,.06),chrome,0,truck?.7:.66,F,g);mesh(box(w*.96,.12,.1),truck?blk:paint,0,.42,F-.02,g);mesh(box(.34,.17,.02),std({color:0xc9ccc4,roughness:.6}),0,.45,F+.05,g);
    if(sign){const t=ctex(canvas(256,128,(q,a,b)=>{q.fillStyle='#ffb24a';q.fillRect(0,0,a,b);q.fillStyle='#4a0d06';q.font='900 104px "Hiragino Mincho ProN","Noto Serif CJK JP",serif';q.textAlign='center';q.textBaseline='middle';q.fillText(sign,a/2,b/2+6)})),m=new T.MeshBasicMaterial({map:t,color:C('#ffffff').multiplyScalar(1.5),fog:false});mesh(box(.5,.24,.16),std({color:0xb87a2e,roughness:.5}),0,1.6,-.35,g);mesh(new T.PlaneGeometry(.48,.23),m,0,1.6,-.265,g);
      // 運転席は空。後ろの席に、白い顔だけが見える
      const f=new T.Group();f.position.set(-.04,1.2,-.02);f.rotation.y=-.18;g.add(f);mesh(new T.SphereGeometry(.12,20,16),new T.MeshBasicMaterial({color:C('#c3d2d4').multiplyScalar(1.5)}),0,0,0,f).scale.set(.78,1.05,.8);const hr=mesh(new T.SphereGeometry(.15,18,14),new T.MeshBasicMaterial({color:0x010101}),0,.02,-.05,f);hr.scale.set(1,1.15,.9);mesh(box(.24,.3,.1),new T.MeshBasicMaterial({color:0x010101}),0,-.2,-.04,f);for(const s of[-1,1])mesh(new T.SphereGeometry(.03,10,8),new T.MeshBasicMaterial({color:0}),s*.04,.012,.088,f)}
    else{const dm=new T.MeshBasicMaterial({color:0x0b0d0f}),z=truck?.85:.02,y=truck?1.32:1.2;mesh(new T.SphereGeometry(.115,16,12),dm,.36,y,z,g);mesh(box(.4,.34,.2),dm,.36,y-.28,z,g)}
    g.visible=false;root.add(g);kinds.push(g)};
  make(false,0x23303c);make(true,0xb9bab4);make(false,0x0b0c10,'四');make(false,0x0b0c10,'六');
  // 灯りのにじみと、路面に伸びる映り込み
  const gl=[-1,1].map(s=>{const m=pool(255,238,205,1);m.fog=false;const p=mesh(new T.PlaneGeometry(1,1),m,s*.6,.7,2.3,root);p.renderOrder=2.6;return p}),
  st=[-1,1].map(s=>{const m=pool(255,232,195,.2);m.fog=false;const p=mesh(new T.PlaneGeometry(1.1,11),m,s*.58,.02,7,root);p.rotation.x=-Math.PI/2;p.renderOrder=1;return p});
  const L=new T.PointLight(0xffeccc,0,16,1.6);scene.add(L);root.position.x=-LANE+.1;root.visible=false;scene.add(root);onc={root,kinds,gl,st,L};
}
function oncoming(s,now){
  const o=s.onc,q=onc;q.root.visible=!!o&&s.mode!='mirror';q.L.intensity=0;if(!q.root.visible)return;
  q.kinds.forEach((k,i)=>k.visible=i==o.kind);if(o.kind<1)q.kinds[0].children[0].material.color.setHSL(hash(o.id)*.12+.55,hash(o.id+3)*.35,.07+hash(o.id+5)*.3);
  q.root.position.z=o.z;q.root.position.y=calm?0:Math.sin(now*11)*.006;const d=Math.max(1.2,-o.z),ahead=smooth(-1,-6,o.z),dim=o.kind>1?.55*(calm||hash(Math.floor(now*13))>.18?1:.25):1;
  // 遠いほど光だけが目立ち、すれ違う手前でいちばんまぶしい
  for(const g of q.gl){g.scale.setScalar(.7+Math.min(3.2,d*.055));g.material.opacity=ahead*dim*(.75-.35*smooth(30,8,d));g.quaternion.copy(cam.quaternion)}
  for(const g of q.st)g.material.opacity=ahead*dim*(.1+.1*(s.rain||0));
  q.L.position.set(q.root.position.x-.5,.95,o.z+3.2);q.L.intensity=dim*1.5*smooth(-26,-7,o.z)*smooth(4,-2,o.z);
}
// 雨粒。車のまわりだけに降らせ、車内には入れない
let rainM=null;
function buildRain(){
  const N=1500,p=new Float32Array(N*12),e=new Float32Array(N*8),ix=[];for(let i=0;i<N;i++){const a=[hash(i+.13),hash(i+.41),hash(i+.77)];for(let k=0;k<4;k++){p.set(a,(i*4+k)*3);e.set([k%2?1:-1,k>1?1:0],(i*4+k)*2)}ix.push(i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('e',new T.BufferAttribute(e,2));g.setIndex(ix);
  rainM=mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},z:{value:0},a:{value:0},l:{value:0},c:{value:new T.Vector3()}},vertexShader:`attribute vec2 e;uniform float t,z,a,l;uniform vec3 c;varying float o;
void main(){vec3 s=position;float sp=8.+2.*s.x;vec3 p=vec3((fract(s.x*7.31+s.y)-.5)*17.,7.*fract(s.y-t*sp/7.),4.-26.*fract(s.z-z/26.));p.x+=c.x;p.y+=e.y*.34;p.x+=e.y*.02;
vec4 v=viewMatrix*vec4(p,1.);float d=-v.z;v.x+=e.x*(.0022+d*.0006);o=(1.-smoothstep(12.,24.,d))*smoothstep(.5,1.6,d)*step(s.x,a)*(.75*l+.2+.3*smoothstep(3.,6.5,p.y));
if(abs(p.x-c.x)<1.25&&p.z>-2.4)o=0.;gl_Position=projectionMatrix*v;}`,fragmentShader:'varying float o;void main(){if(o<.01)discard;gl_FragColor=vec4(vec3(.5,.58,.68)*o*.5,1.);}'}),0,0,0,scene);rainM.frustumCulled=false;rainM.renderOrder=2.5;rainM.visible=false;
}
// 客の見た目を、手がかりに合わせて切りかえる。bust は車内（座った姿）
let cur=null,curKey='',deadEye;
// 客の現れ方。u: 街灯が消える前までの進み 0-1。返すのは [奥行きのずれ, 道沿いのずれ, 背中の向けぐあい]。人間もお化けも同じ中から出る
const WAYS=[
  u=>[-1.55*(1-smooth(0,1,u)),0,0],                                   // まっすぐ歩いてくる
  ()=>[0,0,0],                                                       // はじめから縁石の近くで待っている
  u=>[-1.55*(1-smooth(.5,.95,u)),0,0],                                // 奥でじっとしていて、急に駆け寄る
  u=>[-1.55*(1-smooth(0,1,u))+Math.sin(u*9)*.16*(1-u),Math.sin(u*7)*.5*(1-u),0], // ふらふらの千鳥足
  u=>[-1.55*(1-smooth(0,.25,u)*.35-smooth(.42,.62,u)*.3-smooth(.8,1,u)*.35),0,0], // 歩いては止まる
  u=>[-.35*(1-smooth(0,1,u)),-2.2*(1-smooth(0,1,u)),0],               // 歩道に沿ってこちらへ歩いてくる
  u=>[0,0,2.6*(1-smooth(.35,.9,u))]                                   // 背を向けて立ち、ゆっくり振り返る
];
let lastWays=[];
function pickWay(){const a=WAYS.map((_,i)=>i).filter(i=>!lastWays.includes(i)),w=a[Math.random()*a.length|0];lastWays=[...lastWays,w].slice(-3);return w}
const TC=new T.Color(),HEAD=/^(face|hair|brow|lash|eye|teeth|strand|veil)$/;
function dress(o,bust,scare){
  const key=o?[o.id,bust,scare].join():'';if(key==curKey)return;curKey=key;
  if(cur){cur.g.visible=false}cur=o&&people[o.fit];if(!cur)return;
  const t=bust?null:o.tell,g=cur.g;(bust?cab:scene).add(g);g.visible=true;cut.value=0;const pl=o.plain&&!bust,dd=scare||pl;cur.pre.visible=t=='clear'||pl;cur.sock[0].visible=false;cur.sock[1].visible=false;
  for(const k of cur.m){const m=k.material,u=m.userData,see=t=='clear'||t=='nofeet'||pl;
    m.color.copy(u.c);if(o.tint&&(k.name=='cloth'||k.name=='obi'))m.color.multiply(TC.setHSL(...o.tint));if(HEAD.test(k.name))k.visible=!(o.kind=='headless'&&!bust);if(SK(k.name))m.color.multiplyScalar(.72);m.roughness=u.r;m.map=u.map;if(m.bumpMap)m.bumpScale=.0022;m.emissive.set(0);m.opacity=1;m.alphaTest=u.a*m.opacity;const tr=u.t||see;if(m.transparent!=tr){m.transparent=tr;m.needsUpdate=true}
    m.envMapIntensity=k.name=='eye'?1.6:SK(k.name)?.55:.4;
    if(k.name=='eye'&&dd){m.map=deadEye;m.color.setScalar(.6);m.roughness=.05;m.envMapIntensity=2}if((k.name=='eye')&&(!!m.map!=!!k.had)){k.had=!!m.map;m.needsUpdate=true}
    if(SK(k.name)&&(dd||bust&&o.ride)){m.map=cur.dead[k.name];if(m.bumpMap)m.bumpScale=.0032;m.color.setScalar(.8);m.roughness=.46}if(k.name=='veil')k.visible=!!dd&&!(o.kind=='headless'&&!bust)&&!(bust&&o.sc==1);
    k.castShadow=!u.t;if(k.name.startsWith('collar'))k.visible=(k.name[6]=='L')==!!o.ghost;
    const w=k.morphTargetInfluences;w[0]=0;w[1]=bust?1:0;w[2]=scare?1:0;w[3]=0;w[4]=0;w[5]=0}
  for(const q of cur.pre.children)q.visible=!(o.kind=='headless'&&!bust&&HEAD.test(q.name));
  R.shadowMap.needsUpdate=true;
}

// ---- 街の外の風景。客を乗せてドアをロックするたび、暗転の間に全部の区画が入れかわる
// c,i は、その場所で道を照らす光の色と強さ
const PLACES=[{c:0xffb873,i:.6},{c:0x7f9fd0,i:.3},{c:0xff8a35,i:.75},{c:0xffb873,i:.5},{c:0x7f9fd0,i:.28}]; // 商店街、田んぼ、トンネル、海沿い、墓地
const cyl=(a,b,h,n=10)=>new T.CylinderGeometry(a,b,h,n);
function buildWild(){
  const blades=(cols,n)=>canvas(512,128,(g,w,h)=>{g.lineCap='round';for(let k=0;k<n;k++){const x=hash(k*1.3)*w,l=h*(.35+hash(k*2.1)*.58),b=(hash(k*3.7)-.5)*46;g.strokeStyle=cols[hash(k*5.3)*cols.length|0];g.lineWidth=2.5+hash(k)*2.5;for(const o of[-w,0,w]){g.beginPath();g.moveTo(x+o,h);g.quadraticCurveTo(x+o,h-l*.6,x+o+b,h-l);g.stroke()}}});
  const leaf=(c,rep)=>{const m=ctex(c,true,[rep,1]);m.wrapT=T.ClampToEdgeWrapping;return std({map:m,alphaTest:.35,side:T.DoubleSide,roughness:1,envMapIntensity:.25})};
  const cedar=canvas(256,768,(g,w,h)=>{g.fillStyle='#2b211a';g.fillRect(121,50,14,h-50);g.lineCap='round';for(let k=0;k<1500;k++){const y=10+Math.pow(hash(k*1.7),.8)*h*.8,r=(7+y/h*128)*(hash(k*2.9)*2-1)*(.75+.25*Math.sin(y*.13)),x=w/2+r*.45;g.strokeStyle=['#1c2a1c','#26382a','#314634','#17221a','#3b4f38'][hash(k*4.3)*5|0];g.lineWidth=2+hash(k)*4;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(w/2+r*.8,y+4,w/2+r*.95,y+10+Math.abs(r)*.3);g.stroke()}});
  // 枯れ木、血の手形、お札、立ちつくす女
  const dead=canvas(512,512,g=>{g.strokeStyle='#26211f';g.lineCap='round';let n=0;const br=(x,y,a,l,w)=>{if(w<1)return;const r=hash(++n),X=x+Math.cos(a)*l,Y=y+Math.sin(a)*l;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+X)/2+(r-.5)*l*.5,(y+Y)/2,X,Y);g.stroke();br(X,Y,a-.25-r*.5,l*.77,w*.66);br(X,Y,a+.2+hash(n+9)*.6,l*.74,w*.64);if(r<.4)br(X,Y,a+(r-.2)*5,l*.5,w*.45)};br(256,512,-1.6,125,26)});
  const hands=canvas(512,320,g=>{g.lineCap='round';for(let k=0;k<9;k++){const x=45+hash(k*3+1)*420,y=60+hash(k*5+2)*130,z=.7+hash(k)*.5;g.save();g.translate(x,y);g.rotate((hash(k+8)-.5)*.9);g.scale(z,z);g.globalAlpha=.55+hash(k+4)*.4;g.fillStyle=g.strokeStyle='#5c0a06';g.beginPath();g.ellipse(0,0,17,20,0,0,TAU);g.fill();g.lineWidth=8;for(let f=0;f<5;f++){const a=-2.6+f*.5,l=f?42-Math.abs(f-2.5)*4:32;g.beginPath();g.moveTo(Math.cos(a)*15,Math.sin(a)*15);g.lineTo(Math.cos(a)*l,Math.sin(a)*l);g.stroke()}g.restore();g.globalAlpha=.6;g.strokeStyle='#4a0805';for(let d=0;d<3;d++){g.lineWidth=2+d;g.beginPath();g.moveTo(x-10+d*10,y+10);g.lineTo(x-10+d*10,y+40+hash(k+d*7)*80);g.stroke()}}});
  const fuda=canvas(512,256,g=>{g.textAlign='center';g.textBaseline='middle';g.font='700 34px "Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';for(let k=0;k<8;k++){g.save();g.translate(38+k*62,118+hash(k)*26);g.rotate((hash(k+3)-.5)*.28);g.fillStyle=['#b9ab84','#a3946e','#c4b793'][k%3];g.fillRect(-23,-90,46,180);g.fillStyle=k%3==1?'#7a1210':'#17130f';[...'悪霊退散'].forEach((q,i)=>g.fillText(q,0,-60+i*40));g.restore()}});
  const woman=canvas(160,400,(g,w,h)=>{const G=g.createLinearGradient(0,90,0,h);G.addColorStop(0,'#b9bdb8');G.addColorStop(.7,'#80857f');G.addColorStop(1,'#80857f00');g.fillStyle=G;g.beginPath();g.moveTo(58,82);g.quadraticCurveTo(34,92,36,140);g.lineTo(34,232);g.lineTo(48,232);g.lineTo(54,160);g.lineTo(38,h);g.lineTo(124,h);g.lineTo(108,160);g.lineTo(114,232);g.lineTo(128,232);g.lineTo(126,140);g.quadraticCurveTo(128,92,104,82);g.fill();g.fillStyle='#050505';g.beginPath();g.ellipse(84,48,28,36,.16,0,TAU);g.fill();for(let k=0;k<26;k++){g.fillRect(57+k*2.1,46,2.6,95+hash(k)*70)}});
  const decal=c=>std({map:ctex(c),transparent:true,depthWrite:false,roughness:.8,envMapIntensity:.2});
  Object.assign(mats,{dead:leaf(dead,1),hands:decal(hands),fuda:decal(fuda),woman:new T.MeshBasicMaterial({map:ctex(woman),color:0x4a4f52,transparent:true,depthWrite:false,side:T.DoubleSide})});
  const grass=['#3d4a2a','#56613a','#2c3820','#6d6a44'],rice=['#8a7a3e','#a08f4c','#6a6a34','#57602f'];
  Object.assign(mats,{cedar:leaf(cedar,1),grass:leaf(blades(grass,240),1),rice:leaf(blades(rice,300),14),
    soil:std({map:tex('asphalt',true,14,8),normalMap:tex('asphalt_n',false,14,8),color:0x5a5038,roughness:1,envMapIntensity:.2}),
    verge:std({map:tex('asphalt',true,1.4,LEN/2),normalMap:tex('asphalt_n',false,1.4,LEN/2),color:0x9a8c70,roughness:.95,envMapIntensity:.25}),
    paddy:std({color:0x06090b,normalMap:tex('asphalt_n',false,8,5),normalScale:new T.Vector2(.12,.12),roughness:.14,envMapIntensity:.8}),
    sea:std({color:0x04090e,normalMap:tex('asphalt_n',false,14,3),normalScale:new T.Vector2(.7,.7),roughness:.2,envMapIntensity:1.1}),
    hill:std({color:0x0a0f0b,roughness:1,envMapIntensity:.1,side:T.DoubleSide}),
    bank:std({map:tex('wall',true,9,2),normalMap:tex('wall_n',false,9,2),color:0x77746c,roughness:.95,envMapIntensity:.3}),
    tunnel:std({map:tex('wall',true,9,6),normalMap:tex('wall_n',false,9,6),color:0x7d766a,roughness:.8,envMapIntensity:.25,side:T.DoubleSide}),
    portal:std({map:tex('wall',true,.25,.25),normalMap:tex('wall_n',false,.25,.25),color:0x8b877c,roughness:.95,envMapIntensity:.3}),
    stone:std({map:tex('wall',true,1,1),color:0x74787a,roughness:.7,envMapIntensity:.5}),
    wood:std({map:tex('wall',true,1,1),color:0x6e5a40,roughness:.9,envMapIntensity:.3}),
    red:std({map:tex('wall',true,1,1),color:0x7a1d10,roughness:.75,envMapIntensity:.4}),
    cloth:std({color:0x59606a,roughness:1,envMapIntensity:.2}),
    sodium:new T.MeshBasicMaterial({color:C('#ff9438').multiplyScalar(4)}),lit:new T.MeshBasicMaterial({color:C('#d9964a')}),
    lantern:new T.MeshBasicMaterial({color:C('#ff3a1c').multiplyScalar(1.8)}),boat:new T.MeshBasicMaterial({color:C('#d8f0ff').multiplyScalar(16)}),
    orange:pool(255,140,50,.2),redglow:pool(255,60,30,.16),mist:pool(130,150,175,.07)});
}
function flat(g,w,m,x,y){const p=mesh(new T.PlaneGeometry(w,LEN),m,x,y,0,g);p.rotation.x=-Math.PI/2;p.receiveShadow=true;return p}
function roadbed(g,side){
  flat(g,6.5,mats.road,0,0);flat(g,3,side,-4.75,.15);flat(g,2.5,side,4.5,.15);
  for(const x of[-3.27,3.27])mesh(box(.16,.17,LEN),mats.kerb,x,.08,0,g);
  for(let z=-LEN/2+1.5;z<LEN/2;z+=6)mesh(new T.PlaneGeometry(.14,3),mats.paint,0,.008,z,g).rotation.x=-Math.PI/2;
  for(const x of[-3.02,3.02])flat(g,.12,mats.paint,x,.008);
}
function tree(g,x,y,z,h){for(const r of[0,Math.PI/2])mesh(new T.PlaneGeometry(h*.42,h),mats.cedar,x,y+h/2-.1,z,g).rotation.y=r+hash(x+z)*.6}
function deadTree(g,x,y,z,h){for(const r of[0,Math.PI/2])mesh(new T.PlaneGeometry(h,h),mats.dead,x,y+h/2-.05,z,g).rotation.y=r+hash(x+z)}
function onWall(g,m,x,y,z,w,h){mesh(new T.PlaneGeometry(w,h),m,x,y,z,g).rotation.y=x<0?Math.PI/2:-Math.PI/2}
function women(g,x,y,z,ry=0){mesh(new T.PlaneGeometry(.66,1.65),mats.woman,x,y+.82,z,g).rotation.y=ry}
function eerieTown(i){
  const g=new T.Group();
  onWall(g,mats.hands,WL+.06,1.5,-3+i,2.6,1.6);onWall(g,mats.hands,WR-.06,1.6,3-i*1.5,2.6,1.6);onWall(g,mats.fuda,WL+.06,1.75,8-i,2.2,1.1);onWall(g,mats.fuda,WR-.06,1.8,-9+i,2.2,1.1);
  if(i%2)deadTree(g,4.8,.15,-2,4.6);mist(g,-3,.8,-11,9,2.2);mist(g,3,.7,3,8,2);return g}
function tufts(g,x,y,s){for(let z=-LEN/2+.6;z<LEN/2;z+=1.3)mesh(new T.PlaneGeometry(1.5,.3+hash(z+x+s)*.45),mats.grass,x+(hash(z*2+s)-.5)*.5,y+.2,z,g).rotation.y=(hash(z+s)-.5)*1.4}
function ridge(g,x,h){const s=new T.Shape();s.moveTo(-LEN/2,-2);for(let k=0;k<=20;k++){const a=k/20*TAU;s.lineTo(-LEN/2+k/20*LEN,h+Math.sin(a)*h*.16+Math.sin(a*3+1)*h*.05)}s.lineTo(LEN/2,-2);mesh(new T.ShapeGeometry(s),mats.hill,x,0,0,g).rotation.y=Math.PI/2}
function mist(g,x,y,z,w,h){mesh(new T.PlaneGeometry(w,h),mats.mist,x,y,z,g)}
function paddies(v){
  const g=new T.Group();roadbed(g,mats.verge);
  for(const s of[-1,1]){const e=s<0?6.25:5.75;
    mesh(box(.5,.6,LEN),mats.soil,s*(e+.2),-.16,0,g);flat(g,56,mats.paddy,s*(e+28),-.32);tufts(g,s*(e+.15),.1,v+s);
    for(let z=-LEN/2+.8;z<LEN/2-1;z+=1.5)mesh(new T.PlaneGeometry(24,.75),mats.rice,s*(e+13.2),.02,z,g);
    mesh(box(56,.4,.7),mats.soil,s*(e+28),-.2,LEN/2-.4,g);ridge(g,s*58,15);mist(g,s*17,.9,-4+v*7,26,3.2);mist(g,s*14,.8,9-v*5,20,2.6)}
  // 電柱と電線
  mesh(cyl(.13,.18,9.5,12),mats.pole,-5.75,4.8,-7.5,g);mesh(box(1.7,.09,.09),mats.steel,-5.4,8.9,-7.5,g);
  const pts=[];for(const x of[-6.1,-5.6,-4.7])for(let k=0;k<16;k++)for(const q of[k,k+1])pts.push(V(x,8.95-Math.sin(q/16*Math.PI)*.75,-7.5+q/16*LEN-LEN));g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),mats.wire));
  // かかし
  const k=new T.Group();mesh(cyl(.035,.04,2),mats.wood,0,.7,0,k);mesh(cyl(.03,.03,1.5),mats.wood,0,1.2,0,k).rotation.z=Math.PI/2;mesh(cyl(.17,.27,.75,14),mats.cloth,0,.98,0,k);for(const s of[-1,1])mesh(cyl(.09,.12,.5),mats.cloth,s*.4,1.17,0,k).rotation.z=Math.PI/2;mesh(new T.SphereGeometry(.15,16,12),mats.paint,0,1.56,0,k);mesh(new T.ConeGeometry(.34,.2,20),mats.wood,0,1.73,0,k);k.rotation.z=.08;k.position.set(v?8.2:-9.4,-.2,v?-6:4);g.add(k);
  for(let j=0;j<5;j++){const q=k.clone();q.position.set((j%2?1:-1)*(8.5+hash(j+v*7)*7),-.25,-12+j*5.5);q.rotation.set(0,(hash(j+v)-.5)*.8,(hash(j*3+v)-.5)*.5);g.add(q)}
  deadTree(g,7.4,0,-11+v*9,7);deadTree(g,-9,0,10-v*6,8);for(let j=0;j<3;j++)women(g,13+j*4,-.4,-10+j*7+v*3);
  // 遠くの農家
  if(v){const f=new T.Group();mesh(box(9,3,6),mats.wood,0,1.5,0,f);const r=mesh(new T.ConeGeometry(7.4,2.6,4),mats.dark,0,4.2,0,f);r.rotation.y=Math.PI/4;for(const x of[-2.4,1.2])mesh(box(1.5,1.1,.06),mats.lit,x,1.6,3.02,f);f.position.set(-27,-.3,-5);g.add(f)}
  return g;
}
const archAt=v=>{if(v<=.3)return[-6.2,-.05+v/.3*5.95];if(v>=.7)return[5.72,-.05+(1-v)/.3*5.95];const a=Math.PI*(1-(v-.3)/.4);return[-.24+5.96*Math.cos(a),5.9+1.9*Math.sin(a)]};
function tunnel(v){
  const g=new T.Group();roadbed(g,mats.walk);
  const w=new T.PlaneGeometry(LEN,1,1,40),p=w.attributes.position;for(let i=0;i<p.count;i++){const[x,y]=archAt(Math.round((p.getY(i)+.5)*40)/40);p.setXYZ(i,x,y,p.getX(i))}w.computeVertexNormals();mesh(w,mats.tunnel,0,0,0,g).receiveShadow=true;
  for(const[s,x]of[[1,-6.2],[-1,5.72]]){
    for(const y of[4.5,4.75])mesh(cyl(.05,.05,LEN,8),mats.steel,x+s*.1,y,0,g).rotation.x=Math.PI/2;
    for(let z=-11.25;z<15;z+=7.5){mesh(box(.16,.16,1.1),mats.sodium,x+s*.2,5.75,z,g);mesh(new T.PlaneGeometry(6.5,5),mats.orange,x+s*.04,4.1,z,g).rotation.y=s*Math.PI/2}}
  for(let z=-7.5;z<15;z+=15)mesh(new T.PlaneGeometry(11,11),mats.orange,-.2,.17,z,g).rotation.x=-Math.PI/2;
  for(let j=0;j<4;j++){onWall(g,mats.hands,j%2?5.62:-6.1,1.5+hash(j+v)*1.2,-12+j*7+v*2,3.4,2.1);onWall(g,mats.fuda,j%2?-6.1:5.62,1.8,-11+j*7+v*2,2.6,1.3)}mist(g,0,.8,-5,11,2.4);
  // 入口。中に入ると見えないので、どの区画にも付けておく
  const face=(pts,m,z)=>{const s=new T.Shape(pts.map(q=>new T.Vector2(...q))),h=new T.Path();h.moveTo(-6.2,-.4);for(let i=0;i<=40;i++)h.lineTo(...archAt(i/40));h.lineTo(5.72,-.4);h.closePath();s.holes.push(h);mesh(new T.ShapeGeometry(s),m,0,0,z,g)};
  face([[-10,-1],[9.5,-1],[9.5,10],[-10,10]],mats.portal,LEN/2);
  const top=[[-75,-1],[75,-1]];for(let k=0;k<=24;k++){const x=75-k*6.25;top.push([x,12+15*Math.exp(-x*x/1800)+hash(k)*1.6])}face(top,mats.hill,LEN/2-.25);
  mesh(box(20.2,.35,.7),mats.portal,-.25,10.1,LEN/2,g);
  const plate=ctex(canvas(512,110,(q,a,b)=>{q.fillStyle='#4b4a44';q.fillRect(0,0,a,b);q.strokeStyle='#22211e';q.lineWidth=6;q.strokeRect(5,5,a-10,b-10);q.fillStyle='#1a1917';q.font='700 70px "Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';q.textAlign='center';q.textBaseline='middle';q.fillText('旧黒沢隧道',a/2,b/2+4)}));
  mesh(new T.PlaneGeometry(4.2,.9),std({map:plate,roughness:.9}),-.24,8.9,LEN/2+.03,g);
  return g;
}
function coast(v){
  const g=new T.Group();roadbed(g,mats.verge);
  flat(g,190,mats.sea,100.7,-2.6);mesh(box(.5,3.4,LEN),mats.bank,5.95,-1.55,0,g);
  for(let z=-LEN/2+1;z<LEN/2;z+=2.15){mesh(cyl(.06,.06,.85,8),mats.rail,5.5,.55,z,g)}for(const y of[.62,.86])mesh(box(.05,.13,LEN),mats.rail,5.44,y,0,g);
  mesh(box(8,5,LEN),mats.bank,-10.3,2.6,0,g);mesh(box(.5,.2,LEN),mats.kerb,-6.4,5.15,0,g);tufts(g,-6.8,5.1,v);tufts(g,5.1,.1,v+3);
  for(let k=0;k<7;k++)(k%2?deadTree:tree)(g,-8.6-hash(k+v*9)*5,5,-13+k*4.2,6+hash(k*3+v)*4);
  for(let j=0;j<7;j++)women(g,11+hash(j+v*3)*15,-2.9,-13+j*4,-.35); // 海の中に立つ人影
  onWall(g,mats.hands,-6.24,1.6,-6+v*5,3.2,2);onWall(g,mats.fuda,-6.24,1.8,6-v*3,2.4,1.2);mist(g,14,-1.4,-3,18,3);ridge(g,-14.5,11);
  for(let k=0;k<2;k++)mesh(new T.SphereGeometry(.22,10,8),mats.boat,48+hash(k+v*5)*50,-1.2,-9+k*15,g);
  const l=new T.Group();mesh(cyl(.055,.08,6),mats.dark,0,3,0,l);mesh(box(1.5,.06,.06),mats.dark,-.7,6,0,l);mesh(box(.55,.05,.16),mats.lamp,-1.3,5.94,0,l);mesh(new T.PlaneGeometry(8,9),mats.warm,-2,.03,0,l).rotation.x=-Math.PI/2;l.position.set(3.7,.15,5);g.add(l);
  return g;
}
function graves(v){
  const g=new T.Group();roadbed(g,mats.verge);flat(g,56,mats.soil,-34,.13);flat(g,56,mats.soil,33.5,.13);tufts(g,-6.4,.12,v);tufts(g,5.7,.12,v+5);
  for(let r=0;r<4;r++)for(let k=0;k<9;k++){const n=k+r*11+v*37;if(hash(n)<.14)continue;const q=new T.Group(),h=.75+hash(n+3)*.45;
    mesh(box(.95,.22,.95),mats.stone,0,.11,0,q);mesh(box(.65,.26,.65),mats.stone,0,.35,0,q);mesh(box(.34,h,.34),mats.stone,0,.48+h/2,0,q);
    if(hash(n+7)<.5)for(let j=0;j<3;j++)mesh(box(.02,1.5+hash(n+j)*.5,.09),mats.wood,-.55,.95,-.2+j*.18,q).rotation.x=(hash(n+j*5)-.5)*.16;
    q.position.set(-7.5-r*1.9,.13,-13+k*3.25);q.rotation.set(0,(hash(n+9)-.5)*.2,(hash(n+2)-.5)*(hash(n+4)<.25?.32:.05));g.add(q)}
  for(let k=0;k<11;k++){tree(g,-16-hash(k+v)*8,.1,-14+k*2.8,10+hash(k*2+v)*5);tree(g,(v&&k<6?12:7.6)+hash(k*3+v)*7,.1,-14+k*2.8,10+hash(k*5+v)*5)}
  for(let j=0;j<3;j++){deadTree(g,(j%2?1:-1)*(7+hash(j+v)*2),.1,-12+j*10,6.5+j);women(g,-10-j*3,.1,-9+j*8+v*2,.3)}
  for(let j=0;j<10;j++){const x=(j%2?6.6:-6.7),z=-14+j*3;mesh(cyl(.035,.035,.2,8),mats.paint,x,.23,z,g);mesh(new T.SphereGeometry(.035,8,6),mats.lantern,x,.38,z,g);mesh(new T.PlaneGeometry(1.1,1.1),mats.redglow,x,.4,z+.05,g)}
  if(v){ // 鳥居と提灯
    const t=new T.Group();for(const s of[-1,1]){mesh(cyl(.15,.18,4,16),mats.red,s*1.5,2,0,t);mesh(cyl(.19,.19,.5,14),mats.lantern,s*.95,2.65,.1,t);mesh(new T.PlaneGeometry(2.6,2.6),mats.redglow,s*.95,2.65,.32,t)}mesh(box(3.9,.2,.2),mats.red,0,3.2,0,t);mesh(box(4.7,.3,.36),mats.red,0,4.05,0,t);mesh(box(4.9,.12,.46),mats.dark,0,4.26,0,t);t.position.set(8.6,.13,1);t.rotation.y=-.3;g.add(t)}
  else for(let k=0;k<6;k++){ // 地蔵
    const j=new T.Group();mesh(box(.5,.25,.5),mats.stone,0,.12,0,j);mesh(cyl(.13,.19,.55,14),mats.stone,0,.52,0,j);mesh(new T.SphereGeometry(.15,18,14),mats.stone,0,.92,0,j);mesh(cyl(.13,.21,.2,14),mats.red,0,.72,.01,j);j.position.set(5.1,.15,-4+k*.85);j.rotation.y=-.55;g.add(j)}
  mist(g,-12,.9,-6,20,3);mist(g,-11,.8,6,18,2.6);mist(g,12,.9,0,18,3);
  return g;
}
// 商店街の区画に、ほかの場所の同じ区画を重ねて持たせ、一つだけ見せる
function wild(){
  buildWild();const kinds=[paddies,tunnel,coast,graves].map(f=>[0,1].map(v=>bake(f(v))));
  chunks=chunks.map((town,i)=>{const g=new T.Group();scene.remove(town);town.add(bake(eerieTown(i)));g.add(town);for(const k of kinds){const c=k[i%2].clone();c.visible=false;g.add(c)}g.userData.p=0;scene.add(g);return g});
}
function init(){
  scene=new T.Scene();scene.fog=new T.FogExp2(0x0b0f16,.021);cam=new T.PerspectiveCamera(40,1,.15,360);cam.rotation.order='YXZ';
  buildEnv();scene.environment=env;buildMats();mats.wallSide=std({map:tex('wall',true,2,3),color:0x4b4a48,roughness:.9,envMapIntensity:.4});
  const fac=[0,1,2,3,4,5,6,7].map(facade),signs=SHOP.map((_,i)=>sign(i));for(let i=0;i<CHUNKS;i++){const c=bake(chunk(i,fac,signs));chunks.push(c);scene.add(c)}
  wild();
  hemi=new T.HemisphereLight(0x5a6e90,0x1b1712,.3);scene.add(hemi);sun=new T.DirectionalLight(0xffb27a,0);sun.position.set(18,16,14);scene.add(sun);
  head=new T.SpotLight(0xfff0d8,1.25,60,.5,.9,.9);head.position.set(LANE,.72,-1.9);head.target.position.set(LANE-.9,.35,-16);scene.add(head,head.target);
  for(let i=0;i<2;i++){const l=new T.PointLight(0xffb873,1.1,17,1.3);near.push(l);scene.add(l)}
  sky=mesh(new T.SphereGeometry(300,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{a:{value:C('#000')},b:{value:C('#000')},n:{value:1}},vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;uniform vec3 a,b;uniform float n;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}void main(){float y=max(d.y,0.);vec3 c=mix(b,a,pow(y,.45));float s=h(floor(d*420.));c+=step(.9988,s)*n*y*1.4*fract(s*917.);gl_FragColor=vec4(c,1.);}'}),0,0,0,scene);
  moon=mesh(new T.CircleGeometry(4.6,48),new T.MeshBasicMaterial({map:ctex(canvas(256,256,(g)=>{g.fillStyle='#efe9d8';g.fillRect(0,0,256,256);for(let i=0;i<26;i++){g.fillStyle=`rgba(120,118,115,${.1+hash(i)*.2})`;g.beginPath();g.ellipse(hash(i+3)*256,hash(i+8)*256,10+hash(i+2)*36,8+hash(i+5)*28,hash(i)*3,0,TAU);g.fill()}})),fog:false,color:C('#d63a22')}),34,58,-230,scene);moon.lookAt(0,0,0);moon.scale.setScalar(1.8);
  buildCar();buildCab();buildExtras();buildOnc();
}
function start(cv){
  R=new T.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});R.outputEncoding=T.LinearEncoding;R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
  small=Math.min(screen.width,screen.height)<600;ratio=Math.min(devicePixelRatio||1,small?1.2:1.3);
}
const FIN={uniforms:{tDiffuse:{value:null},t:{value:0},red:{value:0},ex:{value:1}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform sampler2D tDiffuse;uniform float t,red,ex;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}void main(){vec2 q=u-.5;vec3 c=vec3(texture2D(tDiffuse,u+q*.0012).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-q*.0012).b);c*=1.-dot(q,q)*.95;c*=mix(vec3(1.),vec3(1.5,.45,.4),red);c=aces(c*ex);c=mix(c*12.92,1.055*pow(max(c,vec3(.0031)),vec3(1./2.4))-.055,step(vec3(.0031),c));c+=(h(u*900.+t)-.5)*.035;gl_FragColor=vec4(c,1.);}`};
function resize(w,h){
  if(!w||!h)return;W=w;H=h;R.setPixelRatio(1);const a=Math.round(w*ratio),b=Math.round(h*ratio);R.setSize(a,b,false);if(!scene)return;
  cam.aspect=w/h;const rt=new T.WebGLRenderTarget(a,b,{type:T.HalfFloatType,samples:2,depthTexture:new T.DepthTexture(a,b,T.UnsignedIntType)});comp?.renderTarget1.dispose();comp?.renderTarget2.dispose();bloom?.dispose?.();comp=new T.EffectComposer(R,rt);comp.addPass(new T.RenderPass(scene,cam));bloom=new T.UnrealBloomPass(new T.Vector2(a/2,b/2),.28,.6,1.0);comp.addPass(bloom);bloom.setSize(a/2,b/2);fin=new T.ShaderPass(FIN);comp.addPass(fin);
}
let meterText='';
function meter(s){if(s==meterText||!car)return;meterText=s;const c=car.meter.image,g=c.getContext('2d');g.fillStyle='#0a0202';g.fillRect(0,0,256,96);g.fillStyle='#ff4a2c';g.font='44px DotGothic16,monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(s,128,50);car.meter.needsUpdate=true}

const look=V(0,1,-30),tmp=V(0,0,0),M4=new T.Matrix4();let fov=40,mir=0,wasCab=true;
/* s: place(風景の番号),mode,t(モードの経過秒),z(客までの距離),scroll,guest,booed,dawn(0-1),v(速さ),meter */
function frame(now,s){
  if(!comp)return;const dt=clamp(now-last,0,.1);last=now;
  // 重い端末では解像度を下げる
  if(dt>.024)slow++;else slow=Math.max(0,slow-.5);if(slow>30&&ratio>.6){ratio=Math.max(.6,ratio*.8);slow=0;resize(W,H)}
  const win=s.mode=='win',d=win?.8:s.dawn*s.dawn; // 走行中は終盤まで夜の暗さを保つ
  meter(s.meter);
  for(let i=0;i<CHUNKS;i++){const L=LEN*CHUNKS;const a=i*LEN+s.scroll*UNIT,c=chunks[i],p=(s.place|0)%PLACES.length;c.position.z=(a%L)-L+LEN*1.5;
    if(c.userData.p!=p){c.userData.p=p;c.children.forEach((k,j)=>k.visible=j==p)}
    const q=watch[i],wz=c.position.z-4,a1=smooth(-15,-24,wz);q.position.z=wz;q.material.opacity=a1;q.visible=!win&&a1>.01&&hash(Math.floor(a/L)*7+i*3+2)<.5}
  oncoming(s,now);snow(s,now);
  // ウインカー。左が点いているあいだ、だいだい色の光が道ばたと客を照らす
  {const w=car.wink,b=s.mode=='stop'||s.mode=='door'?s.blink||0:0;w.a=calm?+!!b:(w.a||0)+(Math.abs(b)-(w.a||0))*(1-Math.exp(-dt*(b?40:16)));w.l.position.set(LANE-1.05,.95,-1.75);w.l.intensity=w.a*1.7}
  // 近くの街灯だけ本物の光にする
  const ls=chunks.map(c=>[c.position.z+5,PLACES[c.userData.p]]).filter(a=>a[0]<6).sort((a,b)=>b[0]-a[0]);near.forEach((l,i)=>{const[z,p]=ls[i]||[-200,PLACES[0]];l.position.set(2.4,5.7,z);l.color.set(p.c);l.intensity=p.i*(1-d*.8)*(!calm&&hash(Math.floor(now*.5)+i*7)<.35&&hash(Math.floor(now*5)+i)<.5?.2:1)});
  sky.material.uniforms.a.value.copy(NIGHT.top).lerp(DAWN.top,d*d);sky.material.uniforms.b.value.copy(NIGHT.low).lerp(DAWN.low,d);sky.material.uniforms.n.value=1-d;scene.fog.color.copy(NIGHT.fog).lerp(DAWN.fog,d*d);scene.fog.density=.026-d*.018;
  hemi.intensity=.18+d*d*.75;head.intensity=1.25*(1-d*d);hemi.color.set(0x5a6e90).lerp(C('#c9b8bd'),d);sun.intensity=d*d*.9;moon.visible=!win&&!(s.rain>.3)&&!s.snow;
  // 雨。路面が濡れて灯りを映し、稲光で一瞬だけ昼のようになる
  {const w=s.rain||0,fl=calm?0:s.flash||0;if(!rainM)buildRain();rainM.visible=w>.02&&!(s.mode=='mirror');const u=rainM.material.uniforms;u.t.value=now%700;u.z.value=(s.scroll*UNIT)%26;u.a.value=w;u.l.value=fl;u.c.value.set(LANE,0,0);
   car.wet.visible=w>.02;car.wet.material.uniforms.t.value=(s.wipe||0)%2.1;car.wet.material.uniforms.a.value=w;const an=2.3*(1-Math.cos((s.wipe||0)/2.1*TAU))/2;for(const g of car.wipers){g.visible=w>.02;g.rotation.z=-an}
   for(const[m,r,e]of[[mats.road,.62,.7],[mats.walk,mats.walk.userData.r??=mats.walk.roughness,mats.walk.userData.e??=mats.walk.envMapIntensity]]){m.roughness=lerp(r,.2,w);m.envMapIntensity=lerp(e,1.5,w);if(!s.snow&&!snowOn)m.color.setScalar(m==mats.road?.69-.27*w:(m.userData.c??=m.color.r)*(1-.35*w))}
   scene.fog.density+=w*.012;hemi.intensity+=fl*1.5;sky.material.uniforms.a.value.lerp(C('#7c8fb4'),fl*.34);sky.material.uniforms.b.value.lerp(C('#a9b6d0'),fl*.36)}
  // 客
  const atDoor=s.mode=='door';car.door.visible=atDoor||(s.mode=='pass'&&s.o==1&&s.t<.8);car.breath.material.opacity=atDoor&&s.guest?.fog?1-smooth(.9,2.7,s.t):0;{const u=car.puff.material.uniforms;if(atDoor){u.a.value=0;for(const b of s.guest?.br||[]){const q=s.t-b,a=smooth(0,.7,q)*(1-smooth(1.1,3,q));if(a>u.a.value){u.a.value=a;u.r.value=lerp(.06,.17,smooth(0,.9,q))*(1-.3*smooth(1.1,3,q))}}}else u.a.value*=Math.exp(-dt*4);car.puff.visible=u.a.value>.01}
  car.dome.intensity=atDoor?1.35*(calm||hash(Math.floor(now*8))>.12?1:.35)*(1-(s.ajar||0)*.45):0;if(s.gone>1.02&&s.gone<1.32)car.dome.intensity=0;car.door.position.z=(s.ajar||0)*1.75;const reach=atDoor?smooth(.15,.75,s.t):s.mode=='pass'&&s.o==1?1:0;
  const inCab=s.mode=='mirror'||(s.mode=='over'&&s.booed),o=win?null:s.guest,gz=-s.z*UNIT;
  const scare=inCab&&o?.ghost&&s.booed&&!o.ride;if(inCab)dress(o&&(!o.ghost||scare||o.ride)?o:null,true,scare);else dress(o,false,false);
  const out=!inCab&&o&&gz<6;lampRig.visible=!!out;puddle.visible=false;for(const b of breath)b.visible=false;flameL.intensity=0;for(const f of flames)f.visible=false;
  // 異変の見え具合 0-1。遠くでは必ず0で、人間と見分けがつかない
  // 顔まわりの異変はドアの前で待つうちににじみ出る。影と足は、着く直前に薄れていく
  const face=FACE.includes(o?.tell),fromDoor=s.mode=='pass'&&s.o==1;
  let rev=!o?.r?1:s.mode=='pass'?(fromDoor?1:smooth(0,.25,s.t)):(face?(atDoor?smooth(o.d0,o.d0+2,s.t):0):smooth(o.r+.35,o.r,s.z))*(o.sly?smooth(-.15,.25,Math.sin(now*3.9)):1);
  // 街灯が消えた一瞬だけ、顔まわりの正体がのぞく
  const fl=face&&s.mode=='come'&&o.out?smooth(o.out+.25,o.out+.32,s.t)*(1-smooth(o.out+.25+o.fl,o.out+.4+o.fl,s.t)):0;if(fl)rev=fl*(o.amp??1);
  props.forEach((q,i)=>q.visible=!!(out&&o.prop&&i==(s.place|0)%PLACES.length));
  if(out){
    // 街灯はときどき切れかける。人間でもお化けでも同じなので手がかりにはならない
    lampRig.spot.intensity=!calm&&hash(Math.floor(now*.6))<.3&&hash(Math.floor(now*9))<.4?1.7:4.6;lampRig.spot.intensity*=lerp(.4,1,smooth(4.2,2,s.z))*(1-smooth(0,.4,s.ajar||0)*.62);
    const off=o.out&&s.mode=='come'?smooth(o.out,o.out+.15,s.t)*(1-smooth(o.out+1,o.out+1.2,s.t)):0;lampRig.spot.intensity*=1-off*.95;lampRig.beam.visible=off<.5;if(off)for(const l of near)l.intensity*=1-off*.85;
    decoy.material.opacity=o.decoy?smooth(1.35,1.9,s.z):0;decoy.visible=decoy.material.opacity>.01;
    shd.value=o.tell=='noshadow'?rev:0;if(o.tell=='nofeet')cut.value=rev;
    if(o.tell=='clear')for(const{material:m}of cur.m){m.opacity=lerp(1,atDoor?.55:fl?.22:.7,rev);m.alphaTest=m.userData.a*m.opacity}
    if(o.tell=='eyes')for(const k of cur.m)if(k.name=='eye')k.material.color.copy(k.material.userData.c).multiplyScalar(1-rev);
    const W=o.tell=='wet'?rev:s.wetAll&&!o.plain?(o.tell=='dry'?1-rev:1):0;
    const dryUp=W||cur.damp;cur.damp=W>0;if(dryUp||o.tell=='dry')for(const k of cur.m){const m=k.material,u=m.userData,sk=SK(k.name);m.roughness=lerp(u.r,k.name=='eye'?.05:s.wetAll?.27:.16,W);m.envMapIntensity=lerp(k.name=='eye'?1.6:sk?.55:.4,1.5,W);if(k.name=='eye'&&o.tell=='eyes')continue;m.color.copy(u.c).multiplyScalar((sk?.72:1)*lerp(1,sk?.82:.42,W));if(o.tint&&(k.name=='cloth'||k.name=='obi'))m.color.multiply(TC.setHSL(...o.tint))}
    drips.visible=puddle.visible=W>.02;puddle.scale.setScalar(Math.max(.001,W));
    lampRig.position.set(GX,0,gz);// 歩道の奥から出てきて、車が停まるときは縁石まで寄る。人間もお化けも同じ動き
    const come=s.mode=='come'&&!calm;if(come)o.way??=o.plain?0:pickWay();
    const at=come?WAYS[o.way](clamp(s.t/(o.out*.85),0,1)):null,wx0=o.wx??(at?at[0]:0),wz0=o.wz??(at?at[1]:0),tn0=o.tn??(at?at[2]:0),ease=s.mode=='stop'&&!calm?1-Math.exp(-dt*2.6):0;
    o.wx=at?at[0]:lerp(wx0,.45,ease);o.wz=at?at[1]:lerp(wz0,0,ease);o.tn=at?at[2]:lerp(tn0,0,Math.min(1,ease*1.6));
    const step=Math.hypot(o.wx-wx0,o.wz-wz0)+Math.abs(o.tn-tn0)*.12;o.ph=(o.ph||0)+step*7.85;o.am=lerp(o.am||0,dt>0?clamp(step/dt/.4,0,1):0,1-Math.exp(-dt*8));gait.value.set(o.ph,o.am*(o.way==2?1.4:o.way==4?.75:1));
    const idle=calm?0:1-reach,gx=lerp(GX+o.wx,LANE-1.17,reach),gy=lerp(.15,0,reach),g=cur.g;g.position.set(gx,gy-.15+.15+(o.tell=='nofeet'?(.05+Math.sin(now*2)*.035)*rev:0),gz+o.wz*(1-reach));g.rotation.set(reach*.07+(o.way==2?.15*o.am:0)+idle*.06*smooth(.2,1,Math.sin(now*.8+o.id)),lerp(lerp(clamp(Math.atan2(EYE.x-GX,EYE.z-gz),0,.5),o.way==5&&come?.15:1.3,o.am*.85)+o.tn+idle*Math.sin(now*.55+o.id)*.09,1.9,reach),idle*Math.sin(now*1.15+o.id)*.028+o.am*Math.sin(o.ph)*(o.way==3?.11:.03),'YXZ');g.position.y+=o.am*Math.abs(Math.cos(o.ph))*.015;if(!calm)g.position.z+=reach*Math.sin(now*1.3+o.id)*.025;g.scale.set(1,1+Math.sin(now*1.7)*.0025,1);
    const wave=calm?0:smooth(-.6,1,Math.sin(now*1.4))*(1-o.am*.8)*(1-smooth(0,1.6,o.tn));// 首がゆっくり傾いていき、ときどきカクッと引きつる。半分くらいの客は、ドアの前で笑いはじめる（人間も同じ）
    const sd=o.id*7.3,sg=hash(sd)<.5?-.8:1,tw=!calm&&hash(Math.floor(now*7)+sd)<.045?.35:0,lean=atDoor||fromDoor?sg*(lerp(.12,1,smooth(.9,4.2,fromDoor?9:s.t))+tw):sg*(.28+tw),grin=hash(sd+3)<.5&&(atDoor||fromDoor)?smooth(1.6,4.6,fromDoor?9:s.t):0;
    cur.lean=lean;for(const q of cur.sock)for(const e of q.children){e.position.copy(e.userData.p).addScaledVector(e.userData.d,lean);e.rotation.z=-.56*lean}
    if(atDoor&&!calm&&!o.plain){const n=s.nod||0,h=s.hit>.05&&o.hitHead?s.hit:0;o.hitHead=n>.02||(o.hitHead&&s.hit>.05);g.rotation.x-=n*.16;g.rotation.x+=h*.1} // のけぞってから、額を打ちつける
    const knock=atDoor&&!calm?(s.pull||0)*.2:0;for(const m of cur.m){m.morphTargetInfluences[0]=wave*(1-reach);m.morphTargetInfluences[3]=reach-knock;m.morphTargetInfluences[4]=grin;m.morphTargetInfluences[5]=lean}if(o.tell=='eyes'){cur.sock[0].visible=rev>.35&&reach<.5;for(const e of cur.sock[0].children){e.material.emissive.setScalar(fl?3.2*(o.amp??1)**2:0);e.scale.setScalar(fl?.013:.0125)}cur.sock[1].visible=reach>=.5&&rev>.35;for(const e of cur.sock[1].children)e.scale.set(lerp(.009,.0165,rev),lerp(.004,.0118,rev),.0075)}else cur.sock[1].visible=false
    // 一目でわかるお化け。float 宙に浮く、giant 背が異様に高い、upside 逆さに吊り下がる、headless 首がない
    if(o.plain){
      const bob=Math.sin(now*1.3)*.05;K=o.kind;gait.value.y=0;g.rotation.z=calm?0:Math.sin(now*.9)*.06*(1-reach);cut.value=0;
      if(K=='giant'){const h=1.62;g.scale.setScalar(h);if(atDoor)g.position.y-=cur.eyeY*(h-1)*smooth(1.4,4.2,s.t)} // ドアの前では腹しか見えず、ゆっくり屈んでのぞきこむ
      else if(K=='upside'){g.rotation.z+=Math.PI;g.position.y=cur.eyeY*2+(1-reach)*(.12+bob);g.rotation.x=0;shd.value=1}
      else if(K!='headless'){g.position.y+=(.24+bob)*(1-reach);cut.value=1+(1-reach)*(.42+bob);shd.value=1}
      for(const k of cur.m){const m=k.material,w=k.morphTargetInfluences;w[0]=0;w[1]=1-reach;w[3]=reach-knock;w[2]=.35+.25*Math.sin(now*1.1);w[4]=0;m.opacity=.8+.1*Math.sin(now*2.3);m.alphaTest=m.userData.a*m.opacity;if(!/hair|veil|strand|eye/.test(k.name))m.emissive.setRGB(.03,.045,.06)}
      flameL.position.set(gx+.25,1.5,gz+.55);flameL.intensity=.55+Math.sin(now*9)*.1;
      flames.forEach((f,i)=>{const a=now*.9+i*Math.PI;f.visible=true;f.scale.setScalar(.75);f.material.uniforms.t.value=now+i*7;f.position.set(gx+Math.cos(a)*.6*(1-reach*.5),1.5+Math.sin(a*1.6)*.2,gz+Math.sin(a)*.35);f.lookAt(cam.position)})}
    // 寒い夜は、生きている人の息だけが白い
    if(s.snow&&!o.plain)breathe(o,s,gx,gy,gz,atDoor,o.tell=='nobreath'?1-rev:1,now);
    if(W>.02){puddle.position.set(gx,gy-.15,gz);for(let i=0;i<46;i++){const p=(hash(i)+now*(.55+hash(i+9)*.5))%1,y=lerp(lerp(.55+hash(i+5)*.95,cur.eyeY+.1-hash(i+5)*.16,reach),lerp(.16,.9,reach),p*p);M4.makeTranslation(lerp((hash(i+20)-.5)*.62,.13+hash(i+20)*.05,reach),y,lerp((hash(i+30)-.5)*.34+.03,(hash(i+30)-.5)*.24-.05,reach));M4.scale(tmp.set(1,1.6+p*2.4,1));drips.setMatrixAt(i,M4)}drips.instanceMatrix.needsUpdate=true}
    if(o.tell=='fire'){flames.forEach((f,i)=>{const a=now*1.6;f.visible=!i&&rev>.02;f.scale.setScalar(Math.max(.001,rev*(fl?.9:lerp(.4,.55,reach))));f.material.uniforms.t.value=now+i*7;f.position.set(gx+Math.cos(a)*.42*(1-reach)-reach*.3,1.38+Math.sin(a*1.7)*.08,gz-.3*(1-reach)+Math.cos(a)*.3*reach)/* 背中に隠れ、ときどき肩ごしにのぞく */;f.lookAt(cam.position)});flameL.position.set(lerp(GX+.4,gx-.05,reach),1.75,gz+lerp(.6,.4,reach));flameL.intensity=(.22+Math.sin(now*13)*.04)*rev*(fl?7:lerp(1,6,reach))}
  }
  // 視線。客に近づくほどそちらを向き、目をこらす
  const near01=o?smooth(5.2,1.3,s.z):0;let w=o?.18+.82*near01:0;if(s.mode=='pass')w*=1-smooth(0,.55,s.t);if(inCab||s.mode=='cruise'||win||(s.mode=='pass'&&s.o==1)||(s.mode=='stop'&&s.z<.75))w=0;
  if(s.mode=='title'||(s.mode=='over'&&!s.booed))w=o&&s.z>.6?1:0;
  const wide=clamp(1.25/cam.aspect,1,1.7),tall=s.mode=='title';let F=lerp(46,18,w*near01)*(cam.aspect<1?lerp(1.22,1.06,w):1);
  tmp.set(LANE+.2,1.0,-26);if(o&&w)tmp.lerp(V(GX+(tall?.2:.12),tall?1.2:.97,Math.min(gz,-3)),w);
  // ぬぐった跡を、運転手の目と客の目を結ぶ線の上に合わせる
  if(atDoor&&cur){const[a,b]=cur.sock[1].children,e=a.position.clone().add(b.position).multiplyScalar(.5).applyEuler(new T.Euler(.07,1.9,0,'YXZ')).add(V(LANE-1.17,0,gz)),k=(EYE.x-LANE+.795)/(EYE.x-e.x);car.pane.material.uniforms.h.value.set((1.45-e.z*k)/1.7,(lerp(EYE.y,e.y,k)-.905)/.85)}
  // 全開にしたとたん明かりが落ち、つくと誰もいない
  if(cur&&!inCab)cur.g.visible=!(s.gone>1.05);
  if(atDoor){tmp.set(LANE-1.17,cur?lerp(1.36,cur.eyeY-.1,.75):1.4,gz);F=cam.aspect<1?50:38}
  mir=lerp(mir,inCab?1:0,1-Math.exp(-dt*(inCab?9:20)));if(!inCab)mir=0;
  if(mir>.001){const mp=car.mirror.getWorldPosition(V(0,0,0));tmp.lerp(mp,mir);const dist=mp.distanceTo(EYE),need=Math.max(.285/cam.aspect,.21)/dist;F=lerp(F,2*Math.atan(need/2)*180/Math.PI*1.02,mir)}
  const k=inCab?1:1-Math.exp(-dt*7);look.lerp(tmp,k);fov=lerp(fov,F,k);cam.position.copy(EYE);const sh=scare&&s.mode=='mirror'&&!calm?Math.exp(-(s.t-2)*1.3)*.007:0;
  if(!calm&&s.v>0)cam.position.y+=(Math.sin(now*9)+Math.sin(now*14.3)*.6)*.0022;if(atDoor&&!calm&&s.hit>.01){const q=s.hit*.016;cam.position.x+=Math.sin(now*88)*q;cam.position.y+=Math.sin(now*109)*q*.7;car.door.position.x=Math.sin(now*97)*q*.6}else car.door.position.x=0;cam.position.x+=Math.sin(now*71)*sh;cam.position.y+=Math.sin(now*83)*sh;// 車の振動。アイドリングの細かな震え、路面のざらつき、段差、のめり
  const vb=!calm&&s.vib,z1=fov/46;let vx=0,vy=0;
  if(vb){const i=vb.idle*(Math.sin(now*163)+Math.sin(now*117+1)*.7)*.00042,q=vb.sp*(Math.sin(now*61)*.5+Math.sin(now*83+2)*.35+(hash(Math.floor(now*30))-.5))*.00062;vx=i*.6+q*.4;vy=i+q;cam.position.x+=vx;cam.position.y+=vy+vb.y;}
  car.position.y=vb?vb.y*.35-vy*1.6:0;car.rotation.z=vb?vx*1.3:0;
  cam.lookAt(look);if(vb){cam.rotateX((vb.p+vy*1.2)*z1);cam.rotateZ((vx*2.2+vb.y*.25)*z1)}cam.fov=fov;cam.updateProjectionMatrix();
  sky.position.copy(cam.position);
  // 後部座席。ミラーに映す
  if(inCab){
    gait.value.y=0;if(cur){const g=cur.g,tl=(scare?cur.eyeS:cur.eyeY)-1.2,q=scare?1-Math.pow(1-clamp((s.t-2)*6,0,1),3):0;g.scale.set(1,1,1);g.position.set(scare?.02:.05,-tl+(scare?.045:-.02),scare?lerp(-.28,.5,s.mode=='over'?1:q):.02);g.rotation.set(.02,scare?-.06:-.05,0);
      // 1: 天井から逆さに落ちてくる、2: 座席の下から首をかしげてせり上がる
      if(scare&&o.sc==1){g.rotation.z=Math.PI;g.position.y=1.15+cur.eyeS+(1-q)*.42;g.position.z=lerp(.1,.46,s.mode=='over'?1:q)}
      else if(scare&&o.sc==2){const u=s.mode=='over'?1:smooth(0,1.1,s.t-2);g.position.y-=(1-u)*.5;g.position.z=lerp(.2,.52,u);g.rotation.z=.42*u;g.position.x+=.42*u*(cur.eyeS-.0)*.98;g.position.y+=cur.eyeS*(1-Math.cos(.42*u))}
      const jit=scare&&!calm?(lerp(hash(Math.floor(now*9)),hash(Math.floor(now*9)+1),smooth(.5,1,now*9%1))-.5)*1.7*(s.mode=='over'?.45:1):0;for(const m of cur.m){const w=m.morphTargetInfluences;w[5]=scare?(calm?.6:jit):.75*smooth(.3,2.2,s.t);w[4]=0;w[2]=scare?(calm?1:.95+Math.sin(now*5.3)*.1+Math.sin(now*23)*.04):0}}
    const f=calm?1:scare?(hash(Math.floor(now*14))<.25?.3:1):o?.ghost&&!o.ride?(1-.85*smooth(.5,1.9,s.t))*(hash(Math.floor(now*9))<.3?.4:1):1;cab.key.intensity=(scare?.95:1.15)*f;cab.low.intensity=scare?.42*f:0;cab.rim.intensity=scare?.35:.9;cab.key.color.set(scare?0xb8d4e6:0xffd9ab);cab.fill.intensity=scare?.05:.25+d*.3;cab.back.position.x=(s.v||calm)?0:Math.sin(now*.5)*.12;
    R.setRenderTarget(cabRT);R.render(cab,cabCam);R.setRenderTarget(null)}
  if(!inCab&&wasCab){dress(null);R.setRenderTarget(cabRT);R.render(cab,cabCam);R.setRenderTarget(null);curKey='x'}wasCab=inCab;car.veil.visible=mir>.01;car.veil.material.opacity=mir*.72;
  fin.uniforms.t.value=calm?0:now%10;fin.uniforms.red.value=scare?.35:0;fin.uniforms.ex.value=1.12;
  comp.render(dt);
}
return{start,load,resize,frame,get FITS(){return Object.keys(PEOPLE)},_:()=>({cam,scene,R,people,cur})};
})();
