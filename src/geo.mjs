// Which borough or ZIP code area a point falls in.
//
// The borough boundaries (gthc-hcne) and NYC Health's Modified ZIP Code Tabulation Areas (pri4-ifjk)
// are GeoJSON polygons. A point belongs to the polygon it is inside of; a point inside none of them
// (a bridge, a pier, the shoreline) goes to the nearest edge within 300 meters, or nowhere.

// One entry per polygon part: the first ring is the outline, the rest are holes.
export function polysFrom(features, nameOf) {
  const polys = [];
  for (const ft of features) {
    const name = nameOf(ft);
    const multi = ft.geometry.type === 'Polygon' ? [ft.geometry.coordinates] : ft.geometry.coordinates;
    for (const poly of multi) {
      const rings = poly.map((ring) => {
        let a = 180, b = -180, c = 90, d = -90;
        for (const [x, y] of ring) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
        return { ring, bbox: [a, c, b, d] };
      });
      polys.push({ name, rings });
    }
  }
  return polys;
}

function inRing(x, y, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
const KY = 110574, KX = 111320 * Math.cos((40.7 * Math.PI) / 180);
function segDist(px, py, ax, ay, bx, by) {
  const dx = (bx - ax) * KX, dy = (by - ay) * KY, ex = (px - ax) * KX, ey = (py - ay) * KY;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? (ex * dx + ey * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ex - t * dx, ey - t * dy);
}

/** A function (lat, lng) => polygon name or null. Results are remembered: many crashes share a point. */
export function makeLocator(polys, skipNear = null) {
  const cache = new Map();
  const NEAR = 300; // metres
  const padX = NEAR / KX, padY = NEAR / KY;
  function locate(lat, lng) {
    // inside a polygon (outer ring in, holes out)
    for (const p of polys) {
      const o = p.rings[0];
      if (lng < o.bbox[0] || lng > o.bbox[2] || lat < o.bbox[1] || lat > o.bbox[3]) continue;
      if (!inRing(lng, lat, o.ring)) continue;
      let hole = false;
      for (let k = 1; k < p.rings.length; k++) if (inRing(lng, lat, p.rings[k].ring)) { hole = true; break; }
      if (!hole) return { b: p.name, how: 'in' };
    }
    // nearest borough edge within NEAR metres (bridges, piers, shoreline)
    let best = Infinity, bn = null;
    for (const p of polys) {
      if (p.name === skipNear) continue;
      const o = p.rings[0];
      if (lng < o.bbox[0] - padX || lng > o.bbox[2] + padX || lat < o.bbox[1] - padY || lat > o.bbox[3] + padY) continue;
      const r = o.ring;
      for (let i = 1; i < r.length; i++) {
        if (Math.abs(r[i][1] - lat) > 0.01 && Math.abs(r[i - 1][1] - lat) > 0.01) continue;
        const d = segDist(lng, lat, r[i - 1][0], r[i - 1][1], r[i][0], r[i][1]);
        if (d < best) { best = d; bn = p.name; }
      }
    }
    return best <= NEAR ? { b: bn, how: 'near' } : { b: null, how: 'out' };
  }
  return (lat, lng, key) => {
    const hit = cache.get(key);
    if (hit) return hit;
    const r = locate(lat, lng);
    cache.set(key, r);
    return r;
  };
}

/** Coordinates inside a box around the city; the data also holds zeros and a few far-away points. */
export const validCoord = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0 && lat > 40.45 && lat < 40.95 && lng > -74.3 && lng < -73.65;
