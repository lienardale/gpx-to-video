import { copyFile, writeFile } from "node:fs/promises";
import pLimit from "p-limit";
import sharp from "sharp";
import { framePath } from "../paths";
import type { ImageryStats, SamplePoint } from "../types";
import {
  downloadCandidate,
  findCandidate,
  type MapillaryCandidate,
} from "./mapillary";
import { fetchPanoImage, getPanoId } from "./streetview";

const TARGET_W = 1920;
const TARGET_H = 1080;
const FOV_DEG = 90;
const PANO_VERTICAL_BAND = 0.6;
const PANO_VERTICAL_OFFSET = 0.2;
const GOOGLE_COST_PER_IMAGE = 0.007;

export interface ImageryConfig {
  jobId: string;
  samples: SamplePoint[];
  mapillaryToken: string;
  googleApiKey?: string;
  concurrency?: number;
  onProgress?: (done: number, total: number) => void;
}

export async function fetchAllImagery(cfg: ImageryConfig): Promise<ImageryStats> {
  const limit = pLimit(cfg.concurrency ?? 30);

  const mapillaryCache = new Map<string, Buffer>();
  const googleCache = new Map<string, Buffer>();

  let mapillaryHits = 0;
  let googleFallbackHits = 0;
  let skipped = 0;
  let done = 0;
  const succeeded = new Array<boolean>(cfg.samples.length).fill(false);
  const sharedState: SharedState = { googleDisabled: false };

  const tasks = cfg.samples.map((sample) =>
    limit(async () => {
      const result = await fetchOne(sample, cfg, mapillaryCache, googleCache, sharedState);
      if (result === "mapillary") {
        mapillaryHits++;
        succeeded[sample.index] = true;
      } else if (result === "google") {
        googleFallbackHits++;
        succeeded[sample.index] = true;
      } else {
        skipped++;
      }
      done++;
      cfg.onProgress?.(done, cfg.samples.length);
    }),
  );

  await Promise.all(tasks);

  if (skipped > 0) {
    await fillGaps(cfg.jobId, succeeded);
  }

  return {
    totalSamples: cfg.samples.length,
    mapillaryHits,
    googleFallbackHits,
    skipped,
    estimatedGoogleCostUsd: googleFallbackHits * GOOGLE_COST_PER_IMAGE,
  };
}

async function fillGaps(jobId: string, succeeded: boolean[]): Promise<void> {
  const total = succeeded.length;

  let firstHit = -1;
  for (let i = 0; i < total; i++) {
    if (succeeded[i]) {
      firstHit = i;
      break;
    }
  }
  if (firstHit < 0) {
    throw new Error("No imagery found for any sample point — route has no Mapillary or Google coverage");
  }

  for (let i = 0; i < firstHit; i++) {
    await copyFile(framePath(jobId, firstHit), framePath(jobId, i));
  }

  let lastSrc = firstHit;
  for (let i = firstHit + 1; i < total; i++) {
    if (succeeded[i]) {
      lastSrc = i;
    } else {
      await copyFile(framePath(jobId, lastSrc), framePath(jobId, i));
    }
  }
}

type FetchOutcome = "mapillary" | "google" | "skipped";

interface SharedState {
  googleDisabled: boolean;
}

async function fetchOne(
  sample: SamplePoint,
  cfg: ImageryConfig,
  mapillaryCache: Map<string, Buffer>,
  googleCache: Map<string, Buffer>,
  shared: SharedState,
): Promise<FetchOutcome> {
  let candidate: MapillaryCandidate | null = null;
  try {
    candidate = await findCandidate(sample.lat, sample.lng, sample.bearing, cfg.mapillaryToken);
  } catch (err) {
    if (isAuthError(err)) throw err;
  }

  if (candidate) {
    let processed = mapillaryCache.get(candidate.id);
    if (!processed) {
      const dl = await downloadCandidate(candidate);
      processed = await processImage({
        buffer: dl.buffer,
        isPano: dl.isPano,
        captureBearing: dl.compassAngle,
        targetBearing: sample.bearing,
      });
      mapillaryCache.set(candidate.id, processed);
    }
    await writeFile(framePath(cfg.jobId, sample.index), processed);
    return "mapillary";
  }

  if (cfg.googleApiKey && cfg.googleApiKey.length > 0 && !shared.googleDisabled) {
    try {
      const panoId = await getPanoId(sample.lat, sample.lng, cfg.googleApiKey);
      if (panoId) {
        let processed = googleCache.get(panoId);
        if (!processed) {
          const dl = await fetchPanoImage(panoId, sample.bearing, cfg.googleApiKey);
          processed = await processImage({
            buffer: dl.buffer,
            isPano: false,
            captureBearing: 0,
            targetBearing: sample.bearing,
          });
          googleCache.set(panoId, processed);
        }
        await writeFile(framePath(cfg.jobId, sample.index), processed);
        return "google";
      }
    } catch (err) {
      if (isAuthError(err)) {
        shared.googleDisabled = true;
        console.warn(
          `[imagery] Google Street View disabled for the rest of this job: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      } else {
        console.warn(
          `[imagery] Google fetch failed for sample ${sample.index}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
  }

  return "skipped";
}

interface ProcessInput {
  buffer: Buffer;
  isPano: boolean;
  captureBearing: number;
  targetBearing: number;
}

async function processImage(input: ProcessInput): Promise<Buffer> {
  if (!input.isPano) {
    return await sharp(input.buffer)
      .resize(TARGET_W, TARGET_H, { fit: "cover", position: "center" })
      .jpeg({ quality: 88 })
      .toBuffer();
  }

  const meta = await sharp(input.buffer).metadata();
  const W = meta.width;
  const H = meta.height;
  if (!W || !H) {
    throw new Error("Mapillary panorama has no dimensions");
  }

  const sliceWidth = Math.max(1, Math.floor((FOV_DEG / 360) * W));
  const sliceHeight = Math.max(1, Math.floor(H * PANO_VERTICAL_BAND));
  const top = Math.floor(H * PANO_VERTICAL_OFFSET);

  const relAngle = (input.targetBearing - input.captureBearing + 360) % 360;
  const centerX = Math.floor((relAngle / 360) * W);
  const left = centerX - Math.floor(sliceWidth / 2);

  let cropped: Buffer;
  if (left < 0) {
    const overhang = -left;
    const right = await sharp(input.buffer)
      .extract({ left: W - overhang, top, width: overhang, height: sliceHeight })
      .toBuffer();
    const main = await sharp(input.buffer)
      .extract({ left: 0, top, width: sliceWidth - overhang, height: sliceHeight })
      .toBuffer();
    cropped = await sharp({
      create: { width: sliceWidth, height: sliceHeight, channels: 3, background: "#000" },
    })
      .composite([
        { input: right, left: 0, top: 0 },
        { input: main, left: overhang, top: 0 },
      ])
      .png()
      .toBuffer();
  } else if (left + sliceWidth > W) {
    const inWidth = W - left;
    const overflow = sliceWidth - inWidth;
    const main = await sharp(input.buffer)
      .extract({ left, top, width: inWidth, height: sliceHeight })
      .toBuffer();
    const wrap = await sharp(input.buffer)
      .extract({ left: 0, top, width: overflow, height: sliceHeight })
      .toBuffer();
    cropped = await sharp({
      create: { width: sliceWidth, height: sliceHeight, channels: 3, background: "#000" },
    })
      .composite([
        { input: main, left: 0, top: 0 },
        { input: wrap, left: inWidth, top: 0 },
      ])
      .png()
      .toBuffer();
  } else {
    cropped = await sharp(input.buffer)
      .extract({ left, top, width: sliceWidth, height: sliceHeight })
      .toBuffer();
  }

  return await sharp(cropped)
    .resize(TARGET_W, TARGET_H, { fit: "cover", position: "center" })
    .jpeg({ quality: 88 })
    .toBuffer();
}

function isAuthError(err: unknown): boolean {
  return err instanceof Error && /auth failed/i.test(err.message);
}
