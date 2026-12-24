import type { ActionResult } from "@/lib/action-result";
import { isPdf } from "@/lib/textbooks/read-file";
import { startUpload } from "@/lib/upload-actions";
import type { UploadedFile } from "@/lib/validation";

/** 원본 PDF를 비공개 보관함에 바로 올린다. PDF가 아니면 원본을 두지 않는다. */
export async function uploadOriginal(
  file: File | null,
): Promise<ActionResult<UploadedFile | null>> {
  if (!file || !isPdf(file)) return { ok: true, data: null };
  const started = await startUpload();
  if (!started.ok) return started;
  const { path, url } = started.data;
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    body: file,
  }).catch(() => null);
  return response?.ok
    ? { ok: true, data: { path, name: file.name } }
    : {
        ok: false,
        message:
          "원본 파일을 올리지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. 적은 내용은 그대로 있습니다.",
      };
}
