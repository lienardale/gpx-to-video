import { randomBytes } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { isJobId, statusPath } from "./paths";
import type { JobStatus } from "./types";

const writeQueues = new Map<string, Promise<unknown>>();

function enqueue<T>(jobId: string, fn: () => Promise<T>): Promise<T> {
  const prev = writeQueues.get(jobId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  writeQueues.set(jobId, next);
  next.finally(() => {
    if (writeQueues.get(jobId) === next) writeQueues.delete(jobId);
  });
  return next;
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  const tmp = path.join(dir, `.${base}.${randomBytes(6).toString("hex")}.tmp`);
  await writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await rename(tmp, filePath);
}

export async function readStatus(jobId: string): Promise<JobStatus | null> {
  if (!isJobId(jobId)) return null;
  try {
    const raw = await readFile(statusPath(jobId), "utf8");
    return JSON.parse(raw) as JobStatus;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export function writeStatus(status: JobStatus): Promise<void> {
  return enqueue(status.id, async () => {
    const next = { ...status, updatedAt: new Date().toISOString() };
    await atomicWriteJson(statusPath(status.id), next);
  });
}

export function patchStatus(
  jobId: string,
  patch: Partial<JobStatus>,
): Promise<JobStatus> {
  return enqueue(jobId, async () => {
    const current = await readStatus(jobId);
    if (!current) throw new Error(`No status for job ${jobId}`);
    const next: JobStatus = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await atomicWriteJson(statusPath(jobId), next);
    return next;
  });
}
