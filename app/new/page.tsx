"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { UploadDropzone } from "@/components/upload-dropzone";
import { estimateFrames, parseGpxClient, type ClientRoute } from "@/lib/gpx-client";
import { formatDistance } from "@/lib/utils";

const RoutePreviewMap = dynamic(() => import("@/components/route-preview-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
      Loading map…
    </div>
  ),
});

const GOOGLE_COST_PER_IMAGE = 0.007;

export default function NewPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [route, setRoute] = useState<ClientRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sampleMeters, setSampleMeters] = useState(20);
  const [stabilize, setStabilize] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const handleFile = async (f: File) => {
    setError(null);
    setFile(f);
    setRoute(null);
    try {
      const xml = await f.text();
      const parsed = parseGpxClient(xml);
      setRoute(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse GPX");
    }
  };

  const stats = useMemo(() => {
    if (!route) return null;
    const frames = estimateFrames(route.totalMeters, sampleMeters);
    const worstCaseGoogleCost = frames * GOOGLE_COST_PER_IMAGE;
    return { frames, worstCaseGoogleCost };
  }, [route, sampleMeters]);

  const onRender = async () => {
    if (!file || !route) return;
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append(
        "settings",
        JSON.stringify({
          sampleMeters,
          stabilize,
          outputFps: 60,
          sourceFps: 6,
        }),
      );
      const res = await fetch("/api/jobs", { method: "POST", body: fd });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Upload failed (${res.status})`);
      }
      const { jobId } = (await res.json()) as { jobId: string };
      router.push(`/jobs/${jobId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Render failed");
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        New video
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">
        Drop in a .gpx file from your last ride, configure sampling, and render.
      </p>

      <div className="mt-8">
        <UploadDropzone file={file} onFile={handleFile} error={error} />
      </div>

      {route && (
        <>
          <div className="mt-8">
            <RoutePreviewMap route={route} />
          </div>

          <Card className="mt-6">
            <CardTitle>Route stats</CardTitle>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Stat label="Distance" value={formatDistance(route.totalMeters)} />
              <Stat label="GPX points" value={route.pointCount.toLocaleString()} />
              <Stat label="Sampled frames" value={stats?.frames.toLocaleString() ?? "—"} />
              <Stat
                label="Worst-case Google cost"
                value={`$${stats?.worstCaseGoogleCost.toFixed(2) ?? "0.00"}`}
              />
            </dl>
            <CardDescription className="mt-3">
              Mapillary is free; Google fallback is only used when Mapillary has no
              image. Worst-case assumes zero Mapillary coverage and full Google
              fallback. Real cost is usually much lower.
            </CardDescription>
          </Card>

          <Card className="mt-6">
            <CardTitle>Render settings</CardTitle>
            <div className="mt-4 space-y-5">
              <div>
                <label className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300">
                  Sample density
                  <span className="text-slate-500">{sampleMeters} m</span>
                </label>
                <input
                  type="range"
                  min={10}
                  max={200}
                  step={10}
                  value={sampleMeters}
                  onChange={(e) => setSampleMeters(Number(e.target.value))}
                  className="mt-2 w-full accent-sky-500"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Closer = smoother but more API calls. For routes &gt; 100 km, 100–200 m is realistic.
                </p>
              </div>

              <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={stabilize}
                  onChange={(e) => setStabilize(e.target.checked)}
                  className="size-4 accent-sky-500"
                />
                Stabilize (vidstab two-pass — adds render time)
              </label>
            </div>
          </Card>

          <div className="mt-8 flex justify-end">
            <Button size="lg" onClick={onRender} disabled={submitting}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {submitting ? "Submitting…" : "Render video"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{value}</dd>
    </div>
  );
}
