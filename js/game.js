import * as THREE from 'three';

/* ============================================================
   Clockwork Garden Defense — isometric twin-stick
   Visuals match the design mockup: diamond-tile garden,
   brass gardener, primal chrono-seedling, goliath cog-beetle,
   temporal rewind of the last two seconds.
   ============================================================ */

const TAU = Math.PI * 2;
const TILE = 1.18;
const HALF = 17;
const ARENA = HALF * TILE;
const HP_MAX = 1000;
const SH_MAX = 300;
const SEED_MAX = 1000;
const WAVE_MAX = 20;
const HIST_HZ = 30;
const HIST_SEC = 2.0;
const HIST_CAP = Math.ceil(HIST_HZ * HIST_SEC) + 2;
const HIGH_DEFAULT = 450000;

const COL = {
  gold: 0xd4a84a,
  goldHot: 0xfbe072,
  goldDeep: 0xb48a3f,
  hp: 0x2de173,
  shield: 0x32d7ff,
  steam: 0xf0b428,
  heat: 0xe8872a,
  combo: 0xe85a20,
  teal: 0x3ec8c8,
  water: 0x1a5878,
  dark: 0x141c24,
  green: 0x1e5a32,
  goldTile: 0xc8a44a,
  navy: 0x0c141c,
  boss: 0xc83232,
};

const keys = Object.create(null);
const mouse = { x: 0, y: 0, down: false, nx: 0, ny: 0 };

let renderer, scene, camera, clock;
let tex = {};
let audioCtx = null;
let radarCtx;
let fpsAvg = 60;
let player, playerSprite, echoSprite, seedling, seedlingSprite;
let aimRing, beamL, beamR;
let clockDisc;

const enemies = [];
const shots = [];
const mortars = [];
const brambles = [];
const pickups = [];
const fx = [];
const floaters = [];
const history = [];

const aim = new THREE.Vector3();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const tmp3 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(24, 27, 24);

const SEED_POS = new THREE.Vector3(-6.2, 0, -5.4);
const PLAYER_START = new THREE.Vector3(-4.4, 0, 2.2);

const FLOWER_SPOTS = [
  { x: 11.4, z: -8.6, kind: 'gold' },
  { x: 13.6, z: -1.4, kind: 'magenta' },
  { x: -13.2, z: -6.8, kind: 'red' },
  { x: 8.6, z: 8.2, kind: 'teal' },
  { x: -12.6, z: 10.2, kind: 'gold' },
];

const state = {
  mode: 'menu',
  t: 0,
  playT: 0,
  score: 0,
  high: HIGH_DEFAULT,
  combo: 1,
  comboT: 0,
  bestCombo: 1,
  frenzy: 0,
  hp: HP_MAX,
  sh: SH_MAX,
  steam: 0,
  heat: 0,
  lives: 3,
  scrap: 0,
  nectar: 0,
  ammo: 480,
  wave: 1,
  waveT: 0,
  waveLeft: 0,
  seedHp: SEED_MAX,
  charges: 3,
  chargeCd: 0,
  mortarCd: 0,
  brambleCd: 0,
  fireCd: 0,
  invuln: 0,
  rewinding: false,
  rewindT: 0,
  rewindFrom: null,
  rewindTo: null,
  overclock: false,
  finished: false,
  victory: false,
  spawnAcc: 0,
};

let nextId = 1;
function uid() { return nextId++; }

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
function $(id) {
  const el = document.getElementById(id);
  return el;
}
function setTxt(id, v) {
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}
function fmt(n) {
  return Math.floor(n).toLocaleString('de-DE');
}
function pad2(n) { return String(Math.floor(n)).padStart(2, '0'); }
function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${pad2(m)}:${pad2(r)}`;
}
function len2(x, z) { return Math.hypot(x, z); }

function loadTex(url) {
  return new Promise((resolve) => {
    const l = new THREE.TextureLoader();
    l.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      resolve(t);
    }, undefined, () => resolve(null));
  });
}

function glowCanvas(hex, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, hex);
  grd.addColorStop(0.45, hex + '88');
  grd.addColorStop(1, hex + '00');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function chromaKeyTexture(texture) {
  if (!texture || !texture.image) return texture;
  const img = texture.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], gb = p[i + 1], b = p[i + 2];
    if (r > 175 && b > 175 && gb < 130 && Math.abs(r - b) < 70 && (Math.min(r, b) - gb) > 55) {
      p[i + 3] = 0;
    } else if (r > 210 && b > 210 && gb < 70) {
      p[i + 3] = 0;
    }
  }
  g.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function makeSprite(map, w, h) {
  if (map && map.image && map.image.width && map.image.height) {
    const ar = map.image.width / map.image.height;
    if (w && !h) h = w / ar;
    else if (h && !w) w = h * ar;
    else if (w && h) {
      const target = w / h;
      if (ar > target) h = w / ar;
      else w = h * ar;
    }
  }
  const mat = new THREE.SpriteMaterial({
    map,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.08,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(w, h, 1);
  s.center.set(0.5, 0.08);
  return s;
}

function ensureAudio() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audioCtx = new AC();
  return audioCtx;
}

function blip(freq, dur, type, gain, slide) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain || 0.05, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + dur + 0.02);
}

/* -------------------- scene construction -------------------- */

function tileKind(ix, iz) {
  const x = ix * TILE;
  const z = iz * TILE;
  const r = Math.hypot(x, z);
  if (r < 4.15) return 'void';
  // water canal along world X (appears as a diagonal band in isometric)
  const canal = Math.abs(z - 0.15 * x + 1.2);
  if (canal < 2.35 && Math.abs(x) > 1.6) return 'water';
  // gold path toward seedling
  const gx = x - SEED_POS.x;
  const gz = z - SEED_POS.z;
  if (Math.abs(gx * 0.4 + gz) < 1.15 && gx * gx + gz * gz < 55 && z < 2) return 'gold';
  // green patches
  if ((x > 6 && z > 5 && ((ix + iz) % 3 !== 0)) || (x > 7 && z < -6 && (ix * 3 + iz) % 4 === 0)) return 'green';
  if (x < -8 && z > 6 && (ix + iz * 2) % 3 === 0) return 'green';
  if (x < -4 && z < -8 && (ix * 2 + iz) % 5 === 0) return 'green';
  // scattered gold diamonds
  const h = ((ix * 17 + iz * 31) >>> 0) % 11;
  if (h === 0) return 'gold';
  if (h === 1 && Math.abs(ix + iz) % 4 === 0) return 'green';
  return 'dark';
}

function buildFloor() {
  const geos = {
    dark: new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96),
    gold: new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96),
    green: new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96),
    water: new THREE.PlaneGeometry(TILE * 0.96, TILE * 0.96),
  };
  Object.values(geos).forEach((g) => g.rotateX(-Math.PI / 2));

  const mats = {
    dark: new THREE.MeshStandardMaterial({ color: COL.dark, roughness: 0.86, metalness: 0.08 }),
    gold: new THREE.MeshStandardMaterial({ color: COL.goldTile, roughness: 0.42, metalness: 0.55, emissive: 0x3a2a08, emissiveIntensity: 0.25 }),
    green: new THREE.MeshStandardMaterial({ color: COL.green, roughness: 0.8, metalness: 0.12 }),
    water: new THREE.MeshStandardMaterial({ color: COL.water, roughness: 0.28, metalness: 0.35, emissive: 0x0a3048, emissiveIntensity: 0.35 }),
  };

  const counts = { dark: 0, gold: 0, green: 0, water: 0 };
  const cells = [];
  for (let ix = -HALF; ix <= HALF; ix++) {
    for (let iz = -HALF; iz <= HALF; iz++) {
      const k = tileKind(ix, iz);
      if (k === 'void') continue;
      counts[k]++;
      cells.push({ ix, iz, k });
    }
  }

  const meshes = {};
  for (const k of ['dark', 'gold', 'green', 'water']) {
    const mesh = new THREE.InstancedMesh(geos[k], mats[k], counts[k]);
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let i = 0;
    for (const c of cells) {
      if (c.k !== k) continue;
      dummy.position.set(c.ix * TILE, k === 'water' ? -0.04 : 0, c.iz * TILE);
      dummy.updateMatrix();
      mesh.setMatrixAt(i++, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    meshes[k] = mesh;
  }

  // water dash marks
  const dashMat = new THREE.MeshBasicMaterial({ color: 0x4ec8e0, transparent: true, opacity: 0.35 });
  for (const c of cells) {
    if (c.k !== 'water') continue;
    if (((c.ix + c.iz) & 1) === 0) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 0.34, 0.045), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(c.ix * TILE, 0.01, c.iz * TILE);
    scene.add(dash);
  }

  // gold tile pearls
  const pearlGeo = new THREE.SphereGeometry(0.07, 8, 8);
  const pearlMat = new THREE.MeshStandardMaterial({ color: 0xf2e0a0, emissive: 0x6a5420, emissiveIntensity: 0.4, roughness: 0.3 });
  for (const c of cells) {
    if (c.k !== 'gold') continue;
    const p = new THREE.Mesh(pearlGeo, pearlMat);
    p.position.set(c.ix * TILE, 0.08, c.iz * TILE);
    scene.add(p);
  }

  // central clock void
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(4.15, 48),
    new THREE.MeshStandardMaterial({ color: 0x05080c, roughness: 0.95, metalness: 0.05 })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  scene.add(disc);
  clockDisc = disc;

  const ringSpecs = [
    { r: 4.05, w: 0.07, c: 0xd4a84a },
    { r: 3.55, w: 0.035, c: 0x3ec8c8 },
    { r: 2.85, w: 0.03, c: 0xd4a84a },
    { r: 2.15, w: 0.025, c: 0x3ec8c8 },
  ];
  for (const rs of ringSpecs) {
    const rg = new THREE.RingGeometry(rs.r - rs.w, rs.r, 64);
    const rm = new THREE.MeshBasicMaterial({ color: rs.c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(rg, rm);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    scene.add(ring);
  }

  // gear ticks on the clock
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.03, 0.28),
      new THREE.MeshStandardMaterial({ color: COL.gold, metalness: 0.6, roughness: 0.35 })
    );
    tick.position.set(Math.cos(a) * 3.2, 0.05, Math.sin(a) * 3.2);
    tick.rotation.y = -a;
    scene.add(tick);
  }
}

function buildTrack() {
  // horizontal-on-screen rail = world (1,0,-1)
  const dir = new THREE.Vector3(1, 0, -1).normalize();
  const len = 34;
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.06, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xc49a3a, metalness: 0.7, roughness: 0.3, emissive: 0x3a2a08, emissiveIntensity: 0.2 })
  );
  rail.position.set(0, 0.08, 0);
  rail.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(rail);

  const gearMap = tex.gearSmall;
  for (let i = -12; i <= 12; i++) {
    if (i === 0) continue;
    const p = dir.clone().multiplyScalar(i * 1.35);
    if (Math.hypot(p.x, p.z) < 3.6) continue;
    if (gearMap) {
      const s = makeSprite(gearMap, 0.42, 0.42);
      s.position.set(p.x, 0.18, p.z);
      s.center.set(0.5, 0.5);
      scene.add(s);
    } else {
      const g = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10),
        new THREE.MeshStandardMaterial({ color: COL.gold, metalness: 0.65, roughness: 0.35 })
      );
      g.position.set(p.x, 0.14, p.z);
      scene.add(g);
    }
  }
}

function placeDecor() {
  const kinds = {
    gold: tex.flowerGold,
    magenta: tex.flowerMagenta,
    red: tex.flowerRed,
    teal: tex.flowerTeal,
  };
  for (const f of FLOWER_SPOTS) {
    const map = kinds[f.kind];
    if (!map) continue;
    const s = makeSprite(map, 2.15, 2.15);
    s.position.set(f.x, 0, f.z);
    scene.add(s);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowCanvas(f.kind === 'teal' ? '#3ec8c8' : f.kind === 'red' ? '#e85a60' : f.kind === 'magenta' ? '#d060d0' : '#fbe072', 64),
      transparent: true, depthWrite: false, opacity: 0.45,
    }));
    glow.scale.set(2.4, 2.4, 1);
    glow.position.set(f.x, 0.05, f.z);
    scene.add(glow);
  }
}

function buildPlayer() {
  player = new THREE.Group();
  player.position.copy(PLAYER_START);
  if (tex.player) {
    playerSprite = makeSprite(tex.player, 1.35, 2.2);
    playerSprite.center.set(0.5, 0.02);
    player.add(playerSprite);
  }
  const light = new THREE.PointLight(0xfbe072, 1.4, 8, 2);
  light.position.set(0, 1.2, 0);
  player.add(light);

  aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.64, 24),
    new THREE.MeshBasicMaterial({ color: 0xfbe072, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  aimRing.rotation.x = -Math.PI / 2;
  aimRing.position.y = 0.06;
  player.add(aimRing);

  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfbe072, transparent: true, opacity: 0.0 });
  beamL = new THREE.Mesh(new THREE.BoxGeometry(1, 0.045, 0.045), beamMat);
  beamR = new THREE.Mesh(new THREE.BoxGeometry(1, 0.045, 0.045), beamMat.clone());
  beamL.position.y = 0.55;
  beamR.position.y = 0.55;
  player.add(beamL, beamR);

  scene.add(player);

  if (tex.echo) {
    echoSprite = makeSprite(tex.echo, 1.05, 1.05);
    echoSprite.center.set(0.5, 0.15);
    echoSprite.position.copy(PLAYER_START);
    echoSprite.position.y = 0.02;
    scene.add(echoSprite);
  }
}

function buildSeedling() {
  seedling = new THREE.Group();
  seedling.position.copy(SEED_POS);
  if (tex.seedling) {
    seedlingSprite = makeSprite(tex.seedling, 2.55, 3.45);
    seedlingSprite.center.set(0.5, 0.0);
    seedling.add(seedlingSprite);
  }
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.28, 32),
    new THREE.MeshBasicMaterial({ color: 0x3ec8c8, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;
  seedling.add(halo);
  const light = new THREE.PointLight(0x4cff9a, 2.2, 10, 2);
  light.position.set(0, 1.8, 0);
  seedling.add(light);
  scene.add(seedling);
}

/* -------------------- entities -------------------- */

function spawnEnemy(kind, x, z) {
  const e = {
    id: uid(),
    kind,
    hp: kind === 'boss' ? 420 : kind === 'brute' ? 90 : 28,
    max: kind === 'boss' ? 420 : kind === 'brute' ? 90 : 28,
    x, z,
    vx: 0, vz: 0,
    speed: kind === 'boss' ? 1.15 : kind === 'brute' ? 1.55 : 2.35,
    r: kind === 'boss' ? 1.15 : 0.42,
    bob: rand(0, TAU),
    hit: 0,
    alive: true,
    dmg: kind === 'boss' ? 28 : kind === 'brute' ? 14 : 8,
    mesh: null,
    flash: 0,
  };
  const map = kind === 'boss' ? tex.boss : tex.drone;
  const size = kind === 'boss' ? 3.35 : 1.55;
  if (map) {
    e.mesh = makeSprite(map, size, size);
    e.mesh.center.set(0.5, kind === 'boss' ? 0.22 : 0.18);
    e.mesh.position.set(x, 0, z);
    scene.add(e.mesh);
  } else {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(kind === 'boss' ? 1.1 : 0.35, 12, 12),
      new THREE.MeshStandardMaterial({ color: kind === 'boss' ? COL.boss : COL.gold })
    );
    m.position.set(x, kind === 'boss' ? 1.1 : 0.5, z);
    scene.add(m);
    e.mesh = m;
  }
  enemies.push(e);
  return e;
}

function spawnEdge(kind) {
  const side = (Math.random() * 4) | 0;
  const m = ARENA - 1.2;
  let x, z;
  if (side === 0) { x = rand(-m, m); z = -m; }
  else if (side === 1) { x = rand(-m, m); z = m; }
  else if (side === 2) { x = -m; z = rand(-m, m); }
  else { x = m; z = rand(-m, m); }
  const shrink = 0.72;
  x *= shrink; z *= shrink;
  return spawnEnemy(kind, x, z);
}

function killEnemy(e, crit) {
  if (!e.alive) return;
  e.alive = false;
  if (e.mesh) scene.remove(e.mesh);
  const pts = (e.kind === 'boss' ? 2400 : e.kind === 'brute' ? 220 : 85) * state.combo;
  addScore(pts);
  state.scrap += e.kind === 'boss' ? 80 : 12;
  state.nectar += e.kind === 'boss' ? 18 : 3;
  if (crit) popFloater(e.x, e.z + 0.2, `CRIT! ${Math.floor(pts)}`, 'crit-pop', 0.7);
  burst(e.x, 0.6, e.z, e.kind === 'boss' ? 0xe85a20 : 0xfbe072, e.kind === 'boss' ? 22 : 10);
  blip(e.kind === 'boss' ? 140 : 320, 0.12, 'sawtooth', 0.06, 80);
  if (e.kind === 'boss') {
    state.waveLeft = Math.max(0, state.waveLeft - 1);
  }
}

function addScore(n) {
  state.score += Math.floor(n);
  state.combo = Math.min(24, state.combo + 1);
  state.comboT = 3.4;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  if (state.combo >= 8) state.frenzy = 3.2;
}

function burst(x, y, z, color, n) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })
    );
    m.position.set(x, y, z);
    scene.add(m);
    fx.push({
      mesh: m,
      vx: rand(-3, 3), vy: rand(1, 5), vz: rand(-3, 3),
      life: rand(0.25, 0.55),
      max: 0.55,
    });
  }
}

function fireGatling() {
  if (state.fireCd > 0 || state.ammo <= 0) return;
  const heatSlow = state.heat > 80 ? 0.55 : 1;
  const oc = state.steam > 80 ? 1.35 : 1;
  state.fireCd = (0.075 / oc) / heatSlow;
  state.heat = clamp(state.heat + 3.2, 0, 100);
  state.steam = clamp(state.steam + 1.6, 0, 100);
  state.ammo = Math.max(0, state.ammo - 1);

  const dx = aim.x - player.position.x;
  const dz = aim.z - player.position.z;
  const L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const px = -uz, pz = ux;

  for (const off of [-0.16, 0.16]) {
    const s = {
      x: player.position.x + ux * 0.55 + px * off,
      y: 0.62,
      z: player.position.z + uz * 0.55 + pz * off,
      vx: ux * 22, vz: uz * 22,
      life: 0.9,
      dmg: 7 + (state.combo >= 8 ? 3 : 0) + (state.steam > 80 ? 3 : 0),
      mesh: null,
    };
    const geo = new THREE.SphereGeometry(0.14, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfbe072 });
    s.mesh = new THREE.Mesh(geo, mat);
    s.mesh.position.set(s.x, s.y, s.z);
    scene.add(s.mesh);
    shots.push(s);
  }
  beamL.material.opacity = 0.85;
  beamR.material.opacity = 0.85;
  blip(880, 0.04, 'square', 0.025, 420);
}

function fireMortar() {
  if (state.mortarCd > 0) return;
  state.mortarCd = 5.5;
  const m = {
    x: player.position.x, y: 0.8, z: player.position.z,
    tx: aim.x, tz: aim.z,
    t: 0, dur: 0.55,
    mesh: null,
  };
  const map = tex.mortar;
  if (map) {
    m.mesh = makeSprite(map, 0.7, 0.7);
    m.mesh.center.set(0.5, 0.5);
  } else {
    m.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x32d7ff })
    );
  }
  scene.add(m.mesh);
  mortars.push(m);
  blip(220, 0.18, 'triangle', 0.07, 90);
}

function placeBramble() {
  if (state.brambleCd > 0) return;
  state.brambleCd = 6.5;
  const b = {
    x: aim.x, z: aim.z,
    r: 1.35,
    life: 6.5,
    mesh: null,
  };
  if (tex.bramble) {
    b.mesh = makeSprite(tex.bramble, 2.1, 1.6);
    b.mesh.center.set(0.5, 0.1);
    b.mesh.position.set(b.x, 0, b.z);
  } else {
    b.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.2, 6),
      new THREE.MeshStandardMaterial({ color: COL.gold, metalness: 0.5, roughness: 0.4 })
    );
    b.mesh.position.set(b.x, 0.1, b.z);
  }
  scene.add(b.mesh);
  brambles.push(b);
  blip(180, 0.15, 'square', 0.05, 120);
}

/* -------------------- rewind -------------------- */

function takeSnapshot() {
  history.push({
    t: state.t,
    px: player.position.x,
    pz: player.position.z,
    hp: state.hp,
    sh: state.sh,
    steam: state.steam,
    heat: state.heat,
    seed: state.seedHp,
    ammo: state.ammo,
    enemies: enemies.filter((e) => e.alive).map((e) => ({
      id: e.id, kind: e.kind, x: e.x, z: e.z, hp: e.hp, max: e.max,
    })),
  });
  if (history.length > HIST_CAP) history.shift();
}

function beginRewind() {
  if (state.rewinding || state.charges <= 0 || history.length < 8) return;
  state.charges -= 1;
  state.rewinding = true;
  state.rewindT = 0;
  state.rewindFrom = {
    px: player.position.x, pz: player.position.z,
    hp: state.hp, sh: state.sh, steam: state.steam, heat: state.heat, seed: state.seedHp, ammo: state.ammo,
  };
  state.rewindTo = history[0];
  // clear live hazards
  for (const s of shots) if (s.mesh) scene.remove(s.mesh);
  shots.length = 0;
  popFloater(player.position.x, player.position.z, 'REWIND! [-2.0s]', 'rewind-toast', 0.9);
  blip(640, 0.35, 'sine', 0.08, 180);
}

function applySnap(s) {
  player.position.x = s.px;
  player.position.z = s.pz;
  state.hp = s.hp;
  state.sh = s.sh;
  state.steam = s.steam;
  state.heat = s.heat;
  state.seedHp = s.seed;
  state.ammo = s.ammo;

  const byId = new Map(enemies.map((e) => [e.id, e]));
  const seen = new Set();
  for (const rec of s.enemies) {
    seen.add(rec.id);
    let e = byId.get(rec.id);
    if (!e) {
      e = spawnEnemy(rec.kind, rec.x, rec.z);
      e.id = rec.id;
    }
    e.alive = true;
    e.x = rec.x;
    e.z = rec.z;
    e.hp = rec.hp;
    e.max = rec.max || e.max;
    if (e.mesh) {
      if (!e.mesh.parent) scene.add(e.mesh);
      e.mesh.position.set(e.x, 0, e.z);
      if (e.mesh.material) e.mesh.material.opacity = 1;
    }
  }
  for (const e of enemies) {
    if (!seen.has(e.id)) {
      e.alive = false;
      if (e.mesh) scene.remove(e.mesh);
    }
  }
}

function updateEcho() {
  if (!echoSprite || history.length < 2) return;
  const s = history[0];
  echoSprite.position.x = s.px;
  echoSprite.position.z = s.pz;
  echoSprite.material.opacity = 0.55 + 0.25 * Math.sin(state.t * 4);
  echoSprite.visible = state.mode === 'play';
}

/* -------------------- waves -------------------- */

function waveBudget(w) {
  return 6 + w * 3 + (w >= 8 ? 4 : 0);
}

function startWave(w) {
  state.wave = w;
  state.waveT = 0;
  state.waveLeft = waveBudget(w);
  state.spawnAcc = 0.15;
  const kick = w === 1 ? 3 : 2;
  for (let i = 0; i < kick && state.waveLeft > 0; i++) {
    spawnEdge('bee');
    state.waveLeft -= 1;
  }
  if (w === 8 || w === 16 || w === 20) {
    spawnEdge('boss');
  }
}

function updateWaves(dt) {
  if (state.finished) return;
  state.waveT += dt;
  const living = enemies.filter((e) => e.alive).length;
  if (state.waveLeft > 0) {
    state.spawnAcc -= dt;
    const cap = 10 + Math.min(8, state.wave);
    if (state.spawnAcc <= 0 && living < cap) {
      const kind = (state.wave >= 5 && Math.random() < 0.18) ? 'brute' : 'bee';
      spawnEdge(kind);
      state.waveLeft -= 1;
      state.spawnAcc = clamp(1.15 - state.wave * 0.035, 0.35, 1.2);
    }
  } else if (living === 0) {
    if (state.wave >= WAVE_MAX) {
      endGame(true);
    } else {
      startWave(state.wave + 1);
      popFloater(0, 0, `WAVE ${pad2(state.wave)}`, 'rewind-toast', 1.2);
    }
  }
}

function endGame(win) {
  state.finished = true;
  state.victory = win;
  state.mode = 'results';
  state.high = Math.max(state.high, state.score);
  $('results').classList.remove('hidden');
  $('hud').classList.add('hidden');
  $('res-head').textContent = win ? 'GARDEN SECURED' : 'SEEDLING FALLEN';
  $('res-sub').textContent = win ? 'PRIMAL SEEDLING SURVIVED' : 'THE CHRONO-GROVE WAS OVERRUN';
  $('res-score').textContent = fmt(state.score);
  $('res-wave').textContent = `${pad2(state.wave)} / ${WAVE_MAX}`;
  $('res-combo').textContent = `x${state.bestCombo}`;
  $('res-time').textContent = fmtTime(state.playT);
}

/* -------------------- combat / movement -------------------- */

function updatePlayer(dt) {
  if (state.rewinding) return;
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) mz -= 1;
  if (keys.KeyS || keys.ArrowDown) mz += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  // convert screen WASD into isometric world so W goes "up" the screen
  // camera looks from +X+Z, so screen-up is -X-Z, screen-right is +X-Z
  const ix = mx + mz;
  const iz = -mx + mz;
  const L = Math.hypot(ix, iz) || 1;
  const spd = 6.4 * (state.steam > 80 ? 1.12 : 1);
  player.position.x = clamp(player.position.x + (ix / L) * spd * dt, -ARENA + 1, ARENA - 1);
  player.position.z = clamp(player.position.z + (iz / L) * spd * dt, -ARENA + 1, ARENA - 1);

  // mouse aim on floor
  ndc.set(mouse.nx, mouse.ny);
  raycaster.setFromCamera(ndc, camera);
  raycaster.ray.intersectPlane(floorPlane, aim);
  if (!aim.x && !aim.z) aim.set(player.position.x + 1, 0, player.position.z);

  const dx = aim.x - player.position.x;
  const dz = aim.z - player.position.z;
  const al = Math.hypot(dx, dz) || 1;
  const yaw = Math.atan2(dx, dz);
  // dual beam visual
  const beamLen = clamp(al, 1.2, 9);
  for (const [beam, off] of [[beamL, -0.14], [beamR, 0.14]]) {
    beam.scale.set(beamLen, 1, 1);
    const px = -dz / al, pz = dx / al;
    beam.position.set((dx / al) * (beamLen * 0.5) + px * off, 0.62, (dz / al) * (beamLen * 0.5) + pz * off);
    beam.rotation.y = yaw + Math.PI / 2;
    beam.material.opacity = Math.max(0, beam.material.opacity - dt * 4);
  }
  aimRing.rotation.z += dt * 1.4;

  if (mouse.down) fireGatling();

  state.fireCd = Math.max(0, state.fireCd - dt);
  state.mortarCd = Math.max(0, state.mortarCd - dt);
  state.brambleCd = Math.max(0, state.brambleCd - dt);
  state.invuln = Math.max(0, state.invuln - dt);
  state.heat = Math.max(0, state.heat - dt * 14);
  state.steam = Math.max(0, state.steam - dt * 8);
  state.overclock = state.steam >= 80;
  if (state.ammo < 480) state.ammo = Math.min(480, state.ammo + dt * 18);
  if (state.sh < SH_MAX) state.sh = Math.min(SH_MAX, state.sh + dt * 12);
  if (state.charges < 3) {
    state.chargeCd += dt;
    if (state.chargeCd > 14) {
      state.charges += 1;
      state.chargeCd = 0;
    }
  }
}

function hurtPlayer(d) {
  if (state.invuln > 0 || state.rewinding) return;
  let left = d;
  if (state.sh > 0) {
    const use = Math.min(state.sh, left);
    state.sh -= use;
    left -= use;
  }
  if (left > 0) state.hp -= left;
  state.invuln = 0.35;
  blip(110, 0.1, 'sawtooth', 0.07, 50);
  if (state.hp <= 0) {
    state.lives -= 1;
    if (state.lives <= 0) {
      endGame(false);
      return;
    }
    state.hp = HP_MAX;
    state.sh = SH_MAX;
    player.position.copy(PLAYER_START);
    state.invuln = 1.6;
  }
}

function hurtSeed(d) {
  state.seedHp = Math.max(0, state.seedHp - d);
  if (state.seedHp <= 0) {
    state.lives -= 1;
    if (state.lives <= 0) {
      endGame(false);
      return;
    }
    state.seedHp = SEED_MAX;
    popFloater(SEED_POS.x, SEED_POS.z, 'SEEDLING RESTORED', 'rewind-toast', 1.1);
  }
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.bob += dt * 4;
    e.hit = Math.max(0, e.hit - dt);
    // seek seedling, but peel toward player if close
    let tx = SEED_POS.x, tz = SEED_POS.z;
    const pd = len2(e.x - player.position.x, e.z - player.position.z);
    if (pd < 5.5) { tx = player.position.x; tz = player.position.z; }
    let dx = tx - e.x, dz = tz - e.z;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    // bramble push
    for (const b of brambles) {
      const bd = len2(e.x - b.x, e.z - b.z);
      if (bd < b.r + e.r) {
        const nx = (e.x - b.x) / (bd || 1);
        const nz = (e.z - b.z) / (bd || 1);
        e.x += nx * (b.r + e.r - bd);
        e.z += nz * (b.r + e.r - bd);
        dx += nx * 1.4; dz += nz * 1.4;
      }
    }
    const sl = Math.hypot(dx, dz) || 1;
    e.x += (dx / sl) * e.speed * dt;
    e.z += (dz / sl) * e.speed * dt;

    if (e.mesh) {
      const y = e.kind === 'boss' ? 0.05 : 0.35 + Math.sin(e.bob) * 0.18;
      if (e.mesh.isSprite) {
        e.mesh.position.set(e.x, 0, e.z);
        e.mesh.material.color.setHex(e.hit > 0 ? 0xffffff : 0xffffff);
        e.mesh.material.opacity = e.hit > 0 ? 0.7 : 1;
      } else {
        e.mesh.position.set(e.x, y, e.z);
      }
    }

    if (pd < 0.85 + e.r) {
      hurtPlayer(e.dmg);
      const nx = (player.position.x - e.x) / (pd || 1);
      const nz = (player.position.z - e.z) / (pd || 1);
      e.x -= nx * 0.6; e.z -= nz * 0.6;
    }
    const sd = len2(e.x - SEED_POS.x, e.z - SEED_POS.z);
    if (sd < 1.35 + e.r) {
      hurtSeed(e.dmg * 0.35);
      const nx = (e.x - SEED_POS.x) / (sd || 1);
      const nz = (e.z - SEED_POS.z) / (sd || 1);
      e.x += nx * 0.8; e.z += nz * 0.8;
    }
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i].alive) enemies.splice(i, 1);
  }
}

function updateShots(dt) {
  for (const s of shots) {
    s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
    if (s.mesh) s.mesh.position.set(s.x, s.y, s.z);
    for (const e of enemies) {
      if (!e.alive) continue;
      if (len2(s.x - e.x, s.z - e.z) < e.r + 0.18) {
        const crit = Math.random() < (0.08 + (state.combo >= 8 ? 0.1 : 0));
        const dmg = s.dmg * (crit ? 3.4 : 1);
        e.hp -= dmg;
        e.hit = 0.12;
        s.life = 0;
        if (crit && e.kind === 'boss') {
          popFloater(e.x, e.z, 'WEAKPOINT HIT!', 'weak-pop', 0.7);
          popFloater(e.x, e.z + 0.6, `CRIT! ${Math.floor(dmg * 10)}`, 'crit-pop', 0.7);
        }
        if (e.hp <= 0) killEnemy(e, crit);
        break;
      }
    }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    if (shots[i].life <= 0) {
      if (shots[i].mesh) scene.remove(shots[i].mesh);
      shots.splice(i, 1);
    }
  }

  for (const m of mortars) {
    m.t += dt;
    const u = clamp(m.t / m.dur, 0, 1);
    m.mesh.position.set(
      lerp(player.position.x, m.tx, u),
      0.8 + Math.sin(u * Math.PI) * 3.2,
      lerp(player.position.z, m.tz, u)
    );
    if (u >= 1) {
      burst(m.tx, 0.4, m.tz, 0x32d7ff, 18);
      for (const e of enemies) {
        if (!e.alive) continue;
        if (len2(e.x - m.tx, e.z - m.tz) < 2.6) {
          e.hp -= 55;
          e.hit = 0.2;
          if (e.hp <= 0) killEnemy(e, true);
        }
      }
      if (m.mesh) scene.remove(m.mesh);
      m.dead = true;
    }
  }
  for (let i = mortars.length - 1; i >= 0; i--) if (mortars[i].dead) mortars.splice(i, 1);

  for (const b of brambles) {
    b.life -= dt;
    if (b.mesh && b.mesh.material) b.mesh.material.opacity = clamp(b.life / 1.2, 0, 1);
  }
  for (let i = brambles.length - 1; i >= 0; i--) {
    if (brambles[i].life <= 0) {
      if (brambles[i].mesh) scene.remove(brambles[i].mesh);
      brambles.splice(i, 1);
    }
  }
}

function updateFx(dt) {
  for (const f of fx) {
    f.life -= dt;
    f.mesh.position.x += f.vx * dt;
    f.mesh.position.y += f.vy * dt;
    f.mesh.position.z += f.vz * dt;
    f.vy -= 9 * dt;
    f.mesh.material.opacity = clamp(f.life / f.max, 0, 1);
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    if (fx[i].life <= 0) {
      scene.remove(fx[i].mesh);
      fx.splice(i, 1);
    }
  }
}

/* -------------------- HUD / radar / floaters -------------------- */

function toScreen(pos) {
  tmp.copy(pos).project(camera);
  return {
    x: (tmp.x * 0.5 + 0.5) * innerWidth,
    y: (-tmp.y * 0.5 + 0.5) * innerHeight,
    vis: tmp.z < 1,
  };
}

function popFloater(x, z, text, cls, life) {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  $('float-layer').appendChild(el);
  floaters.push({ el, x, z, y: 1.4, life, max: life });
}

function updateFloaters(dt) {
  // persistent seedling / boss labels
  syncPersistent();
  for (const f of floaters) {
    f.life -= dt;
    f.y += dt * 0.8;
    const p = toScreen(tmp.set(f.x, f.y, f.z));
    f.el.style.left = p.x + 'px';
    f.el.style.top = p.y + 'px';
    f.el.style.opacity = String(clamp(f.life / (f.max * 0.4), 0, 1));
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    if (floaters[i].life <= 0) {
      floaters[i].el.remove();
      floaters.splice(i, 1);
    }
  }
}

let seedTag, rewindTag;
function syncPersistent() {
  if (!seedTag) {
    seedTag = document.createElement('div');
    seedTag.className = 'floater';
    seedTag.innerHTML = '<div class="name" id="seed-name">PRIMAL CHRONO-SEEDLING [100%]</div><div class="hp-wrap"><i id="seed-bar"></i></div>';
    $('float-layer').appendChild(seedTag);
  }
  const pct = Math.round((state.seedHp / SEED_MAX) * 100);
  const nm = $('seed-name');
  if (nm) nm.textContent = `PRIMAL CHRONO-SEEDLING [${pct}%]`;
  const sb = $('seed-bar');
  if (sb) sb.style.width = pct + '%';
  const p = toScreen(tmp.set(SEED_POS.x, 3.2, SEED_POS.z));
  seedTag.style.left = p.x + 'px';
  seedTag.style.top = p.y + 'px';

  const boss = enemies.find((e) => e.alive && e.kind === 'boss');
  let bt = document.getElementById('boss-tag');
  if (boss) {
    if (!bt) {
      bt = document.createElement('div');
      bt.id = 'boss-tag';
      bt.className = 'floater boss';
      bt.innerHTML = '<div class="name">GOLIATH COG-BEETLE [BOSS]</div><div class="hp-wrap"><i id="boss-bar"></i></div>';
      $('float-layer').appendChild(bt);
    }
    const bb = $('boss-bar');
    if (bb) bb.style.width = ((boss.hp / boss.max) * 100) + '%';
    const q = toScreen(tmp.set(boss.x, 2.8, boss.z));
    bt.style.left = q.x + 'px';
    bt.style.top = q.y + 'px';
    bt.style.display = 'block';
  } else if (bt) {
    bt.style.display = 'none';
  }

  if (!rewindTag) {
    rewindTag = document.createElement('div');
    rewindTag.className = 'rewind-toast';
    $('float-layer').appendChild(rewindTag);
  }
  rewindTag.textContent = state.charges > 0 ? 'REWIND READY! [-2.0s]' : 'REWIND RECHARGING';
  const rp = toScreen(tmp.set(player.position.x, 2.15, player.position.z));
  rewindTag.style.left = rp.x + 'px';
  rewindTag.style.top = rp.y + 'px';
  rewindTag.style.opacity = state.mode === 'play' ? '1' : '0';
}

function updateHud() {
  const hpPct = state.hp / HP_MAX;
  const shPct = state.sh / SH_MAX;
  const stPct = state.steam / 100;
  const htPct = state.heat / 100;
  $('bar-hp').style.transform = `scaleX(${hpPct})`;
  $('bar-sh').style.transform = `scaleX(${shPct})`;
  $('bar-st').style.transform = `scaleX(${stPct})`;
  $('bar-heat').style.transform = `scaleX(${htPct})`;
  $('hud-hp').textContent = `${Math.floor(state.hp)} / ${HP_MAX}`;
  $('hud-sh').textContent = `${Math.floor(state.sh)} / ${SH_MAX}`;
  const stLab = state.overclock ? `${Math.floor(state.steam)}% [OVERCLOCK]` : state.steam > 30 ? `${Math.floor(state.steam)}% [SPIN]` : `${Math.floor(state.steam)}% [IDLE]`;
  $('hud-st').textContent = stLab;
  $('hud-heat').textContent = state.heat > 75 ? `${Math.floor(state.heat)}% [HOT]` : state.heat > 35 ? `${Math.floor(state.heat)}% [NORMAL]` : `${Math.floor(state.heat)}% [COLD]`;
  $('hud-lives').textContent = `x${state.lives}`;
  const icons = $('lives-icons');
  if (icons.childElementCount !== 3) {
    icons.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('span');
      d.className = 'life-pip';
      icons.appendChild(d);
    }
  }
  [...icons.children].forEach((el, i) => el.classList.toggle('off', i >= state.lives));
  $('hud-scrap').textContent = fmt(state.scrap);
  $('hud-nectar').textContent = fmt(state.nectar);
  $('hud-wave').textContent = pad2(state.wave);
  $('hud-time').textContent = fmtTime(state.playT);
  $('hud-score').textContent = fmt(state.score);
  $('hud-high').textContent = fmt(state.high);
  $('hud-combo').textContent = `x${state.combo}`;
  $('hud-frenzy').textContent = state.frenzy > 0 ? `FRENZY (${state.frenzy.toFixed(1)}s)` : 'STEADY';
  $('hud-combo').parentElement.classList.toggle('hot', state.frenzy > 0);
  const ammoEl = $('hud-ammo');
  if (ammoEl) ammoEl.textContent = String(Math.floor(state.ammo));
  const mortarEl = $('hud-mortar');
  if (mortarEl) {
    mortarEl.textContent = state.mortarCd > 0
      ? `[Q] CHRONO-MORTAR: ${state.mortarCd.toFixed(1)}s`
      : '[Q] CHRONO-MORTAR: READY';
  }
  const brEl = $('hud-bramble');
  if (brEl) {
    const cd = state.brambleCd > 0 ? `${state.brambleCd.toFixed(1)}s` : 'READY';
    brEl.innerHTML = `[E] BRAMBLE BARRIER: ${cd} &nbsp; AMMO: <b id="hud-ammo">${Math.floor(state.ammo)}</b> / INF`;
  }
  const ready = state.charges > 0 && !state.rewinding;
  $('hud-rewind-ready').textContent = ready ? 'READY [SPACE / L2]' : state.rewinding ? 'REWINDING…' : 'RECHARGING';
  $('hud-rewind-ready').classList.toggle('cooling', !ready);
  const diamonds = ['♦', '♦', '♦'].map((d, i) => i < state.charges ? '♦' : '♢').join(' ');
  $('hud-charges').textContent = diamonds;
  $('hud-charge-n').textContent = `${state.charges}/3`;
  const histFill = history.length / HIST_CAP;
  $('bar-rewind').style.transform = `scaleX(${histFill})`;
}

function updateRadar() {
  if (!radarCtx) return;
  const c = radarCtx;
  const W = c.canvas.width, H = c.canvas.height;
  c.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = W * 0.42;
  // bezel
  c.save();
  c.beginPath(); c.arc(cx, cy, R + 10, 0, TAU); c.fillStyle = '#1a1408'; c.fill();
  c.lineWidth = 8; c.strokeStyle = '#c49a48'; c.stroke();
  // gear notches
  c.strokeStyle = '#d4a84a'; c.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (R + 4), cy + Math.sin(a) * (R + 4));
    c.lineTo(cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 14));
    c.stroke();
  }
  c.beginPath(); c.arc(cx, cy, R, 0, TAU);
  c.fillStyle = '#0c1814'; c.fill();
  c.clip();
  // grid
  c.strokeStyle = 'rgba(62,200,200,0.15)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
  const scale = R / 22;
  const toR = (x, z) => {
    // isometric-ish: X right, Z up-screen is -z mixed
    return [cx + x * scale, cy + z * scale];
  };
  // seedling
  let [sx, sy] = toR(SEED_POS.x, SEED_POS.z);
  c.fillStyle = '#4cff9a'; c.beginPath(); c.arc(sx, sy, 4, 0, TAU); c.fill();
  // player
  [sx, sy] = toR(player.position.x, player.position.z);
  c.fillStyle = '#fbe072'; c.beginPath(); c.arc(sx, sy, 5, 0, TAU); c.fill();
  c.fillStyle = '#32d7ff'; c.beginPath(); c.arc(sx + 3, sy - 2, 2, 0, TAU); c.fill();
  // enemies
  for (const e of enemies) {
    if (!e.alive) continue;
    [sx, sy] = toR(e.x, e.z);
    c.fillStyle = e.kind === 'boss' ? '#e84a3a' : '#c06030';
    c.beginPath(); c.arc(sx, sy, e.kind === 'boss' ? 5 : 3, 0, TAU); c.fill();
  }
  c.restore();
}

function updateCamera(dt) {
  camTarget.set(player.position.x * 0.35 + SEED_POS.x * 0.15, 0, player.position.z * 0.35 + SEED_POS.z * 0.15);
  camPos.set(camTarget.x + 22, 26.5, camTarget.z + 22);
  camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
  camera.lookAt(camTarget.x, 0.4, camTarget.z);
}

/* -------------------- reset / loop -------------------- */

function resetRun() {
  for (const e of enemies) if (e.mesh) scene.remove(e.mesh);
  for (const s of shots) if (s.mesh) scene.remove(s.mesh);
  for (const m of mortars) if (m.mesh) scene.remove(m.mesh);
  for (const b of brambles) if (b.mesh) scene.remove(b.mesh);
  for (const f of fx) scene.remove(f.mesh);
  enemies.length = 0; shots.length = 0; mortars.length = 0;
  brambles.length = 0; fx.length = 0; history.length = 0;
  for (const f of floaters) f.el.remove();
  floaters.length = 0;
  Object.assign(state, {
    mode: 'play', t: 0, playT: 0, score: 0, combo: 1, comboT: 0, bestCombo: 1,
    frenzy: 0, hp: HP_MAX, sh: SH_MAX, steam: 0, heat: 0, lives: 3,
    scrap: 0, nectar: 0, ammo: 480, wave: 1, waveT: 0, waveLeft: 0,
    seedHp: SEED_MAX, charges: 3, chargeCd: 0, mortarCd: 0, brambleCd: 0,
    fireCd: 0, invuln: 0, rewinding: false, rewindT: 0,
    overclock: false, finished: false, victory: false, spawnAcc: 0,
  });
  player.position.copy(PLAYER_START);
  mouse.down = false;
  for (const k of Object.keys(keys)) keys[k] = false;
  startWave(1);
  $('menu').classList.add('hidden');
  $('results').classList.add('hidden');
  $('hud').classList.remove('hidden');
}

function tick(dt) {
  if (state.mode !== 'play') {
    if (seedlingSprite) seedlingSprite.material.rotation = Math.sin(state.t * 0.6) * 0.02;
    return;
  }
  state.playT += dt;
  if (state.comboT > 0) {
    state.comboT -= dt;
    if (state.comboT <= 0) state.combo = 1;
  }
  state.frenzy = Math.max(0, state.frenzy - dt);

  if (state.rewinding) {
    state.rewindT += dt;
    const u = clamp(state.rewindT / 0.55, 0, 1);
    const ease = 1 - Math.pow(1 - u, 2);
    const a = state.rewindFrom, b = state.rewindTo;
    if (a && b) {
      player.position.x = lerp(a.px, b.px, ease);
      player.position.z = lerp(a.pz, b.pz, ease);
      state.hp = lerp(a.hp, b.hp, ease);
      state.sh = lerp(a.sh, b.sh, ease);
      state.steam = lerp(a.steam, b.steam, ease);
      state.heat = lerp(a.heat, b.heat, ease);
      state.seedHp = lerp(a.seed, b.seed, ease);
    }
    if (playerSprite) playerSprite.material.opacity = 0.45 + 0.4 * Math.sin(state.t * 24);
    if (u >= 1) {
      applySnap(state.rewindTo);
      state.rewinding = false;
      if (playerSprite) playerSprite.material.opacity = 1;
      history.length = 0;
    }
  } else {
    updatePlayer(dt);
    updateEnemies(dt);
    updateShots(dt);
    updateWaves(dt);
    if (Math.floor(state.t * HIST_HZ) !== Math.floor((state.t - dt) * HIST_HZ)) takeSnapshot();
  }
  updateFx(dt);
  updateEcho();
  if (seedlingSprite) {
    seedlingSprite.material.rotation = Math.sin(state.t * 0.8) * 0.03;
  }
  if (playerSprite) playerSprite.position.y = Math.sin(state.t * 3.2) * 0.03;
}

async function boot() {
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x0a1016, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a1016, 0.018);

  camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 180);
  camera.position.copy(camPos);
  camera.lookAt(0, 0, 0);

  clock = new THREE.Clock();

  scene.add(new THREE.AmbientLight(0x6a7888, 0.55));
  const hemi = new THREE.HemisphereLight(0x88aacc, 0x1a2830, 0.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6b0, 1.15);
  sun.position.set(12, 22, 8);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x4a80a0, 0.35);
  fill.position.set(-10, 8, -6);
  scene.add(fill);

  const paths = {
    player: 'assets/sprites/player_gardener.png',
    seedling: 'assets/sprites/seedling.png',
    boss: 'assets/sprites/boss_cogbeetle.png',
    drone: 'assets/sprites/drone_cogbee.png',
    echo: 'assets/sprites/echo_snapshot.png',
    flowerGold: 'assets/sprites/flower_gold.png',
    flowerMagenta: 'assets/sprites/flower_magenta.png',
    flowerRed: 'assets/sprites/flower_red.png',
    flowerTeal: 'assets/sprites/flower_teal.png',
    bramble: 'assets/sprites/bramble.png',
    turret: 'assets/sprites/turret_seeder.png',
    gearSmall: 'assets/sprites/gear_small.png',
    mortar: 'assets/sprites/projectile_mortar.png',
    hourglass: 'assets/ui/hourglass.png',
    portrait: 'assets/ui/gear_portrait.png',
  };
  const loaded = {};
  const keySet = new Set(['player', 'seedling', 'boss', 'drone', 'echo', 'flowerGold', 'flowerTeal', 'bramble', 'turret', 'gearSmall', 'mortar']);
  await Promise.all(Object.entries(paths).map(async ([k, u]) => {
    const t = await loadTex(u);
    loaded[k] = (t && keySet.has(k)) ? chromaKeyTexture(t) : t;
  }));
  tex = loaded;

  buildFloor();
  buildTrack();
  placeDecor();
  buildPlayer();
  buildSeedling();

  if (tex.turret) {
    const turr = makeSprite(tex.turret, 1.35, 1.7);
    turr.center.set(0.5, 0.05);
    turr.position.set(-8.4, 0, 3.6);
    scene.add(turr);
  }

  radarCtx = $('radar').getContext('2d');

  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'Enter' && state.mode !== 'play') {
      ensureAudio();
      resetRun();
    }
    if (state.mode === 'play') {
      if (e.code === 'KeyQ') fireMortar();
      if (e.code === 'KeyE') placeBramble();
      if (e.code === 'Space') beginRewind();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('pointerdown', (e) => {
    mouse.down = true;
    ensureAudio();
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  window.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    mouse.nx = (e.clientX / innerWidth) * 2 - 1;
    mouse.ny = -(e.clientY / innerHeight) * 2 + 1;
  });
  $('btn-play').addEventListener('click', () => { ensureAudio(); resetRun(); });
  $('btn-again').addEventListener('click', () => { ensureAudio(); resetRun(); });

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(0.033, clock.getDelta());
    state.t += dt;
    fpsAvg = lerp(fpsAvg, 1 / Math.max(dt, 0.0001), 0.08);
    tick(dt);
    updateCamera(dt);
    if (state.mode === 'play') {
      try { updateHud(); } catch (err) { console.warn('hud', err); }
      try { updateRadar(); } catch (err) { console.warn('radar', err); }
      try { updateFloaters(dt); } catch (err) { console.warn('float', err); }
    }
    renderer.render(scene, camera);
  }
  frame();
}

boot().catch((err) => {
  console.error(err);
});
