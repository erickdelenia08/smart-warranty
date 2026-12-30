import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: [
    '*.serveousercontent.com',
    '*.lhr.life',
    '*.app.lhr.life',
    '*.trycloudflare.com',
    '192.168.1.20',
    '192.168.1.8',
    '172.25.0.1',
    'localhost',
  ],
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
