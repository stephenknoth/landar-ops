import { useState } from "react";
import { useWorkspace } from "./useWorkspace";

export function useGlobalSearch() {
  const [query, setQuery] = useState("");
  const { records, paymentMethods } = useWorkspace();
  const matches = (records.data ?? [])
    .filter(
      ({ data }) =>
        query.trim() &&
        [
          ...Object.values(data),
          data.kind === "expense"
            ? (paymentMethods.data?.find(
                (method) => method.id === data.payment_method_id,
              )?.name ?? "")
            : "",
        ].some((value) =>
          String(value).toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .slice(0, 10);
  return { query, setQuery, matches, records };
}
