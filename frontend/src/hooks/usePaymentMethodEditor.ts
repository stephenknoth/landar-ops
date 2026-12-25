import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { api, invalidateQueries } from "./api";
import type { PaymentMethod, PaymentMethodInput } from "./types";

export function usePaymentMethodEditor(
  method: PaymentMethod | undefined,
  onClose: () => void,
) {
  const client = useQueryClient();
  const [name, setName] = useState(method?.name ?? "");
  const [payer, setPayer] = useState(method?.default_paid_by ?? "");
  const [source, setSource] = useState<PaymentMethodInput["payment_source"]>(
    method?.payment_source ?? "Business",
  );
  const [active, setActive] = useState(method?.active ?? true);
  const save = useMutation({
    mutationFn: () =>
      api<PaymentMethod>(
        method
          ? `/admin/payment-methods/${method.id}`
          : "/admin/payment-methods",
        method ? "PUT" : "POST",
        {
          name,
          default_paid_by: payer,
          payment_source: source,
          active,
          ...(method ? { revision: method.revision } : {}),
        },
      ),
    onSuccess: async () => {
      await invalidateQueries(client, ["payment-methods", "audit"]);
      notifications.show({ message: "Payment method saved.", color: "forest" });
      onClose();
    },
  });
  return {
    name,
    setName,
    payer,
    setPayer,
    source,
    setSource,
    active,
    setActive,
    save,
  };
}
