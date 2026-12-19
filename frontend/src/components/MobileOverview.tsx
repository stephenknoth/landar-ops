import { useState } from "react";
import {
  Box,
  Center,
  Flex,
  Group,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChevronRight,
  IconClockHour4,
  IconCube,
  IconReceipt,
  IconReceipt2,
  IconTrendingUp,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { brand, mobile } from "../theme";
import type { BusinessRecord, Summary } from "../hooks/types";
import { dateLabel, money } from "../hooks/format";

export function PendingReviews({
  pending,
  onSelect,
  compact = false,
}: {
  pending: BusinessRecord[];
  onSelect: (record: BusinessRecord) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const total = pending.reduce(
    (sum, { data }) =>
      sum +
      (data.kind === "expense" ? Math.round(Number(data.amount) * 100) : 0),
    0,
  );
  if (!pending.length)
    return compact ? null : (
      <Box p={18} style={mobile.card}>
        <Text size="sm" c="dimmed">
          No pending reimbursements.
        </Text>
      </Box>
    );
  return (
    <>
      <UnstyledButton
        w="100%"
        p={compact ? 0 : 15}
        mt={compact ? 15 : 0}
        pt={compact ? 12 : 15}
        style={compact ? { borderTop: mobile.edge } : mobile.card}
        onClick={() =>
          pending.length === 1 ? onSelect(pending[0]) : setOpen(true)
        }
      >
        <Group
          gap={compact ? 7 : 10}
          wrap="nowrap"
          c={compact ? brand.ember : brand.ink}
        >
          {compact ? (
            <IconClockHour4 size={17} />
          ) : (
            <Center
              w={41}
              h={41}
              bg={mobile.copper}
              c={mobile.accent}
              style={{ borderRadius: 30 }}
            >
              <IconReceipt2 size={22} />
            </Center>
          )}
          <Box flex={1}>
            <Text fz={compact ? 13.5 : 14.5} fw={700}>
              {pending.length}{" "}
              {compact
                ? "pending approval"
                : pending.length === 1
                  ? "reimbursement"
                  : "reimbursements"}
            </Text>
            {!compact && (
              <Text c="dimmed" fz={13}>
                Pending approval
              </Text>
            )}
          </Box>
          <Text fw={700} fz={compact ? 14 : 16}>
            {money(total / 100)}
          </Text>
          <IconChevronRight size={16} />
        </Group>
      </UnstyledButton>
      <Modal
        opened={open}
        onClose={() => setOpen(false)}
        title="Pending reimbursements"
        centered
      >
        <Stack gap="xs">
          {pending.map(
            (record) =>
              record.data.kind === "expense" && (
                <UnstyledButton
                  key={record.id}
                  p={14}
                  style={mobile.card}
                  onClick={() => {
                    setOpen(false);
                    onSelect(record);
                  }}
                >
                  <Group justify="space-between">
                    <Box>
                      <Text fw={600}>{record.data.vendor}</Text>
                      <Text size="xs">
                        {record.data.paid_by} · {dateLabel(record.data.date)}
                      </Text>
                    </Box>
                    <Text fw={700}>{money(record.data.amount)}</Text>
                  </Group>
                </UnstyledButton>
              ),
          )}
        </Stack>
      </Modal>
    </>
  );
}

export function MobileOverview({
  summary,
  period,
}: {
  summary: Summary;
  period: string | null;
}) {
  const stats = [
    [
      "Revenue received",
      money(summary.revenue_received),
      IconTrendingUp,
      "/revenue",
    ],
    ["Expenses", money(summary.expenses), IconReceipt, "/expenses"],
    [
      "Time contributed",
      Number(summary.total_hours) + " hrs",
      IconClockHour4,
      "/time",
    ],
    ["Current assets", money(summary.asset_value), IconCube, "/assets"],
  ] as const;
  const colors = ["#516944", "#d98c55", "#476e80", "#9d6482", "#a89040"];
  const partners = summary.contributions.filter((p) => Number(p.hours) > 0);
  return (
    <>
      <SimpleGrid
        cols={2}
        spacing={0}
        style={{ ...mobile.card, overflow: "hidden" }}
      >
        {stats.map(([label, value, Icon, path], i) => (
          <UnstyledButton
            component={Link}
            to={path + (i === 3 ? "" : "?period=" + period)}
            key={path}
            px="clamp(8px, calc(8vw - 16px), 14px)"
            py={19}
            style={{
              borderRight: i % 2 ? undefined : mobile.edge,
              borderBottom: i < 2 ? mobile.edge : undefined,
            }}
          >
            <Group gap={5} c={brand.muted} wrap="nowrap">
              <Icon size={17} color={i === 1 ? mobile.accent : mobile.green} />
              <Text fz="clamp(11px, 3.2vw, 12.6px)" lh={1.2}>
                {label}
              </Text>
            </Group>
            <Text
              mt={8}
              fz={value.length > 11 ? 19 : 28}
              style={{ ...mobile.heading, overflowWrap: "anywhere" }}
            >
              {value.replace(/\.00$/, "")}
            </Text>
          </UnstyledButton>
        ))}
      </SimpleGrid>
      <Group justify="space-between" mt={27} mb={13} px={2}>
        <Text style={mobile.heading} fz={21}>
          Time by partner
        </Text>
        <Text fz={13} c="dimmed">
          {money(summary.time_value).replace(/\.00$/, "")} value
        </Text>
      </Group>
      <Box p={18} style={mobile.card}>
        {partners.length ? (
          <>
            <Flex
              gap={3}
              h={13}
              mb={17}
              style={{ borderRadius: 9, overflow: "hidden" }}
            >
              {partners.map((item, i) => (
                <Box
                  key={item.partner}
                  bg={colors[i % colors.length]}
                  flex={Number(item.hours)}
                />
              ))}
            </Flex>
            <Stack gap={12}>
              {partners.map((item, i) => (
                <Group key={item.partner} gap={10} wrap="nowrap">
                  <Center
                    w={33}
                    h={33}
                    style={{ borderRadius: 20 }}
                    bg={colors[i % colors.length] + "28"}
                  >
                    <Text fw={700} fz={13}>
                      {item.partner[0]}
                    </Text>
                  </Center>
                  <Text
                    fw={600}
                    flex={1}
                    fz={14}
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {item.partner}
                  </Text>
                  <Text fz={14} fw={600}>
                    {Number(item.hours)} hrs
                  </Text>
                  <Text w={38} ta="right" c="dimmed" fz={13}>
                    {Math.round(100 * Number(item.hours_percentage))}%
                  </Text>
                </Group>
              ))}
            </Stack>
          </>
        ) : (
          <Text size="sm" c="dimmed">
            No time logged in this period.
          </Text>
        )}
      </Box>
      <Text style={mobile.heading} mt={25} mb={13} ml={2} fz={21}>
        Needs review
      </Text>
    </>
  );
}
