import { z } from "zod";
import { formatPhone } from "@/lib/phone";

/** 맥에서 복사한 한글은 자모가 분리되어 있을 수 있어 하나로 합친다. */
export function cleanText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

const text = z.string().transform(cleanText);

export const requiredText = (message: string) => text.pipe(z.string().min(1, message).max(100));
export const optionalText = text.pipe(z.string().max(100)).transform((value) => value || null);
export const email = text
  .transform((value) => value.toLowerCase())
  .pipe(z.email("이메일 주소를 확인해 주세요."));
export const optionalEmail = z.union([
  z
    .string()
    .regex(/^\s*$/)
    .transform(() => null),
  email,
]);
export const id = z.uuid("잘못된 요청입니다. 새로고침해 주세요.");
export const optionalId = z.union([z.literal(""), id]).transform((value) => value || null);
export const date = z.iso.date("날짜를 확인해 주세요.");
export const optionalGrade = z
  .union([z.literal(""), z.enum(["1", "2", "3", "4", "5", "6"])])
  .transform((value) => (value ? Number(value) : null));
/** 010-1234-5678 형태로 맞춘다. 빈칸은 null. */
export const optionalPhone = (message: string) =>
  z.string().transform((value, context) => {
    const phone = formatPhone(value);
    if (phone !== undefined) return phone;
    context.addIssue({ code: "custom", message });
    return z.NEVER;
  });
/** 보관함에 먼저 올린 PDF. 경로는 startUpload가 만든 것이다. */
export const uploadedFile = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\.pdf$/),
  name: text.pipe(z.string().min(1).max(255)),
});
export type UploadedFile = z.infer<typeof uploadedFile>;
