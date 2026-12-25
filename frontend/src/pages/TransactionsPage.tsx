import { ErrorBoundary } from "../components/ErrorBoundary";
import { QuerySection } from "../components/QuerySection";
import { useMemo, useState } from "react";
import {
  Button,
  Group,
  Paper,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tabs,
} from "@mantine/core";
import {
  useEvents,
  useTransactions,
  useImportHistory,
  useTransactionSources,
  financialKeys,
  sumMoney,
} from "../hooks/useTransactions";
import type { Transaction } from "../hooks/useTransactions";
import { money } from "../hooks/format";
import { TransactionEditor } from "../components/TransactionEditor";
import { TransactionImport } from "../components/TransactionImport";

export function SalesTotals({ rows }: { rows: Transaction[] }) {
  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }}>
      {financialKeys.map((key) => (
        <Paper key={key} withBorder p="sm">
          <Text size="xs" tt="capitalize" c="dimmed">
            {key.replaceAll("_", " ")}
          </Text>
          <Text fw={600} size="lg">
            {money(sumMoney(rows, key))}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
}

export function TransactionsPage({
  eventId,
  embedded = false,
}: {
  eventId?: number;
  embedded?: boolean;
}) {
  const transactions = useTransactions();
  const events = useEvents();
  const sources = useTransactionSources();
  const history = useImportHistory();
  const [editor, setEditor] = useState<Transaction | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    source: "",
    channel: "",
    method: "",
    event: "",
    stream: "",
  });
  const [page, setPage] = useState(1);
  const all = useMemo(() => transactions.data ?? [], [transactions.data]);
  const rows = useMemo(
    () =>
      all.filter(
        (t) =>
          (eventId === undefined || t.event_id === eventId) &&
          (!filters.from || t.business_date >= filters.from) &&
          (!filters.to || t.business_date <= filters.to) &&
          (!filters.source || String(t.source_id) === filters.source) &&
          (!filters.channel || t.channel === filters.channel) &&
          (!filters.method || t.payment_methods.includes(filters.method)) &&
          (!filters.event ||
            (filters.event === "none"
              ? t.event_id === null
              : String(t.event_id) === filters.event)) &&
          (!filters.stream || t.revenue_stream === filters.stream),
      ),
    [all, eventId, filters],
  );
  const sorted = useMemo(
    () => rows.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [rows],
  );
  const totalPages = Math.max(1, Math.ceil(rows.length / 25));
  const currentPage = Math.min(page, totalPages);
  if (page !== currentPage) setPage(currentPage);
  const visible = sorted.slice((currentPage - 1) * 25, currentPage * 25);
  const sourceNames = useMemo(
    () => new Map(sources.data?.map((source) => [source.id, source.name])),
    [sources.data],
  );
  const eventNames = useMemo(
    () => new Map(events.data?.map((event) => [event.id, event.name])),
    [events.data],
  );
  const change = (key: keyof typeof filters, value: string | null) => {
    setFilters((old) => ({ ...old, [key]: value ?? "" }));
    setPage(1);
  };
  const exportCsv = () => {
    const columns = [
      "id",
      "business_date",
      "timestamp",
      "source_id",
      "external_id",
      "currency",
      "type",
      "status",
      "channel",
      "payment_methods",
      "description",
      "event_id",
      "revenue_stream",
      "partner",
      "project_revenue_id",
      ...financialKeys,
      "notes",
    ] as const;
    const cell = (value: unknown) => {
      const str = String(value ?? "");
      return (
        '"' +
        (/^[=+@-]/.test(str) ? "'" + str : str).replaceAll('"', '""') +
        '"'
      );
    };
    const url = URL.createObjectURL(
      new Blob(
        [
          [
            columns.join(","),
            ...rows.map((t) => columns.map((key) => cell(t[key])).join(",")),
          ].join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "transactions.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  const choices = (values: string[]) =>
    [...new Set(values.filter(Boolean))].sort();
  return (
    <Stack>
      <Group justify="space-between">
        {!embedded && <Title order={2}>Transactions</Title>}
        <Group>
          <Button variant="default" onClick={exportCsv}>
            CSV export
          </Button>
          <Button variant="light" onClick={() => setImporting(true)}>
            Import transactions
          </Button>
          <Button onClick={() => setEditor("new")}>Record transaction</Button>
        </Group>
      </Group>
      <Tabs defaultValue="register">
        <Tabs.List>
          <Tabs.Tab value="register">Sales register</Tabs.Tab>
          <Tabs.Tab value="history">Import history</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="register" pt="md">
          <QuerySection queries={[transactions]}>
            <Stack>
              <SimpleGrid cols={{ base: 2, sm: 4 }}>
                <TextInput
                  type="date"
                  label="From"
                  value={filters.from}
                  onChange={(e) => change("from", e.currentTarget.value)}
                />
                <TextInput
                  type="date"
                  label="To"
                  value={filters.to}
                  onChange={(e) => change("to", e.currentTarget.value)}
                />
                <Select
                  label="Source"
                  clearable
                  data={(sources.data ?? []).map((s) => ({
                    value: String(s.id),
                    label: s.name,
                  }))}
                  value={filters.source || null}
                  onChange={(v) => change("source", v)}
                />
                <Select
                  label="Channel"
                  clearable
                  data={choices(all.map((t) => t.channel))}
                  value={filters.channel || null}
                  onChange={(v) => change("channel", v)}
                />
                <Select
                  label="Payment method"
                  clearable
                  data={choices(all.flatMap((t) => t.payment_methods))}
                  value={filters.method || null}
                  onChange={(v) => change("method", v)}
                />
                {eventId === undefined && (
                  <Select
                    label="Event"
                    clearable
                    searchable
                    data={[
                      { value: "none", label: "No event" },
                      ...(events.data ?? []).map((e) => ({
                        value: String(e.id),
                        label: e.name + " · " + e.start_date,
                      })),
                    ]}
                    value={filters.event || null}
                    onChange={(v) => change("event", v)}
                  />
                )}
                <Select
                  label="Revenue stream"
                  clearable
                  data={choices(all.map((t) => t.revenue_stream))}
                  value={filters.stream || null}
                  onChange={(v) => change("stream", v)}
                />
              </SimpleGrid>
              <SalesTotals rows={rows} />
              <Text size="sm" c="dimmed">
                {rows.length} transactions
              </Text>
              <Table.ScrollContainer minWidth={650}>
                <Table striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Date</Table.Th>
                      <Table.Th>Description</Table.Th>
                      <Table.Th>Source</Table.Th>
                      <Table.Th>Event</Table.Th>
                      <Table.Th>Net sales</Table.Th>
                      <Table.Th>Fees</Table.Th>
                      <Table.Th>Collected</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {visible.map((t) => (
                      <Table.Tr key={t.id}>
                        <Table.Td>{t.business_date}</Table.Td>
                        <Table.Td>
                          <Button
                            variant="subtle"
                            size="compact-sm"
                            onClick={() => setEditor(t)}
                          >
                            {t.description || "Payment"}
                          </Button>
                        </Table.Td>
                        <Table.Td>{sourceNames.get(t.source_id)}</Table.Td>
                        <Table.Td>
                          {(t.event_id !== null &&
                            eventNames.get(t.event_id)) ||
                            "—"}
                        </Table.Td>
                        <Table.Td>{money(t.net_sales)}</Table.Td>
                        <Table.Td>{money(t.processing_fees)}</Table.Td>
                        <Table.Td>{money(t.total_collected)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
              {totalPages > 1 && (
                <Pagination
                  total={totalPages}
                  value={currentPage}
                  onChange={setPage}
                />
              )}
              {!rows.length && (
                <Text c="dimmed">No matching transactions.</Text>
              )}
            </Stack>
          </QuerySection>
        </Tabs.Panel>
        <Tabs.Panel value="history" pt="md">
          <Stack>
            <QuerySection queries={[history]}>
              {(history.data ?? []).map((item) => (
                <Paper key={item.id} withBorder p="md">
                  <Text fw={600}>{item.filename}</Text>
                  <Text size="sm">
                    {new Date(item.created_at).toLocaleString()} ·{" "}
                    {item.inserted} added · {item.updated} updated ·{" "}
                    {item.skipped} skipped
                  </Text>
                </Paper>
              ))}
              {!history.data?.length && <Text c="dimmed">No imports yet.</Text>}
            </QuerySection>
          </Stack>
        </Tabs.Panel>
      </Tabs>
      {editor && (
        <ErrorBoundary onClose={() => setEditor(null)}>
          <TransactionEditor
            eventId={eventId}
            transaction={editor === "new" ? undefined : editor}
            onClose={() => setEditor(null)}
          />
        </ErrorBoundary>
      )}
      {importing && (
        <ErrorBoundary onClose={() => setImporting(false)}>
          <TransactionImport onClose={() => setImporting(false)} />
        </ErrorBoundary>
      )}
    </Stack>
  );
}
