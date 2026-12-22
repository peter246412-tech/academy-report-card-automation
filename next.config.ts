import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 프로젝트 지침은 CLAUDE.md 하나로 관리한다.
  agentRules: false,
  // 개발용 미리보기 DB. wasm 파일을 직접 읽으므로 번들에 넣지 않는다.
  serverExternalPackages: ["@electric-sql/pglite"],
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
