import { defineConfig, devices } from "@playwright/test";

const PREVIEW_URL = "http://localhost:3100";
const AUTH_URL = "http://localhost:3101";

// .env.local에 실제 연결 정보가 있어도 테스트는 실제 Supabase에 접속하지 않는다.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { ...devices["Desktop Chrome"], channel: "chrome" },
  projects: [
    { name: "preview", testIgnore: "auth.spec.ts", use: { baseURL: PREVIEW_URL } },
    { name: "auth", testMatch: "auth.spec.ts", use: { baseURL: AUTH_URL } },
  ],
  webServer: [
    {
      command: "npm run dev -- --port 3100",
      url: `${PREVIEW_URL}/login`,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
        OPENAI_API_KEY: "",
      },
    },
    {
      command: "npm run build && npm run start -- --port 3101",
      url: `${AUTH_URL}/login`,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key",
      },
    },
  ],
});
