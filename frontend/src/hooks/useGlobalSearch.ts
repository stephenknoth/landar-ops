import { useState } from "react";
import { useWorkspace } from "./useWorkspace";

export function useGlobalSearch() {
  const [query, setQuery] = useState("");
  const { records } = useWorkspace();
  const matches = (records.data ?? [])
    .filter(
      ({ data }) =>
        query.trim() &&
        Object.values(data).some((value) =>
          String(value).toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .slice(0, 10);
  return { query, setQuery, matches, records };
}
