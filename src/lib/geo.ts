/**
 * Safe GeoJSON handling: parsing, validation, measurement.
 * All farmer-supplied boundary geometry passes through here before storage.
 */

export interface BoundingBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface ParsedBoundary {
  ok: true;
  geometry: { type: 'Polygon'; coordinates: number[][][] };
  centroid: { lat: number; lon: number };
  bbox: BoundingBox;
  areaHa: number;
  vertices: number;
}

export interface BoundaryRejection {
  ok: false;
  reason: string;
}

export type FieldBoundaryGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface ParsedFieldBoundary {
  ok: true;
  geometry: FieldBoundaryGeometry;
  centroid: { lat: number; lon: number };
  bbox: BoundingBox;
  areaHa: number;
  vertices: number;
  polygons: number;
}

const MAX_VERTICES = 64;
const MAX_AREA_HA = 50_000; // 500 km² sanity ceiling for the demo
const EARTH_R = 6_378_137; // WGS84 equatorial radius (m)

export function parseBoundaryGeoJson(raw: string): ParsedBoundary | BoundaryRejection {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'GeoJSON is not valid JSON' };
  }
  if (typeof obj !== 'object' || obj === null) return { ok: false, reason: 'GeoJSON must be an object' };
  const o = obj as Record<string, unknown>;
  const type = o.type;
  // Accept a bare geometry or a Feature whose geometry is a Polygon
  let geometry: { type: unknown; coordinates: unknown } | undefined;
  if (type === 'Feature') {
    const g = o.geometry;
    if (typeof g === 'object' && g !== null) geometry = g as { type: unknown; coordinates: unknown };
  } else if (type === 'Polygon') {
    geometry = o as { type: unknown; coordinates: unknown };
  }
  if (!geometry || geometry.type !== 'Polygon') {
    return { ok: false, reason: 'boundary must be a GeoJSON Polygon (or a Feature containing one)' };
  }
  const rings = geometry.coordinates;
  if (!Array.isArray(rings) || rings.length === 0 || !Array.isArray(rings[0])) {
    return { ok: false, reason: 'polygon must have at least one ring array' };
  }
  // Use the exterior ring only; ignore holes (rejected if present for a farm field)
  if (rings.length > 1) return { ok: false, reason: 'farm boundaries cannot contain holes (multiple rings)' };
  const ring = rings[0] as unknown;
  if (!Array.isArray(ring)) return { ok: false, reason: 'ring must be an array of positions' };
  if (ring.length < 4) return { ok: false, reason: `polygon ring needs ≥ 4 positions (got ${ring.length})` };
  if (ring.length - 1 > MAX_VERTICES) {
    return { ok: false, reason: `too many vertices (${ring.length - 1}); maximum is ${MAX_VERTICES} for the demo` };
  }
  const pts: { lat: number; lon: number }[] = [];
  for (const p of ring) {
    if (!Array.isArray(p) || p.length < 2) return { ok: false, reason: 'each position must be [lon, lat] or [lon, lat, z]' };
    const lon = Number(p[0]);
    const lat = Number(p[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return { ok: false, reason: 'non-numeric coordinates rejected' };
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return { ok: false, reason: `out-of-range coordinate (${lon.toFixed(4)}, ${lat.toFixed(4)})` };
    }
    pts.push({ lat, lon });
  }
  // ring closure
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first.lat !== last.lat || first.lon !== last.lon) {
    return { ok: false, reason: 'ring is not closed (first and last positions must match)' };
  }
  // self-intersection (segment sweep, O(n²), n ≤ 64)
  if (hasSelfIntersection(pts)) {
    return { ok: false, reason: 'boundary self-intersects; draw a simple (non-crossing) polygon' };
  }
  const areaHa = polygonAreaHa(pts);
  if (areaHa <= 0) return { ok: false, reason: 'polygon has zero area' };
  if (areaHa > MAX_AREA_HA) {
    return { ok: false, reason: `polygon area ${(areaHa / 1000).toFixed(1)} km² exceeds the ${(MAX_AREA_HA / 1000).toFixed(0)} km² demo ceiling` };
  }
  const centroid = centroidOf(pts);
  const bbox = bboxOf(pts);
  return {
    ok: true,
    geometry: { type: 'Polygon', coordinates: [ring.map((p) => [Number(p[0]), Number(p[1])] as number[])] },
    centroid,
    bbox,
    areaHa: Number(areaHa.toFixed(2)),
    vertices: pts.length - 1,
  };
}

const MAX_FIELD_POLYGONS = 16;
const MAX_FIELD_TOTAL_VERTICES = 512;

interface GeoPoint { lat: number; lon: number }
interface ValidatedRing { points: GeoPoint[]; areaHa: number; centroid: GeoPoint }
interface ValidatedPolygon { rings: ValidatedRing[]; areaHa: number; centroid: GeoPoint }

/**
 * Validate field boundaries without normalizing their shape. Farm boundaries
 * keep their historical single-exterior contract; fields additionally support
 * holes and MultiPolygon geometry. Features and legacy CRS members are rejected
 * explicitly rather than silently extracted or rewritten.
 */
export function parseFieldBoundaryGeoJson(raw: string): ParsedFieldBoundary | BoundaryRejection {
  let obj: unknown;
  try { obj = JSON.parse(raw); } catch { return { ok: false, reason: 'GeoJSON is not valid JSON' }; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, reason: 'GeoJSON must be an object' };
  const record = obj as Record<string, unknown>;
  if ('crs' in record) return { ok: false, reason: 'legacy CRS members are not supported; use WGS84 longitude/latitude' };
  if (record.type !== 'Polygon' && record.type !== 'MultiPolygon') {
    return { ok: false, reason: 'field boundary must be a bare GeoJSON Polygon or MultiPolygon geometry' };
  }

  const polygonCoordinates = record.type === 'Polygon' ? [record.coordinates] : record.coordinates;
  if (!Array.isArray(polygonCoordinates) || polygonCoordinates.length === 0) {
    return { ok: false, reason: 'boundary must contain at least one polygon' };
  }
  if (polygonCoordinates.length > MAX_FIELD_POLYGONS) {
    return { ok: false, reason: `too many polygons (${polygonCoordinates.length}); maximum is ${MAX_FIELD_POLYGONS}` };
  }

  const polygons: ValidatedPolygon[] = [];
  let totalVertices = 0;
  for (let index = 0; index < polygonCoordinates.length; index++) {
    const polygon = validatePolygon(polygonCoordinates[index], index);
    if (!polygon.ok) return polygon;
    totalVertices += polygon.vertices;
    if (totalVertices > MAX_FIELD_TOTAL_VERTICES) {
      return { ok: false, reason: `too many vertices; maximum is ${MAX_FIELD_TOTAL_VERTICES}` };
    }
    polygons.push(polygon.value);
  }

  for (let i = 0; i < polygons.length; i++) {
    for (let j = i + 1; j < polygons.length; j++) {
      if (polygonsOverlap(polygons[i], polygons[j])) {
        return { ok: false, reason: `polygons ${i + 1} and ${j + 1} overlap or touch` };
      }
    }
  }

  const points = polygons.flatMap((polygon) => polygon.rings.flatMap((ring) => ring.points));
  const bbox = bboxOf(points);
  if (bbox.east - bbox.west > 180) {
    return { ok: false, reason: 'boundaries crossing the antimeridian are not supported' };
  }
  const areaHa = polygons.reduce((sum, polygon) => sum + polygon.areaHa, 0);
  if (areaHa <= 0) return { ok: false, reason: 'boundary has zero usable area' };
  if (areaHa > MAX_AREA_HA) {
    return { ok: false, reason: `boundary area ${(areaHa / 1000).toFixed(1)} km² exceeds the ${(MAX_AREA_HA / 1000).toFixed(0)} km² ceiling` };
  }
  const centroid = polygons.reduce((centroid, polygon) => ({
    lat: centroid.lat + polygon.centroid.lat * polygon.areaHa,
    lon: centroid.lon + polygon.centroid.lon * polygon.areaHa,
  }), { lat: 0, lon: 0 });
  centroid.lat /= areaHa;
  centroid.lon /= areaHa;

  return {
    ok: true,
    geometry: obj as FieldBoundaryGeometry,
    centroid: { lat: Number(centroid.lat.toFixed(6)), lon: Number(centroid.lon.toFixed(6)) },
    bbox,
    areaHa: Number(areaHa.toFixed(2)),
    vertices: totalVertices,
    polygons: polygons.length,
  };
}

/** True when two individually valid field boundaries overlap or touch. Invalid input returns false; callers validate each boundary first. */
export function fieldBoundariesOverlap(aRaw: string, bRaw: string): boolean {
  const a = parseFieldBoundaryGeoJson(aRaw);
  const b = parseFieldBoundaryGeoJson(bRaw);
  if (!a.ok || !b.ok) return false;
  const aPolygons = validatedPolygons(a.geometry);
  const bPolygons = validatedPolygons(b.geometry);
  return aPolygons.some((pa) => bPolygons.some((pb) => polygonsOverlap(pa, pb)));
}

function validatedPolygons(geometry: FieldBoundaryGeometry): ValidatedPolygon[] {
  const coordinates = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const polygons: ValidatedPolygon[] = [];
  for (const [index, polygonCoordinates] of coordinates.entries()) {
    const validated = validatePolygon(polygonCoordinates, index);
    if (validated.ok) polygons.push(validated.value);
  }
  return polygons;
}

function validatePolygon(raw: unknown, index: number):
  | { ok: true; value: ValidatedPolygon; vertices: number }
  | BoundaryRejection {
  const label = `polygon ${index + 1}`;
  if (!Array.isArray(raw) || raw.length === 0 || !Array.isArray(raw[0])) {
    return { ok: false, reason: `${label} must have at least one ring array` };
  }
  const rings: ValidatedRing[] = [];
  let vertices = 0;
  for (let ringIndex = 0; ringIndex < raw.length; ringIndex++) {
    const ring = validateRing(raw[ringIndex], `${label} ring ${ringIndex + 1}`);
    if (!ring.ok) return ring;
    rings.push(ring.value);
    vertices += ring.value.points.length;
  }
  const exterior = rings[0];
  for (let ringIndex = 1; ringIndex < rings.length; ringIndex++) {
    const hole = rings[ringIndex];
    if (hole.areaHa >= exterior.areaHa) return { ok: false, reason: `${label} hole ${ringIndex} is larger than its exterior ring` };
    if (ringsIntersect(exterior, hole) || !hole.points.every((point) => pointInRing(point, exterior.points))) {
      return { ok: false, reason: `${label} hole ${ringIndex} must be fully inside the exterior ring` };
    }
    for (let other = 1; other < ringIndex; other++) {
      if (ringsIntersect(rings[other], hole) || hole.points.some((point) => pointInRing(point, rings[other].points))) {
        return { ok: false, reason: `${label} holes must not overlap or touch` };
      }
    }
  }
  const areaHa = rings.reduce((sum, ring, ringIndex) => sum + (ringIndex === 0 ? ring.areaHa : -ring.areaHa), 0);
  if (areaHa <= 0) return { ok: false, reason: `${label} has no usable area after holes are excluded` };
  const centroid = rings.reduce((weighted, ring, ringIndex) => {
    const signedArea = ringIndex === 0 ? ring.areaHa : -ring.areaHa;
    return {
      lat: weighted.lat + ring.centroid.lat * signedArea,
      lon: weighted.lon + ring.centroid.lon * signedArea,
    };
  }, { lat: 0, lon: 0 });
  centroid.lat /= areaHa;
  centroid.lon /= areaHa;
  return { ok: true, value: { rings, areaHa, centroid }, vertices };
}

function validateRing(raw: unknown, label: string): { ok: true; value: ValidatedRing } | BoundaryRejection {
  if (!Array.isArray(raw)) return { ok: false, reason: `${label} must be an array of positions` };
  if (raw.length < 4) return { ok: false, reason: `${label} needs at least 4 positions` };
  if (raw.length - 1 > MAX_VERTICES) return { ok: false, reason: `${label} has too many vertices; maximum is ${MAX_VERTICES}` };
  const points: GeoPoint[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < raw.length; index++) {
    const position = raw[index];
    if (!Array.isArray(position) || (position.length !== 2 && position.length !== 3)) {
      return { ok: false, reason: `${label} position ${index + 1} must be [lon, lat] or [lon, lat, altitude]` };
    }
    if (position.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      return { ok: false, reason: `${label} position ${index + 1} contains a non-finite or non-numeric coordinate` };
    }
    const [lon, lat] = position;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return { ok: false, reason: `${label} position ${index + 1} is outside longitude/latitude bounds` };
    }
    if (index < raw.length - 1) {
      const key = `${lon},${lat}`;
      if (seen.has(key)) return { ok: false, reason: `${label} contains duplicate vertices` };
      seen.add(key);
    }
    points.push({ lat, lon });
  }
  const first = raw[0] as unknown[];
  const last = raw[raw.length - 1] as unknown[];
  if (first.length !== last.length || first.some((value, index) => value !== last[index])) {
    return { ok: false, reason: `${label} is not closed; first and last positions must match` };
  }
  if (ringSelfIntersects(points)) return { ok: false, reason: `${label} self-intersects` };
  const metrics = polygonMetrics(points);
  if (metrics.areaHa <= 0) return { ok: false, reason: `${label} has zero area` };
  return { ok: true, value: { points, areaHa: metrics.areaHa, centroid: metrics.centroid } };
}

function ringSelfIntersects(points: GeoPoint[]): boolean {
  const count = points.length - 1;
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === count - 1)) continue;
      if (segmentsTouch(points[i], points[(i + 1) % count], points[j], points[(j + 1) % count])) return true;
    }
  }
  return false;
}

function ringsIntersect(a: ValidatedRing, b: ValidatedRing): boolean {
  for (let i = 0; i < a.points.length - 1; i++) {
    for (let j = 0; j < b.points.length - 1; j++) {
      if (segmentsTouch(a.points[i], a.points[i + 1], b.points[j], b.points[j + 1])) return true;
    }
  }
  return false;
}

function polygonsOverlap(a: ValidatedPolygon, b: ValidatedPolygon): boolean {
  for (const aRing of a.rings) for (const bRing of b.rings) if (ringsIntersect(aRing, bRing)) return true;
  const insidePolygon = (point: GeoPoint, polygon: ValidatedPolygon) =>
    pointInRing(point, polygon.rings[0].points) && !polygon.rings.slice(1).some((hole) => pointInRing(point, hole.points));
  return a.rings[0].points.some((point) => insidePolygon(point, b)) || b.rings[0].points.some((point) => insidePolygon(point, a));
}

function pointInRing(point: GeoPoint, ring: GeoPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (pointOnSegment(point, a, b)) return true;
    const crosses = (a.lat > point.lat) !== (b.lat > point.lat) &&
      point.lon < ((b.lon - a.lon) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lon;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointOnSegment(point: GeoPoint, a: GeoPoint, b: GeoPoint): boolean {
  const cross = (point.lat - a.lat) * (b.lon - a.lon) - (point.lon - a.lon) * (b.lat - a.lat);
  return Math.abs(cross) < 1e-12 &&
    point.lon >= Math.min(a.lon, b.lon) && point.lon <= Math.max(a.lon, b.lon) &&
    point.lat >= Math.min(a.lat, b.lat) && point.lat <= Math.max(a.lat, b.lat);
}

function segmentsTouch(a: GeoPoint, b: GeoPoint, c: GeoPoint, d: GeoPoint): boolean {
  const orientation = (p: GeoPoint, q: GeoPoint, r: GeoPoint) =>
    (q.lat - p.lat) * (r.lon - p.lon) - (q.lon - p.lon) * (r.lat - p.lat);
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  return (Math.abs(o1) < 1e-12 && pointOnSegment(c, a, b)) ||
    (Math.abs(o2) < 1e-12 && pointOnSegment(d, a, b)) ||
    (Math.abs(o3) < 1e-12 && pointOnSegment(a, c, d)) ||
    (Math.abs(o4) < 1e-12 && pointOnSegment(b, c, d));
}

function hasSelfIntersection(pts: { lat: number; lon: number }[]): boolean {
  const n = pts.length - 1; // excluding closing point
  const seg = (i: number) => ({ a: pts[i], b: pts[(i + 1) % n] });
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === n - 1)) continue; // adjacent edges may share endpoints
      if (segmentsIntersect(seg(i), seg(j))) return true;
    }
  }
  return false;
}

function segmentsIntersect(
  s1: { a: { lat: number; lon: number }; b: { lat: number; lon: number } },
  s2: { a: { lat: number; lon: number }; b: { lat: number; lon: number } },
): boolean {
  const ccw = (a: { lat: number; lon: number }, b: { lat: number; lon: number }, c: { lat: number; lon: number }) =>
    (c.lat - a.lat) * (b.lon - a.lon) > (b.lat - a.lat) * (c.lon - a.lon);
  return (
    ccw(s1.a, s1.b, s2.a) !== ccw(s1.a, s1.b, s2.b) &&
    ccw(s2.a, s2.b, s1.a) !== ccw(s2.a, s2.b, s1.b)
  );
}

/** Planar approximation of polygon area and centroid in a local WGS84 projection. */
function polygonMetrics(pts: { lat: number; lon: number }[]): { areaHa: number; centroid: GeoPoint } {
  const origin = centroidOf(pts);
  const mPerDegLat = (Math.PI / 180) * EARTH_R;
  const mPerDegLon = mPerDegLat * Math.cos((origin.lat * Math.PI) / 180);
  let twiceArea = 0;
  let centroidLon = 0;
  let centroidLat = 0;
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const x1 = (pts[i].lon - origin.lon) * mPerDegLon;
    const y1 = (pts[i].lat - origin.lat) * mPerDegLat;
    const x2 = (pts[(i + 1) % n].lon - origin.lon) * mPerDegLon;
    const y2 = (pts[(i + 1) % n].lat - origin.lat) * mPerDegLat;
    const cross = x1 * y2 - x2 * y1;
    twiceArea += cross;
    centroidLon += (x1 + x2) * cross;
    centroidLat += (y1 + y2) * cross;
  }
  if (Math.abs(twiceArea) < Number.EPSILON || mPerDegLon === 0) {
    return { areaHa: 0, centroid: origin };
  }
  return {
    areaHa: Math.abs(twiceArea / 2) / 10_000,
    centroid: {
      lon: origin.lon + centroidLon / (3 * twiceArea) / mPerDegLon,
      lat: origin.lat + centroidLat / (3 * twiceArea) / mPerDegLat,
    },
  };
}

function polygonAreaHa(pts: { lat: number; lon: number }[]): number {
  return polygonMetrics(pts).areaHa;
}

function centroidOf(pts: { lat: number; lon: number }[]): { lat: number; lon: number } {
  const n = pts.length - 1;
  let lat = 0;
  let lon = 0;
  for (let i = 0; i < n; i++) {
    lat += pts[i].lat;
    lon += pts[i].lon;
  }
  return { lat: Number((lat / n).toFixed(6)), lon: Number((lon / n).toFixed(6)) };
}

function bboxOf(pts: { lat: number; lon: number }[]): BoundingBox {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const p of pts) {
    west = Math.min(west, p.lon);
    east = Math.max(east, p.lon);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  return { west, south, east, north };
}

/** bbox (~0.25° ≈ 28 km) around a point — used for fire-observation queries. */
export function regionBboxAround(lat: number, lon: number, padDeg = 0.125): BoundingBox {
  return {
    west: Number((lon - padDeg).toFixed(3)),
    east: Number((lon + padDeg).toFixed(3)),
    south: Number((lat - padDeg).toFixed(3)),
    north: Number((lat + padDeg).toFixed(3)),
  };
}

export function regionKeyFor(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}
