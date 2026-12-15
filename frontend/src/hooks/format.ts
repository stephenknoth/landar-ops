import type { BusinessRecord, DropdownCatalog, PaymentMethod } from "./types";
import { assignedDropdowns, dropdownDisplayValues } from "./dropdowns";

export function money(value: string | number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export function dateLabel(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function recordTitle(
  record: BusinessRecord,
  dropdowns?: DropdownCatalog,
): string {
  const data = record.data;
  switch (data.kind) {
    case "time":
      return (
        data.description ||
        dropdownDisplayValues(record, dropdowns).find(
          (field) => field.assignment.target_field === "category",
        )?.label ||
        data.category
      );
    case "expense":
      return data.vendor;
    case "revenue":
      return data.project || data.client;
    case "asset":
      return data.asset;
  }
}

export function recordValue(record: BusinessRecord): string {
  const data = record.data;
  switch (data.kind) {
    case "time":
      return `${Number(data.hours)} hrs`;
    case "expense":
      return money(data.amount);
    case "revenue":
      return money(data.amount_received);
    case "asset":
      return money(data.current_market_value);
  }
}

export function exportCsv(
  records: BusinessRecord[],
  filename: string,
  paymentMethods: PaymentMethod[] = [],
  dropdowns?: DropdownCatalog,
): void {
  if (!records.length) return;
  const exported = records.map((record) => {
    const { data } = record;
    const selections = dropdownDisplayValues(record, dropdowns);
    return {
      ...data,
      ...Object.fromEntries(
        assignedDropdowns(dropdowns, data.kind)
          .filter(
            ({ dropdown, assignment }) =>
              (dropdown.active && assignment.active) ||
              selections.some((field) => field.assignment.id === assignment.id),
          )
          .map(({ assignment }) => [
            `dropdown_${assignment.target_field ?? assignment.field_key}`,
            selections.find((field) => field.assignment.id === assignment.id)
              ?.label ?? "",
          ]),
      ),
      ...(data.kind === "expense"
        ? {
            payment_method: data.payment_method_id
              ? (paymentMethods.find(
                  (method) => method.id === data.payment_method_id,
                )?.name ?? `Method #${data.payment_method_id}`)
              : "",
          }
        : {}),
      ...(data.kind === "time"
        ? {
            time_contribution_value: (
              Number(data.hours) * Number(data.hourly_rate)
            ).toFixed(2),
          }
        : {}),
      ...(data.kind === "revenue"
        ? {
            project_contribution: (
              Number(data.amount_received) -
              Number(data.direct_expenses) -
              Number(data.member_compensation)
            ).toFixed(2),
          }
        : {}),
    };
  });
  const keys = [...new Set(exported.flatMap((data) => Object.keys(data)))];
  const rows: unknown[][] = [
    keys,
    ...exported.map((data) =>
      keys.map(
        (key) =>
          Object.entries(data).find(([field]) => field === key)?.[1] ?? "",
      ),
    ),
  ];
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
