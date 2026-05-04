import { spawn } from "node:child_process";
import { unlink } from "node:fs/promises";
import {
  framesDir,
  jobDir,
  transformsPath,
  videoPath,
} from "../paths";

export interface RenderConfig {
  jobId: string;
  sourceFps: number;
  outputFps: number;
  totalFrames: number;
  stabilize: boolean;
  onProgress?: (stage: "encoding" | "stabilizing", percent: number) => void;
}

export async function renderAll(cfg: RenderConfig): Promise<void> {
  const dir = jobDir(cfg.jobId);
  const framesPattern = `${framesDir(cfg.jobId)}/frame_%05d.jpg`;
  const interpolatedDuration = cfg.totalFrames / cfg.sourceFps;
  const interpolatedTotalFrames = Math.max(1, Math.round(interpolatedDuration * cfg.outputFps));

  const tempInterpolated = `${dir}/_interpolated.mp4`;

  await runFfmpeg(
    [
      "-y",
      "-framerate", String(cfg.sourceFps),
      "-i", framesPattern,
      "-vf",
      `minterpolate=fps=${cfg.outputFps}:mi_mode=mci:mc_mode=aobmc:me=epzs:scd=fdiff`,
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      tempInterpolated,
    ],
    interpolatedTotalFrames,
    (pct) => cfg.onProgress?.("encoding", pct),
  );

  let baseSource = tempInterpolated;
  if (cfg.stabilize) {
    await runFfmpeg(
      [
        "-y",
        "-i", tempInterpolated,
        "-vf",
        `vidstabdetect=stepsize=6:shakiness=10:accuracy=15:result=${transformsPath(cfg.jobId)}`,
        "-f", "null",
        "-",
      ],
      interpolatedTotalFrames,
      (pct) => cfg.onProgress?.("stabilizing", pct * 0.5),
    );

    const stabilized = `${dir}/_stabilized.mp4`;
    await runFfmpeg(
      [
        "-y",
        "-i", tempInterpolated,
        "-vf",
        `vidstabtransform=smoothing=30:input=${transformsPath(cfg.jobId)},unsharp=5:5:0.8:3:3:0.4`,
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        stabilized,
      ],
      interpolatedTotalFrames,
      (pct) => cfg.onProgress?.("stabilizing", 50 + pct * 0.5),
    );
    baseSource = stabilized;
  }

  await runFfmpeg(
    [
      "-y",
      "-i", baseSource,
      "-c", "copy",
      videoPath(cfg.jobId, "base"),
    ],
    interpolatedTotalFrames,
  );

  await runFfmpeg(
    [
      "-y",
      "-i", baseSource,
      "-vf", "select='not(mod(n,5))',setpts=N/FRAME_RATE/TB",
      "-an",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      videoPath(cfg.jobId, "x5"),
    ],
    Math.ceil(interpolatedTotalFrames / 5),
  );

  await runFfmpeg(
    [
      "-y",
      "-i", baseSource,
      "-vf", "select='not(mod(n,10))',setpts=N/FRAME_RATE/TB",
      "-an",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      videoPath(cfg.jobId, "x10"),
    ],
    Math.ceil(interpolatedTotalFrames / 10),
  );

  await safeUnlink(tempInterpolated);
  if (cfg.stabilize) {
    await safeUnlink(`${dir}/_stabilized.mp4`);
    await safeUnlink(transformsPath(cfg.jobId));
  }
}

function runFfmpeg(
  args: string[],
  totalFrames: number,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderrBuf = "";
    proc.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderrBuf += text;
      if (stderrBuf.length > 10_000) stderrBuf = stderrBuf.slice(-10_000);
      if (onProgress) {
        const m = text.match(/frame=\s*(\d+)/g);
        if (m) {
          const last = m[m.length - 1];
          const num = Number(last.replace(/frame=\s*/, ""));
          if (Number.isFinite(num) && totalFrames > 0) {
            const pct = Math.min(100, Math.round((num / totalFrames) * 100));
            onProgress(pct);
          }
        }
      }
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderrBuf.slice(-2000)}`));
    });
  });
}

async function safeUnlink(p: string): Promise<void> {
  try {
    await unlink(p);
  } catch {
    /* ignore */
  }
}
