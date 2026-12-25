import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { BusinessRecord } from "./types";

export function useRecords() {
  return useQuery({
    queryKey: ["records"],
    queryFn: () => api<BusinessRecord[]>("/records"),
  });
}
