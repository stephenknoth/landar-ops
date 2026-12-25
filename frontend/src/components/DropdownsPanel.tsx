import { ErrorBoundary } from "./ErrorBoundary";
import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { IconPlus, IconSearch } from "@tabler/icons-react";
import { dropdownAreas } from "../hooks/dropdowns";
import { useDropdownsPage } from "../hooks/useDropdowns";
import { DropdownEditor } from "./DropdownEditor";

export function DropdownsPanel() {
  const state = useDropdownsPage();
  return (
    <>
      <Paper p="md">
        <Group justify="space-between" mb="sm">
          <Text fw={600}>Dropdown lists</Text>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => state.setEditor({})}
          >
            Create dropdown list
          </Button>
        </Group>
        <Text c="dimmed" size="sm" mb="md">
          Create reusable choices and assign them to Time, Expenses, Revenue, or
          Assets.
        </Text>
        <TextInput
          aria-label="Search dropdown lists"
          placeholder="Search lists or field labels…"
          leftSection={<IconSearch size={15} />}
          value={state.search}
          onChange={(event) => state.setSearch(event.currentTarget.value)}
          maw={360}
          mb="md"
        />
        {state.catalog.isPending ? (
          <Skeleton h={120} />
        ) : state.catalog.error ? (
          <Alert color="red">
            {state.catalog.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.catalog.refetch()}
            >
              Retry
            </Button>
          </Alert>
        ) : (
          <>
            <Table.ScrollContainer minWidth={620}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>List</Table.Th>
                    <Table.Th>Active choices</Table.Th>
                    <Table.Th>Assigned fields</Table.Th>
                    <Table.Th>Status</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {state.filtered.map((dropdown) => (
                    <Table.Tr key={dropdown.id}>
                      <Table.Td>
                        <Text size="sm" fw={500}>
                          {dropdown.name}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {
                          dropdown.options.filter((option) => option.active)
                            .length
                        }
                      </Table.Td>
                      <Table.Td>
                        <Stack gap={3}>
                          {dropdown.assignments.map((assignment) => (
                            <Text
                              size="xs"
                              c={assignment.active ? undefined : "dimmed"}
                              key={assignment.id}
                            >
                              {
                                dropdownAreas.find(
                                  (area) => area.value === assignment.kind,
                                )?.label
                              }{" "}
                              · {assignment.label}
                              {assignment.active ? "" : " (archived)"}
                            </Text>
                          ))}
                          {!dropdown.assignments.length && (
                            <Text size="xs" c="dimmed">
                              Unassigned
                            </Text>
                          )}
                        </Stack>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          variant="dot"
                          color={dropdown.active ? "forest" : "gray"}
                          tt="none"
                        >
                          {dropdown.active ? "Active" : "Archived"}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="subtle"
                          size="xs"
                          onClick={() => state.setEditor({ dropdown })}
                        >
                          Manage
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {!state.filtered.length && (
              <Text c="dimmed" size="sm" py="md">
                {state.search
                  ? "No matching dropdown lists."
                  : "No dropdown lists yet. Create a list to get started."}
              </Text>
            )}
          </>
        )}
      </Paper>
      {state.editor && (
        <ErrorBoundary onClose={() => state.setEditor(null)}>
          <DropdownEditor
            dropdown={state.editor.dropdown}
            onClose={() => state.setEditor(null)}
          />
        </ErrorBoundary>
      )}
    </>
  );
}
