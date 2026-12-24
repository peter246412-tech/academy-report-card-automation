"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card } from "@/components/app/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { TextbookPageRow } from "@/lib/data/textbooks";
import { saveTextbookPage } from "../actions";

const FORM_ID = "textbook-page-form";

/** 고른 쪽이 이 목록에 없으면 빈칸으로 두고, [다음 쪽]은 첫 쪽부터 보여준다. */
export function PagePicker({
  label,
  value,
  pages,
}: {
  label: string;
  value: number;
  pages: Pick<TextbookPageRow, "page_no" | "unit_no" | "unit_title">[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const at = pages.findIndex((page) => page.page_no === value);

  function show(pageNo: number) {
    const params = new URLSearchParams(search);
    params.set("page", String(pageNo));
    start(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        disabled={pending || at <= 0}
        onClick={() => show(pages[at - 1].page_no)}
      >
        이전 쪽
      </Button>
      <NativeSelect
        aria-label={label}
        value={at < 0 ? "" : value}
        disabled={pending}
        onChange={(event) => show(Number(event.target.value))}
        className="w-64"
      >
        {at < 0 && (
          <option value="" disabled>
            쪽 고르기
          </option>
        )}
        {pages.map((page) => (
          <option key={page.page_no} value={page.page_no}>
            {page.page_no}쪽{page.unit_no && ` · Unit ${page.unit_no}`}
            {page.unit_title && ` ${page.unit_title}`}
          </option>
        ))}
      </NativeSelect>
      <Button
        variant="outline"
        disabled={pending || at === pages.length - 1}
        onClick={() => show(pages[at + 1].page_no)}
      >
        다음 쪽
      </Button>
    </div>
  );
}

/** 읽은 글을 쪽마다 확인하고 고친다. */
export function PageText({ page, canEdit }: { page: TextbookPageRow; canEdit: boolean }) {
  const { pending, error, dirty, touch, save } = useSave();
  return (
    <Card>
      <form
        id={FORM_ID}
        onInput={touch}
        onSubmit={(event) => {
          event.preventDefault();
          const value = formValues(event.currentTarget);
          save(() =>
            saveTextbookPage({
              id: page.id,
              unitNo: value("unit"),
              body: value("body"),
              updatedAt: page.updated_at,
            }),
          );
        }}
      >
        <fieldset disabled={!canEdit} className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-40">
              <Field label="Unit 번호">
                {(id) => (
                  <Input
                    id={id}
                    name="unit"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="없음"
                    defaultValue={page.unit_no ?? ""}
                  />
                )}
              </Field>
            </div>
            {canEdit && <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />}
          </div>
          <Field label={`${page.page_no}쪽 본문`}>
            {(id) => (
              <textarea
                id={id}
                name="body"
                defaultValue={page.body}
                rows={18}
                spellCheck={false}
                className="w-full rounded-lg border border-input bg-card px-3.5 py-3 text-base leading-relaxed outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 disabled:bg-muted"
              />
            )}
          </Field>
        </fieldset>
        <div className="mt-4 has-[>:only-child:empty]:hidden">
          <SaveMessage error={error} />
        </div>
      </form>
    </Card>
  );
}
