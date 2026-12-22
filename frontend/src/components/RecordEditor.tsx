import { useEvents } from "../hooks/useTransactions";
import { ProjectReceiptConversion } from "./ProjectReceiptConversion";
import { useState } from "react";
import { useNetwork } from "@mantine/hooks";
import { useMobile } from "../hooks/useMobile";
import { MobileEntry } from "./MobileEntry";
import { ReceiptField } from "./ReceiptField";
import { brand, mobile } from "../theme";
import {
  Alert,
  Box,
  Anchor,
  Badge,
  Button,
  Divider,
  Grid,
  Group,
  Modal,
  Paper,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import {
  IconCheck,
  IconAlertCircle,
  IconExternalLink,
  IconTrash,
} from "@tabler/icons-react";
import { fields, useRecordEditor } from "../hooks/useRecordEditor";
import { money } from "../hooks/format";
import type { EditorState, User } from "../hooks/types";

export function RecordEditor({
  state,
  user,
  onClose,
}: {
  state: EditorState;
  user: User;
  onClose: () => void;
}) {
  const events = useEvents();
  const editor = useRecordEditor(state, user, onClose);
  const { draft, protectedExpense, receipt } = editor;
  const phone = useMobile();
  const { online } = useNetwork();
  const [editing, edit] = useState(false);
  const compact = phone && (draft.kind === "time" || draft.kind === "expense");
  const review =
    compact &&
    !editing &&
    !editor.dirty &&
    state.record?.data.kind === "expense" &&
    state.record.data.reimbursement_status === "Pending";
  const stored = state.record?.has_receipt
    ? `/api/records/${state.record.id}/receipt?revision=${state.record.revision}`
    : undefined;
  const localAllowed =
    !state.record && (draft.kind === "time" || draft.kind === "expense");
  const blocked =
    editor.save.isPending ||
    protectedExpense ||
    receipt.processing ||
    editor.dropdowns.isPending ||
    !!editor.dropdowns.error ||
    !online;
  const title = review
    ? "Reimbursement"
    : state.record
      ? "Record details"
      : compact && draft.kind === "time"
        ? "Log time"
        : `Add ${state.kind === "time" ? "time entry" : state.kind}`;

  return (
    <>
      <Modal.Root
        opened
        onClose={editor.close}
        fullScreen={phone}
        styles={
          phone
            ? {
                content: { border: 0 },
                header: {
                  backgroundColor: brand.background,
                  paddingTop: "calc(15px + env(safe-area-inset-top))",
                },
                title: { ...mobile.heading, fontSize: 29 },
                close: { background: "#e6e5dc", borderRadius: 18 },
                body: { padding: "8px 17px 0" },
              }
            : { title: { fontWeight: 600, fontSize: 18 } }
        }
        size="lg"
        centered
        closeOnClickOutside={false}
        closeOnEscape={
          !receipt.preview && !editor.confirmDelete && !editor.confirmDiscard
        }
      >
        <Modal.Overlay />
        <Modal.Content
          p={phone ? 0 : "md"}
          bg={phone ? brand.background : brand.surface}
        >
          <Modal.Header>
            <Modal.Title>{title}</Modal.Title>
            <Modal.CloseButton aria-label="Close editor" />
          </Modal.Header>
          <Modal.Body>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!review && !blocked)
                  void editor.submit().catch(() => undefined);
              }}
            >
              <Stack
                gap={compact ? 14 : "lg"}
                mih={
                  phone
                    ? "calc(100dvh - 71px - env(safe-area-inset-top))"
                    : undefined
                }
              >
                {!compact && (
                  <Group justify="space-between">
                    <Badge variant="light">{state.kind} tracker</Badge>
                    {state.record && (
                      <Text size="xs" c="dimmed">
                        #{state.record.id} · Revision {state.record.revision}
                      </Text>
                    )}
                  </Group>
                )}
                {protectedExpense && (
                  <Alert color="stone">
                    This expense has an administrator decision. An admin can
                    edit or delete it.
                  </Alert>
                )}
                {editor.dropdowns.error && (
                  <Alert color="red" title="Dropdown settings unavailable">
                    {editor.dropdowns.error.message}
                    <Button
                      variant="subtle"
                      onClick={() => void editor.dropdowns.refetch()}
                    >
                      Retry
                    </Button>
                  </Alert>
                )}
                {draft.kind === "expense" && editor.paymentMethods.error && (
                  <Alert color="red" title="Payment methods unavailable">
                    {editor.paymentMethods.error.message}
                    <Button
                      variant="subtle"
                      onClick={() => void editor.paymentMethods.refetch()}
                    >
                      Retry
                    </Button>
                  </Alert>
                )}
                {compact ? (
                  <MobileEntry
                    admin={user.role === "admin"}
                    review={review}
                    editor={editor}
                    stored={stored}
                  />
                ) : draft.kind === "expense" ? (
                  <ReceiptField
                    receipt={receipt}
                    disabled={protectedExpense || editor.save.isPending}
                    stored={stored}
                  />
                ) : null}
                {draft.kind !== "asset" && (
                  <Select
                    label="Business event"
                    clearable
                    searchable
                    data={(events.data ?? []).map((event) => ({
                      value: String(event.id),
                      label: event.name + " · " + event.start_date,
                    }))}
                    value={
                      draft.event_id == null ? null : String(draft.event_id)
                    }
                    onChange={(value) =>
                      editor.setField("event_id", value ?? "")
                    }
                    disabled={
                      protectedExpense || review || editor.save.isPending
                    }
                  />
                )}
                {(!compact || editor.customFields.length > 0) && (
                  <Grid gutter="md">
                    {!compact &&
                      fields[state.kind].map((field) => {
                        const configured = editor.boundFields.find(
                          (item) => item.assignment.target_field === field.key,
                        );
                        const value = String(
                          Object.entries(draft).find(
                            ([key]) => key === field.key,
                          )?.[1] ?? "",
                        );
                        const shared = {
                          label: configured?.assignment.label ?? field.label,
                          required: field.required,
                          disabled:
                            protectedExpense ||
                            editor.save.isPending ||
                            (draft.kind === "revenue" &&
                              draft.receipt_mode === "Transaction-backed" &&
                              ["amount_received", "payment_status"].includes(
                                field.key,
                              )),
                          description: field.hint,
                          value,
                          onChange: (next: string) =>
                            editor.setField(field.key, next),
                        };
                        let options = field.options?.map((option) =>
                          typeof option === "string"
                            ? { value: option, label: option }
                            : option,
                        );
                        if (
                          options &&
                          value &&
                          !options.some((option) => option.value === value)
                        )
                          options = [
                            ...options,
                            { value, label: `${value} (previous value)` },
                          ];
                        if (
                          field.key === "reimbursement_status" &&
                          user.role !== "admin"
                        )
                          options = options?.filter((option) =>
                            [
                              "Not applicable",
                              "Pending",
                              ...(protectedExpense ? [value] : []),
                            ].includes(option.value),
                          );
                        return (
                          <Grid.Col
                            span={{
                              base: 12,
                              sm: field.type === "textarea" ? 12 : 6,
                            }}
                            key={field.key}
                          >
                            {configured || field.dropdown ? (
                              <Select
                                {...shared}
                                value={value || null}
                                data={
                                  configured?.options ??
                                  (state.record && value
                                    ? [
                                        {
                                          value,
                                          label: `${value} (previous value)`,
                                        },
                                      ]
                                    : [])
                                }
                                searchable
                                allowDeselect={false}
                                disabled={
                                  shared.disabled ||
                                  editor.dropdowns.isPending ||
                                  !!editor.dropdowns.error
                                }
                                placeholder={
                                  editor.dropdowns.isPending
                                    ? "Loading choices…"
                                    : "Choose an option"
                                }
                                nothingFoundMessage="No active choices"
                                onChange={(next) => shared.onChange(next ?? "")}
                              />
                            ) : field.type === "payment-method" ? (
                              <Select
                                {...shared}
                                value={value || null}
                                data={editor.methodOptions}
                                placeholder="Unassigned"
                                clearable
                                searchable
                                disabled={
                                  shared.disabled ||
                                  editor.paymentMethods.isPending ||
                                  !!editor.paymentMethods.error
                                }
                                onChange={(next) => shared.onChange(next ?? "")}
                                nothingFoundMessage="No active payment methods"
                              />
                            ) : options ? (
                              <Select
                                {...shared}
                                onChange={(next) => shared.onChange(next ?? "")}
                                data={options}
                                allowDeselect={false}
                              />
                            ) : field.people ? (
                              <Select
                                {...shared}
                                value={value || null}
                                data={editor.people}
                                searchable
                                clearable={!field.required}
                                allowDeselect={!field.required}
                                onChange={(next) => shared.onChange(next ?? "")}
                                nothingFoundMessage="No matching contributors"
                              />
                            ) : field.type === "textarea" ? (
                              <Textarea
                                {...shared}
                                onChange={(event) =>
                                  shared.onChange(event.currentTarget.value)
                                }
                                autosize
                                minRows={2}
                                maxLength={500}
                              />
                            ) : (
                              <TextInput
                                {...shared}
                                onChange={(event) =>
                                  shared.onChange(event.currentTarget.value)
                                }
                                type={
                                  field.type === "money" ||
                                  field.type === "number"
                                    ? "number"
                                    : field.type === "date"
                                      ? "date"
                                      : field.type === "url"
                                        ? "url"
                                        : "text"
                                }
                                min={
                                  field.key === "hours"
                                    ? 0.01
                                    : field.key === "quantity"
                                      ? 1
                                      : 0
                                }
                                max={field.key === "hours" ? 24 : undefined}
                                step={
                                  field.key === "quantity"
                                    ? 1
                                    : field.type === "number" ||
                                        field.type === "money"
                                      ? "0.01"
                                      : undefined
                                }
                                leftSection={
                                  field.type === "money" ? "$" : undefined
                                }
                                maxLength={field.type === "url" ? 2000 : 500}
                              />
                            )}
                          </Grid.Col>
                        );
                      })}
                    {editor.customFields.map((field) => (
                      <Grid.Col
                        key={field.assignment.id}
                        span={{ base: 12, sm: 6 }}
                      >
                        <Select
                          label={
                            field.assignment.label +
                            (field.active ? "" : " (archived field)")
                          }
                          description={
                            !field.active
                              ? "Historical selection retained."
                              : field.assignment.required && !field.required
                                ? "Optional for this existing record."
                                : undefined
                          }
                          required={field.required}
                          searchable
                          clearable={!field.required}
                          allowDeselect={!field.required}
                          data={field.options}
                          value={
                            editor.dropdownValues[
                              String(field.assignment.id)
                            ] != null
                              ? String(
                                  editor.dropdownValues[
                                    String(field.assignment.id)
                                  ],
                                )
                              : null
                          }
                          onChange={(value) =>
                            editor.setDropdownValue(
                              String(field.assignment.id),
                              value,
                            )
                          }
                          disabled={
                            protectedExpense ||
                            review ||
                            !field.active ||
                            editor.save.isPending ||
                            editor.dropdowns.isPending ||
                            !!editor.dropdowns.error
                          }
                          placeholder="Choose an option"
                          nothingFoundMessage="No active choices"
                        />
                      </Grid.Col>
                    ))}
                  </Grid>
                )}
                {!compact && draft.kind === "time" && (
                  <Paper bg="forest.0" p="md" radius="md">
                    <Group justify="space-between">
                      <Text size="sm">Time contribution value</Text>
                      <Text fw={600} c="forest.8">
                        {money(Number(draft.hours) * Number(draft.hourly_rate))}
                      </Text>
                    </Group>
                  </Paper>
                )}
                {draft.kind === "revenue" &&
                  state.record?.data.kind === "revenue" && (
                    <ProjectReceiptConversion
                      record={state.record}
                      disabled={editor.dirty || !online}
                      onClose={onClose}
                    />
                  )}
                {draft.kind === "revenue" && (
                  <Paper bg="forest.0" p="md" radius="md">
                    <Group justify="space-between">
                      <Text size="sm">Project contribution</Text>
                      <Text fw={600} c="forest.8">
                        {money(
                          Number(draft.amount_received) -
                            Number(draft.direct_expenses) -
                            Number(draft.member_compensation),
                        )}
                      </Text>
                    </Group>
                    <Text c="dimmed" size="xs" mt={4}>
                      Received − direct expenses − member compensation
                    </Text>
                  </Paper>
                )}
                {draft.kind === "expense" &&
                  /^https?:\/\//.test(draft.receipt_link) && (
                    <Anchor
                      href={draft.receipt_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="sm"
                    >
                      Open receipt <IconExternalLink size={12} />
                    </Anchor>
                  )}
                {state.record && !compact && (
                  <Text c="dimmed" size="xs">
                    Source: {state.record.source} · Last updated{" "}
                    {new Date(state.record.updated_at).toLocaleString()}
                  </Text>
                )}
                {editor.save.error && (
                  <Alert color="red" icon={<IconAlertCircle size={18} />}>
                    {editor.save.error.message}
                    {editor.save.error.message.includes(
                      "Dropdown settings changed",
                    ) && (
                      <Button
                        variant="subtle"
                        onClick={() => void editor.dropdowns.refetch()}
                      >
                        Refresh dropdowns
                      </Button>
                    )}
                  </Alert>
                )}

                {!online && (
                  <Alert color="orange">
                    {localAllowed
                      ? "Offline. Drafts stay on this device until you submit them online."
                      : "Reconnect before changing saved records."}
                  </Alert>
                )}
                {localAllowed && (!online || editor.save.error) && (
                  <Button
                    onClick={editor.saveDraft}
                    disabled={receipt.processing || editor.save.isPending}
                  >
                    Save draft on device
                  </Button>
                )}
                {phone ? (
                  <Box
                    pos="sticky"
                    mt="auto"
                    bottom={0}
                    mx={-17}
                    px={18}
                    pt={13}
                    pb="calc(16px + env(safe-area-inset-bottom))"
                    bg={brand.surface}
                    style={{ borderTop: mobile.edge, zIndex: 3 }}
                  >
                    <Group gap={10} wrap="nowrap">
                      {review ? (
                        <>
                          {user.role === "admin" ? (
                            <>
                              <Button
                                variant="default"
                                radius={14}
                                h={53}
                                disabled={blocked}
                                onClick={() =>
                                  void editor
                                    .submit("Rejected")
                                    .catch(() => undefined)
                                }
                              >
                                Reject
                              </Button>
                              <Button
                                flex={1}
                                leftSection={<IconCheck size={19} />}
                                radius={14}
                                h={53}
                                bg={mobile.green}
                                loading={editor.save.isPending}
                                disabled={blocked}
                                onClick={() =>
                                  void editor
                                    .submit("Approved")
                                    .catch(() => undefined)
                                }
                              >
                                Approve{" "}
                                {draft.kind === "expense"
                                  ? money(draft.amount)
                                  : ""}
                              </Button>
                            </>
                          ) : (
                            <Text size="sm">
                              Administrator approval required.
                            </Text>
                          )}
                        </>
                      ) : (
                        <>
                          {state.record && !protectedExpense && (
                            <Button
                              aria-label="Delete record"
                              variant="subtle"
                              color="red"
                              disabled={blocked}
                              onClick={() => editor.setConfirmDelete(true)}
                            >
                              <IconTrash size={19} />
                            </Button>
                          )}
                          {protectedExpense ? (
                            <Button fullWidth onClick={editor.close}>
                              Close
                            </Button>
                          ) : (
                            <Button
                              type="submit"
                              loading={editor.save.isPending}
                              disabled={blocked}
                              flex={1}
                              h={54}
                              bg={mobile.green}
                              radius={14}
                              fz={16}
                              leftSection={<IconCheck size={20} />}
                            >
                              {state.record
                                ? "Save changes"
                                : draft.kind === "time"
                                  ? "Save time entry"
                                  : "Save " + draft.kind}
                            </Button>
                          )}
                        </>
                      )}
                    </Group>
                    {review && (
                      <Button
                        fullWidth
                        variant="subtle"
                        disabled={editor.save.isPending}
                        onClick={() => edit(true)}
                      >
                        Edit expense
                      </Button>
                    )}
                  </Box>
                ) : (
                  <>
                    {" "}
                    <Divider />
                    <Group justify="space-between">
                      {state.record ? (
                        <Button
                          variant="subtle"
                          color="red"
                          leftSection={<IconTrash size={16} />}
                          disabled={blocked}
                          onClick={() => editor.setConfirmDelete(true)}
                        >
                          Delete
                        </Button>
                      ) : (
                        <span />
                      )}
                      <Group>
                        <Button
                          variant="default"
                          onClick={editor.close}
                          disabled={editor.save.isPending}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          loading={editor.save.isPending}
                          disabled={blocked}
                        >
                          {state.record ? "Save changes" : "Add record"}
                        </Button>
                      </Group>
                    </Group>
                  </>
                )}
              </Stack>
            </form>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
      <Modal
        opened={editor.confirmDelete}
        onClose={() => editor.setConfirmDelete(false)}
        title="Delete this record?"
        centered
      >
        <Text size="sm" mb="lg">
          This will remove the record and update the business totals. The
          deletion stays in the activity history.
        </Text>
        {editor.remove.error && (
          <Alert color="red" mb="md">
            {editor.remove.error.message}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button
            variant="default"
            onClick={() => editor.setConfirmDelete(false)}
          >
            Keep record
          </Button>
          <Button
            color="red"
            loading={editor.remove.isPending}
            onClick={() => void editor.deleteRecord().catch(() => undefined)}
          >
            Delete record
          </Button>
        </Group>
      </Modal>
      <Modal
        opened={editor.confirmDiscard}
        onClose={() => editor.setConfirmDiscard(false)}
        title="Discard unsaved changes?"
        centered
      >
        <Text size="sm" mb="lg">
          Your changes have not been saved.
        </Text>
        <Group justify="flex-end">
          <Button
            variant="default"
            onClick={() => editor.setConfirmDiscard(false)}
          >
            Keep editing
          </Button>
          <Button color="red" onClick={onClose}>
            Discard changes
          </Button>
        </Group>
      </Modal>
    </>
  );
}
