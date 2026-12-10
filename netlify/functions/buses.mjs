// Live Pittsburgh Regional Transit bus positions near the model, as JSON. PRT's public GTFS-realtime feed needs no key but cannot
// be read from a web page directly, so this relays it. Data used under PRT's Developer License Agreement.
const FEED = 'https://truetime.rideprt.org/gtfsrt-bus/vehicles';
const AREA = { south: 40.4305, north: 40.4545, west: -79.9645, east: -79.9180 };

function* fields(b) { // minimal protobuf reader: [field number, value]
  let i = 0;
  const varint = () => { let v = 0, m = 1, x; do { x = b[i++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; };
  while (i < b.length) {
    const key = varint(), wire = key % 8, n = Math.floor(key / 8);
    if (wire === 0) yield [n, varint()];
    else if (wire === 2) { const len = varint(); yield [n, b.subarray(i, i + len)]; i += len; }
    else if (wire === 5) { yield [n, b.readFloatLE(i)]; i += 4; }
    else if (wire === 1) { yield [n, b.readDoubleLE(i)]; i += 8; }
    else return;
  }
}
const msg = (b) => { const o = {}; for (const [n, v] of fields(b)) o[n] = v; return o; };
const text = (v) => (v ? v.toString('utf8') : '');

export function parse(buf) {
  const out = [];
  for (const [n, entity] of fields(buf)) {
    if (n !== 2) continue;
    const v = msg(entity)[4]; if (!v) continue;
    const veh = msg(v); if (!veh[2]) continue;
    const pos = msg(veh[2]), lat = pos[1], lon = pos[2];
    if (!(lat > AREA.south && lat < AREA.north && lon > AREA.west && lon < AREA.east)) continue;
    const trip = veh[1] ? msg(veh[1]) : {}, who = veh[8] ? msg(veh[8]) : {};
    out.push({ id: text(who[1]) || text(msg(entity)[1]), route: text(trip[5]), lat: +lat.toFixed(6), lon: +lon.toFixed(6), bearing: pos[3] ?? null, time: veh[5] || null });
  }
  return out;
}

export default async () => {
  try {
    const r = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`feed ${r.status}`);
    const buses = parse(Buffer.from(await r.arrayBuffer()));
    return new Response(JSON.stringify({ time: Math.floor(Date.now() / 1000), buses }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate', 'netlify-cdn-cache-control': 'public, max-age=15' } }); // many visitors, one request to PRT every 15 s
  } catch (e) {
    console.warn('buses', e);
    return new Response(JSON.stringify({ error: 'Bus positions are unavailable right now' }), { status: 502, headers: { 'content-type': 'application/json' } });
  }
};
