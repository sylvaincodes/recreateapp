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
  transpilePackages: ["@repo/shared"],
};

export default nextConfig;
