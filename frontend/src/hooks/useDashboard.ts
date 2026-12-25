import { useTransactions, sumMoney } from "./useTransactions";
import { useState } from "react";
import { localDate } from "./format";
import { useRecords } from "./useRecords";
import { useSummary } from "./useSummary";
import { usePaymentMethods } from "./usePaymentMethods";
import { useDropdowns } from "./useDropdowns";

export function useDashboard(initialPeriod = "all") {
  const [period, setPeriod] = useState<string | null>(initialPeriod);
  const [chart, setChart] = useState("time");
  const now = new Date();
  const start =
    period === "month"
      ? localDate(new Date(now.getFullYear(), now.getMonth(), 1))
      : period === "year"
        ? `${now.getFullYear()}-01-01`
        : "";
  const end = period === "all" ? "" : localDate(now);
  const workspace = {
    records: useRecords(),
    summary: useSummary(start, end),
    paymentMethods: usePaymentMethods(),
    dropdowns: useDropdowns(),
  };
  const transactions = useTransactions();
  const sales = (transactions.data ?? []).filter(
    (t) =>
      (!start || t.business_date >= start) && (!end || t.business_date <= end),
  );
  const records = (workspace.records.data ?? []).filter(
    ({ data }) =>
      data.kind === "asset" ||
      ((!start || data.date >= start) && (!end || data.date <= end)),
  );
  const pending = records.filter(
    ({ data }) =>
      data.kind === "expense" && data.reimbursement_status === "Pending",
  );
  const activity = records
    .slice()
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 10);
  const outstandingRevenue = records.reduce(
    (total, { data }) =>
      total +
      (data.kind === "revenue"
        ? Math.max(
            0,
            Number(data.contract_value) - Number(data.amount_received),
          )
        : 0),
    0,
  );
  const unpaidCount = records.filter(
    ({ data }) => data.kind === "revenue" && data.payment_status === "Unpaid",
  ).length;
  const partialCount = records.filter(
    ({ data }) =>
      data.kind === "revenue" && data.payment_status === "Partially paid",
  ).length;
  const year = now.getFullYear();
  const months = Array.from({ length: 12 }, (_, index) => {
    const prefix = `${year}-${String(index + 1).padStart(2, "0")}`;
    const entries = records.filter(
      ({ data }) => data.kind !== "asset" && data.date.startsWith(prefix),
    );
    return {
      label: new Date(year, index, 1).toLocaleDateString("en-US", {
        month: "short",
      }),
      time: entries.reduce(
        (sum, { data }) =>
          sum + (data.kind === "time" ? Number(data.hours) : 0),
        0,
      ),
      revenue: entries.reduce(
        (sum, { data }) =>
          sum +
          (data.kind === "revenue" && data.receipt_mode !== "Transaction-backed"
            ? Number(data.amount_received)
            : 0),
        sumMoney(
          sales.filter((t) => t.business_date.startsWith(prefix)),
          "net_sales",
        ),
      ),
      expense: entries.reduce(
        (sum, { data }) =>
          sum + (data.kind === "expense" ? Number(data.amount) : 0),
        0,
      ),
    };
  });
  return {
    ...workspace,
    transactions,
    period,
    setPeriod,
    chart,
    setChart,
    months,
    year,
    pending,
    activity,
    outstandingRevenue,
    unpaidCount,
    partialCount,
  };
}
