import { Box, Group, Paper, Text, ThemeIcon } from "@mantine/core";
import type { TablerIcon } from "@tabler/icons-react";

export function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  color = "forest",
}: {
  label: string;
  value: string;
  detail: string;
  icon: TablerIcon;
  color?: string;
}) {
  return (
    <Paper p={22} h="100%">
      <Group justify="space-between" align="flex-start">
        <Text size="xs" c="dimmed" fw={500}>
          {label}
        </Text>
        <ThemeIcon variant="light" color={color} size={34} radius="md">
          <Icon size={18} stroke={1.7} />
        </ThemeIcon>
      </Group>
      <Box mt={10}>
        <Text fw={600} size="28px" lts={-1} c="#262b24">
          {value}
        </Text>
        <Text size="xs" c="dimmed" mt={8}>
          {detail}
        </Text>
      </Box>
    </Paper>
  );
}
