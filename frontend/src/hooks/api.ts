import type { QueryClient } from "@tanstack/react-query";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

interface ValidationDetail {
  loc: (string | number)[];
  msg: string;
}
interface ErrorBody {
  detail?: string | ValidationDetail[];
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const error = (await response
      .json()
      .catch((): ErrorBody => ({}))) as ErrorBody;
    const detail = Array.isArray(error.detail)
      ? error.detail
          .map((item) => `${item.loc.slice(1).join(" · ")}: ${item.msg}`)
          .join("; ")
      : error.detail;
    throw new ApiError(
      response.status,
      detail || "Something went wrong. Please try again.",
    );
  }
  return response.json() as Promise<T>;
}

export async function refreshWorkspace(client: QueryClient): Promise<void> {
  await Promise.all(
    [
      "records",
      "events",
      "transactions",
      "transaction-imports",
      "summary",
      "users",
      "audit",
      "me",
      "payment-methods",
      "dropdowns",
    ].map((key) => client.invalidateQueries({ queryKey: [key] })),
  );
}
