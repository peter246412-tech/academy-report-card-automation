export const PAPER_SIZES = ["A4", "B5"] as const;

/** 성적표에 넣을지 고를 수 있는 항목. */
export const REPORT_ITEMS = {
  attitude: "태도 평가 (Attitude)",
  chart: "점수 막대 차트 (Achievement Rate)",
  average: "평균",
  textbooks: "교재 (Textbook)",
  comments: "과목별 코멘트",
} as const;
export type ReportItem = keyof typeof REPORT_ITEMS;
export const REPORT_ITEM_KEYS = Object.keys(REPORT_ITEMS) as ReportItem[];

export type OutputSettings = {
  schoolName: string;
  phone: string;
  address: string;
  paper: (typeof PAPER_SIZES)[number];
  show: ReportItem[];
  awardTitle: string;
  awardBody: string;
};

export const OUTPUT_IMAGES = { logo: "로고", seal: "직인" } as const;
export type OutputImageId = keyof typeof OUTPUT_IMAGES;

/** 원본 파일 기준. DB에는 base64로 늘어난 크기로 제한해 두었다. */
export const MAX_IMAGE_BYTES = 500 * 1024;
