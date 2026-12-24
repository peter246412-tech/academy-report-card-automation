"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

/** 전체, 한 반, 한 학생을 고르고 학생을 차례로 넘겨 본다. */
export function SheetPicker({
  value,
  classes,
}: {
  value: string;
  classes: { id: string; name: string; students: { id: string; name: string }[] }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const students = classes.flatMap((item) => item.students);
  // 반을 골랐으면 그 반의 첫 학생부터 넘긴다.
  const first = classes.find((item) => item.id === value)?.students[0].id;
  const at = students.findIndex((student) => student.id === value);
  const next = at >= 0 ? students[at + 1] : students.find((s) => !first || s.id === first);
  const previous = students[at - 1];

  function change(id: string) {
    const params = new URLSearchParams(search);
    if (id) params.set("who", id);
    else params.delete("who");
    start(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        볼 학생
        <NativeSelect
          value={value}
          disabled={pending}
          onChange={(event) => change(event.target.value)}
          className="w-56"
        >
          <option value="">전체 ({students.length}명)</option>
          {classes.map((item) => (
            <optgroup key={item.id} label={item.name}>
              <option value={item.id}>
                {item.name} 반 전체 ({item.students.length}명)
              </option>
              {item.students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </label>
      <Button variant="outline" disabled={pending || !previous} onClick={() => change(previous.id)}>
        이전 학생
      </Button>
      <Button variant="outline" disabled={pending || !next} onClick={() => change(next!.id)}>
        {at >= 0 ? "다음 학생" : "한 명씩 보기"}
      </Button>
    </div>
  );
}
