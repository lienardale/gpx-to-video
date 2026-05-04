import { rm } from "node:fs/promises";
import { framesDir } from "../paths";

export async function deleteFrames(jobId: string): Promise<void> {
  await rm(framesDir(jobId), { recursive: true, force: true });
}
