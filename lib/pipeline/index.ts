import { readFile, stat } from "node:fs/promises";
import { framePath, inputGpxPath, videoPath } from "../paths";
import { patchStatus, readStatus, writeStatus } from "../status";
import type { JobStatus, VideoOutputs } from "../types";
import { deleteFrames } from "./cleanup";
import { buildRouteStats, parseGpx, resampleByArcLength } from "./gpx";
import { fetchAllImagery } from "./imagery";
import { renderAll } from "./render";

export async function runPipeline(jobId: string): Promise<void> {
  const status = await readStatus(jobId);
  if (!status) throw new Error(`No status for job ${jobId}`);

  try {
    await patchStatus(jobId, { stage: "parsing", progress: 0, message: "Parsing GPX" });
    const xml = await readFile(inputGpxPath(jobId), "utf8");
    const route = parseGpx(xml);
    const samples = resampleByArcLength(route, status.settings.sampleMeters);
    const routeStats = buildRouteStats(route, status.settings.sampleMeters);
    await patchStatus(jobId, { routeStats, progress: 100 });

    const framesAlreadyComplete = await framesExist(jobId, samples.length);
    if (framesAlreadyComplete) {
      await patchStatus(jobId, {
        stage: "fetching",
        progress: 100,
        message: `Reusing ${samples.length} cached frames from previous run`,
      });
    } else {
      await patchStatus(jobId, {
        stage: "fetching",
        progress: 0,
        message: `Fetching imagery for ${samples.length} sample points`,
      });
      const mapillaryToken = process.env.MAPILLARY_ACCESS_TOKEN;
      if (!mapillaryToken) throw new Error("MAPILLARY_ACCESS_TOKEN is not set");
      const googleApiKey = process.env.GOOGLE_MAPS_API_KEY ?? "";

      const fetchThrottle = makeThrottle(250);
      const imageryStats = await fetchAllImagery({
        jobId,
        samples,
        mapillaryToken,
        googleApiKey,
        concurrency: 30,
        onProgress: (done, total) => {
          if (!fetchThrottle(done, total)) return;
          const pct = Math.floor((done / total) * 100);
          void patchStatus(jobId, {
            progress: pct,
            message: `Fetching ${done}/${total}`,
          }).catch(() => {});
        },
      });

      await patchStatus(jobId, {
        imageryStats,
        progress: 100,
        message: `Fetched ${imageryStats.mapillaryHits} from Mapillary, ${imageryStats.googleFallbackHits} from Google fallback`,
      });
    }

    await patchStatus(jobId, {
      stage: "rendering",
      progress: 0,
      message: "Building base video",
    });

    const renderThrottle = makeThrottle(500);
    await renderAll({
      jobId,
      sourceFps: status.settings.sourceFps,
      outputFps: status.settings.outputFps,
      totalFrames: samples.length,
      stabilize: status.settings.stabilize,
      onProgress: (stage, percent) => {
        if (!renderThrottle(percent, 100)) return;
        void patchStatus(jobId, {
          stage: stage === "stabilizing" ? "stabilizing" : "encoding",
          progress: percent,
        }).catch(() => {});
      },
    });

    const outputs = await measureOutputs(jobId);

    await deleteFrames(jobId);

    await patchStatus(jobId, {
      stage: "done",
      progress: 100,
      message: "Done",
      outputs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await patchStatus(jobId, {
      stage: "failed",
      error: message,
      message: `Failed: ${message}`,
    });
    throw err;
  }
}

async function measureOutputs(jobId: string): Promise<VideoOutputs> {
  const [base, x5, x10] = await Promise.all([
    stat(videoPath(jobId, "base")),
    stat(videoPath(jobId, "x5")),
    stat(videoPath(jobId, "x10")),
  ]);
  return {
    base: { variant: "base", bytes: base.size },
    x5: { variant: "x5", bytes: x5.size },
    x10: { variant: "x10", bytes: x10.size },
  };
}

export function startPipeline(jobId: string): void {
  Promise.resolve().then(() => runPipeline(jobId)).catch((err) => {
    console.error(`[job ${jobId}] pipeline crashed:`, err);
  });
}

export function buildInitialStatus(
  jobId: string,
  settings: JobStatus["settings"],
): JobStatus {
  const now = new Date().toISOString();
  return {
    id: jobId,
    createdAt: now,
    updatedAt: now,
    stage: "queued",
    progress: 0,
    settings,
  };
}

export async function ensureNotRunning(jobId: string): Promise<void> {
  const status = await readStatus(jobId);
  if (status && status.stage !== "done" && status.stage !== "failed") {
    throw new Error(`Job ${jobId} already in progress`);
  }
}

async function framesExist(jobId: string, totalFrames: number): Promise<boolean> {
  if (totalFrames < 1) return false;
  try {
    await stat(framePath(jobId, 0));
    await stat(framePath(jobId, totalFrames - 1));
    return true;
  } catch {
    return false;
  }
}

function makeThrottle(intervalMs: number) {
  let lastFire = 0;
  return (done: number, total: number): boolean => {
    const now = Date.now();
    if (done >= total || done === 0) {
      lastFire = now;
      return true;
    }
    if (now - lastFire >= intervalMs) {
      lastFire = now;
      return true;
    }
    return false;
  };
}

export { writeStatus };
