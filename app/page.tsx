import Link from "next/link";
import { ArrowRight, Bike, Film, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <section className="text-center">
        <p className="text-sm font-medium uppercase tracking-wider text-sky-500">
          Self-hosted · Personal use
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-slate-100">
          Turn your GPX track into a POV video.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
          Upload a GPS track, get back a downloadable video tracing the route through
          street-level imagery. Plays at 0.5×, 1×, 2×, 5×, and 10× speed.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/new">
            <Button size="lg">
              Create a video <ArrowRight className="size-4" />
            </Button>
          </Link>
        </div>
      </section>

      <section className="mt-20 grid gap-6 sm:grid-cols-3">
        <Card>
          <Bike className="size-6 text-sky-500" />
          <CardTitle className="mt-3">Built for road rides &amp; runs</CardTitle>
          <CardDescription className="mt-2">
            Sample density configurable from 10 to 50 m. Pulls Mapillary first,
            falls back to Google Street View for coverage gaps.
          </CardDescription>
        </Card>
        <Card>
          <Film className="size-6 text-sky-500" />
          <CardTitle className="mt-3">Smooth output</CardTitle>
          <CardDescription className="mt-2">
            Motion-compensated frame interpolation and two-pass video stabilization
            via ffmpeg, all on CPU. No GPU required.
          </CardDescription>
        </Card>
        <Card>
          <Gauge className="size-6 text-sky-500" />
          <CardTitle className="mt-3">5 playback speeds</CardTitle>
          <CardDescription className="mt-2">
            0.5× / 1× / 2× via the player&apos;s playback rate; pre-rendered 5× and
            10× variants for choppy-free fast forward.
          </CardDescription>
        </Card>
      </section>
    </div>
  );
}
