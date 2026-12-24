import { describe, expect, it, vi } from "vitest";
import { givenName, studentOpening } from "@/lib/student-name";
import { openAiPolisher } from "./openai";
import { finishComment, maskNames, polishComments } from "./polish";
import { POLISH_INSTRUCTIONS } from "./polish-prompt";

describe("이름과 호칭", () => {
  it.each([
    ["김가람", "우리 가람이는"],
    ["김하나", "우리 하나는"],
    ["남궁가람", "우리 가람이는"],
    ["남궁솔", "우리 솔이는"],
    ["선우진", "우리 우진이는"],
    ["황보라", "우리 보라는"],
    ["선우가람", "우리 가람이는"],
    ["김솔", "우리 솔이는"],
    ["김가람B", "우리 가람이는"],
    ["Test Kim", "우리 Test는"],
  ])("%s → %s", (name, opening) => expect(studentOpening(name)).toBe(opening));

  it("성을 뺀 이름", () => expect(givenName("김 가람")).toBe("가람"));
});

describe("이름 가리기", () => {
  it("본인과 다른 학생의 이름을 가리고, 다른 학생 이름만 되돌린다", () => {
    const { mask, restore } = maskNames("김가람", ["김가람", "박가람", "이누리"]);
    const masked = mask("가람이는 이누리와 짝이다. 김가람, 박가람, 누리.");
    expect(masked).toBe("[학생]이는 [이름1]와 짝이다. [학생], [이름2], [이름3].");
    expect(restore(masked)).toBe("[학생]이는 이누리와 짝이다. [학생], 박가람, 누리.");
  });

  it("한 글자 이름은 호칭으로 쓰인 곳만 가린다", () => {
    const { mask } = maskNames("김훈", ["김훈"]);
    expect(mask("훈이는 훈련을 좋아한다. 김훈 최고")).toBe("[학생]이는 훈련을 좋아한다. [학생] 최고");
  });

  it("자모가 분리된 글자도 가린다", () => {
    expect(maskNames("김가람", []).mask("가람이는 잘함".normalize("NFD"))).toBe("[학생]이는 잘함");
  });
});

describe("결과 정리", () => {
  it.each([
    ["어순을 이해합니다.", "우리 가람이는 어순을 이해합니다."],
    ["[학생]이는 어순을 이해합니다.", "우리 가람이는 어순을 이해합니다."],
    ["우리 [학생] 학생은 어순을 이해합니다.", "우리 가람이는 어순을 이해합니다."],
    ["어순을 [학생]만의 방식으로 씁니다.", "우리 가람이는 어순을 가람만의 방식으로 씁니다."],
  ])("%s", (text, expected) => expect(finishComment(text, "김가람")).toBe(expected));

  it.each(["", "  ", "[학생]이는", "[이름3]와 읽습니다.", "[학생 은 읽습니다."])(
    "%j는 저장하지 않는다",
    (text) => expect(() => finishComment(text, "김가람")).toThrow(),
  );
});

describe("OpenAI 호출", () => {
  const reply = (value: unknown, extra: object = {}) =>
    Response.json({
      status: "completed",
      output: [
        { type: "reasoning" },
        { type: "message", content: [{ type: "output_text", text: JSON.stringify(value) }] },
      ],
      ...extra,
    });
  const run = (...responses: Response[]) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const response of responses) fetch.mockResolvedValueOnce(response);
    const provider = openAiPolisher({ apiKey: "k", model: "m" }, { fetch, delays: [0] });
    return {
      fetch,
      result: polishComments(
        provider,
        [{ subject: "writing", comment: "가람이 어순 좋음. 누리와 비교됨." }],
        "김가람",
        ["김가람", "이누리"],
      ),
    };
  };

  it("보내는 내용에 학생 이름이 없고, 결과에는 호칭과 원문이 함께 온다", async () => {
    const { fetch, result } = run(reply({ writing: "어순을 잘 이해합니다." }));
    expect(await result).toEqual([
      {
        subject: "writing",
        source: "가람이 어순 좋음. 누리와 비교됨.",
        polished: "우리 가람이는 어순을 잘 이해합니다.",
      },
    ]);
    const sent = String(fetch.mock.calls[0][1]?.body);
    expect(sent).toContain("[학생]이 어순 좋음");
    expect(sent).not.toMatch(/가람|누리/);
  });

  it("붐비면 다시 시도하고, 키가 틀리면 바로 멈춘다", async () => {
    const busy = run(new Response("", { status: 429 }), reply({ writing: "좋습니다." }));
    await busy.result;
    expect(busy.fetch).toHaveBeenCalledTimes(2);
    const denied = run(new Response("", { status: 401 }));
    await expect(denied.result).rejects.toThrow("AI 연결 정보");
    expect(denied.fetch).toHaveBeenCalledTimes(1);
  });

  it("빠지거나 비었거나 중간에 끊긴 답은 저장하지 않는다", async () => {
    await expect(run(reply({})).result).rejects.toThrow("빈 코멘트");
    await expect(run(reply({ writing: " " })).result).rejects.toThrow("빈 코멘트");
    await expect(
      run(reply({ writing: "좋습니다." }, { status: "incomplete" })).result,
    ).rejects.toThrow("끝까지");
  });
});

it("기존 프롬프트를 빠짐없이 옮겼다", () => {
  expect(POLISH_INSTRUCTIONS).toContain("[최우선 원칙: 사실과 의미 보존]");
  expect(POLISH_INSTRUCTIONS).toContain("[이름 자리: 그대로 유지]");
  expect(POLISH_INSTRUCTIONS).toContain("columnName이 정확한지 확인한다.");
});
