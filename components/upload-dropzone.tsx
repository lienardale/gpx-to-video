"use client";

import { useDropzone } from "react-dropzone";
import { UploadCloud } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";

interface Props {
  file: File | null;
  onFile: (file: File) => void;
  error?: string | null;
}

export function UploadDropzone({ file, onFile, error }: Props) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    accept: {
      "application/gpx+xml": [".gpx"],
      "application/octet-stream": [".gpx"],
      "text/xml": [".gpx"],
    },
    onDrop: (files) => {
      if (files[0]) onFile(files[0]);
    },
  });

  return (
    <div
      {...getRootProps({
        className: cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition",
          isDragActive
            ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30"
            : "border-slate-300 bg-white hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900",
          error && "border-red-400",
        ),
      })}
    >
      <input {...getInputProps()} />
      <UploadCloud className="size-10 text-sky-500" />
      <p className="mt-4 font-medium text-slate-900 dark:text-slate-100">
        {file ? file.name : "Drop a .gpx file here"}
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {file
          ? `${formatBytes(file.size)} — click to replace`
          : "or click to browse"}
      </p>
      {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
    </div>
  );
}
