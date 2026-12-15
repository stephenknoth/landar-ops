import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api } from "./api";

export function useAccount(onClose: () => void) {
  const client = useQueryClient();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api<{ message: string }>("/auth/password", "POST", {
        current_password: current,
        new_password: password,
      }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["me"] });
      notifications.show({ message: result.message, color: "forest" });
      onClose();
    },
  });
  return { current, setCurrent, password, setPassword, save };
}
