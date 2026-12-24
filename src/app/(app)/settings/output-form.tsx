"use client";

import type { SubmitEvent } from "react";
import { Field, formValues, SaveButton, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  PAPER_SIZES,
  REPORT_ITEM_KEYS,
  REPORT_ITEMS,
  type OutputSettings,
} from "@/lib/config/output";
import type { SavedOutputSettings } from "@/lib/data/settings";
import { saveOutputSettings } from "./actions";

const FORM_ID = "output-form";

export function OutputForm({
  settings,
  canEdit,
}: {
  settings: SavedOutputSettings;
  canEdit: boolean;
}) {
  const { pending, error, dirty, touch, save } = useSave();
  const { value: saved, updated_at } = settings;

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = formValues(form);
    const checked = new FormData(form).getAll("show");
    save(() =>
      saveOutputSettings(
        {
          schoolName: value("schoolName"),
          phone: value("phone"),
          address: value("address"),
          paper: value("paper") as OutputSettings["paper"],
          show: REPORT_ITEM_KEYS.filter((item) => checked.includes(item)),
          awardTitle: value("awardTitle"),
          awardBody: value("awardBody"),
        },
        updated_at,
      ),
    );
  }

  return (
    <form
      id={FORM_ID}
      onSubmit={onSubmit}
      onInput={touch}
      aria-label="출력 설정"
      className="flex flex-col gap-8"
    >
      {canEdit && (
        <div className="sticky top-0 z-10 -my-3 flex flex-col gap-3 bg-background py-3">
          <SaveButton form={FORM_ID} pending={pending} error={error} dirty={dirty} />
          <SaveMessage error={error} />
        </div>
      )}
      <fieldset key={updated_at} disabled={!canEdit} className="contents">
        <Section title="학원 정보">
          <Card className="grid gap-4 sm:grid-cols-2">
            <Field label="학원 이름">
              {(id) => <Input id={id} name="schoolName" defaultValue={saved.schoolName} required />}
            </Field>
            <Field label="전화번호">
              {(id) => (
                <Input
                  id={id}
                  name="phone"
                  type="tel"
                  defaultValue={saved.phone}
                  autoComplete="off"
                />
              )}
            </Field>
            <div className="sm:col-span-2">
              <Field label="주소">
                {(id) => (
                  <Input id={id} name="address" defaultValue={saved.address} autoComplete="off" />
                )}
              </Field>
            </div>
          </Card>
        </Section>

        <Section title="성적표">
          <Card className="flex flex-col gap-5">
            <Field label="용지">
              {(id) => (
                <NativeSelect id={id} name="paper" defaultValue={saved.paper} className="w-32">
                  {PAPER_SIZES.map((paper) => (
                    <option key={paper}>{paper}</option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">표시 항목</legend>
              <div className="grid sm:grid-cols-2">
                {REPORT_ITEM_KEYS.map((item) => (
                  <label
                    key={item}
                    className="flex min-h-11 items-center gap-2.5 text-sm md:min-h-10"
                  >
                    <input
                      type="checkbox"
                      name="show"
                      value={item}
                      defaultChecked={saved.show.includes(item)}
                      className="size-5 shrink-0 accent-primary"
                    />
                    {REPORT_ITEMS[item]}
                  </label>
                ))}
              </div>
            </fieldset>
          </Card>
        </Section>

        <Section title="상장 양식">
          <Card className="flex flex-col gap-4">
            <Field label="제목">
              {(id) => (
                <Input
                  id={id}
                  name="awardTitle"
                  defaultValue={saved.awardTitle}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="본문">
              {(id) => (
                <textarea
                  id={id}
                  name="awardBody"
                  defaultValue={saved.awardBody}
                  rows={5}
                  maxLength={1000}
                  className="w-full rounded-lg border border-input bg-card px-3.5 py-2 text-base outline-none disabled:bg-muted focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 md:text-sm"
                />
              )}
            </Field>
          </Card>
        </Section>
      </fieldset>
    </form>
  );
}
