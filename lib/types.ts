export type JobStage =
  | "queued"
  | "parsing"
  | "fetching"
  | "rendering"
  | "stabilizing"
  | "encoding"
  | "done"
  | "failed";

export interface JobSettings {
  sampleMeters: number;
  stabilize: boolean;
  outputFps: number;
  sourceFps: number;
}

export interface JobStatus {
  id: string;
  createdAt: string;
  updatedAt: string;
  stage: JobStage;
  progress: number;
  message?: string;
  settings: JobSettings;
  routeStats?: RouteStats;
  imageryStats?: ImageryStats;
  outputs?: VideoOutputs;
  error?: string;
}

export interface RouteStats {
  totalDistanceMeters: number;
  pointCount: number;
  estimatedFrames: number;
  bbox: [number, number, number, number];
}

export interface ImageryStats {
  totalSamples: number;
  mapillaryHits: number;
  googleFallbackHits: number;
  skipped: number;
  estimatedGoogleCostUsd: number;
}

export interface VideoOutputs {
  base: { variant: "base"; bytes: number };
  x5: { variant: "x5"; bytes: number };
  x10: { variant: "x10"; bytes: number };
}

export interface SamplePoint {
  index: number;
  lat: number;
  lng: number;
  bearing: number;
  cumulativeMeters: number;
}
