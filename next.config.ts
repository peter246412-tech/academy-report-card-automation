import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 프로젝트 지침은 CLAUDE.md 하나로 관리한다.
  agentRules: false,
  // 개발 표시가 사이드바 아래의 설정 링크를 가리지 않게 한다.
  devIndicators: { position: "bottom-right" },
  // 기존 성적 가져오기는 학생 전체의 코멘트를 한 번에 보낸다.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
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
