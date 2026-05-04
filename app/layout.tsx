import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { MapPinned } from "lucide-react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "gpx-to-video — POV videos from GPS tracks",
  description:
    "Upload a .gpx file and get back a downloadable POV video tracing your route through Mapillary and Street View imagery.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b border-slate-200 bg-white/70 backdrop-blur dark:border-slate-800 dark:bg-slate-950/70">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <MapPinned className="size-5 text-sky-500" />
              <span>gpx-to-video</span>
            </Link>
            <nav className="flex items-center gap-4 text-sm text-slate-600 dark:text-slate-400">
              <Link href="/new" className="hover:text-slate-900 dark:hover:text-slate-100">
                New video
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
          Self-hosted · Mapillary © contributors (CC-BY-SA) · Street View © Google
        </footer>
      </body>
    </html>
  );
}
