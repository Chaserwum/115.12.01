import * as THREE from 'three';

// ==========================================
// 1. 調色盤：顏色少、整體統一
//    【課堂練習 1：換顏色】改這裡的 orange，全鎮重點色與 HUD 會一起變
// ==========================================
const C = {
  water: 0x8fd3e0,        // 水面（白天）
  waterNight: 0x1b3352,   // 水面（夜晚）
  skyNight: 0x132238,     // 天空（夜晚）
  orange: 0xf05d43,       // 重點色（原 0xe8743b，已換成珊瑚橘紅）：巴士、屋頂、市場棚、標記
  yellow: 0xf2c230,       // 欄杆、安全帽、警示黃
  red: 0xd93b3b,          // 紅色安全帽、郵筒
  green: 0x5fb878,        // 已集章綠色、垃圾桶
  gold: 0xffd54f,         // 收集物金幣
  leaves: [0x9cc77a, 0x86b86a, 0xb3d68f], // 三種樹葉綠
  concrete: 0xc9c5bc,     // 平台側邊灰
  tile: 0xe6e0d4,         // 地磚灰米色
  grass: 0xa8cf88,        // 公園草地
  sand: 0xe8d9b5,         // 學校操場沙地
  deck: 0xc79e72,         // 水岸木棧道
  bridge: 0x5c636b,       // 橋面深灰
  dark: 0x33373d,         // 輪胎、椅腳、警示黑
  white: 0xfaf8f5,        // 牆面、白衣、反光條
  skin: 0xf5cfb3,         // 公仔膚色
  wood: 0xb07d52,         // 長椅、樹幹、市場攤木頭色
  window: 0xaad8e6,       // 窗戶淡藍
};

function hexStr(num) {
  return '#' + num.toString(16).padStart(6, '0');
}

// ==========================================
// 2. 場景、正交攝影機、燈光與陰影
// ==========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(C.water);

let viewSize = 26; // 畫面上下可以看到幾個單位
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
const CAM_OFFSET = new THREE.Vector3(30, 30, 30); // 在角色的右後上方

function updateCameraFrustum(w, h) {
  const aspect = w / h;
  camera.left = (-viewSize * aspect) / 2;
  camera.right = (viewSize * aspect) / 2;
  camera.top = viewSize / 2;
  camera.bottom = -viewSize / 2;
  camera.updateProjectionMatrix();
}
updateCameraFrustum(window.innerWidth, window.innerHeight);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.classList.add('three-canvas');
document.body.appendChild(renderer.domElement);

// 天空光：整體亮度
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x9fbfa0, 1.5);
scene.add(hemiLight);

// 太陽光：產生影子（位置會跟著玩家移動）
const sun = new THREE.DirectionalLight(0xfff2dd, 1.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -36;
sun.shadow.camera.right = 36;
sun.shadow.camera.top = 36;
sun.shadow.camera.bottom = -36;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 130;
sun.shadow.bias = -0.0008;
scene.add(sun);
scene.add(sun.target);

// 路燈發光頭陣列（供晚上模式切換發光）
const lampHeads = [];
const lampLights = [];
let isNight = false;

// ==========================================
// 3. 基本形狀工具與程序化貼圖
// ==========================================
function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.85,
    metalness: 0.05,
    ...extra,
  });
}

function setShadow(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, parent = scene) {
  const m = setShadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, parent = scene, segs = 8) {
  const m = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat(color)));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function ball(r, color, x = 0, y = 0, z = 0, parent = scene, detail = 1) {
  const m = setShadow(new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat(color)));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function canvasTex(w, h, drawFn, repX = 1, repY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSurfaceTexture(kind, w, d) {
  if (kind === 'tile') {
    return canvasTex(128, 128, (ctx, cw, ch) => {
      ctx.fillStyle = '#e6e0d4';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#ddd6c7';
      ctx.fillRect(0, 0, cw / 2, ch / 2);
      ctx.fillRect(cw / 2, ch / 2, cw / 2, ch / 2);
      ctx.strokeStyle = '#cbc3b2';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, cw - 3, ch - 3);
      ctx.beginPath();
      ctx.moveTo(cw / 2, 0); ctx.lineTo(cw / 2, ch);
      ctx.moveTo(0, ch / 2); ctx.lineTo(cw, ch / 2);
      ctx.stroke();
    }, w / 2, d / 2);
  }
  if (kind === 'grass') {
    return canvasTex(128, 128, (ctx, cw, ch) => {
      ctx.fillStyle = '#a8cf88';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#9cc47b';
      for (let i = 0; i < 12; i++) {
        const px = ((i * 37) % 110) + 6;
        const py = ((i * 53) % 110) + 6;
        ctx.fillRect(px, py, 14, 14);
      }
      ctx.fillStyle = '#b7db98';
      for (let i = 0; i < 8; i++) {
        const px = ((i * 61 + 15) % 108) + 6;
        const py = ((i * 29 + 19) % 108) + 6;
        ctx.fillRect(px, py, 10, 10);
      }
    }, w / 3, d / 3);
  }
  if (kind === 'sand') {
    return canvasTex(128, 128, (ctx, cw, ch) => {
      ctx.fillStyle = '#e8d9b5';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#dfceaa';
      for (let i = 0; i < 18; i++) {
        const px = (i * 43) % 120;
        const py = (i * 29) % 120;
        ctx.fillRect(px, py, 8, 8);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
    }, w / 2.5, d / 2.5);
  }
  // deck (木棧道)
  return canvasTex(128, 128, (ctx, cw, ch) => {
    ctx.fillStyle = '#c79e72';
    ctx.fillRect(0, 0, cw, ch);
    const planks = 4;
    const ph = ch / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#c79e72' : '#be9467';
      ctx.fillRect(0, i * ph, cw, ph - 2);
      ctx.fillStyle = '#99714b';
      ctx.fillRect(0, (i + 1) * ph - 2, cw, 2);
    }
  }, w / 2, d / 2);
}

function makeHazardTexture(length) {
  return canvasTex(128, 32, (ctx, cw, ch) => {
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#33373d';
    for (let x = -ch; x < cw + ch; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, ch);
      ctx.lineTo(x + 16, ch);
      ctx.lineTo(x + 16 + ch * 0.7, 0);
      ctx.lineTo(x + ch * 0.7, 0);
      ctx.closePath();
      ctx.fill();
    }
  }, Math.max(1, length / 2.2), 1);
}

// ==========================================
// 4. 碰撞區域清單
// ==========================================
const walkRects = [];    // 平台、橋的範圍（一定要站在裡面）
const blockRects = [];   // 巴士、校舍、長椅、市場攤位等（不能進去）
const blockCircles = []; // 樹、燈柱、垃圾桶、郵筒等（不能靠太近）

function addWalkRect(x, z, w, d) {
  walkRects.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
}

function addBlockRect(x, z, w, d) {
  blockRects.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
}

function addBlockCircle(x, z, r) {
  blockCircles.push({ x, z, r });
}

// ==========================================
// 5. 水面與浮水平台、橋
// ==========================================
const waterMat = new THREE.MeshStandardMaterial({
  color: C.water,
  roughness: 0.75,
  metalness: 0.05,
});
const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), waterMat);
waterMesh.rotation.x = -Math.PI / 2;
waterMesh.position.y = -0.85;
waterMesh.receiveShadow = true;
scene.add(waterMesh);

// 【課堂練習 4：新平台】新增「06 市場」平台與集章點
const platforms = [
  { no: '03', name: '交通', x: 0,   z: 0,   w: 16, d: 14, top: 'tile',  stampX: -3.5,  stampZ: 4.2 },
  { no: '08', name: '公園', x: -21, z: 1,   w: 14, d: 14, top: 'grass', stampX: -20.5, stampZ: 1.0 },
  { no: '05', name: '學校', x: 1,   z: -19, w: 16, d: 10, top: 'sand',  stampX: 1.0,   stampZ: -16.8 },
  { no: '15', name: '水岸', x: 20,  z: -2,  w: 12, d: 16, top: 'deck',  stampX: 19.5,  stampZ: -1.0 },
  { no: '06', name: '市場', x: 0,   z: 18,  w: 14, d: 10, top: 'tile',  stampX: 0.0,   stampZ: 17.5 },
];

for (const pf of platforms) {
  const g = new THREE.Group();
  g.position.set(pf.x, 0, pf.z);

  // 平台本體（灰色方塊，厚 1.2，頂面在 y = 0）
  box(pf.w, 1.2, pf.d, C.concrete, 0, -0.6, 0, g);

  // 平台表面貼圖
  const topTex = makeSurfaceTexture(pf.top, pf.w, pf.d);
  const topMesh = new THREE.Mesh(
    new THREE.BoxGeometry(pf.w - 0.12, 0.06, pf.d - 0.12),
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.9 })
  );
  topMesh.position.y = -0.02;
  topMesh.receiveShadow = true;
  g.add(topMesh);

  // 平台四側的黃黑警示條
  const stripH = 0.24;
  const stripY = -0.18;
  const texW = makeHazardTexture(pf.w);
  const texD = makeHazardTexture(pf.d);
  const matW = new THREE.MeshStandardMaterial({ map: texW, roughness: 0.8 });
  const matD = new THREE.MeshStandardMaterial({ map: texD, roughness: 0.8 });

  const front = new THREE.Mesh(new THREE.PlaneGeometry(pf.w, stripH), matW);
  front.position.set(0, stripY, pf.d / 2 + 0.01);
  g.add(front);

  const back = new THREE.Mesh(new THREE.PlaneGeometry(pf.w, stripH), matW);
  back.position.set(0, stripY, -pf.d / 2 - 0.01);
  back.rotation.y = Math.PI;
  g.add(back);

  const right = new THREE.Mesh(new THREE.PlaneGeometry(pf.d, stripH), matD);
  right.position.set(pf.w / 2 + 0.01, stripY, 0);
  right.rotation.y = Math.PI / 2;
  g.add(right);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(pf.d, stripH), matD);
  left.position.set(-pf.w / 2 - 0.01, stripY, 0);
  left.rotation.y = -Math.PI / 2;
  g.add(left);

  // 水面浮動白邊（像模型浮在水面上的浪花線）
  const foam = new THREE.Mesh(
    new THREE.BoxGeometry(pf.w + 0.55, 0.05, pf.d + 0.55),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  );
  foam.position.y = -0.82;
  g.add(foam);

  scene.add(g);

  // 可行走範圍內縮一點，避免踩出邊緣
  addWalkRect(pf.x, pf.z, pf.w - 0.8, pf.d - 0.8);
}

// 橋：深灰橋面 ＋ 黃色欄杆柱 ＋ 扶手
function bridge(x, z, len, wid = 3.4, horizontal = true) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  if (!horizontal) g.rotation.y = Math.PI / 2;

  box(len, 0.28, wid, C.bridge, 0, -0.13, 0, g);
  for (const side of [-1, 1]) {
    const rz = side * (wid / 2 - 0.12);
    box(len - 0.2, 0.1, 0.1, C.yellow, 0, 0.78, rz, g);
    box(len - 0.2, 0.06, 0.06, C.yellow, 0, 0.44, rz, g);
    const posts = Math.max(3, Math.floor(len / 1.4));
    for (let i = 0; i <= posts; i++) {
      const px = -len / 2 + 0.25 + ((len - 0.5) * i) / posts;
      box(0.11, 0.82, 0.11, C.yellow, px, 0.4, rz, g);
    }
  }

  scene.add(g);

  if (horizontal) {
    addWalkRect(x, z, len + 1.2, wid - 0.7);
  } else {
    addWalkRect(x, z, wid - 0.7, len + 1.2);
  }
}

// 連接五座平台的橋
bridge(-11, 0.5, 6.4, 3.6, true);    // 交通 ↔ 公園
bridge(0.5, -10.5, 7.4, 3.6, false); // 交通 ↔ 學校
bridge(11, -1.0, 6.4, 3.6, true);    // 交通 ↔ 水岸
bridge(0.0, 10.0, 6.4, 3.6, false);  // 【課堂練習 4】交通 ↔ 市場

// ==========================================
// 6. 場景道具函式（含自製 trashCan 與 mailbox）
// ==========================================
function tree(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  cyl(0.16, 0.24, 1.35, C.wood, 0, 0.675, 0, g, 7);
  ball(0.88, C.leaves[0], 0, 1.75, 0, g, 1);
  ball(0.68, C.leaves[1], 0.48, 1.5, 0.3, g, 1);
  ball(0.62, C.leaves[2], -0.42, 1.95, -0.25, g, 1);

  scene.add(g);
  addBlockCircle(x, z, 0.55 * scale);
}

function bench(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  box(1.6, 0.1, 0.5, C.wood, 0, 0.45, 0, g);
  box(1.6, 0.4, 0.08, C.wood, 0, 0.75, -0.22, g);
  for (const s of [-0.65, 0.65]) {
    box(0.08, 0.45, 0.45, C.dark, s, 0.225, 0, g);
  }
  scene.add(g);

  const rotated = Math.abs(Math.sin(rotY)) > 0.5;
  addBlockRect(x, z, rotated ? 0.65 : 1.7, rotated ? 1.7 : 0.65);
}

function lamp(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  cyl(0.06, 0.09, 2.8, C.dark, 0, 1.4, 0, g, 6);
  box(0.45, 0.08, 0.08, C.dark, 0.18, 2.75, 0, g);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff5c0,
    emissive: 0xffd54f,
    emissiveIntensity: 0.35,
    flatShading: true,
  });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), headMat);
  head.position.set(0.35, 2.66, 0);
  head.castShadow = true;
  g.add(head);

  // 夜晚光暈球（白天隱藏）
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffe082,
      transparent: true,
      opacity: 0.32,
    })
  );
  halo.position.set(0.35, 2.66, 0);
  halo.visible = false;
  g.add(halo);

  // 夜晚點光源（白天強度為 0）
  const pl = new THREE.PointLight(0xffd27d, 0, 10, 1.8);
  pl.position.set(0.35, 2.45, 0);
  g.add(pl);

  lampHeads.push({ headMat, halo });
  lampLights.push(pl);

  scene.add(g);
  addBlockCircle(x, z, 0.25);
}

function cone(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  box(0.42, 0.05, 0.42, C.orange, 0, 0.025, 0, g);
  cyl(0.04, 0.17, 0.55, C.orange, 0, 0.3, 0, g, 7);
  cyl(0.095, 0.125, 0.12, C.white, 0, 0.34, 0, g, 7);
  scene.add(g);
  addBlockCircle(x, z, 0.25);
}

// 【課堂練習 5：新道具】垃圾桶 trashCan()
function trashCan(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  cyl(0.24, 0.2, 0.62, C.green, 0, 0.31, 0, g, 8);       // 桶身
  cyl(0.27, 0.26, 0.08, C.dark, 0, 0.65, 0, g, 8);       // 桶蓋邊緣
  ball(0.22, C.green, 0, 0.68, 0, g, 1);                 // 圓頂蓋
  box(0.14, 0.06, 0.06, C.dark, 0, 0.88, 0, g);          // 蓋頂提把
  scene.add(g);
  addBlockCircle(x, z, 0.32);
}

// 【課堂練習 5：新道具】郵筒 mailbox()
function mailbox(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  cyl(0.07, 0.09, 0.65, C.dark, 0, 0.325, 0, g, 6);      // 底座柱
  box(0.44, 0.58, 0.36, C.red, 0, 0.9, 0, g);            // 紅色郵筒本體
  box(0.5, 0.08, 0.42, C.red, 0, 1.22, 0, g);            // 頂蓋
  box(0.32, 0.07, 0.05, C.dark, 0, 1.04, 0.18, g);       // 投信口
  box(0.22, 0.14, 0.03, C.white, 0, 0.82, 0.18, g);      // 郵政標牌
  scene.add(g);
  addBlockCircle(x, z, 0.36);
}

// 【課堂練習 4：市場攤位】配合「06 市場」平台
function marketStall(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  // 木頭攤車桌面與四根立柱
  box(2.4, 0.72, 1.1, C.wood, 0, 0.36, 0, g);
  box(2.55, 0.1, 1.25, C.white, 0, 0.75, 0, g);
  for (const px of [-1.1, 1.1]) {
    for (const pz of [-0.48, 0.48]) {
      box(0.09, 1.45, 0.09, C.dark, px, 1.45, pz, g);
    }
  }
  // 橘白相間遮陽棚（跟著 C.orange 變色）
  for (let i = 0; i < 5; i++) {
    const sx = -1.0 + i * 0.5;
    box(0.5, 0.14, 1.45, i % 2 === 0 ? C.orange : C.white, sx, 2.2, 0.05, g);
  }
  // 桌上的低多邊形蔬果商品
  ball(0.16, C.orange, -0.7, 0.92, 0.1, g, 0);
  ball(0.15, C.yellow, -0.35, 0.91, -0.1, g, 0);
  ball(0.16, C.green, 0.05, 0.92, 0.08, g, 0);
  ball(0.15, C.red, 0.45, 0.91, -0.05, g, 0);
  ball(0.16, C.yellow, 0.8, 0.92, 0.1, g, 0);

  scene.add(g);
  const rotated = Math.abs(Math.sin(rotY)) > 0.5;
  addBlockRect(x, z, rotated ? 1.4 : 2.6, rotated ? 2.6 : 1.4);
}

function bike(x = 0, z = 0, rotY = 0, addToScene = true) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const wheelGeo = new THREE.TorusGeometry(0.28, 0.055, 6, 12);
  const wheelMat = mat(C.dark);
  const wFront = setShadow(new THREE.Mesh(wheelGeo, wheelMat));
  wFront.rotation.y = Math.PI / 2;
  wFront.position.set(0, 0.32, 0.48);
  g.add(wFront);

  const wBack = setShadow(new THREE.Mesh(wheelGeo, wheelMat));
  wBack.rotation.y = Math.PI / 2;
  wBack.position.set(0, 0.32, -0.48);
  g.add(wBack);

  box(0.06, 0.06, 0.96, C.orange, 0, 0.46, 0, g);
  box(0.06, 0.48, 0.06, C.orange, 0, 0.55, 0.42, g);
  box(0.42, 0.06, 0.06, C.dark, 0, 0.8, 0.42, g);
  box(0.16, 0.07, 0.24, C.dark, 0, 0.66, -0.18, g);

  if (addToScene) {
    scene.add(g);
    addBlockCircle(x, z, 0.5);
  }
  return g;
}

function bus(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  box(5.0, 1.85, 2.1, C.orange, 0, 1.28, 0, g);
  box(5.04, 0.22, 2.14, C.white, 0, 1.0, 0, g);
  box(2.2, 0.22, 1.2, C.white, 0, 2.3, 0, g);

  for (let i = -2; i <= 2; i++) {
    box(0.72, 0.62, 2.14, C.window, i * 0.9, 1.62, 0, g);
  }
  box(5.04, 0.68, 1.7, C.window, 0, 1.62, 0, g);
  for (const lz of [-0.68, 0.68]) {
    box(0.08, 0.22, 0.28, 0xfff5c0, 2.52, 0.72, lz, g);
  }

  for (const wx of [-1.55, 1.55]) {
    for (const wz of [-0.95, 0.95]) {
      const w = cyl(0.38, 0.38, 0.28, C.dark, wx, 0.38, wz, g, 10);
      w.rotation.x = Math.PI / 2;
    }
  }

  scene.add(g);
  const rotated = Math.abs(Math.sin(rotY)) > 0.5;
  addBlockRect(x, z, rotated ? 2.3 : 5.2, rotated ? 5.2 : 2.3);
}

function schoolBuilding(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  box(8.8, 3.0, 3.4, C.white, 0, 1.5, 0, g);
  box(9.2, 0.45, 3.8, C.orange, 0, 3.2, 0, g);
  box(2.0, 0.9, 1.2, C.orange, 0, 3.8, 0.4, g);
  cyl(0.32, 0.32, 0.1, C.white, 0, 3.82, 1.02, g, 10).rotation.x = Math.PI / 2;
  box(1.6, 1.5, 0.2, C.wood, 0, 0.75, 1.68, g);
  box(2.2, 0.15, 0.8, C.concrete, 0, 1.7, 1.95, g);
  for (const wx of [-3.1, -1.8, 1.8, 3.1]) {
    box(0.85, 0.75, 0.12, C.window, wx, 2.15, 1.7, g);
    box(0.85, 0.75, 0.12, C.window, wx, 1.05, 1.7, g);
  }

  scene.add(g);
  addBlockRect(x, z, 9.0, 3.8);
}

function harborTower(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  box(2.8, 2.0, 2.8, C.white, 0, 1.0, 0, g);
  box(3.1, 0.3, 3.1, C.orange, 0, 2.15, 0, g);
  cyl(0.65, 0.85, 2.4, C.white, 0, 3.4, 0, g, 8);
  cyl(0.76, 0.82, 0.42, C.orange, 0, 3.3, 0, g, 8);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffd54f,
    emissiveIntensity: 0.5,
    flatShading: true,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.55, 8), beaconMat);
  beacon.position.y = 4.85;
  g.add(beacon);

  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.05, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.28 })
  );
  halo.position.y = 4.85;
  halo.visible = false;
  g.add(halo);
  lampHeads.push({ headMat: beaconMat, halo });

  const pl = new THREE.PointLight(0xffd27d, 0, 16, 1.6);
  pl.position.set(0, 4.85, 0);
  g.add(pl);
  lampLights.push(pl);

  cyl(0.05, 0.65, 0.7, C.orange, 0, 5.45, 0, g, 8);

  scene.add(g);
  addBlockRect(x, z, 3.1, 3.1);
}

// 水面小船（裝飾，會隨波浪起伏）
const boat = new THREE.Group();
boat.position.set(29.2, -0.68, 1.5);
box(1.5, 0.45, 2.8, C.white, 0, 0.22, 0, boat);
box(1.56, 0.14, 2.86, C.orange, 0, 0.42, 0, boat);
box(0.95, 0.5, 0.95, C.window, 0, 0.68, -0.25, boat);
scene.add(boat);

// ==========================================
// 7. 佈置五塊平台的場景道具
// ==========================================
// 03 交通
bus(-3.2, -3.8, 0);
bench(4.5, -4.6, 0);
cone(5.2, 4.5);
cone(6.1, 4.5);
cone(5.65, 5.3);
bike(5.8, 2.3, 0.25);
bike(5.8, 3.2, 0.15);
lamp(-6.5, -5.3);
lamp(2.6, -5.6);
tree(-6.4, 5.2, 1.0);
tree(6.5, -5.6, 0.9);
mailbox(5.6, -3.4, -Math.PI / 2); // 【練習 5】郵筒
trashCan(3.2, -5.4);              // 【練習 5】垃圾桶
cyl(0.05, 0.05, 2.1, C.dark, -6.2, 1.05, -2.5, scene, 6);
box(0.55, 0.55, 0.08, C.orange, -6.2, 1.95, -2.5, scene);

// 08 公園
tree(-26.0, -4.0, 1.15);
tree(-23.2, -4.6, 0.95);
tree(-17.0, -4.2, 1.05);
tree(-26.2, 2.4, 1.1);
tree(-25.4, 6.2, 1.2);
tree(-18.2, 6.1, 1.0);
bench(-20.5, -2.8, 0);
bench(-24.0, 1.0, Math.PI / 2);
bench(-20.5, 4.8, Math.PI);
lamp(-17.8, -2.6);
lamp(-23.6, 4.8);
trashCan(-16.4, 5.1);             // 【練習 5】垃圾桶

// 05 學校
schoolBuilding(1.0, -21.2);
tree(-5.4, -22.0, 1.0);
tree(-5.4, -16.2, 0.95);
tree(7.4, -22.0, 1.05);
tree(7.4, -16.2, 0.95);
bench(-4.3, -18.6, Math.PI / 2);
bench(6.3, -18.6, -Math.PI / 2);
cone(4.6, -15.4);
cone(5.5, -15.4);
lamp(-2.6, -15.2);
lamp(3.6, -15.2);
bike(-4.8, -20.4, 0.35);
mailbox(-3.4, -15.2, 0);          // 【練習 5】郵筒

// 15 水岸
harborTower(22.6, -6.8);
bench(24.2, 0.6, -Math.PI / 2);
bench(24.2, 3.2, -Math.PI / 2);
lamp(18.5, -8.4);
lamp(23.6, 4.8);
tree(16.2, -7.8, 1.0);
tree(16.2, 4.5, 1.05);
cone(24.9, -3.5);
cone(24.9, -1.6);
trashCan(16.4, 2.2);              // 【練習 5】垃圾桶

// 【課堂練習 4】06 市場道具
marketStall(-4.4, 18.2, Math.PI / 2);
marketStall(4.4, 18.2, -Math.PI / 2);
marketStall(0.0, 21.4, Math.PI);
lamp(-2.4, 14.5);
lamp(2.4, 14.5);
tree(-5.6, 14.6, 0.95);
tree(5.6, 14.6, 0.95);
mailbox(-3.2, 14.5, 0);           // 【練習 5】郵筒
trashCan(3.2, 14.5);              // 【練習 5】垃圾桶

// ==========================================
// 8. 大頭公仔角色、走路動畫、路人與騎士
// ==========================================
function makeChibi({
  shirt = C.orange,
  pants = C.dark,
  hair = 0x2b1d14,
  helmet = null,
  bag = null,
} = {}) {
  const g = new THREE.Group();

  const body = setShadow(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.32, 4, 8), mat(shirt))
  );
  body.position.y = 0.78;
  g.add(body);

  const head = setShadow(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 2), mat(C.skin))
  );
  head.position.y = 1.36;
  g.add(head);

  for (const ex of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 6),
      mat(C.dark)
    );
    eye.position.set(ex, 1.38, 0.34);
    g.add(eye);
  }

  if (helmet !== null) {
    const helm = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.41, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        mat(helmet)
      )
    );
    helm.position.y = 1.4;
    g.add(helm);
    box(0.5, 0.06, 0.22, helmet, 0, 1.46, 0.34, g);
  } else {
    const hairCap = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
        mat(hair)
      )
    );
    hairCap.position.y = 1.4;
    hairCap.rotation.x = -0.18;
    g.add(hairCap);
  }

  if (bag !== null) {
    box(0.32, 0.38, 0.18, bag, 0, 0.82, -0.26, g);
  }

  function makeLimb(r, len, color, x, y) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = setShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 6), mat(color))
    );
    m.position.y = -len / 2 - r * 0.5;
    pivot.add(m);
    g.add(pivot);
    return pivot;
  }

  const armL = makeLimb(0.08, 0.24, shirt, -0.31, 0.96);
  const armR = makeLimb(0.08, 0.24, shirt, 0.31, 0.96);
  const legL = makeLimb(0.095, 0.24, pants, -0.13, 0.48);
  const legR = makeLimb(0.095, 0.24, pants, 0.13, 0.48);

  g.userData = { phase: 0, armL, armR, legL, legR, body };
  return g;
}

function animateWalk(ch, amount, dt) {
  const u = ch.userData;
  if (amount > 0.01) {
    u.phase += dt * 10 * amount;
    const sw = Math.sin(u.phase) * 0.7 * amount;
    u.legL.rotation.x = sw;
    u.legR.rotation.x = -sw;
    u.armL.rotation.x = -sw;
    u.armR.rotation.x = sw;
    ch.position.y = Math.abs(Math.sin(u.phase)) * 0.06 * amount;
  } else {
    const decay = Math.min(1, dt * 12);
    u.legL.rotation.x *= 1 - decay;
    u.legR.rotation.x *= 1 - decay;
    u.armL.rotation.x *= 1 - decay;
    u.armR.rotation.x *= 1 - decay;
    ch.position.y *= 1 - decay;
  }
}

// 角色造型預設清單（對應 mp.js 的 look 編號 0 ~ 5）
const AVATAR_PRESETS = [
  { id: 0, label: '珊瑚旅人', swatch: '#f05d43', hat: '#2b1d14', style: { shirt: C.orange, hair: 0x2b1d14, bag: 0x5b8def } },
  { id: 1, label: '晴空學生', swatch: '#5b8def', hat: '#1f232b', style: { shirt: 0x5b8def, hair: 0x1f232b, bag: C.yellow } },
  { id: 2, label: '工地小將', swatch: '#f2c230', hat: '#f05d43', style: { shirt: C.yellow, helmet: C.orange, bag: C.dark } },
  { id: 3, label: '森林探險', swatch: '#5fb878', hat: '#4a3426', style: { shirt: C.green, hair: 0x4a3426, bag: C.wood } },
  { id: 4, label: '薰衣草畫家', swatch: '#9b7ed9', hat: '#3b281c', style: { shirt: 0x9b7ed9, hair: 0x3b281c, bag: C.white } },
  { id: 5, label: '櫻花騎士', swatch: '#f28ba8', hat: '#faf8f5', style: { shirt: 0xf28ba8, helmet: C.white, bag: C.orange } },
];

function getAvatarPreset(lookId) {
  const n = Number(lookId);
  const idx = Number.isFinite(n) ? Math.abs(Math.floor(n)) % AVATAR_PRESETS.length : 0;
  return AVATAR_PRESETS[idx];
}

// 玩家角色（可於登入選角後即時切換外觀）
let player = makeChibi(AVATAR_PRESETS[0].style);
player.position.set(0, 0, 2.5);
scene.add(player);

function setPlayerAvatar(lookId) {
  const prevPos = player.position.clone();
  const prevRotY = player.rotation.y;
  scene.remove(player);
  player = makeChibi(getAvatarPreset(lookId).style);
  player.position.copy(prevPos);
  player.rotation.y = prevRotY;
  scene.add(player);
}

// 【課堂練習 2：新角色】戴紅色安全帽、穿白衣服的人，放在水岸區
const harborWorker = makeChibi({
  shirt: C.white,
  pants: 0x3b4d63,
  helmet: C.red,
  bag: C.orange,
});
harborWorker.position.set(22.6, 0, -2.5);
harborWorker.rotation.y = -Math.PI / 2;
scene.add(harborWorker);
addBlockCircle(22.6, -2.5, 0.45);

// 路人陣列 walkers（含【課堂練習 3：新路人】在公園繞一圈）
const walkers = [
  {
    ch: makeChibi({ shirt: 0xf2a6b8, helmet: C.yellow, bag: C.orange }),
    speed: 2.0,
    path: [
      new THREE.Vector3(-2.5, 0, -16.0),
      new THREE.Vector3(3.5, 0, -16.0),
      new THREE.Vector3(3.5, 0, -18.0),
      new THREE.Vector3(-2.5, 0, -18.0),
    ],
    idx: 0,
  },
  {
    ch: makeChibi({ shirt: 0x6ab095, hair: 0x4a3426 }),
    speed: 1.7,
    path: [
      new THREE.Vector3(-17.8, 0, -0.8),
      new THREE.Vector3(-21.6, 0, -0.8),
      new THREE.Vector3(-21.6, 0, 2.6),
      new THREE.Vector3(-17.8, 0, 2.6),
    ],
    idx: 0,
  },
  // 【課堂練習 3：新路人】在公園繞一圈的新路人
  {
    ch: makeChibi({ shirt: C.yellow, hair: 0x3b281c, bag: 0x6495ed }),
    speed: 2.1,
    path: [
      new THREE.Vector3(-16.2, 0, -1.6),
      new THREE.Vector3(-16.2, 0, 3.6),
      new THREE.Vector3(-22.4, 0, 3.6),
      new THREE.Vector3(-22.4, 0, -1.6),
    ],
    idx: 0,
  },
  {
    ch: makeChibi({ shirt: 0x6495ed, hair: 0x222222, bag: C.yellow }),
    speed: 1.85,
    path: [
      new THREE.Vector3(17.5, 0, -4.2),
      new THREE.Vector3(21.2, 0, -4.2),
      new THREE.Vector3(21.2, 0, 3.6),
      new THREE.Vector3(17.5, 0, 3.6),
    ],
    idx: 0,
  },
  // 市場逛街路人
  {
    ch: makeChibi({ shirt: 0x9b7ed9, hair: 0x2b1d14, bag: C.white }),
    speed: 1.65,
    path: [
      new THREE.Vector3(-2.2, 0, 16.0),
      new THREE.Vector3(2.2, 0, 16.0),
      new THREE.Vector3(2.2, 0, 19.2),
      new THREE.Vector3(-2.2, 0, 19.2),
    ],
    idx: 0,
  },
];

for (const w of walkers) {
  w.ch.position.copy(w.path[0]);
  scene.add(w.ch);
}

// 騎士：公仔坐在 bike() 上，雙手往前握把手、雙腳踩踏板
const riderGroup = new THREE.Group();
const riderBike = bike(0, 0, 0, false);
const riderChibi = makeChibi({ shirt: 0x4ca6a8, helmet: C.yellow, bag: C.orange });
riderChibi.position.set(0, 0.32, -0.14);
riderChibi.userData.armL.rotation.x = -1.15;
riderChibi.userData.armR.rotation.x = -1.15;
riderGroup.add(riderBike);
riderGroup.add(riderChibi);
scene.add(riderGroup);

const riderPath = [
  new THREE.Vector3(-4.8, 0, 0.5),
  new THREE.Vector3(3.2, 0, 0.5),
  new THREE.Vector3(3.2, 0, 3.6),
  new THREE.Vector3(-4.8, 0, 3.6),
];
let riderIdx = 0;
let riderPhase = 0;
riderGroup.position.copy(riderPath[0]);

// ==========================================
// 9. 集章點（6 題島嶼挑戰）與 【延伸挑戰】旋轉金幣收集物
// ==========================================
const QUIZ_STATIONS = [
  {
    no: '03',
    name: '交通',
    x: platforms[0].stampX,
    z: platforms[0].stampZ,
    question: '在「03 交通」廣場上停靠的公車，主要配色是哪一種？',
    options: ['珊瑚橘紅配米白', '全黑配紫色', '螢光綠配粉紅'],
    answer: 0,
  },
  {
    no: '08',
    name: '公園',
    x: platforms[1].stampX,
    z: platforms[1].stampZ,
    question: '「08 公園」平台的地面材質是什麼？',
    options: ['木棧道', '公園草地', '操場沙地'],
    answer: 1,
  },
  {
    no: '05',
    name: '學校',
    x: platforms[2].stampX,
    z: platforms[2].stampZ,
    question: '在島嶼地圖中，按下哪一個鍵可以切換白天與夜晚模式？',
    options: ['空白鍵', 'M 鍵', 'N 鍵'],
    answer: 2,
  },
  {
    no: '15',
    name: '水岸',
    x: platforms[3].stampX,
    z: platforms[3].stampZ,
    question: '「15 水岸」區戴著安全帽向大家揮手的角色，戴的是什麼顏色的安全帽？',
    options: ['紅色安全帽', '藍色安全帽', '黑色安全帽'],
    answer: 0,
  },
  {
    no: '06',
    name: '市場',
    x: platforms[4].stampX,
    z: platforms[4].stampZ,
    question: '「06 市場」平台位於中央「03 交通」廣場的哪個方向？',
    options: ['透過木橋往南（市場橋）連接', '完全沒有橋樑連接', '位在學校校舍屋頂上'],
    answer: 0,
  },
  {
    no: '16',
    name: '燈塔',
    x: 19.5,
    z: -5.8,
    question: '在全班多人連線模式中，完成全部 6 題後是由誰的時間決定名次與用時？',
    options: ['玩家自己的電腦時間', '老師全班共用伺服器的時間', '隨機抽籤決定'],
    answer: 1,
  },
];

const stamps = QUIZ_STATIONS.map((st, idx) => {
  const ringMat = new THREE.MeshBasicMaterial({
    color: C.orange,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.15, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(st.x, 0.03, st.z);
  scene.add(ring);

  const innerMat = new THREE.MeshBasicMaterial({
    color: C.orange,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  });
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(st.x, 0.025, st.z);
  scene.add(inner);

  return {
    index: idx,
    no: st.no,
    name: st.name,
    x: st.x,
    z: st.z,
    question: st.question,
    options: st.options,
    answer: st.answer,
    done: false,
    hadWrong: false,
    firstTrySolved: false,
    ring,
    ringMat,
    innerMat,
  };
});

// 【延伸挑戰：收集物】分布在各平台與橋上的旋轉金幣
const coinCoords = [
  [3.0, -1.5],     // 交通
  [-11.0, 0.5],    // 公園橋
  [-19.0, -0.5],   // 公園
  [-22.0, 3.0],    // 公園
  [0.5, -10.5],    // 學校橋
  [-2.0, -16.8],   // 學校
  [11.0, -1.0],    // 水岸橋
  [19.5, 2.8],     // 水岸
  [0.0, 10.0],     // 市場橋
  [0.0, 15.2],     // 市場
];

const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.09, 10);
const coinMat = new THREE.MeshStandardMaterial({
  color: C.gold,
  emissive: 0x7a5200,
  emissiveIntensity: 0.35,
  metalness: 0.4,
  roughness: 0.3,
  flatShading: true,
});

const coins = coinCoords.map(([x, z], i) => {
  const m = setShadow(new THREE.Mesh(coinGeo, coinMat));
  m.rotation.z = Math.PI / 2;
  m.position.set(x, 0.72, z);
  scene.add(m);
  return { x, z, mesh: m, collected: false, offset: i * 0.7 };
});

let coinScore = 0;
let coinsCollected = 0;

// 【延伸挑戰：晚上模式】切換函式
function setNightMode(night) {
  isNight = night;
  if (isNight) {
    scene.background.setHex(C.skyNight);
    waterMat.color.setHex(C.waterNight);
    hemiLight.color.setHex(0x6c8cc2);
    hemiLight.groundColor.setHex(0x1f2b3a);
    hemiLight.intensity = 0.48;
    sun.color.setHex(0x9bc4ff);
    sun.intensity = 0.5;
    for (const lh of lampHeads) {
      lh.headMat.emissiveIntensity = 2.0;
      lh.halo.visible = true;
    }
    for (const pl of lampLights) {
      pl.intensity = 3.2;
    }
  } else {
    scene.background.setHex(C.water);
    waterMat.color.setHex(C.water);
    hemiLight.color.setHex(0xffffff);
    hemiLight.groundColor.setHex(0x9fbfa0);
    hemiLight.intensity = 1.5;
    sun.color.setHex(0xfff2dd);
    sun.intensity = 1.7;
    for (const lh of lampHeads) {
      lh.headMat.emissiveIntensity = 0.35;
      lh.halo.visible = false;
    }
    for (const pl of lampLights) {
      pl.intensity = 0;
    }
  }
}

// 點擊地面的目標指示圈
const targetRingMat = new THREE.MeshBasicMaterial({
  color: C.white,
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
});
const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.45, 20), targetRingMat);
targetRing.rotation.x = -Math.PI / 2;
targetRing.position.y = 0.04;
targetRing.visible = false;
scene.add(targetRing);

// ==========================================
// 10. 移動、碰撞與 Raycasting
// ==========================================
const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const SCREEN_UP = new THREE.Vector3(-1, 0, -1).normalize();
const PLAYER_R = 0.42;

function canStand(x, z) {
  let inside = false;
  for (const r of walkRects) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      inside = true;
      break;
    }
  }
  if (!inside) return false;

  for (const b of blockRects) {
    if (
      x >= b.minX - PLAYER_R &&
      x <= b.maxX + PLAYER_R &&
      z >= b.minZ - PLAYER_R &&
      z <= b.maxZ + PLAYER_R
    ) {
      return false;
    }
  }

  for (const c of blockCircles) {
    const dx = x - c.x;
    const dz = z - c.z;
    const minDist = c.r + PLAYER_R;
    if (dx * dx + dz * dz < minDist * minDist) return false;
  }

  return true;
}

function tryMove(dx, dz) {
  const cx = player.position.x;
  const cz = player.position.z;

  if (canStand(cx + dx, cz + dz)) {
    player.position.x = cx + dx;
    player.position.z = cz + dz;
    return true;
  }
  if (Math.abs(dx) > 1e-4 && canStand(cx + dx, cz)) {
    player.position.x = cx + dx;
    return true;
  }
  if (Math.abs(dz) > 1e-4 && canStand(cx, cz + dz)) {
    player.position.z = cz + dz;
    return true;
  }
  return false;
}

const ray = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let walkTarget = null;
let toastText = '';
let toastTimer = 0;

let labelHitboxes = [];
const camTarget = player.position.clone();

function followPath(obj, path, idx, speed, dt) {
  const dest = path[idx];
  const dx = dest.x - obj.position.x;
  const dz = dest.z - obj.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.2) {
    return (idx + 1) % path.length;
  }
  const step = Math.min(dist, speed * dt);
  obj.position.x += (dx / dist) * step;
  obj.position.z += (dz / dist) * step;
  obj.rotation.y = Math.atan2(dx, dz);
  return idx;
}

// ==========================================
// 10.5 全班共用伺服器多人連線（一律透過 mp.js）
// ==========================================
const SERVER_URL = 'https://cfchen58.synology.me:3443';

const remotePlayers = new Map(); // id -> { id, name, look, mesh, targetX, targetZ, targetR, n, done, emote, emoteUntil }
const mpState = {
  joined: false,
  myId: null,
  myName: '',
  myLook: 0,
  room: '',
  myEmote: '',
  myEmoteUntil: 0,
  activeQuizIndex: null,
  quizCooldownUntil: 0,
  lastTriggeredStamp: -1,
};

// DOM 元件參照
const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const nicknameInput = document.getElementById('nickname-input');
const roomInput = document.getElementById('room-input');
const avatarGrid = document.getElementById('avatar-grid');
const loginStatus = document.getElementById('login-status');
const loginError = document.getElementById('login-error');
const joinBtn = document.getElementById('join-btn');

const mpPanel = document.getElementById('mp-panel');
const connDot = document.getElementById('conn-dot');
const roomLabel = document.getElementById('room-label');
const onlineCountLabel = document.getElementById('online-count');
const mpToggleBtn = document.getElementById('mp-toggle-btn');
const tabRankBtn = document.getElementById('tab-rank-btn');
const tabChatBtn = document.getElementById('tab-chat-btn');
const panelRank = document.getElementById('panel-rank');
const panelChat = document.getElementById('panel-chat');
const rankListEl = document.getElementById('rank-list');
const chatLogEl = document.getElementById('chat-log');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const openQuizBtn = document.getElementById('open-quiz-btn');

const quizOverlay = document.getElementById('quiz-overlay');
const quizStationBadge = document.getElementById('quiz-station-badge');
const quizQuestionEl = document.getElementById('quiz-question');
const quizOptionsEl = document.getElementById('quiz-options');
const quizFeedbackEl = document.getElementById('quiz-feedback');
const quizTabsEl = document.getElementById('quiz-tabs');
const quizCloseBtn = document.getElementById('quiz-close-btn');

function isAnyModalOpen() {
  return (
    (loginOverlay && !loginOverlay.hidden) ||
    (quizOverlay && !quizOverlay.hidden)
  );
}

function isTypingInInput() {
  const el = document.activeElement;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
}

function formatMs(ms) {
  const sec = Math.max(0, Math.round(Number(ms || 0) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// 建立登入畫面的 6 個角色造型按鈕
function renderAvatarChoices() {
  if (!avatarGrid) return;
  avatarGrid.textContent = '';
  for (const preset of AVATAR_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `avatar-option${preset.id === mpState.myLook ? ' selected' : ''}`;

    const swatch = document.createElement('div');
    swatch.className = 'avatar-swatch';
    swatch.style.background = preset.swatch;
    swatch.style.setProperty('--hat-color', preset.hat);

    const name = document.createElement('span');
    name.className = 'avatar-name';
    name.textContent = preset.label;

    btn.appendChild(swatch);
    btn.appendChild(name);
    btn.addEventListener('click', () => {
      mpState.myLook = preset.id;
      setPlayerAvatar(preset.id);
      renderAvatarChoices();
    });
    avatarGrid.appendChild(btn);
  }
}
renderAvatarChoices();

function setLoginStatus(state, text) {
  if (loginStatus) {
    loginStatus.textContent = text || '';
    loginStatus.className = `status-line ${state || ''}`.trim();
  }
  if (connDot) {
    connDot.className = `conn-dot ${state || ''}`.trim();
  }
}

function showLoginError(msg) {
  if (!loginError) return;
  if (!msg) {
    loginError.hidden = true;
    loginError.textContent = '';
  } else {
    loginError.hidden = false;
    loginError.textContent = msg;
  }
}

function reportProgress() {
  if (!window.MP || !MP.joined) return;
  const n = stamps.filter((s) => s.done).length;
  const firstTry = stamps.filter((s) => s.done && s.firstTrySolved).length;
  MP.progress(n, firstTry);
}

function appendChatMessage(msg) {
  if (!chatLogEl || !msg) return;
  const div = document.createElement('div');
  if (msg.sys) {
    div.className = 'chat-msg sys';
    div.textContent = String(msg.text || '');
  } else {
    div.className = 'chat-msg';
    const sender = document.createElement('span');
    sender.className = 'chat-sender';
    sender.textContent = `${msg.name || '玩家'}：`;
    const body = document.createElement('span');
    body.textContent = String(msg.text || '');
    div.appendChild(sender);
    div.appendChild(body);
  }
  chatLogEl.appendChild(div);
  while (chatLogEl.children.length > 60) {
    chatLogEl.removeChild(chatLogEl.firstChild);
  }
  chatLogEl.scrollTop = chatLogEl.scrollHeight;
}

function renderRankBoard(data) {
  if (!rankListEl) return;
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.ranking)
      ? data.ranking
      : [];
  rankListEl.textContent = '';

  if (list.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'rank-empty';
    empty.textContent = '還沒有人上榜，搶第一名吧！';
    rankListEl.appendChild(empty);
    return;
  }

  list.forEach((row, index) => {
    const isMe = row.id === mpState.myId;
    const isDone = Boolean(row.done || Number(row.n || 0) >= stamps.length);
    const li = document.createElement('li');
    const topClass = isDone && index < 3 ? ` top-${index + 1}` : '';
    li.className = `rank-item${topClass}${isMe ? ' is-me' : ''}`;

    const num = document.createElement('div');
    num.className = 'rank-num';
    num.textContent = isDone ? (['1', '2', '3'][index] || String(row.rank || index + 1)) : '–';

    const dot = document.createElement('div');
    dot.className = 'rank-dot';
    dot.style.background = getAvatarPreset(row.look).swatch;

    const info = document.createElement('div');
    info.className = 'rank-info';

    const nameRow = document.createElement('div');
    nameRow.className = 'rank-name-row';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'rank-name';
    nameSpan.textContent = String(row.name || '玩家').slice(0, 12);
    nameRow.appendChild(nameSpan);

    if (isMe) {
      const meTag = document.createElement('span');
      meTag.className = 'me-tag';
      meTag.textContent = '你';
      nameRow.appendChild(meTag);
    }

    const sub = document.createElement('div');
    sub.className = 'rank-sub';
    sub.textContent = isDone
      ? `一次對 ${Number(row.firstTry || 0)} 題`
      : '探索集章進行中';

    info.appendChild(nameRow);
    info.appendChild(sub);

    const score = document.createElement('div');
    score.className = 'rank-score';
    const corr = document.createElement('div');
    corr.className = `rank-correct${isDone ? ' done' : ''}`;
    corr.textContent = `${Number(row.n || 0)}/${stamps.length}`;
    score.appendChild(corr);

    if (isDone && row.used !== undefined && row.used !== null) {
      const timeEl = document.createElement('div');
      timeEl.className = 'rank-time';
      timeEl.textContent = formatMs(row.used);
      score.appendChild(timeEl);
    }

    li.appendChild(num);
    li.appendChild(dot);
    li.appendChild(info);
    li.appendChild(score);
    rankListEl.appendChild(li);
  });
}

function syncRemotePlayers(list) {
  if (!Array.isArray(list)) return;
  if (onlineCountLabel) {
    onlineCountLabel.textContent = `${list.length} 人`;
  }
  const activeIds = new Set();

  for (const item of list) {
    if (!item || item.me || item.id === mpState.myId) continue;
    activeIds.add(item.id);

    const tx = Number.isFinite(item.x) ? item.x : 0;
    const tz = Number.isFinite(item.z) ? item.z : 0;
    const tr = Number.isFinite(item.r) ? item.r : 0;
    const look = Number.isFinite(item.look) ? item.look : 0;

    let rp = remotePlayers.get(item.id);
    if (!rp) {
      const mesh = makeChibi(getAvatarPreset(look).style);
      mesh.position.set(tx, 0, tz);
      mesh.rotation.y = tr;
      scene.add(mesh);
      rp = {
        id: item.id,
        name: String(item.name || '玩家'),
        look,
        mesh,
        targetX: tx,
        targetZ: tz,
        targetR: tr,
        n: Number(item.n || 0),
        done: Boolean(item.done),
        emote: '',
        emoteUntil: 0,
      };
      remotePlayers.set(item.id, rp);
    } else {
      rp.name = String(item.name || rp.name);
      rp.n = Number(item.n || 0);
      rp.done = Boolean(item.done);
      if (rp.look !== look) {
        const oldPos = rp.mesh.position.clone();
        const oldRot = rp.mesh.rotation.y;
        scene.remove(rp.mesh);
        rp.mesh = makeChibi(getAvatarPreset(look).style);
        rp.mesh.position.copy(oldPos);
        rp.mesh.rotation.y = oldRot;
        rp.look = look;
        scene.add(rp.mesh);
      }
      rp.targetX = tx;
      rp.targetZ = tz;
      rp.targetR = tr;
    }
  }

  for (const [id, rp] of remotePlayers.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(rp.mesh);
      remotePlayers.delete(id);
    }
  }
}

// 答題彈窗控制
function openQuizModal(index) {
  const idx = index >= 0 && index < stamps.length ? index : 0;
  mpState.activeQuizIndex = idx;
  walkTarget = null;
  targetRing.visible = false;
  if (quizOverlay) quizOverlay.hidden = false;
  renderQuizContent();
}

function closeQuizModal() {
  mpState.activeQuizIndex = null;
  mpState.quizCooldownUntil = performance.now() + 1800;
  if (quizOverlay) quizOverlay.hidden = true;
}

function renderQuizContent() {
  const s = stamps[mpState.activeQuizIndex];
  if (!s) return;

  quizStationBadge.textContent = `${s.no} ${s.name}${s.done ? '（已完成 ✓）' : ''}`;
  quizQuestionEl.textContent = s.question;
  quizFeedbackEl.className = 'quiz-feedback';
  quizFeedbackEl.textContent = s.done
    ? (s.firstTrySolved ? '已於第一次作答就答對！' : '已完成這站集章挑戰！')
    : '';

  quizOptionsEl.textContent = '';
  s.options.forEach((optText, optIdx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-option-btn';
    btn.textContent = `${String.fromCharCode(65 + optIdx)}. ${optText}`;
    if (s.done) {
      btn.disabled = true;
      if (optIdx === s.answer) btn.classList.add('correct');
    } else {
      btn.addEventListener('click', () => handleQuizAnswer(s, optIdx, btn));
    }
    quizOptionsEl.appendChild(btn);
  });

  quizTabsEl.textContent = '';
  stamps.forEach((st, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `quiz-tab${i === mpState.activeQuizIndex ? ' active' : ''}${st.done ? ' done' : ''}`;
    tab.textContent = `${st.no} ${st.name}${st.done ? ' ✓' : ''}`;
    tab.addEventListener('click', () => {
      mpState.activeQuizIndex = i;
      renderQuizContent();
    });
    quizTabsEl.appendChild(tab);
  });
}

function handleQuizAnswer(stamp, chosenIdx, clickedBtn) {
  if (stamp.done) return;
  if (chosenIdx === stamp.answer) {
    stamp.done = true;
    stamp.firstTrySolved = !stamp.hadWrong;
    stamp.ringMat.color.setHex(C.green);
    stamp.innerMat.color.setHex(C.green);
    reportProgress();

    const doneCount = stamps.filter((s) => s.done).length;
    toastText =
      doneCount === stamps.length
        ? '恭喜完成全部 6 題！已回報至全班排行榜！'
        : `答對了！完成集章：${stamp.no} ${stamp.name}（${doneCount}/${stamps.length}）`;
    toastTimer = 3.0;
    renderQuizContent();
  } else {
    stamp.hadWrong = true;
    clickedBtn.classList.add('wrong');
    clickedBtn.disabled = true;
    quizFeedbackEl.className = 'quiz-feedback wrong';
    quizFeedbackEl.textContent = '再想想看喔！選出正確答案即可完成集章。';
  }
}

// 綁定面板分頁、聊天、快捷表情與登入表單
if (mpToggleBtn && mpPanel) {
  mpToggleBtn.addEventListener('click', () => {
    const collapsed = mpPanel.classList.toggle('collapsed');
    mpToggleBtn.textContent = collapsed ? '＋' : '－';
  });
}

function switchMpTab(tab) {
  const isRank = tab === 'rank';
  tabRankBtn?.classList.toggle('active', isRank);
  tabChatBtn?.classList.toggle('active', !isRank);
  if (panelRank) panelRank.hidden = !isRank;
  if (panelChat) panelChat.hidden = isRank;
  if (!isRank && chatLogEl) {
    chatLogEl.scrollTop = chatLogEl.scrollHeight;
  }
}

tabRankBtn?.addEventListener('click', () => switchMpTab('rank'));
tabChatBtn?.addEventListener('click', () => switchMpTab('chat'));

if (chatForm) {
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = (chatInput?.value || '').trim();
    if (!text || !window.MP) return;
    MP.chat(text);
    chatInput.value = '';
  });
}

document.querySelectorAll('.emote-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const emoji = btn.dataset.emote || '👋';
    mpState.myEmote = emoji;
    mpState.myEmoteUntil = performance.now() + 2600;
    if (window.MP && MP.joined) {
      MP.send('emote', { emoji });
    }
  });
});

if (openQuizBtn) {
  openQuizBtn.addEventListener('click', () => {
    const firstUndone = stamps.findIndex((s) => !s.done);
    openQuizModal(firstUndone >= 0 ? firstUndone : 0);
  });
}

if (quizCloseBtn) {
  quizCloseBtn.addEventListener('click', closeQuizModal);
}

// 註冊 mp.js 事件監聽（不直接操作 socket.io）
if (window.MP) {
  MP.on('status', (state, text) => {
    setLoginStatus(state, text);
    if (state === 'error') {
      if (joinBtn) joinBtn.disabled = false;
      if (loginOverlay && !loginOverlay.hidden) {
        showLoginError(text || '連線發生錯誤，請稍後再試。');
      } else {
        toastText = text || '伺服器連線異常';
        toastTimer = 2.6;
      }
    } else if (state === 'offline') {
      if (roomLabel) roomLabel.textContent = '已離線，嘗試重連中…';
    }
  });

  MP.on('welcome', (info) => {
    mpState.joined = true;
    mpState.myId = info.id;
    mpState.myName = info.name;
    mpState.room = info.room || '';
    if (joinBtn) joinBtn.disabled = false;
    if (loginOverlay) loginOverlay.hidden = true;
    if (mpPanel) mpPanel.hidden = false;
    if (roomLabel) roomLabel.textContent = `房間：${mpState.room || '預設'}`;
    toastText = `歡迎 ${mpState.myName} 進入房間「${mpState.room || '預設'}」！`;
    toastTimer = 3.0;
    MP.move(player.position.x, player.position.z, player.rotation.y);
    reportProgress();
  });

  MP.on('players', syncRemotePlayers);
  MP.on('rank', renderRankBoard);
  MP.on('chat', appendChatMessage);

  MP.onMessage('emote', (data, from) => {
    const emoji = String(data?.emoji || '👋').slice(0, 4);
    const senderName = from?.name || '同學';
    if (from?.id === mpState.myId) {
      mpState.myEmote = emoji;
      mpState.myEmoteUntil = performance.now() + 2600;
    } else if (from?.id && remotePlayers.has(from.id)) {
      const rp = remotePlayers.get(from.id);
      rp.emote = emoji;
      rp.emoteUntil = performance.now() + 2600;
    }
    toastText = `${senderName} 送出 ${emoji}`;
    toastTimer = 1.8;
  });
} else {
  setLoginStatus('error', '找不到 mp.js，無法連線全班伺服器');
}

if (loginForm) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    showLoginError('');
    if (!window.MP) {
      showLoginError('找不到 mp.js，請確認 mp.js 位於專案目錄中。');
      return;
    }
    const rawName = (nicknameInput?.value || '').trim();
    const cleanName = Array.from(rawName).slice(0, 12).join('');
    if (!cleanName) {
      showLoginError('請輸入 1 ~ 12 字的暱稱。');
      return;
    }
    const room = (roomInput?.value || '').trim();
    mpState.myName = cleanName;
    setPlayerAvatar(mpState.myLook);
    if (joinBtn) joinBtn.disabled = true;
    MP.connect(SERVER_URL, { name: cleanName, look: mpState.myLook, room });
  });
}

// ==========================================
// 11. 每幀更新：update(p, dt, t)
// ==========================================
function update(p, dt, t) {
  let kx = 0;
  let ky = 0;
  if (!isAnyModalOpen() && !isTypingInInput()) {
    if (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68)) kx += 1;
    if (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65)) kx -= 1;
    if (p.keyIsDown(p.UP_ARROW) || p.keyIsDown(87)) ky += 1;
    if (p.keyIsDown(p.DOWN_ARROW) || p.keyIsDown(83)) ky -= 1;
  }

  let mx = 0;
  let mz = 0;
  let moving = 0;
  const playerSpeed = 6.2;

  if (kx !== 0 || ky !== 0) {
    walkTarget = null;
    targetRing.visible = false;
    mx = SCREEN_RIGHT.x * kx + SCREEN_UP.x * ky;
    mz = SCREEN_RIGHT.z * kx + SCREEN_UP.z * ky;
    const len = Math.hypot(mx, mz) || 1;
    mx /= len;
    mz /= len;
    moving = 1;
  } else if (walkTarget && !isAnyModalOpen()) {
    const dx = walkTarget.x - player.position.x;
    const dz = walkTarget.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.3) {
      walkTarget = null;
      targetRing.visible = false;
    } else {
      mx = dx / dist;
      mz = dz / dist;
      moving = 1;
    }
  }

  if (moving > 0) {
    const moved = tryMove(mx * playerSpeed * dt, mz * playerSpeed * dt);
    const targetRot = Math.atan2(mx, mz);
    let diff = targetRot - player.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.rotation.y += diff * Math.min(1, dt * 14);
    animateWalk(player, moved ? 1 : 0.25, dt);
    if (!moved && walkTarget) {
      walkTarget = null;
      targetRing.visible = false;
    }
  } else {
    animateWalk(player, 0, dt);
  }

  // 透過 mp.js 回報自己位置與面向（mp.js 內部自動節流）
  if (window.MP && MP.joined) {
    MP.move(player.position.x, player.position.z, player.rotation.y);
  }

  // 平滑插值更新同房間其他同學的位置、面向與走路動畫
  for (const rp of remotePlayers.values()) {
    const dx = rp.targetX - rp.mesh.position.x;
    const dz = rp.targetZ - rp.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    const blend = Math.min(1, dt * 12);
    rp.mesh.position.x += dx * blend;
    rp.mesh.position.z += dz * blend;

    let rotDiff = rp.targetR - rp.mesh.rotation.y;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    rp.mesh.rotation.y += rotDiff * blend;

    animateWalk(rp.mesh, dist > 0.04 ? Math.min(1, dist * 2.5) : 0, dt);
  }

  // 更新路人（walkers）
  for (const w of walkers) {
    w.idx = followPath(w.ch, w.path, w.idx, w.speed, dt);
    animateWalk(w.ch, 0.85, dt);
  }

  // 水岸紅帽白衣角色輕輕揮手致意
  harborWorker.userData.armR.rotation.x = -2.1 + Math.sin(t * 4.5) * 0.25;

  // 更新單車騎士
  riderIdx = followPath(riderGroup, riderPath, riderIdx, 4.2, dt);
  riderPhase += dt * 12;
  riderChibi.userData.legL.rotation.x = -0.6 + Math.sin(riderPhase) * 0.45;
  riderChibi.userData.legR.rotation.x = -0.6 - Math.sin(riderPhase) * 0.45;

  // 水面小船輕微搖晃
  boat.position.y = -0.68 + Math.sin(t * 2.2) * 0.06;
  boat.rotation.z = Math.sin(t * 1.7) * 0.04;

  // 集章答題偵測（走近未完成集章點開啟該站題目）
  let nearAnyStamp = -1;
  for (const s of stamps) {
    const pulse = 1 + Math.sin(t * 4) * 0.06;
    s.ring.scale.setScalar(s.done ? 1 : pulse);

    if (!s.done) {
      const d = Math.hypot(player.position.x - s.x, player.position.z - s.z);
      if (d < 1.3) {
        nearAnyStamp = s.index;
        if (
          mpState.joined &&
          !isAnyModalOpen() &&
          performance.now() > mpState.quizCooldownUntil &&
          mpState.lastTriggeredStamp !== s.index
        ) {
          mpState.lastTriggeredStamp = s.index;
          openQuizModal(s.index);
        }
      }
    }
  }
  if (nearAnyStamp === -1) {
    mpState.lastTriggeredStamp = -1;
  }

  // 【延伸挑戰】金幣旋轉與撿取偵測
  for (const c of coins) {
    if (c.collected) continue;
    c.mesh.rotation.y += dt * 2.6;
    c.mesh.position.y = 0.72 + Math.sin(t * 3.2 + c.offset) * 0.12;

    const d = Math.hypot(player.position.x - c.x, player.position.z - c.z);
    if (d < 0.95) {
      c.collected = true;
      c.mesh.visible = false;
      coinsCollected += 1;
      coinScore += 10;
      toastText = `撿到金幣 +10 分！（${coinsCollected}/${coins.length}）`;
      toastTimer = 2.0;
    }
  }

  if (targetRing.visible) {
    targetRing.scale.setScalar(1 + Math.sin(t * 8) * 0.12);
  }

  if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);

  // 攝影機與太陽跟著玩家移動
  camTarget.lerp(player.position, Math.min(1, dt * 8));
  camera.position.copy(camTarget).add(CAM_OFFSET);
  camera.lookAt(camTarget);

  sun.position.set(camTarget.x + 22, 34, camTarget.z + 18);
  sun.target.position.copy(camTarget);
  sun.target.updateMatrixWorld();
}

// ==========================================
// 12. 2D 介面繪製：drawHUD(p, t)
// ==========================================
function projectToScreen(x, y, z, p) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return {
    x: ((v.x + 1) / 2) * p.width,
    y: ((1 - v.y) / 2) * p.height,
    visible: v.z >= -1 && v.z <= 1,
  };
}

function drawHUD(p, t) {
  p.clear();
  p.textFont('system-ui, -apple-system, "Microsoft JhengHei", sans-serif');
  labelHitboxes = [];

  const accentHex = hexStr(C.orange);
  const greenHex = hexStr(C.green);

  // 1. 白色編號標籤（畫在每個集章點上方）
  for (const s of stamps) {
    const bob = Math.sin(t * 3 + Number(s.no)) * 0.14;
    const sp = projectToScreen(s.x, 2.6 + bob, s.z, p);
    if (!sp.visible) continue;

    const labelName = `${s.name}${s.done ? ' ✓' : ''}`;
    p.textSize(13);
    p.textStyle(p.BOLD);
    const pillW = 32 + p.textWidth(labelName) + 14;
    const pillH = 30;
    const rx = sp.x - pillW / 2;
    const ry = sp.y - pillH / 2;

    p.noStroke();
    p.fill(0, 0, 0, 35);
    p.rect(rx, ry + 3, pillW, pillH, 15);

    p.fill(255, 255, 255, 245);
    p.stroke(s.done ? greenHex : accentHex);
    p.strokeWeight(2);
    p.rect(rx, ry, pillW, pillH, 15);

    p.noStroke();
    p.fill(255, 255, 255, 245);
    p.triangle(sp.x - 5, ry + pillH - 1, sp.x + 5, ry + pillH - 1, sp.x, ry + pillH + 6);

    p.fill(s.done ? greenHex : accentHex);
    p.circle(rx + 17, sp.y, 20);

    p.fill(255);
    p.textSize(10);
    p.textAlign(p.CENTER, p.CENTER);
    p.text(s.no, rx + 17, sp.y + 0.5);

    p.fill('#2b2f36');
    p.textSize(13);
    p.textAlign(p.LEFT, p.CENTER);
    p.text(labelName, rx + 31, sp.y + 0.5);

    labelHitboxes.push({ x: rx, y: ry, w: pillW, h: pillH, stamp: s });
  }

  // 1.5 繪製玩家頭頂暱稱名牌與快捷表情氣泡
  const nowPerf = performance.now();
  function drawNameplate(x, z, label, isSelf, lookId, emote) {
    const sp = projectToScreen(x, 2.25, z, p);
    if (!sp.visible) return;
    p.textSize(11.5);
    p.textStyle(p.BOLD);
    const tw = p.textWidth(label);
    const pw = tw + 24;
    const ph = 22;
    const rx = sp.x - pw / 2;
    const ry = sp.y - ph / 2;

    p.noStroke();
    p.fill(0, 0, 0, 40);
    p.rect(rx, ry + 2, pw, ph, 11);

    p.fill(isSelf ? 'rgba(43, 47, 54, 0.92)' : 'rgba(255, 255, 255, 0.92)');
    p.stroke(isSelf ? accentHex : getAvatarPreset(lookId).swatch);
    p.strokeWeight(1.5);
    p.rect(rx, ry, pw, ph, 11);

    p.noStroke();
    p.fill(getAvatarPreset(lookId).swatch);
    p.circle(rx + 10, sp.y, 8);

    p.fill(isSelf ? '#ffffff' : '#2b2f36');
    p.textAlign(p.LEFT, p.CENTER);
    p.text(label, rx + 17, sp.y + 0.5);

    if (emote) {
      p.textSize(18);
      p.textAlign(p.CENTER, p.CENTER);
      p.text(emote, sp.x, ry - 14);
    }
  }

  if (mpState.joined && mpState.myName) {
    const myEmote = nowPerf < mpState.myEmoteUntil ? mpState.myEmote : '';
    drawNameplate(player.position.x, player.position.z, mpState.myName, true, mpState.myLook, myEmote);
  }
  for (const rp of remotePlayers.values()) {
    const rpEmote = nowPerf < rp.emoteUntil ? rp.emote : '';
    drawNameplate(rp.mesh.position.x, rp.mesh.position.z, rp.name, false, rp.look, rpEmote);
  }

  // 2. 左上角集章卡（自動配合平台數量調整寬度）
  const doneCount = stamps.filter((s) => s.done).length;
  const cardX = 18;
  const cardY = 18;
  const slotGap = 52;
  const cardW = Math.max(228, 28 + stamps.length * slotGap);
  const cardH = 112;

  p.noStroke();
  p.fill(0, 0, 0, 35);
  p.rect(cardX, cardY + 3, cardW, cardH, 14);
  p.fill(255, 255, 255, isNight ? 225 : 238);
  p.rect(cardX, cardY, cardW, cardH, 14);

  p.fill('#2b2f36');
  p.textStyle(p.BOLD);
  p.textSize(14);
  p.textAlign(p.LEFT, p.TOP);
  p.text('島嶼探索集章卡', cardX + 14, cardY + 13);

  p.fill(doneCount === stamps.length ? greenHex : accentHex);
  p.textAlign(p.RIGHT, p.TOP);
  p.text(`${doneCount} / ${stamps.length}`, cardX + cardW - 14, cardY + 13);

  stamps.forEach((s, i) => {
    const cx = cardX + 36 + i * slotGap;
    const cy = cardY + 62;
    p.stroke(s.done ? greenHex : '#d5cfc4');
    p.strokeWeight(2);
    p.fill(s.done ? '#e9f7ee' : '#f7f5f0');
    p.circle(cx, cy, 38);

    p.noStroke();
    p.fill(s.done ? '#3d9957' : '#8c8881');
    p.textAlign(p.CENTER, p.CENTER);
    p.textSize(12);
    p.text(s.done ? '✓' : s.no, cx, cy);

    p.fill('#555a60');
    p.textSize(10);
    p.textStyle(p.NORMAL);
    p.text(s.name, cx, cy + 28);
    p.textStyle(p.BOLD);
  });

  // 3. 右上角：金幣分數 ＋ 晚上模式狀態
  const statusText = `金幣 ${coinsCollected}/${coins.length}  ·  ${coinScore} 分  |  ${isNight ? '夜晚模式 (N)' : '白天模式 (N)'}`;
  p.textSize(13);
  p.textStyle(p.BOLD);
  const sw = p.textWidth(statusText) + 34;
  const sx = p.width - sw - 18;
  const sy = 18;

  p.noStroke();
  p.fill(0, 0, 0, 35);
  p.rect(sx, sy + 3, sw, 36, 18);
  p.fill(isNight ? 'rgba(28,45,72,0.92)' : 'rgba(255,255,255,0.92)');
  p.rect(sx, sy, sw, 36, 18);

  // 金幣小圓點
  p.fill('#f2c230');
  p.circle(sx + 16, sy + 18, 12);

  p.fill(isNight ? '#f8f9fb' : '#2b2f36');
  p.textAlign(p.LEFT, p.CENTER);
  p.text(statusText, sx + 27, sy + 18.5);

  // 4. 中央上方提示條
  if (toastTimer > 0 || (doneCount === stamps.length && coinsCollected === coins.length)) {
    const msg =
      toastTimer > 0 ? toastText : '全部集章與金幣收集完成！';
    p.textSize(14);
    p.textStyle(p.BOLD);
    const mw = p.textWidth(msg) + 34;
    const mx = (p.width - mw) / 2;
    const my = 66;

    p.noStroke();
    p.fill(43, 47, 54, 225);
    p.rect(mx, my, mw, 36, 18);
    p.fill(255);
    p.textAlign(p.CENTER, p.CENTER);
    p.text(msg, p.width / 2, my + 18.5);
  }

  // 5. 左下角操作說明
  const hint = 'WASD / 方向鍵移動  ·  點地面或標籤行走  ·  滾輪縮放  ·  N 鍵切換夜晚';
  p.textSize(12);
  p.textStyle(p.NORMAL);
  const hw = p.textWidth(hint) + 26;
  const hy = p.height - 46;
  p.noStroke();
  p.fill(255, 255, 255, 225);
  p.rect(18, hy, hw, 30, 15);
  p.fill('#3b4046');
  p.textAlign(p.LEFT, p.CENTER);
  p.text(hint, 31, hy + 15.5);
}

// ==========================================
// 13. p5.js 實例模式主程式
// ==========================================
new p5((p) => {
  let lastTime = 0;

  p.setup = () => {
    const cnv = p.createCanvas(window.innerWidth, window.innerHeight);
    cnv.style('position', 'fixed');
    cnv.style('top', '0');
    cnv.style('left', '0');
    p.clear();
    lastTime = p.millis();
  };

  p.windowResized = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    p.resizeCanvas(w, h);
    updateCameraFrustum(w, h);
    renderer.setSize(w, h);
  };

  p.draw = () => {
    const now = p.millis();
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    const t = now / 1000;
    lastTime = now;

    update(p, dt, t);
    renderer.render(scene, camera);
    drawHUD(p, t);
  };

  p.keyPressed = () => {
    if (isAnyModalOpen() || isTypingInInput()) return;
    if (p.key === 'n' || p.key === 'N') {
      setNightMode(!isNight);
      toastText = isNight ? '已切換為夜晚模式（路燈亮起）' : '已切換為白天模式';
      toastTimer = 1.8;
    }
  };

  p.mousePressed = (event) => {
    if (isAnyModalOpen()) return;
    if (event && event.target && event.target.tagName !== 'CANVAS') return;

    for (const hb of labelHitboxes) {
      if (
        p.mouseX >= hb.x &&
        p.mouseX <= hb.x + hb.w &&
        p.mouseY >= hb.y &&
        p.mouseY <= hb.y + hb.h
      ) {
        walkTarget = new THREE.Vector3(hb.stamp.x, 0, hb.stamp.z);
        targetRing.position.set(hb.stamp.x, 0.04, hb.stamp.z);
        targetRing.visible = true;
        return;
      }
    }

    const ndc = new THREE.Vector2(
      (p.mouseX / p.width) * 2 - 1,
      -(p.mouseY / p.height) * 2 + 1
    );
    ray.setFromCamera(ndc, camera);
    const pt = new THREE.Vector3();
    if (ray.ray.intersectPlane(groundPlane, pt) && canStand(pt.x, pt.z)) {
      walkTarget = pt;
      targetRing.position.set(pt.x, 0.04, pt.z);
      targetRing.visible = true;
    }
  };

  p.mouseWheel = (event) => {
    if (isAnyModalOpen()) return true;
    if (event && event.target && event.target.tagName !== 'CANVAS') return true;
    viewSize = THREE.MathUtils.clamp(viewSize + event.delta * 0.015, 14, 44);
    updateCameraFrustum(window.innerWidth, window.innerHeight);
    return false;
  };
});
