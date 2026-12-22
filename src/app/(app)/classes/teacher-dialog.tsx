"use client";

import { useState, type SubmitEvent } from "react";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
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
import type { TeacherRow } from "@/lib/data/school";
import { saveTeacher } from "./teacher-actions";

/** teacher가 없으면 새로 추가한다. */
export function TeacherDialog({
  teacher,
  onRemoved,
}: {
  teacher?: TeacherRow;
  onRemoved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  function submit(name: string, email: string, isActive: boolean) {
    save(
      () =>
        saveTeacher({
          id: teacher?.id ?? null,
          name,
          email,
          isActive,
          updatedAt: teacher?.updated_at ?? null,
        }),
      () => {
        setOpen(false);
        if (!isActive) onRemoved?.();
      },
    );
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    submit(value("name"), value("email"), true);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size={teacher ? "default" : "lg"}>
          {teacher ? "선생님 정보 수정" : "선생님 추가"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teacher ? "선생님 정보 수정" : "선생님 추가"}</DialogTitle>
          <DialogDescription>
            이름만 적어도 반을 맡길 수 있습니다. 로그인 허용은 설정의 계정·권한에서 따로 합니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="이름">
            {(id) => (
              <Input
                id={id}
                name="name"
                defaultValue={teacher?.name}
                autoComplete="off"
                required
              />
            )}
          </Field>
          <Field label="이메일 (선택)">
            {(id) => (
              <Input
                id={id}
                name="email"
                type="email"
                defaultValue={teacher?.email ?? ""}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </Field>
          {teacher?.email && (
            <p className="text-sm text-muted-foreground">
              {teacher.has_account
                ? "허용 이메일과 연결되어 있습니다."
                : "허용 이메일에 없는 주소라 로그인할 수 없습니다."}
            </p>
          )}
          <SaveMessage error={error} />
          <div className="flex justify-end gap-2">
            {teacher && (
              <Button
                type="button"
                variant="outline"
                className="mr-auto"
                disabled={pending}
                onClick={() => submit(teacher.name, teacher.email ?? "", false)}
              >
                목록에서 빼기
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? "저장하는 중" : teacher ? "저장" : "추가"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
