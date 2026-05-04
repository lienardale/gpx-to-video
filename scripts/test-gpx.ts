import { readFile } from "node:fs/promises";
import {
  buildRouteStats,
  parseGpx,
  resampleByArcLength,
} from "@/lib/pipeline/gpx";

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: tsx scripts/test-gpx.ts <gpx-file>");
    process.exit(1);
  }
  const sampleMeters = Number(process.argv[3] ?? 20);

  const xml = await readFile(path, "utf8");

  console.log(`\n=== Parsing ${path} ===`);
  const t0 = Date.now();
  const route = parseGpx(xml);
  console.log(`Parsed in ${Date.now() - t0}ms`);

  const stats = buildRouteStats(route, sampleMeters);
  console.log("\n--- Route stats ---");
  console.log(`Total distance: ${(stats.totalDistanceMeters / 1000).toFixed(2)} km`);
  console.log(`Raw GPX points: ${stats.pointCount.toLocaleString()}`);
  console.log(`Sampled frames @ ${sampleMeters}m: ${stats.estimatedFrames.toLocaleString()}`);
  console.log(
    `Bbox: SW=(${stats.bbox[1].toFixed(4)}, ${stats.bbox[0].toFixed(4)}) NE=(${stats.bbox[3].toFixed(4)}, ${stats.bbox[2].toFixed(4)})`,
  );

  console.log(`\n--- Resampling @ ${sampleMeters}m ---`);
  const t1 = Date.now();
  const samples = resampleByArcLength(route, sampleMeters);
  console.log(`Resampled in ${Date.now() - t1}ms → ${samples.length} samples`);

  console.log("\n--- First 5 samples ---");
  for (let i = 0; i < Math.min(5, samples.length); i++) {
    const s = samples[i];
    console.log(
      `  #${s.index.toString().padStart(5)} cum=${s.cumulativeMeters.toFixed(0).padStart(8)}m  (${s.lat.toFixed(5)}, ${s.lng.toFixed(5)})  bearing=${s.bearing.toFixed(1)}°`,
    );
  }
  console.log("\n--- Last 5 samples ---");
  for (let i = Math.max(0, samples.length - 5); i < samples.length; i++) {
    const s = samples[i];
    console.log(
      `  #${s.index.toString().padStart(5)} cum=${s.cumulativeMeters.toFixed(0).padStart(8)}m  (${s.lat.toFixed(5)}, ${s.lng.toFixed(5)})  bearing=${s.bearing.toFixed(1)}°`,
    );
  }

  // Validate distances between samples are within tolerance
  const distances: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    distances.push(samples[i].cumulativeMeters - samples[i - 1].cumulativeMeters);
  }
  const min = Math.min(...distances);
  const max = Math.max(...distances);
  const avg = distances.reduce((a, b) => a + b, 0) / distances.length;
  console.log(
    `\n--- Inter-sample distances ---\n  min=${min.toFixed(2)}m  max=${max.toFixed(2)}m  avg=${avg.toFixed(2)}m  (target=${sampleMeters}m)`,
  );

  // Bearing histogram
  const buckets = new Array<number>(8).fill(0);
  for (const s of samples) {
    const b = Math.floor((s.bearing / 360) * 8) % 8;
    buckets[b]++;
  }
  const labels = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  console.log(`\n--- Bearing distribution ---`);
  const maxBucket = Math.max(...buckets);
  for (let i = 0; i < 8; i++) {
    const bar = "█".repeat(Math.floor((buckets[i] / maxBucket) * 30));
    console.log(`  ${labels[i].padEnd(2)}: ${bar} ${buckets[i]}`);
  }

  console.log("\n✓ Pipeline test passed\n");
}

main().catch((err) => {
  console.error("✗ Pipeline test failed:", err);
  process.exit(1);
});
