import { useState } from "react";
import { Alert, Button, MultiSelect, Paper, Stack, Text } from "@mantine/core";
import {
  useTransactions,
  useSalesMutation,
  sumMoney,
} from "../hooks/useTransactions";
import type { BusinessRecord } from "../hooks/types";
import { money } from "../hooks/format";

export function ProjectReceiptConversion({
  record,
  onClose,
  disabled,
}: {
  record: BusinessRecord;
  onClose: () => void;
  disabled: boolean;
}) {
  const transactions = useTransactions();
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const convert = useSalesMutation<
    { revision: number; payments: Record<string, number>; confirmed: boolean },
    { message: string }
  >(`/records/${record.id}/convert-receipts`, "POST", [
    "transactions",
    "records",
    "summary",
    "audit",
  ]);
  if (record.data.kind !== "revenue") return null;
  if (record.data.receipt_mode === "Transaction-backed")
    return <Text size="sm">Receipt mode: Transaction-backed</Text>;
  const available = (transactions.data ?? []).filter(
    (t) => t.project_revenue_id === null,
  );
  const selected = available.filter((t) => ids.includes(String(t.id)));
  const total = sumMoney(selected, "net_sales");
  return (
    <Paper withBorder p="sm">
      <Stack>
        <Text size="sm">Receipt mode: Manual</Text>
        {!open ? (
          <Button
            type="button"
            variant="light"
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            Convert to transaction-backed receipts
          </Button>
        ) : (
          <>
            <MultiSelect
              label="Link payments"
              searchable
              data={available.map((t) => ({
                value: String(t.id),
                label: `${t.business_date} · ${t.description || "Payment"} · ${money(t.net_sales)}`,
              }))}
              value={ids}
              onChange={setIds}
            />
            <Text>
              Recorded receipts {money(record.data.amount_received)} · Linked
              payments {money(total)} · Difference{" "}
              {money(total - Number(record.data.amount_received))}
            </Text>
            <Alert>
              Confirming replaces manual receipt tracking with the selected
              transaction payments. Save any other project edits first.
            </Alert>
            {convert.error && (
              <Alert color="red">{convert.error.message}</Alert>
            )}
            <Button
              type="button"
              loading={convert.isPending}
              disabled={disabled}
              onClick={() =>
                convert.mutate(
                  {
                    revision: record.revision,
                    payments: Object.fromEntries(
                      selected.map((t) => [t.id, t.revision]),
                    ),
                    confirmed: true,
                  },
                  { onSuccess: onClose },
                )
              }
            >
              Confirm conversion
            </Button>
            <Button
              type="button"
              variant="subtle"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </>
        )}
      </Stack>
    </Paper>
  );
}
