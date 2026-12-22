import { Card, PageHeader } from "./page-layout";

/** 아직 만들지 않은 화면의 자리. 해당 단계에서 실제 화면으로 바꾼다. */
export function UpcomingPage({ title, features }: { title: string; features: string[] }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <p className="text-sm text-muted-foreground">
          아직 준비 중인 화면입니다. 다음 기능이 들어갑니다.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </Card>
    </>
  );
}
