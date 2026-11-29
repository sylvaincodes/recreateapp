import type { NextConfig } from "next";
// import dotenv from 'dotenv';
// import path from 'path';

// Explicitly load the monorepo root .env file
// dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "pub-158c5ebf4e144b0bb0f2969a3862485e.r2.dev",
        pathname: "/**",
      },
    ],
  },
  transpilePackages: ["@repo/shared"],
};

export default nextConfig;
