import {
  Accordion,
  Badge,
  Box,
  Button,
  Grid,
  Group,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import {
  IconArrowRight,
  IconClock,
  IconCube,
  IconPlus,
  IconReceipt,
  IconTrendingUp,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useMobile } from "../hooks/useMobile";
import { MobileHeader } from "../components/MobileHeader";
import { MobileOverview, PendingReviews } from "../components/MobileOverview";
import { QuerySection } from "../components/QuerySection";
import { useDashboard } from "../hooks/useDashboard";
import { money } from "../hooks/format";
import { StatCard } from "../components/StatCard";
import { MobileRecords } from "../components/MobileRecords";
import { RecordTable } from "../components/RecordTable";
import { ActivityChart } from "../components/ActivityChart";
import type { BusinessRecord, Kind, User } from "../hooks/types";

export function DashboardPage({
  user,
  onAdd,
  onSelect,
}: {
  user: User;
  onAdd: (kind: Kind) => void;
  onSelect: (record: BusinessRecord) => void;
}) {
  const phone = useMobile();
  const state = useDashboard(phone ? "month" : "all");
  const summary = state.summary.data;
  const contributions = summary && (
    <Paper p="md">
      <Group justify="space-between" mb="sm">
        <Text fw={600}>Contribution summary</Text>
        <Text size="xs" c="dimmed">
          {summary.contributions.length} contributors
        </Text>
      </Group>
      <Table.ScrollContainer minWidth={1100}>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Partner</Table.Th>
              <Table.Th>Hours</Table.Th>
              <Table.Th>Share</Table.Th>
              <Table.Th>Time value</Table.Th>
              <Table.Th>Compensation paid</Table.Th>
              <Table.Th>Personal expenses</Table.Th>
              <Table.Th>Reimbursements owed</Table.Th>
              <Table.Th>Capital contributed</Table.Th>
              <Table.Th>Revenue generated</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {summary.contributions.map((item) => (
              <Table.Tr key={item.partner}>
                <Table.Td>
                  <Text fw={500} size="sm">
                    {item.partner}
                  </Text>
                </Table.Td>
                <Table.Td>{Number(item.hours)}</Table.Td>
                <Table.Td>
                  {(Number(item.hours_percentage) * 100).toLocaleString(
                    "en-US",
                    { maximumFractionDigits: 1 },
                  )}
                  %
                </Table.Td>
                {[
                  item.time_value,
                  item.compensation_paid,
                  item.personal_expenses,
                  item.reimbursements_owed,
                  item.capital_contributions,
                  item.revenue_generated,
                ].map((value, index) => (
                  <Table.Td key={index}>{money(value)}</Table.Td>
                ))}
              </Table.Tr>
            ))}
            {!!summary.contributions.length && (
              <Table.Tr bg="gray.1">
                <Table.Td>
                  <Text size="sm" fw={600}>
                    Combined
                  </Text>
                </Table.Td>
                <Table.Td>{Number(summary.total_hours)}</Table.Td>
                <Table.Td>
                  {Number(summary.total_hours) ? "100%" : "0%"}
                </Table.Td>
                {(
                  [
                    "time_value",
                    "compensation_paid",
                    "personal_expenses",
                    "reimbursements_owed",
                    "capital_contributions",
                    "revenue_generated",
                  ] as const
                ).map((key) => (
                  <Table.Td key={key}>
                    <Text size="sm" fw={600}>
                      {money(
                        summary.contributions.reduce(
                          (total, item) => total + Number(item[key]),
                          0,
                        ),
                      )}
                    </Text>
                  </Table.Td>
                ))}
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {!summary.contributions.length && (
        <Text c="dimmed" size="sm" py="md">
          No contributions in this period.
        </Text>
      )}
    </Paper>
  );
  return (
    <Stack gap="md">
      {phone ? (
        <Box>
          <MobileHeader
            title="Overview"
            period={state.period}
            onPeriod={state.setPeriod}
          />
          <QuerySection queries={[state.summary]}>
            {summary && (
              <MobileOverview summary={summary} period={state.period} />
            )}
          </QuerySection>
          <QuerySection queries={[state.records]}>
            <PendingReviews pending={state.pending} onSelect={onSelect} />
          </QuerySection>
        </Box>
      ) : (
        <>
          <Group justify="space-between" align="center">
            <Title order={1} size={24}>
              Overview
            </Title>
            <Group gap="sm">
              <Select
                aria-label="Dashboard period"
                size="sm"
                w={140}
                value={state.period}
                onChange={state.setPeriod}
                allowDeselect={false}
                data={[
                  { value: "all", label: "All time" },
                  { value: "month", label: "This month" },
                  { value: "year", label: "This year" },
                ]}
              />
              <Button
                leftSection={<IconPlus size={16} />}
                onClick={() => onAdd("expense")}
              >
                Add expense
              </Button>
            </Group>
          </Group>
          <QuerySection queries={[state.summary]}>
            {summary && (
              <SimpleGrid cols={{ base: 2, lg: 4 }} spacing="md">
                <StatCard
                  label="Revenue received"
                  value={money(summary.revenue_received)}
                  detail={`${money(summary.project_contribution)} project contribution · ${money(summary.transaction_processing_fees ?? 0)} processing fees`}
                  icon={IconTrendingUp}
                />
                <StatCard
                  label="Total expenses"
                  value={money(summary.expenses)}
                  detail={`${money(summary.reimbursements_owed)} reimbursements owed`}
                  icon={IconReceipt}
                  color="ember"
                />
                <StatCard
                  label="Time contributed"
                  value={`${Number(summary.total_hours)} hrs`}
                  detail={`${money(summary.time_value)} contribution value`}
                  icon={IconClock}
                />
                <StatCard
                  label="Asset value"
                  value={money(summary.asset_value)}
                  detail={`${summary.asset_count} units · current holdings, all dates`}
                  icon={IconCube}
                  color="stone"
                />
              </SimpleGrid>
            )}
          </QuerySection>
        </>
      )}
      <QuerySection queries={[state.summary]}>
        {phone ? (
          <Accordion variant="contained">
            <Accordion.Item value="summary">
              <Accordion.Control>Contribution details</Accordion.Control>
              <Accordion.Panel>{contributions}</Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        ) : (
          contributions
        )}
      </QuerySection>
      <Grid gutter="md">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper p="md">
            <Group justify="space-between" mb="sm">
              <Text fw={600}>Recent records</Text>
              <Text size="xs" c="dimmed">
                Last {state.activity.length} updated
              </Text>
            </Group>
            <QuerySection queries={[state.records]}>
              {state.activity.length ? (
                phone ? (
                  <MobileRecords
                    records={state.activity}
                    dropdowns={state.dropdowns.data}
                    onSelect={onSelect}
                  />
                ) : (
                  <RecordTable
                    records={state.activity}
                    onSelect={onSelect}
                    paymentMethods={state.paymentMethods.data ?? []}
                    dropdowns={state.dropdowns.data}
                  />
                )
              ) : (
                <Text c="dimmed" size="sm" py="md">
                  No records in this period.
                </Text>
              )}
            </QuerySection>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack gap="md">
            {!phone && (
              <Paper p="md">
                <Group justify="space-between" mb="sm">
                  <Text fw={600}>Pending reimbursements</Text>
                  {state.records.isSuccess && (
                    <Badge
                      variant="light"
                      color={state.pending.length ? "ember" : "gray"}
                    >
                      {state.pending.length}
                    </Badge>
                  )}
                </Group>
                <QuerySection queries={[state.records]}>
                  {state.pending.length ? (
                    <Stack gap="xs">
                      {state.pending.slice(0, 5).map((record) => (
                        <Button
                          key={record.id}
                          justify="space-between"
                          variant="light"
                          color="ember"
                          rightSection={<IconArrowRight size={14} />}
                          onClick={() => onSelect(record)}
                        >
                          {record.data.kind === "expense"
                            ? `${record.data.vendor} · ${money(record.data.amount)}`
                            : ""}
                        </Button>
                      ))}
                      <Text size="xs" c="dimmed">
                        {user.role === "admin"
                          ? "Select an expense to review."
                          : "Administrator approval required."}
                      </Text>
                    </Stack>
                  ) : (
                    <Text size="sm" c="dimmed">
                      No pending reimbursements.
                    </Text>
                  )}
                </QuerySection>
                <Button
                  mt="sm"
                  variant="subtle"
                  size="xs"
                  component={Link}
                  to="/expenses"
                  rightSection={<IconArrowRight size={13} />}
                >
                  View expenses
                </Button>
              </Paper>
            )}
            <Paper p="md">
              <Group justify="space-between" mb="sm">
                <Text fw={600}>Outstanding revenue</Text>
                <Button
                  component={Link}
                  to="/revenue"
                  variant="subtle"
                  size="xs"
                >
                  View revenue
                </Button>
              </Group>
              <QuerySection queries={[state.records]}>
                <Text fw={600} size="24px">
                  {money(state.outstandingRevenue)}
                </Text>
                <Text size="xs" c="dimmed" mb="sm">
                  Contract value less payments received
                </Text>
                <Group justify="space-between">
                  <Text size="sm">Unpaid entries</Text>
                  <Text size="sm" fw={500}>
                    {state.unpaidCount}
                  </Text>
                </Group>
                <Group justify="space-between" mt={6}>
                  <Text size="sm">Partially paid entries</Text>
                  <Text size="sm" fw={500}>
                    {state.partialCount}
                  </Text>
                </Group>
              </QuerySection>
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
      <Paper p={0}>
        <Accordion variant="default">
          <Accordion.Item value="monthly-activity">
            <Accordion.Control>
              Monthly activity · {state.year}
            </Accordion.Control>
            <Accordion.Panel>
              <Group justify="space-between" mb="sm">
                <SegmentedControl
                  size="xs"
                  value={state.chart}
                  onChange={state.setChart}
                  data={[
                    { value: "time", label: "Time" },
                    { value: "cash", label: "Cash flow" },
                  ]}
                />
                <Button
                  variant="subtle"
                  size="xs"
                  component={Link}
                  to={state.chart === "time" ? "/time" : "/revenue"}
                >
                  View {state.chart === "time" ? "time entries" : "revenue"}
                </Button>
              </Group>
              <Box maw={900}>
                <QuerySection queries={[state.records, state.transactions]}>
                  <ActivityChart months={state.months} mode={state.chart} />
                </QuerySection>
              </Box>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Paper>
    </Stack>
  );
}
