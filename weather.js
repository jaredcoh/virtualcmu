// Sky, time of day, seasons and live weather over campus.
// Sun position is calculated from the clock. Current weather: Open-Meteo.com (CC BY 4.0). Radar: NOAA NEXRAD composite
// served by the Iowa Environmental Mesonet. The visitor's browser asks both services directly.
import { LAT, LON, RAD, sunAt, moonAt, planetsAt, starsAt, STARS } from './astro.js';
import { initGround } from './ground.js';
export { sunAt };

export function seasonAt(date) {
  const [m, day] = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric' }).format(date).split('/').map(Number), v = m * 100 + day;
  return v >= 401 && v <= 510 ? 'spring' : v > 510 && v <= 928 ? 'summer' : v > 928 && v <= 1115 ? 'autumn' : 'winter';
}

export function initWeather({ THREE, scene, renderer, camera, sun, hemi, sky, sunDir, hud, groundAt, lawnAt }) {
  const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, col = (h) => new THREE.Color(h);
  const uni = { uSnow: { value: 0 }, uWet: { value: 0 }, uDry: { value: 0 } };
  const state = { vis: 1, night: 0, season: 'summer', cover: 0.3, rain: 0, snowfall: 0, windX: 1, windZ: 0 };
  const pick = { time: 'live', season: 'live', weather: 'live', day: 'live' };
  const ground = initGround({ THREE, scene, camera, groundAt, lawnAt });
  let live = null, radar = null, failed = false;

  // ---------- sky dome: gradient, sun, moon, stars and drifting cloud ----------
  sky.visible = false;
  const skyU = { uSunTrue: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uZen: { value: col('#4f86d6') }, uHor: { value: col('#c6d8e8') }, uCloud: { value: col('#ffffff') }, uShade: { value: col('#aab4c2') }, uCover: { value: 0.3 }, uNight: { value: 0 }, uDrift: { value: new THREE.Vector2() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform vec3 uSunTrue, uMoon, uZen, uHor, uCloud, uShade; uniform float uCover, uNight; uniform vec2 uDrift; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + 1.0), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s / 0.97; }
      void main(){
        vec3 d = normalize(vD); float up = max(d.y, 0.0);
        vec3 c = mix(uHor, uZen, pow(up, 0.55));
        float s = max(dot(d, uSunTrue), 0.0);
        if (uSunTrue.y > -0.03) c += vec3(1.0, 0.85, 0.6) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25) * (1.0 - uCover * 0.9);
        // the Moon (drawn twice its true size), lit from wherever the Sun really is
        vec3 off = (d - uMoon) / 0.0095; float r2 = dot(off, off);
        if (r2 < 1.0 && uMoon.y > -0.01) {
          vec3 nrm = off - uMoon * sqrt(1.0 - r2);
          float face = smoothstep(-0.05, 0.2, dot(normalize(nrm), uSunTrue)) * (0.82 + 0.18 * n(off.xy * 4.0 + off.z * 3.0));
          c = mix(c, vec3(0.93, 0.93, 0.9), face * smoothstep(1.0, 0.8, r2) * mix(0.55, 1.0, uNight));
        }
        if (d.y > -0.02) {
          vec2 p = d.xz / (up + 0.16) * 1.6 + uDrift;
          float f = fbm(p), edge = 1.0 - uCover * 1.12;
          float m = smoothstep(edge + 0.02, edge + 0.34, f * 0.9 + 0.05) * step(0.02, uCover);
          m = max(m, smoothstep(0.8, 1.0, uCover));
          vec3 cc = mix(uCloud, uShade, clamp(fbm(p * 2.2 + 3.0) * 1.5 - 0.35 + (uCover - 0.6) * 0.8, 0.0, 1.0));
          c = mix(c, cc, m * smoothstep(-0.02, 0.1, d.y));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // ---------- stars and planets ----------
  const toward = (v, p) => v.set(Math.cos(p.el * RAD) * Math.sin(p.az * RAD), Math.sin(p.el * RAD), -Math.cos(p.el * RAD) * Math.cos(p.az * RAD));
  const NS = STARS.length + 5, stars = new THREE.BufferGeometry();
  for (const [name, n] of [['position', 3], ['tint', 3], ['size', 1]]) stars.setAttribute(name, new THREE.BufferAttribute(new Float32Array(NS * n), n));
  const starU = { uShow: { value: 0 }, uPix: { value: 1 } };
  const starFx = new THREE.Points(stars, new THREE.ShaderMaterial({ uniforms: starU, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute vec3 tint; attribute float size; uniform float uPix; varying vec3 vC; varying float vUp; void main(){ vC = tint; vUp = position.y; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; gl_PointSize = size * uPix; }',
    fragmentShader: 'uniform float uShow; varying vec3 vC; varying float vUp; void main(){ float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * uShow * smoothstep(0.0, 0.08, vUp); if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }' }));
  starFx.frustumCulled = false; scene.add(starFx);
  function placeStars(when) {
    const v = new THREE.Vector3(), c = col(), pos = stars.attributes.position, tint = stars.attributes.tint, size = stars.attributes.size;
    const planets = planetsAt(when);
    [...starsAt(when), ...planets].forEach((p, i) => { toward(v, p); pos.setXYZ(i, v.x, v.y, v.z); c.set(p.color || '#dfe8ff'); const b = clamp(1.05 - p.mag * 0.18, 0.45, 1); tint.setXYZ(i, c.r * b, c.g * b, c.b * b); size.setX(i, clamp(4.6 - p.mag * 0.85, 2, 8)); });
    pos.needsUpdate = tint.needsUpdate = size.needsUpdate = true; starU.uPix.value = renderer.getPixelRatio();
    return planets;
  }

  // ---------- rain and snow falling around the camera ----------
  const BOX = 90;
  const fall = (count, lines) => {
    const per = lines ? 2 : 1, pos = new Float32Array(count * per * 3), tip = new Float32Array(count * per);
    for (let i = 0; i < count; i++) { const x = Math.random() * BOX, y = Math.random() * BOX, z = Math.random() * BOX; for (let k = 0; k < per; k++) { pos.set([x, y, z], (i * per + k) * 3); tip[i * per + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
    const u = { uT: { value: 0 }, uWind: { value: new THREE.Vector2() }, uLight: { value: 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float tip; uniform float uT; uniform vec2 uWind;
        void main(){ vec3 v = vec3(uWind.x, ${lines ? '-14.0' : '-1.3'}, uWind.y);
          vec3 p = mod(position + v * uT ${lines ? '' : '+ vec3(sin(uT + position.y), 0.0, cos(uT * 0.8 + position.x)) * 0.6'} - cameraPosition, ${BOX}.0) - ${BOX / 2}.0 + cameraPosition;
          p -= normalize(v) * tip * 0.7;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; ${lines ? '' : 'gl_PointSize = clamp(90.0 / -mv.z, 1.0, 9.0);'} }`,
      fragmentShader: `uniform float uLight; void main(){ ${lines ? '' : 'if (length(gl_PointCoord - 0.5) > 0.5) discard;'} gl_FragColor = vec4(vec3(${lines ? '0.72, 0.78, 0.86' : '0.97, 0.98, 1.0'}) * uLight, ${lines ? '0.5' : '0.9'}); }` });
    const o = lines ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.visible = false; o.userData.count = count * per; scene.add(o); return o;
  };
  const rainFx = fall(9000, true), snowFx = fall(7000, false);

  // ---------- snow cover, wet surfaces, winter grass: patched into every standard material ----------
  const patched = new WeakSet();
  function patch(m) {
    if (patched.has(m) || !m.isMeshStandardMaterial) return; patched.add(m);
    const before = m.onBeforeCompile, key = m.customProgramCacheKey(), leaves = !!m.userData.leaves;
    m.onBeforeCompile = (s, r) => { before.call(m, s, r); Object.assign(s.uniforms, uni);
      s.fragmentShader = 'uniform float uSnow, uWet, uDry;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float wxUp = smoothstep(0.55, 0.85, inverseTransformDirection(normal, viewMatrix).y);
          ${leaves ? '' : 'float wxGrass = step(diffuseColor.r * 1.04, diffuseColor.g) * step(diffuseColor.b * 1.25, diffuseColor.g); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.75, 1.05, 0.9), uDry * wxGrass);'}
          diffuseColor.rgb *= 1.0 - 0.3 * uWet * wxUp; roughnessFactor = mix(roughnessFactor, 0.25, uWet * wxUp * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.85, 0.9), uSnow * wxUp); }`); };
    m.customProgramCacheKey = () => key + (leaves ? 'wxL' : 'wx'); m.needsUpdate = true;
  }

  // ---------- lit windows: make a night-time glow map from each facade texture's own glass ----------
  const glowCache = new Map(), litMats = [];
  function windowGlow(tex) {
    const img = tex.image;
    if (!img || !img.getContext || img.width > 1024 || img.height > 1024) return null;
    if (glowCache.has(img)) return glowCache.get(img);
    const w = img.width, h = img.height, src = img.getContext('2d').getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h); let n = 0;
    for (let i = 0; i < w * h; i++) { const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2]; if (b > r + 6 && b >= g && r < 120 && b < 190) { mask[i] = 1; n++; } }
    let out = null;
    if (n > w * h * 0.04 && n < w * h * 0.75) {
      const T = 4, W = Math.min(512, w * T), H = Math.min(512, h * T), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const k = cv.getContext('2d'), im = k.createImageData(W, H);
      const lit = [...Array(T * T)].map((_, i) => { const u = Math.abs(Math.sin((i + 1) * 78.233 + n) * 43758.5453) % 1; return u < 0.38 ? 0.55 + u : 0; });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const fx = x / W * T, fy = y / H * T, l = lit[Math.floor(fy) * T + Math.floor(fx)], p = Math.floor((fy % 1) * h) * w + Math.floor((fx % 1) * w), v = mask[p] ? l : 0, o = (y * W + x) * 4; im.data[o] = 255 * v; im.data[o + 1] = 196 * v; im.data[o + 2] = 112 * v; im.data[o + 3] = 255; }
      k.putImageData(im, 0, 0); out = cv;
    }
    glowCache.set(img, out); return out;
  }
  const lamps = [], seen = new WeakSet();
  function windows(m) {
    if (seen.has(m) || !m.isMeshStandardMaterial) return; seen.add(m);
    if (m.userData.lamp) { lamps.push([m, m.emissiveIntensity]); return; }
    if (!m.map || m.emissiveMap || m.emissive.getHex() !== 0) return;
    const cv = windowGlow(m.map); if (!cv) return;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.copy(m.map.repeat).multiplyScalar(0.25); t.offset.copy(m.map.offset);
    m.emissiveMap = t; m.emissive.set('#ffffff'); m.emissiveIntensity = 0; m.needsUpdate = true; litMats.push(m);
  }

  // ---------- trees through the year ----------
  const bare = (() => { // a leafless crown of limbs and twigs, once for the campus trees and once for the surrounding ones
    const make = (base, top, spread, thick, seed) => {
      const parts = [], rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, Y = new THREE.Vector3(0, 1, 0);
      const limb = (a, b, r) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.5, r, d.length(), 3, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts.push(g); };
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + rnd(), k = rnd(), from = new THREE.Vector3(0, base + (top - base) * 0.35 * k, 0), to = new THREE.Vector3(Math.cos(a) * spread * (0.55 + rnd() * 0.45), base + (top - base) * (0.5 + 0.5 * rnd()), Math.sin(a) * spread * (0.55 + rnd() * 0.45));
        limb(from, to, thick);
        for (let j = 0; j < 3; j++) { const m = from.clone().lerp(to, 0.35 + 0.22 * j); limb(m, m.clone().add(new THREE.Vector3((rnd() - 0.5) * spread * 0.8, rnd() * (top - base) * 0.28, (rnd() - 0.5) * spread * 0.8)), thick * 0.4); }
      }
      limb(new THREE.Vector3(0, base, 0), new THREE.Vector3(0, top, 0), thick * 1.2);
      const n = parts.reduce((a, g) => a + g.index.count, 0), pos = new Float32Array(n * 3); let o = 0;
      for (const g of parts) { const p = g.toNonIndexed().attributes.position.array; pos.set(p, o); o += p.length; }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeVertexNormals(); return out;
    };
    return { campus: make(3, 12.5, 3.8, 0.16, 5), light: make(-1.15, 0.95, 1.0, 0.045, 9) };
  })();
  const trees = new Map();
  function dressTrees(season) {
    const c = col(), hsl = {};
    scene.traverse((o) => {
      if (!o.isInstancedMesh || o.material.userData.leaves !== 'deciduous' || !o.instanceColor) return;
      let t = trees.get(o); if (!t) trees.set(o, (t = { geo: o.geometry, colors: o.instanceColor.array.slice(), season: 'summer' }));
      if (t.season === season) return; t.season = season;
      o.geometry = season === 'winter' ? bare[o.userData.light ? 'light' : 'campus'] : t.geo;
      for (let i = 0; i < o.count; i++) {
        c.fromArray(t.colors, i * 3); c.getHSL(hsl, THREE.SRGBColorSpace); const u = Math.abs(Math.sin((i + 1) * 12.9898 + o.count) * 43758.5453) % 1, green = hsl.h > 0.13 && hsl.h < 0.45;
        if (season === 'winter') c.setHSL(0.07, 0.14, 0.24 + u * 0.08, THREE.SRGBColorSpace);
        else if (season === 'autumn' && u > 0.16) c.setHSL(u < 0.42 ? 0.015 + u * 0.05 : u < 0.8 ? 0.07 + (u - 0.42) * 0.12 : 0.13, 0.7, 0.34 + (u * 7 % 1) * 0.12, THREE.SRGBColorSpace);
        else if (season === 'spring' && u > 0.88) c.setHSL(u > 0.94 ? 0.94 : 0.12, u > 0.94 ? 0.55 : 0.3, u > 0.94 ? 0.77 : 0.88, THREE.SRGBColorSpace);
        else if (season === 'spring' && green) c.setHSL(hsl.h - 0.02, hsl.s * 1.1, Math.min(0.55, hsl.l * 1.28), THREE.SRGBColorSpace);
        o.setColorAt(i, c);
      }
      o.instanceColor.needsUpdate = true;
    });
  }

  // ---------- live data ----------
  async function fetchWeather() {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,precipitation,snowfall,snow_depth,visibility,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=America%2FNew_York`;
    try { const j = await (await fetch(u)).json(); if (!j.current) throw new Error(j.reason || 'no data'); live = j.current; failed = false; } catch (e) { console.warn('weather unavailable', e); failed = true; }
  }
  const rcv = document.createElement('canvas'); rcv.width = rcv.height = 220; rcv.style.cssText = 'width:220px;height:220px;border-radius:8px;background:#1d2630;display:block;margin:6px 0';
  async function fetchRadar() {
    const Z = 8, n = 2 ** Z, wx = (LON + 180) / 360 * n * 256, wy = (1 - Math.log(Math.tan(LAT * RAD) + 1 / Math.cos(LAT * RAD)) / Math.PI) / 2 * n * 256, x0 = wx - 110, y0 = wy - 110;
    const off = document.createElement('canvas'); off.width = off.height = 220; const g = off.getContext('2d', { willReadFrequently: true }), stamp = Math.floor(Date.now() / 300000);
    const jobs = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + 219) / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + 219) / 256); ty++) jobs.push(new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, tx * 256 - x0, ty * 256 - y0); res(); }; im.onerror = rej; im.src = `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${Z}/${tx}/${ty}.png?_=${stamp}`; }));
    try {
      await Promise.all(jobs);
      // rain within about 3 km of campus (one pixel is about 460 m here): green is light, yellow moderate, red heavy
      const px = g.getImageData(104, 104, 13, 13).data; let hit = 0, strength = 0;
      for (let i = 0; i < px.length; i += 4) { const [r, gr, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]]; if (a < 128) continue; const s = r > 180 && gr < 100 && b < 100 ? 1 : r > 180 && gr > 130 && b < 100 ? 0.7 : gr > 120 && r < 90 && b < 120 ? 0.4 : 0; if (s) { hit++; strength = Math.max(strength, s); } }
      radar = { rain: hit >= 8 ? strength : 0 };
      const k = rcv.getContext('2d'); k.clearRect(0, 0, 220, 220); k.strokeStyle = '#4a5866'; for (const km of [25, 50]) { k.beginPath(); k.arc(110, 110, km / 0.465, 0, 7); k.stroke(); }
      k.drawImage(off, 0, 0); k.fillStyle = '#fff'; k.strokeStyle = '#c41230'; k.lineWidth = 2; k.beginPath(); k.arc(110, 110, 4, 0, 7); k.fill(); k.stroke(); k.lineWidth = 1; k.fillStyle = '#cfd8e0'; k.font = '10px sans-serif'; k.fillText('Radar · rings 25 and 50 km', 6, 214);
    } catch (e) { console.warn('radar unavailable', e); radar = null; }
  }

  // ---------- panel ----------
  const box = document.createElement('details'); box.id = 'wx'; box.style.marginTop = '8px';
  const opt = (id, label, list) => `<label class="muted" style="display:inline-block;margin:6px 8px 0 0">${label}<br><select data-wx="${id}">${list.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  box.innerHTML = '<summary>Sky and weather</summary><div class="muted" data-wx="now" style="margin-top:6px">Loading…</div><div class="muted" data-wx="sky"></div>'
    + opt('time', 'Time', [['live', 'Now'], ['7', 'Early morning'], ['12.5', 'Midday'], ['16.7', 'Late afternoon'], ['22', 'Night']])
    + opt('season', 'Season', [['live', 'Today'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']])
    + opt('weather', 'Weather', [['live', 'Live'], ['clear', 'Clear'], ['cloudy', 'Partly cloudy'], ['overcast', 'Overcast'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']])
    + opt('day', 'Lawn and leaves', [['live', 'Today'], ['0', 'Monday (just tidied)'], ['2', 'Wednesday'], ['4', 'Friday'], ['6', 'Sunday (overgrown)']])
    + '<div data-wx="radar"></div><div class="muted">Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener" style="color:inherit">Open-Meteo.com</a> (CC BY 4.0). Radar: NOAA NEXRAD via Iowa Environmental Mesonet. Your browser contacts both directly.</div>';
  hud.insertBefore(box, hud.querySelector('#about'));
  box.querySelector('[data-wx="radar"]').appendChild(rcv);
  const nowEl = box.querySelector('[data-wx="now"]'), skyEl = box.querySelector('[data-wx="sky"]');
  for (const s of box.querySelectorAll('select')) s.addEventListener('change', () => { pick[s.dataset.wx] = s.value; apply(); s.blur(); });

  const PRESET = { clear: { cover: 0.05 }, cloudy: { cover: 0.5 }, overcast: { cover: 1 }, rain: { cover: 0.95, rain: 0.7, vis: 0.5 }, snow: { cover: 0.95, snowfall: 0.8, lying: 1, vis: 0.4 }, fog: { cover: 0.9, vis: 0.12 } };
  const describe = (c) => (c === 0 ? 'clear' : c <= 2 ? 'partly cloudy' : c === 3 ? 'overcast' : c < 50 ? 'fog' : c < 60 ? 'drizzle' : c < 70 ? 'rain' : c < 80 ? 'snow' : c < 85 ? 'showers' : c < 90 ? 'snow showers' : 'thunderstorm');

  const instant = () => { // the moment being shown; a previewed season borrows a day from it, so the sun sits as it would then
    const now = new Date(); const day = { spring: [3, 20], summer: [5, 21], autumn: [9, 20], winter: [0, 15] }[pick.season]; if (day) now.setMonth(...day); if (pick.time === 'live') return now;
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(now)) + now.getMinutes() / 60;
    return new Date(now.getTime() + (Number(pick.time) - h) * 3600000);
  };

  function apply() {
    const when = instant(), s = sunAt(when), season = pick.season === 'live' ? seasonAt(when) : pick.season;
    // weather
    let cover = 0.35, rain = 0, snowfall = 0, lying = 0, vis = 1, wind = 3, from = 270, tempC = null;
    if (live) {
      cover = live.cloud_cover / 100; wind = live.wind_speed_10m; from = live.wind_direction_10m; tempC = live.temperature_2m;
      const code = live.weather_code, wet = live.precipitation > 0 || (code >= 51 && code <= 99);
      const amount = wet ? clamp(0.3 + live.precipitation / 4, 0.3, 1) : 0;
      const echo = radar?.rain || 0, strength = Math.max(amount, echo);
      if (strength) { if (live.snowfall > 0 || (code >= 71 && code <= 77) || code === 85 || code === 86 || tempC <= 0.5) snowfall = strength; else rain = strength; cover = Math.max(cover, 0.8); }
      lying = smooth(live.snow_depth || 0, 0.005, 0.05);
      vis = clamp((live.visibility ?? 24000) / 12000, 0.12, 1); if (code === 45 || code === 48) vis = Math.min(vis, 0.2);
    }
    if (pick.weather !== 'live') ({ cover = 0.35, rain = 0, snowfall = 0, lying = 0, vis = 1 } = PRESET[pick.weather]);
    const day = smooth(s.el, -6, 8), night = 1 - day, dusk = clamp(1 - Math.abs(s.el - 2) / 10, 0, 1) * (1 - cover * 0.7), grey = smooth(cover, 0.55, 1);
    Object.assign(state, { vis, night, season, cover, rain, snowfall, windX: -Math.sin(from * RAD) * wind, windZ: Math.cos(from * RAD) * wind });
    // light: the sun by day, a faint moon high in the south by night
    const moon = moonAt(when), up = s.el > -1, moonUp = moon.el > 0;
    toward(sunDir, up ? { el: Math.max(s.el, 4), az: s.az } : moonUp ? { el: Math.max(moon.el, 8), az: moon.az } : { el: 60, az: 180 });
    sun.color.copy(col('#fff1dc')).lerp(col('#ffab66'), dusk); if (!up) sun.color.set('#9db4ff');
    sun.intensity = up ? 2.6 * smooth(s.el, -1, 18) * (1 - 0.82 * grey) * (1 - 0.3 * cover) : (0.45 + (moonUp ? 0.6 * moon.lit : 0)) * (1 - 0.6 * cover);
    sun.position.copy(sunDir).multiplyScalar(600);
    hemi.intensity = 1.05 + (0.05 + 0.35 * grey) * day; hemi.color.copy(col('#8296cc')).lerp(col('#dbe9ff'), day); hemi.groundColor.copy(col('#4a4a55')).lerp(col('#6b6a52'), day).lerp(col('#b9c2d0'), lying * day);
    // sky colours
    const zen = col('#070b18').lerp(col('#3f78cf'), day).lerp(col('#5f6a9a'), dusk * 0.6).lerp(col('#7d8794').multiplyScalar(0.15 + 0.85 * day), grey);
    const hor = col('#141b2e').lerp(col('#c2d6ec'), day).lerp(col('#ef9a62'), dusk).lerp(col('#a9b1bb').multiplyScalar(0.1 + 0.9 * day), grey);
    skyU.uZen.value.copy(zen); skyU.uHor.value.copy(hor); skyU.uCover.value = cover; skyU.uNight.value = night; toward(skyU.uSunTrue.value, s); toward(skyU.uMoon.value, moon);
    skyU.uCloud.value.copy(col('#2a3248').lerp(col('#f4f6fa'), day).lerp(col('#ffc79a'), dusk * 0.7));
    skyU.uShade.value.copy(col('#12172a').lerp(col('#8993a3'), day).lerp(col('#7d6a82'), dusk * 0.6)).multiplyScalar(1 - 0.25 * rain);
    scene.fog.color.copy(hor);
    const planets = placeStars(when); starU.uShow.value = smooth(-s.el, 4, 12) * (1 - smooth(cover, 0.25, 0.95)) * (vis < 0.5 ? 0.2 : 1);
    const where = (p) => `${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(p.az / 45) % 8]}, ${Math.round(p.el)}° up`;
    const overhead = [...(moon.el > 2 ? [`Moon ${Math.round(moon.lit * 100)}% lit (${where(moon)})`] : []), ...planets.filter((p) => p.el > 5 && night > 0.5).map((p) => `${p.name} (${where(p)})`)];
    skyEl.textContent = overhead.length ? 'In the sky: ' + overhead.join(' · ') : '';
    // ground and season
    uni.uSnow.value = lying; uni.uWet.value = rain ? Math.max(0.5, rain) : 0; uni.uDry.value = season === 'winter' ? 0.9 : season === 'autumn' ? 0.35 : 0;
    scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) { patch(m); windows(m); } });
    dressTrees(season);
    const ny = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(ny.weekday), week = ((pick.day === 'live' ? weekday : Number(pick.day)) + (pick.day === 'live' ? Number(ny.hour) / 24 : 0.9)) / 7;
    ground.set({ season, week, snow: lying, trees: scene.children.length });
    for (const m of litMats) m.emissiveIntensity = night * 1.15;
    for (const [m, base] of lamps) m.emissiveIntensity = base + night * 2.4;
    for (const [fx, amount] of [[rainFx, rain], [snowFx, snowfall]]) { fx.visible = amount > 0; fx.geometry.setDrawRange(0, Math.floor(fx.userData.count * amount / 2) * 2); fx.material.uniforms.uWind.value.set(state.windX * 0.5, state.windZ * 0.5); fx.material.uniforms.uLight.value = 0.35 + 0.65 * day; }
    // words
    const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(when);
    nowEl.textContent = pick.weather === 'live' && live
      ? `${pick.time === 'live' && pick.season === 'live' ? `Pittsburgh, ${clock}` : 'Pittsburgh right now'}: ${Math.round(live.temperature_2m * 9 / 5 + 32)}°F, ${radar?.rain && !(live.precipitation > 0) ? 'precipitation on radar' : describe(live.weather_code)}, ${live.cloud_cover}% cloud, wind ${Math.round(live.wind_speed_10m * 2.237)} mph`
      : `${clock}${pick.weather === 'live' ? failed ? ' · live weather unavailable, showing a mild day' : ' · fetching live weather…' : ' · preview'}`;
  }

  let t = 0, since = 0, found = 0;
  function update(dt) {
    t += dt; since += dt; ground.update();
    skyU.uDrift.value.x -= state.windX * dt * 0.0022; skyU.uDrift.value.y -= state.windZ * dt * 0.0022;
    rainFx.material.uniforms.uT.value = t; snowFx.material.uniforms.uT.value = t;
    // the clock moves on, and the surroundings arrive after the campus
    if (since > 2) { since = 0; if (scene.children.length !== found || (found && t % 60 < 2)) { found = scene.children.length; apply(); } }
  }
  const refresh = () => Promise.all([fetchWeather(), fetchRadar()]).then(apply);
  apply(); refresh(); setInterval(refresh, 600000);

  return { state, update, apply, refresh, ground, when: () => instant(), set: (o) => { Object.assign(pick, o); apply(); }, get live() { return live; }, get radar() { return radar; } };
}
