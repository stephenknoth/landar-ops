import {
  Alert,
  Button,
  Group,
  Modal,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconArrowUpRight, IconSearch } from "@tabler/icons-react";
import { useGlobalSearch } from "../hooks/useGlobalSearch";
import { recordTitle, recordValue } from "../hooks/format";
import type { BusinessRecord } from "../hooks/types";

export function GlobalSearch({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (record: BusinessRecord) => void;
}) {
  const state = useGlobalSearch();
  return (
    <Modal
      opened
      onClose={onClose}
      title="Search your workspace"
      size="lg"
      centered
    >
      <Stack>
        <TextInput
          data-autofocus
          placeholder="Search people, projects, vendors, assets…"
          aria-label="Search all business records"
          leftSection={<IconSearch size={17} />}
          value={state.query}
          onChange={(event) => state.setQuery(event.currentTarget.value)}
        />
        {state.records.error && (
          <Alert color="red">{state.records.error.message}</Alert>
        )}
        {state.matches.map((record) => (
          <Button
            key={record.id}
            variant="default"
            h="auto"
            p="md"
            justify="space-between"
            rightSection={<IconArrowUpRight size={16} />}
            onClick={() => {
              onClose();
              onSelect(record);
            }}
          >
            <Group>
              <div>
                <Text size="sm" fw={500} ta="left">
                  {recordTitle(record)}
                </Text>
                <Text size="xs" c="dimmed" tt="capitalize" mt={4} ta="left">
                  {record.data.kind} · {recordValue(record)}
                </Text>
              </div>
            </Group>
          </Button>
        ))}
        <Text c="dimmed" size="sm" py="md" ta="center">
          {!state.query.trim()
            ? "Everything in one place. Start typing to find it."
            : !state.matches.length
              ? "No records match your search."
              : "Showing up to 10 matching records."}
        </Text>
      </Stack>
    </Modal>
  );
}
