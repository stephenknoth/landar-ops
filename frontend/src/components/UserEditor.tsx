import {
  Alert,
  Button,
  Group,
  Modal,
  PasswordInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useUserEditor } from "../hooks/useUserEditor";
import type { User } from "../hooks/types";

export function UserEditor({
  user,
  currentUser,
  onClose,
}: {
  user?: User;
  currentUser: User;
  onClose: () => void;
}) {
  const form = useUserEditor(user, onClose);
  return (
    <Modal
      opened
      onClose={onClose}
      title={<Text fw={600}>{user ? "Manage user" : "Add a teammate"}</Text>}
      centered
      closeOnClickOutside={false}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit().catch(() => undefined);
        }}
      >
        <Stack gap="lg">
          <Text size="sm" c="dimmed">
            {user
              ? "Update this person’s account and workspace access."
              : "Create an account and share the initial password with your teammate securely."}
          </Text>
          <TextInput
            label="Full name"
            required
            value={form.name}
            maxLength={120}
            onChange={(event) => form.setName(event.currentTarget.value)}
          />
          <TextInput
            label="Email address"
            type="email"
            required
            autoComplete="off"
            value={form.email}
            onChange={(event) => form.setEmail(event.currentTarget.value)}
          />
          <Select
            label="Role"
            data={[
              { value: "member", label: "Member" },
              { value: "admin", label: "Administrator" },
            ]}
            value={form.role}
            allowDeselect={false}
            disabled={user?.id === currentUser.id}
            onChange={(value) =>
              form.setRole(value === "admin" ? "admin" : "member")
            }
          />
          <Alert color="forest" variant="light">
            <Text size="xs">
              {form.role === "admin"
                ? "Admins can manage users, review reimbursements, and view activity history."
                : "Members can view and edit shared business records. Admins handle reimbursement decisions."}
            </Text>
          </Alert>
          <PasswordInput
            label={user ? "Reset password" : "Initial password"}
            description={
              user
                ? "Leave blank to keep the current password. Resetting signs out existing sessions."
                : "At least 12 characters. Users can change it in their account menu."
            }
            required={!user}
            minLength={12}
            maxLength={256}
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => form.setPassword(event.currentTarget.value)}
          />
          {user && (
            <Switch
              label="Account active"
              description="Inactive users cannot sign in; their records stay available."
              checked={form.active}
              disabled={user.id === currentUser.id}
              onChange={(event) => form.setActive(event.currentTarget.checked)}
            />
          )}
          {form.save.error && (
            <Alert color="red">{form.save.error.message}</Alert>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={form.save.isPending}>
              {user ? "Save user" : "Create user"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
