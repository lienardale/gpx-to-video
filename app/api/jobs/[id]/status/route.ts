import { NextResponse, type NextRequest } from "next/server";
import { readStatus } from "@/lib/status";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const status = await readStatus(id);
  if (!status) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}
