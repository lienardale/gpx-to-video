import { writeFile } from "node:fs/promises";
import { NextResponse, type NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { ensureJobDirs, inputGpxPath } from "@/lib/paths";
import { writeStatus } from "@/lib/status";
import {
  buildInitialStatus,
  startPipeline,
} from "@/lib/pipeline";
import type { JobSettings } from "@/lib/types";

const MAX_BYTES = Number(process.env.MAX_GPX_BYTES ?? 5 * 1024 * 1024);

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get("file");
  const settingsJson = form.get("settings");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".gpx")) {
    return NextResponse.json({ error: "File must have .gpx extension" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `GPX file exceeds ${MAX_BYTES} bytes` },
      { status: 413 },
    );
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "GPX file is empty" }, { status: 400 });
  }

  let settings: JobSettings;
  try {
    settings = parseSettings(typeof settingsJson === "string" ? settingsJson : null);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid settings" },
      { status: 400 },
    );
  }

  const jobId = nanoid(12);
  await ensureJobDirs(jobId);

  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(inputGpxPath(jobId), buf);

  const status = buildInitialStatus(jobId, settings);
  await writeStatus(status);

  startPipeline(jobId);

  return NextResponse.json({ jobId }, { status: 201 });
}

function parseSettings(raw: string | null): JobSettings {
  const defaults: JobSettings = {
    sampleMeters: Number(process.env.DEFAULT_SAMPLE_METERS ?? 20),
    stabilize: true,
    outputFps: 60,
    sourceFps: 6,
  };
  if (!raw) return defaults;
  const parsed = JSON.parse(raw);
  const sampleMeters = Number(parsed.sampleMeters ?? defaults.sampleMeters);
  if (!Number.isFinite(sampleMeters) || sampleMeters < 5 || sampleMeters > 200) {
    throw new Error("sampleMeters must be between 5 and 200");
  }
  return {
    sampleMeters,
    stabilize: parsed.stabilize !== false,
    outputFps: clampFps(Number(parsed.outputFps ?? defaults.outputFps), 24, 60),
    sourceFps: clampFps(Number(parsed.sourceFps ?? defaults.sourceFps), 1, 30),
  };
}

function clampFps(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return (min + max) / 2;
  return Math.max(min, Math.min(max, Math.round(n)));
}
