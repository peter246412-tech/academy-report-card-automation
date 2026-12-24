import { SUBJECT_LABELS, type Subject } from "@/lib/config/report";
import { PolishError, type MaskedComment, type PolishProvider } from "./polish";
import { POLISH_INSTRUCTIONS } from "./polish-prompt";

const ENDPOINT = "https://api.openai.com/v1/responses";
const TIMEOUT_MS = 90_000;
const RETRY_DELAYS_MS = [2_000, 5_000];

type ResponseBody = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};

export function openAiPolisher(
  { apiKey, model }: { apiKey: string; model: string },
  { fetch = globalThis.fetch, delays = RETRY_DELAYS_MS } = {},
): PolishProvider {
  return async (comments) => {
    const body = JSON.stringify(buildRequest(comments, model));
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }).catch(() => null);
      if (response?.ok) return parseResponse((await response.json()) as ResponseBody, comments);

      const status = response?.status;
      // 잠깐 붐비거나 끊긴 경우만 다시 시도한다.
      if ((!status || status === 429 || status >= 500) && attempt < delays.length) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
        continue;
      }
      // 화면에는 쉬운 말로 알리고, 원인을 찾을 단서는 서버 기록에 남긴다.
      console.error(`OpenAI 응답 오류: ${status ?? "연결 실패"}`);
      if (status === 401 || status === 403) {
        throw new PolishError("AI 연결 정보가 맞지 않습니다. 원장님께 확인을 요청해 주세요.");
      }
      if (status === 400 || status === 404) {
        throw new PolishError("AI 설정이 맞지 않습니다. 원장님께 확인을 요청해 주세요.");
      }
      if (status === 429) {
        throw new PolishError("AI 사용 한도를 넘었습니다. 잠시 뒤 다시 하거나 요금 설정을 확인해 주세요.");
      }
      throw new PolishError("AI 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  };
}

function buildRequest(comments: MaskedComment[], model: string) {
  const keys = comments.map(({ subject }) => subject);
  return {
    model,
    max_output_tokens: 8000,
    // 보낸 코멘트를 OpenAI에 저장해 두지 않는다.
    store: false,
    input: [
      { role: "system", content: POLISH_INSTRUCTIONS },
      {
        role: "user",
        content: JSON.stringify({
          comments: comments.map(({ subject, comment }) => ({
            columnName: subject,
            subjectName: SUBJECT_LABELS[subject],
            comment,
          })),
        }),
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "report_card_comments",
        strict: true,
        schema: {
          type: "object",
          properties: Object.fromEntries(keys.map((key) => [key, { type: "string" }])),
          required: keys,
          additionalProperties: false,
        },
      },
    },
  };
}

function parseResponse(body: ResponseBody, comments: MaskedComment[]) {
  const text = (body.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .map((part) => (part.type === "output_text" ? (part.text ?? "") : ""))
    .join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  if (body.status === "incomplete" || !parsed || typeof parsed !== "object") {
    throw new PolishError("AI가 답을 끝까지 쓰지 못했습니다. 다시 시도해 주세요.");
  }
  const result = parsed as Partial<Record<Subject, unknown>>;
  return Object.fromEntries(
    comments.map(({ subject }) => {
      const value = result[subject];
      return [subject, typeof value === "string" ? value : ""];
    }),
  );
}
