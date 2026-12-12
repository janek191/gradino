import type { NextConfig } from "next";
import path from "node:path";

const basePath = process.env.PAGES_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: path.join(process.cwd()),
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? "",
    NEXT_PUBLIC_GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  },
};

export default nextConfig;
