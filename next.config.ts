import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 프로젝트 지침은 CLAUDE.md 하나로 관리한다.
  agentRules: false,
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
