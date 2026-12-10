// Forbes and Fifth with their markings and sidewalks, traffic signals, stop signs, crosswalks and street name signs
// (streets.json, from OpenStreetMap). The signals cycle, but not to the city's real timing.
export async function initStreets({ THREE, mergeGeometries, scene, groundAt, decks, circles }) {
  const data = await (await fetch('streets.json')).json();
  const group = new THREE.Group(); scene.add(group);
  // height of the road surface: a road bridge's deck where the road runs along one, otherwise the ground
  const roadY = (x, z, dx, dz) => {
    let h = groundAt(x, z);
    for (const d of decks) {
      const ex = (d.bx - d.ax) / d.len, ez = (d.bz - d.az) / d.len, t = (x - d.ax) * ex + (z - d.az) * ez;
      if (t < 0 || t > d.len || d.half < 3 || Math.abs(dx * ex + dz * ez) < 0.9 || Math.abs((x - d.ax) * ez - (z - d.az) * ex) > d.half + 3) continue;
      h = Math.max(h, d.ya + (d.yb - d.ya) * t / d.len);
    }
    return h;
  };
  const flat = {}; // colour -> triangle vertices, merged into one mesh each
  const tri = (col, ...v) => (flat[col] = flat[col] || []).push(...v.flat());
  function strip(pts, w, off, lift, col, dash) {
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, n = Math.ceil(L / (dash ? 1.5 : 2.5));
      for (let k = 0; k < n; k++, run += L / n) {
        if (dash && run % 9 > 3) continue;
        const at = (s, side) => { const x = ax + dx * s + nx * (off + side * w / 2), z = az + dz * s + nz * (off + side * w / 2); return [x, roadY(x, z, dx, dz) + lift, z]; };
        const s0 = k * L / n - (k || dash ? 0 : 0.6), s1 = (k + 1) * L / n + (k === n - 1 && !dash ? 0.6 : 0), a = at(s0, -1), b = at(s0, 1), c = at(s1, -1), d = at(s1, 1);
        tri(col, a, b, c, c, b, d);
      }
    }
  }
  for (const r of data.avenues) {
    strip(r.p, 2.6, r.w / 2 + 1.5, 0.12, '#bdb8ad'); strip(r.p, 2.6, -r.w / 2 - 1.5, 0.12, '#bdb8ad'); // sidewalks
    strip(r.p, r.w, 0, 0.18, '#47474b');
    for (const sd of [-1, 1]) strip(r.p, 0.14, sd * (r.w / 2 - 0.35), 0.21, '#e8e8e2');
    if (!r.one) for (const sd of [-1, 1]) strip(r.p, 0.12, sd * 0.14, 0.215, '#e3b93a');
    const lanes = Math.round(r.w / 3.3);
    for (let k = 1; k < lanes; k++) if (r.one || k * 2 !== lanes) strip(r.p, 0.13, -r.w / 2 + k * r.w / lanes, 0.212, '#e8e8e2', true);
  }
  for (const c of data.crossings) { // ladder crosswalks
    const [x, z] = c.p, [dx, dz] = c.d, nx = -dz, nz = dx;
    for (let o = -c.w / 2 + 0.5; o < c.w / 2 - 0.3; o += 1.2) {
      const p = (s, t) => { const px = x + dx * s + nx * (o + t), pz = z + dz * s + nz * (o + t); return [px, roadY(px, pz, dx, dz) + 0.23, pz]; };
      tri('#efefe9', p(-1.5, 0), p(-1.5, 0.55), p(1.5, 0), p(1.5, 0), p(-1.5, 0.55), p(1.5, 0.55));
    }
  }
  for (const [col, v] of Object.entries(flat)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const n = new Float32Array(v.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.receiveShadow = true; group.add(m);
  }

  // ---------- signals ----------
  const poles = [], arms = [], housings = [], lamps = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const place = (list, x, y, z, turn, sx, sy, sz) => list.push(M.clone().compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(Y, turn), new THREE.Vector3(sx, sy, sz)));
  const blade = new Map();
  function nameSign(name, x, y, z, turn) {
    if (!blade.has(name)) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 48; const k = c.getContext('2d'); k.fillStyle = '#0b6b3a'; k.fillRect(0, 0, 256, 48); k.strokeStyle = '#fff'; k.lineWidth = 2; k.strokeRect(2, 2, 252, 44);
      k.fillStyle = '#fff'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = 'bold 28px Arial'; const short = name.replace(/ Avenue$/, ' Ave').replace(/ Street$/, ' St').replace(/ Boulevard$/, ' Blvd').replace(/ Drive$/, ' Dr');
      k.fillText(short, 128, 25, 244);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; blade.set(name, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 }));
    }
    for (const face of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.36), blade.get(name)); m.position.set(x + Math.sin(turn + face) * 0.02, y, z + Math.cos(turn + face) * 0.02); m.rotation.y = turn + face; group.add(m); }
  }
  for (const s of data.signals) {
    const [x, z] = s.p, main = s.arms[0].d, named = new Set();
    for (const a of s.arms) {
      if (!a.in) continue;
      const dx = -a.d[0], dz = -a.d[1], rx = -dz, rz = dx; // heading of traffic arriving on this arm, and its right
      const cross = Math.max(7, ...s.arms.filter((o) => Math.abs(o.d[0] * dx + o.d[1] * dz) < 0.7).map((o) => o.w));
      const back = cross / 2 + 1.6, side = a.w / 2 + 1.1, px = x - dx * back + rx * side, pz = z - dz * back + rz * side, y = roadY(px, pz, dx, dz);
      const face = Math.atan2(-dx, -dz), reach = Math.min(7, a.w / 2 + 1.2), phase = Math.abs(dx * main[0] + dz * main[1]) > 0.7 ? 'A' : 'B';
      place(poles, px, y + 3, pz, face, 1, 6, 1); circles.push([px, pz, 0.25]);
      place(arms, px - rx * reach / 2, y + 5.8, pz - rz * reach / 2, Math.atan2(-rz, rx), reach, 1, 1);
      for (const [d, h] of [[reach - 0.4, 5.25], [0.25, 3.4]]) { // one head over the road, one on the pole
        const hx = px - rx * d, hz = pz - rz * d;
        place(housings, hx, y + h, hz, face, 1, 1, 1);
        [['red', 0.34], ['yellow', 0], ['green', -0.34]].forEach(([c, dy]) => place((lamps[phase + c] = lamps[phase + c] || []), hx - dx * 0.19, y + h + dy, hz - dz * 0.19, face, 1, 1, 1));
      }
      if (a.n && !named.has(a.n)) { named.add(a.n); nameSign(a.n, px, y + 6.35 + (named.size - 1) * 0.4, pz, Math.atan2(rx, rz)); }
    }
  }
  const inst = (geo, mat, list) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; group.add(m); return m; };
  const steel = new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: 0.6, metalness: 0.4 });
  const p = inst(new THREE.CylinderGeometry(0.09, 0.12, 1, 8), steel, poles); if (p) p.castShadow = true;
  inst(new THREE.BoxGeometry(1, 0.1, 0.1), steel, arms);
  inst(new THREE.BoxGeometry(0.4, 1.12, 0.32), new THREE.MeshStandardMaterial({ color: '#d6a11c', roughness: 0.5 }), housings);
  const lampM = {}, disc = new THREE.CircleGeometry(0.13, 12);
  for (const [key, list] of Object.entries(lamps)) { const c = key.slice(1), mat = new THREE.MeshBasicMaterial({ color: '#222222' }); lampM[key] = [mat, new THREE.Color({ red: '#ff2b1c', yellow: '#ffc21a', green: '#19e27a' }[c]), c]; inst(disc, mat, list); }

  // ---------- stop signs ----------
  const posts = [], plates = [];
  for (const s of data.stops) {
    const [dx, dz] = s.d, rx = -dz, rz = dx, x = s.p[0] + rx * (s.w / 2 + 0.8), z = s.p[1] + rz * (s.w / 2 + 0.8), y = roadY(x, z, dx, dz), face = Math.atan2(-dx, -dz);
    place(posts, x, y + 1.1, z, face, 1, 2.2, 1); place(plates, x - dx * 0.05, y + 2.35, z - dz * 0.05, face, 1, 1, 1); circles.push([x, z, 0.2]);
  }
  inst(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), steel, posts);
  { const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d');
    k.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; k.lineTo(64 + 62 * Math.cos(a), 64 + 62 * Math.sin(a)); } k.closePath(); k.fillStyle = '#b3121f'; k.fill(); k.strokeStyle = '#fff'; k.lineWidth = 5; k.stroke();
    k.fillStyle = '#fff'; k.font = 'bold 40px Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('STOP', 64, 66);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    inst(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 }), plates); }

  // 60-second cycle: one direction green 26 s, yellow 3 s, all red 1 s, then the other
  function update() {
    const t = (Date.now() / 1000) % 60, state = (u) => (u < 26 ? 'green' : u < 29 ? 'yellow' : 'red');
    const now = { A: state(t), B: state((t + 30) % 60) };
    for (const [key, [mat, on, c]] of Object.entries(lampM)) { if (now[key[0]] === c) mat.color.copy(on); else mat.color.copy(on).multiplyScalar(0.07); }
  }
  update();
  return { update, group, data };
}
