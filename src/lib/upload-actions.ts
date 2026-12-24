"use server";

import { toResult, type ActionResult } from "@/lib/action-result";
import { createUploadUrl } from "@/lib/storage";

/** PDF를 올릴 주소. 브라우저가 이 주소로 파일을 바로 보낸다. */
export async function startUpload(): Promise<ActionResult<{ path: string; url: string }>> {
  return toResult("papers", async () => {
    const path = `${crypto.randomUUID()}.pdf`;
    return { path, url: await createUploadUrl(path) };
  });
}
