// The surroundings of the campus: Pitt, the Cathedral of Learning, Schenley, Centre Avenue and Forbes west, from OpenStreetMap
// and USGS 3DEP lidar. Generated from the Oakland viewer; data/*.json come from tools/export_oakland.py.
export async function buildOakland({ THREE, mergeGeometries, renderer, parent, decks }) {
const get = async (f) => { const r = await fetch('oakland/' + f); if (!r.ok) throw new Error('oakland/' + f + ' ' + r.status); return r.json(); };
const [data, roofsL, wingsL, cathParts, bridgeList, spec] = await Promise.all(['area.json', 'roofs.json', 'wings.json', 'cathedral.json', 'bridges.json', 'facades.json'].map(get));
const T = data.terrain, BOX = data.box, scene = new THREE.Group(); parent.add(scene);
const breathe = () => new Promise((res) => setTimeout(res, 0)), pause = [];
const gh = (i, j) => T.h[Math.min(T.nz - 1, Math.max(0, j))][Math.min(T.nx - 1, Math.max(0, i))];
const terrAt = (x, z) => { const fi = (x - T.x0) / T.step, fj = (z - T.z0) / T.step, i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, tz = fj - j; return gh(i, j) * (1 - tx) * (1 - tz) + gh(i + 1, j) * tx * (1 - tz) + gh(i, j + 1) * (1 - tx) * tz + gh(i + 1, j + 1) * tx * tz; };
const BR = bridgeList;
for (const br of BR) { const dx = br.B[0] - br.A[0], dz = br.B[1] - br.A[1]; br.L = Math.hypot(dx, dz); br.u = [dx / br.L, dz / br.L]; br.n = [-br.u[1], br.u[0]]; const bank = (p, s) => Math.max(...[0, 4, 8].map((d) => terrAt(p[0] + br.u[0] * d * s, p[1] + br.u[1] * d * s))); br.ya = br.style === 'plain' || br.name === 'Panther Hollow Bridge' ? bank(br.A, -1) : terrAt(...br.A); br.yb = br.style === 'plain' || br.name === 'Panther Hollow Bridge' ? bank(br.B, 1) : terrAt(...br.B);
  br.t = (x, z) => ((x - br.A[0]) * br.u[0] + (z - br.A[1]) * br.u[1]) / br.L; br.y = (x, z) => br.ya + (br.yb - br.ya) * Math.max(0, Math.min(1, br.t(x, z)));
  const ws = br.p.map(([x, z]) => (x - br.A[0]) * br.n[0] + (z - br.A[1]) * br.n[1]); br.w0 = Math.min(...ws) + 0.4; br.w1 = Math.max(...ws) - 0.4; }
const groundAt = terrAt;
for (const br of BR) { const half = Math.max(1, (br.w1 - br.w0) / 2 - 0.4), m = (br.w0 + br.w1) / 2, ox = br.n[0] * m, oz = br.n[1] * m;
  decks.push({ ax: br.A[0] + ox, az: br.A[1] + oz, bx: br.B[0] + ox, bz: br.B[1] + oz, ya: br.ya, yb: br.yb, half, len: br.L }); }
const W = (T.nx - 1) * T.step, Hh = (T.nz - 1) * T.step;
// ground texture painted from the map: land use, water, roads and paths
const CW = Math.min(4096, renderer.capabilities.maxTextureSize), CH = Math.round(CW * Hh / W), cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const g = cv.getContext('2d'), sx = CW / W;
const px = ([x, z]) => [(x - T.x0) * sx, (z - T.z0) * sx];
const fill = (ring, col) => { g.fillStyle = col; g.beginPath(); ring.forEach((p, i) => i ? g.lineTo(...px(p)) : g.moveTo(...px(p))); g.closePath(); g.fill(); };
g.fillStyle = '#6f9450'; g.fillRect(0, 0, CW, CH);
const AREA = { residential: '#76995a', grass: '#69904c', park: '#639048', recreation_ground: '#6a9650', pitch: '#69904c', wood: '#4a7a3b', scrub: '#5b7f43', parking: '#8b8a86', swimming_pool: '#58a5c4', water: '#4f86ad' };
for (const a of data.areas) fill(a.outer, AREA[a.t] || '#6f9450');
const ROAD = { residential: ['#8d8d8a', 7], tertiary: ['#85858a', 9], service: ['#9a9a95', 4.5], footway: ['#cfc7b4', 3], cycleway: ['#c2b79e', 3], bridleway: ['#b59a6e', 2.5], path: ['#b59a6e', 2.2], unclassified: ['#8d8d8a', 6] };
g.lineCap = 'round'; g.lineJoin = 'round';
for (const r of data.roads) { const [col, w] = ROAD[r.k] || ['#999', r.w || 4]; g.strokeStyle = col; g.lineWidth = Math.max(1, (r.w || w) * sx); g.beginPath(); r.p.forEach((p, i) => i ? g.lineTo(...px(p)) : g.moveTo(...px(p))); g.stroke(); }
{ let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 30000; k++) { const x = rnd() * CW, y = rnd() * CH, r = 2 + rnd() * rnd() * 26; g.fillStyle = rnd() < 0.5 ? 'rgba(40,52,20,0.05)' : 'rgba(215,205,150,0.045)'; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); } }
const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
const geo = new THREE.PlaneGeometry(W, Hh, T.nx - 1, T.nz - 1).rotateX(-Math.PI / 2); const pos = geo.attributes.position;
for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) pos.setY(j * T.nx + i, T.h[j][i]);
geo.computeVertexNormals(); const uv = geo.attributes.uv; for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) uv.setXY(j * T.nx + i, i / (T.nx - 1), 1 - j / (T.nz - 1));
const groundMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
{ // cut away the part the campus terrain covers (keeping a 12 m lip under its edge)
  const inC = (i) => { const x = pos.getX(i) + T.x0 + W / 2, z = pos.getZ(i) + T.z0 + Hh / 2; return x > BOX[0] + 12 && x < BOX[2] - 12 && z > BOX[1] + 12 && z < BOX[3] - 12; };
  const idx = geo.index.array, keep = []; for (let k = 0; k < idx.length; k += 3) if (!(inC(idx[k]) && inC(idx[k + 1]) && inC(idx[k + 2]))) keep.push(idx[k], idx[k + 1], idx[k + 2]);
  geo.setIndex(keep);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + T.x0 + W / 2, z = pos.getZ(i) + T.z0 + Hh / 2; if (x > BOX[0] - 4 && x < BOX[2] + 4 && z > BOX[1] - 4 && z < BOX[3] + 4) pos.setY(i, pos.getY(i) - 0.6); }
}
const terrain = new THREE.Mesh(geo, groundMat); terrain.position.set(T.x0 + W / 2, 0, T.z0 + Hh / 2); terrain.receiveShadow = true; scene.add(terrain);
// buildings: walls up to the eaves, roofs rebuilt from the lidar height grid (real hips, gables and flat roofs)
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
const TOWN = ['#7a3f34', '#6e3a30', '#8a4a3b', '#5c3b36', '#7a3f34', '#3b3f46', '#9a6a4f', '#6e3a30'], APT = ['#a58a6f', '#8c4a3c', '#9b7a5e', '#8a5a48'];
const LIME = ['#cfc8b2', '#c7bfa8', '#d4ceba'], PBRICK = ['#a8805f', '#9c7556', '#b08a68', '#8f6a50'], CBRICK = ['#9a4a3a', '#8f4435', '#a5533f', '#8a4a3c', '#9a4a3a'];
const nmOf = (b) => (b.tags && b.tags.name) || '';
const isLime = (b) => /Cathedral of Learning|Heinz Memorial|Soldiers and Sailors|Carnegie Museum|Frick|Mellon Institute|Stephen Foster/i.test(nmOf(b));
const wallFor = (b, ar, r) => { const n = nmOf(b); if (isLime(b)) return LIME[Math.floor(r * 3)]; if (/Gates Center|Hamerschlag|Newell|Purnell|Scott Hall|Posner Center|Cohon/i.test(n)) return '#b9b6ae'; return b.east ? CBRICK[Math.floor(r * CBRICK.length)] : PBRICK[Math.floor(r * PBRICK.length)]; };
const wallCol = (ar, r) => '#a8805f';
const roofCol = (ar, r) => ar > 3000 ? '#8e9094' : ar > 1200 ? '#5b6068' : ['#6d7075', '#7a7d82', '#5d6065', '#85888c'][Math.floor(r * 4)];
const IWALL = ['#3b3f46', '#4a4f57', '#5b6068', '#2f333a', '#8b8f93', '#b9a889', '#3b3f46'], IROOF = ['#5a5e63', '#6a6e73', '#8a8d90']; // street view: orange-red brick, white trim, light-grey low-slope metal roofs // campus buildings from the aerial: maroon brick and cream stucco walls, white flat roofs
const WALLS = ['#e8d8b8', '#efe2c8', '#f2e6d0', '#e5c9a8', '#f4efe4', '#dcc7a0', '#e9cdb4', '#d9d2c0'], ROOFS = ['#c98370', '#c27a63', '#cf8a6e', '#bf7660', '#c98370', '#a58a73', '#8f7a68', '#9a8f86', '#d09a7a'];
// reference: Zillow listings on the street (private reference): stucco in cream/beige/peach, barrel-tile roofs, brick-paver drives
const FIXED = {}; // 11012 Pine Lodge Trl: stucco + tile (walls guessed from neighbours)
const wallM = {}, roofM = {}; const mat = (c, o, fs) => o[c] || (o[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide, flatShading: !!fs }));
const edgeD = (x, z, p) => { let m = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], az = p[j][1], ex = p[i][0] - ax, ez = p[i][1] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); m = Math.min(m, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return m; };
// Cathedral of Learning: 163 m (535 ft). Massing from OpenStreetMap building parts; Gothic pier and window rhythm judged by eye from elevations.
function buildCathedral(o, y0) {
  const stone = new THREE.MeshStandardMaterial({ color: '#ddd3b8', emissive: '#2e2a20', roughness: 0.92 }), pier = new THREE.MeshStandardMaterial({ color: '#ebe3ce', emissive: '#363125', roughness: 0.9 }), glass = new THREE.MeshStandardMaterial({ color: '#232a30', roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide }), slate = new THREE.MeshStandardMaterial({ color: '#4d5256', roughness: 0.85 });
  const add = (geo, m, x, y, z, ry = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; scene.add(k); return k; };
  // facade on one wall segment: piers with pinnacles, tall window slots with a pointed head, stone spandrels at each floor
  const face = (ax, az, bx, bz, nx, nz, yb, yt, bay) => { const L = Math.hypot(bx - ax, bz - az); if (L < 2) return; const n = Math.max(1, Math.round(L / bay)), s = L / n, tx = (bx - ax) / L, tz = (bz - az) / L, ang = Math.atan2(nx, nz), H = yt - yb;
    for (let i = 0; i <= n; i++) { const x = ax + tx * s * i + nx * 0.3, z = az + tz * s * i + nz * 0.3; add(new THREE.BoxGeometry(0.75, H + 1.2, 0.8), pier, x, y0 + yb + (H + 1.2) / 2, z, ang); add(new THREE.ConeGeometry(0.42, 1.8, 4), pier, x, y0 + yt + 2.1, z, ang); }
    for (let i = 0; i < n; i++) { const x = ax + tx * s * (i + 0.5), z = az + tz * s * (i + 0.5), w = Math.min(1.7, s * 0.52), wh = H - 3.4; if (wh < 2) continue;
      add(new THREE.PlaneGeometry(w, wh), glass, x + nx * 0.08, y0 + yb + 1 + wh / 2, z + nz * 0.08, ang);
      const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 1.6)]); add(new THREE.ShapeGeometry(sh), glass, x + nx * 0.08, y0 + yb + 1 + wh, z + nz * 0.08, ang);
      for (let f = yb + 4.2; f < yt - 3; f += 3.9) add(new THREE.BoxGeometry(w, 0.7, 0.12), stone, x + nx * 0.14, y0 + f, z + nz * 0.14, ang); } };
  // massing: the stacked building:part outlines and heights mapped in OpenStreetMap (ODbL), lowest first
  const terrace = new THREE.MeshStandardMaterial({ color: '#a3957c', roughness: 0.9 });
  for (const part of [...cathParts].sort((p, q) => p.h - q.h)) { const q = part.o, sh = new THREE.Shape(q.map(([x, z]) => new THREE.Vector2(x, -z)));
    add(new THREE.ExtrudeGeometry(sh, { depth: part.h, bevelEnabled: false }).rotateX(-Math.PI / 2), stone, 0, y0, 0); add(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), terrace, 0, y0 + part.h + 0.12, 0);
    q.forEach((p, k) => { const r = q[(k + 1) % q.length], L = Math.hypot(r[0] - p[0], r[1] - p[1]); if (L < 2.4) return; let nx = (r[1] - p[1]) / L, nz = -(r[0] - p[0]) / L; if (pin((p[0] + r[0]) / 2 + nx * 0.4, (p[1] + r[1]) / 2 + nz * 0.4, q)) { nx = -nx; nz = -nz; } face(p[0], p[1], r[0], r[1], nx, nz, 1, part.h - 0.5, 3.4); }); }
}
// Roof materials: standing-seam metal, tile or slate courses on pitched faces, speckled membrane or gravel on flat ones
const roofCache = {};
function roofMat(color, kind) {
  return roofCache[color + kind] ||= (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), tone = (k) => new THREE.Color(color).offsetHSL(0, 0, k).getStyle(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = color; g.fillRect(0, 0, 128, 128);
    if (kind === 'metal') for (let x = 0; x < 128; x += 32) { g.fillStyle = tone(-0.11); g.fillRect(x, 0, 3, 128); g.fillStyle = tone(0.08); g.fillRect(x + 3, 0, 3, 128); }
    else if (kind === 'tile' || kind === 'slate') for (let row = 0; row < 8; row++) for (let x = -1; x < 8; x++) { const px = x * 16 + (row % 2) * 8; g.fillStyle = tone((rnd() - 0.5) * (kind === 'tile' ? 0.1 : 0.07)); g.fillRect(px, row * 16, 16, 16); g.fillStyle = tone(-0.1); g.fillRect(px, row * 16 + 13, 16, 3); g.fillRect(px, row * 16, 1, 16); }
    else for (let k = 0; k < 900; k++) { g.fillStyle = tone((rnd() - 0.5) * 0.09); g.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 2 + rnd() * 3); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: kind === 'metal' ? 0.55 : 0.9, metalness: kind === 'metal' ? 0.2 : 0, side: THREE.DoubleSide }); })();
}
// colours read by eye from Google Earth: facades.json "roofs" for named buildings, a small mixed palette for the rest
const roofFor = (b) => { const n = nmOf(b), hit = n && spec.roofs.find((e) => new RegExp(e.match, 'i').test(n) && !(e.west && b.east) && !(e.east && !b.east)); if (hit) return hit;
  const h = hash(b.id + 'roof'), small = Math.abs(b.outer.reduce((a, p, i) => { const q = b.outer[(i + 1) % b.outer.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 < 350, list = small ? spec.roofSmall : spec.roofLarge; return list[Math.floor(h * list.length) % list.length]; };
// Lidar building: roof surface measured by the scan on the exact footprint; facade pattern from facades.json
const TRIM = [];
const specFor = (b) => { const n = nmOf(b), m = spec.named.find((e) => new RegExp(e.match, 'i').test(n) && !(e.west && b.east)); return m || (b.east ? spec.east : spec.west); };
// wall materials read by eye from Google Earth: facades.json "walls" for named buildings, a brick and concrete mix for the rest
const lookFor = (b) => { const n = nmOf(b), sp = specFor(b), hit = n && spec.walls.find((e) => new RegExp(e.match, 'i').test(n) && !(e.west && b.east));
  if (hit) return { ...sp, ...hit }; if (n && sp.features) return { surface: 'stone', ...sp };
  const small = Math.abs(b.outer.reduce((a, p, i) => { const q = b.outer[(i + 1) % b.outer.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 < 350, list = small ? spec.wallSmall : spec.wallLarge; return { ...sp, ...list[Math.floor(hash(b.id + 'wall') * list.length) % list.length] }; };
// one window bay (bay x floor) painted once: the wall surface first, then the window arrangement
function wallTexture(c, style, surface) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'), tone = (k) => new THREE.Color(c).offsetHSL(0, 0, k).getStyle(); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = c; g.fillRect(0, 0, 256, 256);
  if (surface === 'brick') for (let row = 0; row < 32; row++) for (let x = -1; x < 12; x++) { const px = x * 22 + (row % 2) * 11; g.fillStyle = tone((rnd() - 0.5) * 0.11); g.fillRect(px, row * 8, 21, 7); }
  else if (surface === 'stone') { for (let row = 0; row < 8; row++) for (let x = -1; x < 5; x++) { const px = x * 64 + (row % 2) * 32; g.fillStyle = tone((rnd() - 0.5) * 0.07); g.fillRect(px, row * 32, 63, 31); } }
  else if (surface === 'siding') for (let y = 0; y < 256; y += 12) { g.fillStyle = tone(-0.09); g.fillRect(0, y, 256, 2); }
  else { for (let k = 0; k < 1500; k++) { g.fillStyle = tone((rnd() - 0.5) * 0.07); g.fillRect(rnd() * 256, rnd() * 256, 3, 3); } g.fillStyle = tone(-0.1); g.fillRect(0, 0, 2, 256); g.fillRect(0, 0, 256, 2); }
  const glass = (x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#5d7286'); gr.addColorStop(0.45, '#34404c'); gr.addColorStop(1, '#232b33'); g.fillStyle = gr; g.fillRect(x, y, w, h); };
  const light = tone(0.12), dark = tone(-0.18);
  if (style === 'ribbon') { g.fillStyle = dark; g.fillRect(0, 70, 256, 8); glass(0, 78, 256, 104); g.fillStyle = light; g.fillRect(0, 182, 256, 14); for (let x = 0; x < 256; x += 64) { g.fillStyle = '#8d949a'; g.fillRect(x, 78, 4, 104); } }
  else if (style === 'fins') { glass(80, 0, 144, 256); g.fillStyle = c; g.fillRect(80, 208, 144, 28); g.fillStyle = light; g.fillRect(0, 0, 68, 256); }
  else if (style === 'mullion') { glass(0, 20, 256, 216); g.fillStyle = c; g.fillRect(0, 0, 84, 256); g.fillStyle = light; g.fillRect(26, 0, 30, 256); }
  else if (style === 'slit') { g.fillStyle = dark; g.fillRect(0, 118, 256, 6); glass(16, 124, 224, 44); g.fillStyle = light; g.fillRect(0, 168, 256, 8); }
  else if (style === 'tall') { g.fillStyle = light; g.fillRect(74, 34, 108, 190); glass(84, 46, 88, 170); g.fillStyle = light; g.fillRect(126, 46, 5, 170); g.fillRect(84, 96, 88, 5); g.fillRect(66, 218, 124, 12); g.fillRect(68, 24, 120, 12); g.fillStyle = dark; g.fillRect(66, 230, 124, 6); }
  else { g.fillStyle = light; g.fillRect(66, 56, 124, 148); glass(76, 66, 104, 128); g.fillStyle = light; g.fillRect(124, 66, 6, 128); g.fillRect(76, 126, 104, 5); g.fillRect(58, 204, 140, 12); g.fillStyle = dark; g.fillRect(58, 216, 140, 5); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function buildLidar(b, R) {
  const o = b.outer, sp = lookFor(b), V = R.v, y0 = R.base - 0.3;
  const cache = (buildLidar.m ||= {});
  const flat = (c) => cache[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide });
  const facade = (c) => cache[c + sp.style + sp.surface] ||= new THREE.MeshStandardMaterial({ map: wallTexture(c, sp.style, sp.surface), roughness: sp.style === 'mullion' ? 0.55 : 0.85, side: THREE.DoubleSide });
  const mesh = (pos, m, uv) => { if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; scene.add(k); };
  const rf = roofFor(b), rp = [], ru = [], fp = [], fu = [], wp = [], uv = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  const wallTri = (pts) => { A.set(...pts[0]); B.set(...pts[1]); C.set(...pts[2]); N.subVectors(B, A).cross(C.clone().sub(A)).normalize(); const l = Math.hypot(N.x, N.z) || 1, tx = -N.z / l, tz = N.x / l; for (const [x, y, z] of pts) { wp.push(x, y, z); uv.push((x * tx + z * tz) / sp.bay, (y - R.base) / sp.floor); } };
  const Wg = wingsL[b.i];
  if (!Wg) for (let k = 0; k < R.t.length; k += 3) { const pts = [0, 1, 2].map((j) => { const i = R.t[k + j]; return [V[3 * i], V[3 * i + 1], V[3 * i + 2]]; }); A.set(...pts[0]); B.set(...pts[1]); C.set(...pts[2]); N.subVectors(B, A).cross(C.clone().sub(A)).normalize(); const up = Math.abs(N.y);
    if (up < 0.45) wallTri(pts);
    else if (up < 0.975 && rf.pitched) { const s = Math.sign(N.y) || 1, l = Math.hypot(N.x, N.z), dx = s * N.x / l, dz = s * N.z / l, rep = rf.mat === 'metal' ? 3.6 : 4.8; for (const [x, y, z] of pts) { rp.push(x, y, z); ru.push((z * dx - x * dz) / rep, y / Math.sqrt(1 - up * up) / rep); } }
    else for (const [x, y, z] of pts) { fp.push(x, y, z); fu.push(x / 9, z / 9); } }
  const trim = new THREE.Color(sp.wall).lerp(new THREE.Color('#ffffff'), 0.3).getStyle();
  if (Wg) {
    // wings: only rectangles, trapezoids and triangles. quad() takes the corners in order; sloped faces get seams running down them
    const quad = (pts, kind) => { for (const tri of [[0, 1, 2], [0, 2, 3]]) { const t = tri.map((i) => pts[i]); if (kind === 'wall') { wallTri(t); continue; }
      A.set(...t[0]); B.set(...t[1]); C.set(...t[2]); N.subVectors(B, A).cross(C.clone().sub(A)); if (N.lengthSq() < 1e-4) continue; N.normalize(); const up = Math.abs(N.y);
      if (kind === 'slope') { const sg = Math.sign(N.y) || 1, l = Math.hypot(N.x, N.z) || 1, dx = sg * N.x / l, dz = sg * N.z / l, rep = rf.mat === 'metal' ? 3.6 : 4.8; for (const [x, y, z] of t) { rp.push(x, y, z); ru.push((z * dx - x * dz) / rep, y / Math.max(0.2, Math.sqrt(1 - up * up)) / rep); } }
      else for (const [x, y, z] of t) { fp.push(x, y, z); fu.push(x / 9, z / 9); } } };
    const o2 = b.outer.slice(0, -1), holes = (b.holes || []).map((h) => h.slice(0, -1)).filter((h) => h.length > 2), floorE = Wg.base ?? (Math.min(...Wg.wings.map((w) => w.e)) - 0.06);
    for (const ring of [o2, ...holes]) ring.forEach((p, k) => { const q = ring[(k + 1) % ring.length]; quad([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], floorE, q[1]], [p[0], floorE, p[1]]], 'wall'); });
    const all = [...o2, ...holes.flat()]; for (const t of THREE.ShapeUtils.triangulateShape(o2.map((p) => new THREE.Vector2(...p)), holes.map((h) => h.map((p) => new THREE.Vector2(...p))))) for (const i of t) { fp.push(all[i][0], floorE, all[i][1]); fu.push(all[i][0] / 9, all[i][1] / 9); }
    Wg.wings.forEach((w, n) => { const c = w.c, L = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), D = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]); if (L < 0.3 || D < 0.3) return;
      const ux = (c[1][0] - c[0][0]) / L, uz = (c[1][1] - c[0][1]) / L, vx = (c[3][0] - c[0][0]) / D, vz = (c[3][1] - c[0][1]) / D, e = w.e + (n % 8) * 0.012, top = e + w.r;
      const P = (a, d, y) => [c[0][0] + ux * a + vx * d, y, c[0][1] + uz * a + vz * d];
      for (const [a0, d0, a1, d1] of [[0, 0, L, 0], [L, 0, L, D], [L, D, 0, D], [0, D, 0, 0]]) quad([P(a0, d0, y0), P(a1, d1, y0), P(a1, d1, e), P(a0, d0, e)], 'wall');
      if (!w.r) { quad([P(0, 0, e), P(L, 0, e), P(L, D, e), P(0, D, e)], 'flat'); return; }
      const ri = Math.min(w.ri, D / 2), re = Math.min(w.re, L / 2);
      quad([P(0, 0, e), P(L, 0, e), P(L - re, ri, top), P(re, ri, top)], 'slope'); quad([P(L, D, e), P(0, D, e), P(re, D - ri, top), P(L - re, D - ri, top)], 'slope');
      for (const [a, ai] of [[0, re], [L, L - re]]) quad([P(a, 0, e), P(a, D, e), P(ai, D - ri, top), P(ai, ri, top)], re ? 'slope' : 'wall');
      if (D - 2 * ri > 0.2) quad([P(re, ri, top), P(L - re, ri, top), P(L - re, D - ri, top), P(re, D - ri, top)], 'flat'); });
    if (sp.belt) o2.forEach((p, k) => { const q = o2[(k + 1) % o2.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0.5) for (const y of [R.base + sp.floor, floorE - sp.floor]) if (y > R.base + 2 && y < floorE - 1) TRIM.push([(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), L + 0.2, 0.32, 0.4, trim]); });
    // coping along the real outline, at the height of whatever wing stands behind each stretch of wall
    const eaveAt = (x, z) => Wg.wings.reduce((m, w) => (pin(x, z, w.c) ? Math.max(m, w.e) : m), floorE);
    o2.forEach((p, k) => { const q = o2[(k + 1) % o2.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.5) return; const tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L; let nx = -tz, nz = tx; if (!pin((p[0] + q[0]) / 2 + nx * 0.6, (p[1] + q[1]) / 2 + nz * 0.6, o2)) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.round(L / 2)), hs = []; for (let i = 0; i < n; i++) hs.push(eaveAt(p[0] + tx * L * (i + 0.5) / n + nx * 0.25, p[1] + tz * L * (i + 0.5) / n + nz * 0.25));
      for (let i = 0, j = 1; i < n; i = j, j++) { while (j < n && Math.abs(hs[j] - hs[i]) < 0.3) j++; const a = L * i / n, c = L * j / n; TRIM.push([p[0] + tx * (a + c) / 2, hs[i], p[1] + tz * (a + c) / 2, Math.atan2(-tz, tx), c - a + 0.15, 0.4, 0.35, trim]); } });
  } else for (const ring of R.rings) ring.forEach((a, k) => { const c = ring[(k + 1) % ring.length], ax = V[3 * a], ay = V[3 * a + 1], az = V[3 * a + 2], cx = V[3 * c], cy = V[3 * c + 1], cz = V[3 * c + 2]; wallTri([[ax, y0, az], [cx, y0, cz], [cx, cy, cz]]); wallTri([[ax, y0, az], [cx, cy, cz], [ax, ay, az]]);
    const L = Math.hypot(cx - ax, cz - az); if (L > 0.1) TRIM.push([(ax + cx) / 2, (ay + cy) / 2, (az + cz) / 2, Math.atan2(-(cz - az), cx - ax), Math.hypot(L, cy - ay) + 0.15, 0.45, 0.35, trim, Math.atan2(cy - ay, L)]); });
  mesh(rp, roofMat(rf.pitched || rf.flat, rf.mat || 'flat'), ru); mesh(fp, roofMat(rf.flat, 'flat'), fu); mesh(wp, facade(sp.wall), uv);
  if (sp.features) addFeatures(b, R, sp);
}
// Landmark features (columns, arches, pediments, towers...) listed per building in facades.json, shaped from open photos
function addFeatures(b, R, sp) {
  const o = b.outer, V = R.v, base = R.base, ys = []; for (let i = 1; i < V.length; i += 3) ys.push(V[i]); ys.sort((p, q) => p - q);
  const H = ys[Math.floor(ys.length * 0.9)] - base, M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide }), light = M(new THREE.Color(sp.wall).lerp(new THREE.Color('#ffffff'), 0.25)), dark = M('#2a323a');
  const add = (g, m, x, y, z, ry = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; scene.add(k); return k; };
  // the four sides of the building's own rectangle (turned to its longest wall)
  let best = 0, th = 0; o.forEach((p, k) => { const q = o[(k + 1) % o.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
  const U = [Math.cos(th), Math.sin(th)], W = [-Math.sin(th), Math.cos(th)], core = []; if (sp.core) for (let i = 0; i < V.length / 3; i++) if (V[3 * i + 1] > base + H * sp.core) core.push([V[3 * i], V[3 * i + 2]]);
  const ext = core.length > 8 ? core : o, us = ext.map((p) => p[0] * U[0] + p[1] * U[1]), ws = ext.map((p) => p[0] * W[0] + p[1] * W[1]), u0 = Math.min(...us), u1 = Math.max(...us), w0 = Math.min(...ws), w1 = Math.max(...ws), cu = (u0 + u1) / 2, cw = (w0 + w1) / 2;
  const at = (u, w) => [U[0] * u + W[0] * w, U[1] * u + W[1] * w];
  const sides = [[at(cu, w1), W, U, u1 - u0], [at(cu, w0), [-W[0], -W[1]], U, u1 - u0], [at(u1, cw), U, W, w1 - w0], [at(u0, cw), [-U[0], -U[1]], W, w1 - w0]].map(([c, n, t, len]) => ({ c, n, t, len, ang: Math.atan2(n[0], n[1]), bearing: (Math.atan2(n[0], -n[1]) * 180 / Math.PI + 360) % 360 }));
  const pick = (deg) => deg === 'all' ? sides : [sides.reduce((a, s) => Math.abs(((s.bearing - deg + 540) % 360) - 180) < Math.abs(((a.bearing - deg + 540) % 360) - 180) ? s : a)];
  const P = (s, along, out) => [s.c[0] + s.t[0] * along + s.n[0] * out, s.c[1] + s.t[1] * along + s.n[1] * out];
  const archShape = (w, h) => { const r = w / 2, sh = new THREE.Shape(); sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, h - r); sh.absarc(0, h - r, r, 0, Math.PI, false); sh.lineTo(-r, 0); return new THREE.ShapeGeometry(sh, 16); };
  const gable = (s, along, out, y, w, h, depth, m) => { const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), [x, z] = P(s, along, out - depth); add(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), m, x, y, z, s.ang); };
  for (const ft of sp.features) {
    if (ft.type === 'colonnade') for (const s of pick(ft.side)) { const y0 = base + H * ft.from, h = H * (ft.to - ft.from), span = s.len * 0.82, r = ft.width;
      { const [x, z] = P(s, 0, 0.12); if (!ft.engaged) add(new THREE.PlaneGeometry(span + r * 2, h), M('#4a463d'), x, y0 + h / 2, z, s.ang); }
      for (let i = 0; i < ft.n; i++) { const [x, z] = P(s, -span / 2 + span * i / (ft.n - 1), ft.engaged ? 0.25 : 1.1); add(new THREE.CylinderGeometry(r * 0.85, r, h, 12), light, x, y0 + h / 2, z); add(new THREE.BoxGeometry(r * 2.4, 0.5, r * 2.4), light, x, y0 + h - 0.25, z, s.ang); add(new THREE.BoxGeometry(r * 2.4, 0.5, r * 2.4), light, x, y0 + 0.25, z, s.ang); }
      for (const y of [y0 - 0.5, y0 + h + 0.5]) { const [x, z] = P(s, 0, ft.engaged ? 0.4 : 1.1); add(new THREE.BoxGeometry(span + r * 3, 1, ft.engaged ? 1 : 2.4), light, x, y, z, s.ang); } }
    if (ft.type === 'cornice') for (const s of sides) { const [x, z] = P(s, 0, 0.3); add(new THREE.BoxGeometry(s.len + 0.8, 0.7, 0.9), light, x, base + H * ft.at, z, s.ang); }
    if (ft.type === 'pediment') for (const s of pick(ft.side)) gable(s, 0, 0.6, base + H * ft.at, s.len, s.len * 0.14, 1.2, light);
    if (ft.type === 'pyramid') { const [x, z] = at(cu, cw), h = H * (ft.to - ft.from), r = Math.min(u1 - u0, w1 - w0) * ft.size * 0.707; const m = add(new THREE.ConeGeometry(r, h, 4), M(ft.color), x, base + H * ft.from + h / 2, z, -th + Math.PI / 4); add(new THREE.BoxGeometry(r * 1.5, H * 0.1, r * 1.5), M(sp.wall), x, base + H * ft.from - H * 0.04, z, -th); add(new THREE.ConeGeometry(0.8, 3, 8), light, x, base + H * ft.to + 1.2, z); }
    if (ft.type === 'arcade') for (const s of pick(ft.side)) { const gy = Math.max(base, groundAt(...P(s, 0, 3))), step = s.len * 0.86 / ft.n, w = step * 0.68, h = H * ft.to - (gy - base);
      for (let i = 0; i < ft.n; i++) { const along = -s.len * 0.43 + step * (i + 0.5), [x, z] = P(s, along, 0.22); add(archShape(w, h), M('#6f675a'), x, gy + 0.3, z, s.ang); const [x2, z2] = P(s, along, 0.3); add(archShape(w * 0.34, h * 0.45), dark, x2, gy + 0.3, z2, s.ang);
        const [rx, rz] = P(s, along, 0.35); add(new THREE.TorusGeometry(w / 2 + 0.25, 0.28, 8, 24, Math.PI), light, rx, gy + 0.3 + h - w / 2, rz, s.ang); }
      for (let i = 0; i <= ft.n; i++) { const [x, z] = P(s, -s.len * 0.43 + step * i, 0.45); add(new THREE.BoxGeometry(step * 0.2, h, 0.6), light, x, gy + h / 2, z, s.ang); } }
    if (ft.type === 'portal') for (const s of (ft.at ? [{ c: ft.at, n: [Math.sin(ft.side * Math.PI / 180), -Math.cos(ft.side * Math.PI / 180)], t: [Math.cos(ft.side * Math.PI / 180), Math.sin(ft.side * Math.PI / 180)], ang: Math.atan2(Math.sin(ft.side * Math.PI / 180), -Math.cos(ft.side * Math.PI / 180)) }] : pick(ft.side))) { const gy = Math.max(base, groundAt(...P(s, 0, 4))), w = ft.width, h = Math.max(9, Math.min(H - (gy - base), 15)), [x, z] = P(s, 0, 0.9); add(new THREE.BoxGeometry(w, h, 2), M(ft.color), x, gy + h / 2, z, s.ang); gable(s, 0, 2.2, gy + h, w + 1.2, w * 0.2, 2.6, M(ft.trim)); gable(s, 0, 2.3, gy + h + 0.35, w - 0.8, w * 0.15, 0.2, M(ft.color));
      const [ax, az] = P(s, 0, 1.95); add(archShape(w * 0.42, h * 0.7), dark, ax, gy + 0.2, az, s.ang); add(new THREE.TorusGeometry(w * 0.21 + 0.3, 0.35, 8, 24, Math.PI), light, ax, gy + 0.2 + h * 0.7 - w * 0.21, az, s.ang);
      for (const d of [-0.36, 0.36]) { const [px, pz] = P(s, w * d, 1.97); add(new THREE.PlaneGeometry(w * 0.12, h * 0.35), dark, px, gy + h * 0.45, pz, s.ang); } }
    if (ft.type === 'rotunda') { let k = 0; for (let i = 0; i < V.length / 3; i++) if (V[3 * i + 1] > V[3 * k + 1]) k = i; const near = []; for (let i = 0; i < V.length / 3; i++) if (V[3 * i + 1] > V[3 * k + 1] - 6 && Math.hypot(V[3 * i] - V[3 * k], V[3 * i + 2] - V[3 * k + 2]) < 9) near.push(i);
      const x = near.reduce((a, i) => a + V[3 * i], 0) / near.length, z = near.reduce((a, i) => a + V[3 * i + 2], 0) / near.length, top = V[3 * k + 1], r = ft.radius, m = M(ft.color), y = base + H * 0.75, h = Math.max(8, top - y);
      add(new THREE.CylinderGeometry(r + 0.8, r + 1.2, h * 0.3, 12), m, x, y + h * 0.15, z); add(new THREE.CylinderGeometry(r * 0.62, r * 0.62, h * 0.55, 16), dark, x, y + h * 0.58, z);
      for (let i = 0; i < ft.columns; i++) { const a = i / ft.columns * Math.PI * 2; add(new THREE.CylinderGeometry(0.4, 0.45, h * 0.55, 8), m, x + Math.cos(a) * r, y + h * 0.58, z + Math.sin(a) * r); }
      add(new THREE.CylinderGeometry(r + 0.7, r + 0.7, 1.2, 16), m, x, y + h * 0.9, z); add(new THREE.CylinderGeometry(r * 0.7, r * 0.85, h * 0.18, 12), m, x, y + h * 1.02, z); }
    if (ft.type === 'spire') { let k = 0; for (let i = 0; i < V.length / 3; i++) if (V[3 * i + 1] > V[3 * k + 1]) k = i; const [x, z] = at(cu, cw), y = V[3 * k + 1] - 4, top = base + Math.max(b.hMax || 0, V[3 * k + 1] - base + 20);
      add(new THREE.CylinderGeometry(2.6, 3.4, 8, 8), light, x, y + 2, z); add(new THREE.ConeGeometry(2.4, top - y - 5, 8), M(ft.color), x, y + 6 + (top - y - 5) / 2, z); }
    if (ft.type === 'doors') for (const s of pick(ft.side)) for (let i = 0; i < ft.n; i++) { const base = groundAt(...P(s, 0, 3)); const [x, z] = P(s, (i - (ft.n - 1) / 2) * 5, 0.35); add(archShape(3.6, 6.2), light, x, base + 0.6, z, s.ang); const [x2, z2] = P(s, (i - (ft.n - 1) / 2) * 5, 0.45); add(archShape(2.6, 5.2), M(ft.color), x2, base + 0.6, z2, s.ang); gable(s, (i - (ft.n - 1) / 2) * 5, 0.6, base + 6.4, 4.4, 3, 0.4, light); }
    if (ft.type === 'prisms') { const m = M(ft.color), Wg = wingsL[b.i], top = Wg?.base ?? base + H, h = top - base - ft.from + 1.2, ring = o.slice(0, -1);
      // fins run along every real wall of the outline, from above the glass ground floor to just over the roof
      ring.forEach((p, k) => { const q2 = ring[(k + 1) % ring.length], L = Math.hypot(q2[0] - p[0], q2[1] - p[1]); if (L < 3) return; const t = [(q2[0] - p[0]) / L, (q2[1] - p[1]) / L]; let n = [t[1], -t[0]]; if (pin((p[0] + q2[0]) / 2 + n[0] * 0.4, (p[1] + q2[1]) / 2 + n[1] * 0.4, ring)) n = [-n[0], -n[1]];
        const sd = { c: [(p[0] + q2[0]) / 2, (p[1] + q2[1]) / 2], n, t, ang: Math.atan2(n[0], n[1]), len: L }, cnt = Math.max(1, Math.round(L / ft.spacing));
        for (let i = 0; i <= cnt; i++) { const [x, z] = P(sd, -L / 2 + L * i / cnt, 0.35); add(new THREE.CylinderGeometry(0.95, 0.95, h, 3), m, x, base + ft.from + h / 2, z, sd.ang); }
        const [x, z] = P(sd, 0, 0.06); add(new THREE.PlaneGeometry(L, h - 1.4), M('#6d6455'), x, base + ft.from + h / 2, z, sd.ang); const [x2, z2] = P(sd, 0, 0.1); add(new THREE.PlaneGeometry(L, ft.from), dark, x2, base + ft.from / 2, z2, sd.ang); }); }
  }
}
// Heinz Memorial Chapel: walls on the real footprint, buttresses, tall pointed windows, steep slate roof and a slender spire (from the open photo)
function buildChapel(o, y0, b) {
  const M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, side: THREE.DoubleSide }), stone = M('#c9c2ad'), pale = M('#ddd6c2'), slate = M('#4b5153'), glass = M('#2a3440'), eave = 18;
  const add = (g, m, x, y, z, ry = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; scene.add(k); return k; };
  add(new THREE.ExtrudeGeometry(new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: eave, bevelEnabled: false }).rotateX(-Math.PI / 2), stone, 0, y0, 0);
  const c = o.reduce((a, p) => [a[0] + p[0] / o.length, a[1] + p[1] / o.length], [0, 0]), pos = [];
  o.forEach((p, k) => { const q = o[(k + 1) % o.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.2) return;
    pos.push(p[0], y0 + eave, p[1], q[0], y0 + eave, q[1], c[0], y0 + eave + 12, c[1]);
    if (L < 2.5) return; const tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L; let nx = tz, nz = -tx; if (pin((p[0] + q[0]) / 2 + nx * 0.4, (p[1] + q[1]) / 2 + nz * 0.4, o)) { nx = -nx; nz = -nz; }
    const n = Math.max(1, Math.round(L / 4.5)), s = L / n, ang = Math.atan2(nx, nz);
    for (let i = 0; i <= n; i++) { const x = p[0] + tx * s * i + nx * 0.45, z = p[1] + tz * s * i + nz * 0.45; add(new THREE.BoxGeometry(0.8, eave + 1, 1.1), pale, x, y0 + (eave + 1) / 2, z, ang); add(new THREE.ConeGeometry(0.55, 3, 4), pale, x, y0 + eave + 2.4, z, ang); }
    for (let i = 0; i < n; i++) { const x = p[0] + tx * s * (i + 0.5) + nx * 0.1, z = p[1] + tz * s * (i + 0.5) + nz * 0.1, w = Math.min(2, s * 0.5), sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, 10), new THREE.Vector2(0, 12), new THREE.Vector2(-w / 2, 10)]); add(new THREE.ShapeGeometry(sh), glass, x, y0 + 3.5, z, ang); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); add(g, slate, 0, 0, 0);
  const top = Math.max(b.hMax || 0, 60); add(new THREE.CylinderGeometry(2.4, 3, 12, 8), pale, c[0], y0 + eave + 12, c[1]); add(new THREE.ConeGeometry(2.2, top - eave - 18, 8), slate, c[0], y0 + eave + 18 + (top - eave - 18) / 2, c[1]);
}
function flushLidar() { const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  const t = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), TRIM.length), col = new THREE.Color();
  const Qp = new THREE.Quaternion(), Zax = new THREE.Vector3(0, 0, 1); TRIM.forEach(([x, y, z, a, w, h, d, c, pitch = 0], i) => { t.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, a).multiply(Qp.setFromAxisAngle(Zax, pitch)), S.set(w, h, d))); t.setColorAt(i, col.set(c)); }); t.frustumCulled = false; t.castShadow = true; scene.add(t); }
const solids = [], RS = 1, WIN = [], GAR = [], RAIL = [], TOP = []; // roof grid cell size (m)
const band = (o, y, h) => { const cx = o.reduce((q, p) => q + p[0], 0) / o.length, cz = o.reduce((q, p) => q + p[1], 0) / o.length, rad = o.reduce((q, p) => q + Math.hypot(p[0] - cx, p[1] - cz), 0) / o.length, k = 1 + 0.35 / Math.max(rad, 4), sh = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * k, -(cz + (z - cz) * k)))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), mat('#3a3d42', roofM)); m.position.y = y; scene.add(m); }; // dark coping
data.buildings.forEach((b, bIdx) => {
  if (bIdx % 150 === 149) pause.push(bIdx);
  b.i = bIdx; const o = b.outer.slice(0, -1); if (o.length < 3) return; const id = b.id, r = hash(id), R = b.roof;
  const y0 = Math.min(...o.map((p) => groundAt(p[0], p[1]))) - 0.2; const shape = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z)));
  if (/Cathedral of Learning/.test(nmOf(b))) { buildCathedral(o, y0); solids.push(o); return; }
  if (roofsL[bIdx] && specFor(b).custom === 'chapel') { buildChapel(o, y0, b); solids.push(o); return; }
  if (roofsL[bIdx]) { buildLidar(b, roofsL[bIdx]); solids.push(o); return; }
  let eave = Math.max(2.6, (b.h || 5) - 1.5), roofGeo = null;
  const arM2 = 0.5 * Math.abs(o.reduce((q, p, i) => q + p[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * p[1], 0)), inst = true, gymLike = false, FH = 3.3;
  const topH = b.h || 6; let floors = bIdx === 113 ? 2 : topH >= 8.2 ? 2 : topH < 6.8 ? 1 : (hash(id + 'fl') < 0.5 ? 2 : 1); b.floors = floors; if (inst) { floors = Math.max(1, Math.min(4, Math.round((topH - 0.6) / FH))); b.floors = floors; eave = floors * FH + 0.5; } else eave = floors * 3.1 + 0.3;
  if (b.rh && /Heinz Memorial/.test(nmOf(b))) { const Rh = b.rh, S = Rh.s, raw = (i, j) => (i < 0 || j < 0 || i >= Rh.w || j >= Rh.h || Rh.z[j * Rh.w + i] < 0) ? 0 : Math.min(170, Math.max(3, Math.round(Rh.z[j * Rh.w + i] / 2 / 3) * 3)), tp = [], wp = [], xcu = ((Math.min(...o.map((p) => p[0])) + Math.max(...o.map((p) => p[0]))) / 2 - Rh.x0) / S - 0.5, hm = true ? raw : (i, j) => { if (!raw(i, j) || !raw(Math.round(2 * xcu - i), j)) return 0; const zN = Math.min(...o.map((p) => p[1])), dn = Rh.z0 + (j + 0.5) * S - zN, dx = Math.abs(Rh.x0 + (i + 0.5) * S - (xcu * S + Rh.x0 + S / 2)); return dn < 14 ? 8 : (dx <= 13 ? 14 : 10); }; // tiers read from the Google Earth views: low front wings, tall central block behind the portico // building 7 (main block with the clock tower) is symmetric about its centreline

    for (let j = 0; j < Rh.h; j++) for (let i = 0; i < Rh.w; i++) { const h = hm(i, j); if (!h) continue; const x0 = Rh.x0 + i * S, z0 = Rh.z0 + j * S, x1 = x0 + S, z1 = z0 + S;
      tp.push(x0, h, z0, x0, h, z1, x1, h, z0, x1, h, z0, x0, h, z1, x1, h, z1);
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const hn = hm(i + di, j + dj); if (hn >= h) continue; const a = di === -1 ? [x0, z0, x0, z1] : di === 1 ? [x1, z0, x1, z1] : dj === -1 ? [x0, z0, x1, z0] : [x0, z1, x1, z1];
        wp.push(a[0], h, a[1], a[2], h, a[3], a[0], hn, a[1], a[2], h, a[3], a[2], hn, a[3], a[0], hn, a[1]); } }
    const mk = (arr, col) => { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); gg.computeVertexNormals(); const m2 = new THREE.Mesh(gg, mat(col, roofM)); m2.position.y = y0; m2.castShadow = m2.receiveShadow = true; scene.add(m2); };
    if (!gymLike) band(o, y0 + Math.max(3.2, Math.min(...[1, 2, 3].map(() => 4.4))) , 0.55); mk(tp, /Cathedral of Learning/.test(nmOf(b)) ? '#7d8a80' : '#8a8f8a'); mk(wp, wallFor(b, arM2, r)); solids.push(o);
    if (!gymLike) { const sg = o.length; for (let k = 0; k < sg; k++) { const p1 = o[k], p2 = o[(k + 1) % sg], dx = p2[0] - p1[0], dz = p2[1] - p1[1], L = Math.hypot(dx, dz); if (L < 3.4) continue; let nx = dz / L, nz = -dx / L; const mx = (p1[0] + p2[0]) / 2, mz = (p1[1] + p2[1]) / 2; if (pin(mx + nx * 0.3, mz + nz * 0.3, o)) { nx = -nx; nz = -nz; }
      const n = Math.floor(L / 4.2), ang = Math.atan2(nx, nz); for (let w = 0; w < n; w++) { const t = (w + 0.5) / n, x = p1[0] + dx * t + nx * 0.12, z = p1[1] + dz * t + nz * 0.12, i = Math.floor((x - nx * 1 - Rh.x0) / S), j = Math.floor((z - nz * 1 - Rh.z0) / S), hh = hm(i, j); for (let f = 0; f < Math.max(1, Math.floor((hh - 0.8) / FH)); f++) WIN.push([x, y0 + f * FH + 2.3, z, ang, true]); } } }
    return; }
  if (R && !inst) { const tn = R.pitch / 12, cap = Math.min(5, Math.max(0.8, topH - eave)), S2 = 0.5, xs = o.map((p) => p[0]), zs = o.map((p) => p[1]), bx0 = Math.min(...xs) - 1, bz0 = Math.min(...zs) - 1, nw = Math.ceil((Math.max(...xs) + 1 - bx0) / S2), nh = Math.ceil((Math.max(...zs) + 1 - bz0) / S2), pos = [], idx = [], vid = new Map();
    const corner = (ci, cj) => { const k = cj * (nw + 1) + ci; if (vid.has(k)) return vid.get(k); const vx = bx0 + ci * S2, vz = bz0 + cj * S2, d2 = pin(vx, vz, o) ? edgeD(vx, vz, o) : 0, y = eave + Math.min(tn * Math.max(0, d2 - 0.3), cap), n = pos.length / 3; pos.push(vx, y, vz); vid.set(k, n); return n; };
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) if (pin(bx0 + (i + 0.5) * S2, bz0 + (j + 0.5) * S2, o)) { const a = corner(i, j), c = corner(i + 1, j), d2 = corner(i + 1, j + 1), e = corner(i, j + 1); idx.push(a, e, c, c, e, d2); }
    if (idx.length) { roofGeo = new THREE.BufferGeometry(); roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); roofGeo.setIndex(idx); roofGeo.computeVertexNormals(); } }
  const wg = new THREE.ExtrudeGeometry(shape, { depth: eave + 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const TH = arM2 < 1200 && floors >= 2;
  if (TH && hash(id + 'dk') < 0.45) { const c = o.reduce((q, p) => [q[0] + p[0] / o.length, q[1] + p[1] / o.length], [0, 0]); TOP.push([c[0], y0 + eave + 0.52, c[1]]); }
  const wm = new THREE.Mesh(wg, mat(inst ? wallFor(b, arM2, r) : FIXED[bIdx] ? FIXED[bIdx][0] : WALLS[Math.floor(r * WALLS.length)], wallM)); wm.position.y = y0; wm.castShadow = wm.receiveShadow = true; scene.add(wm); solids.push(o);
  { const sg = o.length; for (let k = 0; k < sg; k++) { const p1 = o[k], p2 = o[(k + 1) % sg], dx = p2[0] - p1[0], dz = p2[1] - p1[1], L = Math.hypot(dx, dz); if (L < 3.4 || gymLike) continue; let nx = dz / L, nz = -dx / L; const mx = (p1[0] + p2[0]) / 2, mz = (p1[1] + p2[1]) / 2; if (pin(mx + nx * 0.3, mz + nz * 0.3, o)) { nx = -nx; nz = -nz; }
      const n = Math.floor(L / 3.6), ang = Math.atan2(nx, nz); for (let w = 0; w < n; w++) { const t = (w + 0.5) / n, x = p1[0] + dx * t + nx * 0.04, z = p1[1] + dz * t + nz * 0.04; for (let f = 0; f < floors; f++) { if (TH && f === 0 && w % 3 === 1) { GAR.push([x, y0 + 1.2, z, ang]); continue; } if (TH && f > 0 && w % 2 === 0) RAIL.push([x, y0 + f * FH + 0.55, z, ang]); WIN.push([x, y0 + f * FH + (inst ? 1.9 : 1.9), z, ang, inst]); } } } }
  if (inst) band(o, y0 + eave - 0.45, 0.55);
  if (roofGeo) { const rm = new THREE.Mesh(roofGeo, mat(inst ? roofCol(arM2, hash(id + 'r')) : FIXED[bIdx] ? FIXED[bIdx][1] : ROOFS[Math.floor(hash(id + 'r') * ROOFS.length)], roofM, true)); rm.position.y = y0; rm.castShadow = rm.receiveShadow = true; scene.add(rm); }
  else { const fl = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), mat(inst ? roofCol(arM2, hash(id + 'r')) : '#8a8a86', roofM)); fl.position.y = y0 + eave + 0.25; fl.receiveShadow = true; scene.add(fl);
    if (inst) { const pr = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false }).rotateX(-Math.PI / 2), mat('#f0ede4', roofM)); pr.position.y = y0 + eave - 0.2; scene.add(pr); const inner = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), mat(roofCol(arM2, hash(id + 'r')), roofM)); inner.position.y = y0 + eave + 0.62; scene.add(inner); } }
});
flushLidar();
{ const W0 = WIN.filter((w) => !w[4]), W1 = WIN.filter((w) => w[4]), Mx = new THREE.Matrix4(), Qn = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const mkW = (list, geo, col, off) => { const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: col === '#f4f2ec' ? 0.7 : 0.15, metalness: col === '#f4f2ec' ? 0 : 0.3, side: THREE.DoubleSide }), Math.max(1, list.length)); im.count = list.length;
    list.forEach(([x, y, z, a], i) => { Qn.setFromAxisAngle(Y, a); Mx.compose(new THREE.Vector3(x + Math.sin(a) * off, y, z + Math.cos(a) * off), Qn, one); im.setMatrixAt(i, Mx); }); scene.add(im); };
  mkW(W0, new THREE.PlaneGeometry(1.1, 1.4), '#3b4c58', 0);
  mkW(GAR, new THREE.PlaneGeometry(2.7, 2.4), '#5a5e63', 0.06); mkW(GAR, new THREE.PlaneGeometry(2.9, 2.6), '#d8d4cb', 0.03);
  { const rg = new THREE.BoxGeometry(1.7, 1.0, 0.06), rm = new THREE.MeshStandardMaterial({ color: '#0f1012', roughness: 0.5, metalness: 0.4 }), im = new THREE.InstancedMesh(rg, rm, Math.max(1, RAIL.length)); im.count = RAIL.length;
    RAIL.forEach(([x, y, z, a], i) => { Qn.setFromAxisAngle(Y, a); Mx.compose(new THREE.Vector3(x + Math.sin(a) * 0.35, y, z + Math.cos(a) * 0.35), Qn, one); im.setMatrixAt(i, Mx); }); scene.add(im);
    const dk = new THREE.MeshStandardMaterial({ color: '#9b7b57', roughness: 0.9 }), pg = new THREE.MeshStandardMaterial({ color: '#202225', roughness: 0.6 });
    TOP.forEach(([x, y, z]) => { const d = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 3), dk); d.position.set(x, y + 0.06, z); scene.add(d); const t = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 3), pg); t.position.set(x, y + 2.4, z); scene.add(t); for (const [dx, dz] of [[-2, -1.4], [2, -1.4], [-2, 1.4], [2, 1.4]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), pg); p.position.set(x + dx, y + 1.2, z + dz); scene.add(p); } }); }
  const arch = (w, h) => { const r = w / 2, sh = new THREE.Shape(); sh.moveTo(-r, -h / 2); sh.lineTo(r, -h / 2); sh.lineTo(r, h / 2 - r); sh.absarc(0, h / 2 - r, r, 0, Math.PI, false); sh.lineTo(-r, -h / 2); return new THREE.ShapeGeometry(sh, 10); };
  mkW(W1, new THREE.PlaneGeometry(1.7, 2.2), '#2a3743', 0); mkW(W1, new THREE.PlaneGeometry(1.95, 2.45), '#14161a', -0.03); } // white-framed windows, as on the brick buildings in the photos

function pin(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (((p[i][1] > z) !== (p[j][1] > z)) && (x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) c = !c; return c; }
const lakePolys = []; { const wm = new THREE.MeshStandardMaterial({ color: '#3f7fa6', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.9 });
  for (const l of data.lakes || []) { const o = l.outer.slice(0, -1); lakePolys.push(o); const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), wm); m.position.y = l.level; m.receiveShadow = true; scene.add(m); } }
const ribbon = (pts, w, lift, off, col, cache) => { const P = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2.5)); for (let k = 0; k < n; k++) P.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } P.push(pts[pts.length - 1]);
  const pos = [], idx = []; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const nx = -dz, nz = dx, cx = P[i][0] + nx * off, cz = P[i][1] + nz * off;
    for (const sd of [-1, 1]) { const x = cx + nx * sd * w / 2, z = cz + nz * sd * w / 2; pos.push(x, (BR.some((br) => pin(x, z, br.p) && Math.abs(dx * br.u[0] + dz * br.u[1]) < 0.75) ? terrAt(x, z) : groundAt(x, z)) + lift, z); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setIndex(idx); gm.computeVertexNormals(); const m = new THREE.Mesh(gm, mat(col, cache)); m.receiveShadow = true; scene.add(m); return m; };
const rdM = {}; const MOTOR = ['residential', 'tertiary', 'service', 'unclassified'];
for (const r of data.roads) { if (!MOTOR.includes(r.k) || r.p.length < 2 || r.p.some(([x, z]) => x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3])) continue; ribbon(r.p, r.w, 0.07, 0, '#4b4b4f', rdM); if (r.k !== 'service') for (const sd of [-1, 1]) ribbon(r.p, 0.35, 0.16, sd * (r.w / 2 + 0.1), '#c4c1b8', rdM);
  if (r.k === 'tertiary') ribbon(r.p, 0.18, 0.09, 0, '#e3b93a', rdM); }
// bridge structures
{ const M = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide }), conc = M('#a9a398'), tan = M('#b3a68f'), rust = M('#4a3a33', 0.6), steel = M('#a88c42', 0.55);
  const beam = (p, q, w, h, m) => { const d = new THREE.Vector3().subVectors(q, p), k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d.length()), m); k.position.addVectors(p, q).multiplyScalar(0.5); k.lookAt(q); k.castShadow = k.receiveShadow = true; scene.add(k); };
  for (const br of BR) {
    const at = (t, w, dy = 0) => { const x = br.A[0] + br.u[0] * br.L * t + br.n[0] * w, z = br.A[1] + br.u[1] * br.L * t + br.n[1] * w; return new THREE.Vector3(x, br.y(x, z) + dy, z); };
    const ring = br.p.map((p) => new THREE.Vector2(...p)), pos = [], push = (x, z, dy) => pos.push(x, br.y(x, z) + dy, z);
    for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const dy of [0.02, -1.1]) for (const i of t) push(ring[i].x, ring[i].y, dy);
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; push(p.x, p.y, 0.02); push(q.x, q.y, 0.02); push(q.x, q.y, -1.1); push(p.x, p.y, 0.02); push(q.x, q.y, -1.1); push(p.x, p.y, -1.1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const deck = new THREE.Mesh(g, conc); deck.castShadow = deck.receiveShadow = true; scene.add(deck);
    // edges: concrete parapet with a chain-link fence whose posts curl inwards
    const link = new THREE.MeshStandardMaterial({ color: '#5a514b', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    for (const [w, inward] of [[br.w0, 1], [br.w1, -1]]) { beam(at(0, w, 0.55), at(1, w, 0.55), 0.55, 1.1, tan);
      const n = Math.round(br.L / 2.6); for (let i = 0; i <= n; i++) { const t = i / n; beam(at(t, w, 1.1), at(t, w, 3.0), 0.09, 0.09, rust); beam(at(t, w, 3.0), at(t, w + inward * 0.55, 3.35), 0.09, 0.09, rust); }
      for (const h of [2.1, 3.0]) beam(at(0, w, h), at(1, w, h), 0.06, 0.06, rust); beam(at(0, w, 2.05), at(1, w, 2.05), 0.02, 1.9, link); }
    const mid = (br.w0 + br.w1) / 2;
    if (br.w1 - br.w0 > 7) beam(at(0, mid, 0.05), at(1, mid, 0.05), br.w1 - br.w0 - 5.6, 0.04, M('#77757a'));
    if (br.style === 'plain') { // simple deck on concrete piers every 22 m
      for (let k = 1, n = Math.ceil(br.L / 22); k < n; k++) { const top = at(k / n, mid, -1), y = terrAt(top.x, top.z); if (top.y - y > 1) beam(new THREE.Vector3(top.x, y - 0.5, top.z), top, 1.4, 1.4, conc); }
    } else if (br.style === 'girder') {
      // barriers between road and sidewalks, double yellow lines and the hatched median
      for (const w of [br.w0 + 2.6, br.w1 - 2.6]) beam(at(0.01, w, 0.42), at(0.99, w, 0.42), 0.45, 0.85, tan);
      const yellow = M('#d9a826', 0.7); for (const w of [mid - 1.25, mid - 0.95, mid + 0.95, mid + 1.25]) beam(at(0, w, 0.1), at(1, w, 0.1), 0.14, 0.02, yellow);
      for (let t = 0.03; t < 0.97; t += 3.2 / br.L) beam(at(t, mid - 0.9, 0.1), at(t + 2 / br.L, mid + 0.9, 0.1), 0.35, 0.02, yellow);
      for (const w of [br.w0 + 1.5, mid - 3, mid + 3, br.w1 - 1.5]) beam(at(0, w, -1.8), at(1, w, -1.8), 0.7, 1.4, conc);
      for (const t of [0.32, 0.68]) for (const w of [mid - 4, mid + 4]) { const top = at(t, w, -2.4), y = terrAt(top.x, top.z); if (top.y - y > 1) beam(new THREE.Vector3(top.x, y - 0.5, top.z), top, 1.6, 1.6, conc); }
    } else {
      // steel deck arch: two lattice ribs, posts up to the deck and cross bracing
      const foot = (t, w) => { const p = at(t, w); return terrAt(p.x, p.z) + 1; }, w2 = [br.w0 + 2, br.w1 - 2], N = 16;
      const arch = w2.map((w) => { const s0 = foot(0.09, w), s1 = foot(0.91, w); return [...Array(N + 1)].map((_, i) => { const k = i / N, p = at(0.09 + 0.82 * k, w), crown = p.y - 2.6, base = s0 + (s1 - s0) * k, q = 1 - (2 * k - 1) ** 2; return new THREE.Vector3(p.x, base + (crown - base) * q, p.z); }); });
      arch.forEach((rib, side) => { for (let i = 0; i < N; i++) { const a = rib[i], b = rib[i + 1], a2 = a.clone().setY(a.y - 2), b2 = b.clone().setY(b.y - 2), t = 0.09 + 0.82 * i / N, d0 = at(t, w2[side], -1.2), d1 = at(t + 0.82 / N, w2[side], -1.2);
          beam(a, b, 0.55, 0.55, steel); beam(a2, b2, 0.55, 0.55, steel); beam(a, a2, 0.25, 0.25, steel); beam(a2, b, 0.2, 0.2, steel); if (d0.y - a.y > 0.8) { beam(a, d0, 0.3, 0.3, steel); beam(a, d1, 0.16, 0.16, steel); } }
        beam(at(0, w2[side], -1.6), at(1, w2[side], -1.6), 0.5, 0.9, steel); });
      for (let i = 0; i <= N; i += 2) { beam(arch[0][i], arch[1][i], 0.25, 0.25, steel); if (i < N) beam(arch[0][i], arch[1][i + 1], 0.16, 0.16, steel); }
    }
  } }
const accent = (re, fn) => { for (const b of data.buildings) { if (!re.test(nmOf(b))) continue; const o = b.outer.slice(0, -1), y0 = Math.min(...o.map((q) => groundAt(q[0], q[1]))), top = y0 + (b.h || 20);
  o.forEach((a, k) => { const c = o[(k + 1) % o.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < 5) return; let nx = dz / L, nz = -dx / L; if (pin((a[0] + c[0]) / 2 + nx * 0.3, (a[1] + c[1]) / 2 + nz * 0.3, o)) { nx = -nx; nz = -nz; }
    const panel = (d, w, ya, yb, color, out = 0.12, op) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, yb - ya, 0.12), new THREE.MeshStandardMaterial({ color, roughness: op ? 0.15 : 0.8, metalness: op ? 0.35 : 0 })); m.position.set(a[0] + dx / L * d + nx * out, (ya + yb) / 2, a[1] + dz / L * d + nz * out); m.rotation.y = Math.atan2(nx, nz); m.castShadow = m.receiveShadow = true; scene.add(m); };
    fn(panel, L, y0, top); }); } };
accent(/Bridge on Forbes/i, (panel, L, y0, top) => { panel(L / 2, L - 0.2, y0, y0 + 7.4, '#2b343b', 0.14, true); for (let d = 0.4; d < L; d += 2.8) panel(d, 0.14, y0, y0 + 7.4, '#171b1e', 0.22); panel(L / 2, L - 0.1, y0 + 7.4, y0 + 8, '#c9ccd0', 0.2);
  for (let d = 4; d < L - 1; d += 9.5) panel(d, 0.55, y0 + 8.4 + (Math.round(d) % 3), top - 0.6, '#e3c52f', 0.17); });
accent(/One [Oo]n Cent(re|er)/i, (panel, L, y0, top) => { const n = Math.max(1, Math.round(L / 11)), w = L / n; for (let i = 0; i < n; i++) { const d = i * w + w * 0.12; for (let y = y0 + 4.2; y < top - 4; y += 3.2) { panel(d, w * 0.22, y, y + 3.1, '#33363b', 0.13); panel(d, w * 0.15, y + 0.7, y + 2.5, '#202a35', 0.21, true); } }
  panel(L / 2, L - 0.2, top - 3.4, top - 0.4, '#3a3d43', 0.15); for (let d = 1.2; d < L - 1; d += 2.8) panel(d, 1.5, top - 2.9, top - 1, '#d8dde2', 0.23, true); panel(L / 2, L, y0, y0 + 3.8, '#23282d', 0.15, true); });
// one draw call per material instead of one per column, wall or kerb: merge everything that never moves
{ const groups = new Map(), key = (m, g) => [m.type, m.color?.getHexString(), m.map?.uuid, m.roughness, m.metalness, m.side, m.transparent, m.opacity, m.flatShading, m.emissive?.getHexString(), m.depthWrite, Object.keys(g.attributes).sort().join()].join('|');
  scene.updateMatrixWorld(true);
  for (const o of scene.children) { if (!o.isMesh || o.isInstancedMesh || o === terrain || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || o.material.isShaderMaterial || o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || o.material.side === THREE.BackSide || !o.visible || o.renderOrder) continue;
    const k = key(o.material, o.geometry) + o.castShadow + o.receiveShadow; (groups.get(k) || groups.set(k, []).get(k)).push(o); }
  for (const list of groups.values()) { if (list.length < 2) continue;
    const geos = list.map((o) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.clearGroups(); return g; });
    const merged = mergeGeometries(geos); if (!merged) continue; const m = new THREE.Mesh(merged, list[0].material); m.userData.merged = true; m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; for (const o of list) scene.remove(o); scene.add(m); } }
// trees measured by the laser scan, drawn light (one lumpy crown and a trunk each) in a few greens and shapes
{
  const lump = (r, x, y, z, sy) => new THREE.IcosahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z);
  const shapes = [mergeGeometries([lump(1, 0, 0, 0, 0.8), lump(0.65, 0.6, -0.25, 0.2, 0.8), lump(0.6, -0.55, -0.15, -0.3, 0.8)]), lump(1, 0, 0.1, 0, 1.15), mergeGeometries([lump(0.8, 0, -0.1, 0, 1), lump(0.55, 0, 0.7, 0, 1.2)])];
  const list = data.trees.filter(([x, z, h, cr]) => cr >= h * 0.1 && !solids.some((p) => Math.abs(p[0][0] - x) < 60 && pin(x, z, p)) && !BR.some((br) => pin(x, z, br.p)));
  const unit = new THREE.CylinderGeometry(0.16, 0.26, 1, 5).translate(0, 0.5, 0), trunks = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: '#5b4a3c', roughness: 1 }), list.length);
  const mats = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }), parts = shapes.map(() => []);
  list.forEach((t, i) => parts[Math.floor(hash(t[0] + 't' + t[1]) * 3)].push(i));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  const meshes = parts.map((ids, k) => { const m = new THREE.InstancedMesh(shapes[k], mats, ids.length); ids.forEach((i, n) => { const [x, z, h, cr] = list[i], g = terrAt(x, z), r = Math.max(cr, h * 0.22), u = hash(i + 'c');
      m.setMatrixAt(n, M.compose(new THREE.Vector3(x, g + h * 0.66, z), q, new THREE.Vector3(r, h * 0.33, r))); m.setColorAt(n, col.setHSL(0.2 + k * 0.035 + u * 0.03, 0.42, 0.24 + u * 0.1));
      trunks.setMatrixAt(i, M.compose(new THREE.Vector3(x, g - 0.2, z), q, new THREE.Vector3(1, h * 0.5, 1))); }); m.castShadow = true; return m; });
  scene.add(trunks, ...meshes);
}

for (const o of scene.children) o.userData.oakland = true;
return { terrAt, solids, group: scene, data };
}
