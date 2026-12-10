// Where things are in the sky over campus. Directions are given as elevation and compass azimuth in degrees.
// Moon: low-precision lunar theory (about half a degree). Planets: JPL's approximate Keplerian elements.
// Stars: J2000 positions of the brighter stars that can be picked out from a city.
export const LAT = 40.4432, LON = -79.9435, RAD = Math.PI / 180;
const days = (date) => date.getTime() / 86400000 - 10957.5; // since J2000
const norm = (a) => ((a % 360) + 360) % 360;
const OBL = 23.4393 * RAD;

export function horizontal(ra, dec, date) { // ra, dec in radians
  const h = ((18.697374558 + 24.06570982441908 * days(date)) % 24) * 15 * RAD + LON * RAD - ra, la = LAT * RAD;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(h));
  return { el: el / RAD, az: norm(az / RAD) };
}
const equatorial = (lon, lat) => [Math.atan2(Math.sin(lon) * Math.cos(OBL) - Math.tan(lat) * Math.sin(OBL), Math.cos(lon)), Math.asin(Math.sin(lat) * Math.cos(OBL) + Math.cos(lat) * Math.sin(OBL) * Math.sin(lon))];
const sunLongitude = (d) => { const g = (357.529 + 0.98560028 * d) * RAD; return (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; };

export function sunAt(date) { return horizontal(...equatorial(sunLongitude(days(date)), 0), date); }

export function moonAt(date) {
  const d = days(date), s = (a) => Math.sin(a * RAD);
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d, D = 297.850 + 12.190749 * d, Ms = 357.529 + 0.98560028 * d;
  const lon = (L + 6.289 * s(M) + 1.274 * s(2 * D - M) + 0.658 * s(2 * D) + 0.214 * s(2 * M) - 0.186 * s(Ms) - 0.114 * s(2 * F)) * RAD;
  const lat = (5.128 * s(F) + 0.281 * s(M + F) + 0.278 * s(M - F) + 0.173 * s(2 * D - F)) * RAD;
  const p = horizontal(...equatorial(lon, lat), date);
  p.el -= 0.95 * Math.cos(p.el * RAD); // seen from the ground, not the Earth's centre
  const away = Math.acos(Math.cos(lat) * Math.cos(lon - sunLongitude(d)));
  p.lit = (1 - Math.cos(away)) / 2; p.waxing = Math.sin(lon - sunLongitude(d)) > 0;
  return p;
}

// a (au), e, inclination, mean longitude, longitude of perihelion, of the node; then their change per century
const ORBIT = {
  Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 3.7e-7, 1.906e-5, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 3.9e-6, -4.107e-5, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 5.62e-6, -4.392e-5, -0.01294668, 35999.37244981, 0.32327364, 0],
  Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 1.847e-5, 7.882e-5, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
function place(name, T) { // heliocentric ecliptic coordinates
  const o = ORBIT[name], at = (i) => o[i] + o[i + 6] * T, a = at(0), e = at(1), I = at(2) * RAD, L = at(3), peri = at(4), node = at(5) * RAD;
  const M = (norm(L - peri + 180) - 180) * RAD; let E = M; for (let i = 0; i < 6; i++) E += (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), w = peri * RAD - node;
  const c = Math.cos(w), s = Math.sin(w), co = Math.cos(node), so = Math.sin(node), ci = Math.cos(I), si = Math.sin(I);
  return [(c * co - s * so * ci) * x + (-s * co - c * so * ci) * y, (c * so + s * co * ci) * x + (-s * so + c * co * ci) * y, s * si * x + c * si * y];
}
export function planetsAt(date) {
  const T = days(date) / 36525, earth = place('Earth', T);
  return [['Mercury', 0, '#d9d2c5'], ['Venus', -4.1, '#fff6dd'], ['Mars', 0.2, '#ff9a6a'], ['Jupiter', -2.4, '#ffeccb'], ['Saturn', 0.7, '#f0d89a']].map(([name, mag, color]) => {
    const p = place(name, T).map((v, i) => v - earth[i]);
    return { name, mag, color, ...horizontal(...equatorial(Math.atan2(p[1], p[0]), Math.atan2(p[2], Math.hypot(p[0], p[1]))), date) };
  });
}

// right ascension (hours), declination (degrees), magnitude
export const STARS = [
  // Sirius, Arcturus, Vega, Capella, Rigel, Procyon, Betelgeuse, Altair, Aldebaran, Antares, Spica, Pollux, Fomalhaut, Deneb, Regulus
  [6.752, -16.72, -1.46], [14.261, 19.18, -0.05], [18.616, 38.78, 0.03], [5.278, 46.0, 0.08], [5.242, -8.2, 0.13], [7.655, 5.22, 0.34], [5.919, 7.41, 0.5], [19.846, 8.87, 0.76], [4.599, 16.51, 0.86], [16.49, -26.43, 1.06], [13.42, -11.16, 0.97], [7.755, 28.03, 1.14], [22.961, -29.62, 1.16], [20.69, 45.28, 1.25], [10.14, 11.97, 1.39],
  // Orion, Canis Major, Gemini, Auriga, Taurus
  [5.419, 6.35, 1.64], [5.603, -1.2, 1.69], [5.679, -1.94, 1.77], [5.533, -0.3, 2.23], [5.796, -9.67, 2.09], [6.977, -28.97, 1.5], [7.14, -26.39, 1.84], [6.378, -17.96, 1.98], [7.402, -29.3, 2.45], [7.577, 31.89, 1.58], [6.629, 16.4, 1.93], [5.992, 44.95, 1.9], [5.995, 37.21, 2.62], [4.95, 33.17, 2.69], [5.438, 28.61, 1.65], [3.791, 24.11, 2.87], [3.82, 24.05, 3.62], [3.753, 24.11, 3.7], [3.772, 24.37, 3.87],
  // Big Dipper, Little Dipper
  [11.062, 61.75, 1.79], [11.031, 56.38, 2.37], [11.897, 53.69, 2.44], [12.257, 57.03, 3.31], [12.9, 55.96, 1.77], [13.399, 54.93, 2.04], [13.792, 49.31, 1.86], [2.53, 89.26, 1.98], [14.845, 74.16, 2.08], [15.345, 71.83, 3.05],
  // Cassiopeia, Cepheus, Perseus, Andromeda, Pegasus, Aries
  [0.153, 59.15, 2.28], [0.675, 56.54, 2.24], [0.945, 60.72, 2.47], [1.43, 60.24, 2.68], [1.907, 63.67, 3.38], [21.31, 62.59, 2.45], [3.405, 49.86, 1.8], [3.136, 40.96, 2.12], [3.902, 31.88, 2.85], [0.14, 29.09, 2.06], [1.162, 35.62, 2.05], [2.065, 42.33, 2.17], [23.079, 15.21, 2.48], [23.063, 28.08, 2.42], [0.221, 15.18, 2.83], [21.736, 9.88, 2.39], [2.12, 23.46, 2.0], [1.911, 20.81, 2.64],
  // Cetus, Cygnus, Lyra, Aquila, Draco, Ophiuchus, Corona Borealis, Hercules
  [0.726, -17.99, 2.04], [3.038, 4.09, 2.53], [20.371, 40.26, 2.23], [20.77, 33.97, 2.48], [19.75, 45.13, 2.87], [19.512, 27.96, 3.18], [18.982, 32.69, 3.24], [19.771, 10.61, 2.72], [17.943, 51.49, 2.23], [17.582, 12.56, 2.08], [17.173, -15.72, 2.43], [15.578, 26.71, 2.23], [16.504, 21.49, 2.77],
  // Leo, Virgo, Boötes, Corvus, Hydra, Libra, Scorpius, Sagittarius, Capricornus, Aquarius
  [11.818, 14.57, 2.14], [10.333, 19.84, 2.08], [11.235, 20.52, 2.56], [12.694, -1.45, 2.74], [13.036, 10.96, 2.83], [14.75, 27.07, 2.37], [13.911, 18.4, 2.68], [12.263, -17.54, 2.59], [12.573, -23.4, 2.65], [9.46, -8.66, 1.98], [15.283, -9.38, 2.61], [14.848, -16.04, 2.75], [16.006, -22.62, 2.32], [16.091, -19.81, 2.62], [17.56, -37.1, 1.63], [17.622, -43.0, 1.87], [16.836, -34.29, 2.29], [18.403, -34.38, 1.85], [18.921, -26.3, 2.05], [19.044, -29.88, 2.6], [21.784, -16.13, 2.85], [22.096, -0.32, 2.96],
];
export function starsAt(date) { return STARS.map(([ra, dec, mag]) => ({ mag, ...horizontal(ra * 15 * RAD, dec * RAD, date) })); }
