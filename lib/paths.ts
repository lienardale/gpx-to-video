import { mkdir } from "node:fs/promises";
import path from "node:path";

const DATA_ROOT = process.env.DATA_ROOT ?? path.join(process.cwd(), "data");

/** Job ids become folder names: anything else, such as "../x", is refused. */
export function isJobId(id: string): boolean {
  return /^[\w-]{1,64}$/.test(id);
}

export function jobsRoot(): string {
  return path.join(DATA_ROOT, "jobs");
}

export function jobDir(jobId: string): string {
  return path.join(jobsRoot(), jobId);
}

export function inputGpxPath(jobId: string): string {
  return path.join(jobDir(jobId), "input.gpx");
}

export function statusPath(jobId: string): string {
  return path.join(jobDir(jobId), "status.json");
}

export function framesDir(jobId: string): string {
  return path.join(jobDir(jobId), "frames");
}

export function framePath(jobId: string, index: number): string {
  return path.join(framesDir(jobId), `frame_${String(index).padStart(5, "0")}.jpg`);
}

export type Variant = "base" | "x5" | "x10";

export function videoPath(jobId: string, variant: Variant): string {
  return path.join(jobDir(jobId), `${variant}.mp4`);
}

export function transformsPath(jobId: string): string {
  return path.join(jobDir(jobId), "transforms.trf");
}

export async function ensureDir(p: string): Promise<void> {
  await mkdir(p, { recursive: true });
}

export async function ensureJobDirs(jobId: string): Promise<void> {
  await ensureDir(jobDir(jobId));
  await ensureDir(framesDir(jobId));
}
