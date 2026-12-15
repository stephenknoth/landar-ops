import { useMemo, useState } from "react";
import { useWorkspace } from "./useWorkspace";
import type { Kind } from "./types";
import { assignedDropdowns, dropdownDisplayValues } from "./dropdowns";

export function useRecordList(kind?: Kind) {
  const workspace = useWorkspace();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [dropdownFilters, setDropdownFilters] = useState<
    Record<string, string | null>
  >({});
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<string | null>("newest");
  const records = useMemo(
    () =>
      (workspace.records.data ?? []).filter(
        (record) => !kind || record.data.kind === kind,
      ),
    [workspace.records.data, kind],
  );
  const assignments = kind
    ? assignedDropdowns(workspace.dropdowns.data, kind)
    : [];
  const categoryLabels = new Map(
    records.flatMap((record) =>
      dropdownDisplayValues(record, workspace.dropdowns.data)
        .filter((field) => field.assignment.target_field)
        .map((field) => [field.value, field.label] as const),
    ),
  );
  const filterFields = assignments.filter(
    ({ dropdown, assignment }) =>
      !assignment.target_field &&
      ((dropdown.active && assignment.active) ||
        records.some(
          (record) =>
            record.dropdown_values?.[String(assignment.id)] !== undefined,
        )),
  );
  const categories = [
    ...new Set(
      records.map(({ data }) =>
        data.kind === "revenue" ? data.revenue_stream : data.category,
      ),
    ),
  ]
    .sort()
    .map((value) => ({
      value,
      label: categoryLabels.get(value) ?? value,
    }));
  const filtered = records
    .filter((record) => {
      const { data } = record;
      const date = data.kind === "asset" ? data.purchase_date : data.date;
      return (
        [
          ...Object.values(data),
          ...dropdownDisplayValues(record, workspace.dropdowns.data).map(
            (field) => field.label,
          ),
          data.kind === "expense"
            ? (workspace.paymentMethods.data?.find(
                (item) => item.id === data.payment_method_id,
              )?.name ?? "")
            : "",
        ].some((value) =>
          String(value).toLowerCase().includes(search.toLowerCase()),
        ) &&
        (!category ||
          (data.kind === "revenue" ? data.revenue_stream : data.category) ===
            category) &&
        (!method ||
          (data.kind === "expense" &&
            (method === "unassigned"
              ? data.payment_method_id == null
              : String(data.payment_method_id) === method))) &&
        Object.entries(dropdownFilters).every(
          ([assignmentId, value]) =>
            !value ||
            (value === "unassigned"
              ? record.dropdown_values?.[assignmentId] === undefined
              : String(record.dropdown_values?.[assignmentId] ?? "") === value),
        ) &&
        (!start || date >= start) &&
        (!end || date <= end)
      );
    })
    .sort((a, b) => {
      const first =
        a.data.kind === "asset" ? a.data.purchase_date : a.data.date;
      const second =
        b.data.kind === "asset" ? b.data.purchase_date : b.data.date;
      return (
        (sort === "oldest"
          ? first.localeCompare(second)
          : second.localeCompare(first)) || b.id - a.id
      );
    });
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 10)),
  );
  const clear = () => {
    setSearch("");
    setCategory(null);
    setMethod(null);
    setDropdownFilters({});
    setStart("");
    setEnd("");
    setPage(1);
  };
  return {
    ...workspace,
    recordsQuery: workspace.records,
    records,
    filtered,
    categories,
    search,
    setSearch,
    category,
    setCategory,
    method,
    dropdownFilters,
    filterFields,
    setDropdownFilter: (assignmentId: string, value: string | null) => {
      setDropdownFilters((previous) => ({
        ...previous,
        [assignmentId]: value,
      }));
      setPage(1);
    },
    setMethod,
    start,
    setStart,
    end,
    setEnd,
    sort,
    setSort,
    page: currentPage,
    setPage,
    visible: filtered.slice((currentPage - 1) * 10, currentPage * 10),
    clear,
  };
}
