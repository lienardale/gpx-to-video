import { gpx } from "@tmcw/togeojson";
import { length, lineString } from "@turf/turf";
import type { Feature, FeatureCollection, LineString } from "geojson";

export interface ClientRoute {
  line: Feature<LineString>;
  totalMeters: number;
  pointCount: number;
  bbox: [number, number, number, number];
}

export function parseGpxClient(xml: string): ClientRoute {
  const dom = new DOMParser().parseFromString(xml, "text/xml");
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
  if (coords.length < 2) {
    throw new Error("GPX file does not contain a track with at least 2 points.");
  }

  const dedup: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (coords[i][0] !== prev[0] || coords[i][1] !== prev[1]) dedup.push(coords[i]);
  }
  if (dedup.length < 2) throw new Error("GPX track has no movement.");

  const line = lineString(dedup);
  const totalMeters = length(line, { units: "kilometers" }) * 1000;

  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
  for (const [lng, lat] of dedup) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }

  return {
    line,
    totalMeters,
    pointCount: dedup.length,
    bbox: [minLng, minLat, maxLng, maxLat],
  };
}

export function estimateFrames(totalMeters: number, sampleMeters: number): number {
  return Math.max(2, Math.floor(totalMeters / sampleMeters) + 1);
}
