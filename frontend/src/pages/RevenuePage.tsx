import { useState } from "react";
import {
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { QuerySection } from "../components/QuerySection";
import { RecordsPage } from "./RecordsPage";
import { TransactionsPage, SalesTotals } from "./TransactionsPage";
import { useRecords } from "../hooks/useRecords";
import { useSummary } from "../hooks/useSummary";
import {
  useEvents,
  useTransactionSources,
  useTransactions,
  sumMoney,
} from "../hooks/useTransactions";
import { money } from "../hooks/format";
import type { BusinessRecord, Kind } from "../hooks/types";

export function RevenuePage({
  onAdd,
  onSelect,
}: {
  onAdd: (kind: Kind) => void;
  onSelect: (record: BusinessRecord) => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const records = useRecords();
  const summary = useSummary(from, to);
  const transactions = useTransactions();
  const events = useEvents();
  const sources = useTransactionSources();
  const inPeriod = (date: string) =>
    (!from || date >= from) && (!to || date <= to);
  const sales = (transactions.data ?? []).filter((t) =>
    inPeriod(t.business_date),
  );
  const projects = (records.data ?? []).flatMap((r) =>
    r.data.kind === "revenue" &&
    r.data.receipt_mode !== "Transaction-backed" &&
    inPeriod(r.data.date)
      ? [r.data]
      : [],
  );
  const breakdowns = [
    {
      label: "Revenue stream",
      queries: [records, transactions],
      rows: [
        ...sales.map((t) => [t.revenue_stream || "Unclassified", t.net_sales]),
        ...projects.map((p) => [p.revenue_stream, p.amount_received]),
      ],
    },
    {
      label: "Channel",
      queries: [records, transactions],
      rows: [
        ...sales.map((t) => [t.channel, t.net_sales]),
        ...projects.map((p) => ["Project receipts", p.amount_received]),
      ],
    },
    {
      label: "Source",
      queries: [records, transactions, sources],
      rows: [
        ...sales.map((t) => [
          sources.data?.find((s) => s.id === t.source_id)?.name ?? "Unknown",
          t.net_sales,
        ]),
        ...projects.map((p) => ["Project receipts", p.amount_received]),
      ],
    },
    {
      label: "Event",
      queries: [records, transactions, events],
      rows: [
        ...sales.map((t) => [
          events.data?.find((e) => e.id === t.event_id)?.name ?? "No event",
          t.net_sales,
        ]),
        ...projects.map((p) => [
          events.data?.find((e) => e.id === p.event_id)?.name ?? "No event",
          p.amount_received,
        ]),
      ],
    },
  ];
  return (
    <Stack>
      <Title order={2}>Revenue</Title>
      <Tabs defaultValue="overview">
        <Tabs.List>
          <Tabs.Tab value="overview">Overview</Tabs.Tab>
          <Tabs.Tab value="sales">Sales</Tabs.Tab>
          <Tabs.Tab value="projects">Projects</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="overview" pt="md">
          <Stack>
            <Group grow>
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
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 3 }}>
              <Paper withBorder p="md">
                <Text c="dimmed">Combined income</Text>
                <QuerySection queries={[summary]}>
                  <Title order={3}>
                    {money(summary.data?.revenue_received ?? 0)}
                  </Title>
                </QuerySection>
              </Paper>
              <Paper withBorder p="md">
                <Text c="dimmed">Transaction net sales</Text>
                <QuerySection queries={[transactions]}>
                  <Title order={3}>{money(sumMoney(sales, "net_sales"))}</Title>
                </QuerySection>
              </Paper>
              <Paper withBorder p="md">
                <Text c="dimmed">Manual project receipts</Text>
                <QuerySection queries={[records]}>
                  <Title order={3}>
                    {money(
                      projects.reduce(
                        (s, p) =>
                          s + Math.round(Number(p.amount_received) * 100),
                        0,
                      ) / 100,
                    )}
                  </Title>
                </QuerySection>
              </Paper>
            </SimpleGrid>
            <QuerySection queries={[transactions]}>
              <SalesTotals rows={sales} />
            </QuerySection>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {breakdowns.map(({ label, rows, queries }) => {
                const totals = new Map<string, number>();
                for (const [name, value] of rows)
                  totals.set(
                    name,
                    (totals.get(name) ?? 0) + Math.round(Number(value) * 100),
                  );
                return (
                  <Paper key={label} withBorder p="md">
                    <Stack gap="xs">
                      <Title order={4}>{label}</Title>
                      <QuerySection queries={queries}>
                        {!totals.size && (
                          <Text c="dimmed">No revenue in this period.</Text>
                        )}
                        {[...totals]
                          .sort((a, b) => b[1] - a[1])
                          .map(([name, amount]) => (
                            <Group key={name} justify="space-between">
                              <Text>{name}</Text>
                              <Text fw={600}>{money(amount / 100)}</Text>
                            </Group>
                          ))}
                      </QuerySection>
                    </Stack>
                  </Paper>
                );
              })}
            </SimpleGrid>
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="sales" pt="md">
          <TransactionsPage embedded />
        </Tabs.Panel>
        <Tabs.Panel value="projects" pt="md">
          <RecordsPage kind="revenue" onAdd={onAdd} onSelect={onSelect} />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
