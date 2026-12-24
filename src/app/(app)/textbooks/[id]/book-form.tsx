"use client";

import { useState } from "react";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { TextbookRow } from "@/lib/data/textbooks";
import { AREA_LABELS, AREAS } from "@/lib/textbooks/areas";
import { updateTextbook } from "../actions";

const FORM_ID = "textbook-form";

export function BookForm({ book, canEdit }: { book: TextbookRow; canEdit: boolean }) {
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
                updatedAt: book.updated_at,
              }),
            );
          }}
        >
          <fieldset disabled={!canEdit} className="grid gap-5 md:grid-cols-2">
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
          </fieldset>
          <div className="mt-4 has-[>:only-child:empty]:hidden">
            <SaveMessage error={error} />
          </div>
        </form>
      </Card>
    </Section>
  );
}
