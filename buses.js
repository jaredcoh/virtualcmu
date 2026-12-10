// Pittsburgh Regional Transit buses where the live feed last reported them, gliding between reports.
const LAT0 = 40.4432, LON0 = -79.9435, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110950, EVERY = 15;
const BOXES = [[-500, -512, 500, 400], [-1724, -966, 524, 1334], [476, -1166, 2116, 234]];
const NOTICE = 'Reproduced with permission granted by Pittsburgh Regional Transit (PRT). The information has been provided by means of a nonexclusive, limited, and revocable license granted by PRT. PRT does not guarantee the accuracy, adequacy, completeness, or usefulness of any information. PRT provides this information "as is" without warranty of any kind, express or implied, including, but not limited to, warranties of merchantability or fitness for a particular purpose and assumes no responsibility for anyone\'s use of the information.';

export function initBuses({ THREE, scene, surfaceAt, groundAt, hud }) {
  const group = new THREE.Group(); scene.add(group);
  const body = new THREE.BoxGeometry(2.6, 2.6, 12), glass = new THREE.BoxGeometry(2.66, 1, 10.4), roof = new THREE.BoxGeometry(2.2, 0.3, 8), wheel = new THREE.CylinderGeometry(0.5, 0.5, 2.7, 12).rotateZ(Math.PI / 2);
  const white = new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#1b2630', roughness: 0.15, metalness: 0.4, emissive: '#ffd9a0', emissiveIntensity: 0 }), black = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 }), blue = new THREE.MeshStandardMaterial({ color: '#2356a8', roughness: 0.5 });
  const signs = new Map();
  const sign = (route) => {
    if (!signs.has(route)) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const k = c.getContext('2d'); k.fillStyle = '#10151c'; k.beginPath(); k.roundRect(2, 2, 124, 60, 14); k.fill(); k.fillStyle = '#ffc83d'; k.font = 'bold 38px Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(route || 'Bus', 64, 34, 112);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; signs.set(route, new THREE.SpriteMaterial({ map: t, fog: false }));
    }
    return signs.get(route);
  };
  function make(route) {
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); };
    add(body, white, 0, 1.85, 0); add(glass, dark, 0, 2.3, -0.2); add(roof, white, 0, 3.3, 0); add(body, blue, 0, 1.05, 0, 1.015, 0.2, 1.005);
    add(new THREE.BoxGeometry(2.3, 1.3, 0.1), dark, 0, 2.2, 6.02); // windscreen
    for (const z of [-3.8, 3.8]) add(wheel, black, 0, 0.5, z);
    const label = new THREE.Sprite(sign(route)); label.position.y = 5; label.scale.set(3, 1.5, 1); g.add(label);
    return g;
  }

  const buses = new Map();
  const line = document.createElement('div'); line.className = 'muted'; line.style.marginTop = '6px';
  line.innerHTML = '<label style="cursor:pointer"><input type="checkbox" checked> Live PRT buses</label> <span></span><details><summary>Bus data notice</summary><span></span></details>';
  line.querySelector('details > span').textContent = NOTICE;
  hud.insertBefore(line, hud.querySelector('#about'));
  const box = line.querySelector('input'), status = line.querySelector('label + span');
  box.addEventListener('change', () => { group.visible = box.checked; box.blur(); if (box.checked) poll(); });

  async function poll() {
    if (!box.checked || document.hidden) return;
    try {
      const j = await (await fetch('/.netlify/functions/buses')).json();
      if (!j.buses) throw new Error(j.error || 'no data');
      const seen = new Set();
      for (const b of j.buses) {
        if (b.time && j.time - b.time > 180) continue; // an old report is not a live bus
        const x = (b.lon - LON0) * KX, z = -(b.lat - LAT0) * KZ, turn = b.bearing == null ? null : Math.atan2(Math.sin(b.bearing * Math.PI / 180), -Math.cos(b.bearing * Math.PI / 180));
        if (!BOXES.some(([a, c, d, e]) => x > a && x < d && z > c && z < e)) continue; // no ground there in the model
        seen.add(b.id);
        let o = buses.get(b.id);
        if (!o || o.route !== b.route) { if (o) group.remove(o.g); o = { g: make(b.route), route: b.route, x, z, fx: x, fz: z, tx: x, tz: z, t: 1, turn: turn || 0 }; o.g.rotation.y = o.turn; buses.set(b.id, o); group.add(o.g); }
        else if (x !== o.tx || z !== o.tz) { const far = Math.hypot(x - o.x, z - o.z) > 400; Object.assign(o, { fx: far ? x : o.x, fz: far ? z : o.z, tx: x, tz: z, t: 0 }); }
        if (turn != null) o.turn = turn;
      }
      for (const [id, o] of buses) if (!seen.has(id)) { group.remove(o.g); buses.delete(id); }
      update(0, glow);
      status.textContent = `· ${seen.size} in view of the model`;
    } catch (e) { console.warn('buses unavailable', e); status.textContent = '· unavailable'; }
  }
  poll(); setInterval(poll, EVERY * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

  let glow = 0;
  function update(dt, night = 0) {
    if (night !== glow) { glow = night; dark.emissiveIntensity = night * 0.7; }
    for (const o of buses.values()) {
      o.t = Math.min(1, o.t + dt / EVERY); o.x = o.fx + (o.tx - o.fx) * o.t; o.z = o.fz + (o.tz - o.fz) * o.t;
      o.g.position.set(o.x, surfaceAt(o.x, o.z, groundAt(o.x, o.z) + 4) + 0.15, o.z);
      o.g.rotation.y += Math.atan2(Math.sin(o.turn - o.g.rotation.y), Math.cos(o.turn - o.g.rotation.y)) * Math.min(1, dt * 3);
    }
  }
  return { update, poll, list: () => [...buses].map(([id, o]) => ({ id, route: o.route, x: Math.round(o.x), z: Math.round(o.z) })) };
}
