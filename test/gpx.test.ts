import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildRouteStats, parseGpx, resampleByArcLength } from "@/lib/pipeline/gpx";

const xml = readFileSync(new URL("./route.gpx", import.meta.url), "utf8");

describe("GPX route", () => {
  const route = parseGpx(xml);

  it("measures the track and drops repeated points", () => {
    const stats = buildRouteStats(route, 20);
    expect(stats.pointCount).toBe(3);
    expect(stats.totalDistanceMeters).toBeCloseTo(465, -1);
    expect(stats.bbox).toEqual([5.37, 43.295, 5.373, 43.297]);
  });

  it("samples at even distances, heading along the route", () => {
    const samples = resampleByArcLength(route, 20);
    expect(samples).toHaveLength(buildRouteStats(route, 20).estimatedFrames);
    const steps = samples.slice(1).map((s, i) => s.cumulativeMeters - samples[i].cumulativeMeters);
    for (const step of steps) expect(step).toBeCloseTo(steps[0], 6);
    expect(samples[0].bearing).toBeCloseTo(0, 0);
    expect(samples.at(-1)?.bearing).toBeCloseTo(90, 0);
  });

  it("refuses a file with no track", () => {
    expect(() => parseGpx('<gpx xmlns="http://www.topografix.com/GPX/1/1"/>')).toThrow(/at least 2 points/);
  });
});
