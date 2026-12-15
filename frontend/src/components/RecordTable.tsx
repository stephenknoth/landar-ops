import {
  ActionIcon,
  Avatar,
  Badge,
  Group,
  Table,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowUpRight,
  IconClock,
  IconCreditCard,
  IconCube,
  IconTrendingUp,
} from "@tabler/icons-react";
import { dateLabel, recordTitle, recordValue } from "../hooks/format";
import type { BusinessRecord, Kind, PaymentMethod } from "../hooks/types";

export function RecordTable({
  records,
  onSelect,
  kind,
  paymentMethods = [],
}: {
  records: BusinessRecord[];
  onSelect: (record: BusinessRecord) => void;
  kind?: Kind;
  paymentMethods?: PaymentMethod[];
}) {
  return (
    <Table.ScrollContainer minWidth={620}>
      <Table verticalSpacing="md" highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>
              {kind === "asset"
                ? "Asset"
                : kind === "expense"
                  ? "Vendor / description"
                  : kind === "revenue"
                    ? "Project / client"
                    : "Activity"}
            </Table.Th>
            <Table.Th>{kind === "asset" ? "Owner" : "Person"}</Table.Th>
            <Table.Th>{kind === "asset" ? "Purchased" : "Date"}</Table.Th>
            <Table.Th>{kind === "time" ? "Hours" : "Amount"}</Table.Th>
            {kind === "expense" && <Table.Th>Payment method</Table.Th>}
            <Table.Th>
              {kind === "time" ? "Category" : "Status / type"}
            </Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {records.map((record) => {
            const data = record.data;
            const Icon =
              data.kind === "time"
                ? IconClock
                : data.kind === "expense"
                  ? IconCreditCard
                  : data.kind === "revenue"
                    ? IconTrendingUp
                    : IconCube;
            const color =
              data.kind === "time"
                ? "forest"
                : data.kind === "expense"
                  ? "ember"
                  : data.kind === "revenue"
                    ? "forest"
                    : "stone";
            const person =
              data.kind === "time"
                ? data.partner
                : data.kind === "expense"
                  ? data.paid_by
                  : data.kind === "revenue"
                    ? data.generated_by
                    : data.legal_owner;
            const status =
              data.kind === "time"
                ? data.category
                : data.kind === "expense"
                  ? data.reimbursement_status
                  : data.kind === "revenue"
                    ? data.payment_status
                    : data.ownership_classification;
            const subtitle =
              data.kind === "revenue"
                ? data.client
                : data.kind === "asset"
                  ? `${data.quantity} unit${data.quantity === 1 ? "" : "s"} · ${data.category}`
                  : data.project ||
                    (data.kind === "expense"
                      ? data.category
                      : "Time contribution");
            return (
              <Table.Tr key={record.id}>
                <Table.Td>
                  <Group gap={12} wrap="nowrap">
                    <Avatar color={color} radius="md" size={35}>
                      <Icon size={17} stroke={1.7} />
                    </Avatar>
                    <div>
                      <Text
                        component="button"
                        onClick={() => onSelect(record)}
                        fw={500}
                        size="sm"
                        ta="left"
                        c="#333d2f"
                        style={{
                          background: "none",
                          border: 0,
                          padding: 0,
                          cursor: "pointer",
                        }}
                      >
                        {recordTitle(record)}
                      </Text>
                      <Text size="xs" c="dimmed" mt={3}>
                        {subtitle}
                      </Text>
                    </div>
                  </Group>
                </Table.Td>
                <Table.Td>
                  <Text size="sm">{person}</Text>
                </Table.Td>
                <Table.Td>
                  <Text size="xs" c="dimmed">
                    {dateLabel(
                      data.kind === "asset" ? data.purchase_date : data.date,
                    )}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Text size="sm" fw={500}>
                    {recordValue(record)}
                  </Text>
                </Table.Td>
                {kind === "expense" && (
                  <Table.Td>
                    <Text size="sm">
                      {data.kind === "expense" && data.payment_method_id
                        ? (paymentMethods.find(
                            (method) => method.id === data.payment_method_id,
                          )?.name ?? `Method #${data.payment_method_id}`)
                        : "—"}
                    </Text>
                  </Table.Td>
                )}
                <Table.Td>
                  <Badge
                    variant="light"
                    color={
                      status === "Approved" || status === "Paid"
                        ? "forest"
                        : status === "Rejected"
                          ? "red"
                          : status === "Pending" || status === "Unpaid"
                            ? "ember"
                            : color
                    }
                    size="sm"
                    fw={500}
                    tt="none"
                  >
                    {status}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <Tooltip label="View and edit">
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      aria-label={`View ${recordTitle(record)}`}
                      onClick={() => onSelect(record)}
                    >
                      <IconArrowUpRight size={17} />
                    </ActionIcon>
                  </Tooltip>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
