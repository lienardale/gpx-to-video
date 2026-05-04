import { gpx } from "@tmcw/togeojson";
import { DOMParser } from "@xmldom/xmldom";
import { along, bearing, length, lineString, point } from "@turf/turf";
import type { Feature, FeatureCollection, LineString } from "geojson";
import type { RouteStats, SamplePoint } from "../types";

export interface ParsedRoute {
  line: Feature<LineString>;
  totalMeters: number;
  bbox: [number, number, number, number];
}

export function parseGpx(xml: string): ParsedRoute {
  const dom = new DOMParser().parseFromString(xml, "text/xml") as unknown as Document;
  const fc = gpx(dom) as FeatureCollection;

  const coords: [number, number][] = [];
  for (const f of fc.features) {
    if (f.geometry.type === "LineString") {
      for (const c of f.geometry.coordinates) coords.push([c[0], c[1]]);
    } else if (f.geometry.type === "MultiLineString") {
      for (const seg of f.geometry.coordinates)
        for (const c of seg) coords.push([c[0], c[1]]);
    }
  }
  if (coords.length < 2) throw new Error("GPX has no track with at least 2 points");

  const dedup: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (coords[i][0] !== prev[0] || coords[i][1] !== prev[1]) dedup.push(coords[i]);
  }
  if (dedup.length < 2) throw new Error("GPX track has no movement");

  const line = lineString(dedup);
  const totalKm = length(line, { units: "kilometers" });
  const totalMeters = totalKm * 1000;

  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
  for (const [lng, lat] of dedup) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }

  return { line, totalMeters, bbox: [minLng, minLat, maxLng, maxLat] };
}

export function resampleByArcLength(
  route: ParsedRoute,
  sampleMeters: number,
): SamplePoint[] {
  if (sampleMeters <= 0) throw new Error("sampleMeters must be > 0");

  const { line, totalMeters } = route;
  const n = Math.max(2, Math.floor(totalMeters / sampleMeters) + 1);
  const stepKm = totalMeters / 1000 / (n - 1);

  const raw: { lat: number; lng: number; cum: number }[] = [];
  for (let i = 0; i < n; i++) {
    const distKm = i * stepKm;
    const p = along(line, distKm, { units: "kilometers" });
    const [lng, lat] = p.geometry.coordinates as [number, number];
    raw.push({ lat, lng, cum: distKm * 1000 });
  }

  const bearings = new Array<number>(raw.length);
  for (let i = 0; i < raw.length - 1; i++) {
    const a = point([raw[i].lng, raw[i].lat]);
    const b = point([raw[i + 1].lng, raw[i + 1].lat]);
    let deg = bearing(a, b);
    if (deg < 0) deg += 360;
    bearings[i] = deg;
  }
  bearings[bearings.length - 1] = bearings[bearings.length - 2] ?? 0;

  const smoothed = smoothBearings(bearings, 5);
  return raw.map((p, i) => ({
    index: i,
    lat: p.lat,
    lng: p.lng,
    bearing: smoothed[i],
    cumulativeMeters: p.cum,
  }));
}

function smoothBearings(input: number[], windowSize: number): number[] {
  const half = Math.floor(windowSize / 2);
  const out = new Array<number>(input.length);
  for (let i = 0; i < input.length; i++) {
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(input.length - 1, i + half); j++) {
      const rad = (input[j] * Math.PI) / 180;
      sumX += Math.cos(rad);
      sumY += Math.sin(rad);
      count++;
    }
    sumX /= count;
    sumY /= count;
    let deg = (Math.atan2(sumY, sumX) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    out[i] = deg;
  }
  return out;
}

export function buildRouteStats(route: ParsedRoute, sampleMeters: number): RouteStats {
  const estimatedFrames = Math.max(2, Math.floor(route.totalMeters / sampleMeters) + 1);
  return {
    totalDistanceMeters: route.totalMeters,
    pointCount: route.line.geometry.coordinates.length,
    estimatedFrames,
    bbox: route.bbox,
  };
}
