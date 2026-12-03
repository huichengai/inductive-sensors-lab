import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* --------------------------------------------------------------------------
   DOM / constants
   -------------------------------------------------------------------------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const damp = (current, target, lambda, dt) => THREE.MathUtils.damp(current, target, lambda, dt);
const rad = (deg) => (deg * Math.PI) / 180;

const stage = $('#stage');
const labelLayer = $('#labelLayer');
const canvasHost = stage;

const RANGE = 12.5;
const MODEL_STROKE = 1.05;

const state = {
  x: 4.5,
  auto: false,
  vibrationHz: 1.2,
  amplitude: 8,
  excitation: 3000,
  mode: 'cutaway',
  finish: 'steel',
  selectedId: 'core',
  powered: true,
  e1: 0,
  e2: 0,
  vout: 0,
  phase: 0,
  conditioned: 5,
  time: 0,
  labelMode: true,
  view: 'iso',
  mouseOnCanvas: false,
  hoveredId: null,
};

const CATEGORY = {
  structure: { label: 'STRUCTURE', color: '#5d7479' },
  coil: { label: 'WINDING', color: '#0e9da5' },
  magnetic: { label: 'MAGNETIC', color: '#4f5a60' },
  linkage: { label: 'LINKAGE', color: '#8a9ca0' },
  cable: { label: 'CABLE', color: '#6f5450' },
};

const PART_DEFS = [
  {
    id: 'housing',
    code: 'HS-01',
    name: '不锈钢外壳 / 磁屏蔽',
    en: 'STAINLESS HOUSING / SHIELD',
    category: 'structure',
    anchor: new THREE.Vector3(0, 0.49, 0),
    description: '316L 不锈钢外壳同时承担机械保护、磁屏蔽和安装基准。内部线圈组件与可动铁芯完全无接触，推杆穿过两端轴承，适合振动、液压缸和试验台等长期位移测量。',
    material: '316L 不锈钢 + 高磁导率屏蔽层',
    mass: '0.42 KG',
  },
  {
    id: 'primary',
    code: 'CO-02',
    name: '初级线圈',
    en: 'PRIMARY WINDING',
    category: 'coil',
    anchor: new THREE.Vector3(0, 0.39, 0.06),
    description: '初级线圈位于线圈组件中央，由外部振荡器提供约 3 Vrms、3 kHz 的交流激励。它产生交变磁通，磁通经高磁导率铁芯耦合到左右两个次级线圈。',
    material: '漆包铜线 / 玻璃纤维骨架',
    mass: '0.08 KG',
  },
  {
    id: 'secondaryA',
    code: 'CO-03',
    name: '次级线圈 A',
    en: 'SECONDARY A',
    category: 'coil',
    anchor: new THREE.Vector3(-1.55, 0.39, 0.06),
    description: '次级 A 与次级 B 对称绕在初级两侧，并以串联反接方式接入信号调理器。铁芯靠近 A 时，A 的感应电压增大；同时 B 的感应电压减小。',
    material: '漆包铜线 / 对称绕组',
    mass: '0.09 KG',
  },
  {
    id: 'secondaryB',
    code: 'CO-04',
    name: '次级线圈 B',
    en: 'SECONDARY B',
    category: 'coil',
    anchor: new THREE.Vector3(1.55, 0.39, 0.06),
    description: '次级 B 与 A 完全对称，二者差动输出 E1 − E2。铁芯在中心零点时 E1 与 E2 相等，差动输出接近 0；越过零点后，输出相位反转 180°。',
    material: '漆包铜线 / 对称绕组',
    mass: '0.09 KG',
  },
  {
    id: 'core',
    code: 'MG-05',
    name: '可动铁芯',
    en: 'MAGNETIC CORE',
    category: 'magnetic',
    anchor: new THREE.Vector3(0, 0.16, 0),
    description: '高磁导率铁芯是唯一可动磁性元件，在线圈骨架内自由轴向移动并改变初级到两侧次级的磁耦合。它与线圈不接触，因此无机械磨损，分辨率理论上无限。',
    material: '高磁导率铁氧体 / 叠片',
    mass: '0.06 KG',
  },
  {
    id: 'rod',
    code: 'RD-06',
    name: '推杆',
    en: 'PUSH ROD',
    category: 'linkage',
    anchor: new THREE.Vector3(-3.9, 0.02, 0),
    description: '非磁性不锈钢推杆把外部被测物体的直线位移传入铁芯。推杆穿过两端导向轴承，保持铁芯与线圈同轴；杆端轴承可以补偿安装时的角度和径向偏差。',
    material: '304 不锈钢 / 非磁性',
    mass: '0.18 KG',
  },
  {
    id: 'rodEnd',
    code: 'BE-07',
    name: '杆端关节轴承',
    en: 'ROD END BEARING',
    category: 'linkage',
    anchor: new THREE.Vector3(4.34, 0.02, 0),
    description: '杆端关节轴承把 LVDT 推杆连接到振动台、发动机或液压执行器，允许一定角度偏摆，避免侧向力直接传到铁芯。参考实物常见 M5 / M6 螺纹杆端。',
    material: '镀锌钢 / PTFE 衬套',
    mass: '0.05 KG',
  },
  {
    id: 'cable',
    code: 'CB-08',
    name: '屏蔽电缆',
    en: 'SHIELDED CABLE',
    category: 'cable',
    anchor: new THREE.Vector3(2.75, -0.25, 0.72),
    description: '六芯屏蔽电缆把初级激励和两组次级信号送到外部信号调理器。屏蔽层单端接地，减少变频器、电机和开关电源的共模干扰。',
    material: '镀锡铜编织屏蔽 / PUR 护套',
    mass: '0.11 KG',
  },
];

/* --------------------------------------------------------------------------
   Renderer / scene
   -------------------------------------------------------------------------- */

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-label', 'LVDT 三维剖面模型');
canvasHost.insertBefore(renderer.domElement, stage.firstChild);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 80);
camera.position.set(8.1, 5.05, 10.7);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.65, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 3.6;
controls.maxDistance = 18;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.42;
controls.update();

scene.add(new THREE.HemisphereLight(0xf1f8f8, 0xb5c5c5, 1.55));

const key = new THREE.DirectionalLight(0xffffff, 2.65);
key.position.set(5.5, 8.5, 6.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1;
key.shadow.camera.far = 28;
key.shadow.camera.left = -8;
key.shadow.camera.right = 8;
key.shadow.camera.top = 8;
key.shadow.camera.bottom = -8;
key.shadow.bias = -0.0005;
scene.add(key);

const fill = new THREE.DirectionalLight(0xc8e4e7, 1.1);
fill.position.set(-6, 3.5, 4);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffe2bd, 1.2);
rim.position.set(1, 4, -8);
scene.add(rim);

const floorLight = new THREE.PointLight(0xb6dfe3, 8, 10, 2);
floorLight.position.set(0, 1.5, 1.4);
scene.add(floorLight);

/* Environment map from a soft procedural studio gradient. */
function createStudioEnvironment() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#f8fbfb');
  sky.addColorStop(0.48, '#e8f0f0');
  sky.addColorStop(0.5, '#d7e2e2');
  sky.addColorStop(1, '#adbfc0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  const glow = ctx.createRadialGradient(330, 120, 10, 330, 120, 300);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 512);

  const warm = ctx.createRadialGradient(820, 160, 20, 820, 160, 260);
  warm.addColorStop(0, 'rgba(255,236,202,0.42)');
  warm.addColorStop(1, 'rgba(255,236,202,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = 'rgba(100,124,128,0.16)';
  ctx.fillRect(0, 300, 1024, 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.7;
}
createStudioEnvironment();

/* --------------------------------------------------------------------------
   Materials / helpers
   -------------------------------------------------------------------------- */

const mats = {
  steel: new THREE.MeshStandardMaterial({ color: 0xb5c1c3, metalness: 0.88, roughness: 0.26 }),
  steelDark: new THREE.MeshStandardMaterial({ color: 0x6d7f83, metalness: 0.82, roughness: 0.34 }),
  steelBright: new THREE.MeshStandardMaterial({ color: 0xd7dfe0, metalness: 0.92, roughness: 0.18 }),
  core: new THREE.MeshStandardMaterial({ color: 0x3d474c, metalness: 0.68, roughness: 0.38 }),
  coreEdge: new THREE.MeshStandardMaterial({ color: 0x859196, metalness: 0.88, roughness: 0.26 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb36b3d, metalness: 0.78, roughness: 0.3 }),
  copperLight: new THREE.MeshStandardMaterial({ color: 0xd18a55, metalness: 0.72, roughness: 0.3 }),
  primary: new THREE.MeshStandardMaterial({ color: 0x118f99, metalness: 0.5, roughness: 0.32 }),
  primaryLight: new THREE.MeshBasicMaterial({ color: 0x5ce3e2, transparent: true, opacity: 0.92, toneMapped: false }),
  form: new THREE.MeshPhysicalMaterial({
    color: 0xd9d3c4,
    metalness: 0.0,
    roughness: 0.55,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  blue: new THREE.MeshPhysicalMaterial({
    color: 0x2b64bf,
    metalness: 0.48,
    roughness: 0.25,
    clearcoat: 0.55,
    clearcoatRoughness: 0.15,
  }),
  blueDark: new THREE.MeshStandardMaterial({ color: 0x22509e, metalness: 0.55, roughness: 0.3 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x202729, metalness: 0.05, roughness: 0.82 }),
  rubberSoft: new THREE.MeshStandardMaterial({ color: 0x4a5658, metalness: 0.1, roughness: 0.7 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc59a4e, metalness: 0.82, roughness: 0.27 }),
  white: new THREE.MeshBasicMaterial({ color: 0xf5f8f4, transparent: true, opacity: 0.9 }),
  cutaway: new THREE.MeshPhysicalMaterial({
    color: 0xb7c4c5,
    metalness: 0.84,
    roughness: 0.3,
    side: THREE.DoubleSide,
    clearcoat: 0.22,
  }),
  shadow: new THREE.MeshBasicMaterial({ color: 0x152e32, transparent: true, opacity: 0.08, depthWrite: false }),
};

function cyl(radiusTop, radiusBottom, height, material, x = 0, y = 0, z = 0, segments = 32, axis = 'y') {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(width, height, depth, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ringX(radius, tube, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 64), material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function ringY(radius, tube, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 64), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function helixCurve(startX, length, turns, radius) {
  const points = [];
  const segments = Math.max(120, Math.round(turns * 24));
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    points.push(new THREE.Vector3(startX + t * length, Math.cos(angle) * radius, Math.sin(angle) * radius));
  }
  return new THREE.CatmullRomCurve3(points, false, 'centripetal');
}

function helixMesh(startX, length, turns, radius, material, tube = 0.017) {
  const curve = helixCurve(startX, length, turns, radius);
  const geometry = new THREE.TubeGeometry(curve, Math.max(180, Math.round(turns * 20)), tube, 5, false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.curve = curve;
  return mesh;
}

function makeLabelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 1024, 128);
  ctx.strokeStyle = 'rgba(68,91,95,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 1008, 112);
  ctx.fillStyle = 'rgba(34,58,62,0.88)';
  ctx.font = '600 31px Bahnschrift, Arial, sans-serif';
  ctx.letterSpacing = '5px';
  ctx.fillText(text, 36, 62);
  ctx.font = '19px Consolas, monospace';
  ctx.fillStyle = 'rgba(34,58,62,0.45)';
  ctx.fillText('LINEAR VARIABLE DIFFERENTIAL TRANSFORMER', 36, 94);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* --------------------------------------------------------------------------
   Static stage
   -------------------------------------------------------------------------- */

function buildStage() {
  const floorTextureCanvas = document.createElement('canvas');
  floorTextureCanvas.width = 1024;
  floorTextureCanvas.height = 1024;
  const ctx = floorTextureCanvas.getContext('2d');
  const gradient = ctx.createRadialGradient(512, 512, 70, 512, 512, 500);
  gradient.addColorStop(0, 'rgba(255,255,255,0.92)');
  gradient.addColorStop(0.65, 'rgba(238,245,244,0.74)');
  gradient.addColorStop(1, 'rgba(208,223,223,0.14)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.strokeStyle = 'rgba(42,85,88,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 20; i += 1) {
    const p = (i / 20) * 1024;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(1024, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(42,85,88,0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(512, 512, 360, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 512, 300, 0, Math.PI * 2);
  ctx.stroke();

  const floorTex = new THREE.CanvasTexture(floorTextureCanvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(5.7, 96),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      transparent: true,
      opacity: 0.92,
      roughness: 0.92,
      metalness: 0,
      depthWrite: false,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.55;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.PolarGridHelper(5.15, 16, 10, 80, 0xbed0d0, 0xcbd9d9);
  grid.position.y = -0.545;
  grid.material.transparent = true;
  grid.material.opacity = 0.2;
  scene.add(grid);

  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.85, 0.008, 6, 160),
    new THREE.MeshBasicMaterial({ color: 0x8fb0b1, transparent: true, opacity: 0.35 })
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -0.54;
  scene.add(baseRing);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(4.35, 72),
    mats.shadow
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.535;
  scene.add(shadow);
}
buildStage();

/* --------------------------------------------------------------------------
   LVDT model
   -------------------------------------------------------------------------- */

const device = new THREE.Group();
device.position.set(0, 0.95, 0);
scene.add(device);

const parts = [];
const partById = new Map();
const coilGroup = new THREE.Group();
const coreGroup = new THREE.Group();
const rodGroup = new THREE.Group();
const housingGroup = new THREE.Group();
const frameGroup = new THREE.Group();
const cableGroup = new THREE.Group();
const fluxGroup = new THREE.Group();
const cutawayGroup = new THREE.Group();
const productGroup = new THREE.Group();
const blueSleeveGroup = new THREE.Group();
const currentParticles = [];
const secondaryParticles = [];

device.add(coilGroup, coreGroup, rodGroup, housingGroup, frameGroup, cableGroup, fluxGroup, cutawayGroup, productGroup, blueSleeveGroup);

let primaryMesh;
let secondaryA;
let secondaryB;
let coreMesh;
let coreRodMesh;
let labelBand;
let actualHousing;
let cutawayShell;
let rodMesh;
let rodEndGroup;
let positionMarker;
let selectionRing;

/* ---------------- Housing ---------------- */

function buildHousing() {
  actualHousing = new THREE.Group();
  const shell = cyl(0.555, 0.555, 5.2, mats.steel, 0, 0, 0, 72, 'x');
  shell.castShadow = true;
  actualHousing.add(shell);

  const inner = cyl(0.54, 0.54, 5.15, mats.steelDark, 0, 0, 0, 48, 'x');
  inner.material = mats.steelDark;
  // Don't add the inner cylinder: the cutaway view needs to show the bore.
  // A small dark ring at each end is enough to imply wall thickness.

  for (const side of [-1, 1]) {
    const endRing = ringX(0.56, 0.033, mats.steelBright, side * 2.62, 0, 0);
    actualHousing.add(endRing);

    const cap = cyl(0.5, 0.5, 0.09, mats.steelBright, side * 2.66, 0, 0, 48, 'x');
    actualHousing.add(cap);

    const flange = cyl(0.655, 0.655, 0.08, mats.steelDark, side * 2.43, 0, 0, 64, 'x');
    actualHousing.add(flange);

    const flangeRing = ringX(0.655, 0.014, mats.steelBright, side * 2.48, 0, 0);
    actualHousing.add(flangeRing);

    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      const bolt = cyl(0.03, 0.03, 0.023, mats.steelBright, side * 2.48, Math.cos(a) * 0.53, Math.sin(a) * 0.53, 12, 'x');
      actualHousing.add(bolt);
    }
  }

  // A shallow etched label on the front of the product body.
  const labelMaterial = new THREE.MeshBasicMaterial({
    map: makeLabelTexture('LVDT-25'),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  labelBand = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.29), labelMaterial);
  labelBand.position.set(0, 0.06, 0.562);
  labelBand.renderOrder = 3;
  actualHousing.add(labelBand);

  productGroup.add(actualHousing);
  housingGroup.add(actualHousing);
}

function buildBlueSleeve() {
  const sleeve = cyl(0.575, 0.575, 3.1, mats.blue, 0, 0, 0, 72, 'x');
  blueSleeveGroup.add(sleeve);
  for (const side of [-1, 1]) {
    const rim = ringX(0.577, 0.025, mats.steelBright, side * 1.56, 0, 0);
    blueSleeveGroup.add(rim);
  }
  const stripe = ringX(0.579, 0.006, mats.steelBright, 0, 0, 0);
  blueSleeveGroup.add(stripe);
  blueSleeveGroup.visible = false;
}

function buildCutaway() {
  cutawayShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 5.2, 72, 1, true, Math.PI, Math.PI),
    mats.cutaway
  );
  cutawayShell.rotation.z = Math.PI / 2;
  cutawayShell.castShadow = true;
  cutawayShell.receiveShadow = true;
  cutawayShell.renderOrder = 8;
  cutawayGroup.add(cutawayShell);

  for (const side of [-1, 1]) {
    const rail = cyl(0.012, 0.012, 5.2, mats.steelBright, 0, 0, side * 0.56, 10, 'x');
    cutawayGroup.add(rail);
    const ring = ringX(0.56, 0.022, mats.steelBright, -2.6, 0, 0);
    cutawayGroup.add(ring);
  }

  frameGroup.add(cutawayGroup);
}

/* ---------------- Coil assembly ---------------- */

function addCoilSeparator(x, radius = 0.405) {
  const ring = ringX(radius, 0.013, mats.form, x, 0, 0);
  coilGroup.add(ring);
}

function makeCurrentParticles(curve, count, material, size, group, list) {
  const geometry = new THREE.SphereGeometry(size, 7, 7);
  for (let i = 0; i < count; i += 1) {
    const dot = new THREE.Mesh(geometry, material);
    dot.userData.offset = i / count;
    dot.userData.curve = curve;
    dot.renderOrder = 30;
    group.add(dot);
    list.push(dot);
  }
}

function buildCoils() {
  const form = cyl(0.34, 0.34, 4.5, mats.form, 0, 0, 0, 48, 'x');
  form.castShadow = false;
  coilGroup.add(form);

  // inner bore visual
  const bore = cyl(0.235, 0.235, 4.45, mats.steelDark, 0, 0, 0, 40, 'x');
  bore.material = new THREE.MeshBasicMaterial({ color: 0x3b474a, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
  coilGroup.add(bore);

  for (const x of [-2.24, -1.0, -0.66, 0.66, 1.0, 2.24]) {
    addCoilSeparator(x);
  }

  const endA = cyl(0.44, 0.44, 0.09, mats.form, -2.26, 0, 0, 48, 'x');
  const endB = cyl(0.44, 0.44, 0.09, mats.form, 2.26, 0, 0, 48, 'x');
  coilGroup.add(endA, endB);

  primaryMesh = helixMesh(-0.58, 1.16, 10, 0.385, mats.primary, 0.018);
  primaryMesh.userData.part = 'primary';
  coilGroup.add(primaryMesh);

  secondaryA = helixMesh(-2.16, 1.22, 12, 0.395, mats.copper, 0.016);
  secondaryA.userData.part = 'secondaryA';
  secondaryA.material = mats.copper.clone();
  secondaryA.material.emissive = new THREE.Color(0x6b3216);
  secondaryA.material.emissiveIntensity = 0;
  coilGroup.add(secondaryA);

  secondaryB = helixMesh(0.94, 1.22, 12, 0.395, mats.copper, 0.016);
  secondaryB.userData.part = 'secondaryB';
  secondaryB.material = mats.copper.clone();
  secondaryB.material.emissive = new THREE.Color(0x6b3216);
  secondaryB.material.emissiveIntensity = 0;
  coilGroup.add(secondaryB);

  const primaryCurve = primaryMesh.userData.curve;
  makeCurrentParticles(primaryCurve, 10, mats.primaryLight, 0.026, coilGroup, currentParticles);
  makeCurrentParticles(secondaryA.userData.curve, 7, new THREE.MeshBasicMaterial({
    color: 0xe6a272,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  }), 0.02, coilGroup, secondaryParticles);
  makeCurrentParticles(secondaryB.userData.curve, 7, new THREE.MeshBasicMaterial({
    color: 0xe6a272,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  }), 0.02, coilGroup, secondaryParticles);

  // terminal leads toward the body side
  const leadMaterial = new THREE.MeshBasicMaterial({ color: 0x8c5a3f });
  const lead = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.62, 0.3, 0.16),
        new THREE.Vector3(1.2, 0.42, 0.26),
        new THREE.Vector3(1.75, 0.33, 0.38),
        new THREE.Vector3(2.1, 0.18, 0.45),
      ]),
      36,
      0.009,
      5,
      false
    ),
    leadMaterial
  );
  coilGroup.add(lead);
}

/* ---------------- Core ---------------- */

function buildCore() {
  coreMesh = cyl(0.215, 0.215, 2.1, mats.core, 0, 0, 0, 32, 'x');
  coreMesh.userData.part = 'core';
  coreGroup.add(coreMesh);

  // lamination bands
  for (let i = -3; i <= 3; i += 1) {
    const ring = ringX(0.218, 0.012, mats.coreEdge, i * 0.28, 0, 0);
    coreGroup.add(ring);
  }

  const coreEndA = cyl(0.235, 0.235, 0.045, mats.steelBright, -1.08, 0, 0, 32, 'x');
  const coreEndB = cyl(0.235, 0.235, 0.045, mats.steelBright, 1.08, 0, 0, 32, 'x');
  coreGroup.add(coreEndA, coreEndB);

  const centerBand = ringX(0.266, 0.02, mats.primaryLight, 0, 0, 0);
  coreGroup.add(centerBand);

  // A slim amber traveler sits outside the coil so the core position stays
  // readable even when a copper winding passes in front of it.
  const coreMarkerMaterial = new THREE.MeshBasicMaterial({
    color: 0xd18a2d,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const coreMarker = ringX(0.45, 0.012, coreMarkerMaterial, 0, 0, 0);
  coreMarker.userData.coreMarker = true;
  coreMarker.renderOrder = 32;
  coreGroup.add(coreMarker);

  // Core glow sleeve makes the magnetic material legible in the section.
  const glow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 2.24, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x36bfc3,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glow.rotation.z = Math.PI / 2;
  glow.userData.coreGlow = true;
  coreGroup.add(glow);
}

/* ---------------- Rod and rod ends ---------------- */

function buildRod() {
  rodMesh = cyl(0.052, 0.052, 8.5, mats.steelBright, 0, 0, 0, 24, 'x');
  rodMesh.userData.part = 'rod';
  rodGroup.add(rodMesh);

  for (const side of [-1, 1]) {
    const collar = cyl(0.09, 0.09, 0.09, mats.steelDark, side * 2.72, 0, 0, 24, 'x');
    rodGroup.add(collar);

    const thread = cyl(0.076, 0.076, 0.48, mats.steelDark, side * 3.18, 0, 0, 20, 'x');
    for (let i = 0; i < 8; i += 1) {
      const ridge = ringX(0.079, 0.007, mats.steelBright, side * (3.0 + i * 0.055), 0, 0);
      rodGroup.add(ridge);
    }
    rodGroup.add(thread);

    const nut = cyl(0.14, 0.14, 0.11, mats.brass, side * 3.4, 0, 0, 6, 'x');
    rodGroup.add(nut);

    const shank = cyl(0.055, 0.055, 0.26, mats.steelBright, side * 3.58, 0, 0, 18, 'x');
    rodGroup.add(shank);

    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 48), mats.steelBright);
    eye.position.set(side * 3.83, 0, 0);
    eye.castShadow = true;
    rodGroup.add(eye);

    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), mats.steel);
    eyeBall.position.set(side * 3.83, 0, 0);
    rodGroup.add(eyeBall);
  }
  rodEndGroup = rodGroup;
}

/* ---------------- Cable ---------------- */

function buildCable() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.62, 0.05, 0.5),
    new THREE.Vector3(1.95, 0.02, 0.72),
    new THREE.Vector3(2.55, -0.12, 0.95),
    new THREE.Vector3(3.0, -0.42, 0.74),
    new THREE.Vector3(3.2, -0.62, 0.35),
  ]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.05, 8, false), mats.rubber);
  tube.castShadow = true;
  cableGroup.add(tube);

  const gland = cyl(0.11, 0.12, 0.2, mats.steelDark, 1.55, 0.02, 0.44, 20, 'z');
  cableGroup.add(gland);

  const connector = cyl(0.075, 0.085, 0.26, mats.rubberSoft, 3.2, -0.62, 0.35, 16, 'x');
  cableGroup.add(connector);

  for (let i = 0; i < 3; i += 1) {
    const band = ringX(0.052, 0.007, mats.steelDark, 2.75 - i * 0.13, -0.24 - i * 0.1, 0.82 - i * 0.12);
    cableGroup.add(band);
  }
}

/* ---------------- Flux decoration ---------------- */

function buildFlux() {
  const coreGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 3.9, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x43cfd0,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  coreGlow.rotation.z = Math.PI / 2;
  fluxGroup.add(coreGlow);

  // two coupling arcs around the primary, gently suggesting the shared flux.
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, side * 0.08),
      new THREE.Vector3(0.34, 0.4, side * 0.22),
      new THREE.Vector3(1.2, 0.42, side * 0.2),
      new THREE.Vector3(1.9, 0.16, side * 0.1),
    ]);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 40, 0.006, 4, false),
      new THREE.MeshBasicMaterial({
        color: 0x39c6c9,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    fluxGroup.add(tube);
  }
}

/* ---------------- Ruler / position marker ---------------- */

function makeRulerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1800;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 1800, 240);
  ctx.fillStyle = 'rgba(249,252,251,0.68)';
  ctx.fillRect(18, 18, 1764, 204);
  ctx.strokeStyle = 'rgba(36,76,82,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 1764, 204);
  ctx.strokeStyle = 'rgba(36,76,82,0.72)';
  ctx.fillStyle = 'rgba(36,76,82,0.88)';
  ctx.lineWidth = 3;
  ctx.font = '600 28px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.beginPath();
  ctx.moveTo(50, 82);
  ctx.lineTo(1750, 82);
  ctx.stroke();
  for (let i = 0; i <= 50; i += 1) {
    const x = 50 + (i / 50) * 1700;
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    const h = major ? 38 : mid ? 25 : 15;
    ctx.lineWidth = major ? 3.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x, 82);
    ctx.lineTo(x, 82 - h);
    ctx.stroke();
    if (major) {
      const mm = -12.5 + (i / 50) * 25;
      ctx.fillText(`${mm > 0 ? '+' : ''}${mm.toFixed(0)}`, x, 140);
    }
  }
  ctx.fillStyle = 'rgba(36,76,82,0.58)';
  ctx.font = '22px Consolas, monospace';
  ctx.fillText('DISPLACEMENT / mm', 900, 208);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildRuler() {
  const ruler = new THREE.Mesh(
    new THREE.PlaneGeometry(6.9, 0.92),
    new THREE.MeshBasicMaterial({ map: makeRulerTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  ruler.rotation.x = -Math.PI / 2;
  ruler.position.set(0, -0.8, 1.52);
  ruler.renderOrder = 3;
  device.add(ruler);

  const marker = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.26, 8),
    new THREE.MeshBasicMaterial({ color: 0x2f6fc4, toneMapped: false })
  );
  stem.position.y = 0.13;
  marker.add(stem);
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.14, 8),
    new THREE.MeshBasicMaterial({ color: 0x2f6fc4, toneMapped: false })
  );
  head.rotation.x = Math.PI;
  head.position.y = -0.02;
  marker.add(head);
  marker.position.set(0, -0.94, 1.52);
  marker.userData.marker = true;
  device.add(marker);
  positionMarker = marker;
}

/* ---------------- Build all ---------------- */

buildHousing();
buildBlueSleeve();
buildCutaway();
buildCoils();
buildCore();
buildRod();
buildCable();
buildFlux();

/* Selection ring */
selectionRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.3, 0.008, 6, 48),
  new THREE.MeshBasicMaterial({ color: 0x2f6fc4, transparent: true, opacity: 0.7, depthTest: false })
);
selectionRing.rotation.x = Math.PI / 2;
selectionRing.renderOrder = 40;
device.add(selectionRing);

/* Register parts */
function registerPart(def) {
  const part = {
    ...def,
    categoryMeta: CATEGORY[def.category],
    label: null,
    anchorGroup: device,
  };
  parts.push(part);
  partById.set(def.id, part);
  return part;
}
for (const def of PART_DEFS) registerPart(def);

/* Move-group data */
const corePart = partById.get('core');
const rodPart = partById.get('rod');
const rodEndPart = partById.get('rodEnd');
corePart.anchorGroup = coreGroup;
rodPart.anchorGroup = rodGroup;
rodEndPart.anchorGroup = rodGroup;

/* --------------------------------------------------------------------------
   Labels
   -------------------------------------------------------------------------- */

const LABEL_OFFSETS = {
  housing: [0, -44],
  primary: [0, -62],
  secondaryA: [-22, -34],
  secondaryB: [22, -34],
  core: [0, 26],
  rod: [-32, 22],
  rodEnd: [32, 18],
  cable: [20, 8],
};

function createLabel(part) {
  const label = document.createElement('div');
  label.className = 'part-label';
  label.dataset.id = part.id;
  label.style.setProperty('--label-color', part.categoryMeta.color);
  label.innerHTML = `
    <div class="part-label__stem"></div>
    <div class="part-label__card" role="button" tabindex="0">
      <span class="part-label__index">${part.code}</span>
      <span class="part-label__name">${part.name}</span>
    </div>
  `;
  const card = label.querySelector('.part-label__card');
  card.addEventListener('click', (event) => {
    event.stopPropagation();
    selectPart(part.id);
  });
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectPart(part.id);
    }
  });
  labelLayer.appendChild(label);
  part.label = label;
}
for (const part of parts) createLabel(part);

function labelVisible(part) {
  if (!state.labelMode) return false;
  if (state.mode === 'product') return ['housing', 'rod', 'rodEnd', 'cable'].includes(part.id);
  return true;
}

const projectVector = new THREE.Vector3();
const anchorWorld = new THREE.Vector3();

function updateLabels() {
  const bounds = stage.getBoundingClientRect();
  const placed = [];
  const sorted = [...parts].sort((a, b) => (a.id === state.selectedId ? -1 : b.id === state.selectedId ? 1 : a.code.localeCompare(b.code)));

  for (const part of sorted) {
    const label = part.label;
    if (!label) continue;
    if (!labelVisible(part)) {
      label.classList.remove('is-visible');
      label.style.opacity = '0';
      label.style.display = 'none';
      continue;
    }
    label.style.display = 'flex';
    label.style.opacity = '1';

    anchorWorld.copy(part.anchor);
    part.anchorGroup.localToWorld(anchorWorld);
    projectVector.copy(anchorWorld).project(camera);

    if (projectVector.z < -1 || projectVector.z > 1) {
      label.classList.remove('is-visible');
      label.style.opacity = '0';
      continue;
    }

    let x = (projectVector.x * 0.5 + 0.5) * bounds.width;
    let y = (-projectVector.y * 0.5 + 0.5) * bounds.height;
    const offset = LABEL_OFFSETS[part.id] || [0, 0];
    x += offset[0];
    y += offset[1];

    const cardWidth = Math.max(98, Math.min(174, 34 + part.name.length * 10.2));
    const halfCard = cardWidth * 0.5;
    x = clamp(x, 354 + halfCard, bounds.width - 360 - halfCard);
    y = clamp(y, 46, bounds.height - 82);

    for (let attempt = 0; attempt < 7; attempt += 1) {
      const overlaps = placed.some((item) => Math.abs(item.x - x) < (item.w + cardWidth) * 0.5 + 5 && Math.abs(item.y - y) < 31);
      if (!overlaps) break;
      y += 29;
      if (y > bounds.height - 84) y = 48 + attempt * 12;
    }
    placed.push({ x, y, w: cardWidth });
    label.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    label.classList.add('is-visible');
    label.classList.toggle('is-selected', part.id === state.selectedId);
    label.style.zIndex = part.id === state.selectedId ? '7' : '3';
  }
}

/* --------------------------------------------------------------------------
   UI
   -------------------------------------------------------------------------- */

const dom = {
  topPosition: $('#topPosition'),
  topVout: $('#topVout'),
  topPhase: $('#topPhase'),
  positionValue: $('#positionValue'),
  positionSlider: $('#positionSlider'),
  positionMarker: $('#positionMarker'),
  positionState: $('#positionState'),
  livePosition: $('#livePosition'),
  liveE1: $('#liveE1'),
  liveE2: $('#liveE2'),
  livePhase: $('#livePhase'),
  liveVout: $('#liveVout'),
  liveConditioned: $('#liveConditioned'),
  scopeHint: $('#scopeHint'),
  scopePhase: $('#scopePhase'),
  scopeCanvas: $('#scopeCanvas'),
  schematicCanvas: $('#schematicCanvas'),
  partDescription: $('#partDescription'),
  materialValue: $('#materialValue'),
  massValue: $('#massValue'),
  selectionCode: $('#selectionCode'),
  selectionCategory: $('#selectionCategory'),
  selectionName: $('#selectionName'),
  selectionEn: $('#selectionEn'),
  selectionIndex: $('#selectionIndex'),
  partList: $('#partList'),
  partCount: $('#partCount'),
  partHint: $('#partHint'),
  stageBadge: $('#stageBadge'),
  modeBar: $('#modeBar'),
  autoToggle: $('#autoToggle'),
  freqSlider: $('#freqSlider'),
  freqValue: $('#freqValue'),
  ampSlider: $('#ampSlider'),
  ampValue: $('#ampValue'),
  excitationValue: $('#excitationValue'),
  excChips: $('#excChips'),
  viewBtns: $('#viewBtns'),
  viewLabel: $('#viewLabel'),
  finishBtn: $('#finishBtn'),
  focusBtn: $('#focusBtn'),
  resetBtn: $('#resetBtn'),
  snapshotBtn: $('#snapshotBtn'),
  fullscreenBtn: $('#fullscreenBtn'),
  toast: $('#toast'),
  conditionerState: $('#conditionerState'),
};

function renderPartList() {
  dom.partCount.textContent = `${String(parts.length).padStart(2, '0')} MODULES`;
  dom.partList.innerHTML = '';
  for (const part of parts) {
    const row = document.createElement('div');
    row.className = `part-row${part.id === state.selectedId ? ' is-selected' : ''}`;
    row.dataset.id = part.id;
    row.role = 'listitem';
    row.tabIndex = 0;
    row.style.setProperty('--row-color', part.categoryMeta.color);
    row.innerHTML = `
      <span class="part-code">${part.code}</span>
      <span class="part-copy">
        <span class="part-name">${part.name}</span>
        <span class="part-en">${part.en}</span>
      </span>
      <span class="part-dot"></span>
    `;
    row.addEventListener('click', () => selectPart(part.id));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectPart(part.id);
      }
    });
    dom.partList.appendChild(row);
  }
}

function updateInfo() {
  const part = partById.get(state.selectedId) || parts[0];
  dom.selectionCode.textContent = part.code;
  dom.selectionCategory.textContent = part.categoryMeta.label;
  dom.selectionName.textContent = part.name;
  dom.selectionEn.textContent = part.en;
  dom.selectionIndex.textContent = String(parts.indexOf(part) + 1).padStart(2, '0');
  dom.partDescription.textContent = part.description;
  dom.materialValue.textContent = part.material;
  dom.massValue.textContent = part.mass;
  $$('.part-row', dom.partList).forEach((row) => row.classList.toggle('is-selected', row.dataset.id === part.id));
  $$('.part-label').forEach((label) => label.classList.toggle('is-selected', label.dataset.id === part.id));
}

function showToast(message, duration = 1800) {
  dom.toast.textContent = message;
  dom.toast.classList.add('is-visible');
  clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), duration);
}

function selectPart(id, { silent = false } = {}) {
  const part = partById.get(id);
  if (!part) return;
  state.selectedId = id;
  updateInfo();
  updateLabels();
  if (!silent) showToast(`${part.name} · ${part.en}`);
}

/* --------------------------------------------------------------------------
   Mode / finish / view
   -------------------------------------------------------------------------- */

function applyMode(mode, { silent = false } = {}) {
  state.mode = mode;
  const cutaway = mode === 'cutaway';
  cutawayGroup.visible = cutaway;
  coilGroup.visible = cutaway;
  coreGroup.visible = cutaway;
  fluxGroup.visible = cutaway;
  actualHousing.visible = !cutaway;
  blueSleeveGroup.visible = !cutaway && state.finish === 'blue';
  productGroup.visible = !cutaway;
  labelBand.visible = !cutaway;

  $$('.mode-btn', dom.modeBar).forEach((button) => button.classList.toggle('is-active', button.dataset.mode === mode));
  dom.stageBadge.innerHTML = cutaway
    ? '<i></i> SECTION / COIL ASSEMBLY'
    : '<i></i> PRODUCT / STAINLESS BODY';
  dom.finishBtn.textContent = state.finish === 'blue' ? '钢色外壳' : '蓝色外壳';
  updateLabels();
  if (!silent) showToast(cutaway ? '剖面模型：线圈、铁芯和推杆可见' : '实际产品：不锈钢外壳与杆端轴承');
}

function toggleFinish() {
  state.finish = state.finish === 'steel' ? 'blue' : 'steel';
  if (state.mode !== 'product') applyMode('product', { silent: true });
  applyMode('product', { silent: true });
  dom.finishBtn.textContent = state.finish === 'blue' ? '钢色外壳' : '蓝色外壳';
  showToast(state.finish === 'blue' ? '蓝色阳极氧化外壳' : '316L 不锈钢外壳');
}

const VIEWS = {
  iso: { pos: [8.1, 5.05, 10.7], target: [0, 0.65, 0] },
  side: { pos: [0.05, 1.55, 12.2], target: [0, 0.72, 0] },
  top: { pos: [0.02, 12.4, 0.04], target: [0, 0.55, 0] },
  end: { pos: [12.0, 1.45, 0.02], target: [0, 0.62, 0] },
};

function setView(name) {
  const view = VIEWS[name] || VIEWS.iso;
  camera.position.set(...view.pos);
  controls.target.set(...view.target);
  controls.update();
  state.view = name;
  $$('.view-btn', dom.viewBtns).forEach((button) => button.classList.toggle('is-active', button.dataset.view === name));
  dom.viewLabel.textContent = name === 'iso' ? 'ORBIT' : name.toUpperCase();
}

function focusSelected() {
  const part = partById.get(state.selectedId);
  if (!part) return;
  const point = new THREE.Vector3();
  part.anchorGroup.localToWorld(point.copy(part.anchor));
  const direction = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(point);
  camera.position.copy(point.clone().addScaledVector(direction, 5.0));
  controls.update();
  showToast(`聚焦：${part.name}`);
}

function takeSnapshot() {
  renderer.render(scene, camera);
  const link = document.createElement('a');
  link.download = `LVDT-${Date.now()}.png`;
  link.href = renderer.domElement.toDataURL('image/png');
  link.click();
  showToast('3D 快照已生成');
}

/* --------------------------------------------------------------------------
   Electrical readouts
   -------------------------------------------------------------------------- */

function updateElectrical() {
  const p = clamp(state.x / RANGE, -1, 1);
  state.e1 = 1.5 * (1 + 0.55 * p);
  state.e2 = 1.5 * (1 - 0.55 * p);
  state.vout = state.e1 - state.e2;
  state.phase = Math.abs(state.vout) < 0.004 ? 0 : state.vout > 0 ? 0 : 180;
  state.conditioned = 5 + (state.vout / 1.65) * 5;

  const sign = state.x > 0.02 ? '+' : state.x < -0.02 ? '−' : '';
  const pos = `${sign}${Math.abs(state.x).toFixed(2)}`;
  dom.topPosition.textContent = pos;
  dom.topVout.textContent = Math.abs(state.vout).toFixed(2);
  dom.topPhase.textContent = `${state.phase}°`;
  dom.positionValue.textContent = `${pos} MM`;
  dom.livePosition.textContent = pos;
  dom.liveE1.textContent = state.e1.toFixed(2);
  dom.liveE2.textContent = state.e2.toFixed(2);
  dom.livePhase.textContent = `${state.phase}°`;
  dom.liveVout.textContent = Math.abs(state.vout).toFixed(3);
  dom.liveConditioned.textContent = state.conditioned.toFixed(2);
  dom.positionSlider.value = String(state.x);
  dom.positionMarker.style.left = `${50 + p * 47}%`;
  dom.positionState.textContent = Math.abs(p) < 0.003 ? 'NULL' : p > 0 ? 'OFFSET +' : 'OFFSET −';
  dom.scopePhase.textContent = state.phase === 0 ? 'IN PHASE' : '180° OUT';
  dom.conditionerState.textContent = state.powered ? 'DEMOD ACTIVE' : 'STANDBY';
  dom.excitationValue.textContent = `${(state.excitation / 1000).toFixed(1)} kHz`;
  dom.scopeHint.textContent = `${(state.excitation / 1000).toFixed(1)} kHz CARRIER`;
}

/* --------------------------------------------------------------------------
   Canvases
   -------------------------------------------------------------------------- */

const scopeCtx = dom.scopeCanvas.getContext('2d');
const schematicCtx = dom.schematicCanvas.getContext('2d');
let scopeSize = { w: 300, h: 100 };
let schematicSize = { w: 300, h: 138 };

function resizeCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w: rect.width, h: rect.height };
}

function resizeCharts() {
  scopeSize = resizeCanvas(dom.scopeCanvas, scopeCtx);
  schematicSize = resizeCanvas(dom.schematicCanvas, schematicCtx);
}

function drawScope(time) {
  const { w, h } = scopeSize;
  const ctx = scopeCtx;
  ctx.clearRect(0, 0, w, h);
  const mid = h * 0.53;
  const amp = h * 0.28;
  ctx.strokeStyle = 'rgba(51,91,96,0.09)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i += 1) {
    const x = (i / 5) * w;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, h - 6);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.strokeStyle = 'rgba(51,91,96,0.2)';
  ctx.stroke();

  const cycles = 3.2;
  const phase = state.phase === 180 ? Math.PI : 0;
  const outAmp = Math.min(1, Math.abs(state.vout) / 1.65) * amp;

  ctx.beginPath();
  for (let i = 0; i <= 180; i += 1) {
    const t = i / 180;
    const x = t * w;
    const y = mid - Math.sin(t * Math.PI * 2 * cycles) * amp * 0.62;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(136,155,157,0.62)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  for (let i = 0; i <= 220; i += 1) {
    const t = i / 220;
    const x = t * w;
    const y = mid - Math.sin(t * Math.PI * 2 * cycles + phase) * outAmp;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#2f6fc4';
  ctx.lineWidth = 1.7;
  ctx.stroke();

  ctx.fillStyle = 'rgba(67,91,95,0.36)';
  ctx.font = '8px Consolas, monospace';
  ctx.fillText('EXC', 6, 13);
  ctx.fillStyle = '#2f6fc4';
  ctx.fillText('VOUT', 6, h - 8);
}

function drawSchematic() {
  const { w, h } = schematicSize;
  const ctx = schematicCtx;
  ctx.clearRect(0, 0, w, h);
  const midY = 72;
  const left = 26;
  const right = w - 26;

  const drawCoil = (cx, length, color, label, reverse = false) => {
    const turns = 7;
    const step = length / (turns * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= turns * 2; i += 1) {
      const x = cx - length / 2 + i * step;
      const y = midY + (i % 2 === 0 ? -1 : 1) * 7;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(81,106,109,0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - length / 2 - 4, midY);
    ctx.lineTo(cx + length / 2 + 4, midY);
    ctx.stroke();
    ctx.fillStyle = 'rgba(67,91,95,0.65)';
    ctx.font = '8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, midY + 25);
    if (reverse) {
      ctx.strokeStyle = 'rgba(81,106,109,0.4)';
      ctx.beginPath();
      ctx.arc(cx + length / 2 + 9, midY + 1, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  // body outline
  ctx.strokeStyle = 'rgba(66,96,100,0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left + 8, midY - 24);
  ctx.lineTo(right - 8, midY - 24);
  ctx.lineTo(right - 8, midY + 28);
  ctx.lineTo(left + 8, midY + 28);
  ctx.closePath();
  ctx.stroke();

  // primary and secondaries
  drawCoil(w / 2, 40, '#118f99', 'PRIMARY');
  drawCoil(w / 2 - 60, 42, '#b36b3d', 'SEC A');
  drawCoil(w / 2 + 60, 42, '#b36b3d', 'SEC B', true);

  // core position
  const coreX = w / 2 + clamp(state.x / RANGE, -1, 1) * 46;
  ctx.fillStyle = 'rgba(79,90,96,0.9)';
  ctx.fillRect(coreX - 23, midY - 6, 46, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = -2; i <= 2; i += 1) {
    ctx.fillRect(coreX + i * 8 - 0.5, midY - 5, 1, 10);
  }
  ctx.fillStyle = 'rgba(67,91,95,0.6)';
  ctx.font = '8px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CORE', coreX, midY + 42);

  // ac source
  ctx.strokeStyle = 'rgba(67,91,95,0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(left + 14, 29, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left + 7, 26);
  ctx.bezierCurveTo(left + 10, 20, left + 18, 38, left + 21, 32);
  ctx.stroke();
  ctx.fillStyle = 'rgba(67,91,95,0.6)';
  ctx.font = '8px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('AC', left + 3, 15);

  // output meter
  const ox = w - 43;
  const oy = h - 25;
  ctx.strokeStyle = 'rgba(47,111,196,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ox, oy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2f6fc4';
  ctx.font = '10px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.abs(state.vout).toFixed(2)}`, ox, oy + 3);
  ctx.fillStyle = 'rgba(67,91,95,0.55)';
  ctx.font = '7px Consolas, monospace';
  ctx.fillText('VOUT', ox, oy + 25);

  // wiring harness
  ctx.strokeStyle = 'rgba(81,106,109,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left + 24, 29);
  ctx.lineTo(left + 46, 29);
  ctx.lineTo(left + 46, midY - 8);
  ctx.lineTo(w / 2 - 20, midY - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 81, midY + 19);
  ctx.lineTo(w / 2 - 81, h - 18);
  ctx.lineTo(ox - 15, h - 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 + 81, midY + 19);
  ctx.lineTo(w / 2 + 81, h - 18);
  ctx.lineTo(ox + 15, h - 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ox, oy - 15);
  ctx.lineTo(ox, oy - 24);
  ctx.lineTo(w / 2, oy - 24);
  ctx.stroke();
}

/* --------------------------------------------------------------------------
   Effects / animation
   -------------------------------------------------------------------------- */

const coreBand = coreGroup.children.find((child) => child.userData?.coreGlow);

function applyKinematics() {
  const offset = (state.x / RANGE) * MODEL_STROKE;
  coreGroup.position.x = offset;
  rodGroup.position.x = offset;
  if (positionMarker) positionMarker.position.x = offset;
  coreBand.material.opacity = 0.04 + Math.abs(state.x / RANGE) * 0.08;

  if (state.mode === 'cutaway' && state.powered) {
    const phase = Math.max(0, state.time) * (state.excitation / 9000) * 1.6;
    currentParticles.forEach((dot) => {
      const t = (((dot.userData.offset + phase * 0.36) % 1) + 1) % 1;
      dot.position.copy(dot.userData.curve.getPointAt(t));
      dot.visible = true;
    });
    secondaryParticles.forEach((dot, index) => {
      const curve = dot.userData.curve;
      const side = index < 7 ? -1 : 1;
      const strength = side < 0 ? state.e1 : state.e2;
      const t = (((dot.userData.offset - state.time * 0.22 + state.excitation / 30000) % 1) + 1) % 1;
      dot.position.copy(curve.getPointAt(t));
      dot.material.opacity = clamp((strength - 1.1) * 1.5, 0, 0.9);
    });
  }
}

function updateCoilGlow() {
  if (secondaryA?.material) secondaryA.material.emissiveIntensity = clamp((state.e1 - 1.25) * 0.55, 0, 0.3);
  if (secondaryB?.material) secondaryB.material.emissiveIntensity = clamp((state.e2 - 1.25) * 0.55, 0, 0.3);
  if (primaryMesh?.material) primaryMesh.material.emissiveIntensity = state.powered ? 0.08 : 0;
  if (selectionRing) {
    const part = partById.get(state.selectedId);
    if (part) {
      const visibleInMode = state.mode === 'cutaway' || ['housing', 'rod', 'rodEnd', 'cable'].includes(part.id);
      selectionRing.visible = visibleInMode;
      selectionRing.material.color.set(part.categoryMeta.color);
      selectionRing.material.opacity = 0.6 + Math.sin(state.time * 3.2) * 0.15;
      const anchor = new THREE.Vector3();
      part.anchorGroup.localToWorld(anchor.copy(part.anchor));
      selectionRing.position.copy(device.worldToLocal(anchor.clone()));
      selectionRing.position.y += 0.02;
    }
  }
}

let lastNow = null;
let uiAccumulator = 0;
let chartAccumulator = 0;

function animate(now) {
  requestAnimationFrame(animate);
  if (lastNow === null) lastNow = now;
  const rawDt = (now - lastNow) / 1000;
  const dt = Math.max(0, Math.min(0.04, Number.isFinite(rawDt) ? rawDt : 0.016));
  lastNow = now;
  state.time = Math.max(0, state.time + dt);

  if (state.auto && state.powered) {
    state.x = state.amplitude * Math.sin(state.time * Math.PI * 2 * state.vibrationHz);
    state.x = clamp(state.x, -RANGE, RANGE);
  }

  updateElectrical();
  applyKinematics();
  updateCoilGlow();

  uiAccumulator += dt;
  if (uiAccumulator > 0.045) {
    uiAccumulator = 0;
    updateElectrical();
  }

  chartAccumulator += dt;
  if (chartAccumulator > 0.055) {
    chartAccumulator = 0;
    drawScope(state.time);
    drawSchematic();
  }

  updateLabels();
  controls.update();
  renderer.render(scene, camera);
}

/* --------------------------------------------------------------------------
   Resize / events
   -------------------------------------------------------------------------- */

function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  camera.aspect = w / h;
  camera.zoom = clamp(w / 1350, 0.72, 1);
  camera.updateProjectionMatrix();
  resizeCharts();
  updateLabels();
  drawScope(state.time);
  drawSchematic();
}

/* Events */
dom.modeBar.addEventListener('click', (event) => {
  const button = event.target.closest('.mode-btn');
  if (button) applyMode(button.dataset.mode);
});

dom.positionSlider.addEventListener('input', () => {
  state.auto = false;
  dom.autoToggle.classList.remove('is-on');
  state.x = Number(dom.positionSlider.value);
  updateElectrical();
});

$('#zeroBtn').addEventListener('click', () => {
  state.auto = false;
  dom.autoToggle.classList.remove('is-on');
  state.x = 0;
  updateElectrical();
  showToast('铁芯已回到电气零点');
});

dom.autoToggle.addEventListener('click', () => {
  state.auto = !state.auto;
  dom.autoToggle.classList.toggle('is-on', state.auto);
  if (state.auto) showToast(`自动振动 ${state.vibrationHz.toFixed(1)} Hz / ±${state.amplitude.toFixed(1)} mm`);
  else showToast('手动位移模式');
});

dom.freqSlider.addEventListener('input', () => {
  state.vibrationHz = Number(dom.freqSlider.value);
  dom.freqValue.textContent = state.vibrationHz.toFixed(1);
});

dom.ampSlider.addEventListener('input', () => {
  state.amplitude = Number(dom.ampSlider.value);
  dom.ampValue.textContent = state.amplitude.toFixed(1);
});

dom.excChips.addEventListener('click', (event) => {
  const button = event.target.closest('.exc-chip');
  if (!button) return;
  state.excitation = Number(button.dataset.exc);
  $$('.exc-chip', dom.excChips).forEach((chip) => chip.classList.toggle('is-active', chip === button));
  updateElectrical();
  showToast(`激励频率 ${(state.excitation / 1000).toFixed(1)} kHz`);
});

dom.viewBtns.addEventListener('click', (event) => {
  const button = event.target.closest('.view-btn');
  if (button) setView(button.dataset.view);
});

dom.finishBtn.addEventListener('click', toggleFinish);
dom.focusBtn.addEventListener('click', focusSelected);
dom.resetBtn.addEventListener('click', () => {
  state.auto = false;
  state.x = 4.5;
  state.amplitude = 8;
  state.vibrationHz = 1.2;
  state.excitation = 3000;
  state.finish = 'steel';
  dom.autoToggle.classList.remove('is-on');
  dom.freqSlider.value = '1.2';
  dom.freqValue.textContent = '1.2';
  dom.ampSlider.value = '8';
  dom.ampValue.textContent = '8.0';
  $$('.exc-chip', dom.excChips).forEach((chip) => chip.classList.toggle('is-active', chip.dataset.exc === '3000'));
  applyMode('cutaway', { silent: true });
  setView('iso');
  updateElectrical();
  updateInfo();
  showToast('已复位到剖面模型');
});
dom.snapshotBtn.addEventListener('click', takeSnapshot);
dom.fullscreenBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});

window.addEventListener('resize', resize);
window.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea, button')) return;
  if (event.code === 'Space') {
    event.preventDefault();
    state.auto = !state.auto;
    dom.autoToggle.classList.toggle('is-on', state.auto);
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    state.auto = false;
    dom.autoToggle.classList.remove('is-on');
    state.x = clamp(state.x + (event.key === 'ArrowRight' ? 0.5 : -0.5), -RANGE, RANGE);
    updateElectrical();
  } else if (event.key.toLowerCase() === 'r') {
    dom.resetBtn.click();
  } else if (event.key.toLowerCase() === 'f') {
    focusSelected();
  } else if (event.key.toLowerCase() === 'v') {
    applyMode(state.mode === 'cutaway' ? 'product' : 'cutaway');
  }
});

/* 3D picking */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDown = null;

function collectPickMeshes() {
  const meshes = [];
  const roots = [cutawayGroup, coilGroup, coreGroup, rodGroup, actualHousing, cableGroup, frameGroup, productGroup];
  for (const root of roots) {
    root.traverse((object) => {
      if (object.isMesh && object.visible) {
        object.userData.partId = object.userData.partId || inferPartId(object);
        if (object.userData.partId) meshes.push(object);
      }
    });
  }
  return meshes;
}

function inferPartId(object) {
  let node = object;
  while (node && node !== device) {
    if (node === coreGroup) return 'core';
    if (node === rodGroup) return object.position.x > 0 && object.geometry?.type === 'TorusGeometry' ? 'rodEnd' : 'rod';
    if (node === coilGroup) {
      if (object.userData.part) return object.userData.part;
      return null;
    }
    if (node === actualHousing || node === cutawayGroup) return 'housing';
    if (node === cableGroup) return 'cable';
    node = node.parent;
  }
  return null;
}

const pickMeshes = collectPickMeshes();
const hoverPart = { id: null };

function isVisibleInScene(object) {
  let node = object;
  while (node) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

function pickPart(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickMeshes, false);
  for (const hit of hits) {
    if (!isVisibleInScene(hit.object)) continue;
    const partId = hit.object.userData.partId;
    if (!partId) continue;
    if (partId === 'core' && state.mode === 'product') continue;
    return partId;
  }
  return null;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointerDown = { x: event.clientX, y: event.clientY, dragging: false };
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) pointerDown.dragging = true;
  const id = pickPart(event);
  hoverPart.id = id;
  renderer.domElement.style.cursor = id ? 'pointer' : pointerDown?.dragging ? 'grabbing' : 'grab';
});

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  const wasDragging = pointerDown.dragging;
  pointerDown = null;
  if (wasDragging) return;
  const id = pickPart(event);
  if (id) selectPart(id);
});

renderer.domElement.addEventListener('pointerleave', () => {
  hoverPart.id = null;
  pointerDown = null;
  renderer.domElement.style.cursor = 'grab';
});

/* --------------------------------------------------------------------------
   Query-state / boot
   -------------------------------------------------------------------------- */

function applyQueryState() {
  const query = new URLSearchParams(window.location.search);
  if (query.has('x')) state.x = clamp(Number(query.get('x')), -RANGE, RANGE);
  if (query.get('auto') === '1') {
    state.auto = true;
    dom.autoToggle.classList.add('is-on');
  }
  if (query.has('exc')) {
    state.excitation = clamp(Number(query.get('exc')), 1000, 5000);
    $$('.exc-chip', dom.excChips).forEach((chip) => chip.classList.toggle('is-active', Number(chip.dataset.exc) === state.excitation));
  }
  if (query.get('mode')) applyMode(query.get('mode'), { silent: true });
  if (query.get('finish')) {
    state.finish = query.get('finish');
    if (state.mode === 'product') applyMode('product', { silent: true });
  }
  if (query.get('view')) setView(query.get('view'));
  if (query.get('ui') === '0') document.body.classList.add('hide-ui');
}

window.__lvdt = {
  THREE, renderer, scene, camera, device, state, parts, controls, currentParticles, secondaryParticles,
  groups: { actualHousing, cutawayGroup, coilGroup, coreGroup, rodGroup, blueSleeveGroup },
};

/* Initial UI */
renderPartList();
applyMode('cutaway', { silent: true });
selectPart('core', { silent: true });
updateElectrical();
resize();
applyQueryState();
updateElectrical();
updateInfo();
drawScope(0);
drawSchematic();
requestAnimationFrame(animate);
