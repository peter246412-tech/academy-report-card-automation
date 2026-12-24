import type { TemplateOption } from "@/lib/data/textbooks";

export function TemplateOptions({ templates }: { templates: TemplateOption[] }) {
  return (
    <>
      <option value="">정하지 않음</option>
      {templates.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name} ({item.question_count}문항)
        </option>
      ))}
    </>
  );
}
