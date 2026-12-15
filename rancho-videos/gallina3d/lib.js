// Biblioteca 3D: texturas procedurales, gallina/gallo detallado, anatomía y utilidades
import * as THREE from 'three';

export const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const easeOut = (x) => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
export const back = (x) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- texturas ----------
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let _feather;
export function featherTex() {
  if (_feather) return _feather;
  _feather = canvasTex(128, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const path = () => { x.beginPath(); x.moveTo(w / 2, 2); x.bezierCurveTo(w * 1.02, h * 0.18, w * 0.98, h * 0.62, w / 2, h - 2); x.bezierCurveTo(w * 0.02, h * 0.62, -w * 0.02, h * 0.18, w / 2, 2); x.closePath(); };
    path(); const g = x.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, '#9a9a9a'); g.addColorStop(0.55, '#e4e4e4'); g.addColorStop(0.82, '#ffffff'); g.addColorStop(1, '#6a6a6a'); x.fillStyle = g; x.fill();
    x.save(); path(); x.clip();
    x.strokeStyle = 'rgba(0,0,0,0.20)'; x.lineWidth = 1.2;
    for (let i = 0; i < 46; i++) { const y = h - 6 - i * 5.3; x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w * 0.02, y - 34); x.moveTo(w / 2, y); x.lineTo(w * 0.98, y - 34); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,0.14)'; for (let i = 0; i < 40; i++) { const y = h - 10 - i * 6; x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w * 0.1, y - 28); x.moveTo(w / 2, y); x.lineTo(w * 0.9, y - 28); x.stroke(); }
    x.restore();
    x.strokeStyle = 'rgba(60,40,20,0.7)'; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, h - 2); x.lineTo(w / 2, 6); x.stroke();
  }, false);
  return _feather;
}
export function glowTex(color = '255,230,170') {
  return canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.35, `rgba(${color},0.45)`); g.addColorStop(1, `rgba(${color},0)`); x.fillStyle = g; x.fillRect(0, 0, w, h); });
}
export function labelSprite(name, sub, col = '#facd3c', hpx = 70) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 200; const x = c.getContext('2d');
  x.font = 'bold 70px Poppins'; const w = Math.max(x.measureText(name).width, sub ? x.measureText(sub).width * 0.62 : 0) + 80;
  x.fillStyle = 'rgba(14,22,16,0.9)'; x.strokeStyle = col; x.lineWidth = 6; x.beginPath(); x.roundRect(384 - w / 2, 12, w, sub ? 176 : 120, 30); x.fill(); x.stroke();
  x.textAlign = 'center'; x.fillStyle = '#f6efe2'; x.fillText(name, 384, 92); if (sub) { x.font = 'bold 44px AP'; x.fillStyle = col; x.fillText(sub, 384, 150); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); s.renderOrder = 20;
  s.userData.aspect = 768 / 200; s.userData.h = hpx; return s;
}
export function setSpriteSize(s, worldH) { s.scale.set(worldH * s.userData.aspect, worldH, 1); }

// ---------- plumas instanciadas ----------
export function featherMesh(count, w, h, color = 0xffffff) {
  const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.MeshStandardMaterial({ map: featherTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78, metalness: 0.02 });
  const m = new THREE.InstancedMesh(geo, mat, count); m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m;
}
const _m = new THREE.Matrix4(), _c = new THREE.Color();
// coloca una pluma en p, con normal n, apuntando hacia t (cola), levantada ang radianes
export function placeFeather(mesh, i, p, n, t, ang, scale, col) {
  const nn = n.clone().normalize(); let tt = t.clone().sub(nn.clone().multiplyScalar(t.dot(nn))).normalize();
  const ca = Math.cos(ang), sa = Math.sin(ang); const t2 = tt.clone().multiplyScalar(ca).add(nn.clone().multiplyScalar(sa)).normalize();
  const n2 = nn.clone().multiplyScalar(ca).sub(tt.clone().multiplyScalar(sa)).normalize(); const b = new THREE.Vector3().crossVectors(t2, n2).normalize();
  _m.makeBasis(b.multiplyScalar(scale), t2.clone().multiplyScalar(scale), n2);
  const half = mesh.geometry.parameters.height * 0.5 * scale; const pos = p.clone().add(t2.clone().multiplyScalar(half * 0.78)).add(nn.clone().multiplyScalar(0.012));
  _m.setPosition(pos); mesh.setMatrixAt(i, _m); if (col) { _c.set(col); mesh.setColorAt(i, _c); }
}

// ---------- cinta con forma de pluma (cola) ----------
export function ribbon(len, wid, bend, curl, seg = 16) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg; const x = u * len; const y = bend * u * u * len + curl * Math.pow(u, 3) * len * -1; const wv = wid * Math.sin(Math.PI * Math.pow(u, 0.7)) * (1 - 0.15 * u) + 0.012;
    pos.push(x, y, -wv, x, y, wv); uv.push(u, 0, u, 1);
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- AVE (gallina / gallo) ----------
export function makeBird(o = {}) {
  const P = Object.assign({ body: 0x9a5a2a, tip: 0x5a2c12, neck: 0xc8741e, tail: 0x3a2412, sex: 'hen', seed: 3 }, o);
  const R = rnd(P.seed); const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  const mat = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  // cuerpo base (elipsoide)
  const AX = 1.55, AY = 1.12, AZ = 1.0, BY = 1.55;
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat(P.body, 0.9)); core.scale.set(AX, AY, AZ); core.position.y = BY; core.castShadow = true; body.add(core);
  // plumas del cuerpo
  const NB = 900, fb = featherMesh(NB, 0.42, 0.62); body.add(fb); const gold = (Math.PI * (3 - Math.sqrt(5)));
  for (let i = 0; i < NB; i++) {
    const yy = 1 - (i + 0.5) / NB * 2, rr = Math.sqrt(1 - yy * yy), th = gold * i; const nx = Math.cos(th) * rr, ny = yy, nz = Math.sin(th) * rr;
    const p = V(nx * AX, BY + ny * AY, nz * AZ); const n = V(nx / AX, ny / AY, nz / AZ).normalize();
    if (nx > 0.55 && ny > -0.1) continue; // la zona del cuello se cubre con otras plumas
    const tail = V(-1, -0.35, 0); const col = new THREE.Color(P.body).lerp(new THREE.Color(P.tip), clamp(0.2 + 0.5 * R() + 0.25 * ny)); col.multiplyScalar(0.82 + 0.3 * (ny * 0.5 + 0.5));
    if (nx > 0.1 && ny < 0.2) col.lerp(new THREE.Color(0xe6b070), 0.35 + 0.2 * R());
    placeFeather(fb, i, p, n, tail, 0.18 + 0.12 * R(), 0.9 + 0.35 * R(), col);
  }
  fb.instanceColor.needsUpdate = true;
  // alas
  const wings = [];
  for (const side of [-1, 1]) {
    const wg = new THREE.Group(); wg.position.set(0.1, BY + 0.15, side * 0.86); body.add(wg); wings.push(wg);
    const wn = 90, wf = featherMesh(wn, 0.4, 0.95); wg.add(wf);
    for (let i = 0; i < wn; i++) {
      const row = Math.floor(i / 18), k = i % 18; const u = k / 17; const x = lerp(0.55, -0.95, u); const y = -0.1 - row * 0.14 - 0.25 * Math.sin(u * Math.PI) * 0.5 + (row === 0 ? 0.1 : 0);
      const p = V(x, y, side * (0.06 + row * 0.02)); const n = V(0, 0.12, side).normalize(); const t = V(-1, -0.28 - 0.35 * u, 0);
      const col = new THREE.Color(P.body).lerp(new THREE.Color(P.tip), 0.25 + row * 0.18 + R() * 0.2);
      placeFeather(wf, i, p, n, t, 0.06 + row * 0.02, 0.85 + 0.3 * (row === 0 ? 1 : 0.6) + 0.15 * R(), col);
    }
    wf.instanceColor.needsUpdate = true;
  }
  // cuello (cadena de esferas) + plumas
  const neckBase = V(0.95, BY + 0.55, 0), NS = 9, neckSph = [];
  for (let i = 0; i < NS; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat(P.neck, 0.9)); s.castShadow = true; body.add(s); neckSph.push(s); }
  const NH = 220, hk = featherMesh(NH, 0.26, 0.5); body.add(hk); const hkSeed = []; for (let i = 0; i < NH; i++) hkSeed.push([R(), R(), R()]);
  // cabeza
  const head = new THREE.Group(); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 24), mat(P.neck, 0.7)); skull.scale.set(1.08, 0.95, 0.9); skull.castShadow = true; head.add(skull);
  const beakM = mat(0xe8b43c, 0.45);
  const upper = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.46, 20), beakM); upper.rotation.z = -Math.PI / 2; upper.position.set(0.5, 0.0, 0); upper.scale.set(1, 1, 0.8); head.add(upper);
  const lowerPivot = new THREE.Group(); lowerPivot.position.set(0.28, -0.07, 0); head.add(lowerPivot);
  const lower = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 20), beakM); lower.rotation.z = -Math.PI / 2; lower.position.set(0.17, -0.02, 0); lower.scale.set(1, 1, 0.8); lowerPivot.add(lower);
  const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 10), mat(0xd04a5a, 0.5)); tongue.rotation.z = -Math.PI / 2; tongue.position.set(0.12, 0.0, 0); lowerPivot.add(tongue);
  for (const s of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), mat(0xe9a23a, 0.3)); eyeW.position.set(0.17, 0.1, s * 0.27); head.add(eyeW);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), mat(0x060606, 0.15)); eye.position.set(0.2, 0.105, s * 0.295); head.add(eye);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); hl.position.set(0.225, 0.13, s * 0.3); head.add(hl);
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), mat(P.sex === 'hen' ? 0xf4f0e6 : 0xf8f4ec, 0.5)); lobe.scale.set(0.8, 1.1, 0.4); lobe.position.set(-0.02, -0.12, s * 0.3); head.add(lobe);
  }
  // cresta (extruida con picos)
  const mkComb = () => {
    const sh = new THREE.Shape(); const pk = 5; sh.moveTo(-0.34, 0);
    for (let i = 0; i <= pk; i++) { const x = -0.34 + (0.68 * i) / pk; const h = 0.18 + 0.2 * Math.sin(Math.PI * i / pk); sh.lineTo(x, h * (i % 2 ? 0.72 : 1)); if (i < pk) sh.lineTo(x + 0.34 / pk, h * 0.45); }
    sh.lineTo(0.34, 0); sh.closePath();
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 10 }); eg.translate(0, 0, -0.05); return eg;
  };
  const combMat = new THREE.MeshStandardMaterial({ color: 0xd1253a, roughness: 0.35, metalness: 0.0 });
  const comb = new THREE.Mesh(mkComb(), combMat); comb.castShadow = true; comb.position.set(0.02, 0.28, 0); head.add(comb);
  const wattles = []; for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), combMat); w.position.set(0.3, -0.24, s * 0.07); head.add(w); wattles.push(w); }
  // cola
  const tail = new THREE.Group(); tail.position.set(-1.35, BY + 0.2, 0); body.add(tail);
  const tailMat = new THREE.MeshStandardMaterial({ color: P.tail, roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide });
  const tailBlades = [];
  const NT = P.sex === 'hen' ? 9 : 13;
  for (let i = 0; i < NT; i++) {
    const a = lerp(-0.85, 0.85, i / (NT - 1)); const blade = new THREE.Mesh(ribbon(1, 0.16, 0.2, 0.2, 14), tailMat); blade.castShadow = true;
    blade.userData = { a, k: 0.9 + 0.2 * R() }; tail.add(blade); tailBlades.push(blade);
  }
  // patas
  const legMat = mat(0xd9b038, 0.55), legs = [];
  for (const s of [-1, 1]) {
    const lg = new THREE.Group(); lg.position.set(0.15, BY - 0.9, s * 0.38); body.add(lg); legs.push(lg);
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), mat(P.body, 0.9)); thigh.scale.set(1, 1.35, 0.8); thigh.position.set(0, 0.14, 0); lg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.9, 14), legMat); shin.position.set(0, -0.4, 0); shin.castShadow = true; lg.add(shin);
    for (let t = 0; t < 4; t++) { const a = (t < 3) ? lerp(-0.5, 0.5, t / 2) : Math.PI; const len = t < 3 ? 0.42 : 0.22; const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, len, 10), legMat); toe.rotation.z = Math.PI / 2; toe.rotation.y = a; toe.position.set(Math.cos(a) * len * 0.5, -0.84, Math.sin(a) * len * 0.5); toe.castShadow = true; lg.add(toe); }
    const spur = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 10), mat(0xc9b9a0, 0.5)); spur.rotation.z = Math.PI / 2 + 0.3; spur.position.set(-0.07, -0.5, 0); lg.add(spur); lg.userData.spur = spur;
  }
  const bird = {
    group: g, body, head, comb, wattles, tail: tail, tailBlades, wings, legs, upper, lowerPivot, BY, neckBase, neckSph, hk, hkSeed,
    set: { comb: 1, wattle: 1, spur: 0.2, tail: 1, crow: 0, bob: 0, peck: 0, look: 0, wing: 0, t: 0 },
    update() {
      const s = bird.set, t = s.t;
      // respiración
      core.scale.set(AX, AY * (1 + 0.012 * Math.sin(t * 2.2)), AZ);
      // cabeza: posición según crow / peck / look
      const crow = s.crow, pk = s.peck;
      const hp = V(lerp(1.55, 1.05, crow) + 0.45 * pk, lerp(BY + 1.25, BY + 1.95, crow) - 1.05 * pk + 0.04 * Math.sin(t * 2.2), 0);
      const nb = neckBase.clone(); const ctrl = V(lerp(1.55, 0.7, crow), lerp(BY + 0.9, BY + 1.25, crow), 0);
      const pts = []; for (let i = 0; i < NS; i++) { const u = i / (NS - 1); const a = nb.clone().lerp(ctrl, u), b = ctrl.clone().lerp(hp, u); const p = a.lerp(b, u); pts.push(p); const rr = lerp(0.52, 0.27, u); neckSph[i].position.copy(p); neckSph[i].scale.set(rr, rr, rr * 0.95); }
      head.position.copy(hp); head.rotation.set(0, s.look * 0.9, 0); head.rotation.z = lerp(-0.25, 0.55, crow) - 0.9 * pk;
      lowerPivot.rotation.z = -0.62 * crow * (0.55 + 0.45 * Math.sin(t * 18) * (crow > 0.2 ? 1 : 0)) - 0.03;
      // cresta/barbillas
      comb.scale.set(s.comb, s.comb, 1 + 0.4 * (s.comb - 1)); comb.position.y = 0.26 + 0.02 * s.comb; for (const w of wattles) w.scale.set(1, 1 + 1.6 * (s.wattle - 1) + 0.4, 1);
      // plumas del cuello (hackles)
      let k = 0; const dir = new THREE.Vector3();
      for (let i = 0; i < NH; i++) {
        const [r1, r2, r3] = hkSeed[i]; const u = 0.04 + 0.92 * r1; const idx = u * (NS - 1); const i0 = Math.floor(idx), i1 = Math.min(NS - 1, i0 + 1); const p = pts[i0].clone().lerp(pts[i1], idx - i0);
        dir.copy(pts[i1]).sub(pts[i0]).normalize(); const th = r2 * Math.PI * 2; const u1 = new THREE.Vector3().crossVectors(dir, V(0, 0, 1)).normalize(); const nrm = u1.multiplyScalar(Math.cos(th)).add(V(0, 0, Math.sin(th))).normalize(); const rad = lerp(0.52, 0.27, u) * 1.02; const pos = p.clone().add(nrm.clone().multiplyScalar(rad));
        const tdir = dir.clone().multiplyScalar(-1).add(nrm.clone().multiplyScalar(0.25)).normalize(); // las plumas caen hacia el cuerpo
        const col = new THREE.Color(P.neck).lerp(new THREE.Color(P.tip), 0.15 + 0.25 * r3); col.multiplyScalar(0.85 + 0.3 * r3);
        placeFeather(hk, k, pos, nrm, tdir, 0.25 + 0.15 * r3, 0.95 + 0.4 * r3 + (P.sex === 'rooster' ? 0.2 : 0), col); k++;
      }
      hk.instanceMatrix.needsUpdate = true; hk.instanceColor.needsUpdate = true;
      // cola
      tail.rotation.z = lerp(0.35, 0.75, clamp(s.tail - 1 + 0.5)) - 0.0 + 0.04 * Math.sin(t * 1.5) + 0.25 * crow;
      for (const bl of tailBlades) { const L = (P.sex === 'hen' ? 1.0 : 1.5) * lerp(0.9, 1.45, clamp(s.tail - 1)) * bl.userData.k; bl.scale.set(L, 1, 1); bl.rotation.z = 0.0; bl.rotation.y = bl.userData.a * 0.9; bl.rotation.x = 0.0; }
      // patas / espolones
      for (const lg of legs) { const sp = lg.userData.spur; sp.scale.set(1, 0.4 + 2.6 * s.spur, 1); sp.position.y = -0.5 + 0.0; }
      // alas
      wings.forEach((w, i) => { const sd = i ? 1 : -1; w.rotation.x = sd * (0.04 + 0.7 * s.wing + 0.18 * crow); w.rotation.z = 0.05 - 0.5 * s.wing; });
      body.position.y = 0.025 * Math.sin(t * 2.2) + 0.08 * crow; body.rotation.z = 0.08 * crow;
    },
  };
  bird.update(); return bird;
}

// ---------- ANATOMÍA ----------
export function makeAnatomy() {
  const grp = new THREE.Group(); const R = rnd(9);
  const std = (c, r = 0.55, e = 0x000000, ei = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, emissive: e, emissiveIntensity: ei });
  // cáscara translúcida del cuerpo
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ color: 0xe9b57a, transparent: true, opacity: 0.17, roughness: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  shell.scale.set(1.55, 1.12, 1.0); shell.position.y = 1.55; grp.add(shell);
  // ovario izquierdo (z negativo): estroma + folículos
  const ovL = new THREE.Group(); ovL.position.set(0.1, 1.85, -0.5); grp.add(ovL);
  const strL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), std(0xd88a8a, 0.7)); strL.scale.set(1.2, 0.8, 1); ovL.add(strL);
  const fol = [];
  for (let i = 0; i < 15; i++) { const a = R() * Math.PI * 2, b = (R() - 0.2) * 1.1; const r0 = 0.2; const sz = 0.05 + 0.11 * Math.pow(R(), 1.6) + (i === 0 ? 0.1 : 0); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), std(0xf6b81c, 0.35, 0xf0a010, 0.35)); const pos = V(Math.cos(a) * r0 * 1.2, Math.sin(b) * r0 * 0.9 - 0.05, Math.sin(a) * r0); m.position.copy(pos.multiplyScalar(1 + sz * 2.2)); m.userData = { sz, base: pos.clone() }; ovL.add(m); fol.push(m); }
  // ovario derecho (z positivo): vestigio -> ovotestis
  const gonR = new THREE.Group(); gonR.position.set(0.1, 1.85, 0.5); grp.add(gonR);
  const gBase = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), std(0xc9a29a, 0.65)); gonR.add(gBase);
  const gOv = new THREE.Group(); gonR.add(gOv); const gFol = [];
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), std(0xf6b81c, 0.35, 0xf0a010, 0.3)); const a = (i / 7) * Math.PI * 1.1 + 0.3; m.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.6 - 0.1, 0.25 + R() * 0.7); m.userData.sz = 0.18 + 0.18 * R(); gOv.add(m); gFol.push(m); }
  const gTe = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 10, 20), std(0xf4e4cc, 0.45)); gTe.rotation.z = Math.PI / 2.6; gTe.position.set(-0.1, -0.1, -0.5); gonR.add(gTe);
  // quiste (tumor) en el ovario izquierdo
  const cyst = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshStandardMaterial({ color: 0x5a1b4f, roughness: 0.25, metalness: 0.1, emissive: 0x2a0a26, emissiveIntensity: 0.6 })); cyst.position.set(-0.05, 0.05, -0.1); ovL.add(cyst);
  // oviducto (izquierdo): tubo en S + huevo que viaja
  const ovCurve = new THREE.CatmullRomCurve3([V(0.1, 1.7, -0.2), V(0.4, 1.4, -0.1), V(0.1, 1.15, 0.05), V(-0.4, 1.15, 0.1), V(-0.7, 1.3, 0.0), V(-0.9, 1.1, -0.05), V(-1.15, 1.0, 0)]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(ovCurve, 80, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xe58a9a, roughness: 0.5, transparent: true, opacity: 0.85 })); grp.add(tube);
  const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 22), std(0xf3e6cf, 0.45)); egg.scale.set(0.17, 0.21, 0.17); egg.rotation.z = Math.PI / 2; grp.add(egg);
  // cloaca
  const clo = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), std(0xd77a82, 0.6)); clo.position.set(-1.2, 1.0, 0); grp.add(clo);
  // otros órganos de contexto
  const gut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.5, 1.2, 0.4), V(0.1, 0.95, 0.3), V(-0.3, 1.05, 0.45), V(-0.6, 0.9, 0.3), V(-0.9, 1.0, 0.25)]), 50, 0.07, 10), std(0xc88f78, 0.7)); gut.material.transparent = true; gut.material.opacity = 0.55; grp.add(gut);
  const api = {
    group: grp, ovL, gonR, cyst, egg, shell,
    // activity: actividad del ovario izq (1 normal, 0 apagado); cyst 0..1; gon: crecimiento derecho 0..1; mix: 0 = vestigio, 1 = ovotestis (muestra ovario+testículo); eggT 0..1 posición; eggOn visible
    set: { activity: 1, cyst: 0, gon: 0.12, mix: 0, eggT: -1, t: 0, pulse: 0 },
    update() {
      const s = api.set, t = s.t;
      const a = s.activity; fol.forEach((m, i) => { const sz = m.userData.sz * lerp(0.3, 1, a) * (1 + 0.03 * Math.sin(t * 2 + i)); m.scale.setScalar(sz); const c = new THREE.Color(0xf6b81c).lerp(new THREE.Color(0x8c8678), 1 - a); m.material.color.copy(c); m.material.emissive.set(0xf0a010).multiplyScalar(a); });
      strL.material.color.set(0xd88a8a).lerp(new THREE.Color(0x8b7a7a), 1 - a);
      cyst.scale.setScalar(0.001 + 0.3 * s.cyst); cyst.visible = s.cyst > 0.01; cyst.position.y = 0.05 + 0.04 * Math.sin(t * 2);
      const gs = 0.1 + 0.34 * s.gon + 0.03 * Math.sin(t * 3) * s.gon; gBase.scale.setScalar(gs); gBase.material.color.set(0xc9a29a).lerp(new THREE.Color(0xe7b4a8), s.mix);
      gOv.visible = s.mix > 0.02; gOv.scale.setScalar(gs * s.mix * 1.15 + 0.001); gTe.visible = s.mix > 0.02; gTe.scale.setScalar(gs * s.mix * 1.0 + 0.001);
      gonR.rotation.y = 0; gonR.position.y = 1.85 + 0.0;
      // huevo en el oviducto
      egg.visible = s.eggT >= 0; if (egg.visible) { const u = clamp(s.eggT); const p = ovCurve.getPoint(u); egg.position.copy(p); const tg = ovCurve.getTangent(u); egg.rotation.z = Math.atan2(tg.y, tg.x); egg.scale.set(0.15 + 0.07 * u, 0.2 + 0.08 * u, 0.15 + 0.07 * u); }
    },
  };
  api.update(); return api;
}

// ---------- mundo: pasto, valla, granero, árboles ----------
export function makeGrass(count, area, seed = 5) {
  const R = rnd(seed); const g = new THREE.BufferGeometry();
  const pos = [0, 0, 0.03, 0, 0, -0.03, 0, 1, 0]; const col = [0.12, 0.3, 0.1, 0.12, 0.3, 0.1, 0.55, 0.8, 0.28];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0,1,0,0,1,0,0,1,0], 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip = vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);\ntransformed.x += sin(uTime*2.2+ip.x*0.7+ip.z*0.4)*position.y*position.y*0.25;\ntransformed.z += cos(uTime*1.7+ip.z*0.6)*position.y*position.y*0.12;'); };
  const m = new THREE.InstancedMesh(g, mat, count); const d = new THREE.Object3D(); const c = new THREE.Color();
  for (let i = 0; i < count; i++) { d.position.set((R() - 0.5) * area, 0, (R() - 0.5) * area); d.rotation.y = R() * 6.28; const s = 0.35 + R() * 0.75; d.scale.set(s, s * (0.8 + R() * 0.8), s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); { const v = 0.75 + R() * 0.5; c.setRGB(v * (0.9 + 0.2 * R()), v, v * 0.85); } m.setColorAt(i, c); }
  m.userData.uTime = uTime; m.frustumCulled = false; return m;
}
export function makeFence(n, spacing) {
  const g = new THREE.Group(); const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.9 });
  for (let i = 0; i < n; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 0.22), wood); p.position.set(i * spacing, 0.8, 0); p.castShadow = true; g.add(p); }
  for (const y of [0.55, 1.15]) { const r = new THREE.Mesh(new THREE.BoxGeometry(n * spacing, 0.14, 0.1), wood); r.position.set((n - 1) * spacing / 2, y, 0.08); r.castShadow = true; g.add(r); }
  return g;
}
export function makeBarn() {
  const g = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: 0x9a2f2a, roughness: 0.85 }), roof = new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.8 }), white = new THREE.MeshStandardMaterial({ color: 0xf0e8d8, roughness: 0.8 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(8, 4.4, 6), red); b.position.y = 2.2; b.castShadow = true; b.receiveShadow = true; g.add(b);
  const sh = new THREE.Shape(); sh.moveTo(-4.2, 0); sh.lineTo(4.2, 0); sh.lineTo(0, 2.6); sh.closePath();
  const gab = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 6.2, bevelEnabled: false }), roof); gab.position.set(0, 4.4, -3.1); gab.castShadow = true; g.add(gab);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3, 0.1), white); door.position.set(0, 1.5, 3.02); g.add(door);
  const x1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.4, 0.12), red); x1.position.set(0, 1.5, 3.1); x1.rotation.z = 0.7; g.add(x1); const x2 = x1.clone(); x2.rotation.z = -0.7; g.add(x2);
  return g;
}
export function makeTree(h = 4, seed = 1) {
  const R = rnd(seed); const g = new THREE.Group(); const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, h * 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9 })); trunk.position.y = h * 0.25; trunk.castShadow = true; g.add(trunk);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.28 + R() * 0.04, 0.5, 0.25 + R() * 0.1), roughness: 0.9 })); s.scale.setScalar(h * (0.3 + 0.12 * R())); s.position.set((R() - 0.5) * h * 0.5, h * 0.55 + R() * h * 0.3, (R() - 0.5) * h * 0.5); s.castShadow = true; g.add(s); }
  return g;
}
export function skyTex(top, mid, bot) {
  return canvasTex(8, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, w, h); });
}
