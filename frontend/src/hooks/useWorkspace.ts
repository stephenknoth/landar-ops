import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api, refreshWorkspace } from "./api";
import type { BusinessRecord, Entry, Summary } from "./types";
import { usePaymentMethods } from "./usePaymentMethods";

export function useWorkspace(start = "", end = "") {
  const client = useQueryClient();
  const paymentMethods = usePaymentMethods();
  const records = useQuery({
    queryKey: ["records"],
    queryFn: () => api<BusinessRecord[]>("/records"),
  });
  const summary = useQuery({
    queryKey: ["summary", start, end],
    queryFn: () =>
      api<Summary>(
        `/summary?${new URLSearchParams({ ...(start && { start }), ...(end && { end }) })}`,
      ),
  });
  const save = useMutation({
    mutationFn: ({ data, record }: { data: Entry; record?: BusinessRecord }) =>
      record
        ? api<BusinessRecord>(`/records/${record.id}`, "PUT", {
            data,
            revision: record.revision,
          })
        : api<BusinessRecord>("/records", "POST", data),
    onSuccess: async () => {
      await refreshWorkspace(client);
      notifications.show({ message: "Record saved.", color: "forest" });
    },
    onError: (error) =>
      notifications.show({
        title: "Could not save",
        message: error.message,
        color: "red",
      }),
  });
  const remove = useMutation({
    mutationFn: (record: BusinessRecord) =>
      api<{ message: string }>(
        `/records/${record.id}?revision=${record.revision}`,
        "DELETE",
      ),
    onSuccess: async () => {
      await refreshWorkspace(client);
      notifications.show({ message: "Record deleted.", color: "forest" });
    },
    onError: (error) =>
      notifications.show({
        title: "Could not delete",
        message: error.message,
        color: "red",
      }),
  });
  return { records, summary, save, remove, paymentMethods };
}
