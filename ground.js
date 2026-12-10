// Things that build up on the ground through the week, drawn only around the camera: lawns grow and are mown on Monday,
// autumn leaves pile up under the trees and are raked, and spring flowers open.
const REACH = 48, STEP = 0.75;
const hash = (x, z, k = 0) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export function initGround({ THREE, scene, camera, groundAt, lawnAt }) {
  const mat = () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  const shape = (verts) => { const both = []; for (let i = 0; i < verts.length; i += 3) both.push(verts[i], verts[i + 1], verts[i + 2], verts[i], verts[i + 2], verts[i + 1]); const g = new THREE.BufferGeometry(), p = new Float32Array(both.flat()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g; };
  const blades = []; for (let i = 0; i < 5; i++) { const a = i * 2.39, x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16, w = 0.035; blades.push([x - w, 0, z], [x + w, 0, z], [x + Math.cos(a) * 0.09, 1, z + Math.sin(a) * 0.09]); }
  const petals = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, b = a + 0.8; petals.push([0, 1, 0], [Math.cos(a), 1.04, Math.sin(a)], [Math.cos(b), 1.04, Math.sin(b)]); }
  const leaf = [[0, 0, -1], [0.62, 0.12, 0], [0, 0, 1], [0, 0, -1], [0, 0, 1], [-0.62, 0.12, 0]];
  const make = (verts, max) => { const m = new THREE.InstancedMesh(shape(verts), mat(), max); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); m.setColorAt(0, new THREE.Color()); return m; };
  const grass = make(blades, 14000), flowers = make(petals, 5000), litter = make(leaf, 45000);

  let trees = null, treesAt = 0, last = '', season = 'summer', week = 0, hidden = false;
  function findTrees() { // every deciduous tree trunk position, bucketed in 20 m squares
    trees = new Map(); const m = new THREE.Matrix4(), v = new THREE.Vector3();
    scene.traverse((o) => { if (!o.isInstancedMesh || o.material.userData.leaves !== 'deciduous') return; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m); const key = Math.floor(v.x / 20) + ',' + Math.floor(v.z / 20); (trees.get(key) || trees.set(key, []).get(key)).push([v.x, v.z]); } });
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  function put(mesh, x, y, z, turn, tilt, sx, sy, sz, color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, turn, 0, 'YXZ')), S.set(sx, sy, sz))); mesh.setColorAt(mesh.count, C.set(color)); mesh.count++;
  }

  function rebuild(cx, cz) {
    grass.count = flowers.count = litter.count = 0;
    const tall = season === 'spring' || season === 'summer' ? 0.05 + 0.2 * week : season === 'autumn' ? 0.04 + 0.08 * week : 0;
    if (tall) for (let i = Math.floor((cx - REACH) / STEP); i <= (cx + REACH) / STEP; i++) for (let j = Math.floor((cz - REACH) / STEP); j <= (cz + REACH) / STEP; j++) {
      const x = (i + hash(i, j)) * STEP, z = (j + hash(i, j, 1)) * STEP;
      if ((x - cx) ** 2 + (z - cz) ** 2 > REACH * REACH || !lawnAt(x, z)) continue;
      const y = groundAt(x, z), u = hash(i, j, 2);
      put(grass, x, y, z, u * 6.28, 0, 1, tall * (0.6 + u * 0.8), 1, u < 0.33 ? '#6fa83e' : u < 0.66 ? '#82bb49' : '#62943a');
      // flowers come up in drifts, more of them as the week goes on
      if (season === 'spring' && hash(Math.floor(x / 5), Math.floor(z / 5), 3) > 0.7 && hash(i, j, 4) < 0.12 + 0.35 * week) {
        const k = hash(Math.floor(x / 5), Math.floor(z / 5), 5);
        put(flowers, x + 0.2, y, z + 0.1, u * 6.28, 0, 0.12, tall * 0.9 + 0.08, 0.12, k < 0.3 ? '#f4d52c' : k < 0.55 ? '#f7f5ee' : k < 0.8 ? '#8d6fd1' : '#e8769f');
      }
    }
    if (season === 'autumn') {
      const per = Math.round(10 + 480 * week), near = 34;
      for (let i = Math.floor((cx - REACH) / 20); i <= (cx + REACH) / 20; i++) for (let j = Math.floor((cz - REACH) / 20); j <= (cz + REACH) / 20; j++) for (const [tx, tz] of trees.get(i + ',' + j) || []) {
        if ((tx - cx) ** 2 + (tz - cz) ** 2 > near * near) continue;
        for (let n = 0; n < per; n++) {
          const a = hash(tx, tz, n) * 6.28, d = Math.pow(hash(tx, tz, n + 500), 0.7) * 5.5, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d, u = hash(x, z, 7), size = 0.11 + hash(x, z, 9) * 0.08;
          put(litter, x, groundAt(x, z) + 0.02 + hash(x, z, 8) * 0.05 * week, z, a * 3, (u - 0.5) * 0.5, size, size, size, u < 0.3 ? '#b4481f' : u < 0.6 ? '#d08a1e' : u < 0.8 ? '#8a5a2b' : u < 0.92 ? '#d9b432' : '#9c2f22');
        }
      }
    }
    for (const m of [grass, flowers, litter]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  function update() {
    const x = camera.position.x, z = camera.position.z, high = camera.position.y - groundAt(x, z) > 45;
    for (const m of [grass, flowers, litter]) m.visible = !high && !hidden;
    if (high || hidden) return;
    const key = `${Math.round(x / 12)},${Math.round(z / 12)},${season},${week.toFixed(2)},${treesAt}`;
    if (key === last) return; last = key;
    if (!trees) findTrees();
    rebuild(Math.round(x / 12) * 12, Math.round(z / 12) * 12);
  }
  // week: 0 just after Monday's mowing and raking, 1 at the end of Sunday
  const set = (o) => { season = o.season; week = o.week; hidden = o.snow > 0.3; if (o.trees !== treesAt) { treesAt = o.trees; trees = null; } };
  return { set, update, counts: () => ({ grass: grass.count, flowers: flowers.count, leaves: litter.count }) };
}
