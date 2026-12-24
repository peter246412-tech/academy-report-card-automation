import { SUBJECT_LABELS, SUBJECTS, type Subject } from "@/lib/config/report";

export function SubjectCheckboxes({
  value,
  onChange,
}: {
  value: Subject[];
  onChange: (subjects: Subject[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">평가 과목</legend>
      {SUBJECTS.map((subject) => (
        <label
          key={subject}
          className="flex h-11 cursor-pointer items-center gap-2.5 text-sm md:h-10"
        >
          <input
            type="checkbox"
            checked={value.includes(subject)}
            onChange={(event) =>
              onChange(
                SUBJECTS.filter((item) =>
                  item === subject ? event.target.checked : value.includes(item),
                ),
              )
            }
            className="size-5 shrink-0 accent-primary"
          />
          {SUBJECT_LABELS[subject]}
        </label>
      ))}
    </fieldset>
  );
}
