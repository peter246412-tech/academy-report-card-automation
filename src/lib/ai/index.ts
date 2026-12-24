import "server-only";
import { openAiPolisher } from "./openai";
import type { PolishProvider } from "./polish";

/** 기존 시트에서 쓰던 모델. OPENAI_MODEL로 바꿀 수 있다. */
const DEFAULT_MODEL = "gpt-5-mini";

/** 키가 없으면 null. 화면에서는 버튼 대신 안내를 보여준다. */
export function getPolishProvider(): PolishProvider | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return openAiPolisher({ apiKey, model: process.env.OPENAI_MODEL || DEFAULT_MODEL });
}
