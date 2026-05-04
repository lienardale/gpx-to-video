"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { JobStage, JobStatus } from "@/lib/types";

const STAGE_LABEL: Record<JobStage, string> = {
  queued: "Queued",
  parsing: "Parsing GPX",
  fetching: "Fetching imagery",
  rendering: "Building video",
  stabilizing: "Stabilizing",
  encoding: "Encoding variants",
  done: "Done",
  failed: "Failed",
};

export default function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const onRetry = async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      const res = await fetch(`/api/jobs/${id}/retry`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Retry failed (${res.status})`);
      }
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    let active = true;

    const tick = async () => {
      try {
        const res = await fetch(`/api/jobs/${id}/status`, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`Status ${res.status}`);
        }
        const data = (await res.json()) as JobStatus;
        if (!active) return;
        setStatus(data);
        setFetchError(null);
        if (data.stage === "done") {
          router.replace(`/videos/${id}`);
        }
      } catch (err) {
        if (!active) return;
        setFetchError(err instanceof Error ? err.message : "Polling failed");
      }
    };

    tick();
    const interval = setInterval(tick, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [id, router]);

  if (!status) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16">
        <div className="flex items-center gap-3 text-slate-500">
          <Loader2 className="size-5 animate-spin" />
          <span>{fetchError ?? "Loading job status…"}</span>
        </div>
      </div>
    );
  }

  const failed = status.stage === "failed";

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Rendering your video
      </h1>
      <p className="mt-1 text-sm text-slate-500">Job {id}</p>

      <Card className="mt-8">
        <div className="flex items-center justify-between">
          <CardTitle>{STAGE_LABEL[status.stage]}</CardTitle>
          <span className="text-sm font-semibold text-sky-500">{status.progress}%</span>
        </div>
        <Progress value={status.progress} className="mt-3" />
        {status.message && (
          <CardDescription className="mt-3">{status.message}</CardDescription>
        )}
      </Card>

      {status.routeStats && (
        <Card className="mt-6">
          <CardTitle>Route</CardTitle>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Stat label="Distance" value={`${(status.routeStats.totalDistanceMeters / 1000).toFixed(1)} km`} />
            <Stat label="Sampled frames" value={status.routeStats.estimatedFrames.toLocaleString()} />
            <Stat label="GPX points" value={status.routeStats.pointCount.toLocaleString()} />
          </dl>
        </Card>
      )}

      {status.imageryStats && (
        <Card className="mt-6">
          <CardTitle>Imagery</CardTitle>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Stat label="Mapillary" value={status.imageryStats.mapillaryHits.toLocaleString()} />
            <Stat label="Google fallback" value={status.imageryStats.googleFallbackHits.toLocaleString()} />
            <Stat label="Skipped" value={status.imageryStats.skipped.toLocaleString()} />
            <Stat
              label="Estimated cost"
              value={`$${status.imageryStats.estimatedGoogleCostUsd.toFixed(2)}`}
            />
          </dl>
        </Card>
      )}

      {failed && (
        <Card className="mt-6 border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950/40">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 text-red-500" />
            <div className="flex-1">
              <CardTitle className="text-red-700 dark:text-red-300">Failed</CardTitle>
              <CardDescription className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs text-red-600 dark:text-red-200">
                {status.error ?? "Unknown error"}
              </CardDescription>
              <div className="mt-4 flex items-center gap-3">
                <Button onClick={onRetry} disabled={retrying}>
                  {retrying ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RotateCw className="size-4" />
                  )}
                  {retrying ? "Resuming…" : "Retry from cached frames"}
                </Button>
                <span className="text-xs text-red-600 dark:text-red-200">
                  Skips re-fetching imagery if frames are still on disk.
                </span>
              </div>
              {retryError && (
                <p className="mt-2 text-sm text-red-700 dark:text-red-300">{retryError}</p>
              )}
            </div>
          </div>
        </Card>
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
