import { NextResponse, type NextRequest } from "next/server";
import { patchStatus, readStatus } from "@/lib/status";
import { startPipeline } from "@/lib/pipeline";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const status = await readStatus(id);
  if (!status) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (status.stage !== "failed" && status.stage !== "done") {
    return NextResponse.json({ error: "Job is in progress" }, { status: 409 });
  }
  await patchStatus(id, {
    stage: "queued",
    progress: 0,
    message: "Resuming…",
    error: undefined,
  });
  startPipeline(id);
  return NextResponse.json({ jobId: id });
}
