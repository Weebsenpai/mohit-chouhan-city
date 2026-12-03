import * as THREE from 'three';

// ---------------------------------------------------------------------------------------------------------
// Christmas. Every building gets its own idea, the same way it does in the normal city:
//   Hub Tower   wears a Santa hat            Deloitte tower   is a gift with a ribbon and a bow
//   Campus      has the big team tree        Stack Tower      is a stack of presents
//   Academy     hangs a wreath               Creative lab     is a snow globe
//   Signal mast is the tallest tree, wound in lights and topped with a star
// On top of that: snow caps on every roof, fairy lights on the roof edges, pines on the plazas, snowmen,
// falling snow, and Santa's sleigh crossing the sky now and then.
// Palette: red, warm gold and white. Change the constants below to re-colour everything.
// ---------------------------------------------------------------------------------------------------------

const RED = '#c8262b';
const GOLD = '#ffc24d';
const WARM = '#fff0d2';
const PINE = '#3d5a47';
const SNOW = '#fbfbf9';
const SNOW_NIGHT = '#c4c8d2';
const FLAKE_DAY = '#aeb4c0';
const FLAKE_NIGHT = '#ffffff';

const lerp = (a, b, t) => a + (b - a) * t;
const BULBS = [new THREE.Color(RED), new THREE.Color(GOLD), new THREE.Color(WARM)];

// ---------------------------------------------------------------- small textures and shaders
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const discTex = radialTexture([[0, 1], [0.42, 1], [0.52, 0], [1, 0]]); // a small solid bulb
const glowTex = radialTexture([[0, 1], [0.25, 0.35], [1, 0]]);         // its halo

// Snow runs entirely on the GPU: a flake's height is (start - time * speed) wrapped to the volume's height.
const SNOW_VERT = /* glsl */`
uniform float uTime, uScale, uSize, uH, uFadeY, uNear, uFar;
attribute float aSpeed;
attribute float aSeed;
varying float vFade;
void main() {
  vec3 p = position;
  p.y = mod(position.y - uTime * aSpeed, uH);
  p.x += sin(uTime * 0.6 + aSeed * 6.2831) * 0.45;
  p.z += cos(uTime * 0.5 + aSeed * 12.566) * 0.45;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uScale / d, 1.6, 12.0);
  vFade = smoothstep(uNear, uFar, d) * smoothstep(0.0, uFadeY, p.y) * (1.0 - smoothstep(uH - uFadeY, uH, p.y));
}`;
const SNOW_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.35, r) * uOpacity * vFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.09 : 0.2, a = (i * Math.PI) / 5 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
  g.center();
  return g;
}

export const christmas = {
  id: 'christmas',
  name: 'Christmas',
  greeting: 'Merry Christmas',
  window: { from: [12, 1], to: [1, 1] },

  build(city) {
    const nodes = [];   // everything this festival adds, so it can all be hidden at once
    const hidden = [];  // originals that are hidden while the festival is on (the round maquette trees)
    const stars = [];
    const sets = [];    // string lights, each with its own twinkle phase
    let enabled = true;
    let night = 0;
    const track = (o) => { nodes.push(o); return o; };
    const put = (parent, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); parent.add(o); return track(o); };
    const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
    const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
    const mesh = (geo, material, shadow = true) => { const m = new THREE.Mesh(geo, material); m.castShadow = shadow; m.receiveShadow = true; return m; };

    const snowMat = std(SNOW, { roughness: 1 });
    const redMat = std(RED);
    const goldMat = std(GOLD, { roughness: 0.5, metalness: 0.2 });
    const pineMat = std(PINE, { roughness: 1 });
    const woodMat = std('#6a5648');
    const coalMat = std('#232426');
    const starMat = std(GOLD, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0.5, roughness: 0.4 });
    const starGeo = starGeometry();
    const group = (id) => city.buildings.find((b) => b.id === id).group;
    const ownerOf = (o) => { while (o) { if (o.userData.bid) return o.userData.bid; o = o.parent; } return null; };

    // ------------------------------------------------------------ string lights
    // pts: [x, y, z, colourIndex]. One Points for the solid bulbs, one additive Points for the night glow.
    function lightSet(parent, pts) {
      if (!pts.length) return;
      const pos = new Float32Array(pts.length * 3), col = new Float32Array(pts.length * 3);
      pts.forEach(([x, y, z, ci], i) => { pos.set([x, y, z], i * 3); BULBS[ci % 3].toArray(col, i * 3); });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const core = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.36, map: discTex, vertexColors: true, transparent: true, depthWrite: false }));
      const glowMat = new THREE.PointsMaterial({ size: 1.5, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
      const glow = new THREE.Points(geo, glowMat);
      core.frustumCulled = glow.frustumCulled = false;
      parent.add(core, glow); track(core); track(glow);
      sets.push({ glowMat, phase: sets.length * 1.7 });
    }

    // lights along the four roof edges of a box (in its parent's coordinates)
    function roofLights(box, out, spacing = 0.32) {
      const { width: w, depth: d, height: h } = box.geometry.parameters;
      const y = h / 2 + 0.13, hx = w / 2 + 0.02, hz = d / 2 + 0.02;
      let k = out.length;
      [[-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [hx, hz, -hx, hz], [-hx, hz, -hx, -hz]].forEach(([x0, z0, x1, z1]) => {
        const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / spacing));
        for (let i = 0; i < n; i++) {
          const f = i / n;
          const v = new THREE.Vector3(lerp(x0, x1, f), y, lerp(z0, z1, f)).applyEuler(box.rotation).add(box.position);
          out.push([v.x, v.y, v.z, k++]);
        }
      });
    }

    // ------------------------------------------------------------ pieces
    function bow(parent, x, y, z, scale) {
      const g = new THREE.Group();
      [-1, 1].forEach((s) => {
        const loop = mesh(new THREE.SphereGeometry(0.2, 12, 8), redMat, false);
        loop.scale.set(1, 0.55, 0.45); loop.position.x = s * 0.2; loop.rotation.z = -s * 0.4; g.add(loop);
        const tail = mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), redMat, false);
        tail.position.set(s * 0.09, -0.2, 0); tail.rotation.z = s * 0.3; g.add(tail);
      });
      g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), redMat, false));
      g.scale.setScalar(scale);
      return put(parent, g, x, y, z);
    }

    // ribbon bands crossing over the roof and down all four sides of a box, like a wrapped present
    function wrap(box, color, band = 0.24) {
      const { width: w, depth: d, height: h } = box.geometry.parameters;
      const m = std(color);
      put(box, mesh(new THREE.BoxGeometry(band, h + 0.02, d + 0.03), m, false));
      put(box, mesh(new THREE.BoxGeometry(w + 0.03, h + 0.02, band), m, false));
    }

    function star(parent, x, y, z, scale) {
      const s = mesh(starGeo, starMat, false);
      s.scale.setScalar(scale);
      stars.push(s);
      return put(parent, s, x, y, z);
    }

    // a small pine, ~1.3 units tall at scale 1. Light positions are added to `pts` in the parent's coordinates.
    function pine(parent, x, z, s, pts, withStar = true) {
      const g = new THREE.Group();
      g.add(at(mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), woodMat, false), 0, 0.2, 0));
      [[0.46, 0.5, 0.52], [0.36, 0.44, 0.78], [0.26, 0.4, 1.0]].forEach(([r, h, y]) => {
        g.add(at(mesh(new THREE.ConeGeometry(r, h, 10), pineMat), 0, y, 0));
        const ch = h * 0.55;
        g.add(at(mesh(new THREE.ConeGeometry(r * 0.62 + 0.02, ch, 10), snowMat, false), 0, y + h / 2 - ch / 2 + 0.01, 0));
      });
      g.scale.setScalar(s);
      put(parent, g, x, 0, z);
      if (withStar) star(parent, x, 1.3 * s, z, 0.55 * s);
      for (let k = 0; k < 9; k++) {
        const f = k / 8, a = k * 2.3, rr = lerp(0.46, 0.1, f) * s;
        pts.push([x + Math.cos(a) * rr, lerp(0.36, 1.08, f) * s, z + Math.sin(a) * rr, k]);
      }
    }

    function snowman(x, z, rotY, s = 1) {
      const g = new THREE.Group();
      const ball = (r, y) => g.add(at(mesh(new THREE.SphereGeometry(r, 14, 10), snowMat), 0, y, 0));
      ball(0.26, 0.26); ball(0.19, 0.62); ball(0.13, 0.9);
      const nose = mesh(new THREE.ConeGeometry(0.025, 0.14, 8), std('#ff7a2e'), false);
      nose.rotation.z = -Math.PI / 2; nose.position.set(0.17, 0.9, 0); g.add(nose);
      [-1, 1].forEach((s2) => {
        const eye = mesh(new THREE.SphereGeometry(0.02, 6, 6), coalMat, false); eye.position.set(0.11, 0.94, s2 * 0.05); g.add(eye);
        const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5), woodMat, false);
        arm.position.set(0, 0.66, s2 * 0.28); arm.rotation.x = s2 * 0.9; g.add(arm);
      });
      const scarf = mesh(new THREE.TorusGeometry(0.115, 0.032, 8, 20), redMat, false);
      scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.8; g.add(scarf);
      g.add(at(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 14), coalMat, false), 0, 1.02, 0));
      g.add(at(mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 14), coalMat, false), 0, 1.1, 0));
      g.scale.setScalar(s); g.rotation.y = rotY;
      put(city.root, g, x, 0, z);
    }

    function gift(parent, x, z, size, body, ribbon, rotY = 0) {
      const g = new THREE.Group();
      g.add(at(mesh(new THREE.BoxGeometry(size, size, size), std(body)), 0, size / 2, 0));
      const m = std(ribbon);
      g.add(at(mesh(new THREE.BoxGeometry(size * 0.22, size + 0.012, size + 0.012), m, false), 0, size / 2, 0));
      g.add(at(mesh(new THREE.BoxGeometry(size + 0.012, size + 0.012, size * 0.22), m, false), 0, size / 2, 0));
      g.rotation.y = rotY;
      put(parent, g, x, 0.04, z);
    }

    // ------------------------------------------------------------ collect the buildings' boxes
    const boxes = [];
    city.root.traverse((o) => {
      if (o.isMesh && Array.isArray(o.material) && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height >= 0.6) boxes.push(o);
    });
    const byOwner = (id) => boxes.filter((b) => ownerOf(b) === id).sort((a, b) => a.position.y - b.position.y);
    const skillsBoxes = byOwner('skills');

    // ------------------------------------------------------------ snow on every roof
    boxes.forEach((box) => {
      // the lower floors of the stack tower sit under the next floor, so only the top one gets a cap
      if (skillsBoxes.includes(box) && box !== skillsBoxes[skillsBoxes.length - 1]) return;
      const { width: w, depth: d, height: h } = box.geometry.parameters;
      put(box, mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), snowMat, true), 0, h / 2 + 0.04, 0);
    });

    // ------------------------------------------------------------ fairy lights on the roof edges
    ['about', 'deloitte', 'tcs', 'academy'].forEach((id) => {
      const pts = [];
      byOwner(id).forEach((b) => roofLights(b, pts));
      lightSet(group(id), pts);
    });
    {
      const pts = [];
      boxes.forEach((b, i) => { if (!ownerOf(b) && i % 4 === 0) roofLights(b, pts, 0.36); }); // every fourth background block
      lightSet(city.root, pts);
    }

    // ------------------------------------------------------------ 1. Hub Tower: a Santa hat
    {
      const g = group('about');
      const top = byOwner('about').pop();
      const { width: w, height: h } = top.geometry.parameters;
      const topY = top.position.y + h / 2;
      const r = w / 2 + 0.1;
      put(g, mesh(new THREE.ConeGeometry(r, 1.55, 24), redMat), 0, topY + 0.1 + 0.775, 0);
      const brim = mesh(new THREE.TorusGeometry(r, 0.14, 10, 28), snowMat);
      brim.rotation.x = Math.PI / 2; put(g, brim, 0, topY + 0.14, 0);
      put(g, mesh(new THREE.SphereGeometry(0.27, 14, 12), snowMat), 0, topY + 1.72, 0);
    }

    // ------------------------------------------------------------ 2. Deloitte tower: a wrapped gift
    {
      const g = group('deloitte');
      const tower = byOwner('deloitte').pop();
      wrap(tower, RED, 0.3);
      bow(g, 0, 9.14, 0, 0.8);
    }

    // ------------------------------------------------------------ 3. Campus: the team tree in the courtyard
    {
      const g = group('tcs');
      const pts = [];
      pine(g, -0.6, 0.2, 1.9, pts);
      lightSet(g, pts);
      gift(g, -1.4, 1.1, 0.26, RED, GOLD, 0.4);
      gift(g, 0.1, 1.15, 0.2, '#f4f4f1', RED, -0.3);
    }

    // ------------------------------------------------------------ 4. Stack Tower: a stack of presents
    {
      const ribbons = [GOLD, RED, '#ffffff'];
      skillsBoxes.forEach((b, i) => wrap(b, ribbons[i % 3], 0.3));
      const top = skillsBoxes[skillsBoxes.length - 1];
      bow(top, 0, top.geometry.parameters.height / 2 + 0.2, 0, 1.5);
    }

    // ------------------------------------------------------------ 5. Academy: a wreath on the pediment
    {
      const g = group('academy');
      const wreath = mesh(new THREE.TorusGeometry(0.4, 0.1, 10, 32), pineMat);
      put(g, wreath, 0, 3.47, 1.48);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.3;
        put(g, mesh(new THREE.SphereGeometry(0.045, 8, 6), redMat, false), Math.cos(a) * 0.4, 3.47 + Math.sin(a) * 0.4, 1.58);
      }
      bow(g, 0, 3.13, 1.57, 0.7);
    }

    // ------------------------------------------------------------ 6. Creative lab: a snow globe
    function snowPoints({ count, radius, h, size, speed, near, far, fadeY }) {
      const pos = new Float32Array(count * 3), spd = new Float32Array(count), seed = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
        pos.set([Math.cos(a) * r, Math.random() * h, Math.sin(a) * r], i * 3);
        spd[i] = speed * (0.6 + Math.random() * 0.8); seed[i] = Math.random();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      const material = new THREE.ShaderMaterial({
        vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false,
        uniforms: { ...shared, uSize: { value: size }, uH: { value: h }, uFadeY: { value: fadeY }, uNear: { value: near }, uFar: { value: far }, uColor: { value: new THREE.Color(FLAKE_DAY) }, uOpacity: { value: 0.9 } }
      });
      const pts = new THREE.Points(geo, material);
      pts.frustumCulled = false;
      flakeMats.push(material);
      return pts;
    }
    const shared = { uTime: { value: 0 }, uScale: { value: 800 } };
    const flakeMats = [];
    {
      const g = group('lab');
      const globe = snowPoints({ count: 90, radius: 1.05, h: 1.15, size: 0.17, speed: 0.35, near: 1, far: 3, fadeY: 0.3 });
      put(g, globe, 0, 0.5, 0);
    }
    snowman(-3.1, 9.4, 0.5);
    snowman(3.2, 9.6, Math.PI - 0.6, 0.9);
    snowman(-2.9, -1.9, 0.9, 1.1);

    // ------------------------------------------------------------ 7. Signal mast: the tallest tree
    {
      const g = group('contact');
      const H = 8.6, pts = [];
      for (let k = 0; k < 74; k++) {
        const y = lerp(0.6, H - 0.1, k / 73);
        const hw = lerp(1.05, 0.2, (y - 0.3) / (H - 0.3)) * 1.18;
        const a = k * 0.85;
        pts.push([Math.cos(a) * hw, y, Math.sin(a) * hw, k]);
      }
      lightSet(g, pts);
      star(g, 0, H + 1.95, 0, 1.35);
    }

    // ------------------------------------------------------------ pines on the plazas, gifts beside the big trees
    {
      const pts = [];
      city.trees.forEach((t) => {
        t.crown.visible = false; hidden.push(t.crown);
        pine(city.root, t.x, t.z, t.s * 1.05, pts);
      });
      lightSet(city.root, pts);
      gift(city.root, 3.9, 3.0, 0.24, RED, '#ffffff', 0.5);
      gift(city.root, 3.55, 3.75, 0.18, '#f4f4f1', GOLD, -0.4);
      gift(city.root, -3.9, -3.0, 0.22, GOLD, RED, 0.2);
      gift(city.root, -3.6, 3.9, 0.2, '#f4f4f1', RED, 0.9);
    }

    // ------------------------------------------------------------ falling snow over the whole city
    {
      const snow = snowPoints({ count: 900, radius: 26, h: 30, size: 0.22, speed: 1.1, near: 5, far: 13, fadeY: 2 });
      snow.position.y = -1;
      snow.renderOrder = 5;
      track(snow); city.root.add(snow);
    }

    // ------------------------------------------------------------ Santa's sleigh
    const sleigh = new THREE.Group();
    const trail = [];
    {
      const b = new THREE.Group();
      b.add(at(mesh(new THREE.BoxGeometry(0.62, 0.16, 0.3), redMat, false), 0, 0.16, 0));
      b.add(at(mesh(new THREE.BoxGeometry(0.1, 0.3, 0.3), redMat, false), -0.3, 0.24, 0));
      b.add(at(mesh(new THREE.BoxGeometry(0.16, 0.22, 0.3), redMat, false), 0.36, 0.26, 0));
      [-1, 1].forEach((s) => b.add(at(mesh(new THREE.BoxGeometry(0.86, 0.035, 0.035), goldMat, false), 0.04, 0.03, s * 0.13)));
      b.add(at(mesh(new THREE.SphereGeometry(0.17, 10, 8), std('#8a6a4f'), false), -0.12, 0.34, 0));
      b.add(at(mesh(new THREE.SphereGeometry(0.085, 10, 8), redMat, false), 0.14, 0.34, 0));
      b.add(at(mesh(new THREE.SphereGeometry(0.05, 8, 8), snowMat, false), 0.14, 0.45, 0));
      sleigh.add(b);
      const deerMat = std('#6b5546');
      [1.15, 1.85].forEach((x, i) => {
        const d = new THREE.Group();
        d.add(mesh(new THREE.BoxGeometry(0.36, 0.17, 0.13), deerMat, false));
        d.add(at(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.1), deerMat, false), 0.22, 0.1, 0));
        [-1, 1].forEach((s) => d.add(at(mesh(new THREE.BoxGeometry(0.02, 0.14, 0.02), goldMat, false), 0.22, 0.24, s * 0.04)));
        [-0.12, 0.12].forEach((lx) => [-1, 1].forEach((s) => d.add(at(mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), deerMat, false), lx, -0.14, s * 0.04))));
        if (i === 1) d.add(at(mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshStandardMaterial({ color: '#ff3a2a', emissive: '#ff2a1a', emissiveIntensity: 1.4 }), false), 0.3, 0.1, 0));
        d.position.set(x, 0.3 + i * 0.03, 0);
        sleigh.add(d);
      });
      sleigh.add(at(mesh(new THREE.BoxGeometry(1.1, 0.012, 0.012), goldMat, false), 0.75, 0.28, 0));
      for (let i = 0; i < 10; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: GOLD, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
        s.position.set(-0.7 - i * 0.42, 0.22, 0); s.scale.setScalar(0.75 - i * 0.055);
        sleigh.add(s); trail.push(s);
      }
      sleigh.scale.setScalar(1.25);
      sleigh.visible = false;
      track(sleigh); city.root.add(sleigh);
    }

    // ------------------------------------------------------------ per-frame
    const camPos = new THREE.Vector3();
    function update(t, dt, cam) {
      if (!enabled) return;
      shared.uTime.value = t;
      shared.uScale.value = innerHeight * Math.min(devicePixelRatio, 2);
      sets.forEach((s) => { s.glowMat.opacity = night * (0.62 + 0.38 * Math.sin(t * 2.2 + s.phase)); });
      stars.forEach((s) => { s.rotation.y = t * 0.8; });
      starMat.emissiveIntensity = 0.5 + night * 1.6 + Math.sin(t * 3) * 0.12;

      const P = 38, run = 0.62, u = (t % P) / P;
      if (u < run && t > 0) {
        const f = u / run;
        sleigh.position.set(lerp(-46, 46, f), 15 + Math.sin(f * Math.PI * 2) * 2.2, -24 + Math.sin(f * Math.PI) * 9);
        sleigh.rotation.z = 0.12 * Math.cos(f * Math.PI * 2);
        const near = cam ? Math.min(1, Math.max(0, (sleigh.getWorldPosition(camPos).distanceTo(cam.position) - 10) / 14)) : 1;
        sleigh.scale.setScalar(1.25 * near);
        sleigh.visible = near > 0.01;
      } else sleigh.visible = false;
    }

    function setNight(n) {
      night = n;
      snowMat.color.set(SNOW).lerp(new THREE.Color(SNOW_NIGHT), n);
      flakeMats.forEach((m) => m.uniforms.uColor.value.set(FLAKE_DAY).lerp(new THREE.Color(FLAKE_NIGHT), n));
      trail.forEach((s) => { s.material.opacity = (0.3 + 0.7 * n) * 0.8; });
      sets.forEach((s) => { s.glowMat.opacity = n; });
    }

    function setEnabled(on) {
      enabled = on;
      nodes.forEach((o) => { o.visible = on; });
      hidden.forEach((o) => { o.visible = !on; });
      if (!on) sleigh.visible = false;
    }

    setNight(0);
    return { update, setNight, setEnabled };
  }
};
