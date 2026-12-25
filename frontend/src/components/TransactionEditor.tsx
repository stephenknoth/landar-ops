import { useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
  SimpleGrid,
} from "@mantine/core";
import {
  useEvents,
  useStreams,
  useSalesMutation,
  financialKeys,
  emptyClassification,
  transactionInput,
} from "../hooks/useTransactions";
import type { Transaction, TransactionInput } from "../hooks/useTransactions";
import { localDate } from "../hooks/format";
import { useWorkspace } from "../hooks/useWorkspace";

export function TransactionEditor({
  transaction,
  eventId,
  onClose,
}: {
  transaction?: Transaction;
  eventId?: number;
  onClose: () => void;
}) {
  const events = useEvents();
  const streams = useStreams();
  const { records } = useWorkspace();
  const [draft, setDraft] = useState<TransactionInput>(() =>
    transaction
      ? transactionInput(transaction)
      : {
          ...emptyClassification,
          event_id: eventId ?? null,
          revenue_stream:
            events.data?.find((e) => e.id === eventId)?.revenue_stream ?? "",
          timestamp: localDate(new Date()) + "T12:00:00",
          business_date: localDate(new Date()),
          currency: "USD",
          type: "Payment",
          status: "Complete",
          channel: "In person",
          payment_methods: ["Cash"],
          description: "",
          gross_sales: "0.00",
          discounts: "0.00",
          net_sales: "0.00",
          tax: "0.00",
          tips: "0.00",
          total_collected: "0.00",
          processing_fees: "0.00",
          net_proceeds: "0.00",
        },
  );
  const imported = !!transaction && transaction.source_id !== 2;
  const save = useSalesMutation<
    TransactionInput & { revision?: number },
    Transaction
  >(
    transaction ? `/transactions/${transaction.id}` : "/transactions",
    transaction ? "PUT" : "POST",
    ["transactions", "records", "summary", "audit"],
  );
  const change = <K extends keyof TransactionInput>(
    key: K,
    value: TransactionInput[K],
  ) => setDraft((old) => ({ ...old, [key]: value }));
  const amounts = (key: (typeof financialKeys)[number], value: string) =>
    setDraft((old) => {
      const next = { ...old, [key]: value };
      const cents = (amount: string) => Math.round(Number(amount) * 100);
      const net = cents(next.gross_sales) - cents(next.discounts);
      const collected = net + cents(next.tax) + cents(next.tips);
      return {
        ...next,
        net_sales: (net / 100).toFixed(2),
        total_collected: (collected / 100).toFixed(2),
        net_proceeds: ((collected - cents(next.processing_fees)) / 100).toFixed(
          2,
        ),
      };
    });
  return (
    <Modal
      opened
      onClose={onClose}
      title={transaction ? "Transaction details" : "Record transaction"}
      size="lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const offset = -new Date(draft.timestamp).getTimezoneOffset();
          const timezone =
            (offset >= 0 ? "+" : "-") +
            String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0") +
            ":" +
            String(Math.abs(offset) % 60).padStart(2, "0");
          const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/.test(draft.timestamp)
            ? draft.timestamp
            : draft.timestamp + timezone;
          save.mutate(
            {
              ...draft,
              timestamp,
              ...(transaction ? { revision: transaction.revision } : {}),
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Stack>
          {imported && (
            <Alert>Imported amounts are updated through Square imports.</Alert>
          )}
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              type="date"
              label="Business date"
              required
              value={draft.business_date}
              disabled={imported}
              onChange={(e) => {
                const date = e.currentTarget.value;
                setDraft((old) => ({
                  ...old,
                  business_date: date,
                  timestamp: date + "T" + old.timestamp.slice(11, 19),
                }));
              }}
            />
            <TextInput
              type="time"
              step="1"
              label="Time"
              required
              disabled={imported}
              value={draft.timestamp.slice(11, 19)}
              onChange={(e) =>
                change(
                  "timestamp",
                  draft.business_date + "T" + e.currentTarget.value,
                )
              }
            />
            <TextInput
              label="Sales channel"
              required
              value={draft.channel}
              disabled={imported}
              onChange={(e) => change("channel", e.currentTarget.value)}
            />
            <Select
              label="Payment method"
              data={[
                ...new Set([
                  "Cash",
                  "Card",
                  "Square Gift Card",
                  "Other Tender",
                  "Cash App",
                  ...draft.payment_methods,
                ]),
              ]}
              value={draft.payment_methods[0]}
              disabled={imported}
              onChange={(v) => change("payment_methods", [v ?? "Cash"])}
            />
            <TextInput
              label="Description"
              value={draft.description}
              disabled={imported}
              onChange={(e) => change("description", e.currentTarget.value)}
            />
            {financialKeys.map((key) => (
              <TextInput
                key={key}
                type="number"
                min="0"
                step=".01"
                required
                label={key.replaceAll("_", " ")}
                value={draft[key]}
                disabled={
                  imported ||
                  ["net_sales", "total_collected", "net_proceeds"].includes(key)
                }
                onChange={(e) => amounts(key, e.currentTarget.value)}
              />
            ))}
            <Select
              label="Event"
              searchable
              clearable
              data={(events.data ?? []).map((e) => ({
                value: String(e.id),
                label: e.name + " · " + e.start_date,
              }))}
              value={draft.event_id === null ? null : String(draft.event_id)}
              onChange={(id) => {
                const event = events.data?.find((e) => String(e.id) === id);
                setDraft((old) => ({
                  ...old,
                  event_id: event?.id ?? null,
                  revenue_stream: event?.revenue_stream || old.revenue_stream,
                }));
              }}
            />
            <Select
              label="Revenue stream"
              searchable
              clearable
              data={streams}
              value={draft.revenue_stream || null}
              onChange={(v) => change("revenue_stream", v ?? "")}
            />
            <TextInput
              label="Partner (optional)"
              value={draft.partner}
              onChange={(e) => change("partner", e.currentTarget.value)}
            />
            <Select
              label="Project payment"
              clearable
              searchable
              data={(records.data ?? []).flatMap((r) =>
                r.data.kind === "revenue" &&
                r.data.receipt_mode === "Transaction-backed"
                  ? [
                      {
                        value: String(r.id),
                        label: r.data.project || r.data.client,
                      },
                    ]
                  : [],
              )}
              value={
                draft.project_revenue_id === null
                  ? null
                  : String(draft.project_revenue_id)
              }
              onChange={(v) =>
                change("project_revenue_id", v ? Number(v) : null)
              }
            />
          </SimpleGrid>
          <Textarea
            label="Notes"
            value={draft.notes}
            onChange={(e) => change("notes", e.currentTarget.value)}
          />
          {transaction?.square_details && (
            <Stack gap={3}>
              {Object.entries(transaction.square_details).map(
                ([key, value]) => (
                  <Text key={key} size="xs">
                    {key.replaceAll("_", " ")} · {value || "—"}
                  </Text>
                ),
              )}
            </Stack>
          )}
          {save.error && <Alert color="red">{save.error.message}</Alert>}
          <Group justify="end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Save transaction
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
