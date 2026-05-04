"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatBytes } from "@/lib/utils";
import type { VideoOutputs } from "@/lib/types";

interface Props {
  jobId: string;
  outputs: VideoOutputs;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10] as const;
type Speed = (typeof SPEED_OPTIONS)[number];

function variantForSpeed(speed: Speed): "base" | "x5" | "x10" {
  if (speed === 5) return "x5";
  if (speed === 10) return "x10";
  return "base";
}

function playbackRateForSpeed(speed: Speed): number {
  if (speed === 5 || speed === 10) return 1;
  return speed;
}

export function VideoPlayer({ jobId, outputs }: Props) {
  const [speed, setSpeed] = useState<Speed>(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRateForSpeed(speed);
  }, [speed]);

  const variant = variantForSpeed(speed);
  const src = `/api/videos/${jobId}/stream?variant=${variant}`;

  return (
    <div>
      <video
        ref={videoRef}
        key={variant}
        src={src}
        controls
        playsInline
        className="aspect-video w-full overflow-hidden rounded-xl bg-black"
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {SPEED_OPTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition",
                speed === s
                  ? "bg-white text-sky-600 shadow-sm dark:bg-slate-900 dark:text-sky-400"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100",
              )}
            >
              {s}×
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {(["base", "x5", "x10"] as const).map((v) => (
            <a
              key={v}
              href={`/api/videos/${jobId}/stream?variant=${v}&download=1`}
              download
            >
              <Button variant="secondary" size="sm">
                <Download className="size-4" />
                {v === "base" ? "Base" : v === "x5" ? "5×" : "10×"}{" "}
                <span className="text-xs text-slate-500">
                  ({formatBytes(outputs[v].bytes)})
                </span>
              </Button>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
