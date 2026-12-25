import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Summary } from "./types";

export function useSummary(start = "", end = "") {
  return useQuery({
    queryKey: ["summary", start, end],
    queryFn: () =>
      api<Summary>(
        `/summary?${new URLSearchParams({ ...(start && { start }), ...(end && { end }) })}`,
      ),
  });
}
