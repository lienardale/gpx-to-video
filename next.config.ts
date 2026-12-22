import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keeps `next dev` from rewriting AGENTS.md.
  agentRules: false,
  outputFileTracingRoot: path.join(__dirname),
  turbopack: {
    root: path.join(__dirname),
  },
  serverExternalPackages: ["sharp", "@xmldom/xmldom"],
  experimental: {
    agentUpgrade: false,
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
