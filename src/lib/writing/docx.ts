export type DocxLine = {
  text: string;
  /** Word의 자동 번호나 글머리표가 붙은 줄. */ listed: boolean;
};

/** docx에서 본문을 문단별로 읽는다. 브라우저와 서버에서 모두 쓴다. 파일은 밖으로 보내지 않는다. */
export async function readDocx(file: ArrayBuffer): Promise<DocxLine[]> {
  const xml = new TextDecoder().decode(await unzip(file, "word/document.xml"));
  return [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(([paragraph]) => ({
    text: [...paragraph.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)(?: [^>]*)?\/>/g)]
      .map((match) => (match[1] === undefined ? " " : decode(match[1])))
      .join(""),
    listed: paragraph.includes("<w:numPr>"),
  }));
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, dec, name) =>
    hex || dec
      ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec))
      : (ENTITIES[name] ?? whole),
  );

/** zip 안의 파일 하나를 푼다. */
async function unzip(file: ArrayBuffer, wanted: string): Promise<ArrayBuffer> {
  const view = new DataView(file);
  // 파일 끝에서 목록의 위치를 찾는다. 뒤에 붙을 수 있는 설명은 최대 64KB다.
  let end = file.byteLength - 22;
  const limit = Math.max(0, end - 0xffff);
  while (end >= limit && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < limit) throw new Error("not_docx");

  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(file, at + 46, nameLength));
    if (name === wanted) {
      const method = view.getUint16(at + 10, true);
      const size = view.getUint32(at + 20, true);
      const local = view.getUint32(at + 42, true);
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = file.slice(start, start + size);
      if (method === 0) return data;
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Response(stream).arrayBuffer();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error("not_docx");
}
