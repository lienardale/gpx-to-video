import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { type NextRequest } from "next/server";
import { isJobId, videoPath, type Variant } from "@/lib/paths";

const VARIANTS: Variant[] = ["base", "x5", "x10"];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isJobId(id)) return new Response("Not found", { status: 404 });
  const variantParam = req.nextUrl.searchParams.get("variant") ?? "base";
  if (!VARIANTS.includes(variantParam as Variant)) {
    return new Response("Bad variant", { status: 400 });
  }
  const variant = variantParam as Variant;
  const filePath = videoPath(id, variant);

  let fileSize: number;
  try {
    const s = await stat(filePath);
    fileSize = s.size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const range = req.headers.get("range");
  const isDownload = req.nextUrl.searchParams.get("download") === "1";
  const baseHeaders: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
  };
  if (isDownload) {
    baseHeaders["Content-Disposition"] = `attachment; filename="gpx-to-video-${id}-${variant}.mp4"`;
  }

  if (!range) {
    const stream = createReadStream(filePath);
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      status: 200,
      headers: { ...baseHeaders, "Content-Length": String(fileSize) },
    });
  }

  const match = /bytes=(\d*)-(\d*)/.exec(range);
  if (!match) return new Response("Bad range", { status: 416 });

  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : fileSize - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= fileSize) {
    return new Response("Range not satisfiable", {
      status: 416,
      headers: { "Content-Range": `bytes */${fileSize}` },
    });
  }
  const chunkSize = end - start + 1;
  const stream = createReadStream(filePath, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
    status: 206,
    headers: {
      ...baseHeaders,
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Content-Length": String(chunkSize),
    },
  });
}
