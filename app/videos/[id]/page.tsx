import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { VideoPlayer } from "@/components/video-player";
import { readStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function VideoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const status = await readStatus(id);
  if (!status) notFound();
  if (status.stage !== "done" || !status.outputs) {
    redirect(`/jobs/${id}`);
  }

  const { outputs, imageryStats, routeStats } = status;

  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <Link
        href="/new"
        className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
      >
        <ArrowLeft className="size-4" />
        Make another
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Your video
      </h1>
      <p className="mt-1 text-sm text-slate-500">Job {id}</p>

      <div className="mt-8">
        <VideoPlayer jobId={id} outputs={outputs} />
      </div>

      {(routeStats || imageryStats) && (
        <Card className="mt-8">
          <CardTitle>Render summary</CardTitle>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {routeStats && (
              <>
                <Stat label="Distance" value={`${(routeStats.totalDistanceMeters / 1000).toFixed(1)} km`} />
                <Stat label="Frames" value={routeStats.estimatedFrames.toLocaleString()} />
              </>
            )}
            {imageryStats && (
              <>
                <Stat label="Mapillary" value={imageryStats.mapillaryHits.toLocaleString()} />
                <Stat
                  label="Google fallback"
                  value={`${imageryStats.googleFallbackHits.toLocaleString()} ($${imageryStats.estimatedGoogleCostUsd.toFixed(2)})`}
                />
              </>
            )}
          </dl>
          <CardDescription className="mt-4">
            Mapillary frames are CC-BY-SA. Treat as personal-use only.
          </CardDescription>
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
