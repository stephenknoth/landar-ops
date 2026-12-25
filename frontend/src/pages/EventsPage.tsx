import { ErrorBoundary } from "../components/ErrorBoundary";
import { QuerySection } from "../components/QuerySection";
import { useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import {
  useEvents,
  useTransactions,
  useStreams,
  useSalesMutation,
  sumMoney,
} from "../hooks/useTransactions";
import type { BusinessEvent, EventInput } from "../hooks/useTransactions";
import { useRecords } from "../hooks/useRecords";
import { localDate, money } from "../hooks/format";
import { TransactionsPage } from "./TransactionsPage";
import type { BusinessRecord } from "../hooks/types";

function EventEditor({
  event,
  onClose,
}: {
  event?: BusinessEvent;
  onClose: () => void;
}) {
  const streams = useStreams();
  const today = localDate(new Date());
  const [draft, setDraft] = useState<EventInput>(() =>
    event
      ? {
          name: event.name,
          start_date: event.start_date,
          end_date: event.end_date,
          location: event.location,
          notes: event.notes,
          revenue_stream: event.revenue_stream,
        }
      : {
          name: "",
          start_date: today,
          end_date: today,
          location: "",
          notes: "",
          revenue_stream: "",
        },
  );
  const save = useSalesMutation<
    EventInput & { revision?: number },
    BusinessEvent
  >(event ? `/events/${event.id}` : "/events", event ? "PUT" : "POST", [
    "events",
    "audit",
  ]);
  const remove = useSalesMutation<undefined, { message: string }>(
    `/events/${event?.id}?revision=${event?.revision}`,
    "DELETE",
    ["events", "audit"],
  );
  const [deleting, setDeleting] = useState(false);
  return (
    <Modal
      opened
      onClose={onClose}
      title={event ? "Edit event" : "Create event"}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(
            { ...draft, ...(event ? { revision: event.revision } : {}) },
            { onSuccess: onClose },
          );
        }}
      >
        <Stack>
          {(["name", "start_date", "end_date", "location"] as const).map(
            (key) => (
              <TextInput
                key={key}
                label={key.replaceAll("_", " ")}
                type={key.endsWith("date") ? "date" : "text"}
                required={key !== "location"}
                value={draft[key]}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  setDraft((old) => ({ ...old, [key]: value }));
                }}
              />
            ),
          )}
          <Select
            label="Default revenue stream"
            clearable
            searchable
            data={streams}
            value={draft.revenue_stream || null}
            onChange={(value) =>
              setDraft((old) => ({ ...old, revenue_stream: value ?? "" }))
            }
          />
          <Textarea
            label="Notes"
            value={draft.notes}
            onChange={(e) => {
              const notes = e.currentTarget.value;
              setDraft((old) => ({ ...old, notes }));
            }}
          />
          {(save.error || remove.error) && (
            <Alert color="red">
              {save.error?.message ?? remove.error?.message}
            </Alert>
          )}
          <Group justify="space-between">
            {event && (
              <Button
                color="red"
                variant="light"
                loading={remove.isPending}
                onClick={() =>
                  deleting
                    ? remove.mutate(undefined, { onSuccess: onClose })
                    : setDeleting(true)
                }
              >
                {deleting ? "Confirm delete" : "Delete event"}
              </Button>
            )}
            <Button type="submit" loading={save.isPending}>
              Save event
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function EventsPage({
  onSelect,
}: {
  onSelect: (record: BusinessRecord) => void;
}) {
  const events = useEvents();
  const transactions = useTransactions();
  const records = useRecords();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [editor, setEditor] = useState<BusinessEvent | "new" | null>(null);
  const event = events.data?.find((e) => e.id === selected);
  const linked = (records.data ?? []).filter(
    (r) =>
      r.data.kind !== "asset" &&
      r.data.event_id === selected &&
      selected !== null,
  );
  const sales = (transactions.data ?? []).filter(
    (t) => t.event_id === selected,
  );
  const metrics = event
    ? [
        { label: "Net sales", value: money(sumMoney(sales, "net_sales")) },
        {
          label: "Payments collected",
          value: money(sumMoney(sales, "total_collected")),
        },
        {
          label: "Processing fees",
          value: money(sumMoney(sales, "processing_fees")),
        },
        {
          label: "Expenses",
          value: money(
            linked.reduce(
              (sum, r) =>
                sum + (r.data.kind === "expense" ? Number(r.data.amount) : 0),
              0,
            ),
          ),
        },
        {
          label: "Hours worked",
          value: linked
            .reduce(
              (sum, r) =>
                sum + (r.data.kind === "time" ? Number(r.data.hours) : 0),
              0,
            )
            .toFixed(2),
        },
        {
          label: "Compensation paid",
          value: money(
            linked.reduce(
              (sum, r) =>
                sum +
                (r.data.kind === "time" ? Number(r.data.compensation_paid) : 0),
              0,
            ),
          ),
        },
        {
          label: "Project revenue",
          value: money(
            linked.reduce(
              (sum, r) =>
                sum +
                (r.data.kind === "revenue"
                  ? Number(r.data.amount_received)
                  : 0),
              0,
            ),
          ),
        },
      ]
    : [];
  return (
    <Stack>
      <QuerySection queries={[events]}>{null}</QuerySection>
      {event ? (
        <>
          <Group justify="space-between">
            <Button variant="subtle" onClick={() => setSelected(null)}>
              Back to events
            </Button>
            <Button onClick={() => setEditor(event)}>Edit event</Button>
          </Group>
          <Title order={2}>{event.name}</Title>
          <Text>
            {event.start_date} – {event.end_date} · {event.location}
          </Text>
          <Text>{event.notes}</Text>
          <QuerySection queries={[records, transactions]}>
            <SimpleGrid cols={{ base: 2, sm: 4 }}>
              {metrics.map((m) => (
                <Paper key={m.label} withBorder p="md">
                  <Text c="dimmed" size="sm">
                    {m.label}
                  </Text>
                  <Text fw={600}>{m.value}</Text>
                </Paper>
              ))}
            </SimpleGrid>
          </QuerySection>
          <Title order={4}>Associated records</Title>
          <QuerySection queries={[records]}>
            {linked.map((r) => (
              <Button key={r.id} variant="light" onClick={() => onSelect(r)}>
                {r.data.kind} ·{" "}
                {r.data.kind !== "asset"
                  ? r.data.date + " · " + r.data.project
                  : ""}
              </Button>
            ))}
          </QuerySection>
          <TransactionsPage key={event.id} eventId={event.id} embedded />
        </>
      ) : (
        <>
          <Group justify="space-between">
            <Title order={2}>Events</Title>
            <Button onClick={() => setEditor("new")}>Create event</Button>
          </Group>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput
              label="Search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
            <TextInput
              type="date"
              label="From"
              value={from}
              onChange={(e) => setFrom(e.currentTarget.value)}
            />
            <TextInput
              type="date"
              label="To"
              value={to}
              onChange={(e) => setTo(e.currentTarget.value)}
            />
          </SimpleGrid>
          {(events.data ?? [])
            .filter(
              (e) =>
                (!from || e.end_date >= from) &&
                (!to || e.start_date <= to) &&
                [e.name, e.location, e.notes]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            )
            .sort((a, b) => b.start_date.localeCompare(a.start_date))
            .map((e) => (
              <Paper key={e.id} withBorder p="md">
                <Group justify="space-between">
                  <Stack gap={2}>
                    <Button
                      variant="subtle"
                      size="compact-md"
                      onClick={() => setSelected(e.id)}
                    >
                      {e.name}
                    </Button>
                    <Text size="sm">
                      {e.start_date} – {e.end_date} · {e.location}
                    </Text>
                  </Stack>
                  <QuerySection queries={[transactions]}>
                    <Text fw={600}>
                      {money(
                        sumMoney(
                          (transactions.data ?? []).filter(
                            (t) => t.event_id === e.id,
                          ),
                          "net_sales",
                        ),
                      )}
                    </Text>
                  </QuerySection>
                </Group>
              </Paper>
            ))}
          {events.data?.length === 0 && <Text c="dimmed">No events yet.</Text>}
        </>
      )}
      {editor && (
        <ErrorBoundary onClose={() => setEditor(null)}>
          <EventEditor
            event={editor === "new" ? undefined : editor}
            onClose={() => setEditor(null)}
          />
        </ErrorBoundary>
      )}
    </Stack>
  );
}
