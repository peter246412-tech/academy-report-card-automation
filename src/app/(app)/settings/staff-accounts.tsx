"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { DataTable, Td, Th } from "@/components/app/data-table";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Card, Section } from "@/components/app/page-layout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { StaffRow } from "@/lib/data/settings";
import { addStaff, removeStaff } from "./actions";

const ROLE_LABELS = { admin: "원장", teacher: "선생님" } as const;

export function StaffAccounts({ staff, canEdit }: { staff: StaffRow[]; canEdit: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <Section title="허용 이메일" aside={`${staff.length}명`}>
        <p className="mb-4 text-sm text-muted-foreground">
          여기에 있는 Google 계정만 로그인할 수 있습니다.
          {!canEdit && " 추가와 삭제는 원장 계정만 할 수 있습니다."}
        </p>
        <DataTable>
          <thead>
            <tr>
              <Th>이름</Th>
              <Th>이메일</Th>
              <Th>역할</Th>
              {canEdit && (
                <Th>
                  <span className="sr-only">관리</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {staff.map((row) => (
              <tr key={row.email}>
                <Td>{row.name}</Td>
                <Td>{row.email}</Td>
                <Td>{ROLE_LABELS[row.role]}</Td>
                {canEdit && (
                  <Td className="py-1 text-right">
                    <RemoveStaff row={row} />
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Section>
      {canEdit && <AddStaff />}
    </div>
  );
}

function AddStaff() {
  const form = useRef<HTMLFormElement>(null);
  const { pending, error, notice, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        addStaff({
          name: value("name"),
          email: value("email"),
          role: value("role") as StaffRow["role"],
        }),
      () => {
        form.current?.reset();
        return "추가했습니다.";
      },
    );
  }

  return (
    <Section title="이메일 추가">
      <Card>
        <form
          ref={form}
          onSubmit={onSubmit}
          aria-label="이메일 추가"
          className="grid items-end gap-4 sm:grid-cols-[1fr_2fr_8rem_auto]"
        >
          <Field label="이름">
            {(id) => <Input id={id} name="name" autoComplete="off" required />}
          </Field>
          <Field label="Google 이메일">
            {(id) => (
              <Input
                id={id}
                name="email"
                type="email"
                autoComplete="off"
                spellCheck={false}
                required
              />
            )}
          </Field>
          <Field label="역할">
            {(id) => (
              <NativeSelect id={id} name="role" defaultValue="teacher" className="w-full">
                <option value="teacher">{ROLE_LABELS.teacher}</option>
                <option value="admin">{ROLE_LABELS.admin}</option>
              </NativeSelect>
            )}
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? "추가하는 중" : "추가"}
          </Button>
          <div className="empty:hidden sm:col-span-4 has-[>:only-child:empty]:hidden">
            <SaveMessage error={error} notice={notice} />
          </div>
        </form>
      </Card>
    </Section>
  );
}

function RemoveStaff({ row }: { row: StaffRow }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`${row.name} 삭제`}>
          삭제
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row.name} 계정을 삭제할까요?</DialogTitle>
          <DialogDescription>
            {row.email} 계정은 바로 이용할 수 없게 됩니다. 담당 반과 입력한 기록은 그대로 남습니다.
          </DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button
            disabled={pending}
            onClick={() => save(() => removeStaff(row.email), () => setOpen(false))}
          >
            {pending ? "삭제하는 중" : "삭제"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
