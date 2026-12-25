import { useMemo, useState } from "react";
import { localDate } from "./format";
import { useRecords } from "./useRecords";
import { usePaymentMethods } from "./usePaymentMethods";
import { useDropdowns } from "./useDropdowns";
import type { Kind } from "./types";
import { assignedDropdowns } from "./dropdowns";
import { useSearchableRecords } from "./useSearchableRecords";

export function useRecordList(kind: Kind, initialPeriod = "all") {
  const workspace = {
    records: useRecords(),
    paymentMethods: usePaymentMethods(),
    dropdowns: useDropdowns(),
  };
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [dropdownFilters, setDropdownFilters] = useState<
    Record<string, string | null>
  >({});
  const [page, setPage] = useState(1);
  const [period, setPeriod] = useState(initialPeriod);
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const now = new Date();
  const start =
    period === "month"
      ? localDate(new Date(now.getFullYear(), now.getMonth(), 1))
      : period === "year"
        ? now.getFullYear() + "-01-01"
        : period === "custom"
          ? from
          : "";
  const end = period === "custom" ? to : period === "all" ? "" : localDate(now);
  const setStart = (value: string) => {
    setPeriod("custom");
    setFrom(value);
    setTo(end);
    setPage(1);
  };
  const setEnd = (value: string) => {
    setPeriod("custom");
    setFrom(start);
    setTo(value);
    setPage(1);
  };
  const [sort, setSort] = useState<string | null>("newest");
  const searchable = useSearchableRecords(
    workspace.records.data,
    workspace.dropdowns.data,
    workspace.paymentMethods.data,
  );
  const entries = useMemo(
    () => searchable.filter(({ record }) => record.data.kind === kind),
    [searchable, kind],
  );
  const records = useMemo(() => entries.map(({ record }) => record), [entries]);
  const assignments = useMemo(
    () => assignedDropdowns(workspace.dropdowns.data, kind),
    [kind, workspace.dropdowns.data],
  );
  const filterFields = useMemo(
    () =>
      assignments.filter(
        ({ dropdown, assignment }) =>
          !assignment.target_field &&
          ((dropdown.active && assignment.active) ||
            records.some(
              (record) =>
                record.dropdown_values?.[String(assignment.id)] !== undefined,
            )),
      ),
    [assignments, records],
  );
  const categories = useMemo(() => {
    const categoryLabels = new Map(
      entries.flatMap(({ fields }) =>
        fields
          .filter((field) => field.assignment.target_field)
          .map((field) => [field.value, field.label] as const),
      ),
    );
    return [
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
  }, [entries, records]);
  const sorted = useMemo(
    () =>
      entries.slice().sort(({ record: a }, { record: b }) => {
        const first =
          a.data.kind === "asset" ? a.data.purchase_date : a.data.date;
        const second =
          b.data.kind === "asset" ? b.data.purchase_date : b.data.date;
        return (
          (sort === "oldest"
            ? first.localeCompare(second)
            : second.localeCompare(first)) || b.id - a.id
        );
      }),
    [entries, sort],
  );
  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    const selectedDropdowns = Object.entries(dropdownFilters);
    return sorted
      .filter(({ record, values }) => {
        const { data } = record;
        const date = data.kind === "asset" ? data.purchase_date : data.date;
        return (
          values.some((value) => value.includes(term)) &&
          (!source ||
            (data.kind === "expense" && data.payment_source === source)) &&
          (!category ||
            (data.kind === "revenue" ? data.revenue_stream : data.category) ===
              category) &&
          (!method ||
            (data.kind === "expense" &&
              (method === "unassigned"
                ? data.payment_method_id == null
                : String(data.payment_method_id) === method))) &&
          selectedDropdowns.every(
            ([assignmentId, value]) =>
              !value ||
              (value === "unassigned"
                ? record.dropdown_values?.[assignmentId] === undefined
                : String(record.dropdown_values?.[assignmentId] ?? "") ===
                  value),
          ) &&
          (!start || date >= start) &&
          (!end || date <= end)
        );
      })
      .map(({ record }) => record);
  }, [sorted, search, source, category, method, dropdownFilters, start, end]);
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 10)),
  );
  const clear = () => {
    setSearch("");
    setCategory(null);
    setMethod(null);
    setDropdownFilters({});
    setPeriod("all");
    setSource("");
    setFrom("");
    setTo("");
    setPage(1);
  };
  return {
    paymentMethods: workspace.paymentMethods,
    dropdowns: workspace.dropdowns,
    period,
    setPeriod: (value: string) => {
      setPeriod(value);
      setPage(1);
    },
    source,
    setSource: (value: string) => {
      setSource(value);
      setPage(1);
    },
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
