// "Something wrong?" reports and feature requests from visitors -> GitHub Issues on this repo, so they can be gathered and fixed later
// (tools/issues_pull.py). The screenshot is committed to the `reports` branch (never deployed) and shown in the issue.
//
// Netlify environment variables:
//   GITHUB_TOKEN  fine-grained token for this repo only: Contents read/write + Issues read/write
//   GITHUB_REPO   optional, defaults to jaredcoh/virtualcmu
const REPO = process.env.GITHUB_REPO || 'jaredcoh/virtualcmu';
const BRANCH = 'reports', LABEL = 'something-wrong';
const MAX_SHOT = 900_000, MAX_PHOTO = 950_000, MAX_PHOTOS = 3, MAX_NOTE = 2000;
const recent = new Map(); // ip -> timestamps (per warm instance; a light brake on floods)

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const gh = async (path, method = 'GET', body) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'virtualcmu-reports' },
  });
  if (!r.ok) throw new Error(`GitHub ${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n);
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v)) ? a.map((v) => Math.round(v * 100) / 100) : null;

export default async (req, context) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!process.env.GITHUB_TOKEN) return json(503, { error: 'Reporting is not configured yet' });
  const ip = context.ip || req.headers.get('x-nf-client-connection-ip') || '?', now = Date.now();
  const times = (recent.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  if (times.length >= 6) return json(429, { error: 'Too many reports from here; please try again in a few minutes' });
  let r; try { r = await req.json(); } catch { return json(400, { error: 'Bad JSON' }); }
  if (r.website) return json(200, { ok: true }); // honeypot field that people never fill
  const note = clean(r.note, MAX_NOTE).trim();
  if (note.length < 3) return json(400, { error: 'Please describe what looks wrong' });
  const cam = r.camera || {}, pos = nums(cam.position, 3), tgt = nums(cam.target, 3);
  if (!pos || !tgt) return json(400, { error: 'Missing camera view' });
  const jpeg = (v, max) => typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= max ? v : null;
  const shot = jpeg(r.screenshot, MAX_SHOT), photos = (Array.isArray(r.photos) ? r.photos : []).slice(0, MAX_PHOTOS).map((p) => jpeg(p, MAX_PHOTO)).filter(Boolean);
  const kind = r.kind === 'feature' ? 'feature' : 'bug';
  times.push(now); recent.set(ip, times);

  const id = clean(r.id, 24).replace(/[^a-z0-9]/gi, '') || now.toString(36), day = new Date().toISOString().slice(0, 10);
  const report = {
    id, created: new Date().toISOString(), kind, category: clean(r.category, 60), note, building: clean(r.building, 120),
    spot: nums(r.spot, 3), spotLatLon: nums(r.spotLatLon, 2),
    camera: { position: pos, target: tgt, fov: Number(cam.fov) || 55, mode: clean(cam.mode, 8), heading: Number(cam.heading) || 0, facing: clean(cam.facing, 12), pitch: Number(cam.pitch) || 0, latLon: nums(cam.latLon, 2) },
    link: clean(r.link, 300), viewport: nums(r.viewport, 2), page: clean(r.page, 200), userAgent: clean(req.headers.get('user-agent'), 200),
  };
  try {
    let img = '';
    if (shot) {
      const path = `reports/${day}/${id}.jpg`;
      await gh(`/contents/${path}`, 'PUT', { message: `Screenshot for report ${id}`, content: shot.split(',')[1], branch: BRANCH });
      report.screenshotPath = `${BRANCH}:${path}`;
      img = `![screenshot](https://raw.githubusercontent.com/${REPO}/${BRANCH}/${path})\n\n`;
    }
    report.photos = [];
    for (const [i, ph] of photos.entries()) { // the visitor's own photos, stored next to the screenshot
      const path = `reports/${day}/${id}-photo${i + 1}.jpg`;
      await gh(`/contents/${path}`, 'PUT', { message: `Photo ${i + 1} for report ${id}`, content: ph.split(',')[1], branch: BRANCH });
      report.photos.push(`${BRANCH}:${path}`);
    }
    const photoMd = report.photos.length ? '**Photos from the reporter:**\n\n' + report.photos.map((p, i) => `![photo ${i + 1}](https://raw.githubusercontent.com/${REPO}/${BRANCH}/${p.split(':')[1]})`).join('\n') + '\n\n' : '';
    const c = report.camera;
    const body = `${img}> ${note.replace(/\n/g, '\n> ')}\n\n` + photoMd + `- **Type:** ${kind === 'feature' ? 'Feature request' : 'Something wrong'}\n` +
      `- **Category:** ${report.category || 'Other'}\n- **Building:** ${report.building || '(none in view)'}\n` +
      `- **Facing:** ${c.facing} (heading ${c.heading}°, pitch ${c.pitch}°), ${c.mode} mode\n` +
      `- **View:** ${report.link || '(no link)'}\n` + (report.spot ? `- **Marked spot:** ${report.spot.join(', ')}\n` : '') +
      `\n<details><summary>Report JSON</summary>\n\n\`\`\`json\n${JSON.stringify(report, null, 1)}\n\`\`\`\n</details>\n`;
    const title = kind === 'feature' ? `Feature request: ${note.replace(/\s+/g, ' ').slice(0, 70)}` : `${report.category || 'Something wrong'}: ${report.building || 'campus'}: ${note.replace(/\s+/g, ' ').slice(0, 60)}`;
    const issue = await gh('/issues', 'POST', { title, body, labels: kind === 'feature' ? [LABEL, 'feature-request'] : [LABEL] });
    return json(201, { ok: true, issue: issue.number });
  } catch (e) {
    console.error(e);
    return json(502, { error: 'Could not file the report right now' });
  }
};

export const config = { path: '/api/report' };
