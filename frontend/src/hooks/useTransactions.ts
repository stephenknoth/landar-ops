import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, invalidateQueries } from "./api";
import { useDropdowns } from "./useDropdowns";
import { assignedDropdowns } from "./dropdowns";

export interface EventInput {
  name: string;
  start_date: string;
  end_date: string;
  location: string;
  notes: string;
  revenue_stream: string;
}
export interface BusinessEvent extends EventInput {
  id: number;
  revision: number;
  created_by: number;
  updated_by: number;
  updated_at: string;
}
export const financialKeys = [
  "gross_sales",
  "discounts",
  "net_sales",
  "tax",
  "tips",
  "total_collected",
  "processing_fees",
  "net_proceeds",
] as const;
export type Financials = Record<(typeof financialKeys)[number], string>;
export interface Classification {
  event_id: number | null;
  revenue_stream: string;
  partner: string;
  project_revenue_id: number | null;
  notes: string;
}
export interface TransactionInput extends Financials, Classification {
  timestamp: string;
  business_date: string;
  currency: "USD";
  type: "Payment";
  status: "Complete";
  channel: string;
  payment_methods: string[];
  description: string;
}
export interface SquareDetails {
  payment_id: string;
  transaction_id: string;
  location: string;
  description: string;
  deposit_id: string;
  deposit_date: string;
  deposit_details: string;
  source: string;
  card_entry_method: string;
}
export interface Transaction extends TransactionInput {
  id: number;
  source_id: number;
  external_id: string | null;
  import_id: number | null;
  revision: number;
  created_by: number;
  updated_by: number;
  updated_at: string;
  square_details: SquareDetails | null;
}
export interface ImportRow {
  row: number;
  incoming: { data: TransactionInput; details: SquareDetails };
  state: "new" | "unchanged" | "changed";
  previous: Transaction | null;
}
export interface ImportPreview {
  rows: ImportRow[];
  issues: { row: number; message: string }[];
  totals: Financials;
}
export interface ImportHistory {
  id: number;
  filename: string;
  source_id: number;
  created_by: number;
  created_at: string;
  inserted: number;
  updated: number;
  skipped: number;
}
export interface ImportRequest {
  filename: string;
  csv_text: string;
  source_id: 1;
}
export interface ImportSelection extends Classification {
  row: number;
  expected_revision: number | null;
  confirm_update: boolean;
  new_event_key: string | null;
}
export const emptyClassification: Classification = {
  event_id: null,
  revenue_stream: "",
  partner: "",
  project_revenue_id: null,
  notes: "",
};
export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: () => api<BusinessEvent[]>("/events"),
  });
}
export function useTransactions() {
  return useQuery({
    queryKey: ["transactions"],
    queryFn: () => api<Transaction[]>("/transactions"),
  });
}
export function useStreams() {
  const catalog = useDropdowns();
  return assignedDropdowns(catalog.data, "revenue")
    .filter(
      ({ dropdown, assignment }) =>
        dropdown.active &&
        assignment.active &&
        assignment.target_field === "revenue_stream",
    )
    .flatMap(({ dropdown }) =>
      dropdown.options
        .filter((o) => o.active)
        .map((o) => ({ value: o.value, label: o.label })),
    );
}
export function useSalesMutation<T, R>(
  path: string,
  method: string,
  keys: string[],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: T) => api<R>(path, method, payload),
    onSuccess: () => invalidateQueries(client, keys),
  });
}
export function useImportHistory() {
  return useQuery({
    queryKey: ["transaction-imports"],
    queryFn: () => api<ImportHistory[]>("/transaction-imports"),
  });
}
export function useTransactionSources() {
  return useQuery({
    queryKey: ["transaction-sources"],
    queryFn: () => api<{ id: number; name: string }[]>("/transaction-sources"),
  });
}
export function transactionInput(t: Transaction): TransactionInput {
  const {
    timestamp,
    business_date,
    currency,
    type,
    status,
    channel,
    payment_methods,
    description,
    gross_sales,
    discounts,
    net_sales,
    tax,
    tips,
    total_collected,
    processing_fees,
    net_proceeds,
    event_id,
    revenue_stream,
    partner,
    project_revenue_id,
    notes,
  } = t;
  return {
    timestamp,
    business_date,
    currency,
    type,
    status,
    channel,
    payment_methods,
    description,
    gross_sales,
    discounts,
    net_sales,
    tax,
    tips,
    total_collected,
    processing_fees,
    net_proceeds,
    event_id,
    revenue_stream,
    partner,
    project_revenue_id,
    notes,
  };
}
export function sumMoney(
  rows: { [K in keyof Financials]?: string }[],
  key: keyof Financials,
) {
  return (
    rows.reduce(
      (sum, row) => sum + Math.round(Number(row[key] ?? 0) * 100),
      0,
    ) / 100
  );
}
