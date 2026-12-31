import os from "node:os";
import type { NextConfig } from "next";

function getLocalNetworkIPs(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];

  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }

  return ips;
}

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: Array.from(
    new Set([
      "*.serveousercontent.com",
      "*.lhr.life",
      "*.app.lhr.life",
      "*.trycloudflare.com",
      "localhost",
      "127.0.0.1",
      ...getLocalNetworkIPs(),
    ])
  ),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
