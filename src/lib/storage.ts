import "server-only";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// 비공개 보관함의 파일. 권한은 storage.objects의 RLS가 확인하고, 화면에는 잠깐만 열리는 주소를 준다.

const BUCKET = "textbooks";

/** 브라우저가 파일을 바로 올릴 주소. 서버로 보내는 용량 한도에 걸리지 않는다. */
export async function createUploadUrl(path: string): Promise<string> {
  if (isPreview) return `/preview-files/${path}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw error;
  return data.signedUrl;
}

/** 1분 동안 열리는 주소. */
export async function createViewUrl(path: string): Promise<string> {
  if (isPreview) return `/preview-files/${path}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (error) throw error;
  return data.signedUrl;
}

/** 쓰지 않게 된 파일을 지운다. 이미 저장한 내용에는 영향이 없으므로 실패해도 멈추지 않는다. */
export async function removeFiles(paths: readonly (string | null | undefined)[]): Promise<void> {
  const list = paths.filter((path) => typeof path === "string");
  if (list.length === 0) return;
  if (isPreview) {
    for (const path of list) previewFiles.delete(path);
    return;
  }
  const supabase = await createClient();
  const { error } = await supabase.storage.from(BUCKET).remove(list);
  if (error) console.error(error);
}

/** 연결 전 미리보기에서 쓰는 메모리 보관함. 개발 서버를 끄면 사라진다. */
const store = globalThis as { previewFiles?: Map<string, ArrayBuffer> };
export const previewFiles = (store.previewFiles ??= new Map());
