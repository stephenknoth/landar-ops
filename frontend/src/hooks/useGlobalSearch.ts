import { useState } from "react";
import { useWorkspace } from "./useWorkspace";
import { dropdownDisplayValues } from "./dropdowns";

export function useGlobalSearch() {
  const [query, setQuery] = useState("");
  const { records, paymentMethods, dropdowns } = useWorkspace();
  const matches = (records.data ?? [])
    .filter((record) => {
      const { data } = record;
      return (
        query.trim() &&
        [
          ...Object.values(data),
          ...dropdownDisplayValues(record, dropdowns.data).map(
            (field) => field.label,
          ),
          data.kind === "expense"
            ? (paymentMethods.data?.find(
                (method) => method.id === data.payment_method_id,
              )?.name ?? "")
            : "",
        ].some((value) =>
          String(value).toLowerCase().includes(query.trim().toLowerCase()),
        )
      );
    })
    .slice(0, 10);
  return { query, setQuery, matches, records, dropdowns };
}
