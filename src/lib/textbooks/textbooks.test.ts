import { describe, expect, it } from "vitest";
import { bodySummary, findUnits, splitPages, splitText } from "./body";
import { matchTemplate, nameFromFile, repeatedNames } from "./name";
import { cleanOcr, needsOcr, type OcrLine } from "./ocr-text";

const units = (pages: string[]) => findUnits(pages).map((page) => page.unit_no);
const mark = (value: string) =>
  value === "-" ? "본문" : value === "R" ? "Review 1" : `본문\nUnit 0${value}`;
const book = (marks: string) => marks.split(" ").map(mark);

describe("Unit 찾기", () => {
  it("표시를 읽지 못한 쪽을 앞뒤 Unit과 보통 길이로 채운다", () => {
    // 표지, 차례, 1~3(5쪽씩), Review, 4~5
    const pages = book("- R - 1 1 1 1 - 2 2 - 2 3 3 3 3 3 R - 4 4 4 4 - 5 5 5 5");
    expect(units(pages)).toEqual([
      null,
      null,
      1,
      1,
      1,
      1,
      1,
      2,
      2,
      2,
      2,
      2,
      3,
      3,
      3,
      3,
      3,
      null,
      4,
      4,
      4,
      4,
      4,
      5,
      5,
      5,
      5,
      5,
    ]);
  });

  it("Unit 마지막 쪽과 다음 첫 쪽을 함께 못 읽어도 나눈다", () => {
    expect(units(book("1 1 1 2 2 2 3 3 - - 4 4 5 5 5"))).toEqual([
      1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5,
    ]);
  });

  it("번호가 다시 1부터 시작하는 워크북도 같은 Unit으로 찾고, 통째로 못 읽은 Unit을 채운다", () => {
    const pages = book("1 1 1 2 2 2 3 3 3 4 4 4 5 5 5 - R 1 1 2 2 3 3 - - 5 5 - -");
    expect(units(pages)).toEqual([
      1,
      1,
      1,
      2,
      2,
      2,
      3,
      3,
      3,
      4,
      4,
      4,
      5,
      5,
      5,
      null,
      null,
      1,
      1,
      2,
      2,
      3,
      3,
      4,
      4,
      5,
      5,
      null,
      null,
    ]);
  });

  it("혼자 다른 번호는 잘못 읽은 것으로 보고, 번호가 많은 쪽은 차례로 본다", () => {
    expect(units(book("6 6 7 6 7 7"))).toEqual([6, 6, 6, 6, 7, 7]);
    expect(units(["Unit 1\nUnit 2\nUnit 3", ...book("1 1 2 2 3 3")])).toEqual([
      null,
      1,
      1,
      2,
      2,
      3,
      3,
    ]);
  });

  it("가장 많이 나오는 말을 단원 이름으로 보고 제목을 함께 찾는다", () => {
    const pages = ["Chapter 8 to부정사\nPart 1", "Chapter 8", "Chapter 9\n동명사", "Ch. 9"];
    expect(findUnits(pages).map((page) => [page.unit_no, page.unit_title])).toEqual([
      [8, "to부정사"],
      [8, "to부정사"],
      [9, "동명사"],
      [9, "동명사"],
    ]);
  });

  it("단원 표시가 없으면 비워 둔다", () => {
    const pages = findUnits(["가상 본문입니다.", "The unit is new."]);
    expect(pages.map((page) => page.unit_no)).toEqual([null, null]);
    expect(bodySummary(pages)).toContain("2쪽 · Unit을 찾지 못했습니다");
    expect(bodySummary(findUnits(book("1 1 2 2")))).toBe("4쪽 · Unit 1~2");
  });

  it("Unit에 들지 않는 쪽은 시험지에 쓰지 않고, Unit이 없는 책은 모든 쪽을 쓴다", () => {
    const { used, outside } = splitPages(findUnits(book("- R 1 1 2 2 R")));
    expect(used.map((page) => page.unit_no)).toEqual([1, 1, 2, 2]);
    expect(outside).toHaveLength(3);
    expect(splitPages(findUnits(["가나다", "라마바"]))).toMatchObject({
      used: [{ text: "가나다" }, { text: "라마바" }],
      outside: [],
    });
  });

  it("붙여넣은 글은 Unit 제목이 있는 줄에서 나눈다", () => {
    expect(splitText("Unit 1. A Red Hat\nTom has a hat.\r\n\r\nUnit 2\nA Dog\nIt runs.")).toEqual([
      { unit_no: 1, unit_title: "A Red Hat", text: "Unit 1. A Red Hat\nTom has a hat." },
      { unit_no: 2, unit_title: "A Dog", text: "Unit 2\nA Dog\nIt runs." },
    ]);
    expect(splitText("Tom has a hat.")).toEqual([
      { unit_no: null, unit_title: null, text: "Tom has a hat." },
    ]);
    expect(splitText(" \n ")).toEqual([]);
  });
});

describe("그림에서 읽은 글자", () => {
  /** "낱말·확신도"를 40px 간격으로 놓는다. ">>"는 넓은 빈칸이다. */
  const line = (text: string, x = 0): OcrLine => {
    const words: OcrLine["words"] = [];
    for (const item of text.split(" ")) {
      if (item === ">>") {
        x += 300;
        continue;
      }
      const [word, confidence] = item.split("·");
      words.push({ text: word, confidence: Number(confidence), x0: x, x1: x + 30 });
      x += 40;
    }
    return { height: 30, words };
  };

  it("사진의 무늬를 잘못 읽은 글자를 버리고 문장만 남긴다", () => {
    expect(
      cleanOcr(
        [
          line("J·20 -·90 §·0 >> |·94 do·96 many·95 things·54 to·96 help·95 Mom.·94"),
          line("X·0 bh·6 [·16 :·0"),
          line("ees·36 ta·67 :·48"),
          line("a·45 g·2 Story·96"),
        ],
        1000,
        1400,
      ),
    ).toBe("I do many things to help Mom.\nStory");
  });

  it("펼친 두 쪽은 왼쪽을 모두 읽은 뒤 오른쪽을 읽는다", () => {
    const lines = [
      line("A·90 red·95 hat.·95 >> >> >> Tom·95 runs.·95"),
      line("A·90 blue·95 hat.·95 >> >> >> Amy·95 sings.·95"),
    ];
    expect(cleanOcr(lines, 1600, 1000)).toBe("A red hat.\nA blue hat.\nTom runs.\nAmy sings.");
  });

  it("쪽 아래의 Unit 표시는 흐리게 읽혀도 남긴다", () => {
    expect(cleanOcr([line("3·32 Unit1·50 «·59 7·96")], 1000, 1400)).toBe("Unit1");
    expect(cleanOcr([line("Unit·30 01·40 S,·9")], 1000, 1400)).toBe("Unit 01");
  });

  it("영어가 글자로 들어 있는 쪽은 다시 읽지 않는다", () => {
    expect(needsOcr("p. 8 p. 9 2-B 가상의 한국어 해석입니다.")).toBe(true);
    expect(needsOcr("The cat walks in the park. ".repeat(6))).toBe(false);
  });
});

describe("교재 이름", () => {
  it("파일 이름에서 날짜와 교사용 표시를 뺀다", () => {
    expect(nameFromFile("260108_가상리딩 1A 교사용.pdf")).toBe("가상리딩 1A");
    expect(nameFromFile("가상리딩 2B 교사용_260122.pdf")).toBe("가상리딩 2B");
    expect(nameFromFile("Fake_Grammar_1 (1).pdf")).toBe("Fake Grammar 1");
  });

  it("이미 있는 이름과 함께 올리는 이름이 겹치면 알려준다", () => {
    expect(repeatedNames(["새 책", "가상읽기 1", "새책"], ["가상 읽기 1"])).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("이름이 들어맞는 가장 자세한 양식을 고른다", () => {
    const templates = ["가상리딩", "가상그래피 4", "가상그래피 4 심화"].map((name) => ({ name }));
    expect(matchTemplate("가상 리딩 1A", templates)?.name).toBe("가상리딩");
    expect(matchTemplate("가상그래피 4 심화", templates)?.name).toBe("가상그래피 4 심화");
    expect(matchTemplate("다른 책", templates)).toBeUndefined();
  });
});
