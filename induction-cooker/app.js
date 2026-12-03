/* ==========================================================================
   INDUCTA LAB — Induction Cooker / Exploded Systems Study
   Three.js scene + procedural hardware + light laboratory interface
   ========================================================================== */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* --------------------------------------------------------------------------
   Small utilities
   -------------------------------------------------------------------------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const damp = (current, target, lambda, delta) => lerp(current, target, 1 - Math.exp(-lambda * delta));
const smoothstep = (a, b, value) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const pad2 = (value) => String(value).padStart(2, '0');
const query = new URLSearchParams(window.location.search);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CATEGORY_META = {
  structure: { label: 'STRUCTURE / 结构', short: 'STR', color: '#70868b' },
  power: { label: 'POWER / 功率', short: 'PWR', color: '#b56a2f' },
  control: { label: 'CONTROL / 控制', short: 'CTL', color: '#0c919a' },
  thermal: { label: 'THERMAL / 热管理', short: 'THM', color: '#1f8559' },
  load: { label: 'LOAD / 负载', short: 'LOAD', color: '#bf4b3e' },
};

const state = {
  selectedId: 'coil',
  hoveredId: null,
  explode: 0,
  explodeTarget: 0,
  heatOn: false,
  powerSet: 1800,
  heat: 0,
  outputPower: 0,
  frequency: 0,
  coilCurrent: 0,
  coilTemp: 26,
  panTemp: 24,
  eddyCoupling: 0,
  effects: { current: true, voltage: true, field: true, eddy: true },
  autoRotate: true,
  view: 'hero',
  booted: true,
  filter: 'all',
  pointerDown: null,
  mouse: new THREE.Vector2(),
  mouseOnCanvas: false,
};

/* --------------------------------------------------------------------------
   Renderer / scene
   -------------------------------------------------------------------------- */

const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeaf0ef);
scene.fog = new THREE.Fog(0xeaf0ef, 17, 32);

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 80);
camera.position.set(6.2, 5.35, 8.55);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.7, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.8;
controls.minDistance = 4.4;
controls.maxDistance = 17;
controls.minPolarAngle = Math.PI * 0.16;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.42;

const device = new THREE.Group();
scene.add(device);

/* --------------------------------------------------------------------------
   Studio lighting + environment
   -------------------------------------------------------------------------- */

function makeStudioEnvironment() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.42, '#f1f6f5');
  g.addColorStop(0.72, '#cfdbda');
  g.addColorStop(1, '#aab9ba');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft studio softboxes reflected in the metals
  for (const [x, y, w, h, alpha] of [
    [80, 60, 230, 120, 0.6],
    [420, 24, 170, 80, 0.5],
    [760, 78, 210, 130, 0.45],
    [580, 300, 320, 80, 0.2],
  ]) {
    const rg = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, w / 2);
    rg.addColorStop(0, `rgba(255,255,255,${alpha})`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const envTexture = makeStudioEnvironment();
const envRT = pmrem.fromEquirectangular(envTexture);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.82;
envTexture.dispose();
pmrem.dispose();

const hemi = new THREE.HemisphereLight(0xffffff, 0x9faeaf, 1.5);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xffffff, 2.15);
key.position.set(5.4, 8.2, 5.8);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6;
key.shadow.camera.right = 6;
key.shadow.camera.top = 6;
key.shadow.camera.bottom = -6;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 24;
key.shadow.bias = -0.00025;
scene.add(key);

const fill = new THREE.DirectionalLight(0xdff2f3, 1.15);
fill.position.set(-6.5, 4.2, 2.5);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xfff3e4, 1.1);
rim.position.set(-1.5, 5.5, -7.5);
scene.add(rim);

const softTop = new THREE.PointLight(0xffffff, 1.1, 12, 2);
softTop.position.set(1.5, 5.5, 1.0);
scene.add(softTop);

/* --------------------------------------------------------------------------
   Stage floor
   -------------------------------------------------------------------------- */

const floorBase = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0xe8eeed, roughness: 0.98, metalness: 0.01 })
);
floorBase.rotation.x = -Math.PI / 2;
floorBase.position.y = -0.1;
floorBase.receiveShadow = true;
scene.add(floorBase);

const stageDisc = new THREE.Mesh(
  new THREE.CircleGeometry(5.55, 128),
  new THREE.MeshStandardMaterial({ color: 0xf7faf9, roughness: 0.9, metalness: 0.02 })
);
stageDisc.rotation.x = -Math.PI / 2;
stageDisc.position.y = -0.085;
stageDisc.receiveShadow = true;
scene.add(stageDisc);

for (const [radius, opacity] of [[2.8, 0.26], [4.05, 0.2], [5.15, 0.17]]) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.012, 128),
    new THREE.MeshBasicMaterial({
      color: 0x82999b,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.082;
  scene.add(ring);
}

// Faint radial crosshair on the stage
const crossMat = new THREE.LineBasicMaterial({ color: 0x9fb2b4, transparent: true, opacity: 0.15 });
for (const axis of ['x', 'z']) {
  const points = axis === 'x'
    ? [new THREE.Vector3(-5.3, -0.08, 0), new THREE.Vector3(5.3, -0.08, 0)]
    : [new THREE.Vector3(0, -0.08, -5.3), new THREE.Vector3(0, -0.08, 5.3)];
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), crossMat));
}

/* --------------------------------------------------------------------------
   Canvas textures
   -------------------------------------------------------------------------- */

function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const cooktopTexture = canvasTexture(1800, 1280, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  const teal = '#19dbcb';
  const tealDim = 'rgba(25,219,203,.64)';
  ctx.lineWidth = 4;

  // Brand at back-left
  ctx.fillStyle = 'rgba(25,219,203,.88)';
  ctx.font = '600 28px Bahnschrift, Arial, sans-serif';
  ctx.letterSpacing = '7px';
  ctx.fillText('INDUCTA', 90, 105);
  ctx.font = '14px Consolas, monospace';
  ctx.fillStyle = 'rgba(25,219,203,.56)';
  ctx.fillText('IH-2200 / INDUCTION', 92, 132);

  // Large induction burner disc, right side
  const bx = w * 0.685;
  const by = h * 0.51;
  ctx.save();
  ctx.translate(bx, by);
  ctx.strokeStyle = tealDim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 360, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(14,192,179,.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 80; i += 1) {
    const a = (i / 80) * Math.PI * 2;
    const r1 = 376;
    const r2 = i % 4 === 0 ? 400 : 389;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(14,192,179,.7)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 256, i * Math.PI / 2 + 0.12, i * Math.PI / 2 + 0.88);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(25,219,203,.46)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 176, 0.2, Math.PI * 1.46);
  ctx.stroke();
  ctx.restore();

  // Control area, front-left
  const cx = 170;
  const cy = 570;
  ctx.strokeStyle = 'rgba(14,192,179,.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx, cy, 360, 410, 34);
  ctx.stroke();

  ctx.fillStyle = 'rgba(25,219,203,.9)';
  ctx.font = '21px Bahnschrift, Arial, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.fillText('INDUCTION COOKER', cx + 38, cy + 53);

  // touch buttons
  const buttons = [
    [cx + 70, cy + 130, 'ON/OFF'],
    [cx + 170, cy + 130, 'POWER'],
    [cx + 270, cy + 130, 'TIMER'],
    [cx + 70, cy + 246, 'LOCK'],
    [cx + 170, cy + 246, 'MENU'],
    [cx + 270, cy + 246, 'HEAT'],
  ];
  for (const [x, y, label] of buttons) {
    ctx.strokeStyle = 'rgba(25,219,203,.86)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(25,219,203,.8)';
    ctx.font = '13px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 44);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = 'rgba(25,219,203,.7)';
  ctx.font = '15px Consolas, monospace';
  ctx.fillText('60°C   120°C   160°C   180°C   200°C', cx + 38, cy + 340);
  ctx.fillStyle = 'rgba(25,219,203,.48)';
  ctx.fillText('400W  800W  1200W  1800W  2200W', cx + 38, cy + 367);
});

const pcbTexture = canvasTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#1d6847';
  ctx.fillRect(0, 0, w, h);

  // copper traces
  const traceColors = ['#2b8a61', '#2f9468', '#2a8059', '#3a9b72'];
  for (let i = 0; i < 96; i += 1) {
    const x1 = Math.random() * w;
    const y1 = Math.random() * h;
    const len = 40 + Math.random() * 220;
    const dir = Math.random() > 0.5 ? 1 : -1;
    ctx.strokeStyle = traceColors[i % traceColors.length];
    ctx.lineWidth = 1 + Math.random() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    if (Math.random() > 0.45) {
      ctx.lineTo(x1 + len, y1);
      ctx.lineTo(x1 + len + dir * 25, y1 + dir * 22);
    } else {
      ctx.lineTo(x1, y1 + len);
      ctx.lineTo(x1 + dir * 22, y1 + len + 25);
    }
    ctx.stroke();
  }

  // gold pads and vias
  for (let i = 0; i < 180; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() > 0.8 ? 6 : 2;
    ctx.fillStyle = i % 5 === 0 ? '#d4ad53' : '#cdbb65';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (r > 4) {
      ctx.fillStyle = '#153e2d';
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // silkscreen labels
  ctx.fillStyle = 'rgba(235, 246, 235, .8)';
  ctx.font = '17px Consolas, monospace';
  ctx.fillText('IH-2200 MAIN BOARD', 54, 82);
  ctx.fillText('IGBT DRIVER / RESONANT STAGE', 54, 106);
  ctx.font = '13px Consolas, monospace';
  ctx.fillStyle = 'rgba(235,246,235,.5)';
  for (let i = 0; i < 8; i += 1) {
    ctx.fillText(`R${10 + i}  C${20 + i}  D${5 + i}`, 66 + (i % 2) * 330, 880 + Math.floor(i / 2) * 26);
  }

  // edge mounting
  ctx.strokeStyle = 'rgba(240, 246, 235, .35)';
  ctx.setLineDash([7, 8]);
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.setLineDash([]);
});

const fanLabelTexture = canvasTexture(512, 512, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#1b6e9d';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.41, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ecfbff';
  ctx.textAlign = 'center';
  ctx.font = '600 37px Bahnschrift, Arial, sans-serif';
  ctx.fillText('COOLING FAN', w / 2, h * 0.45);
  ctx.font = '24px Consolas, monospace';
  ctx.fillStyle = 'rgba(225,250,255,.82)';
  ctx.fillText('12V DC  /  0.18A', w / 2, h * 0.56);
  ctx.font = '17px Consolas, monospace';
  ctx.fillStyle = 'rgba(225,250,255,.55)';
  ctx.fillText('2400 RPM', w / 2, h * 0.64);
});

const steamTexture = canvasTexture(128, 128, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,.8)');
  g.addColorStop(0.5, 'rgba(255,255,255,.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
});

/* Display canvas: updated when power/heat changes */
const displayCanvas = document.createElement('canvas');
displayCanvas.width = 512;
displayCanvas.height = 256;
const displayCtx = displayCanvas.getContext('2d');
const displayTexture = new THREE.CanvasTexture(displayCanvas);
displayTexture.colorSpace = THREE.SRGBColorSpace;
displayTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

function drawDisplay() {
  const ctx = displayCtx;
  const w = displayCanvas.width;
  const h = displayCanvas.height;
  ctx.fillStyle = '#070b0b';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(14,192,179,.45)';
  ctx.fillRect(0, 0, 18, h);

  const power = Math.round(state.outputPower);
  const value = power > 0 ? String(power) : '----';
  ctx.fillStyle = '#ff9b56';
  ctx.shadowColor = 'rgba(255,112,43,.8)';
  ctx.shadowBlur = 18;
  ctx.font = '700 108px Bahnschrift, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(value, w / 2, 148);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(225,248,244,.82)';
  ctx.font = '22px Consolas, monospace';
  ctx.fillText('WATTS', w / 2, 190);
  ctx.fillStyle = state.heatOn ? '#64d6a5' : 'rgba(146,185,180,.65)';
  ctx.font = '18px Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(state.heatOn ? 'HEATING' : 'STANDBY', w - 24, 34);
  displayTexture.needsUpdate = true;
}

const coilBaseColor = new THREE.Color(0xb96f35);
const coilHotColor = new THREE.Color(0xe06a22);

/* --------------------------------------------------------------------------
   Materials
   -------------------------------------------------------------------------- */

const mats = {
  plastic: new THREE.MeshStandardMaterial({ color: 0x252d2f, roughness: 0.56, metalness: 0.05 }),
  plasticSoft: new THREE.MeshStandardMaterial({ color: 0x394346, roughness: 0.68, metalness: 0.04 }),
  plasticEdge: new THREE.MeshStandardMaterial({ color: 0x4e5b5e, roughness: 0.46, metalness: 0.1 }),
  black: new THREE.MeshStandardMaterial({ color: 0x111718, roughness: 0.48, metalness: 0.1 }),
  blackSoft: new THREE.MeshStandardMaterial({ color: 0x1e2628, roughness: 0.62, metalness: 0.06 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc2cacc, roughness: 0.26, metalness: 0.92, envMapIntensity: 1.05 }),
  steelDark: new THREE.MeshStandardMaterial({ color: 0x788387, roughness: 0.32, metalness: 0.86, envMapIntensity: 1.0 }),
  aluminum: new THREE.MeshStandardMaterial({ color: 0xd2d8d7, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.1 }),
  aluminumDark: new THREE.MeshStandardMaterial({ color: 0xaab5b6, roughness: 0.42, metalness: 0.8 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb96f35, roughness: 0.25, metalness: 0.92, envMapIntensity: 1.15 }),
  copperDark: new THREE.MeshStandardMaterial({ color: 0x855026, roughness: 0.36, metalness: 0.88 }),
  ferrite: new THREE.MeshStandardMaterial({ color: 0x2b2c2d, roughness: 0.86, metalness: 0.08 }),
  mica: new THREE.MeshStandardMaterial({ color: 0xeee6d4, roughness: 0.9, metalness: 0.02 }),
  pcbSide: new THREE.MeshStandardMaterial({ color: 0x1c5d40, roughness: 0.5, metalness: 0.08 }),
  pcbTop: new THREE.MeshStandardMaterial({ map: pcbTexture, roughness: 0.48, metalness: 0.12 }),
  greenPlastic: new THREE.MeshStandardMaterial({ color: 0x276b4c, roughness: 0.5, metalness: 0.06 }),
  blueCap: new THREE.MeshStandardMaterial({ color: 0x2b7494, roughness: 0.35, metalness: 0.35 }),
  cyanCap: new THREE.MeshStandardMaterial({ color: 0x3d9aa3, roughness: 0.3, metalness: 0.3 }),
  filmCap: new THREE.MeshStandardMaterial({ color: 0x8b9797, roughness: 0.48, metalness: 0.18 }),
  filmCapBlue: new THREE.MeshStandardMaterial({ color: 0x6e8f9b, roughness: 0.4, metalness: 0.22 }),
  yellowTape: new THREE.MeshStandardMaterial({ color: 0xd9ac2f, roughness: 0.52, metalness: 0.08 }),
  relay: new THREE.MeshStandardMaterial({ color: 0x1c2324, roughness: 0.42, metalness: 0.08 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x14191a, roughness: 0.8, metalness: 0.0 }),
  redPan: new THREE.MeshStandardMaterial({ color: 0xa74031, roughness: 0.4, metalness: 0.28, envMapIntensity: 1.0 }),
  panInner: new THREE.MeshStandardMaterial({ color: 0x24292a, roughness: 0.52, metalness: 0.18, side: THREE.DoubleSide }),
  steak: new THREE.MeshStandardMaterial({ color: 0x8f493a, roughness: 0.78, metalness: 0.02 }),
  steakFat: new THREE.MeshStandardMaterial({ color: 0xc79577, roughness: 0.7 }),
  fanBlade: new THREE.MeshStandardMaterial({ color: 0x1d2527, roughness: 0.46, metalness: 0.15 }),
  fanFrame: new THREE.MeshStandardMaterial({ color: 0x171e20, roughness: 0.56, metalness: 0.08 }),
  displayBody: new THREE.MeshStandardMaterial({ color: 0x0b0f10, roughness: 0.4, metalness: 0.1 }),
  displayFace: new THREE.MeshBasicMaterial({ map: displayTexture }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x030707,
    roughness: 0.07,
    metalness: 0.0,
    transparent: true,
    opacity: 0.82,
    clearcoat: 0.38,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 0.38,
  }),
  glassEdge: new THREE.LineBasicMaterial({ color: 0x7f9093, transparent: true, opacity: 0.38 }),
  fanLabel: new THREE.MeshBasicMaterial({ map: fanLabelTexture, transparent: true }),
  whiteLabel: new THREE.MeshBasicMaterial({ color: 0xf0f4ef, transparent: true, opacity: 0.9 }),
};

const coilMaterial = mats.copper.clone();
const panGlowMaterial = new THREE.MeshBasicMaterial({ color: 0xff6d2d, transparent: true, opacity: 0, side: THREE.DoubleSide });
const heatRingMaterial = new THREE.MeshBasicMaterial({ color: 0xff5524, transparent: true, opacity: 0, side: THREE.DoubleSide });
const fieldMaterial = new THREE.MeshBasicMaterial({
  color: 0x655bc9,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const fieldSoftMaterial = new THREE.MeshBasicMaterial({
  color: 0x8f86eb,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const eddyMaterial = new THREE.MeshBasicMaterial({
  color: 0xe66a32,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const probeFieldMaterial = new THREE.MeshBasicMaterial({
  color: 0x5fa9e8,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const coilCurrentMaterial = new THREE.MeshBasicMaterial({
  color: 0x16c8de,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const fieldAxisMaterial = fieldMaterial.clone();
fieldAxisMaterial.depthTest = false;
fieldAxisMaterial.opacity = 0;

function addDirectionCone(parent, position, direction, material, radius = 0.035, height = 0.11) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), material);
  cone.position.copy(position);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  parent.add(cone);
  return cone;
}

/* --------------------------------------------------------------------------
   Geometry helpers
   -------------------------------------------------------------------------- */

function roundedRectShape(width, depth, radius) {
  const shape = new THREE.Shape();
  const w = width / 2;
  const d = depth / 2;
  const r = Math.min(radius, w, d);
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  return shape;
}

function plate(width, depth, height, radius, material) {
  const shape = roundedRectShape(width, depth, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -height / 2, 0);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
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

function cyl(radiusTop, radiusBottom, height, material, x = 0, y = 0, z = 0, segments = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function torus(radius, tube, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 64), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function wire(points, radius, material, tubularSegments = 32) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegments, radius, 5, false), material);
  mesh.castShadow = true;
  return mesh;
}

function addEdgeMesh(mesh, material = mats.steelDark, threshold = 32) {
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), material);
  edges.renderOrder = 2;
  mesh.add(edges);
  return edges;
}

/* --------------------------------------------------------------------------
   Build: housing + cooktop
   -------------------------------------------------------------------------- */

function buildChassis() {
  const g = new THREE.Group();

  const base = plate(3.44, 2.44, 0.12, 0.28, mats.plastic);
  base.position.y = 0.06;
  g.add(base);

  const innerFloor = plate(3.24, 2.24, 0.018, 0.23, mats.plasticSoft);
  innerFloor.position.y = 0.13;
  g.add(innerFloor);

  const wallHeight = 0.41;
  const wallY = 0.13 + wallHeight / 2;
  for (const [w, d, x, z] of [
    [3.38, 0.06, 0, -1.16],
    [3.38, 0.06, 0, 1.16],
    [0.06, 2.26, -1.66, 0],
    [0.06, 2.26, 1.66, 0],
  ]) {
    const wall = box(w, wallHeight, d, mats.plastic, x, wallY, z);
    g.add(wall);
  }

  // top rim
  for (const [w, d, x, z] of [
    [3.42, 0.075, 0, -1.16],
    [3.42, 0.075, 0, 1.16],
    [0.075, 2.3, -1.66, 0],
    [0.075, 2.3, 1.66, 0],
  ]) {
    g.add(box(w, 0.022, d, mats.plasticEdge, x, 0.545, z));
  }

  // corner feet
  for (const x of [-1.42, 1.42]) {
    for (const z of [-0.92, 0.92]) {
      const foot = cyl(0.09, 0.1, 0.055, mats.rubber, x, -0.005, z, 16);
      g.add(foot);
    }
  }

  // side vents
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i += 1) {
      const x = -1.18 + i * 0.235;
      g.add(box(0.13, 0.033, 0.012, mats.black, x, 0.29, side * 1.195));
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) {
      const z = -0.75 + i * 0.24;
      g.add(box(0.012, 0.032, 0.12, mats.black, side * 1.695, 0.3, z));
    }
  }

  // internal screw bosses
  for (const x of [-1.28, 1.28]) {
    for (const z of [-0.82, 0.82]) {
      g.add(cyl(0.055, 0.06, 0.18, mats.plasticSoft, x, 0.23, z, 12));
      g.add(cyl(0.022, 0.022, 0.19, mats.steelDark, x, 0.24, z, 10));
    }
  }

  // front badge
  const badge = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(234,241,239,.8)';
    ctx.font = '600 32px Bahnschrift, Arial, sans-serif';
    ctx.letterSpacing = '8px';
    ctx.fillText('INDUCTA', 26, 72);
    ctx.fillStyle = 'rgba(180,106,47,.85)';
    ctx.fillRect(26, 86, 160, 4);
    ctx.fillStyle = 'rgba(220,233,231,.46)';
    ctx.font = '16px Consolas, monospace';
    ctx.fillText('IH-2200', 270, 74);
  });
  const badgeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.12),
    new THREE.MeshBasicMaterial({ map: badge, transparent: true, opacity: 0.8 })
  );
  badgeMesh.position.set(0.72, 0.3, 1.198);
  g.add(badgeMesh);

  return g;
}

function buildGlass() {
  const g = new THREE.Group();

  // Only a slim perimeter trim: the glass itself must stay transparent so the
  // internal coil and power board remain visible through the cooktop.
  for (const [w, d, x, z] of [
    [3.38, 0.03, 0, -1.16],
    [3.38, 0.03, 0, 1.16],
    [0.03, 2.32, -1.67, 0],
    [0.03, 2.32, 1.67, 0],
  ]) {
    g.add(box(w, 0.016, d, mats.plasticEdge, x, -0.019, z));
  }

  const glass = plate(3.33, 2.33, 0.034, 0.235, mats.glass);
  glass.castShadow = false;
  glass.receiveShadow = false;
  glass.renderOrder = 12;
  g.add(glass);
  g.userData.glassMesh = glass;

  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry, 28), mats.glassEdge);
  edge.renderOrder = 13;
  g.add(edge);

  const markingMaterial = new THREE.MeshBasicMaterial({
    map: cooktopTexture,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  mats.cooktopMarkings = markingMaterial;
  const markings = new THREE.Mesh(new THREE.PlaneGeometry(3.29, 2.29), markingMaterial);
  markings.rotation.x = -Math.PI / 2;
  markings.position.y = 0.038;
  markings.renderOrder = 14;
  g.add(markings);

  return g;
}

/* --------------------------------------------------------------------------
   Build: pan + load
   -------------------------------------------------------------------------- */

function buildPot() {
  const g = new THREE.Group();

  const outerPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.78, 0.0),
    new THREE.Vector2(0.82, 0.02),
    new THREE.Vector2(0.9, 0.09),
    new THREE.Vector2(0.99, 0.2),
    new THREE.Vector2(1.015, 0.245),
    new THREE.Vector2(1.035, 0.245),
  ];
  const innerPoints = [
    new THREE.Vector2(0.0, 0.03),
    new THREE.Vector2(0.76, 0.03),
    new THREE.Vector2(0.84, 0.1),
    new THREE.Vector2(0.93, 0.2),
    new THREE.Vector2(0.98, 0.235),
    new THREE.Vector2(0.98, 0.248),
  ];

  const outer = new THREE.Mesh(new THREE.LatheGeometry(outerPoints, 72), mats.redPan);
  outer.castShadow = true;
  outer.receiveShadow = true;
  g.add(outer);

  const inner = new THREE.Mesh(new THREE.LatheGeometry(innerPoints, 72), mats.panInner);
  inner.castShadow = true;
  inner.receiveShadow = true;
  g.add(inner);

  const innerFloorDisc = new THREE.Mesh(new THREE.CircleGeometry(0.77, 72), mats.panInner);
  innerFloorDisc.rotation.x = -Math.PI / 2;
  innerFloorDisc.position.y = 0.031;
  g.add(innerFloorDisc);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.01, 0.022, 8, 72), mats.steel);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.245;
  g.add(rim);

  // handle
  const handleGroup = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.88, 18), mats.blackSoft);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(1.43, 0.24, 0);
  handleGroup.add(handle);
  for (const x of [1.02, 1.84]) {
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 20), mats.steelDark);
    mount.rotation.z = Math.PI / 2;
    mount.position.set(x, 0.225, 0);
    handleGroup.add(mount);
  }
  g.add(handleGroup);

  // steak / load indicator
  const steak = new THREE.Group();
  const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.08, 28), mats.steak);
  meat.scale.set(1.0, 1, 0.78);
  meat.position.y = 0.074;
  steak.add(meat);
  for (let i = 0; i < 3; i += 1) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.003, 0.5), mats.steakFat);
    line.position.set(-0.16 + i * 0.16, 0.117, 0);
    line.rotation.y = -0.16 + i * 0.16;
    steak.add(line);
  }
  steak.position.set(0.02, 0, -0.02);
  g.add(steak);

  // heat glow under the pan
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.87, 64), panGlowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.012;
  glow.renderOrder = 3;
  g.add(glow);
  g.userData.panGlow = glow;

  // eddy rings on the pan bottom
  const eddyGroup = new THREE.Group();
  for (let i = 0; i < 5; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24 + i * 0.13, 0.007, 6, 48), eddyMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.045 + i * 0.002;
    eddyGroup.add(ring);
  }
  for (let i = 0; i < 5; i += 1) {
    const radius = 0.24 + i * 0.13;
    for (let j = 0; j < 2; j += 1) {
      const angle = j * Math.PI + i * 0.35;
      // Increasing angle runs clockwise on the pot bottom: the eddy current
      // opposes the counter-clockwise coil current.
      const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      addDirectionCone(
        eddyGroup,
        new THREE.Vector3(Math.cos(angle) * radius, 0.047, Math.sin(angle) * radius),
        tangent,
        eddyMaterial,
        0.029,
        0.085
      );
    }
  }
  const eddyParticles = [];
  for (let i = 0; i < 16; i += 1) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eddyMaterial);
    dot.userData.phase = i / 16;
    dot.userData.radius = 0.3 + (i % 4) * 0.14;
    eddyGroup.add(dot);
    eddyParticles.push(dot);
  }
  eddyGroup.position.y = 0.055;
  g.add(eddyGroup);
  g.userData.eddyGroup = eddyGroup;
  g.userData.eddyParticles = eddyParticles;

  return g;
}

/* --------------------------------------------------------------------------
   Build: induction coil / ferrite / mica
   -------------------------------------------------------------------------- */

function buildCoil() {
  const g = new THREE.Group();
  const turns = 15;
  const points = [];
  const segmentsPerTurn = 24;
  for (let i = 0; i <= turns * segmentsPerTurn; i += 1) {
    const t = i / (turns * segmentsPerTurn);
    const angle = t * turns * Math.PI * 2;
    const radius = 0.16 + t * 0.64;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const coilGeo = new THREE.TubeGeometry(curve, 1150, 0.014, 5, false);
  const coil = new THREE.Mesh(coilGeo, coilMaterial);
  coil.castShadow = true;
  coil.receiveShadow = true;
  g.add(coil);

  const support = new THREE.Mesh(new THREE.TorusGeometry(0.815, 0.026, 8, 72), mats.plasticSoft);
  support.rotation.x = Math.PI / 2;
  support.position.y = -0.024;
  g.add(support);

  // Coil current direction (counter-clockwise seen from above).
  const currentGroup = new THREE.Group();
  const currentRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.865, 0.006, 4, 96),
    coilCurrentMaterial
  );
  currentRing.rotation.x = Math.PI / 2;
  currentRing.position.y = 0.018;
  currentGroup.add(currentRing);
  for (let i = 0; i < 4; i += 1) {
    const angle = 0.35 + i * Math.PI / 2;
    const tangent = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
    addDirectionCone(
      currentGroup,
      new THREE.Vector3(Math.cos(angle) * 0.865, 0.028, Math.sin(angle) * 0.865),
      tangent,
      coilCurrentMaterial,
      0.04,
      0.12
    );
  }
  currentGroup.visible = false;
  g.add(currentGroup);
  g.userData.currentGroup = currentGroup;

  const hub = cyl(0.085, 0.095, 0.035, mats.ferrite, 0, -0.02, 0, 24);
  g.add(hub);
  const hubCap = cyl(0.047, 0.047, 0.014, mats.steel, 0, 0.005, 0, 18);
  g.add(hubCap);

  // lugs / terminals
  for (const side of [-1, 1]) {
    const lug = box(0.06, 0.022, 0.12, mats.copperDark, side * 0.74, 0.005, side * 0.38);
    lug.rotation.y = side * 0.42;
    g.add(lug);
    const pin = cyl(0.014, 0.014, 0.08, mats.steel, side * 0.77, 0.045, side * 0.34, 10);
    g.add(pin);
  }

  // small clip blocks
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const clip = box(0.09, 0.03, 0.06, mats.plasticSoft, Math.cos(a) * 0.78, -0.018, Math.sin(a) * 0.78);
    clip.rotation.y = -a;
    g.add(clip);
  }

  return g;
}

function buildCoilBase() {
  const g = new THREE.Group();

  const mica = cyl(0.91, 0.91, 0.017, mats.mica, 0, 0.05, 0, 72);
  g.add(mica);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.855, 0.024, 8, 72), mats.ferrite);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.065;
  g.add(ring);

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const bar = box(0.105, 0.032, 0.84, mats.ferrite, Math.cos(a) * 0.3, 0.005, Math.sin(a) * 0.3);
    bar.rotation.y = -a;
    g.add(bar);
  }

  const center = cyl(0.12, 0.14, 0.04, mats.ferrite, 0, -0.001, 0, 24);
  g.add(center);

  return g;
}

/* --------------------------------------------------------------------------
   Build: main power board
   -------------------------------------------------------------------------- */

function buildPcb() {
  const g = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.032, 1.8),
    [mats.pcbSide, mats.pcbSide, mats.pcbTop, mats.pcbSide, mats.pcbSide, mats.pcbSide]
  );
  board.castShadow = true;
  board.receiveShadow = true;
  g.add(board);

  const top = 0.017;

  // electrolytic capacitor bank
  for (const [x, z, r, h] of [
    [-0.54, -0.5, 0.086, 0.25],
    [-0.54, -0.3, 0.074, 0.21],
    [-0.66, 0.38, 0.08, 0.24],
    [-0.47, 0.54, 0.065, 0.18],
  ]) {
    const cap = cyl(r, r, h, mats.blueCap, x, top + h / 2, z, 22);
    g.add(cap);
    const capTop = cyl(r * 0.92, r * 0.92, 0.008, mats.steel, x, top + h + 0.004, z, 22);
    g.add(capTop);
  }

  // transformer
  const tr = box(0.3, 0.19, 0.22, mats.yellowTape, -0.6, top + 0.11, 0.68);
  g.add(tr);
  for (let i = 0; i < 4; i += 1) {
    g.add(box(0.33, 0.012, 0.016, mats.copperDark, -0.6, top + 0.045 + i * 0.038, 0.68));
  }

  // relays
  for (const [x, z] of [[-0.33, 0.02], [-0.33, 0.36]]) {
    const relay = box(0.22, 0.14, 0.16, mats.relay, x, top + 0.08, z);
    g.add(relay);
    g.add(box(0.17, 0.055, 0.12, mats.plasticEdge, x, top + 0.17, z));
  }

  // film caps
  g.add(box(0.19, 0.11, 0.28, mats.filmCap, -0.78, top + 0.06, -0.12));
  g.add(box(0.16, 0.09, 0.24, mats.filmCapBlue, -0.45, top + 0.055, 0.66));

  // terminal blocks
  g.add(box(0.2, 0.1, 0.13, mats.greenPlastic, 0.54, top + 0.06, -0.72));
  g.add(box(0.17, 0.085, 0.1, mats.blueCap, 0.55, top + 0.055, 0.72));

  // small resistors / diodes / caps
  const componentColors = [mats.steel, mats.blueCap, mats.cyanCap, mats.filmCap, mats.copperDark];
  for (let i = 0; i < 24; i += 1) {
    const x = -0.65 + Math.random() * 1.3;
    const z = -0.8 + Math.random() * 1.6;
    const h = 0.025 + Math.random() * 0.08;
    const r = 0.014 + Math.random() * 0.02;
    const c = cyl(r, r, h, componentColors[i % componentColors.length], x, top + h / 2, z, 8);
    g.add(c);
    if (i % 3 === 0) {
      g.add(box(0.014, 0.012, 0.035, mats.steel, x, top + h + 0.006, z + 0.02));
    }
  }

  // mounting holes
  for (const x of [-0.66, 0.66]) {
    for (const z of [-0.82, 0.82]) {
      g.add(cyl(0.035, 0.035, 0.035, mats.plastic, x, top, z, 12));
    }
  }

  // wire harness to the coil / EMI side
  const harness = wire([
    [0.55, 0.16, -0.76],
    [0.8, 0.2, -0.98],
    [0.58, 0.34, -0.9],
  ], 0.011, mats.redPan, 30);
  g.add(harness);
  const blueWire = wire([
    [0.48, 0.18, 0.7],
    [0.28, 0.25, 0.95],
    [0.05, 0.32, 0.86],
  ], 0.009, mats.blueCap, 30);
  g.add(blueWire);

  return g;
}

function buildIgbt() {
  const g = new THREE.Group();

  const body = box(0.2, 0.25, 0.075, mats.black, 0, 0.14, 0);
  g.add(body);
  g.add(box(0.17, 0.2, 0.014, mats.steel, 0, 0.14, -0.046));
  g.add(box(0.15, 0.018, 0.02, mats.copperDark, 0, 0.27, 0));

  const labelTex = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(225,238,235,.85)';
    ctx.font = '600 55px Bahnschrift, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IGBT', w / 2, 100);
    ctx.font = '28px Consolas, monospace';
    ctx.fillStyle = 'rgba(225,238,235,.5)';
    ctx.fillText('1200V / 25A', w / 2, 148);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
  label.position.set(0, 0.18, 0.039);
  g.add(label);

  for (let i = 0; i < 3; i += 1) {
    g.add(box(0.025, 0.08, 0.018, mats.steel, -0.06 + i * 0.06, 0.015, 0));
  }

  return g;
}

function buildHeatsink() {
  const g = new THREE.Group();

  g.add(box(0.64, 0.045, 0.3, mats.aluminum, 0, 0.02, 0));
  for (let i = 0; i < 10; i += 1) {
    g.add(box(0.025, 0.24, 0.29, mats.aluminum, -0.29 + i * 0.064, 0.165, 0));
  }
  g.add(box(0.61, 0.04, 0.3, mats.aluminumDark, 0, 0.29, 0));
  g.add(box(0.22, 0.18, 0.012, mats.steel, -0.1, 0.14, -0.153));

  for (const x of [-0.28, 0.28]) {
    g.add(cyl(0.028, 0.028, 0.03, mats.steelDark, x, 0.315, 0.1, 12));
  }

  return g;
}

function buildFan() {
  const g = new THREE.Group();

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.033, 8, 56), mats.fanFrame);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.338, 0.338, 0.075, 48, 1, true), mats.fanFrame);
  housing.position.y = 0.04;
  g.add(housing);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const strut = box(0.3, 0.018, 0.038, mats.fanFrame, Math.cos(a) * 0.16, 0.03, Math.sin(a) * 0.16);
    strut.rotation.y = -a;
    g.add(strut);
  }

  const blades = new THREE.Group();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.012, 0.085), mats.fanBlade);
    blade.position.set(Math.cos(a) * 0.17, 0.048, Math.sin(a) * 0.17);
    blade.rotation.y = -a;
    blade.rotation.z = 0.25;
    blade.castShadow = true;
    blades.add(blade);
  }
  g.add(blades);

  const hub = cyl(0.075, 0.085, 0.075, mats.black, 0, 0.055, 0, 24);
  g.add(hub);
  const label = new THREE.Mesh(new THREE.CircleGeometry(0.072, 32), mats.fanLabel);
  label.rotation.x = -Math.PI / 2;
  label.position.y = 0.095;
  g.add(label);

  g.userData.blades = blades;
  return g;
}

function buildResonantCap() {
  const g = new THREE.Group();

  for (const x of [-0.16, 0.16]) {
    g.add(box(0.25, 0.2, 0.18, mats.filmCapBlue, x, 0.13, 0));
    g.add(box(0.21, 0.012, 0.14, mats.steelDark, x, 0.235, 0));
    for (const px of [-0.07, 0.07]) {
      g.add(box(0.018, 0.055, 0.018, mats.copperDark, x + px, 0.02, 0.06));
    }
  }
  g.add(box(0.55, 0.018, 0.23, mats.pcbSide, 0, 0.02, 0));

  const labelTex = canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(236,245,241,.9)';
    ctx.font = '600 34px Bahnschrift, Arial, sans-serif';
    ctx.fillText('MKP 0.33µF', 22, 70);
    ctx.font = '22px Consolas, monospace';
    ctx.fillStyle = 'rgba(236,245,241,.6)';
    ctx.fillText('1200V DC', 22, 108);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.08), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
  label.position.set(-0.16, 0.135, 0.092);
  g.add(label);

  return g;
}

function buildInductor() {
  const g = new THREE.Group();

  const core = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.043, 8, 40), mats.ferrite);
  core.rotation.x = Math.PI / 2;
  core.position.y = 0.065;
  g.add(core);

  const winding = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.027, 8, 40), mats.copperDark);
  winding.rotation.x = Math.PI / 2;
  winding.position.y = 0.067;
  g.add(winding);

  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    g.add(box(0.05, 0.008, 0.012, mats.copper, Math.cos(a) * 0.145, 0.094, Math.sin(a) * 0.145));
  }

  for (const z of [-0.16, 0.16]) {
    g.add(cyl(0.012, 0.012, 0.12, mats.steel, 0, 0.06, z, 8));
  }

  return g;
}

function buildBridge() {
  const g = new THREE.Group();

  g.add(box(0.24, 0.15, 0.12, mats.black, 0, 0.1, 0));
  g.add(box(0.18, 0.1, 0.01, mats.steel, 0, 0.1, -0.066));
  g.add(box(0.2, 0.02, 0.03, mats.copperDark, 0, 0.18, 0));
  for (let i = 0; i < 4; i += 1) {
    g.add(box(0.018, 0.065, 0.018, mats.steel, -0.075 + i * 0.05, 0.015, 0));
  }
  const t = canvasTexture(512, 180, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(235,245,240,.86)';
    ctx.font = '600 32px Bahnschrift, Arial, sans-serif';
    ctx.fillText('GBU 25A', 22, 65);
    ctx.font = '21px Consolas, monospace';
    ctx.fillStyle = 'rgba(235,245,240,.58)';
    ctx.fillText('800V BRIDGE', 22, 100);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.06), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  label.position.set(0, 0.102, 0.063);
  g.add(label);

  return g;
}

function buildDisplay() {
  const g = new THREE.Group();

  g.add(box(0.42, 0.022, 0.26, mats.pcbSide, 0, 0.01, 0));
  g.add(box(0.29, 0.085, 0.1, mats.displayBody, 0, 0.065, -0.03));

  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.075), mats.displayFace);
  face.rotation.x = -Math.PI / 2;
  face.position.set(0, 0.108, -0.03);
  g.add(face);

  for (let i = 0; i < 4; i += 1) {
    const button = cyl(0.022, 0.022, 0.012, mats.steel, -0.12 + i * 0.08, 0.04, 0.075, 12);
    g.add(button);
    g.add(cyl(0.013, 0.013, 0.015, mats.black, -0.12 + i * 0.08, 0.05, 0.075, 10));
  }
  g.add(box(0.11, 0.03, 0.055, mats.greenPlastic, 0.13, 0.03, 0.07));

  return g;
}

function buildSensor() {
  const g = new THREE.Group();

  const bead = cyl(0.034, 0.034, 0.075, mats.mica, 0, 0.02, 0, 16);
  g.add(bead);
  g.add(cyl(0.02, 0.02, 0.018, mats.steel, 0, 0.065, 0, 12));
  const wireCurve = wire([
    [0, 0.06, 0.0],
    [0.08, 0.16, 0.02],
    [0.17, 0.22, 0.03],
    [0.24, 0.16, 0.0],
  ], 0.007, mats.blackSoft, 26);
  g.add(wireCurve);

  const fuse = cyl(0.025, 0.025, 0.11, mats.steel, -0.16, 0.055, 0.02, 14);
  fuse.rotation.z = Math.PI / 2;
  g.add(fuse);
  g.add(box(0.12, 0.008, 0.018, mats.redPan, -0.16, 0.11, 0.02));

  return g;
}

function buildEmi() {
  const g = new THREE.Group();

  g.add(box(0.5, 0.025, 0.3, mats.pcbSide, 0, 0.01, 0));
  g.add(box(0.18, 0.12, 0.1, mats.yellowTape, -0.12, 0.08, 0.03));
  g.add(box(0.17, 0.1, 0.09, mats.blueCap, 0.13, 0.07, -0.02));

  for (const x of [-0.12, 0.13]) {
    const choke = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 6, 28), mats.copperDark);
    choke.rotation.x = Math.PI / 2;
    choke.position.set(x, 0.06, -0.08);
    g.add(choke);
  }

  g.add(box(0.17, 0.12, 0.14, mats.greenPlastic, 0.02, 0.08, 0.13));
  for (let i = 0; i < 3; i += 1) {
    g.add(cyl(0.015, 0.015, 0.13, mats.steel, -0.06 + i * 0.06, 0.16, 0.13, 10));
  }

  // power cord
  const cord = wire([
    [0.25, 0.055, 0.12],
    [0.58, 0.035, 0.2],
    [0.92, 0.035, 0.42],
    [1.18, 0.035, 0.66],
  ], 0.022, mats.rubber, 40);
  g.add(cord);
  const plug = box(0.11, 0.07, 0.16, mats.blackSoft, 1.23, 0.035, 0.68);
  g.add(plug);

  return g;
}

function buildEddyProbe() {
  const g = new THREE.Group();

  g.add(box(0.26, 0.025, 0.22, mats.steelDark, 0, 0.012, 0));
  g.add(cyl(0.025, 0.028, 0.32, mats.steel, 0, 0.18, -0.07, 14));

  const arm = box(0.3, 0.018, 0.035, mats.steelDark, 0.12, 0.34, -0.07);
  g.add(arm);
  const head = cyl(0.07, 0.075, 0.1, mats.blackSoft, 0.25, 0.31, -0.07, 24);
  g.add(head);
  const probeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 32), mats.copper);
  probeCoil.rotation.x = Math.PI / 2;
  probeCoil.position.set(0.25, 0.27, -0.07);
  g.add(probeCoil);
  const tip = new THREE.Mesh(new THREE.CircleGeometry(0.055, 28), mats.steel);
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0.25, 0.258, -0.07);
  g.add(tip);

  // target plate
  const target = cyl(0.11, 0.11, 0.018, mats.steel, 0.25, 0.095, -0.07, 28);
  g.add(target);
  const targetRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.008, 6, 36), mats.copperDark);
  targetRing.rotation.x = Math.PI / 2;
  targetRing.position.set(0.25, 0.106, -0.07);
  g.add(targetRing);

  const fieldGroup = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065 + i * 0.025, 0.0035, 4, 32), probeFieldMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.25, 0.22 - i * 0.03, -0.07);
    fieldGroup.add(ring);
  }
  const eddyGroup = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024 + i * 0.018, 0.0035, 4, 28), eddyMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.25, 0.11, -0.07);
    eddyGroup.add(ring);
  }
  g.add(fieldGroup);
  g.add(eddyGroup);

  g.userData.probeField = fieldGroup;
  g.userData.probeEddy = eddyGroup;

  return g;
}

/* --------------------------------------------------------------------------
   Field and charge-flow effects (built after part references exist)
   -------------------------------------------------------------------------- */

function buildCoilField() {
  const group = new THREE.Group();
  // A planar spiral coil produces a poloidal field: it leaves the coil near
  // the centre, arcs over the outside and returns below the winding. Four
  // vertical sections make that direction readable around the pot.
  const radialPoints = [
    [0.035, 0.02],
    [0.06, 0.3],
    [0.2, 0.48],
    [0.5, 0.54],
    [0.76, 0.36],
    [0.86, 0.06],
    [0.72, -0.16],
    [0.4, -0.22],
    [0.12, -0.13],
  ];
  const points = radialPoints.map(([r, y]) => new THREE.Vector3(r, y, 0));

  // Central B vector: the flux is normal to the coil plane and passes through
  // the pot bottom before returning through the outer field loops.
  const axis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.34, 6),
    fieldAxisMaterial
  );
  axis.position.y = 0.23;
  group.add(axis);
  addDirectionCone(
    group,
    new THREE.Vector3(0, 0.43, 0),
    new THREE.Vector3(0, 1, 0),
    fieldAxisMaterial,
    0.062,
    0.18
  );
  group.userData.axisMaterial = fieldAxisMaterial;

  for (let i = 0; i < 4; i += 1) {
    const material = i % 2 ? fieldSoftMaterial : fieldMaterial;
    const loop = new THREE.Group();
    loop.rotation.y = (i / 4) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 96, 0.0045, 4, true),
      material
    );
    loop.add(tube);
    addDirectionCone(
      loop,
      curve.getPointAt(0.52),
      curve.getTangentAt(0.52),
      material,
      0.045,
      0.15
    );
    group.add(loop);
  }
  group.visible = false;
  return group;
}

function buildEddySensorField() {
  const group = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1 + i * 0.06, 0.0045, 4, 48), probeFieldMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25 - i * 0.04;
    group.add(ring);
  }
  group.visible = false;
  return group;
}

function buildFlowParticles(points, material, count, speed, size = 0.016) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geometry = new THREE.SphereGeometry(size, 7, 7);
  const meshes = [];
  for (let i = 0; i < count; i += 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.offset = i / count;
    mesh.userData.speed = speed;
    meshes.push(mesh);
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(curve.getPoints(80)),
    new THREE.LineBasicMaterial({
      color: material.color,
      transparent: true,
      opacity: 0.18,
      depthTest: false,
      depthWrite: false,
    })
  );
  line.renderOrder = 25;
  for (const mesh of meshes) mesh.renderOrder = 26;
  return { curve, meshes, line };
}

/* --------------------------------------------------------------------------
   Part data
   -------------------------------------------------------------------------- */

const PART_DEFS = [
  {
    id: 'chassis',
    code: 'ST-01',
    name: '阻燃底壳',
    en: 'FLAME-RETARDANT CHASSIS',
    category: 'structure',
    material: 'PP + GF30',
    mass: '1.10 KG',
    build: buildChassis,
    position: [0, 0, 0],
    anchor: [0, 0.18, 0],
    explode: [0, -0.14, 0],
    metrics: [['外形', '340×240', 'MM'], ['材料', 'PP+GF', '30%'], ['阻燃', 'V-0', 'UL94'], ['质量', '1.10', 'KG']],
    description: '阻燃工程塑料底壳承担整机支撑、绝缘和风道导流，边缘布置散热栅格与加强筋。所有功率器件通过螺钉和卡扣固定在底壳内部，底部脚垫将机身抬离台面。',
  },
  {
    id: 'glass',
    code: 'ST-02',
    name: '黑晶玻璃面板',
    en: 'CERAMIC GLASS COOKTOP',
    category: 'structure',
    material: '微晶玻璃',
    mass: '0.92 KG',
    build: buildGlass,
    position: [0, 0.615, 0],
    anchor: [0, 0.025, 0],
    explode: [0, 1.32, -1.65],
    metrics: [['尺寸', '340×240', 'MM'], ['厚度', '4.0', 'MM'], ['耐温', '700', '°C'], ['透红外', '>80', '%']],
    description: '黑晶微晶玻璃既是承托锅具的台面，也是电磁炉的外观界面。它对可见光呈深色、对红外辐射保持较高透过率，下方丝印层标出加热区、触控键与功率档位。',
  },
  {
    id: 'pot',
    code: 'LD-03',
    name: '锅具负载',
    en: 'COOKWARE LOAD',
    category: 'load',
    material: '430 不锈钢 / 铸铁',
    mass: '1.80 KG',
    build: buildPot,
    position: [0.72, 0.66, -0.12],
    anchor: [0, 0.21, 0],
    explode: [0, 2.05, -1.65],
    metrics: [['直径', '200', 'MM'], ['锅底', '430', 'SS'], ['负载', '1.80', 'KG'], ['适配', 'IH', '2000W']],
    description: '铁磁性锅底是电磁炉真正的“发热体”。线圈产生的交变磁场穿过锅底，在锅底感应出涡流，焦耳热直接在锅底产生，玻璃面板本身并不发热。没有合适铁磁锅底时，线圈电感变化不足，系统会拒绝启动。',
  },
  {
    id: 'coil',
    code: 'PW-04',
    name: '感应加热线圈',
    en: 'INDUCTION COIL',
    category: 'power',
    material: '利兹铜线',
    mass: '0.34 KG',
    build: buildCoil,
    position: [0.72, 0.45, -0.12],
    anchor: [0, 0.025, 0],
    explode: [0.32, 0.68, 0.08],
    metrics: [['线圈直径', '180', 'MM'], ['匝数', '15', 'TURN'], ['电感', '110', 'µH'], ['线材', 'Litz', 'CU']],
    description: '扁平螺旋线圈通入 20–40 kHz 高频电流，产生穿过锅底的交变磁场，并在锅底感应出涡流；涡流方向与线圈电流相反（楞次定律）。多股利兹线并联降低高频集肤效应与邻近效应损耗；线圈本身只承担励磁，真正升温的是上方锅底。',
  },
  {
    id: 'coilBase',
    code: 'TH-05',
    name: '磁条 / 云母隔热组件',
    en: 'FERRITE + MICA STACK',
    category: 'thermal',
    material: '铁氧体 / 云母',
    mass: '0.28 KG',
    build: buildCoilBase,
    position: [0.72, 0.355, -0.12],
    anchor: [0, 0.035, 0],
    explode: [-0.35, 0.28, -0.35],
    metrics: [['磁条', '6', 'PCS'], ['云母厚', '0.8', 'MM'], ['耐温', '500', '°C'], ['气隙', '2.0', 'MM']],
    description: '六根铁氧体磁条把磁场向上引导并减少向底壳泄漏；云母片在高温线圈与塑料底壳之间提供隔热和电气绝缘。磁条与线圈的相对位置决定了磁场分布和耦合效率。',
  },
  {
    id: 'pcb',
    code: 'PW-06',
    name: '主控功率板',
    en: 'MAIN POWER BOARD',
    category: 'power',
    material: 'FR-4 / 2 oz Cu',
    mass: '0.46 KG',
    build: buildPcb,
    position: [-0.82, 0.18, 0.08],
    anchor: [0, 0.035, 0],
    explode: [-0.95, 0.32, 0.28],
    metrics: [['板材', 'FR-4', '1.6mm'], ['功率', '2200', 'W'], ['控制', 'MCU', '32-bit'], ['保护', 'OVP/OCP', 'YES']],
    description: '主控板承载整流、滤波、谐振、驱动和控制电路。市电经 EMI 滤波与整流桥变成直流母线，再由 IGBT 逆变为高频交流，驱动感应线圈与谐振电容工作。',
  },
  {
    id: 'igbt',
    code: 'PW-07',
    name: 'IGBT 功率模块',
    en: 'IGBT POWER SWITCH',
    category: 'power',
    material: '硅 / 铜基板',
    mass: '0.06 KG',
    build: buildIgbt,
    position: [-0.3, 0.37, -0.57],
    anchor: [0, 0.08, 0],
    explode: [-0.8, 0.58, -0.5],
    metrics: [['耐压', '1200', 'V'], ['电流', '25', 'A'], ['开关', '20–40', 'kHz'], ['封装', 'TO-247', '4PIN']],
    description: 'IGBT 是电磁炉的功率开关，把直流母线斩波成高频方波，激励 LC 谐振回路。它承受高电压与大电流，开通关断损耗会转化为热量，因此必须紧贴铝散热器。',
  },
  {
    id: 'heatsink',
    code: 'TH-08',
    name: '铝制散热器',
    en: 'ALUMINUM HEATSINK',
    category: 'thermal',
    material: '6063 铝合金',
    mass: '0.22 KG',
    build: buildHeatsink,
    position: [-0.3, 0.34, -0.73],
    anchor: [0, 0.15, 0],
    explode: [-1.2, 0.72, -0.62],
    metrics: [['材质', '6063', 'AL'], ['热阻', '0.8', '°C/W'], ['鳍片', '10', 'PCS'], ['质量', '0.22', 'KG']],
    description: '铝挤压散热器把 IGBT 与整流桥的损耗导出。鳍片增大与空气的换热面积，风扇横向吹过鳍片间隙，把热量带出机壳，形成强制风冷回路。',
  },
  {
    id: 'fan',
    code: 'TH-09',
    name: '冷却风扇',
    en: 'COOLING FAN',
    category: 'thermal',
    material: 'PBT / 含油轴承',
    mass: '0.11 KG',
    build: buildFan,
    position: [-0.82, 0.43, -0.57],
    anchor: [0, 0.04, 0],
    explode: [-1.45, 0.55, -0.25],
    metrics: [['电压', '12', 'V DC'], ['电流', '0.18', 'A'], ['转速', '2400', 'RPM'], ['风量', '18', 'CFM']],
    description: '风扇为功率器件提供强制对流冷却。加热时转速随功率上升，停机后还要继续运行一段时间，把 IGBT 与线圈的余热排走，避免热积累触发保护。',
  },
  {
    id: 'resonantCap',
    code: 'PW-10',
    name: '谐振电容组',
    en: 'RESONANT CAPACITOR BANK',
    category: 'power',
    material: 'MKP 金属化膜',
    mass: '0.08 KG',
    build: buildResonantCap,
    position: [-0.2, 0.34, 0.16],
    anchor: [0, 0.09, 0],
    explode: [-1.35, 0.5, 0.25],
    metrics: [['容量', '0.33', 'µF'], ['耐压', '1200', 'V'], ['介质', 'MKP', 'PP'], ['数量', '2', 'PCS']],
    description: '谐振电容与感应线圈组成 LC 谐振网络，决定工作频率与波形。MKP 电容具有低损耗、高耐压和自愈特性，需要承受高频纹波与反向电压。',
  },
  {
    id: 'inductor',
    code: 'PW-11',
    name: '滤波电感 / 扼流圈',
    en: 'FILTER INDUCTOR',
    category: 'power',
    material: '铁硅铝磁粉芯',
    mass: '0.12 KG',
    build: buildInductor,
    position: [-0.06, 0.36, 0.55],
    anchor: [0, 0.08, 0],
    explode: [-1.0, 0.6, 0.72],
    metrics: [['电感', '2.0', 'mH'], ['电流', '10', 'A'], ['磁芯', 'FeSi', 'POWDER'], ['作用', 'EMI', 'FILTER']],
    description: '滤波电感与电容共同抑制高频开关噪声，平滑母线电流。环形磁粉芯具有分布式气隙，能在大直流偏置下保持电感量，减少饱和风险。',
  },
  {
    id: 'bridge',
    code: 'PW-12',
    name: '整流桥',
    en: 'BRIDGE RECTIFIER',
    category: 'power',
    material: '硅 / 铜引脚',
    mass: '0.04 KG',
    build: buildBridge,
    position: [-0.95, 0.33, -0.36],
    anchor: [0, 0.07, 0],
    explode: [-1.25, 0.5, -0.48],
    metrics: [['耐压', '800', 'V'], ['电流', '25', 'A'], ['整流', 'FULL', 'BRIDGE'], ['封装', 'GBU', '4PIN']],
    description: '整流桥把 220 V 交流市电变成脉动直流，再经母线电容滤波。它与 IGBT 一样承受浪涌电流与反向恢复应力，通常与散热器共用安装面。',
  },
  {
    id: 'display',
    code: 'CT-13',
    name: '显示触控板',
    en: 'DISPLAY / TOUCH BOARD',
    category: 'control',
    material: 'FR-4 / LED',
    mass: '0.05 KG',
    build: buildDisplay,
    position: [-0.72, 0.235, 0.92],
    anchor: [0, 0.055, 0],
    explode: [-1.0, 0.88, 0.9],
    metrics: [['显示', '4-DIGIT', 'LED'], ['触控', 'CAP', 'TOUCH'], ['接口', 'I²C', '4-WIRE'], ['功能', 'POWER', 'TIMER']],
    description: '显示触控板读取玻璃面板上的电容触摸按键，并把功率、温度和定时状态显示出来。它与主控 MCU 通信，完成人机交互和故障代码提示。',
  },
  {
    id: 'sensor',
    code: 'TH-14',
    name: 'NTC 温度传感器',
    en: 'NTC / THERMAL FUSE',
    category: 'thermal',
    material: 'NTC 陶瓷 / 玻封',
    mass: '0.01 KG',
    build: buildSensor,
    position: [1.3, 0.49, -0.12],
    anchor: [0, 0.05, 0],
    explode: [1.25, 0.55, 0.15],
    metrics: [['类型', 'NTC', '100K'], ['精度', '±1', '°C'], ['熔断', '240', '°C'], ['位置', 'COIL', 'EDGE']],
    description: 'NTC 紧贴线圈或散热器，实时监测温度并把阻值变化送给 MCU。温度超过阈值时降低功率或停机；热熔断器提供最后一道硬件保护，防止干烧和器件过热。',
  },
  {
    id: 'emi',
    code: 'PW-15',
    name: 'EMI 滤波与电源输入',
    en: 'EMI FILTER / AC INPUT',
    category: 'power',
    material: 'X2 膜电容 / 共模电感',
    mass: '0.16 KG',
    build: buildEmi,
    position: [1.28, 0.27, 0.5],
    anchor: [0, 0.1, 0],
    explode: [1.35, 0.4, 0.78],
    metrics: [['输入', '220', 'V AC'], ['滤波', 'X2+CM', 'CHOKE'], ['保险', '10', 'A'], ['接口', 'IEC', 'C14']],
    description: '电源入口的 EMI 滤波器由 X2 电容、共模电感和保险丝组成，抑制开关噪声向电网传导。它同时完成交流输入、接地与电源线固定，是整机电磁兼容的第一道关口。',
  },
  {
    id: 'eddyProbe',
    code: 'CT-16',
    name: '涡流传感模块',
    en: 'EDDY-CURRENT SENSOR',
    category: 'control',
    material: '线圈 / 304 靶材',
    mass: '0.09 KG',
    build: buildEddyProbe,
    position: [1.3, 0.37, 0.88],
    anchor: [0, 0.2, 0],
    explode: [1.6, 0.7, 0.72],
    metrics: [['激励', '1.0', 'MHz'], ['量程', '0.5–5', 'MM'], ['分辨率', '1', 'µm'], ['目标', '304', 'SS']],
    description: '涡流传感器是电磁炉原理的“测量版”：小线圈产生交变磁场，在导电靶材中感应涡流；靶材靠近时反磁场增强，线圈等效电感 L 与阻抗 Z 发生变化。加热利用涡流的焦耳热，传感则读取涡流的反作用。',
  },
];

/* --------------------------------------------------------------------------
   Build the device
   -------------------------------------------------------------------------- */

const parts = [];
const partById = new Map();
const labelLayer = $('#labelLayer');
const pickMeshes = [];

function collectPartMeshes(group, part) {
  const highlightMaterial = new THREE.LineBasicMaterial({
    color: 0x0a8d99,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const lineMeshes = [];
  group.traverse((object) => {
    if (!object.isMesh) return;
    object.userData.partId = part.id;
    object.castShadow = object.material?.transparent ? false : object.castShadow;
    object.receiveShadow = true;
    pickMeshes.push(object);
    if (object.geometry && object.geometry.attributes.position && object.geometry.attributes.position.count > 8) {
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry, 34), highlightMaterial);
      edge.renderOrder = 22;
      edge.visible = false;
      object.add(edge);
      lineMeshes.push(edge);
    }
  });
  part.highlightMaterial = highlightMaterial;
  part.highlightLines = lineMeshes;
}

for (let index = 0; index < PART_DEFS.length; index += 1) {
  const def = PART_DEFS[index];
  const group = def.build();
  group.position.fromArray(def.position);
  group.userData.partId = def.id;
  const part = {
    ...def,
    index: index + 1,
    group,
    base: new THREE.Vector3(...def.position),
    anchorLocal: new THREE.Vector3(...def.anchor),
    explodeVector: new THREE.Vector3(...def.explode),
    categoryMeta: CATEGORY_META[def.category],
    detached: false,
    hidden: false,
    detachProgress: 0,
  };
  collectPartMeshes(group, part);
  partById.set(def.id, part);
  parts.push(part);
  device.add(group);

  // Part-specific dynamic references
  if (def.id === 'coil') {
    const field = buildCoilField();
    group.add(field);
    group.userData.field = field;
  }
  if (def.id === 'pot') {
    const steam = new THREE.Group();
    const steamGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(42 * 3);
    const seeds = [];
    for (let i = 0; i < 42; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 0.65;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.18 + Math.random() * 0.62;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      seeds.push({ angle, radius, speed: 0.1 + Math.random() * 0.22, offset: Math.random() * 1.2 });
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const steamMat = new THREE.PointsMaterial({
      size: 0.27,
      map: steamTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xb8c9ca,
    });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    steamPoints.renderOrder = 5;
    steamPoints.userData.seeds = seeds;
    group.add(steamPoints);
    group.userData.steam = steamPoints;
  }
}

const coilPart = partById.get('coil');
const potPart = partById.get('pot');
const glassPart = partById.get('glass');
const glassMesh = glassPart.group.userData.glassMesh;
const eddyPart = partById.get('eddyProbe');
const fanPart = partById.get('fan');

const coilField = coilPart.group.userData.field;
const coilCurrentGroup = coilPart.group.userData.currentGroup;
const fanBlades = fanPart.group.userData.blades;
const panGlow = potPart.group.userData.panGlow;
const panEddyGroup = potPart.group.userData.eddyGroup;
const panEddyParticles = potPart.group.userData.eddyParticles;
const steamPoints = potPart.group.userData.steam;

// Heat ring under the pan, attached to the glass top
const heatRing = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.012, 8, 80), heatRingMaterial);
heatRing.rotation.x = Math.PI / 2;
heatRing.position.y = 0.035;
glassPart.group.add(heatRing);

// Pan under-light
const panLight = new THREE.PointLight(0xff5b20, 0, 3.4, 2);
panLight.position.set(0, 0.22, 0);
potPart.group.add(panLight);

/* --------------------------------------------------------------------------
   Charge flow paths
   -------------------------------------------------------------------------- */

const currentMaterial = new THREE.MeshBasicMaterial({
  color: 0x007fae,
  transparent: true,
  opacity: 0,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const voltageMaterial = new THREE.MeshBasicMaterial({
  color: 0xd18419,
  transparent: true,
  opacity: 0,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const currentFlow = buildFlowParticles([
  [1.2, 0.47, 0.52],
  [1.04, 0.5, 0.93],
  [0.02, 0.52, 1.04],
  [-0.9, 0.5, 0.88],
  [-1.18, 0.45, 0.42],
  [-0.92, 0.43, -0.08],
  [-0.34, 0.46, -0.14],
  [0.12, 0.5, -0.02],
], currentMaterial, 42, 0.055, 0.022);
const voltageFlow = buildFlowParticles([
  [1.08, 0.52, 0.58],
  [0.96, 0.54, 0.98],
  [0.0, 0.56, 1.1],
  [-0.96, 0.54, 0.94],
  [-1.25, 0.49, 0.48],
  [-0.98, 0.47, -0.03],
  [-0.4, 0.5, -0.09],
  [0.1, 0.54, 0.02],
], voltageMaterial, 30, 0.043, 0.015);

for (const flow of [currentFlow, voltageFlow]) {
  device.add(flow.line);
  for (const mesh of flow.meshes) device.add(mesh);
}

/* --------------------------------------------------------------------------
   DOM wiring / part index
   -------------------------------------------------------------------------- */

const dom = {
  partCount: $('#partCount'),
  filterBar: $('#filterBar'),
  partList: $('#partList'),
  partHint: $('#partHint'),
  reassembleAllBtn: $('#reassembleAllBtn'),
  showAllBtn: $('#showAllBtn'),
  selectionCode: $('#selectionCode'),
  selectionCategory: $('#selectionCategory'),
  selectionName: $('#selectionName'),
  selectionEn: $('#selectionEn'),
  selectionIndex: $('#selectionIndex'),
  specGrid: $('#specGrid'),
  partDescription: $('#partDescription'),
  materialValue: $('#materialValue'),
  massValue: $('#massValue'),
  livePower: $('#livePower'),
  liveFreq: $('#liveFreq'),
  liveCurrent: $('#liveCurrent'),
  livePanTemp: $('#livePanTemp'),
  liveCoilTemp: $('#liveCoilTemp'),
  liveSkin: $('#liveSkin'),
  liveEddy: $('#liveEddy'),
  liveState: $('#liveState'),
  powerBar: $('#powerBar'),
  tempBar: $('#tempBar'),
  processHint: $('#processHint'),
  topPower: $('#topPower'),
  topFreq: $('#topFreq'),
  topTemp: $('#topTemp'),
  projectState: $('#projectState'),
  powerValue: $('#powerValue'),
  powerTarget: $('#powerTarget'),
  explodeValue: $('#explodeValue'),
  explodeLabel: $('#explodeLabel'),
  explodeBtn: $('#explodeBtn'),
  explodeSlider: $('#explodeSlider'),
  heatBtn: $('#heatBtn'),
  heatLabel: $('#heatLabel'),
  powerSlider: $('#powerSlider'),
  autoBtn: $('#autoBtn'),
  snapshotBtn: $('#snapshotBtn'),
  fullscreenBtn: $('#fullscreenBtn'),
  focusBtn: $('#focusBtn'),
  resetBtn: $('#resetBtn'),
  toast: $('#toast'),
};

function createLabel(part) {
  const label = document.createElement('div');
  label.className = 'part-label';
  label.dataset.id = part.id;
  label.style.setProperty('--label-accent', part.categoryMeta.color);
  label.innerHTML = `
    <div class="part-label__stem"></div>
    <div class="part-label__card" role="button" tabindex="0">
      <span class="part-label__index">${pad2(part.index)}</span>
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
  part.labelElement = label;
}

for (const part of parts) createLabel(part);

function rowActionIcons() {
  return {
    detach: `
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M9 9l6 6M15 9l-6 6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
      </svg>
    `,
    eyeOpen: `
      <svg class="eye-open" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M2.5 12s3.4-5.4 9.5-5.4 9.5 5.4 9.5 5.4-3.4 5.4-9.5 5.4S2.5 12 2.5 12Z" stroke="currentColor" stroke-width="1.4"/>
        <circle cx="12" cy="12" r="2.5" stroke="currentColor" stroke-width="1.4"/>
      </svg>
      <svg class="eye-off" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M2.5 12s3.4-5.4 9.5-5.4 9.5 5.4 9.5 5.4-3.4 5.4-9.5 5.4S2.5 12 2.5 12Z" stroke="currentColor" stroke-width="1.4" opacity=".55"/>
        <path d="M4 4l16 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      </svg>
    `,
  };
}

function renderPartList(filter = state.filter) {
  const filtered = filter === 'all' ? parts : parts.filter((part) => part.category === filter);
  dom.partCount.textContent = `${pad2(filtered.length)} MODULES`;
  dom.partList.innerHTML = '';
  const icons = rowActionIcons();

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'part-empty';
    empty.textContent = 'NO MODULES IN THIS GROUP';
    dom.partList.appendChild(empty);
  }

  for (const part of filtered) {
    const row = document.createElement('div');
    row.className = `part-row${part.id === state.selectedId ? ' is-selected' : ''}`;
    row.dataset.id = part.id;
    row.role = 'listitem';
    row.tabIndex = 0;
    row.title = '点击单独拆下 / 装回';
    row.style.setProperty('--cat-color', part.categoryMeta.color);
    row.innerHTML = `
      <span class="part-code">${part.code}</span>
      <span class="part-copy">
        <span class="part-name">${part.name}</span>
        <span class="part-en">${part.en}</span>
      </span>
      <span class="row-tools">
        <button class="row-action row-detach" type="button" title="单独拆下 / 装回" aria-label="单独拆下或装回 ${part.name}">${icons.detach}</button>
        <button class="row-action row-eye" type="button" title="隐藏 / 显示" aria-label="隐藏或显示 ${part.name}">${icons.eyeOpen}</button>
      </span>
    `;
    row.addEventListener('click', () => togglePartDetached(part.id));
    row.addEventListener('keydown', (event) => {
      if (event.target !== row) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        togglePartDetached(part.id);
      }
    });
    const detachBtn = row.querySelector('.row-detach');
    const eyeBtn = row.querySelector('.row-eye');
    detachBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      togglePartDetached(part.id);
    });
    eyeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      togglePartVisibility(part.id);
    });
    dom.partList.appendChild(row);
  }
  updateListStatus();
}

function updatePartSelection() {
  $$('.part-row', dom.partList).forEach((row) => {
    row.classList.toggle('is-selected', row.dataset.id === state.selectedId);
  });
}

function updateListStatus() {
  for (const part of parts) {
    const row = $(`.part-row[data-id="${part.id}"]`, dom.partList);
    if (row) {
      row.classList.toggle('is-selected', part.id === state.selectedId);
      row.classList.toggle('is-detached', part.detached);
      row.classList.toggle('is-hidden', part.hidden);
      const detachBtn = $('.row-detach', row);
      const eyeBtn = $('.row-eye', row);
      if (detachBtn) {
        detachBtn.classList.toggle('is-on', part.detached);
        detachBtn.title = part.detached ? '装回该零件' : '单独拆下该零件';
      }
      if (eyeBtn) {
        eyeBtn.classList.toggle('is-off', part.hidden);
        eyeBtn.title = part.hidden ? '显示该零件' : '隐藏该零件';
      }
    }
  }
  const detachedCount = parts.filter((part) => part.detached).length;
  const hiddenCount = parts.filter((part) => part.hidden).length;
  if (dom.partHint) {
    dom.partHint.textContent = detachedCount || hiddenCount
      ? `${detachedCount} 拆下 · ${hiddenCount} 隐藏`
      : '点击零件行：单独拆装';
  }
  if (dom.reassembleAllBtn) dom.reassembleAllBtn.disabled = detachedCount === 0;
  if (dom.showAllBtn) dom.showAllBtn.disabled = hiddenCount === 0;
}

function togglePartDetached(id) {
  const part = partById.get(id);
  if (!part) return;
  part.detached = !part.detached;
  if (part.detached && part.hidden) {
    part.hidden = false;
    part.group.visible = true;
  }
  selectPart(id, { silent: true });
  updateListStatus();
  showToast(part.detached ? `单独拆下：${part.name}` : `装回：${part.name}`, 1600);
}

function togglePartVisibility(id) {
  const part = partById.get(id);
  if (!part) return;
  part.hidden = !part.hidden;
  part.group.visible = !part.hidden;
  updateListStatus();
  showToast(part.hidden ? `隐藏：${part.name}` : `显示：${part.name}`, 1600);
}

function reassembleAllParts() {
  parts.forEach((part) => {
    part.detached = false;
  });
  updateListStatus();
  showToast('所有单件已装回', 1800);
}

function showAllParts() {
  parts.forEach((part) => {
    part.hidden = false;
    part.group.visible = true;
  });
  updateListStatus();
  showToast('已显示全部零件', 1800);
}

function updateInfo() {
  const part = partById.get(state.selectedId) || parts[0];
  dom.selectionCode.textContent = part.code;
  dom.selectionCategory.textContent = part.categoryMeta.label;
  dom.selectionName.textContent = part.name;
  dom.selectionEn.textContent = part.en;
  dom.selectionIndex.textContent = pad2(part.index);
  dom.specGrid.innerHTML = part.metrics.map(([label, value, unit]) => `
    <div class="spec-cell">
      <span>${label}</span>
      <b>${value}<i>${unit}</i></b>
    </div>
  `).join('');
  dom.partDescription.textContent = part.description;
  dom.materialValue.textContent = part.material;
  dom.massValue.textContent = part.mass;
  updatePartSelection();
}

function selectPart(id, { silent = false } = {}) {
  const part = partById.get(id);
  if (!part) return;
  state.selectedId = id;
  updateInfo();
  if (!silent) {
    showToast(`${part.name} · ${part.en}`, 1600);
  }
}

function showToast(message, duration = 2400) {
  dom.toast.textContent = message;
  dom.toast.classList.add('is-visible');
  clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), duration);
}

/* --------------------------------------------------------------------------
   Process values / UI readouts
   -------------------------------------------------------------------------- */

let lastDisplayKey = '';
let lastUiUpdate = 0;

function updateReadoutUI() {
  const power = Math.round(state.outputPower);
  const freq = state.frequency;
  const hot = state.heat > 0.035;
  const cooling = !state.heatOn && state.heat > 0.045;

  dom.topPower.textContent = String(power);
  dom.topFreq.textContent = freq > 0 ? freq.toFixed(1) : '--';
  dom.topTemp.textContent = String(Math.round(state.coilTemp));
  dom.livePower.textContent = String(power);
  dom.powerBar.style.width = `${clamp(power / 2200, 0, 1) * 100}%`;
  dom.liveFreq.textContent = freq > 0 ? freq.toFixed(1) : '--';
  dom.liveCurrent.textContent = state.coilCurrent.toFixed(1);
  dom.livePanTemp.textContent = String(Math.round(state.panTemp));
  dom.liveCoilTemp.textContent = `${Math.round(state.coilTemp)}°C`;
  dom.tempBar.style.width = `${clamp((state.coilTemp - 22) / 160, 0.03, 1) * 100}%`;
  dom.liveSkin.textContent = state.heat > 0.03 ? (0.22 * Math.sqrt(25 / Math.max(freq, 1))).toFixed(2) : '—';
  dom.liveEddy.textContent = String(Math.round(state.eddyCoupling));
  dom.liveState.classList.toggle('is-hot', hot);
  dom.liveState.querySelector('span').textContent = hot ? 'HEATING' : cooling ? 'COOLING' : 'STANDBY';
  dom.projectState.textContent = hot ? 'INDUCTION ACTIVE' : 'SYSTEM READY';
  dom.processHint.textContent = state.effects.eddy ? (hot ? 'EDDY ACTIVE' : 'SENSOR READY') : 'MUTED';
  dom.powerValue.textContent = `${state.powerSet} W`;
  dom.powerTarget.textContent = `${state.powerSet} W`;

  const key = `${power}|${Math.round(state.coilTemp)}|${state.heatOn}`;
  if (key !== lastDisplayKey) {
    lastDisplayKey = key;
    drawDisplay();
  }
}

function updateExplodeUI() {
  dom.explodeValue.textContent = `${Math.round(state.explodeTarget * 100)}%`;
  dom.explodeSlider.value = String(Math.round(state.explodeTarget * 100));
  dom.explodeLabel.textContent = state.explodeTarget > 0.55 ? '重新装配' : '一键拆解';
  dom.explodeBtn.classList.toggle('is-on', state.explodeTarget > 0.55);
}

function updateHeatUI() {
  dom.heatBtn.classList.toggle('is-on', state.heatOn);
  dom.heatLabel.textContent = state.heatOn ? '停止加热' : '加热演示';
}

function updateEffectUI() {
  $$('.effect-chip').forEach((button) => {
    const key = button.dataset.effect;
    button.classList.toggle('is-on', Boolean(state.effects[key]));
  });
}

function updateViewUI() {
  $$('.view-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === state.view);
  });
  dom.autoBtn.classList.toggle('is-on', state.autoRotate);
}

/* --------------------------------------------------------------------------
   Camera views / controls
   -------------------------------------------------------------------------- */

const VIEWS = {
  hero: { position: new THREE.Vector3(6.2, 5.35, 8.55), target: new THREE.Vector3(0, 0.7, 0) },
  front: { position: new THREE.Vector3(0.01, 4.1, 10.9), target: new THREE.Vector3(0, 0.72, 0) },
  side: { position: new THREE.Vector3(10.9, 4.1, 0.01), target: new THREE.Vector3(0, 0.72, 0) },
  top: { position: new THREE.Vector3(0.01, 10.8, 1.9), target: new THREE.Vector3(0, 0.58, 0) },
};

function setView(name) {
  const view = VIEWS[name] || VIEWS.hero;
  camera.position.copy(view.position);
  controls.target.copy(view.target);
  controls.update();
  state.view = name;
  setAutoRotate(false);
  updateViewUI();
}

function setAutoRotate(enabled) {
  state.autoRotate = enabled;
  controls.autoRotate = enabled;
  updateViewUI();
}

function focusSelected() {
  const part = partById.get(state.selectedId);
  if (!part) return;
  device.updateMatrixWorld(true);
  const point = part.group.localToWorld(part.anchorLocal.clone());
  const direction = new THREE.Vector3(2.9, 2.05, 3.15).normalize();
  controls.target.copy(point);
  camera.position.copy(point.clone().addScaledVector(direction, 4.4));
  controls.update();
  setAutoRotate(false);
  showToast(`聚焦：${part.name}`, 1600);
}

function resetAll() {
  state.explodeTarget = 0;
  state.explode = 0;
  state.heatOn = false;
  parts.forEach((part) => {
    part.detached = false;
    part.hidden = false;
    part.detachProgress = 0;
    part.group.visible = true;
  });
  setView('hero');
  setAutoRotate(true);
  updateExplodeUI();
  updateHeatUI();
  updateEffectUI();
  updateListStatus();
  selectPart('coil', { silent: true });
  showToast('全景复位 · 装配视图', 1800);
}

function takeSnapshot() {
  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `INDUCTA-${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
  showToast('3D 快照已生成', 1800);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }
}

/* --------------------------------------------------------------------------
   Control events
   -------------------------------------------------------------------------- */

dom.filterBar.addEventListener('click', (event) => {
  const button = event.target.closest('.filter');
  if (!button) return;
  state.filter = button.dataset.filter;
  $$('.filter', dom.filterBar).forEach((item) => item.classList.toggle('is-active', item === button));
  renderPartList();
});

dom.explodeSlider.addEventListener('input', () => {
  state.explodeTarget = clamp(Number(dom.explodeSlider.value) / 100, 0, 1);
  updateExplodeUI();
});

dom.explodeBtn.addEventListener('click', () => {
  state.explodeTarget = state.explodeTarget > 0.55 ? 0 : 1;
  if (state.explodeTarget === 0) {
    parts.forEach((part) => { part.detached = false; });
  }
  updateExplodeUI();
  updateListStatus();
  showToast(state.explodeTarget > 0.55 ? '拆解序列展开' : '重新装配', 1600);
});

dom.heatBtn.addEventListener('click', () => {
  state.heatOn = !state.heatOn;
  if (state.heatOn && state.powerSet < 200) state.powerSet = 1800;
  updateHeatUI();
  updateReadoutUI();
  showToast(state.heatOn ? '感应加热启动 · 锅底涡流升温' : '停止加热 · 余热冷却', 2200);
});

dom.powerSlider.addEventListener('input', () => {
  state.powerSet = Number(dom.powerSlider.value);
  dom.powerValue.textContent = `${state.powerSet} W`;
  dom.powerTarget.textContent = `${state.powerSet} W`;
});

dom.effectChips = $$('.effect-chip');
dom.effectChips.forEach((button) => {
  button.addEventListener('click', () => {
    const key = button.dataset.effect;
    state.effects[key] = !state.effects[key];
    updateEffectUI();
    showToast(`${button.textContent.trim()} ${state.effects[key] ? '显示' : '隐藏'}`, 1200);
  });
});

dom.viewBtns = $$('.view-btn');
dom.viewBtns.forEach((button) => {
  button.addEventListener('click', () => setView(button.dataset.view));
});

dom.autoBtn.addEventListener('click', () => setAutoRotate(!state.autoRotate));
dom.snapshotBtn.addEventListener('click', takeSnapshot);
dom.fullscreenBtn.addEventListener('click', toggleFullscreen);
dom.focusBtn.addEventListener('click', focusSelected);
dom.resetBtn.addEventListener('click', resetAll);
dom.reassembleAllBtn.addEventListener('click', reassembleAllParts);
dom.showAllBtn.addEventListener('click', showAllParts);

window.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea, button')) return;
  if (event.code === 'Space' || event.key.toLowerCase() === 'e') {
    event.preventDefault();
    state.explodeTarget = state.explodeTarget > 0.55 ? 0 : 1;
    if (state.explodeTarget === 0) {
      parts.forEach((part) => { part.detached = false; });
    }
    updateExplodeUI();
    updateListStatus();
  } else if (event.key.toLowerCase() === 'h') {
    state.heatOn = !state.heatOn;
    updateHeatUI();
  } else if (event.key.toLowerCase() === 'r') {
    resetAll();
  } else if (event.key.toLowerCase() === 'a') {
    setAutoRotate(!state.autoRotate);
  } else if (event.key.toLowerCase() === 'f') {
    focusSelected();
  }
});

/* --------------------------------------------------------------------------
   Three.js orbit picking
   -------------------------------------------------------------------------- */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDown = null;

function updatePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  state.mouseOnCanvas = true;
}

function pickPart() {
  if (!state.mouseOnCanvas) return null;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickMeshes, false);
  for (const hit of hits) {
    let object = hit.object;
    while (object && !object.userData.partId) object = object.parent;
    const id = object?.userData.partId;
    if (id) {
      const part = partById.get(id);
      if (!part || part.hidden) continue;
      return id;
    }
  }
  return null;
}

renderer.domElement.addEventListener('pointermove', (event) => {
  updatePointer(event);
  if (pointerDown?.dragging) return;
  const id = pickPart();
  state.hoveredId = id;
  renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
});

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointerDown = { x: event.clientX, y: event.clientY, dragging: false };
  updatePointer(event);
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!pointerDown) return;
  if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) {
    pointerDown.dragging = true;
  }
});

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  const wasDragging = pointerDown.dragging;
  pointerDown = null;
  if (wasDragging) return;
  updatePointer(event);
  const id = pickPart();
  if (id) togglePartDetached(id);
});

renderer.domElement.addEventListener('pointerleave', () => {
  state.mouseOnCanvas = false;
  state.hoveredId = null;
  renderer.domElement.style.cursor = 'grab';
});

/* --------------------------------------------------------------------------
   Highlight
   -------------------------------------------------------------------------- */

function updateHighlight(time) {
  const pulse = 0.75 + Math.sin(time * 4.4) * 0.25;
  for (const part of parts) {
    const selected = part.id === state.selectedId && !part.hidden;
    const detached = part.detached && !part.hidden;
    const hovered = part.id === state.hoveredId && !part.hidden;
    // The default selected card is informational; only a detached or hovered
    // part gets an outline overlay. This prevents the coil wireframe from
    // glowing through the pan in the assembled or exploded teaching view.
    const active = detached || hovered;
    const material = part.highlightMaterial;
    material.opacity = active ? (selected ? 0.78 : detached ? 0.5 : 0.34) * pulse : 0;
    material.color.set(selected ? 0x0e9da9 : detached ? 0xb56a2f : 0x6a9aa0);
    for (const line of part.highlightLines) line.visible = active;
  }
}

/* --------------------------------------------------------------------------
   Explosion / labels
   -------------------------------------------------------------------------- */

function updateParts(dt) {
  state.explode = damp(state.explode, state.explodeTarget, 4.8, dt);

  const exploded = state.explode;
  for (const part of parts) {
    part.detachProgress = damp(part.detachProgress, part.detached ? 1 : 0, 7.0, dt);
    const target = part.base.clone().addScaledVector(part.explodeVector, exploded);
    if (part.detachProgress > 0.001) {
      const direction = part.explodeVector.lengthSq() > 0.0001
        ? part.explodeVector.clone().normalize()
        : new THREE.Vector3(0, 1, 0);
      if (part.id === 'chassis') {
        direction.set(0.75, 0.32, 0.9).normalize();
      }
      target.addScaledVector(direction, part.detachProgress * 0.8);
      target.y += part.detachProgress * 0.12;
    }
    part.group.position.lerp(target, 1 - Math.exp(-9 * dt));
    part.group.visible = !part.hidden;
  }
}

const labelWorld = new THREE.Vector3();
const labelProjected = new THREE.Vector3();
const labelPlaced = [];

function updateLabels() {
  device.updateMatrixWorld(true);
  const width = window.innerWidth;
  const height = window.innerHeight;
  const topLimit = 92;
  const bottomLimit = height - (height < 780 ? 206 : 176);
  const sorted = [...parts].sort((a, b) => {
    if (a.id === state.selectedId) return -1;
    if (b.id === state.selectedId) return 1;
    return a.index - b.index;
  });
  labelPlaced.length = 0;

  for (const part of sorted) {
    const label = part.labelElement;
    if (!label) continue;

    const selected = part.id === state.selectedId;
    const detached = part.detached;
    const reveal = Math.max(
      smoothstep(0.01, 0.16, state.explode),
      detached ? 1 : 0
    );
    const compactLabels = width < 1120;
    const shouldShow = (state.explode > 0.028 || detached) && !part.hidden && (!compactLabels || selected || detached);

    part.group.localToWorld(labelWorld.copy(part.anchorLocal));
    labelProjected.copy(labelWorld).project(camera);
    const inFront = labelProjected.z > -1 && labelProjected.z < 1;
    const sx = (labelProjected.x * 0.5 + 0.5) * width;
    const sy = (-labelProjected.y * 0.5 + 0.5) * height;

    if (!shouldShow || !inFront || sx < -90 || sx > width + 90 || sy < -50 || sy > height + 50) {
      label.style.opacity = '0';
      label.classList.remove('is-visible');
      continue;
    }

    const cardWidth = Math.max(92, Math.min(176, 30 + part.name.length * 9.4));
    const cardHeight = 28;
    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    let flipped = sy - 52 < topLimit;
    let lift = 0;
    let drop = 0;
    let rect;

    if (flipped) {
      drop = Math.max(0, topLimit - (sy + 18));
      rect = { left: sx - cardWidth / 2, right: sx + cardWidth / 2, top: sy + 18 + drop, bottom: sy + 18 + drop + cardHeight };
      while (labelPlaced.some((item) => overlaps(rect, item)) && drop < 190) {
        drop += 27;
        rect.top += 27;
        rect.bottom += 27;
      }
    } else {
      rect = {
        left: sx - cardWidth / 2,
        right: sx + cardWidth / 2,
        top: sy - 52,
        bottom: sy - 24,
      };
      while (labelPlaced.some((item) => overlaps(rect, item)) && lift < 190) {
        lift += 27;
        rect.top -= 27;
        rect.bottom -= 27;
      }
      if (rect.bottom > bottomLimit) {
        const push = rect.bottom - bottomLimit;
        lift += push;
        rect.top -= push;
        rect.bottom -= push;
      }
      if (rect.top < topLimit) {
        flipped = true;
        drop = topLimit - (sy + 18);
        rect = { left: rect.left, right: rect.right, top: sy + 18 + drop, bottom: sy + 18 + drop + cardHeight };
        while (labelPlaced.some((item) => overlaps(rect, item)) && drop < 190) {
          drop += 27;
          rect.top += 27;
          rect.bottom += 27;
        }
      }
    }

    labelPlaced.push(rect);
    label.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    label.style.setProperty('--lift', `${lift}px`);
    label.style.setProperty('--drop', `${drop}px`);
    label.style.opacity = String(reveal * (selected ? 1 : 0.86));
    label.classList.toggle('is-visible', reveal > 0.025);
    label.classList.toggle('is-selected', selected);
    label.classList.toggle('is-flipped', flipped);
    label.style.zIndex = selected ? '6' : '2';
  }
}

/* --------------------------------------------------------------------------
   Thermal / electromagnetic effects
   -------------------------------------------------------------------------- */

function updateEffects(time, dt) {
  const ratio = clamp(state.powerSet / 2200, 0, 1);
  const targetHeat = state.heatOn ? 1 : 0;
  state.heat = damp(state.heat, targetHeat, state.heatOn ? 1.55 : 0.34, dt);
  const heat = state.heat;
  const active = heat > 0.02;

  state.outputPower = state.heatOn ? heat * state.powerSet : 0;
  state.frequency = state.heatOn && active ? 22 + ratio * 8 : 0;
  state.coilCurrent = state.heatOn ? heat * ratio * 10.8 : 0;
  state.coilTemp = damp(state.coilTemp, 26 + heat * ratio * 108, state.heatOn ? 0.52 : 0.16, dt);
  state.panTemp = damp(state.panTemp, 24 + heat * ratio * 218, state.heatOn ? 0.36 : 0.13, dt);
  state.eddyCoupling = state.effects.eddy
    ? clamp(31 + 7 * Math.sin(time * 2.1) + heat * ratio * 36, 0, 100)
    : 0;

  // In heating mode the top becomes a cutaway view so the charge flow and
  // coil field remain legible; when idle it returns to a glossy black glass.
  const glassTarget = state.explode > 0.12 ? 0.06 : (state.heatOn || state.heat > 0.04) ? 0.34 : 0.82;
  mats.glass.opacity = damp(mats.glass.opacity, glassTarget, 2.4, dt);
  mats.glassEdge.opacity = state.explode > 0.12 ? 0.9 : 0.38;
  if (mats.cooktopMarkings) {
    mats.cooktopMarkings.opacity = state.explode > 0.12 ? 0.72 : 0.94;
  }
  // In the exploded diagram the solid pane becomes a glass ghost, leaving
  // only its printed markings and edge outline so the lower layers stay clear.
  glassMesh.visible = state.explode < 0.12;

  const coilHeat = clamp(heat * ratio, 0, 1);
  coilMaterial.color.copy(coilBaseColor).lerp(coilHotColor, coilHeat * 0.9);
  coilMaterial.emissive.set(0xff5b1f);
  coilMaterial.emissiveIntensity = coilHeat * 0.5;

  // Fan speed
  fanBlades.rotation.y += dt * (0.25 + heat * 22);

  // Magnetic field around the coil
  const fieldOn = state.effects.field && active;
  coilField.visible = fieldOn;
  fieldMaterial.opacity = fieldOn ? 0.7 * heat : 0;
  fieldSoftMaterial.opacity = fieldOn ? 0.42 * heat : 0;
  if (coilField.userData.axisMaterial) {
    coilField.userData.axisMaterial.opacity = fieldOn ? 0.9 * heat : 0;
  }
  if (fieldOn) {
    const pulse = 1 + Math.sin(time * 2.4) * 0.022 * heat;
    coilField.rotation.y += dt * 0.06;
    coilField.children.forEach((child, index) => {
      child.scale.setScalar(pulse + Math.sin(time * 2.1 + index) * 0.008 * heat);
    });
  }

  // Coil current direction is shown on the outer turn; the field is generated
  // by this current and the eddy current is its induced, opposing response.
  const coilCurrentOn = state.effects.current && active;
  coilCurrentGroup.visible = coilCurrentOn;
  coilCurrentMaterial.opacity = coilCurrentOn ? 0.82 + Math.sin(time * 4) * 0.12 : 0;

  // Eddy currents in the pan (horizontal loops on the pot bottom)
  const panOn = state.effects.eddy && active;
  panEddyGroup.visible = panOn;
  eddyMaterial.opacity = state.effects.eddy
    ? Math.max(panOn ? heat * 0.82 : 0.23, 0.23)
    : 0;
  if (panOn) {
    panEddyParticles.forEach((dot) => {
      // Increasing angle is clockwise in this top view; opposite to the coil.
      const a = time * 1.8 + dot.userData.phase * Math.PI * 2;
      const r = dot.userData.radius;
      dot.position.set(Math.cos(a) * r, 0.017, Math.sin(a) * r);
    });
  }

  // Pan glow / warm glass ring / point light
  panGlowMaterial.opacity = clamp(heat * ratio * 0.7, 0, 1);
  heatRingMaterial.opacity = clamp(heat * ratio * 0.6, 0, 1);
  panLight.intensity = heat * ratio * 1.8;

  // Steam above the pan
  const steamOn = heat > 0.12 && state.panTemp > 55;
  steamPoints.visible = steamOn;
  steamPoints.material.opacity = steamOn
    ? smoothstep(55, 135, state.panTemp) * 0.58
    : 0;
  if (steamOn) {
    const pos = steamPoints.geometry.attributes.position.array;
    const seeds = steamPoints.userData.seeds || [];
    for (let i = 0; i < seeds.length; i += 1) {
      const seed = seeds[i];
      const t = (time * seed.speed + seed.offset) % 1;
      const radius = seed.radius * (0.72 + t * 0.5);
      const angle = seed.angle + t * 0.35;
      pos[i * 3] = Math.cos(angle) * radius;
      pos[i * 3 + 1] = 0.18 + t * 0.6;
      pos[i * 3 + 2] = Math.sin(angle) * radius;
    }
    steamPoints.geometry.attributes.position.needsUpdate = true;
  }

  // Eddy-current probe field
  const probeField = eddyPart.group.userData.probeField;
  const probeEddy = eddyPart.group.userData.probeEddy;
  const probeOn = state.effects.eddy;
  if (probeField) {
    probeField.visible = probeOn;
    probeFieldMaterial.opacity = probeOn ? 0.48 + Math.sin(time * 3.2) * 0.08 : 0;
    probeField.children.forEach((ring, index) => {
      const pulse = 1 + Math.sin(time * 3 + index * 0.8) * 0.06;
      ring.scale.setScalar(pulse);
    });
  }
  if (probeEddy) {
    probeEddy.visible = probeOn;
    probeEddy.rotation.y += dt * 1.1;
  }

  // Charge flow particles
  const flowOn = active && state.explode < 0.2;
  const currentOn = flowOn && state.effects.current;
  const voltageOn = flowOn && state.effects.voltage;
  currentMaterial.opacity = currentOn ? 0.9 : 0;
  voltageMaterial.opacity = voltageOn ? 0.9 : 0;
  currentFlow.line.visible = currentOn;
  voltageFlow.line.visible = voltageOn;
  currentFlow.line.material.opacity = currentOn ? 0.38 : 0;
  voltageFlow.line.material.opacity = voltageOn ? 0.3 : 0;

  for (const [flow, enabled] of [[currentFlow, currentOn], [voltageFlow, voltageOn]]) {
    flow.meshes.forEach((mesh) => {
      mesh.visible = enabled;
      if (!enabled) return;
      const t = (time * mesh.userData.speed + mesh.userData.offset) % 1;
      mesh.position.copy(flow.curve.getPointAt(t));
      const pulse = 0.7 + 0.3 * Math.sin(time * 5 + mesh.userData.offset * 10);
      mesh.scale.setScalar(pulse);
    });
  }

  updateHighlight(time);
}

/* --------------------------------------------------------------------------
   Viewport / responsive
   -------------------------------------------------------------------------- */

let lastCameraZoom = -1;

function baseCameraZoom() {
  if (window.innerWidth < 780) return 0.66;
  if (window.innerWidth < 980) return 0.72;
  if (window.innerWidth < 1180) return 0.82;
  return 1.0;
}

function handleResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  const zoom = baseCameraZoom() * (1 - state.explode * 0.055);
  if (Math.abs(zoom - lastCameraZoom) > 0.002) {
    camera.zoom = zoom;
    lastCameraZoom = zoom;
  }
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
}

window.addEventListener('resize', handleResize);

/* --------------------------------------------------------------------------
   Init / query state
   -------------------------------------------------------------------------- */

function applyQueryState() {
  if (query.get('auto') === '0') setAutoRotate(false);
  if (query.get('view') && VIEWS[query.get('view')]) setView(query.get('view'));
  if (query.has('explode')) {
    const value = clamp(Number(query.get('explode')) || 0, 0, 1);
    state.explodeTarget = value;
    state.explode = value;
    updateExplodeUI();
  }
  if (query.has('power')) {
    state.powerSet = clamp(Number(query.get('power')) || 1800, 200, 2200);
    dom.powerSlider.value = String(state.powerSet);
  }
  if (query.get('heat') === '1') {
    state.heatOn = true;
    state.heat = 1;
    state.coilTemp = 98;
    state.panTemp = 142;
    updateHeatUI();
  }
  if (query.has('select')) {
    const id = query.get('select');
    if (partById.has(id)) {
      if (query.get('pop') === '1') togglePartDetached(id);
      else selectPart(id, { silent: true });
    }
  }
  if (query.get('ui') === '0') document.body.classList.add('hide-ui');
}

renderPartList();
selectPart('coil', { silent: true });
updateExplodeUI();
updateHeatUI();
updateEffectUI();
updateViewUI();
dom.powerSlider.value = String(state.powerSet);
dom.powerValue.textContent = `${state.powerSet} W`;
dom.powerTarget.textContent = `${state.powerSet} W`;
drawDisplay();
applyQueryState();
handleResize();

/* --------------------------------------------------------------------------
   Main loop
   -------------------------------------------------------------------------- */

let lastFrame = performance.now();
let lastReadout = 0;

function animate(now) {
  const dt = clamp((now - lastFrame) / 1000, 0.001, 0.05);
  lastFrame = now;
  const time = now * 0.001;

  controls.update();
  updateParts(dt);
  updateEffects(time, dt);
  updateLabels();

  if (now - lastReadout > 90) {
    lastReadout = now;
    updateReadoutUI();
    const zoom = baseCameraZoom() * (1 - state.explode * 0.055);
    if (Math.abs(zoom - lastCameraZoom) > 0.002) {
      camera.zoom = zoom;
      lastCameraZoom = zoom;
      camera.updateProjectionMatrix();
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

// A tiny idle hint, without blocking the scene
window.setTimeout(() => showToast('拖动旋转 · 点击部件查看结构', 2300), 900);




