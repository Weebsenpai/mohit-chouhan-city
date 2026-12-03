import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { windowMaps } from './textures.js';

const ACCENT = new THREE.Color('#ff5b1f');
const UP = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;

// wall + glass pairs for the architectural-model look: pale stone, grey, charcoal glass
const LIGHT = { wall: '#f1f1ee', glass: '#aeb5ba' };
const MID = { wall: '#dcdcd8', glass: '#8f989e' };
const DARK = { wall: '#3a3c3f', glass: '#8da0b0' };

/**
 * Builds the whole city as a white-card architectural model. Each of the seven "main" buildings is one
 * section of the portfolio and carries its own small idea. Returns the root group plus helpers.
 */
export function buildCity() {
  const root = new THREE.Group();
  const buildings = [];
  const windowMats = [];
  const glowMats = [];
  const tone = [];
  const cars = [];
  let cur = null;

  // ------------------------------------------------------------------ materials
  const mapCache = new Map();
  const getMaps = (wall, glass, seed, lit) => {
    const k = `${wall}|${glass}|${seed}|${lit}`;
    if (!mapCache.has(k)) mapCache.set(k, windowMaps({ wall, glass, seed, litChance: lit }));
    return mapCache.get(k);
  };
  const reg = (m, base) => {
    m.userData.base = new THREE.Color(base);
    if (cur) cur.mats.push(m);
    return m;
  };
  const windowMat = (maps, rx, ry) => {
    const map = maps.map.clone(); map.repeat.set(rx, ry); map.needsUpdate = true;
    const em = maps.emissive.clone(); em.repeat.set(rx, ry); em.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.7, metalness: 0.05 });
    windowMats.push(m);
    return reg(m, '#ffffff');
  };
  const plainMat = (color, extra = {}) => reg(new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.02, ...extra }), color);
  const glowMat = () => {
    const m = new THREE.MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.6, roughness: 0.5 });
    glowMats.push(m);
    return reg(m, '#ff5b1f');
  };
  const toneMat = (day, night) => {
    const m = new THREE.MeshStandardMaterial({ color: day, roughness: 0.95, metalness: 0 });
    tone.push({ m, day: new THREE.Color(day), night: new THREE.Color(night) });
    return m;
  };
  const shadowed = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

  // ------------------------------------------------------------------ primitives
  function box(w, h, d, o, x, y, z, parent) {
    parent = parent || cur.group;
    const cpu = o.cpu ?? 1.4, rpu = o.rpu ?? 1.1;
    const cx = Math.max(1, Math.round(d * cpu));
    const cz = Math.max(1, Math.round(w * cpu));
    const cy = Math.max(1, Math.round(h * rpu));
    const maps = getMaps(o.wall, o.glass, o.seed ?? 1, o.lit ?? 0.35);
    const mx = windowMat(maps, cx / 8, cy / 8);
    const mz = windowMat(maps, cz / 8, cy / 8);
    const roof = plainMat(o.roof ?? o.wall);
    const mesh = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mx, mx, roof, roof, mz, mz]));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function solid(geo, color, x, y, z, parent, extra) {
    const mesh = shadowed(new THREE.Mesh(geo, plainMat(color, extra)));
    mesh.position.set(x, y, z);
    (parent || cur.group).add(mesh);
    return mesh;
  }
  function strut(a, b, r, color, parent) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6), plainMat(color)));
    mesh.scale.y = len;
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    (parent || cur.group).add(mesh);
    return mesh;
  }
  function begin(id, label, x, z, { focusY = 2, dist = 14, anchorY = 6 } = {}) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.bid = id;
    root.add(group);
    cur = { id, label, group, mats: [], hl: 0, target: 0, focus: new THREE.Vector3(x, focusY, z), dist, anchor: new THREE.Vector3(x, anchorY, z), update: null };
    buildings.push(cur);
    return cur;
  }

  // ------------------------------------------------------------------ lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d8d3, 1.5);
  root.add(hemi);
  // a cool, shadowless fill from the opposite side keeps the shaded faces from going flat
  const fill = new THREE.DirectionalLight(0xdbe6ff, 0.55);
  fill.position.set(16, 9, -12);
  root.add(fill);
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.8);
  sun.position.set(-14, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  root.add(sun);

  // ------------------------------------------------------------------ ground, roads, plazas
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(33, 1, 33, 3, 0.2), toneMat('#cdcdc8', '#6b6c70'));
  plinth.position.y = -1.0; plinth.receiveShadow = true; root.add(plinth);
  const ground = new THREE.Mesh(new RoundedBoxGeometry(32, 0.5, 32, 3, 0.12), toneMat('#e6e6e2', '#9a9a9e'));
  ground.position.y = -0.25; ground.receiveShadow = true; root.add(ground);

  const roadMat = toneMat('#c3c3be', '#46474b');
  const road = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), roadMat); m.position.set(x, 0.02, z); m.receiveShadow = true; root.add(m); };
  road(2.6, 27, 0, 0);
  road(27, 2.6, 0, 0);
  const dashMat = toneMat('#f6f6f3', '#a6a9b2');
  for (let i = -12; i <= 12; i += 2) {
    if (Math.abs(i) < 3.6) continue;
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.9), dashMat); a.position.set(0, 0.025, i); root.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.045, 0.1), dashMat); b.position.set(i, 0.025, 0); root.add(b);
  }
  const padMat = toneMat('#f1f1ed', '#b2b2b6');
  const disc = (r, x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.07, 56), padMat); m.position.set(x, 0.035, z); m.receiveShadow = true; root.add(m); };
  disc(4.2, 0, 0); disc(3.5, 0, 11); disc(3.2, 0, -11);
  const padBox = (w, d, x, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, 0.08, d, 2, 0.04), padMat); m.position.set(x, 0.04, z); m.receiveShadow = true; root.add(m); };
  padBox(7, 7, -8, -5.5); padBox(7, 7, -8, 5.5); padBox(7, 7, 8, -5.5); padBox(7, 7, 8, 5.5);
  const ringGeo = new THREE.RingGeometry(3.85, 4.05, 64);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ACCENT, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; root.add(ring);

  // ================================================================== THE SEVEN BUILDINGS

  // 1. HUB TOWER: About. A stepped gateway tower; a pulse circles its crown like a request.
  {
    const b = begin('about', 'About', 0, 0, { focusY: 4.6, dist: 19, anchorY: 10.4 });
    let y = 0;
    [[2.9, 2.3], [2.4, 2.3], [1.9, 2.1], [1.4, 1.9]].forEach(([w, h], i) => { box(w, h, w, { ...LIGHT, seed: i + 2 }, 0, y + h / 2, 0); y += h; });
    solid(new THREE.CylinderGeometry(0.05, 0.1, 1.7, 8), '#2a2a29', 0, y + 0.85, 0);
    const bm = glowMat();
    const beacon = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), bm)); beacon.position.y = y + 1.75; b.group.add(beacon);
    const crown = shadowed(new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 12, 64), glowMat()));
    crown.rotation.x = Math.PI / 2; crown.position.y = 6.95; b.group.add(crown);
    const lower = shadowed(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.05, 12, 64), glowMat()));
    lower.rotation.x = Math.PI / 2; lower.position.y = 4.6; b.group.add(lower);
    const pulseA = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glowMat())); b.group.add(pulseA);
    const pulseB = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), glowMat())); b.group.add(pulseB);
    b.update = (t) => {
      pulseA.position.set(Math.cos(t * 1.6) * 1.25, 6.95, Math.sin(t * 1.6) * 1.25);
      pulseB.position.set(Math.cos(-t * 1.1) * 1.75, 4.6, Math.sin(-t * 1.1) * 1.75);
    };
  }

  // 2. DELOITTE TOWER: Experience. A slim charcoal glass tower on a podium, with one orange band.
  {
    const b = begin('deloitte', 'Deloitte USI', -8, -5.5, { focusY: 3.9, dist: 17, anchorY: 9.2 });
    box(3.7, 1.1, 3.7, { ...MID, seed: 5 }, 0, 0.55, 0);
    box(2.1, 7.4, 2.1, { ...DARK, seed: 6, lit: 0.5 }, 0, 1.1 + 3.7, 0);
    solid(new THREE.BoxGeometry(2.2, 0.2, 2.2), '#ff5b1f', 0, 5.0, 0, null, { emissive: new THREE.Color('#ff5b1f'), emissiveIntensity: 0.25 });
    solid(new THREE.BoxGeometry(1.0, 0.5, 1.0), '#2a2a29', 0, 8.75, 0);
    solid(new THREE.CylinderGeometry(0.03, 0.05, 1.2, 6), '#2a2a29', 0, 9.6, 0);
  }

  // 3. TCS CAMPUS: Experience. Low campus blocks joined by a sky bridge, with one orange pavilion.
  {
    begin('tcs', 'Tata Consultancy', -8, 5.5, { focusY: 1.7, dist: 15, anchorY: 4.7 });
    box(3.4, 1.8, 1.8, { ...LIGHT, seed: 7 }, -0.9, 0.9, -1.5);
    box(1.8, 2.7, 3.0, { ...MID, seed: 8 }, 1.8, 1.35, 0.3);
    box(2.6, 1.5, 1.6, { ...LIGHT, seed: 9 }, -0.8, 0.75, 1.8);
    box(1.4, 0.32, 0.55, { wall: '#c9c9c5', glass: '#a2a29e', lit: 0.1, cpu: 1 }, 0.9, 1.55, -0.6);
    solid(new THREE.BoxGeometry(0.9, 0.5, 0.9), '#ff5b1f', 1.8, 2.95, 0.3);
    solid(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 32), '#e2e2de', -0.6, 0.1, 0.2);
  }

  // 4. STACK TOWER: Skills. Three floors (back end, front end, accent); they slide apart on hover.
  {
    const b = begin('skills', 'Skills', 8, -5.5, { focusY: 3.1, dist: 16, anchorY: 7.0 });
    const specs = [
      { w: 3.5, o: { ...DARK, seed: 10 }, r: 0 },
      { w: 3.2, o: { ...LIGHT, seed: 11 }, r: 0.22 },
      { w: 2.9, o: { wall: '#ff5b1f', glass: '#ffd4c0', seed: 12, lit: 0.5 }, r: -0.2 }
    ];
    const slabs = specs.map((s, i) => {
      const m = box(s.w, 1.7, s.w, s.o, 0, i * 1.7 + 0.85, 0);
      m.rotation.y = s.r;
      return m;
    });
    b.update = () => { slabs.forEach((m, i) => { m.position.y = i * 1.7 + 0.85 + i * b.hl * 0.8; }); };
  }

  // 5. ACADEMY: Education and certificates. A classical front of columns under a pediment.
  {
    begin('academy', 'Education', 8, 5.5, { focusY: 2.2, dist: 15, anchorY: 5.2 });
    const stone = '#efefeb';
    solid(new THREE.BoxGeometry(4.8, 0.22, 3.6), '#e6e6e2', 0, 0.11, 0);
    solid(new THREE.BoxGeometry(4.3, 0.22, 3.1), '#ececE8', 0, 0.33, 0);
    box(3.5, 2.3, 1.9, { ...LIGHT, seed: 13, lit: 0.15 }, 0, 0.44 + 1.15, -0.55);
    for (let i = 0; i < 6; i++) solid(new THREE.CylinderGeometry(0.15, 0.17, 2.3, 14), stone, -1.65 + i * 0.66, 0.44 + 1.15, 1.0);
    solid(new THREE.BoxGeometry(3.9, 0.3, 2.9), stone, 0, 0.44 + 2.3 + 0.15, 0.1);
    const shape = new THREE.Shape(); shape.moveTo(-1.95, 0); shape.lineTo(1.95, 0); shape.lineTo(0, 0.95); shape.closePath();
    const ped = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.7, bevelEnabled: false }), plainMat(stone)));
    ped.position.set(0, 0.44 + 2.3 + 0.3, 0.1 - 1.35); cur.group.add(ped);
    solid(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), '#2a2a29', 0, 0.44 + 2.3 + 0.3 + 0.95 + 0.5, 0.1);
    solid(new THREE.BoxGeometry(0.5, 0.3, 0.04), '#ff5b1f', 0.25, 0.44 + 2.3 + 0.3 + 0.95 + 0.85, 0.1);
  }

  // 6. CREATIVE LAB: a glass dome with a wireframe solid turning inside. Three.js, Blender, GSAP.
  {
    const b = begin('lab', 'Creative lab', 0, 11, { focusY: 1.8, dist: 13, anchorY: 4.3 });
    solid(new THREE.CylinderGeometry(2.25, 2.35, 0.4, 48), '#ececE8', 0, 0.2, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
      reg(new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), '#ffffff'));
    dome.position.y = 0.4; b.group.add(dome);
    for (let i = 0; i < 4; i++) {
      const rib = shadowed(new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.035, 8, 48, Math.PI), plainMat('#3a3c3f')));
      rib.position.y = 0.4; rib.rotation.y = (i * Math.PI) / 4; b.group.add(rib);
    }
    const eq = shadowed(new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.05, 8, 64), plainMat('#3a3c3f')));
    eq.rotation.x = Math.PI / 2; eq.position.y = 0.4; b.group.add(eq);
    const gm = glowMat(); gm.wireframe = true;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), gm); core.position.y = 1.5; b.group.add(core);
    const orbit = [0, 1, 2].map((i) => { const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), glowMat())); b.group.add(m); return m; });
    b.update = (t) => {
      core.rotation.y = t * 0.8; core.rotation.x = t * 0.5;
      orbit.forEach((m, i) => { const a = t * 1.2 + (i * Math.PI * 2) / 3; m.position.set(Math.cos(a) * 1.25, 1.5 + Math.sin(a * 1.7) * 0.3, Math.sin(a) * 1.25); m.rotation.set(t, t * 1.3, 0); });
    };
  }

  // 7. SIGNAL TOWER: Contact. A lattice mast with a dish and waves rolling out of its tip.
  {
    const b = begin('contact', 'Contact', 0, -11, { focusY: 4.2, dist: 17, anchorY: 10.4 });
    solid(new THREE.CylinderGeometry(1.7, 1.8, 0.3, 40), '#e2e2de', 0, 0.15, 0);
    const H = 8.6, base = 1.05, top = 0.2;
    const hw = (y) => lerp(base, top, (y - 0.3) / (H - 0.3));
    const corners = (y) => { const w = hw(y); return [new THREE.Vector3(-w, y, -w), new THREE.Vector3(w, y, -w), new THREE.Vector3(w, y, w), new THREE.Vector3(-w, y, w)]; };
    const levels = [0.3, 2.2, 4.0, 5.8, 7.4, H];
    const cs = levels.map(corners);
    for (let c = 0; c < 4; c++) strut(cs[0][c], cs[cs.length - 1][c], 0.07, '#2e2f31');
    levels.forEach((_, li) => { if (li === 0) return; for (let c = 0; c < 4; c++) strut(cs[li][c], cs[li][(c + 1) % 4], 0.035, '#2e2f31'); });
    for (let li = 0; li < levels.length - 1; li++) for (let c = 0; c < 4; c++) strut(cs[li][c], cs[li + 1][(c + 1) % 4], 0.03, '#55585b');
    strut(new THREE.Vector3(0, H, 0), new THREE.Vector3(0, H + 1.4, 0), 0.05, '#2e2f31');
    const dish = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), plainMat('#f1f1ee', { side: THREE.DoubleSide })));
    dish.position.set(0.55, 6.6, 0); dish.rotation.z = -Math.PI / 2 + 0.5; b.group.add(dish);
    const tip = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), glowMat())); tip.position.y = H + 1.5; b.group.add(tip);
    const waves = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: ACCENT, wireframe: true, transparent: true, opacity: 0 }));
      m.position.y = H + 1.5; b.group.add(m); return m;
    });
    b.update = (t) => {
      waves.forEach((w, i) => { const f = (t * 0.45 + i / 3) % 1; w.scale.setScalar(0.3 + f * 2.5); w.material.opacity = (1 - f) * 0.45; });
    };
  }

  // ================================================================== FILLER CITY (the quiet background)
  cur = null;
  const mains = buildings.map((b) => b.group.position);
  const fillerWalls = ['#efefeb', '#e4e4e0', '#d8d8d4'];
  let seed = 3;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let gx = -13.2; gx <= 13.3; gx += 2.7) {
    for (let gz = -13.2; gz <= 13.3; gz += 2.7) {
      if (Math.abs(gx) < 2.3 || Math.abs(gz) < 2.3) continue;
      if (mains.some((p) => Math.hypot(p.x - gx, p.z - gz) < 4.9)) continue;
      const w = 1.5 + rand() * 0.7, d = 1.5 + rand() * 0.7, h = 0.8 + rand() * 2.6;
      box(w, h, d, { wall: fillerWalls[Math.floor(rand() * 3)], glass: '#a9b0b5', seed: 20 + Math.floor(rand() * 5), lit: 0.3, roof: '#e2e2de' }, gx + (rand() - 0.5) * 0.4, h / 2, gz + (rand() - 0.5) * 0.4, root);
    }
  }
  // maquette trees on the plazas
  const treeMat = new THREE.MeshStandardMaterial({ color: '#f3f3ef', roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#8d8d88', roughness: 0.9 });
  const trees = []; // kept so a festival can dress them up
  [[-3.3, 3.3], [3.3, 3.3], [-3.3, -3.3], [3.3, -3.3], [-2.4, 12.4], [2.4, 12.4], [-2.4, -12.4], [2.4, -12.4], [-11.5, 0.2], [11.5, 0.2], [-5, -8.8], [5, -8.8], [-5, 8.8], [5, 8.8], [-12, -11.5], [12, 11.5]].forEach(([x, z]) => {
    const s = 0.8 + rand() * 0.4;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5 * s, 6), trunkMat); tr.position.set(x, 0.25 * s, z); root.add(tr);
    const cr = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.38 * s, 12, 10), treeMat)); cr.position.set(x, 0.75 * s, z); root.add(cr);
    trees.push({ x, z, s, trunk: tr, crown: cr });
  });

  // ------------------------------------------------------------------ night lighting
  // a soft round glow, used for halos, light pools and headlight beams
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.28, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const halos = [];
  const lights = [];
  const halo = (parent, x, y, z, size, color, night, day = 0) => {
    const m = new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: day });
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.setScalar(size);
    parent.add(s);
    halos.push({ m, s, size, night, day, phase: Math.random() * 6 });
  };
  const point = (parent, x, y, z, color, night, dist = 14) => {
    const l = new THREE.PointLight(color, 0, dist, 2); l.position.set(x, y, z);
    parent.add(l); lights.push({ l, night });
  };
  const bg = (id) => buildings.find((b) => b.id === id).group;
  // glowing tips on the landmarks, plus a coloured light that spills onto the street at night
  halo(bg('about'), 0, 10.35, 0, 2.6, '#ff6a3d', 1.0, 0.1);
  halo(bg('about'), 0, 6.95, 0, 4.2, '#ff6a3d', 0.4);
  halo(bg('deloitte'), 0, 10.2, 0, 1.8, '#ff6a3d', 0.9, 0.05);
  halo(bg('deloitte'), 0, 5.0, 0, 4.4, '#ff6a3d', 0.35);
  halo(bg('tcs'), 1.8, 3.4, 0.3, 2.6, '#ff6a3d', 0.7);
  halo(bg('skills'), 0, 5.0, 0, 6, '#ff6a3d', 0.5);
  halo(bg('academy'), 0.25, 4.9, 0.1, 1.8, '#ff6a3d', 0.8);
  halo(bg('lab'), 0, 1.5, 0, 4.4, '#ff6a3d', 0.9, 0.08);
  halo(bg('contact'), 0, 10.1, 0, 3.4, '#ff6a3d', 1.0, 0.1);
  point(bg('about'), 0, 7.4, 0, '#ff7a45', 26);
  point(bg('deloitte'), 0, 5.4, 0, '#ff8a55', 18);
  point(bg('tcs'), 1.8, 3.6, 0.3, '#ff8a55', 12);
  point(bg('skills'), 0, 5.4, 0, '#ff7a45', 22);
  point(bg('academy'), 0, 1.4, 2.2, '#ffcf9a', 14);
  point(bg('lab'), 0, 1.8, 0, '#ff7a45', 22);
  point(bg('contact'), 0, 9.9, 0, '#ff7a45', 30, 16);

  // street lamps along both avenues: instanced poles and heads, a halo and a pool of light on the road
  const lampPos = [];
  [-9, -6, 6, 9].forEach((v) => [-1.75, 1.75].forEach((s) => { lampPos.push([s, v]); lampPos.push([v, s]); }));
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#3a3c3f', roughness: 0.7 }), lampPos.length);
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: '#fff0d0', emissive: '#ffc77a', emissiveIntensity: 0.1, roughness: 0.4 });
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), lampHeadMat, lampPos.length);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffb468', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const poolGeo = new THREE.PlaneGeometry(2.8, 2.8); poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampPos.length);
  const mtx = new THREE.Matrix4();
  lampPos.forEach(([x, z], i) => {
    poles.setMatrixAt(i, mtx.makeTranslation(x, 0.55, z));
    heads.setMatrixAt(i, mtx.makeTranslation(x, 1.15, z));
    pools.setMatrixAt(i, mtx.makeTranslation(x, 0.07, z));
    halo(root, x, 1.2, z, 0.95, '#ffc77a', 0.9);
  });
  poles.castShadow = true; heads.castShadow = false;
  root.add(poles, heads, pools);

  // cars on the two avenues, with head and tail lights and a beam on the road at night
  const carGeo = new THREE.BoxGeometry(0.55, 0.2, 0.28);
  const carMats = [new THREE.MeshStandardMaterial({ color: '#f4f4f1' }), new THREE.MeshStandardMaterial({ color: '#2f3033' }), new THREE.MeshStandardMaterial({ color: '#ff5b1f' })];
  const bulbGeo = new THREE.BoxGeometry(0.05, 0.06, 0.07);
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffe2a0', emissiveIntensity: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ff3a2a', emissive: '#ff2a1a', emissiveIntensity: 0.2 });
  const beamMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffe3a8', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const beamGeo = new THREE.PlaneGeometry(1.1, 0.55); beamGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 9; i++) {
    const m = shadowed(new THREE.Mesh(carGeo, carMats[i % 3]));
    const alongZ = i % 2 === 0;
    const dir = i % 4 < 2 ? 1 : -1;
    [-0.08, 0.08].forEach((zz) => {
      const h = new THREE.Mesh(bulbGeo, headMat); h.position.set(0.28, 0.02, zz); m.add(h);
      const tl = new THREE.Mesh(bulbGeo, tailMat); tl.position.set(-0.28, 0.02, zz); m.add(tl);
    });
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0.85, -0.07, 0); m.add(beam);
    cars.push({ m, alongZ, dir, off: i * 3.1, speed: 1.2 + (i % 3) * 0.35, lane: dir * 0.55 });
    root.add(m);
  }

  // ------------------------------------------------------------------ clouds
  // low-poly puffs that drift past the edges of the model. They stay off the city itself so they never
  // hide a building, and each one fades out when the camera gets close to it.
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = [];
  const cloudDay = new THREE.Color('#ffffff'), cloudNight = new THREE.Color('#9d9da5');
  for (let i = 0; i < 9; i++) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, transparent: true, depthWrite: false });
    const g = new THREE.Group();
    const n = 5 + (i % 3);
    for (let j = 0; j < n; j++) {
      const k = Math.abs(j - (n - 1) / 2);
      const p = new THREE.Mesh(cloudGeo, m);
      const r = 1.35 - k * 0.22 + (((i * 7 + j * 13) % 5) / 5) * 0.25;
      p.scale.set(r, r * 0.68, r * 0.9);
      p.position.set((j - (n - 1) / 2) * 1.45, r * 0.18 + (((i + j * 3) % 4) / 4) * 0.35, (((i * 5 + j * 11) % 7) / 7 - 0.5) * 1.1);
      g.add(p);
    }
    const size = 0.7 + (i % 4) * 0.18;
    const side = i === 8 ? 1 : -1; // almost all sit behind the city so they never cover it
    clouds.push({ g, m, size, speed: 0.22 + (i % 5) * 0.07, x0: -36 + i * 8.2, z: side * (19 + (i * 5) % 9), y: 8 + (i * 3) % 6 });
    root.add(g);
  }

  // ------------------------------------------------------------------ birds
  // two small flocks circling the city in V formation. They sleep (fade out) at night.
  const birdMat = new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.8, side: THREE.DoubleSide, flatShading: true, transparent: true });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.2, 0, 0, -0.16, 0, 0, -0.1, 0, 0.66]), 3));
  wingGeo.computeVertexNormals();
  const birds = [];
  const flocks = [
    { n: 7, rx: 19, rz: 16, y: 9, w: 0.2, dir: 1, ph: 0 },
    { n: 4, rx: 25, rz: 21, y: 13, w: 0.15, dir: -1, ph: 2.4 }
  ];
  flocks.forEach((f) => {
    for (let k = 0; k < f.n; k++) {
      const out = new THREE.Group();
      const inner = new THREE.Group();
      const wr = new THREE.Mesh(wingGeo, birdMat);
      const wl = new THREE.Mesh(wingGeo, birdMat); wl.scale.z = -1;
      inner.add(wr, wl); out.add(inner);
      const rank = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
      birds.push({ out, inner, wr, wl, f, lag: rank * 0.07, off: k === 0 ? 0 : side * rank * 0.9, fl: k * 1.3, bob: k * 0.8 });
      root.add(out);
    }
  });

  // ------------------------------------------------------------------ night, per-frame update
  const skyDay = new THREE.Color(0xffffff), skyNight = new THREE.Color(0x9a9a9f);
  const gDay = new THREE.Color(0xd8d8d3), gNight = new THREE.Color(0x3c3c40);
  const sunDay = new THREE.Color(0xfff4e6), sunNight = new THREE.Color(0xc4c8d4);
  const sunPosDay = new THREE.Vector3(-14, 22, 12), sunPosNight = new THREE.Vector3(13, 15, -15);
  const cloudCol = new THREE.Color();
  let nightLevel = 0;
  function setNight(n) {
    windowMats.forEach((m) => { m.emissiveIntensity = n * 1.7; });
    glowMats.forEach((m) => { m.emissiveIntensity = 0.6 + n * 1.9; });
    tone.forEach(({ m, day, night }) => m.color.lerpColors(day, night, n));
    hemi.intensity = lerp(1.5, 0.85, n);
    hemi.color.lerpColors(skyDay, skyNight, n);
    hemi.groundColor.lerpColors(gDay, gNight, n);
    sun.intensity = lerp(2.8, 0.7, n);
    sun.color.lerpColors(sunDay, sunNight, n);
    sun.position.lerpVectors(sunPosDay, sunPosNight, n);
    fill.intensity = lerp(0.55, 0.15, n);
    lampHeadMat.emissiveIntensity = 0.1 + n * 2.6;
    poolMat.opacity = n * 0.55;
    beamMat.opacity = n * 0.5;
    headMat.emissiveIntensity = 0.2 + n * 2.4;
    tailMat.emissiveIntensity = 0.2 + n * 1.6;
    halos.forEach((h) => { h.m.opacity = lerp(h.day, h.night, n); });
    lights.forEach(({ l, night }) => { l.intensity = night * n; });
    nightLevel = n;
    cloudCol.lerpColors(cloudDay, cloudNight, n);
    clouds.forEach((c) => c.m.color.copy(cloudCol));
    birdMat.opacity = 1 - n;
    birds.forEach((b) => { b.out.visible = n < 0.98; });
  }
  setNight(0);

  const tint = new THREE.Color();
  function update(t, dt, cam) {
    buildings.forEach((b) => {
      b.hl += (b.target - b.hl) * Math.min(1, dt * 8);
      b.mats.forEach((m) => { tint.copy(m.userData.base).lerp(ACCENT, b.hl * 0.16); m.color.copy(tint); });
      b.group.position.y = b.hl * 0.1;
      if (b.update) b.update(t, dt);
    });
    halos.forEach((h) => { h.s.scale.setScalar(h.size * (1 + 0.07 * Math.sin(t * 1.8 + h.phase))); });
    cars.forEach((c) => {
      const L = 26;
      const p = ((t * c.speed * c.dir + c.off) % L + L) % L - L / 2;
      // the car's nose is +x, so turn it to face the way it is driving
      if (c.alongZ) { c.m.position.set(c.lane, 0.14, p); c.m.rotation.y = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else { c.m.position.set(p, 0.14, c.lane); c.m.rotation.y = c.dir > 0 ? 0 : Math.PI; }
    });

    // clouds drift along +x and wrap; they shrink in and out at the ends and fade near the camera
    clouds.forEach((c) => {
      const span = 84;
      const x = (((c.x0 + t * c.speed + span / 2) % span) + span) % span - span / 2;
      const edge = Math.min(1, Math.max(0, (span / 2 - Math.abs(x)) / 9));
      c.g.position.set(x, c.y + Math.sin(t * 0.3 + c.x0) * 0.25, c.z);
      c.g.scale.setScalar(c.size * (0.2 + 0.8 * edge));
      const d = cam ? c.g.position.distanceTo(cam.position) : 99;
      c.m.opacity = Math.min(1, Math.max(0, (d - 9) / 12)) * (0.5 + 0.5 * edge) * lerp(0.92, 0.55, nightLevel);
      c.g.visible = c.m.opacity > 0.01;
    });

    // birds follow an elliptical loop, wings beating, banking into the turn
    birds.forEach((b) => {
      if (!b.out.visible) return;
      const { f } = b;
      const a = f.ph + (t * f.w - b.lag) * f.dir;
      const cx = Math.cos(a), sz = Math.sin(a);
      const rx = f.rx + b.off, rz = f.rz + b.off;
      const y = f.y + Math.sin(t * 0.9 + b.bob) * 0.35;
      b.out.position.set(cx * rx, y, sz * rz);
      // shrink away when the camera is close, so a bird never fills the screen
      const near = cam ? Math.min(1, Math.max(0, (b.out.position.distanceTo(cam.position) - 16) / 16)) : 1;
      b.out.scale.setScalar(near);
      // heading = direction of travel along the ellipse
      const tx = -sz * rx * f.dir, tz = cx * rz * f.dir;
      b.out.rotation.y = Math.atan2(-tz, tx);
      b.inner.rotation.x = -0.28 * f.dir;
      b.inner.rotation.z = Math.sin(t * 1.6 + b.bob) * 0.06;
      const flap = Math.sin(t * 7 + b.fl) * 0.7;
      b.wr.rotation.x = -flap;
      b.wl.rotation.x = flap;
    });
  }

  return { root, buildings, trees, update, setNight };
}
