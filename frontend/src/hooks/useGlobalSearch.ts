import { useMemo, useState } from "react";
import { useRecords } from "./useRecords";
import { usePaymentMethods } from "./usePaymentMethods";
import { useDropdowns } from "./useDropdowns";
import { useSearchableRecords } from "./useSearchableRecords";

export function useGlobalSearch() {
  const [query, setQuery] = useState("");
  const records = useRecords();
  const paymentMethods = usePaymentMethods();
  const dropdowns = useDropdowns();
  const searchable = useSearchableRecords(
    records.data,
    dropdowns.data,
    paymentMethods.data,
  );
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term
      ? searchable
          .filter(({ values }) => values.some((value) => value.includes(term)))
          .slice(0, 10)
          .map(({ record }) => record)
      : [];
  }, [searchable, query]);
  return { query, setQuery, matches, records, dropdowns };
}
