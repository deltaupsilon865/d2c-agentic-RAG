import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve(__dirname) },
  // eval results are read from disk by the /evals page
  outputFileTracingIncludes: { "/evals": ["./eval/results/**/*.json"] },
};

export default nextConfig;
