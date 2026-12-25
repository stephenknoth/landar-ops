import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api, invalidateQueries } from "./api";
import type { AuditEntry, User, UserInput, UserUpdate } from "./types";

export function useAdmin() {
  const client = useQueryClient();
  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => api<User[]>("/admin/users"),
  });
  const audit = useQuery({
    queryKey: ["audit"],
    queryFn: () => api<AuditEntry[]>("/admin/audit"),
  });
  const save = useMutation({
    mutationFn: ({
      input,
      id,
    }: {
      input: UserInput | UserUpdate;
      id?: number;
    }) =>
      api<User>(
        id ? `/admin/users/${id}` : "/admin/users",
        id ? "PUT" : "POST",
        input,
      ),
    onSuccess: async (user) => {
      await invalidateQueries(client, [
        "users",
        "audit",
        ...(client.getQueryData<User>(["me"])?.id === user.id ? ["me"] : []),
      ]);
      notifications.show({ message: "User account updated.", color: "forest" });
    },
    onError: (error) =>
      notifications.show({
        title: "Could not update user",
        message: error.message,
        color: "red",
      }),
  });
  return { users, audit, save };
}
