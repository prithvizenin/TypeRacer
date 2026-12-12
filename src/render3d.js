// Three.js renderer — same interface as old render.js: createRenderer(canvas) -> {resize, draw({cars})}
import * as THREE from '../node_modules/three/build/three.module.js';

const TRACK_LEN = 1000;          // world units for progress 0..1
const LANES_X = [-6.3, -2.1, 2.1, 6.3];
const ROAD_W = 17, SEG = 1000;   // road segments for scrolling stripes

// The 4 selectable models. Each: base paint colour, accent, and silhouette
// tweaks applied in makeCar (body/cabin/spoiler proportions + extras).
export const CAR_MODELS = [
  { id: 'falcon',  name: 'Falcon GT',   color: '#58a6ff', accent: '#ffffff', kind: 'gt' },
  { id: 'viper',   name: 'Viper X',     color: '#f778ba', accent: '#ffe45e', kind: 'muscle' },
  { id: 'comet',   name: 'Comet R',     color: '#3fb950', accent: '#10151c', kind: 'sport' },
  { id: 'tempest', name: 'Tempest S',   color: '#e3b341', accent: '#ff7b3d', kind: 'roadster' },
];

// Per-kind silhouette builders: each model gets its own body plan, cabin
// shape, stance and signature aero — readably different from the chase cam.
function applyModel(m, parts) {
  const { g, body, cabin, roof, spoiler, stripe, paint, accentMat, darkGlass, mirrors } = parts;
  const box = (w, h, d, mat, x, y, z, rx = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); if (rx) mesh.rotation.x = rx;
    mesh.castShadow = true; g.add(mesh); return mesh;
  };

  if (m.kind === 'gt') {
    // Falcon GT — classic fastback coupe: long hood, peaked roof, ducktail
    body.scale.set(1, 1, 1);
    cabin.position.set(0, 1.04, -0.55); cabin.scale.set(0.98, 1.05, 1.15);
    cabin.rotation.x = 0.12; // sloped fastback rear screen
    roof.position.set(0, 1.33, -0.62); roof.scale.set(1, 1, 0.9);
    spoiler.visible = false; // ducktail instead of a wing
    box(1.7, 0.14, 0.7, paint, 0, 0.78, -2.15, 0.22); // integrated ducktail lip
    stripe.scale.set(1, 1, 0.92);
  } else if (m.kind === 'muscle') {
    // Viper X — boxy muscle car: wide, tall, flat deck, shaker scoop, tiny lip
    body.scale.set(1.12, 1.22, 1.0); body.position.y = 0.6;
    cabin.scale.set(1.06, 1.3, 0.95); cabin.position.set(0, 1.12, -0.35);
    roof.position.set(0, 1.46, -0.45); roof.scale.set(1.05, 1.25, 0.95);
    spoiler.position.set(0, 1.04, -2.35); spoiler.scale.set(1.05, 0.7, 0.55); // stubby lip
    box(0.62, 0.3, 1.1, darkGlass, 0, 1.02, 0.9); // hood scoop / shaker
    box(0.8, 0.1, 0.5, paint, 0, 1.2, 1.35); // scoop opening rim
    for (const sx of [-1.08, 1.08]) box(0.16, 0.5, 2.2, chrome2(paint), sx, 0.72, -0.4); // side pipes (dark chrome)
    stripe.scale.set(1.5, 1, 1.0); stripe.position.y = 0.99;
  } else if (m.kind === 'sport') {
    // Comet R — low wedge supercar: slammed, cab-forward, huge wing, fins
    body.scale.set(0.95, 0.78, 1.08); body.position.y = 0.48;
    cabin.scale.set(0.88, 0.8, 1.3); cabin.position.set(0, 0.92, 0.25); // pushed forward
    roof.position.set(0, 1.14, 0.1); roof.scale.set(0.95, 0.9, 1.1);
    spoiler.position.set(0, 1.42, -2.5); spoiler.scale.set(1.15, 2.2, 1.25); // tall wing plane
    for (const sx of [-0.85, 0.85]) box(0.08, 0.55, 0.4, darkGlass, sx, 1.18, -2.45); // wing endplates/struts
    for (const sx of [-0.55, 0.55]) box(0.12, 0.34, 1.6, paint, sx, 0.86, -1.1); // dorsal fins to the wing
    box(1.7, 0.1, 1.3, darkGlass, 0, 0.22, 2.6); // big front splitter blade
    stripe.scale.set(0.7, 1, 1.1); stripe.position.y = 0.72;
  } else if (m.kind === 'roadster') {
    // Tempest S — open roadster: no roof, low windscreen, cockpit humps
    body.scale.set(0.98, 1.04, 0.97);
    cabin.visible = false; roof.visible = false; // genuinely open-top
    spoiler.visible = false;
    box(1.5, 0.5, 0.55, darkGlass, 0, 0.92, 0.62, -0.35); // raked windscreen frame
    box(1.34, 0.4, 0.08, darkGlass, 0, 1.02, 0.8, -0.35); // glass
    for (const sx of [-0.45, 0.45]) {
      const hump = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 1.3, 12, 1, false, 0, Math.PI), paint);
      hump.rotation.set(Math.PI / 2, 0, 0); hump.rotation.y = -Math.PI / 2;
      hump.position.set(sx, 0.82, -1.25); hump.castShadow = true; g.add(hump); // twin tonneau humps
    }
    box(0.9, 0.16, 0.5, darkGlass, 0, 0.86, -0.55); // cockpit tub opening
    for (const sx of [-0.35, 0.35]) box(0.5, 0.42, 0.18, darkGlass, sx, 1.0, -1.0); // seat backs
    // mirrors sit a touch wider/lower on the roadster
    for (const mir of mirrors) mir.position.set(Math.sign(mir.position.x) * 1.04, 1.08, 0.7);
    stripe.scale.set(1, 1, 0.9); stripe.position.set(0, 0.86, -0.2);
  }
  stripe.material = accentMat;

  function chrome2() { return darkGlass; }
}

function makeCar(color, isPlayer, model) {
  const g = new THREE.Group();
  // MeshStandardMaterial (not Physical): clearcoat doubles fragment cost on
  // the whole car. Glossy metalness reads nearly identical at chase distance.
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.28 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x10151c, metalness: 0.9, roughness: 0.12 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd7dde6, metalness: 1, roughness: 0.22 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.95 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xc9d2dc, metalness: 1, roughness: 0.3 });

  // chassis skirt (dark) gives the body a lower, planted stance
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 4.5), darkGlass);
  skirt.position.y = 0.3; g.add(skirt);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 4.4), paint);
  body.position.y = 0.55; body.castShadow = true; g.add(body);
  // light-catching shoulder crease along each flank
  for (const sx of [-0.97, 0.97]) {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 4.0), chrome);
    crease.position.set(sx, 0.62, 0); g.add(crease);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.3, 0.9), paint);
  nose.position.set(0, 0.42, 2.45); nose.rotation.x = -0.14; nose.castShadow = true; g.add(nose);
  // front splitter + rear diffuser (dark aero pieces)
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.5), darkGlass);
  splitter.position.set(0, 0.18, 2.75); g.add(splitter);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.22, 0.45), darkGlass);
  diffuser.position.set(0, 0.3, -2.3); g.add(diffuser);
  // mirrors
  const mirrors = [];
  for (const sx of [-0.98, 0.98]) {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), paint);
    mir.position.set(sx, 1.12, 0.55); g.add(mir); mirrors.push(mir);
  }
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.5, 2.0), darkGlass);
  cabin.position.set(0, 1.02, -0.35); cabin.castShadow = true; g.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.15), paint);
  roof.position.set(0, 1.3, -0.5); g.add(roof);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.5), paint);
  spoiler.position.set(0, 1.12, -2.35); spoiler.castShadow = true; g.add(spoiler);
  for (const sx of [-0.6, 0.6]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), darkGlass);
    strut.position.set(sx, 0.92, -2.35); g.add(strut);
  }
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 4.42), accentMat);
  stripe.position.set(0, 0.83, 0); g.add(stripe);

  if (model) applyModel(model, { g, body, cabin, roof, spoiler, stripe, paint, accentMat, darkGlass, mirrors });

  // headlights + taillights (emissive) with additive glow sprites
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffedb5, emissiveIntensity: 2.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 1.8 });
  function glowSprite(color, scale) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.85,
    }));
    spr.scale.set(scale, scale, 1);
    return spr;
  }
  const headGlows = [], tailGlows = [];
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.06), headMat);
    hl.position.set(sx, 0.62, 2.92); g.add(hl);
    const hg = glowSprite('rgba(255,240,190,0.9)', 1.5);
    hg.position.set(sx, 0.62, 3.05); g.add(hg); headGlows.push(hg);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.06), tailMat);
    tl.position.set(sx, 0.66, -2.22); g.add(tl);
    const tg = glowSprite('rgba(255,60,50,0.85)', 1.1);
    tg.position.set(sx, 0.66, -2.35); g.add(tg); tailGlows.push(tg);
  }

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 20);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12);
  for (const [wx, wz] of [[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]]) {
    const w = new THREE.Group();
    const t = new THREE.Mesh(wheelGeo, tyre); t.rotation.z = Math.PI / 2; t.castShadow = true; w.add(t);
    const h = new THREE.Mesh(hubGeo, rim); h.rotation.z = Math.PI / 2; w.add(h);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.36), rim);
      spoke.rotation.x = s * Math.PI / 3; w.add(spoke);
    }
    w.position.set(wx, 0.38, wz);
    g.add(w); wheels.push(w);
  }

  // neon underglow: soft additive plane under the car, paint-tinted;
  // brightens when boosting/NOS (driven in draw loop via underglowMat)
  const underglowMat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.2), underglowMat);
  underglow.rotation.x = -Math.PI / 2; underglow.position.y = 0.06;
  g.add(underglow);
  // chrome roof rail highlight — catches light as it crests
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.05, 0.14), chrome);
  roofTrim.position.set(0, 1.38, 0.35); g.add(roofTrim);
  // exhaust glow dot
  const exhaustGlow = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10),
    new THREE.MeshBasicMaterial({ color: 0xffa04d }));
  exhaustGlow.position.set(0.45, 0.42, -2.54); exhaustGlow.rotation.y = Math.PI;
  g.add(exhaustGlow);

  // turbo flame (cone, emissive, scaled when boosting)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.2, 12), flameMat);
  flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0.55, -3.3); flame.visible = false;
  g.add(flame);

  // soft blob shadow catcher look via a dark plane under car handled by real shadows

  const label = makeLabel(color, isPlayer);
  label.position.set(0, 2.5, 0);
  g.add(label);

  return { group: g, wheels, flame, label, tailMat, tailGlows, headGlows, underglowMat };
}

function makeLabel(colorHex, isPlayer) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const tex = new THREE.CanvasTexture(c);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(3.4, 1.28, 1);
  function drawLabel(name, wpm, place) {
    const ctx2 = c.getContext('2d');
    ctx2.clearRect(0, 0, 256, 96);
    ctx2.fillStyle = 'rgba(8,12,20,0.62)';
    ctx2.beginPath(); ctx2.roundRect(6, 4, 244, 88, 16); ctx2.fill();
    ctx2.strokeStyle = 'rgba(255,255,255,0.25)'; ctx2.lineWidth = 2;
    ctx2.beginPath(); ctx2.roundRect(6, 4, 244, 88, 16); ctx2.stroke();
    // colour dot + name
    ctx2.fillStyle = isPlayer ? '#e3b341' : colorHex; ctx2.beginPath(); ctx2.arc(30, 32, 10, 0, Math.PI * 2); ctx2.fill();
    ctx2.fillStyle = '#10151c'; ctx2.font = '900 13px system-ui'; ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
    ctx2.fillText(place || '', 30, 33);
    ctx2.textAlign = 'left'; ctx2.fillStyle = isPlayer ? '#ffd95e' : '#fff';
    ctx2.font = '800 25px Orbitron, system-ui, sans-serif';
    ctx2.fillText((name || '').slice(0, 14), 50, 33);
    // live WPM line
    ctx2.fillStyle = '#58a6ff'; ctx2.font = '700 21px Orbitron, system-ui, sans-serif';
    ctx2.fillText(typeof wpm === 'number' ? `${Math.round(wpm)} WPM` : '', 50, 68);
    tex.needsUpdate = true;
  }
  drawLabel(isPlayer ? 'YOU' : '', 0, '');
  spr.userData.setLabel = drawLabel;
  spr.userData.setText = (t, wpm) => drawLabel(t, wpm, spr.userData._place || '');
  return spr;
}

function checkerTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    x.fillStyle = (i + j) % 2 ? '#111' : '#f2f2f2'; x.fillRect(i * 16, j * 16, 16, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createRenderer(canvas) {
  // Perf: cap pixel ratio — at DPR 2 a 1080p canvas is 4x the pixels of
  // DPR 1 for almost no visible gain behind a chase cam; 1.5 is the sweet
  // spot. Antialias stays (MSAA on the default framebuffer is cheap).
  const isLowEnd = (navigator.hardwareConcurrency || 8) <= 4
    || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowEnd ? 1 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a3a5e);
  scene.fog = new THREE.Fog(0x3a4a6e, 140, 700);

  const camera = new THREE.PerspectiveCamera(62, 1.6, 0.1, 2000);

  // --- lights: sunset key + fill + ambient (raised so the scene reads brighter) ---
  const sun = new THREE.DirectionalLight(0xffc98a, 3.4);
  sun.position.set(-60, 90, -40);
  sun.castShadow = true;
  // 1024 shadow map: at chase-cam distance it reads the same and renders
  // its depth pass ~4x cheaper than 2048.
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.far = 320; sun.shadow.bias = -0.0004;
  scene.add(sun); scene.add(sun.target);
  scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x2a2118, 0.55));
  const fill = new THREE.DirectionalLight(0x6ea8ff, 0.5);
  fill.position.set(50, 30, 80); scene.add(fill);

  // --- sky dome gradient (big sphere, shader-less: vertex colors via canvas texture) ---
  {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#1a2c52'); gr.addColorStop(0.45, '#3a5a8c');
    gr.addColorStop(0.72, '#d97e55'); gr.addColorStop(0.88, '#ffab6e'); gr.addColorStop(1, '#f5c48d');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(c);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    sky.name = 'sky'; scene.add(sky);
    // sun disc glow
    const sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: (() => { const cc = document.createElement('canvas'); cc.width = cc.height = 256;
        const xx = cc.getContext('2d'); const gg = xx.createRadialGradient(128,128,10,128,128,128);
        gg.addColorStop(0,'rgba(255,240,200,1)'); gg.addColorStop(0.25,'rgba(255,200,120,0.8)'); gg.addColorStop(1,'rgba(255,160,80,0)');
        xx.fillStyle = gg; xx.fillRect(0,0,256,256); return new THREE.CanvasTexture(cc); })(),
      transparent: true, fog: false, depthWrite: false }));
    sunSpr.scale.set(500, 500, 1); sunSpr.position.set(-500, 180, -1100); sunSpr.name = 'sunSpr';
    scene.add(sunSpr);
  }

  // --- ground (desert plain with subtle speckle texture) ---
  function speckleTexture(base, spots, n = 900) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < n; i++) {
      x.fillStyle = spots[Math.floor(Math.random() * spots.length)];
      x.globalAlpha = 0.12 + Math.random() * 0.25;
      x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, TRACK_LEN + 1400),
    new THREE.MeshStandardMaterial({ map: speckleTexture('#9a7a56', ['#b08c60', '#866842', '#a9885f']), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, -(TRACK_LEN / 2) + 200);
  ground.receiveShadow = true; scene.add(ground);

  // --- road (asphalt texture: dark base + lighter aggregate speckle + seams) ---
  const roadTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#34383f'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = Math.random() < 0.5 ? '#3d424b' : '#2c3037';
      x.globalAlpha = 0.15 + Math.random() * 0.3;
      x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5);
    }
    x.globalAlpha = 0.35; x.fillStyle = '#23262c';
    x.fillRect(0, 0, 256, 3); // transverse seam
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 220);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, TRACK_LEN + 600),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, -(TRACK_LEN / 2) + 200);
  road.receiveShadow = true; scene.add(road);

  // edge lines (solid, emissive-ish white)
  for (const sx of [-ROAD_W / 2 + 0.35, ROAD_W / 2 - 0.35]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.35, TRACK_LEN + 600),
      new THREE.MeshStandardMaterial({ color: 0xf5f0e0, roughness: 0.6, emissive: 0x333026 }));
    line.rotation.x = -Math.PI / 2; line.position.set(sx, 0.03, -(TRACK_LEN / 2) + 200);
    line.receiveShadow = true; scene.add(line);
  }
  // lane dashes (instanced small planes that scroll via texture-less offset trick: use segments)
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x555044, roughness: 0.6 });
  const dashGeo = new THREE.PlaneGeometry(0.32, 4);
  const laneDashes = [];
  for (const lx of [-4.2, 0, 4.2]) {
    const inst = new THREE.InstancedMesh(dashGeo, dashMat, 110);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.userData.x = lx;
    scene.add(inst); laneDashes.push(inst);
  }
  const dummy = new THREE.Object3D();

  // side barriers / guardrail posts + red-white kerbs
  const kerbTex = checkerTexture(); kerbTex.repeat.set(1, 260);
  for (const sx of [-ROAD_W / 2 - 0.9, ROAD_W / 2 + 0.9]) {
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, TRACK_LEN + 400),
      new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7 }));
    kerb.position.set(sx, 0.11, -(TRACK_LEN / 2) + 200); kerb.receiveShadow = true; scene.add(kerb);
  }

  // --- scenery: mountains + cacti/rocks + palms, recycled along track ---
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a7a5c, roughness: 1, flatShading: true });
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f7a44, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3d8b4f, roughness: 0.9, side: THREE.DoubleSide });

  function scatter(make, count, range, margin = 12) {
    const items = [];
    for (let i = 0; i < count; i++) {
      const o = make();
      // scale first, then place: clearance accounts for the object's real
      // footprint at its final size, so scaled-up mountains can't reach the road.
      const s = 0.7 + Math.random() * 1.3; o.scale.setScalar(s);
      let half = 0;
      try { half = (new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).x) / 2; } catch {}
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = side * (ROAD_W / 2 + margin + half + Math.random() * range);
      o.position.set(x, 0, 120 - Math.random() * (TRACK_LEN + 500));
      o.rotation.y = Math.random() * Math.PI * 2;
      scene.add(o); items.push(o);
    }
    return items;
  }
  const mountains = scatter(() => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(14 + Math.random() * 22, 30 + Math.random() * 55, 5), rockMat);
    m.position.y = 14; return m;
  }, 26, 320, 30); // generous margin: mountain bases are wide
  const cacti = scatter(() => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 4.2, 8), cactusMat);
    trunk.position.y = 2.1; trunk.castShadow = true; g.add(trunk);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.8, 8), cactusMat);
      arm.position.set(s * 0.85, 2.4, 0); g.add(arm);
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 8), cactusMat);
      elbow.rotation.z = Math.PI / 2; elbow.position.set(s * 0.45, 1.65, 0); g.add(elbow);
    }
    return g;
  }, 34, 90);
  const palms = scatter(() => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 6.5, 7), trunkMat);
    trunk.position.y = 3.25; trunk.rotation.z = 0.12; trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 3.4), leafMat);
      leaf.position.set(0, 6.6, 0);
      leaf.rotation.set(-0.7, (i / 7) * Math.PI * 2, 0);
      leaf.translateY(1.4);
      g.add(leaf);
    }
    return g;
  }, 26, 70);
  // agave/rosette bushes + dry grass tufts for ground texture variety
  const agaveMat = new THREE.MeshStandardMaterial({ color: 0x5a8a72, roughness: 0.95, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xb39b62, roughness: 1, side: THREE.DoubleSide });
  const bushes = scatter(() => {
    const g = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.3, 5), agaveMat);
      const a = (i / 7) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3);
      leaf.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
      g.add(leaf);
    }
    return g;
  }, 40, 60);
  const tufts = scatter(() => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.7 + Math.random() * 0.4), grassMat);
      blade.position.set((Math.random() - 0.5) * 0.5, 0.35, (Math.random() - 0.5) * 0.5);
      blade.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
      g.add(blade);
    }
    return g;
  }, 60, 70);

  // start gantry + finish gantry
  function gantry(z, label, color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x30363f, metalness: 0.6, roughness: 0.4 });
    for (const sx of [-ROAD_W / 2 - 1.5, ROAD_W / 2 + 1.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), mat);
      post.position.set(sx, 4.5, 0); post.castShadow = true; g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 4, 1.4, 0.8), mat);
    beam.position.y = 8.6; beam.castShadow = true; g.add(beam);
    const texC = document.createElement('canvas'); texC.width = 1024; texC.height = 128;
    const xx = texC.getContext('2d');
    xx.fillStyle = color; xx.fillRect(0, 0, 1024, 128);
    xx.font = '900 64px system-ui, sans-serif'; xx.fillStyle = '#fff'; xx.textAlign = 'center'; xx.textBaseline = 'middle';
    xx.fillText(label, 512, 66);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + 2, 1.5),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(texC) }));
    panel.position.set(0, 8.6, 0.45); g.add(panel);
    const panel2 = panel.clone(); panel2.rotation.y = Math.PI; panel2.position.z = -0.45; g.add(panel2);
    // checkered banner strip under the beam + light boxes on the posts
    const chk = checkerTexture(); chk.repeat.set(10, 1);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 2, 0.5, 0.1),
      new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7 }));
    banner.position.set(0, 7.65, 0.42); g.add(banner);
    for (const sx of [-ROAD_W / 2 - 1.5, ROAD_W / 2 + 1.5]) {
      const lb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.25), mat);
      lb.position.set(sx, 9.6, 0); g.add(lb);
      const lampColors = [0xff3b30, 0xffcc00, 0x3fb950];
      lampColors.forEach((lc, li) => {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12),
          new THREE.MeshBasicMaterial({ color: lc }));
        lamp.position.set(sx, 10.05 - li * 0.45, 0.14); g.add(lamp);
      });
    }
    g.position.z = z;
    scene.add(g);
    return g;
  }
  gantry(6, '🏁 START', '#1f6feb');
  gantry(-TRACK_LEN, '🏁 FINISH', '#c62828');

  // distance boards every 200m (progress .2/.4/.6/.8), both sides, off-road
  function distanceBoard(prog) {
    const g = new THREE.Group();
    const label = `${Math.round((1 - prog) * 1000)}m`;
    const texC = document.createElement('canvas'); texC.width = 256; texC.height = 128;
    const xx = texC.getContext('2d');
    xx.fillStyle = '#141a24'; xx.fillRect(0, 0, 256, 128);
    xx.strokeStyle = '#e3b341'; xx.lineWidth = 8; xx.strokeRect(6, 6, 244, 116);
    xx.font = '900 58px Orbitron, system-ui'; xx.fillStyle = '#ffd95e';
    xx.textAlign = 'center'; xx.textBaseline = 'middle'; xx.fillText(label, 128, 68);
    for (const sx of [-ROAD_W / 2 - 6, ROAD_W / 2 + 6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 0.25),
        new THREE.MeshStandardMaterial({ color: 0x30363f, metalness: 0.6, roughness: 0.4 }));
      post.position.set(sx, 1.6, 0); post.castShadow = true; g.add(post);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(texC) }));
      board.position.set(sx, 3.4, 0); board.rotation.y = sx < 0 ? Math.PI / 5 : -Math.PI / 5;
      g.add(board);
    }
    g.position.z = -prog * TRACK_LEN;
    scene.add(g);
    return g;
  }
  [0.2, 0.4, 0.6, 0.8].forEach(distanceBoard);

  // finish line (checkered strip on road)
  const finTex = checkerTexture(); finTex.repeat.set(6, 1);
  const finLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 6),
    new THREE.MeshStandardMaterial({ map: finTex, roughness: 0.7 }));
  finLine.rotation.x = -Math.PI / 2; finLine.position.set(0, 0.04, -TRACK_LEN);
  finLine.receiveShadow = true; scene.add(finLine);
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
  startLine.rotation.x = -Math.PI / 2; startLine.position.set(0, 0.04, 0);
  scene.add(startLine);

  // clouds (billboard puffs)
  const clouds = [];
  {
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 8, 10, 8), cm);
        puff.position.set(j * 9 - 14, Math.random() * 3, Math.random() * 6);
        puff.scale.y = 0.45; g.add(puff);
      }
      g.position.set((Math.random() - 0.5) * 700, 70 + Math.random() * 70, -Math.random() * 1400);
      scene.add(g); clouds.push(g);
    }
  }

  // --- speed particles (wind streaks around player) ---
  const P_COUNT = isLowEnd ? 90 : 240;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(P_COUNT * 3);
  for (let i = 0; i < P_COUNT; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 26;
    pPos[i * 3 + 1] = 0.4 + Math.random() * 4;
    pPos[i * 3 + 2] = -Math.random() * 120;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0xcfe6ff, size: 0.22, transparent: true, opacity: 0,
  }));
  particles.frustumCulled = false;
  scene.add(particles);

  // --- wheel dust: puffs spawned at rear tyres, scale+fading as they drift back ---
  const D_COUNT = isLowEnd ? 50 : 120;
  const dGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(D_COUNT * 3);
  const dAge = new Float32Array(D_COUNT).fill(99);
  for (let i = 0; i < D_COUNT; i++) { dPos[i * 3 + 1] = -10; }
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({
    color: 0xd8b98a, size: 0.55, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  let dustCursor = 0;

  // --- car trails: coloured particles streaming behind each car ---
  const TRAIL_DEFS = {
    none:     { color: null, size: 0, opacity: 0 },
    binary:   { color: 0x3fb950, size: 0.5, opacity: 0.85 },
    flames:   { color: 0xff7b3d, size: 0.85, opacity: 0.9 },
    rainbow:  { color: 0xbc8cff, size: 0.55, opacity: 0.85, cycle: true },
    nitro:    { color: 0x58a6ff, size: 0.7, opacity: 0.95 },
  };
  const T_COUNT = isLowEnd ? 350 : 900;
  const tGeo = new THREE.BufferGeometry();
  const tPos = new Float32Array(T_COUNT * 3);
  const tCol = new Float32Array(T_COUNT * 3);
  const tAge = new Float32Array(T_COUNT).fill(99);
  const tSpeed = new Float32Array(T_COUNT); // world speed of emitter when spawned
  for (let i = 0; i < T_COUNT; i++) { tPos[i * 3 + 1] = -50; }
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  const trailPts = new THREE.Points(tGeo, new THREE.PointsMaterial({
    size: 0.55, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  trailPts.frustumCulled = false;
  scene.add(trailPts);
  let trailCursor = 0;
  const trailColor = new THREE.Color();
  function spawnTrail(x, y, z, def, worldSpeed) {
    if (!def || !def.color) return;
    const i = trailCursor = (trailCursor + 1) % T_COUNT;
    tPos[i * 3] = x + (Math.random() - 0.5) * 1.1;
    tPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
    tPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
    trailColor.setHex(def.cycle ? [0xff5b5b, 0xffb03a, 0xffe45e, 0x3fb950, 0x58a6ff, 0xbc8cff][Math.floor(Math.random() * 6)] : def.color);
    tCol[i * 3] = trailColor.r; tCol[i * 3 + 1] = trailColor.g; tCol[i * 3 + 2] = trailColor.b;
    tAge[i] = 0; tSpeed[i] = worldSpeed;
  }
  function updateTrails(dt) {
    for (let i = 0; i < T_COUNT; i++) {
      if (tAge[i] < 2) {
        tAge[i] += dt;
        tPos[i * 3 + 2] += (tSpeed[i] * 0.9 + 2) * dt; // stream backwards past camera
        tPos[i * 3 + 1] += dt * 0.8;
        if (tAge[i] > 1.1) tPos[i * 3 + 1] = -50;
      }
    }
    tGeo.attributes.position.needsUpdate = true;
    tGeo.attributes.color.needsUpdate = true;
  }

  // --- cars pool (created lazily per lane index, colours set on assign) ---
  const carPools = [];
  function getCar(i, colorHex, name, isPlayer, model) {
    const wantModel = model?.id || 'falcon';
    const want = new THREE.Color(colorHex).getHex();
    if (!carPools[i] || carPools[i]._modelId !== wantModel) {
      // (re)build this pool slot when the assigned model changes
      if (carPools[i]) scene.remove(carPools[i].group);
      carPools[i] = makeCar(want, isPlayer, model || CAR_MODELS[0]);
      carPools[i]._modelId = wantModel;
    }
    const c = carPools[i];
    if (c._paintHex !== want) {
      c._paintHex = want;
      c.group.traverse(o => { if (o.isMesh && o.material && o.material.metalness === 0.65) o.material.color.setHex(want); });
      if (c.underglowMat) c.underglowMat.color.setHex(want);
    }
    if (c._labelName !== name) { c._labelName = name; c.label.userData.setText(name, 0); }
    if (c.group.parent !== scene) scene.add(c.group);
    return c;
  }

  let lastNames = '';
  let smoothed = { camX: 0, camY: 7.5, camZ: 13, fov: 62 };

  function resize() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(320, r.width), h = Math.max(200, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function draw(state) {
    const cars = state.cars;
    const t = performance.now() / 1000;
    const player = cars.find(c => c.isPlayer) || cars[0];
    const pz = -((player?.x || 0) * TRACK_LEN);

    // recycle scenery behind camera to ahead (wrap along z relative to player)
    // Throttled to ~10x/sec and only touching objects that need wrapping —
    // spreading the full array keeps per-frame JS/allocation near zero.
    if (t - (draw._sceneryAt || 0) > 0.1) {
      draw._sceneryAt = t;
      const wrapZ = TRACK_LEN + 500;
      for (const arr of [cacti, palms, bushes, tufts, mountains]) {
        for (const o of arr) if (o.position.z > pz + 140) o.position.z -= wrapZ;
      }
    }

    // clouds drift slowly
    for (const cl of clouds) {
      if (cl.position.z > pz + 300) cl.position.z -= 1500;
      cl.position.x += Math.sin(t * 0.1 + cl.position.y) * 0.002;
    }

    // sky/sun follow camera so horizon stays put
    const skyObj = scene.getObjectByName('sky');
    if (skyObj) skyObj.position.set(0, 0, pz);
    const sunObj = scene.getObjectByName('sunSpr');
    if (sunObj) sunObj.position.set(-500, 180, pz - 1100);

    // lane dashes scroll with player progress
    const dashOffset = ((player?.x || 0) * TRACK_LEN) % 8;
    for (const inst of laneDashes) {
      for (let i = 0; i < 110; i++) {
        const z = pz + 40 - i * 8 + dashOffset;
        dummy.position.set(inst.userData.x, 0.035, z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }

    // sun shadow follows player
    sun.position.set(pz * 0 - 60, 90, pz - 40);
    sun.target.position.set(0, 0, pz);

    // cars
    let namesKey = '';
    cars.forEach((car, i) => {
      const c = getCar(i, car.color || '#888888', car.name || '', !!car.isPlayer, car.model || null);
      const z = -(car.x || 0) * TRACK_LEN;
      const x = LANES_X[i] ?? (i - (cars.length - 1) / 2) * 4.2;
      c.group.position.set(x, 0, z + ((car.stutterMs || 0) > 0 ? Math.sin(t * 55) * 0.06 : 0));
      // body lean/pitch from longitudinal accel (nose lifts accelerating, dives braking); stutter shudder on top
      const pitch = (car.pitch || 0) + ((car.stutterMs || 0) > 0 ? Math.sin(t * 40) * 0.02 : 0);
      c.group.rotation.x = pitch;
      c.group.rotation.z = (car.stutterMs || 0) > 0 ? Math.sin(t * 40) * 0.03 : 0;
      c.group.rotation.y = 0;
      // wheels spin + steer wobble by speed
      const spin = (car.speed || 0) * TRACK_LEN * 0.9;
      for (const w of c.wheels) w.rotation.x = -spin - ((player?.x || 0) * TRACK_LEN / 0.38 % (Math.PI * 2));
      // simpler: accumulate from z distance
      for (const w of c.wheels) w.rotation.x = z / 0.38;
      // brake lights flare when decelerating / stuttering (negative pitch = diving = braking)
      const braking = (car.pitch || 0) > 0.03 || (car.stutterMs || 0) > 0;
      if (c.tailMat) {
        c.tailMat.emissiveIntensity = braking ? 4.2 : 1.8;
        for (const tg of c.tailGlows) tg.material.opacity = braking ? 1 : 0.55;
      }
      // trail particles behind moving cars
      const tdef = TRAIL_DEFS[car.trail || 'none'];
      if (tdef && tdef.color && (car.speed || 0) > 0.004) {
        const n = car.isPlayer ? 3 : 1;
        for (let k = 0; k < n; k++) spawnTrail(x, 0.55, z + 2.3, tdef, (car.speed || 0) * TRACK_LEN);
      }
      // underglow intensity: idle glow, brighter when boosting, max on NOS
      if (c.underglowMat) {
        c.underglowMat.opacity = car.nosActive ? 0.95 : car.boosting ? 0.7 : 0.35 + Math.min(0.3, (car.speed || 0) * 4);
      }
      // flame
      c.flame.visible = !!car.boosting || !!car.nosActive;
      if (car.boosting) {
        const s = 1 + Math.sin(t * 30 + i) * 0.25 + Math.random() * 0.15;
        c.flame.scale.set(s, 1 + Math.random() * 0.5, s);
      }
      namesKey += (car.name || '') + '|';
    });
    // nameplates: name + live WPM + current place — refreshed ~4x/sec
    if (t - (updateNameplates._last || 0) > 0.25) {
      updateNameplates._last = t;
      const ranked = cars.map((car, i) => ({ car, i })).sort((a, b) => (b.car.x || 0) - (a.car.x || 0));
      ranked.forEach(({ car, i }, rank) => {
        const c = carPools[i]; if (!c) return;
        const place = String(rank + 1);
        const wpm = typeof car.wpm === 'number' ? car.wpm : null;
        c.label.userData._place = place;
        c.label.userData.setLabel(car.name || '', wpm, place);
      });
    }
    function updateNameplates() {}

    // --- chase camera: trails behind & above, gains height/distance with speed ---
    const px = LANES_X[0] ?? 0;
    const speedNorm = Math.min(1, (player?.speed || 0) * TRACK_LEN / 18); // ~0..1
    const targetPos = new THREE.Vector3(px * 0.55, 4.6 + speedNorm * 1.6 - (player?.boosting ? 0.5 : 0), pz + 12 + speedNorm * 4.5);
    const lookTarget = new THREE.Vector3(px * 0.4, 1.3, pz - 26);
    smoothed.camX += (targetPos.x - smoothed.camX) * 0.055;  // gentle lag = weighty follow
    smoothed.camY += (targetPos.y - smoothed.camY) * 0.05;
    smoothed.camZ += (targetPos.z - smoothed.camZ) * 0.09;
    const nosKick = player?.nosActive ? 14 : 0; // FOV kick when NOS fires
    const targetFov = 62 + speedNorm * 10 + (player?.boosting ? 6 : 0) + nosKick;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * 0.05;
      camera.updateProjectionMatrix();
    }
    camera.position.set(smoothed.camX, smoothed.camY, smoothed.camZ);
    // camera shake on boost/stutter
    if (player?.boosting) camera.position.y += Math.sin(t * 40) * 0.04;
    if ((player?.stutterMs || 0) > 0) camera.position.x += Math.sin(t * 50) * 0.08;
    camera.lookAt(lookTarget);

    // wheel dust: spawn behind player rear tyres while moving, drift back + up, fade with age
    {
      const dArr = dGeo.attributes.position.array;
      const pSpeed = (player?.speed || 0) * TRACK_LEN;
      if (pSpeed > 2) {
        for (let k = 0; k < 2; k++) {
          const i = dustCursor = (dustCursor + 1) % D_COUNT;
          const side = k === 0 ? -0.95 : 0.95;
          dArr[i * 3] = px + side + (Math.random() - 0.5) * 0.3;
          dArr[i * 3 + 1] = 0.25;
          dArr[i * 3 + 2] = pz + 1.6;
          dAge[i] = 0;
        }
      }
      for (let i = 0; i < D_COUNT; i++) {
        if (dAge[i] < 10) {
          dAge[i] += 0.016;
          dArr[i * 3 + 2] += 0.016 * (pSpeed * 0.55 + 1.5);
          dArr[i * 3 + 1] += 0.016 * 1.2;
          if (dAge[i] > 1.4) dArr[i * 3 + 1] = -10;
        }
      }
      dGeo.attributes.position.needsUpdate = true;
      dust.material.opacity = 0.16 + speedNorm * 0.4;
    }
    updateTrails(0.016);

    // speed particles: visible scaled by speed, streaming backwards relative to player
    const pMat = particles.material;
    pMat.opacity = Math.max(0, Math.min(0.9, speedNorm * 1.2 - 0.12));
    if (pMat.opacity > 0.01) {
      const arr = pGeo.attributes.position.array;
      const vz = (player?.speed || 0) * TRACK_LEN * 0.016 + 2;
      for (let i = 0; i < P_COUNT; i++) {
        arr[i * 3 + 2] += vz;
        if (arr[i * 3 + 2] > 20) {
          arr[i * 3] = px + (Math.random() - 0.5) * 24;
          arr[i * 3 + 1] = 0.3 + Math.random() * 4.5;
          arr[i * 3 + 2] = pz - 100 - Math.random() * 30;
        }
      }
      pGeo.attributes.position.needsUpdate = true;
      particles.position.set(0, 0, 0);
    }

    renderer.render(scene, camera);
  }

  resize();
  return { resize, draw, _three: { renderer, scene, camera } };
}
