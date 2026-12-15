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
    singular: "time entry",
    icon: IconClock,
  },
  expense: {
    title: "Expenses",
    singular: "expense",
    icon: IconReceipt,
  },
  revenue: {
    title: "Revenue",
    singular: "revenue",
    icon: IconTrendingUp,
  },
  asset: {
    title: "Asset register",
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
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Box>
          <Title order={1} size={24}>
            {meta.title}
          </Title>
        </Box>
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={() => onAdd(kind)}
        >
          Add {meta.singular}
        </Button>
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        {cards.map((card) => (
          <StatCard key={card.label} {...card} icon={meta.icon} />
        ))}
      </SimpleGrid>
      <Paper p={0}>
        <Group p="md" justify="space-between">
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
            disabled={
              !state.filtered.length ||
              state.dropdowns.isPending ||
              !!state.dropdowns.error ||
              (kind === "expense" &&
                (state.paymentMethods.isPending ||
                  !!state.paymentMethods.error))
            }
            onClick={() =>
              exportCsv(
                state.filtered,
                `landar-${kind}`,
                state.paymentMethods.data ?? [],
                state.dropdowns.data,
              )
            }
          >
            Export CSV
          </Button>
        </Group>
        <Group px="md" pb="lg" gap="sm" align="flex-end">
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
          {kind === "expense" && (
            <Select
              aria-label="Filter payment method"
              placeholder="All payment methods"
              clearable
              searchable
              w={190}
              value={state.method}
              onChange={(value) => {
                state.setMethod(value);
                state.setPage(1);
              }}
              data={[
                { value: "unassigned", label: "Unassigned" },
                ...(state.paymentMethods.data ?? []).map((method) => ({
                  value: String(method.id),
                  label: method.name + (method.active ? "" : " (inactive)"),
                })),
              ]}
            />
          )}
          {state.filterFields.map(({ dropdown, assignment }) => (
            <Select
              key={assignment.id}
              aria-label={`Filter ${assignment.label}`}
              placeholder={`All ${assignment.label}`}
              clearable
              searchable
              w={190}
              value={state.dropdownFilters[String(assignment.id)] ?? null}
              onChange={(value) =>
                state.setDropdownFilter(String(assignment.id), value)
              }
              data={[
                { value: "unassigned", label: "Unassigned" },
                ...dropdown.options.map((option) => ({
                  value: String(option.id),
                  label: option.label + (option.active ? "" : " (archived)"),
                })),
              ]}
            />
          ))}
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
        {kind === "expense" && state.paymentMethods.error && (
          <Alert
            color="red"
            mx="md"
            mb="sm"
            title="Payment methods unavailable"
          >
            {state.paymentMethods.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.paymentMethods.refetch()}
            >
              Retry
            </Button>
          </Alert>
        )}
        {state.dropdowns.error && (
          <Alert
            color="red"
            mx="md"
            mb="sm"
            title="Dropdown settings unavailable"
          >
            {state.dropdowns.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.dropdowns.refetch()}
            >
              Retry
            </Button>
          </Alert>
        )}
        {state.recordsQuery.isPending ? (
          <Stack p="md">
            {[1, 2, 3].map((index) => (
              <Skeleton height={50} key={index} />
            ))}
          </Stack>
        ) : state.recordsQuery.error ? (
          <Alert color="red" m="md" title="Could not load records">
            {state.recordsQuery.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.recordsQuery.refetch()}
            >
              Retry
            </Button>
          </Alert>
        ) : state.filtered.length ? (
          <Box px="md">
            <RecordTable
              records={state.visible}
              kind={kind}
              onSelect={onSelect}
              paymentMethods={state.paymentMethods.data ?? []}
              dropdowns={state.dropdowns.data}
            />
          </Box>
        ) : (
          <Center py={24}>
            <Stack align="center" gap="sm">
              <Text fw={500}>
                {state.records.length
                  ? "No matching records"
                  : "No records yet"}
              </Text>
              <Text size="sm" c="dimmed" ta="center" maw={350}>
                {state.records.length
                  ? "Try a different search or clear your filters."
                  : "Add a record to start tracking."}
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
          px="md"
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
      {kind === "asset" && (
        <Text size="xs" c="dimmed">
          Asset values are totals per row across all units.
        </Text>
      )}
    </Stack>
  );
}
