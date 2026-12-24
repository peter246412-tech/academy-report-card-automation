"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { NativeSelect } from "@/components/ui/native-select";

/** 반 전체나 한 학생을 고른다. */
export function StudentPicker({
  value,
  students,
}: {
  value: string;
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();

  function change(id: string) {
    const params = new URLSearchParams(search);
    if (id) params.set("student", id);
    else params.delete("student");
    start(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  }

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      인쇄할 학생
      <NativeSelect
        value={value}
        disabled={pending}
        onChange={(event) => change(event.target.value)}
        className="w-48"
      >
        <option value="">반 전체 ({students.length}명)</option>
        {students.map((student) => (
          <option key={student.id} value={student.id}>
            {student.name}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
