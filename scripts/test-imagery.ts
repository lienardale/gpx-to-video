import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { ensureJobDirs, framePath, jobDir } from "@/lib/paths";
import { parseGpx, resampleByArcLength } from "@/lib/pipeline/gpx";
import { fetchAllImagery } from "@/lib/pipeline/imagery";

async function main() {
  const gpxFile = process.argv[2];
  const sampleCount = Number(process.argv[3] ?? 10);
  const sampleMeters = Number(process.argv[4] ?? 100);

  if (!gpxFile) {
    console.error("Usage: tsx scripts/test-imagery.ts <gpx> [count=10] [sampleMeters=100]");
    process.exit(1);
  }
  if (!process.env.MAPILLARY_ACCESS_TOKEN) {
    console.error("MAPILLARY_ACCESS_TOKEN not set. Run with: node --env-file=.env --import tsx scripts/test-imagery.ts ...");
    process.exit(1);
  }

  const xml = await readFile(gpxFile, "utf8");
  const route = parseGpx(xml);
  const all = resampleByArcLength(route, sampleMeters);
  const samples = all.slice(0, sampleCount).map((s, i) => ({ ...s, index: i }));

  console.log(`\n=== Testing imagery pipeline ===`);
  console.log(`Route: ${(route.totalMeters / 1000).toFixed(1)} km, taking first ${samples.length} samples @ ${sampleMeters}m`);
  console.log(`Mapillary token: ${process.env.MAPILLARY_ACCESS_TOKEN!.slice(0, 8)}…`);
  console.log(`Google fallback: ${process.env.GOOGLE_MAPS_API_KEY ? "enabled" : "disabled"}`);

  const jobId = "_test";
  const dir = jobDir(jobId);
  await rm(dir, { recursive: true, force: true });
  await ensureJobDirs(jobId);

  const t0 = Date.now();
  const stats = await fetchAllImagery({
    jobId,
    samples,
    mapillaryToken: process.env.MAPILLARY_ACCESS_TOKEN,
    googleApiKey: process.env.GOOGLE_MAPS_API_KEY,
    concurrency: 5,
    onProgress: (done, total) => {
      process.stdout.write(`\r  fetched ${done}/${total}    `);
    },
  });
  console.log(`\n  fetch+process took ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  console.log("\n--- Stats ---");
  console.log(`  Total samples:       ${stats.totalSamples}`);
  console.log(`  Mapillary hits:      ${stats.mapillaryHits}`);
  console.log(`  Google fallback:     ${stats.googleFallbackHits}`);
  console.log(`  Skipped:             ${stats.skipped}`);
  console.log(`  Estimated cost USD:  $${stats.estimatedGoogleCostUsd.toFixed(4)}`);

  console.log("\n--- Frame files ---");
  for (let i = 0; i < samples.length; i++) {
    const p = framePath(jobId, i);
    try {
      const { stat } = await import("node:fs/promises");
      const s = await stat(p);
      console.log(`  ${path.basename(p)}: ${(s.size / 1024).toFixed(1)} KB`);
    } catch {
      console.log(`  ${path.basename(p)}: MISSING`);
    }
  }

  console.log(`\nFrames in: ${dir}/frames/`);
  console.log(`Open one to eyeball quality, e.g.: open ${framePath(jobId, 0)}\n`);
}

main().catch((err) => {
  console.error("\n✗ Test failed:", err);
  process.exit(1);
});
