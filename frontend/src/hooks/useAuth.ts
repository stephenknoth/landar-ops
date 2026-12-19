import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import type { User, UserInput } from "./types";

export function useAuth() {
  const client = useQueryClient();
  const status = useQuery({
    queryKey: ["status"],
    queryFn: () => api<{ setup_required: boolean }>("/auth/status"),
  });
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 401) && count < 1,
    enabled: status.data !== undefined && !status.data.setup_required,
  });
  const authenticate = useMutation({
    mutationFn: (input: UserInput) =>
      api<User>(
        status.data?.setup_required ? "/auth/setup" : "/auth/login",
        "POST",
        status.data?.setup_required
          ? input
          : { email: input.email, password: input.password },
      ),
    onSuccess: async (user) => {
      client.setQueryData(["me"], user);
      await client.invalidateQueries({ queryKey: ["status"] });
    },
  });
  const logout = useMutation({
    mutationFn: () => api<{ message: string }>("/auth/logout", "POST"),
    onSuccess: () => {
      try {
        localStorage.removeItem("landar:last-user");
      } catch {
        /* No local storage. */
      }
      client.clear();
      window.location.assign("/");
    },
  });
  return { status, me, authenticate, logout };
}
