import {
  Alert,
  Box,
  Button,
  Center,
  Group,
  Pagination,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconClock,
  IconCube,
  IconDownload,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconTrendingUp,
} from "@tabler/icons-react";
import { useRecordList } from "../hooks/useRecordList";
import { exportCsv, money } from "../hooks/format";
import { StatCard } from "../components/StatCard";
import { RecordTable } from "../components/RecordTable";
import type { BusinessRecord, Kind } from "../hooks/types";

const content = {
  time: {
    title: "Time tracker",
    eyebrow: "THE WORK BEHIND THE WORK",
    description: "Every hour has a part in the bigger picture.",
    singular: "time entry",
    icon: IconClock,
  },
  expense: {
    title: "Expenses",
    eyebrow: "A CLEARER VIEW OF SPENDING",
    description: "Track what goes out. Know where things stand.",
    singular: "expense",
    icon: IconReceipt,
  },
  revenue: {
    title: "Revenue",
    eyebrow: "FROM OPPORTUNITY TO INCOME",
    description: "Keep projects, payments, and contributions in view.",
    singular: "revenue",
    icon: IconTrendingUp,
  },
  asset: {
    title: "Asset register",
    eyebrow: "THE TOOLS THAT MAKE IT HAPPEN",
    description: "A shared home for everything your business owns and uses.",
    singular: "asset",
    icon: IconCube,
  },
};

export function RecordsPage({
  kind,
  onAdd,
  onSelect,
}: {
  kind: Kind;
  onAdd: (kind: Kind) => void;
  onSelect: (record: BusinessRecord) => void;
}) {
  const state = useRecordList(kind);
  const meta = content[kind];
  const entries = state.filtered.map((record) => record.data);
  const cards =
    kind === "time"
      ? [
          {
            label: "Hours contributed",
            value: `${entries.reduce((total, entry) => total + (entry.kind === "time" ? Number(entry.hours) : 0), 0)} hrs`,
            detail: "Across the selected entries",
          },
          {
            label: "Time contribution value",
            value: money(
              entries.reduce(
                (total, entry) =>
                  total +
                  (entry.kind === "time"
                    ? Number(entry.hours) * Number(entry.hourly_rate)
                    : 0),
                0,
              ),
            ),
            detail: "Hours × internal hourly rate",
          },
          {
            label: "Compensation paid",
            value: money(
              entries.reduce(
                (total, entry) =>
                  total +
                  (entry.kind === "time" ? Number(entry.compensation_paid) : 0),
                0,
              ),
            ),
            detail: "Recorded payments to contributors",
          },
        ]
      : kind === "expense"
        ? [
            {
              label: "Total expenses",
              value: money(
                entries.reduce(
                  (total, entry) =>
                    total +
                    (entry.kind === "expense" ? Number(entry.amount) : 0),
                  0,
                ),
              ),
              detail: "All funding sources and treatments",
            },
            {
              label: "Reimbursements owed",
              value: money(
                entries.reduce(
                  (total, entry) =>
                    total +
                    (entry.kind === "expense" &&
                    entry.payment_source === "Personal" &&
                    entry.financial_treatment === "Reimbursement" &&
                    entry.reimbursement_status === "Approved"
                      ? Number(entry.amount)
                      : 0),
                  0,
                ),
              ),
              detail: "Approved personal reimbursements",
            },
            {
              label: "Awaiting review",
              value: String(
                entries.filter(
                  (entry) =>
                    entry.kind === "expense" &&
                    entry.reimbursement_status === "Pending",
                ).length,
              ),
              detail: "Expenses pending an admin decision",
            },
          ]
        : kind === "revenue"
          ? [
              {
                label: "Contract value",
                value: money(
                  entries.reduce(
                    (total, entry) =>
                      total +
                      (entry.kind === "revenue"
                        ? Number(entry.contract_value)
                        : 0),
                    0,
                  ),
                ),
                detail: "Total recorded project agreements",
              },
              {
                label: "Revenue received",
                value: money(
                  entries.reduce(
                    (total, entry) =>
                      total +
                      (entry.kind === "revenue"
                        ? Number(entry.amount_received)
                        : 0),
                    0,
                  ),
                ),
                detail: "Actual payments received",
              },
              {
                label: "Project contribution",
                value: money(
                  entries.reduce(
                    (total, entry) =>
                      total +
                      (entry.kind === "revenue"
                        ? Number(entry.amount_received) -
                          Number(entry.direct_expenses) -
                          Number(entry.member_compensation)
                        : 0),
                    0,
                  ),
                ),
                detail: "Received less direct costs and compensation",
              },
            ]
          : [
              {
                label: "Assets tracked",
                value: String(
                  entries.reduce(
                    (total, entry) =>
                      total + (entry.kind === "asset" ? entry.quantity : 0),
                    0,
                  ),
                ),
                detail: `${entries.length} asset records`,
              },
              {
                label: "Purchase value",
                value: money(
                  entries.reduce(
                    (total, entry) =>
                      total +
                      (entry.kind === "asset"
                        ? Number(entry.original_purchase_price)
                        : 0),
                    0,
                  ),
                ),
                detail: "Total original purchase prices",
              },
              {
                label: "Current market value",
                value: money(
                  entries.reduce(
                    (total, entry) =>
                      total +
                      (entry.kind === "asset"
                        ? Number(entry.current_market_value)
                        : 0),
                    0,
                  ),
                ),
                detail: "Recorded value across all assets",
              },
            ];
  return (
    <Stack gap={26}>
      <Group justify="space-between" align="flex-end">
        <Box>
          <Text size="10px" c="forest.7" lts={1.7} fw={600} mb={10}>
            {meta.eyebrow}
          </Text>
          <Title order={1} size={30} lts={-1}>
            {meta.title}
          </Title>
          <Text size="sm" c="dimmed" mt={7}>
            {meta.description}
          </Text>
        </Box>
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={() => onAdd(kind)}
        >
          Add {meta.singular}
        </Button>
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
        {cards.map((card) => (
          <StatCard key={card.label} {...card} icon={meta.icon} />
        ))}
      </SimpleGrid>
      <Paper p={0}>
        <Group p="xl" justify="space-between">
          <Group gap={10}>
            <Text fw={600}>
              All{" "}
              {kind === "time"
                ? "time entries"
                : kind === "asset"
                  ? "assets"
                  : kind === "expense"
                    ? "expenses"
                    : "revenue"}
            </Text>
            <Text c="dimmed" size="xs">
              {state.filtered.length}
            </Text>
          </Group>
          <Button
            variant="default"
            size="xs"
            leftSection={<IconDownload size={14} />}
            disabled={!state.filtered.length}
            onClick={() => exportCsv(state.filtered, `landar-${kind}`)}
          >
            Export CSV
          </Button>
        </Group>
        <Group px="xl" pb="lg" gap="sm" align="flex-end">
          <TextInput
            aria-label="Search records"
            placeholder="Search records…"
            leftSection={<IconSearch size={15} />}
            value={state.search}
            onChange={(event) => {
              state.setSearch(event.currentTarget.value);
              state.setPage(1);
            }}
            flex={1}
            miw={180}
          />
          <Select
            aria-label="Filter category"
            placeholder={kind === "revenue" ? "All streams" : "All categories"}
            data={state.categories}
            value={state.category}
            onChange={(value) => {
              state.setCategory(value);
              state.setPage(1);
            }}
            clearable
            w={170}
          />
          <TextInput
            label="From"
            type="date"
            value={state.start}
            onChange={(event) => state.setStart(event.currentTarget.value)}
            w={145}
            size="xs"
          />
          <TextInput
            label="To"
            type="date"
            value={state.end}
            min={state.start}
            onChange={(event) => state.setEnd(event.currentTarget.value)}
            w={145}
            size="xs"
          />
          <Select
            aria-label="Sort records"
            data={[
              { value: "newest", label: "Newest first" },
              { value: "oldest", label: "Oldest first" },
            ]}
            value={state.sort}
            onChange={state.setSort}
            w={140}
          />
        </Group>
        {state.recordsQuery.isPending ? (
          <Stack p="xl">
            {[1, 2, 3].map((index) => (
              <Skeleton height={50} key={index} />
            ))}
          </Stack>
        ) : state.recordsQuery.error ? (
          <Alert color="red" m="xl" title="Could not load records">
            {state.recordsQuery.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.recordsQuery.refetch()}
            >
              Retry
            </Button>
          </Alert>
        ) : state.filtered.length ? (
          <Box px="xl">
            <RecordTable
              records={state.visible}
              kind={kind}
              onSelect={onSelect}
            />
          </Box>
        ) : (
          <Center py={65}>
            <Stack align="center" gap="sm">
              <ThemeIcon size={55} radius="xl" variant="light" color="forest">
                <meta.icon size={25} stroke={1.4} />
              </ThemeIcon>
              <Text fw={500} mt="sm">
                {state.records.length
                  ? "No matching records"
                  : `Your ${meta.title.toLowerCase()} starts here`}
              </Text>
              <Text size="sm" c="dimmed" ta="center" maw={350}>
                {state.records.length
                  ? "Try a different search or clear your filters."
                  : `Add your first ${meta.singular} to bring this part of your business into focus.`}
              </Text>
              <Button
                mt="sm"
                variant="light"
                onClick={() =>
                  state.records.length ? state.clear() : onAdd(kind)
                }
              >
                {state.records.length
                  ? "Clear filters"
                  : `Add ${meta.singular}`}
              </Button>
            </Stack>
          </Center>
        )}
        <Group
          justify="space-between"
          px="xl"
          py="lg"
          style={{ borderTop: "1px solid #e2e1d7" }}
        >
          <Text size="xs" c="dimmed">
            {state.filtered.length
              ? `${(state.page - 1) * 10 + 1}–${Math.min(state.page * 10, state.filtered.length)} of ${state.filtered.length} records`
              : "No records to display"}
          </Text>
          <Pagination
            size="sm"
            total={Math.max(1, Math.ceil(state.filtered.length / 10))}
            value={state.page}
            onChange={state.setPage}
          />
        </Group>
      </Paper>
      <Text size="xs" c="dimmed">
        {kind === "asset"
          ? "Asset prices and market values are totals per row across all units."
          : "A shared workspace. All members can view and edit business records."}
        {kind === "expense" && " Admins manage reimbursement decisions."}
      </Text>
    </Stack>
  );
}
