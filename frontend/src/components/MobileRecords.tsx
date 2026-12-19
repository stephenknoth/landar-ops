import { Box, Center, Group, Text, UnstyledButton } from "@mantine/core";
import {
  IconClock,
  IconCoffee,
  IconCube,
  IconGasStation,
  IconReceipt,
  IconShoppingBag,
  IconTent,
  IconToolsKitchen2,
  IconTrendingUp,
} from "@tabler/icons-react";
import {
  dateLabel,
  localDate,
  recordTitle,
  recordValue,
} from "../hooks/format";
import { dropdownDisplayValues } from "../hooks/dropdowns";
import type { BusinessRecord, DropdownCatalog } from "../hooks/types";
import { brand, mobile } from "../theme";

const categories = new Map<string, typeof IconReceipt>(
  Object.entries({
    "Coffee & Beverages": IconCoffee,
    "Food & Ingredients": IconToolsKitchen2,
    "Event Supplies": IconShoppingBag,
    Equipment: IconTent,
    Fuel: IconGasStation,
  }),
);
export function MobileRecords({
  records,
  dropdowns,
  onSelect,
}: {
  records: BusinessRecord[];
  dropdowns?: DropdownCatalog;
  onSelect: (record: BusinessRecord) => void;
}) {
  const groups = new Map<string, BusinessRecord[]>();
  for (const record of records) {
    const date =
      record.data.kind === "asset"
        ? record.data.purchase_date
        : record.data.date;
    const group = groups.get(date) ?? [];
    group.push(record);
    groups.set(date, group);
  }
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return Array.from(groups, ([date, items]) => (
    <Box key={date} mb={14}>
      <Text mb={8} fz={15} fw={700} ml={3}>
        {date === localDate()
          ? "Today, "
          : date === localDate(yesterday)
            ? "Yesterday, "
            : ""}
        {dateLabel(date).replace(", " + new Date().getFullYear(), "")}
      </Text>
      <Box style={mobile.card} px={13}>
        {items.map((record, i) => {
          const { data } = record;
          const Icon =
            data.kind === "time"
              ? IconClock
              : data.kind === "asset"
                ? IconCube
                : data.kind === "revenue"
                  ? IconTrendingUp
                  : (categories.get(data.category) ?? IconReceipt);
          const category =
            dropdownDisplayValues(record, dropdowns).find(
              (f) => f.assignment.target_field,
            )?.label ??
            (data.kind === "revenue" ? data.revenue_stream : data.category);
          const pending =
            data.kind === "expense" && data.reimbursement_status === "Pending";
          const detail =
            data.kind === "expense"
              ? data.reimbursement_status === "Not applicable"
                ? data.payment_source === "Business"
                  ? "Company"
                  : "Personal"
                : data.reimbursement_status === "Paid"
                  ? "Reimbursed"
                  : data.reimbursement_status
              : data.kind === "revenue"
                ? data.payment_status
                : data.kind === "asset"
                  ? data.quantity + " units"
                  : data.partner;
          return (
            <UnstyledButton
              key={record.id}
              w="100%"
              onClick={() => onSelect(record)}
            >
              <Group
                gap={10}
                mih={64}
                py={9}
                wrap="nowrap"
                style={{ borderTop: i ? mobile.edge : undefined }}
              >
                <Center
                  w={38}
                  h={38}
                  bg={Icon === IconCoffee ? mobile.copper : mobile.sage}
                  c={Icon === IconCoffee ? brand.ember : mobile.green}
                  style={{ borderRadius: 30 }}
                >
                  <Icon size={20} stroke={1.8} />
                </Center>
                <Box flex={1} miw={0}>
                  <Text truncate fz={14.5} fw={700}>
                    {recordTitle(record, dropdowns)}
                  </Text>
                  <Text truncate fz={12.2} c="dimmed">
                    {data.kind === "time" && !data.description
                      ? data.project
                      : category}
                  </Text>
                </Box>
                <Box ta="right" maw="43%" style={{ overflowWrap: "anywhere" }}>
                  <Text fw={700} fz={15}>
                    {recordValue(record)}
                  </Text>
                  <Text
                    truncate
                    fz={12}
                    c={pending ? brand.ember : brand.muted}
                  >
                    {detail}
                  </Text>
                </Box>
              </Group>
            </UnstyledButton>
          );
        })}
      </Box>
    </Box>
  ));
}
