interface StreetViewMetadata {
  status: string;
  pano_id?: string;
  location?: { lat: number; lng: number };
}

export interface StreetViewResult {
  panoId: string;
  buffer: Buffer;
}

const META_ENDPOINT = "https://maps.googleapis.com/maps/api/streetview/metadata";
const IMG_ENDPOINT = "https://maps.googleapis.com/maps/api/streetview";

export async function getPanoId(
  lat: number,
  lng: number,
  apiKey: string,
  radiusMeters = 50,
): Promise<string | null> {
  const params = new URLSearchParams({
    location: `${lat},${lng}`,
    radius: String(radiusMeters),
    key: apiKey,
  });
  const res = await fetch(`${META_ENDPOINT}?${params.toString()}`);
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Google Street View auth failed (${res.status}). Check GOOGLE_MAPS_API_KEY.`);
    }
    throw new Error(`Google Street View metadata returned ${res.status}`);
  }
  const json = (await res.json()) as StreetViewMetadata;
  if (json.status !== "OK" || !json.pano_id) return null;
  return json.pano_id;
}

export async function fetchPanoImage(
  panoId: string,
  bearingDeg: number,
  apiKey: string,
  size = 2048,
): Promise<StreetViewResult> {
  const params = new URLSearchParams({
    size: `${size}x${size}`,
    pano: panoId,
    heading: String(Math.round(bearingDeg)),
    pitch: "0",
    fov: "90",
    key: apiKey,
  });
  const res = await fetch(`${IMG_ENDPOINT}?${params.toString()}`);
  if (res.status === 401 || res.status === 403) {
    throw new Error(`Google Street View auth failed (${res.status}). Check GOOGLE_MAPS_API_KEY and that billing is enabled.`);
  }
  if (!res.ok) throw new Error(`Google Street View image returned ${res.status} for pano ${panoId}`);
  const ab = await res.arrayBuffer();
  return { panoId, buffer: Buffer.from(ab) };
}
