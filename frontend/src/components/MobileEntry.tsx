import {
  Accordion,
  ActionIcon,
  Box,
  Group,
  NativeSelect,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import {
  IconCalendarEvent,
  IconCash,
  IconClock,
  IconCoffee,
  IconCreditCard,
  IconMinus,
  IconPlus,
  IconReceipt2,
  IconShoppingBag,
  IconTag,
  IconTent,
  IconUser,
} from "@tabler/icons-react";
import {
  fields,
  type FieldDefinition,
  type useRecordEditor,
} from "../hooks/useRecordEditor";
import { mobile, brand } from "../theme";
import { money, dateLabel } from "../hooks/format";
import { Contours } from "./MobileHeader";
import { ReceiptField } from "./ReceiptField";

type Editor = ReturnType<typeof useRecordEditor>;
type Field = FieldDefinition["key"];
const icons: Partial<Record<Field, typeof IconClock>> = {
  date: IconCalendarEvent,
  category: IconTag,
  vendor: IconShoppingBag,
  project: IconTent,
  partner: IconUser,
  paid_by: IconUser,
  hourly_rate: IconCash,
  payment_method_id: IconCreditCard,
  financial_treatment: IconReceipt2,
  payment_source: IconCreditCard,
  compensation_paid: IconCash,
};
const labels: Partial<Record<Field, string>> = {
  project: "Project",
  hourly_rate: "Hourly rate",
  payment_method_id: "Payment",
  financial_treatment: "Treatment",
  payment_source: "Source",
  reimbursement_status: "Status",
};

function EntryRows({
  editor,
  keys,
  read = false,
  admin,
}: {
  editor: Editor;
  keys: Field[];
  read?: boolean;
  admin: boolean;
}) {
  const { draft } = editor;
  return (
    <Box style={mobile.card} px={14}>
      {keys.map((key, i) => {
        const field = fields[draft.kind].find((f) => f.key === key);
        if (!field) return null;
        const Icon = icons[key];
        const configured = editor.boundFields.find(
          (item) => item.assignment.target_field === key,
        );
        const label =
          configured?.assignment.label ?? labels[key] ?? field.label;
        const value = String(
          Object.entries(draft).find(([name]) => name === key)?.[1] ?? "",
        );
        const choices =
          configured?.options ??
          (field.dropdown
            ? []
            : field.people
              ? editor.people.map((name) => ({ value: name, label: name }))
              : key === "payment_method_id"
                ? editor.methodOptions
                : field.options
                    ?.map((item) =>
                      typeof item === "string"
                        ? { value: item, label: item }
                        : item,
                    )
                    .filter(
                      (item) =>
                        key !== "reimbursement_status" ||
                        admin ||
                        ["Pending", "Not applicable", value].includes(
                          item.value,
                        ),
                    ));
        const options = choices && [...choices];
        if (options && value && !options.some((item) => item.value === value))
          options.push({ value, label: value + " (previous)" });
        const inputProps = {
          "aria-label": field.label,
          required: field.required,
          value,
          disabled: editor.protectedExpense || editor.save.isPending,
          onChange: (
            event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
          ) =>
            editor.setField(
              key,
              field.type === "money"
                ? event.currentTarget.value.replace(",", ".")
                : event.currentTarget.value,
            ),
          variant: "unstyled",
          size: "md",
          styles: {
            input: {
              textAlign: "right" as const,
              fontWeight: 600,
              fontSize: options ? 14 : 16,
              paddingLeft: 0,
              height: 52,
              textOverflow: "ellipsis",
            },
          },
        };
        return (
          <Group
            key={key}
            gap={8}
            wrap="nowrap"
            mih={55}
            style={{ borderTop: i ? mobile.edge : undefined }}
          >
            {Icon && <Icon size={19} stroke={1.7} color={brand.muted} />}
            <Text fz={13.5} c="dimmed" maw="42%">
              {label}
            </Text>
            <Box flex={1} miw={0}>
              {read ? (
                <Text
                  ta="right"
                  fz={14}
                  fw={600}
                  style={{ overflowWrap: "anywhere" }}
                >
                  {key === "date"
                    ? dateLabel(value)
                    : (options?.find((o) => o.value === value)?.label ??
                      (value || "—"))}
                </Text>
              ) : options ? (
                <NativeSelect
                  {...inputProps}
                  disabled={
                    inputProps.disabled ||
                    (key === "payment_method_id"
                      ? editor.paymentMethods.isPending
                      : !!field.dropdown && editor.dropdowns.isPending)
                  }
                  data={[
                    {
                      label: field.required ? "Choose…" : "Unassigned",
                      value: "",
                      disabled: !!field.required,
                    },
                    ...options,
                  ]}
                />
              ) : (
                <TextInput
                  {...inputProps}
                  pattern={
                    field.type === "money"
                      ? "(?:[0-9]+(?:[.][0-9]{1,2})?|[.][0-9]{1,2})"
                      : undefined
                  }
                  leftSection={field.type === "money" ? "$" : undefined}
                  placeholder={field.required ? "Required" : "Optional"}
                  type={
                    field.type === "date"
                      ? "date"
                      : field.type === "url"
                        ? "url"
                        : "text"
                  }
                  inputMode={field.type === "money" ? "decimal" : undefined}
                  maxLength={field.type === "url" ? 2000 : 500}
                />
              )}
            </Box>
          </Group>
        );
      })}
    </Box>
  );
}

export function MobileEntry({
  editor,
  admin,
  review,
  stored,
}: {
  editor: Editor;
  admin: boolean;
  review: boolean;
  stored?: string;
}) {
  const { draft, receipt, protectedExpense, save, setField } = editor;
  const disabled = protectedExpense || save.isPending;
  if (draft.kind === "time") {
    const adjust = (add: number) =>
      setField(
        "hours",
        String(
          Math.min(
            24,
            Math.max(
              0,
              Math.round(((Number(draft.hours) || 0) + add) * 100) / 100,
            ),
          ),
        ),
      );
    return (
      <Stack gap={15}>
        <Box
          pos="relative"
          p={18}
          c={brand.surface}
          bg={mobile.green}
          style={{ borderRadius: 20, overflow: "hidden" }}
        >
          <Contours />
          <Stack gap={10} pos="relative">
            <TextInput
              type="date"
              aria-label="Date"
              required
              value={draft.date}
              onChange={(e) => setField("date", e.currentTarget.value)}
              disabled={disabled}
              w={154}
              mx="auto"
              variant="unstyled"
              styles={{
                input: {
                  colorScheme: "dark",
                  color: brand.surface,
                  fontSize: 16,
                },
              }}
            />
            <Group justify="space-between" gap={5} wrap="nowrap">
              <ActionIcon
                disabled={disabled}
                aria-label="Decrease hours"
                size={45}
                radius="xl"
                bg="#ffffff24"
                onClick={() => adjust(-0.25)}
              >
                <IconMinus />
              </ActionIcon>
              <Group
                gap={4}
                wrap="nowrap"
                align="center"
                justify="center"
                flex={1}
                miw={0}
              >
                <TextInput
                  aria-label="Hours"
                  inputMode="decimal"
                  pattern="(?:[0-9]{1,2}(?:[.][0-9]{1,2})?|[.][0-9]{1,2})"
                  placeholder="0"
                  required
                  value={draft.hours}
                  disabled={disabled}
                  onChange={(e) =>
                    setField("hours", e.currentTarget.value.replace(",", "."))
                  }
                  variant="unstyled"
                  w={Math.min(
                    155,
                    Math.max(70, (draft.hours.length || 1) * 31),
                  )}
                  miw={0}
                  styles={{
                    input: {
                      ...mobile.heading,
                      textAlign: "center",
                      padding: 0,
                      height: 65,
                      fontSize: draft.hours.length > 4 ? 39 : 51,
                      color: brand.surface,
                    },
                  }}
                />
                <Text ff={brand.serif} fz={19}>
                  hrs
                </Text>
              </Group>
              <ActionIcon
                disabled={disabled}
                aria-label="Increase hours"
                size={45}
                radius="xl"
                bg="#ffffff24"
                onClick={() => adjust(0.25)}
              >
                <IconPlus />
              </ActionIcon>
            </Group>
            <Group justify="center" gap={6}>
              {[0.25, 0.5, 1, 2].map((n) => (
                <UnstyledButton
                  key={n}
                  disabled={disabled}
                  onClick={() => adjust(n)}
                  px="clamp(4px, calc(7vw - 17px),10px)"
                  py={8}
                  fz={12}
                  fw={600}
                  style={{ border: "1px solid #ecf0e15c", borderRadius: 20 }}
                >
                  +{n < 1 ? n * 60 + " min" : n + " hr"}
                </UnstyledButton>
              ))}
            </Group>
          </Stack>
        </Box>
        <EntryRows
          editor={editor}
          admin={admin}
          keys={["partner", "category", "project", "hourly_rate"]}
        />
        <TextInput
          label="Description"
          size="md"
          disabled={disabled}
          placeholder="What did you work on?"
          value={draft.description}
          maxLength={500}
          onChange={(e) => setField("description", e.currentTarget.value)}
          variant="unstyled"
          px={16}
          pt={9}
          pb={4}
          style={mobile.card}
          styles={{
            label: { fontSize: 13, color: brand.muted },
            input: { padding: 0 },
          }}
        />
        <Group justify="space-between" px={5}>
          <Text fz={15} fw={600}>
            Contribution value
          </Text>
          <Text fz={24} c={mobile.green} style={mobile.heading}>
            {money(Number(draft.hours) * Number(draft.hourly_rate) || 0)}
          </Text>
        </Group>
        <Accordion>
          <Accordion.Item value="more">
            <Accordion.Control>Compensation and notes</Accordion.Control>
            <Accordion.Panel>
              <EntryRows
                editor={editor}
                admin={admin}
                keys={["compensation_paid", "notes"]}
              />
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>
    );
  }
  if (draft.kind !== "expense") return null;
  if (review)
    return (
      <Stack gap={15}>
        <Box py={17} ta="center" style={mobile.card}>
          <Group justify="center" gap={7} mb={9}>
            {draft.category === "Coffee & Beverages" ? (
              <IconCoffee color={mobile.accent} />
            ) : (
              <IconReceipt2 color={mobile.accent} />
            )}
            <Text fw={700} fz={17}>
              {draft.vendor}
            </Text>
          </Group>
          <Text style={mobile.heading} fz={43}>
            {money(draft.amount)}
          </Text>
          <Group
            mx="auto"
            w="fit-content"
            gap={5}
            px={10}
            py={5}
            bg={mobile.copper}
            c={brand.ember}
            mt={11}
            style={{ borderRadius: 25 }}
          >
            <IconClock size={15} />
            <Text fw={600} fz={12}>
              Pending approval
            </Text>
          </Group>
        </Box>
        <EntryRows
          editor={editor}
          admin={admin}
          read
          keys={[
            "paid_by",
            "payment_source",
            ...(draft.payment_method_id ? ["payment_method_id" as const] : []),
            "date",
            "category",
            "project",
            ...(draft.description ? ["description" as const] : []),
            ...(draft.notes ? ["notes" as const] : []),
          ]}
        />
        <ReceiptField receipt={receipt} stored={stored} disabled />
        {!stored && !draft.receipt_link && (
          <Text c="dimmed" ta="center" size="sm">
            No receipt attached.
          </Text>
        )}
      </Stack>
    );
  return (
    <Stack gap={14}>
      <TextInput
        aria-label="Amount"
        label="Amount"
        inputMode="decimal"
        pattern="[$]?(?:[0-9]+(?:[.][0-9]{1,2})?|[.][0-9]{1,2})"
        placeholder="$0.00"
        value={draft.amount ? "$" + draft.amount : ""}
        withAsterisk={false}
        required
        disabled={disabled}
        onChange={(e) =>
          setField(
            "amount",
            e.currentTarget.value.replace(/^\$/, "").replace(",", "."),
          )
        }
        variant="unstyled"
        ta="center"
        styles={{
          input: {
            ...mobile.heading,
            textAlign: "center",
            height: 65,
            fontSize: draft.amount.length > 9 ? 30 : 48,
            padding: 0,
          },
          label: { color: brand.muted },
        }}
      />
      <ReceiptField receipt={receipt} stored={stored} disabled={disabled} />
      <EntryRows
        editor={editor}
        admin={admin}
        keys={["date", "vendor", "category", "project"]}
      />
      <EntryRows
        editor={editor}
        admin={admin}
        keys={["payment_method_id", "financial_treatment"]}
      />
      <Accordion variant="contained" radius="lg">
        <Accordion.Item value="payment">
          <Accordion.Control>
            {draft.paid_by} ·{" "}
            {draft.payment_source === "Business" ? "Company" : "Personal"}
            {draft.financial_treatment === "Reimbursement"
              ? " · " + draft.reimbursement_status
              : ""}
          </Accordion.Control>
          <Accordion.Panel>
            <EntryRows
              editor={editor}
              admin={admin}
              keys={[
                "paid_by",
                "payment_source",
                ...(admin && draft.financial_treatment === "Reimbursement"
                  ? ["reimbursement_status" as const]
                  : []),
              ]}
            />
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="details">
          <Accordion.Control>
            Description, receipt link and notes
          </Accordion.Control>
          <Accordion.Panel>
            <EntryRows
              editor={editor}
              admin={admin}
              keys={["description", "receipt_link", "notes"]}
            />
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Stack>
  );
}
