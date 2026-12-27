import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function configure(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER)
    return {
      devIndicators: false,
      async rewrites() {
        return ["search", "health", "source"].map((path) => ({
          source: "/" + path,
          destination: "http://127.0.0.1:8000/" + path,
        }));
      },
    };
  return { output: "export", devIndicators: false };
}
