import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Center,
  Grid,
  Group,
  Paper,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconArrowRight,
  IconArrowUpRight,
  IconCheck,
  IconClock,
  IconCube,
  IconPlus,
  IconReceipt,
  IconTrendingUp,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useDashboard } from "../hooks/useDashboard";
import { money } from "../hooks/format";
import { StatCard } from "../components/StatCard";
import { RecordTable } from "../components/RecordTable";
import { ActivityChart } from "../components/ActivityChart";
import { brand } from "../theme";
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
  const state = useDashboard();
  const summary = state.summary.data;
  if (state.summary.isPending)
    return (
      <Stack gap="xl">
        <Skeleton height={80} />
        <SimpleGrid cols={{ base: 1, sm: 4 }}>
          {[1, 2, 3, 4].map((key) => (
            <Skeleton height={160} key={key} />
          ))}
        </SimpleGrid>
        <Skeleton height={350} />
      </Stack>
    );
  if (state.summary.error || !summary)
    return (
      <Alert color="red" title="The overview could not be loaded">
        {state.summary.error?.message}
        <Button variant="subtle" onClick={() => void state.summary.refetch()}>
          Retry
        </Button>
      </Alert>
    );
  return (
    <Stack gap={26}>
      <Group justify="space-between" align="flex-end">
        <Box>
          <Group gap={7} mb={9}>
            <Box w={6} h={6} bg="forest.5" style={{ borderRadius: "50%" }} />
            <Text size="10px" c="dimmed" lts={1.6} fw={600}>
              LÁNDAR / BUSINESS OPERATIONS
            </Text>
          </Group>
          <Title order={1} size={31} lts={-1}>
            Your business, in the clear.
          </Title>
          <Text c="dimmed" size="sm" mt={8}>
            Welcome back, {user.name.split(" ")[0]}. A shared view of the work
            that gets you outside.
          </Text>
        </Box>
        <Group gap={10}>
          <Select
            aria-label="Dashboard period"
            size="sm"
            w={145}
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
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} spacing="lg">
        <StatCard
          label="Revenue received"
          value={money(summary.revenue_received)}
          detail={`${money(summary.project_contribution)} project contribution`}
          icon={IconTrendingUp}
          color="forest"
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
          detail={`${summary.asset_count} assets · current holdings, all dates`}
          icon={IconCube}
          color="stone"
        />
      </SimpleGrid>
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper h="100%" p={24}>
            <Group justify="space-between" mb={24}>
              <Box>
                <Text fw={600}>Activity at a glance</Text>
                <Text size="xs" c="dimmed" mt={5}>
                  Time and money, across the seasons. · {state.year}
                </Text>
              </Box>
              <SegmentedControl
                size="xs"
                value={state.chart}
                onChange={state.setChart}
                data={[
                  { value: "time", label: "Time" },
                  { value: "cash", label: "Cash flow" },
                ]}
              />
            </Group>
            <ActivityChart months={state.months} mode={state.chart} />
            <Group justify="space-between" mt={10}>
              <Text c="dimmed" size="xs">
                {state.chart === "time"
                  ? "Every hour is part of the story."
                  : "Recorded payments and expenses by month."}
              </Text>
              <Text
                size="xs"
                c="forest.7"
                component={Link}
                to={state.chart === "time" ? "/time" : "/revenue"}
                style={{ textDecoration: "none" }}
              >
                Explore {state.chart === "time" ? "time" : "revenue"}{" "}
                <IconArrowUpRight size={12} />
              </Text>
            </Group>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Paper h="100%" p={24}>
            <Group justify="space-between">
              <Text fw={600}>The people behind it</Text>
              <Badge variant="light" color="gray" size="sm" tt="none">
                {summary.contributions.length} contributors
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt={5} mb={26}>
              Time contributions, shared fairly.
            </Text>
            {summary.contributions.length ? (
              <Stack gap={23}>
                {summary.contributions.map((item, index) => (
                  <Box key={item.partner}>
                    <Group justify="space-between" mb={9}>
                      <Group gap={10}>
                        <Avatar
                          color={index % 2 ? "ember" : "forest"}
                          radius="xl"
                          size={32}
                        >
                          {item.partner.slice(0, 1)}
                        </Avatar>
                        <Text size="sm" fw={500}>
                          {item.partner}
                        </Text>
                      </Group>
                      <Text size="sm" fw={500}>
                        {Number(item.hours)}{" "}
                        <Text span size="xs" c="dimmed">
                          hrs
                        </Text>
                      </Text>
                    </Group>
                    <Progress
                      value={Number(item.hours_percentage) * 100}
                      color={index % 2 ? "#c7a17e" : "#718854"}
                      size={5}
                      radius="xl"
                    />
                    <Group justify="space-between" mt={7}>
                      <Text size="10px" c="dimmed">
                        {Math.round(Number(item.hours_percentage) * 100)}% of
                        total hours
                      </Text>
                      <Text size="10px" c="dimmed">
                        {money(item.time_value)} value
                      </Text>
                    </Group>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Text c="dimmed" size="sm">
                Contributors will appear after your first entry.
              </Text>
            )}
            <Box mt={25} pt={17} style={{ borderTop: "1px solid #e2e1d7" }}>
              <Group justify="space-between">
                <Text size="xs" c="dimmed">
                  Together, so far
                </Text>
                <Text size="sm" fw={600}>
                  {Number(summary.total_hours)} hours
                </Text>
              </Group>
            </Box>
          </Paper>
        </Grid.Col>
      </Grid>
      <Paper p={0}>
        <Group justify="space-between" px="xl" pt="xl" pb="md">
          <Box>
            <Text fw={600}>Contribution summary</Text>
            <Text size="xs" c="dimmed" mt={5}>
              A complete picture of what everyone brings to the table.
            </Text>
          </Box>
          <Badge variant="light" color="forest" tt="none" fw={500}>
            Shared perspective
          </Badge>
        </Group>
        <Box px="xl" pb="lg">
          <Table.ScrollContainer minWidth={970}>
            <Table verticalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Partner</Table.Th>
                  <Table.Th>Time value</Table.Th>
                  <Table.Th>Compensation</Table.Th>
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
                    {[
                      item.time_value,
                      item.compensation_paid,
                      item.personal_expenses,
                      item.reimbursements_owed,
                      item.capital_contributions,
                      item.revenue_generated,
                    ].map((value, index) => (
                      <Table.Td key={index}>
                        <Text
                          size="sm"
                          c={Number(value) ? "#3c4734" : "#666e5f"}
                        >
                          {money(value)}
                        </Text>
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
                {!!summary.contributions.length && (
                  <Table.Tr bg="#f3f1eb">
                    <Table.Td>
                      <Text size="sm" fw={600}>
                        Combined
                      </Text>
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
            <Text c="dimmed" size="sm" py="xl" ta="center">
              Add a record to start your contribution summary.
            </Text>
          )}
        </Box>
      </Paper>
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper p={0} h="100%">
            <Group justify="space-between" p="xl">
              <Text fw={600}>Recent activity</Text>
              <Text size="xs" c="dimmed">
                Latest business records
              </Text>
            </Group>
            <Box px="xl" pb="sm">
              {state.activity.length ? (
                <RecordTable records={state.activity} onSelect={onSelect} />
              ) : (
                <Center py={45}>
                  <Text c="dimmed" size="sm">
                    Your business activity will appear here.
                  </Text>
                </Center>
              )}
            </Box>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Paper h="100%" p={24}>
            <Group justify="space-between">
              <Text fw={600}>Needs a little attention</Text>
              <Badge
                color={state.pending.length ? "ember" : "forest"}
                variant="light"
                size="sm"
              >
                {state.pending.length}
              </Badge>
            </Group>
            {state.pending.length ? (
              <Stack mt="xl" gap="md">
                {state.pending.slice(0, 3).map((record) => (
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
                <Text c="dimmed" size="xs">
                  {user.role === "admin"
                    ? "Open an expense to review its reimbursement status."
                    : "An administrator will review these reimbursements."}
                </Text>
              </Stack>
            ) : (
              <Stack align="center" gap="sm" py={35}>
                <ThemeIcon color="forest" variant="light" radius="xl" size={44}>
                  <IconCheck size={21} stroke={1.7} />
                </ThemeIcon>
                <Text size="sm" fw={500}>
                  All caught up.
                </Text>
                <Text size="xs" c="dimmed" ta="center" maw={220}>
                  No reimbursements waiting for review. A little breathing room.
                </Text>
              </Stack>
            )}
            <Button
              variant="subtle"
              size="xs"
              fullWidth
              component={Link}
              to="/expenses"
              rightSection={<IconArrowRight size={13} />}
            >
              Go to expenses
            </Button>
          </Paper>
        </Grid.Col>
      </Grid>
      <Group justify="space-between" pb="sm">
        <Text size="10px" c="dimmed" lts={1}>
          LÁNDAR / BUSINESS OPERATIONS
        </Text>
        <Text size="sm" c="dimmed" ff={brand.serif}>
          Everything is better outside.
        </Text>
      </Group>
    </Stack>
  );
}
