import {
  Alert,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
  Text,
} from "@mantine/core";
import { useAccount } from "../hooks/useAccount";
import type { User } from "../hooks/types";

export function AccountModal({
  user,
  onClose,
}: {
  user: User;
  onClose: () => void;
}) {
  const form = useAccount(onClose);
  return (
    <Modal opened title="Your account" onClose={onClose} centered>
      <Stack>
        <Text fw={600}>{user.name}</Text>
        <Text size="sm" c="dimmed">
          {user.email} · {user.role === "admin" ? "Administrator" : "Member"}
        </Text>
        <Text size="sm" mt="sm">
          Change your password
        </Text>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            form.save.mutate();
          }}
        >
          <Stack gap="lg">
            <PasswordInput
              label="Current password"
              autoComplete="current-password"
              required
              value={form.current}
              onChange={(event) => form.setCurrent(event.currentTarget.value)}
            />
            <PasswordInput
              label="New password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={256}
              description="At least 12 characters"
              value={form.password}
              onChange={(event) => form.setPassword(event.currentTarget.value)}
            />
            {form.save.error && (
              <Alert color="red">{form.save.error.message}</Alert>
            )}
            <Group justify="flex-end">
              <Button variant="default" onClick={onClose}>
                Close
              </Button>
              <Button type="submit" loading={form.save.isPending}>
                Update password
              </Button>
            </Group>
          </Stack>
        </form>
      </Stack>
    </Modal>
  );
}
