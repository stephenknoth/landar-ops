import {
  ActionIcon,
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { dropdownAreas } from "../hooks/dropdowns";
import { useDropdownEditor } from "../hooks/useDropdowns";
import type {
  DropdownAssignmentInput,
  DropdownList,
  Kind,
} from "../hooks/types";

export function DropdownEditor({
  dropdown,
  onClose,
}: {
  dropdown?: DropdownList;
  onClose: () => void;
}) {
  const form = useDropdownEditor(dropdown, onClose);
  return (
    <>
      <Modal
        opened
        onClose={form.close}
        title={dropdown ? "Manage dropdown list" : "Create dropdown list"}
        size="xl"
        centered
        closeOnClickOutside={false}
        closeOnEscape={!form.save.isPending}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            form.save.mutate();
          }}
        >
          <Stack gap="lg">
            <Group align="flex-end">
              <TextInput
                label="List name"
                placeholder="e.g. Department"
                required
                maxLength={120}
                value={form.draft.name}
                onChange={(event) => form.setName(event.currentTarget.value)}
                disabled={form.save.isPending}
                flex={1}
              />
              <Switch
                label="Active list"
                checked={form.draft.active}
                onChange={(event) =>
                  form.setActive(event.currentTarget.checked)
                }
                disabled={form.save.isPending}
                mb={8}
              />
            </Group>
            <Text size="sm" c="dimmed">
              Reuse one list in several areas. Archived lists, choices, and
              fields remain readable on existing records.
            </Text>
            <Divider />
            <Group justify="space-between">
              <Text fw={600}>Choices</Text>
              <Button
                variant="light"
                size="xs"
                leftSection={<IconPlus size={14} />}
                onClick={form.addOption}
                disabled={
                  form.save.isPending || form.draft.options.length >= 100
                }
              >
                Add choice
              </Button>
            </Group>
            {!form.draft.options.length && (
              <Text size="sm" c="dimmed">
                Add the choices people can select.
              </Text>
            )}
            {form.draft.options.map((option, index) => (
              <Paper key={option.id ?? `new-${index}`} withBorder p="sm">
                <Group align="flex-end" gap="sm">
                  <TextInput
                    label={`Choice ${index + 1}`}
                    required
                    maxLength={120}
                    value={option.label}
                    onChange={(event) =>
                      form.updateOption(index, {
                        label: event.currentTarget.value,
                      })
                    }
                    disabled={form.save.isPending}
                    flex={1}
                    miw={160}
                  />
                  <NumberInput
                    label="Display order"
                    min={0}
                    max={10000}
                    allowDecimal={false}
                    w={110}
                    value={option.sort_order}
                    onChange={(value) =>
                      form.updateOption(index, {
                        sort_order: typeof value === "number" ? value : 0,
                      })
                    }
                    disabled={form.save.isPending}
                  />
                  <Switch
                    label="Active"
                    checked={option.active}
                    onChange={(event) =>
                      form.updateOption(index, {
                        active: event.currentTarget.checked,
                      })
                    }
                    disabled={form.save.isPending}
                    mb={8}
                  />
                  {!option.id && (
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Remove new choice ${index + 1}`}
                      onClick={() => form.removeOption(index)}
                      disabled={form.save.isPending}
                      mb={4}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Paper>
            ))}
            <Text size="xs" c="dimmed">
              Lower display orders appear first. Rename choices freely; turn off
              Active to archive a saved choice.
            </Text>
            <Divider />
            <Group justify="space-between">
              <Text fw={600}>Where this list appears</Text>
              <Button
                variant="light"
                size="xs"
                leftSection={<IconPlus size={14} />}
                onClick={form.addAssignment}
                disabled={
                  form.save.isPending || form.draft.assignments.length >= 50
                }
              >
                Assign to an area
              </Button>
            </Group>
            {!form.draft.assignments.length && (
              <Text size="sm" c="dimmed">
                Assign the list to an area to show it on record forms.
              </Text>
            )}
            {form.draft.assignments.map((assignment, index) => (
              <Paper key={assignment.id ?? `new-${index}`} withBorder p="md">
                <Stack gap="sm">
                  <Group align="flex-end">
                    <Select
                      label="Area"
                      data={dropdownAreas}
                      value={assignment.kind}
                      allowDeselect={false}
                      onChange={(value) => {
                        if (value)
                          form.updateAssignment(index, { kind: value as Kind });
                      }}
                      disabled={!!assignment.id || form.save.isPending}
                      flex={1}
                      miw={160}
                    />
                    <Select
                      label="Placement"
                      data={[
                        { value: "custom", label: "Add a custom field" },
                        {
                          value:
                            assignment.kind === "revenue"
                              ? "revenue_stream"
                              : "category",
                          label:
                            assignment.kind === "revenue"
                              ? "Use existing Revenue stream"
                              : "Use existing Category",
                        },
                      ]}
                      value={assignment.target_field ?? "custom"}
                      allowDeselect={false}
                      onChange={(value) =>
                        form.updateAssignment(index, {
                          target_field:
                            value === "custom"
                              ? null
                              : (value as DropdownAssignmentInput["target_field"]),
                        })
                      }
                      disabled={!!assignment.id || form.save.isPending}
                      flex={1}
                      miw={200}
                    />
                    {!assignment.id && (
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Remove new assignment ${index + 1}`}
                        onClick={() => form.removeAssignment(index)}
                        disabled={form.save.isPending}
                        mb={4}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    )}
                  </Group>
                  <Group align="flex-end">
                    <TextInput
                      label="Field label"
                      required
                      maxLength={120}
                      value={assignment.label}
                      onChange={(event) =>
                        form.updateAssignment(index, {
                          label: event.currentTarget.value,
                        })
                      }
                      disabled={form.save.isPending}
                      flex={1}
                      miw={160}
                    />
                    <NumberInput
                      label="Custom field order"
                      min={0}
                      max={10000}
                      allowDecimal={false}
                      w={145}
                      value={assignment.sort_order}
                      onChange={(value) =>
                        form.updateAssignment(index, {
                          sort_order: typeof value === "number" ? value : 0,
                        })
                      }
                      disabled={
                        !!assignment.target_field || form.save.isPending
                      }
                    />
                  </Group>
                  <Group>
                    <Switch
                      label="Active field"
                      checked={assignment.active}
                      onChange={(event) =>
                        form.updateAssignment(index, {
                          active: event.currentTarget.checked,
                        })
                      }
                      disabled={form.save.isPending}
                    />
                    <Switch
                      label="Required"
                      checked={!!assignment.target_field || assignment.required}
                      onChange={(event) =>
                        form.updateAssignment(index, {
                          required: event.currentTarget.checked,
                        })
                      }
                      disabled={
                        !!assignment.target_field || form.save.isPending
                      }
                    />
                  </Group>
                  <Text size="xs" c="dimmed">
                    {assignment.target_field
                      ? "Existing values remain readable. New selections use this list's active choices."
                      : "Added fields appear after the standard fields. Existing records can keep an unassigned required field."}{" "}
                    {assignment.id
                      ? "To move this field, archive it and add another assignment."
                      : ""}
                  </Text>
                </Stack>
              </Paper>
            ))}
            {form.save.error && (
              <Alert color="red" title="Could not save dropdown">
                {form.save.error.message}
              </Alert>
            )}
            <Text size="xs" c="dimmed">
              Creation and configuration changes are recorded in Activity
              history.
            </Text>
            <Group justify="flex-end">
              <Button
                variant="default"
                onClick={form.close}
                disabled={form.save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" loading={form.save.isPending}>
                Save dropdown list
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
      <Modal
        opened={form.confirmDiscard}
        onClose={() => form.setConfirmDiscard(false)}
        title="Discard dropdown changes?"
        centered
      >
        <Text size="sm" mb="lg">
          Your unsaved list changes will be discarded.
        </Text>
        <Group justify="flex-end">
          <Button
            variant="default"
            onClick={() => form.setConfirmDiscard(false)}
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
