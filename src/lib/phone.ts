/** 어떻게 적어도 010-1234-5678 형태로 맞춘다. 빈칸은 null, 전화번호가 아니면 undefined. */
export function formatPhone(input: string): string | null | undefined {
  const text = input.normalize("NFKC").trim();
  if (!text) return null;
  if (!/^[\d\s().+–-]+$/.test(text)) return undefined;
  const digits = text.replace(/\D/g, "").replace(/^82(?=[1-9])/, "0");
  const parts = /^(02|050\d|0[13-9]\d)(\d{3,4})(\d{4})$/.exec(digits);
  return parts ? parts.slice(1).join("-") : undefined;
}
