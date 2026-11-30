export type PaperSize =
  | "a4_4up"
  | "a4_6up"
  | "a4_single"
  | "thermal_80mm"
  | "thermal_58mm";

export interface PrintablePhysicalReceiptData {
  kind: "physical";
  code: string;
  organizationName: string;
  fundName: string;
  currency?: string;
  issuedAt: number;
  label?: string;
  footerNote?: string;
}

export interface PrintableRecordedReceiptData {
  kind: "recorded";
  code?: string;
  entryHash: string;
  sequenceNumber: number;
  organizationName: string;
  fundName: string;
  currency: string;
  amount: number;
  direction: string;
  memo: string;
  timestamp: number;
  signerName?: string;
  isReversed?: boolean;
  footerNote?: string;
}

export type PrintableReceiptItem =
  | PrintablePhysicalReceiptData
  | PrintableRecordedReceiptData;
