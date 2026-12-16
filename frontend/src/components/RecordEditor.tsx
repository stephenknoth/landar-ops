import {
  Alert,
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
  const editor = useRecordEditor(state, user, onClose);
  const { draft, protectedExpense } = editor;
  return (
    <>
      <Modal
        opened
        onClose={editor.close}
        title={
          <Text fw={600} size="lg">
            {state.record
              ? "Record details"
              : `Add ${state.kind === "time" ? "time entry" : state.kind}`}
          </Text>
        }
        size="lg"
        centered
        closeOnClickOutside={false}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void editor.submit().catch(() => undefined);
          }}
        >
          <Stack gap="lg">
            <Group justify="space-between">
              <Badge variant="light">{state.kind} tracker</Badge>
              {state.record && (
                <Text size="xs" c="dimmed">
                  #{state.record.id} · Revision {state.record.revision}
                </Text>
              )}
            </Group>
            {protectedExpense && (
              <Alert color="stone">
                This expense has an administrator decision. An admin can edit or
                delete it.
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
            <Grid gutter="md">
              {fields[state.kind].map((field) => {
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
                  disabled: protectedExpense || editor.save.isPending,
                  description: field.hint,
                  value,
                  onChange: (next: string) => editor.setField(field.key, next),
                };
                let options = field.options?.map((option) =>
                  typeof option === "string"
                    ? { value: option, label: option }
                    : option,
                );
                if (
                  options && value &&
                  !options.some((option) => option.value === value)
                )
                  options = [
                    ...options,
                    { value, label: `${value} (previous value)` },
                  ];
                if (field.key === "reimbursement_status" && user.role !== "admin")
                  options = options?.filter((option) =>
                    [
                      "Not applicable", "Pending",
                      ...(protectedExpense ? [value] : []),
                    ].includes(option.value),
                  );
                return (
                  <Grid.Col
                    span={{ base: 12, sm: field.type === "textarea" ? 12 : 6 }}
                    key={field.key}
                  >
                    {configured || field.dropdown ? (
                      <Select
                        {...shared}
                        value={value || null}
                        data={configured?.options ?? (
                          state.record && value
                            ? [{ value, label: `${value} (previous value)` }]
                            : []
                        )}
                        searchable
                        allowDeselect={false}
                        disabled={
                          shared.disabled || editor.dropdowns.isPending ||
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
                          field.type === "money" || field.type === "number"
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
                            : field.type === "number" || field.type === "money"
                              ? "0.01"
                              : undefined
                        }
                        leftSection={field.type === "money" ? "$" : undefined}
                        maxLength={field.type === "url" ? 2000 : 500}
                      />
                    )}
                  </Grid.Col>
                );
              })}
              {editor.customFields.map((field) => (
                <Grid.Col key={field.assignment.id} span={{ base: 12, sm: 6 }}>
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
                      editor.dropdownValues[String(field.assignment.id)] != null
                        ? String(
                            editor.dropdownValues[String(field.assignment.id)],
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
            {draft.kind === "time" && (
              <Paper bg="forest.0" p="md" radius="md">
                <Group justify="space-between">
                  <Text size="sm">Time contribution value</Text>
                  <Text fw={600} c="forest.8">
                    {money(Number(draft.hours) * Number(draft.hourly_rate))}
                  </Text>
                </Group>
              </Paper>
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
            {state.record && (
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
            <Divider />
            <Group justify="space-between">
              {state.record ? (
                <Button
                  variant="subtle"
                  color="red"
                  leftSection={<IconTrash size={16} />}
                  disabled={protectedExpense || editor.save.isPending}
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
                  disabled={
                    protectedExpense ||
                    editor.dropdowns.isPending ||
                    !!editor.dropdowns.error
                  }
                >
                  {state.record ? "Save changes" : "Add record"}
                </Button>
              </Group>
            </Group>
          </Stack>
        </form>
      </Modal>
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
