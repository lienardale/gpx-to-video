interface MapillaryGeometry {
  type: "Point";
  coordinates: [number, number];
}

interface MapillaryImage {
  id: string;
  geometry: MapillaryGeometry;
  thumb_2048_url: string;
  is_pano: boolean;
  compass_angle?: number;
}

interface MapillaryResponse {
  data?: MapillaryImage[];
}

export interface MapillaryCandidate {
  id: string;
  thumbUrl: string;
  isPano: boolean;
  compassAngle: number;
  lat: number;
  lng: number;
  distanceMeters: number;
}

export interface MapillaryFetchResult {
  id: string;
  isPano: boolean;
  compassAngle: number;
  buffer: Buffer;
}

const ENDPOINT = "https://graph.mapillary.com/images";

function haversineMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(x));
}

function bearingDelta(a: number, b: number): number {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

export async function findCandidate(
  lat: number,
  lng: number,
  bearingDeg: number,
  token: string,
  radiusMeters = 25,
): Promise<MapillaryCandidate | null> {
  const params = new URLSearchParams({
    fields: "id,geometry,thumb_2048_url,is_pano,compass_angle",
    lat: String(lat),
    lng: String(lng),
    radius: String(radiusMeters),
    limit: "10",
  });
  const url = `${ENDPOINT}?${params.toString()}`;

  const res = await fetch(url, {
    headers: { Authorization: `OAuth ${token}` },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Mapillary auth failed (${res.status}). Check MAPILLARY_ACCESS_TOKEN.`);
    }
    throw new Error(`Mapillary returned ${res.status} for (${lat},${lng})`);
  }
  const json = (await res.json()) as MapillaryResponse;
  const data = json.data ?? [];
  if (data.length === 0) return null;

  const enriched: MapillaryCandidate[] = data
    .filter((d) => !!d.thumb_2048_url)
    .map((d) => ({
      id: d.id,
      thumbUrl: d.thumb_2048_url,
      isPano: !!d.is_pano,
      compassAngle: typeof d.compass_angle === "number" ? d.compass_angle : 0,
      lat: d.geometry.coordinates[1],
      lng: d.geometry.coordinates[0],
      distanceMeters: haversineMeters(
        lat,
        lng,
        d.geometry.coordinates[1],
        d.geometry.coordinates[0],
      ),
    }));

  if (enriched.length === 0) return null;

  const aligned = enriched.filter(
    (c) => bearingDelta(c.compassAngle, bearingDeg) <= 45,
  );
  const flatAligned = aligned.filter((c) => !c.isPano);
  const flat = enriched.filter((c) => !c.isPano);

  const pool = flatAligned.length > 0
    ? flatAligned
    : aligned.length > 0
      ? aligned
      : flat.length > 0
        ? flat
        : enriched;

  pool.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return pool[0];
}

export async function downloadCandidate(
  candidate: MapillaryCandidate,
): Promise<MapillaryFetchResult> {
  const res = await fetch(candidate.thumbUrl);
  if (!res.ok) throw new Error(`Mapillary CDN returned ${res.status} for ${candidate.id}`);
  const ab = await res.arrayBuffer();
  return {
    id: candidate.id,
    isPano: candidate.isPano,
    compassAngle: candidate.compassAngle,
    buffer: Buffer.from(ab),
  };
}
