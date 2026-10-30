import type { NextConfig } from "next";
import dotenv from 'dotenv';
import path from 'path';

// Explicitly load the monorepo root .env file
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  transpilePackages: ["@repo/shared"],
};

export default nextConfig;
