import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api, invalidateQueries } from "./api";
import type { BusinessRecord, Entry } from "./types";

export function useRecordMutations() {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: ({
      data,
      record,
      dropdownValues,
      dropdownRevision,
      receipt,
    }: {
      data: Entry;
      record?: BusinessRecord;
      dropdownValues?: Record<string, number | null>;
      dropdownRevision?: number;
      receipt?: string;
    }) => {
      const payload = {
        data,
        dropdown_values: dropdownValues,
        dropdown_revision: dropdownRevision,
        receipt_jpeg: receipt,
      };
      return record
        ? api<BusinessRecord>(`/records/${record.id}`, "PUT", {
            ...payload,
            revision: record.revision,
          })
        : api<BusinessRecord>(
            "/records",
            "POST",
            dropdownValues !== undefined ||
              dropdownRevision !== undefined ||
              receipt !== undefined
              ? payload
              : data,
          );
    },
    onSuccess: async () => {
      await invalidateQueries(client, ["records", "summary", "audit"]);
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
      await invalidateQueries(client, ["records", "summary", "audit"]);
      notifications.show({ message: "Record deleted.", color: "forest" });
    },
    onError: (error) =>
      notifications.show({
        title: "Could not delete",
        message: error.message,
        color: "red",
      }),
  });
  return { save, remove };
}
