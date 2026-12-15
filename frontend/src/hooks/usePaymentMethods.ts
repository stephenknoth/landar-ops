import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { PaymentMethod } from "./types";

export function usePaymentMethods() {
  return useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => api<PaymentMethod[]>("/payment-methods"),
  });
}

export function usePaymentMethodsPage() {
  const methods = usePaymentMethods();
  const [editor, setEditor] = useState<{ method?: PaymentMethod } | null>(null);
  const [search, setSearch] = useState("");
  const filtered = (methods.data ?? []).filter((method) =>
    `${method.name} ${method.default_paid_by} ${method.payment_source}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return { methods, editor, setEditor, search, setSearch, filtered };
}
