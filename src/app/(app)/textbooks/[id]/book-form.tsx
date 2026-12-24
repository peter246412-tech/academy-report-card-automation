"use client";

import { useState } from "react";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { TemplateOption, TextbookRow } from "@/lib/data/textbooks";
import { AREA_LABELS, AREAS, hasBody } from "@/lib/textbooks/areas";
import { updateTextbook } from "../actions";
import { TemplateOptions } from "../template-options";

const FORM_ID = "textbook-form";

export function BookForm({
  book,
  templates,
  canEdit,
}: {
  book: TextbookRow;
  templates: TemplateOption[];
  canEdit: boolean;
}) {
  const [area, setArea] = useState(book.area);
  const { pending, error, dirty, touch, save } = useSave();
  return (
    <Section
      title="교재 정보"
      action={
        canEdit && <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />
      }
    >
      <Card>
        <form
          id={FORM_ID}
          onInput={touch}
          onSubmit={(event) => {
            event.preventDefault();
            const value = formValues(event.currentTarget);
            save(() =>
              updateTextbook({
                id: book.id,
                area,
                name: value("name"),
                templateId: value("template"),
                updatedAt: book.updated_at,
              }),
            );
          }}
        >
          <fieldset disabled={!canEdit} className="grid gap-5 md:grid-cols-3">
            <Field label="교재 이름">
              {(id) => (
                <Input
                  id={id}
                  name="name"
                  defaultValue={book.name}
                  maxLength={100}
                  required
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="영역">
              {(id) => (
                <NativeSelect
                  id={id}
                  value={area}
                  onChange={(event) => setArea(event.target.value as typeof area)}
                  className="w-full"
                >
                  {AREAS.map((item) => (
                    <option key={item} value={item}>
                      {AREA_LABELS[item]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            {hasBody(area) && (
              <Field label="기본 시험 양식">
                {(id) => (
                  <NativeSelect
                    // 양식은 영역마다 다르므로 영역을 바꾸면 다시 고른다.
                    key={area}
                    id={id}
                    name="template"
                    defaultValue={area === book.area ? (book.template_id ?? "") : ""}
                    className="w-full"
                  >
                    <TemplateOptions templates={templates.filter((item) => item.area === area)} />
                  </NativeSelect>
                )}
              </Field>
            )}
          </fieldset>
          <div className="mt-4 has-[>:only-child:empty]:hidden">
            <SaveMessage error={error} />
          </div>
        </form>
      </Card>
    </Section>
  );
}
