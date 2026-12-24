import { readFileSync } from "node:fs";
import original from "@pdf-lib/fontkit";
import { expect, test } from "vitest";
import { safeFontkit } from "./fontkit";

test("줄여 넣은 한글 글꼴에서 글자 모양이 하나도 빠지거나 바뀌지 않는다", async () => {
  const bytes = readFileSync(
    "node_modules/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf",
  );
  const text = "다음 한글 문장을 영어로 바르게 번역하세요. 가각갂뷁힣 Alpha 1234567890";
  const font = original.create(bytes);
  const subset = safeFontkit.create(bytes).createSubset();
  const glyphs = font.layout(text).glyphs;
  const ids = glyphs.map((glyph) => subset.includeGlyph(glyph as never));

  const parts: Uint8Array[] = [];
  await new Promise<void>((resolve) => {
    subset
      .encodeStream()
      .on("data", (part) => parts.push(part))
      .on("end", () => resolve());
  });
  const small = original.create(Buffer.concat(parts));
  for (const [index, glyph] of glyphs.entries()) {
    expect(small.getGlyph(ids[index]).path.toSVG()).toBe(glyph.path.toSVG());
  }
});
