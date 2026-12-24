"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { useReader } from "@/components/app/use-reader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hasBody, type Area } from "@/lib/textbooks/areas";
import type { BodyPage } from "@/lib/textbooks/body";
import { nameFromFile } from "@/lib/textbooks/name";
import { uploadOriginal } from "@/lib/upload";
import { createTextbook } from "../actions";
import { BookFileField } from "../file-field";

/** 파일을 고르면 이름을 짐작해 채우고, 읽은 결과를 확인한 뒤 등록한다. */
export function NewTextbook({ area }: { area: Area }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const reader = useReader<BodyPage[]>();
  const { pending, error, save } = useSave();

  async function create() {
    const uploaded = await uploadOriginal(file);
    if (!uploaded.ok) return uploaded;
    return createTextbook({
      area,
      name,
      pages: reader.result,
      file: uploaded.data,
    });
  }

  return (
    <Card>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save(create, (id) => router.push(`/textbooks/${id}`));
        }}
      >
        {hasBody(area) && (
          <BookFileField
            label="교재 파일 (없으면 비워 두세요)"
            reader={reader}
            file={file}
            disabled={pending}
            onFile={(next) => {
              setFile(next);
              if (next && !name.trim()) setName(nameFromFile(next.name));
            }}
          />
        )}
        <div className="max-w-md">
          <Field label="교재 이름" hint="반 기본 교재와 성적표에 이 이름이 나옵니다.">
            {(id) => (
              <Input
                id={id}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                required
                autoComplete="off"
              />
            )}
          </Field>
        </div>
        <SaveMessage error={error} />
        <Button
          type="submit"
          size="lg"
          disabled={pending || (file !== null && !reader.result)}
          className="w-fit"
        >
          {pending ? "저장 중" : "교재 추가하기"}
        </Button>
      </form>
    </Card>
  );
}
