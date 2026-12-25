import { ErrorBoundary } from "../components/ErrorBoundary";
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Skeleton,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import {
  IconAdjustments,
  IconCreditCard,
  IconListDetails,
  IconArrowUpRight,
  IconHistory,
  IconPlus,
  IconSearch,
  IconShieldCheck,
  IconUsers,
} from "@tabler/icons-react";
import { useAdmin } from "../hooks/useAdmin";
import { useAdminPage } from "../hooks/useAdminPage";
import { UserEditor } from "../components/UserEditor";
import { PaymentMethodsPanel } from "../components/PaymentMethodsPanel";
import { DropdownsPanel } from "../components/DropdownsPanel";
import type { User } from "../hooks/types";

export function AdminPage({ user }: { user: User }) {
  const state = useAdmin();
  const page = useAdminPage();
  const users = (state.users.data ?? []).filter((item) =>
    `${item.name} ${item.email}`
      .toLowerCase()
      .includes(page.search.toLowerCase()),
  );
  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <Box>
          <Title order={1} size={24}>
            Administration
          </Title>
        </Box>
        <Badge
          color="forest"
          variant="light"
          leftSection={<IconShieldCheck size={13} />}
          tt="none"
        >
          Administrator access
        </Badge>
      </Group>
      <Tabs defaultValue="users" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="users" leftSection={<IconUsers size={16} />}>
            Users
          </Tabs.Tab>
          <Tabs.Tab
            value="payment-methods"
            leftSection={<IconCreditCard size={16} />}
          >
            Payment methods
          </Tabs.Tab>
          <Tabs.Tab
            value="dropdowns"
            leftSection={<IconListDetails size={16} />}
          >
            Dropdown lists
          </Tabs.Tab>
          <Tabs.Tab value="activity" leftSection={<IconHistory size={16} />}>
            Activity history
          </Tabs.Tab>
          <Tabs.Tab
            value="workspace"
            leftSection={<IconAdjustments size={16} />}
          >
            Workspace
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="users">
          <Paper p={0}>
            <Group p="md" justify="space-between">
              <Box>
                <Text fw={600}>Users</Text>
                <Text size="xs" c="dimmed" mt={5}>
                  {state.users.data?.filter((item) => item.active).length ?? 0}{" "}
                  active users
                </Text>
              </Box>
              <Button
                leftSection={<IconPlus size={16} />}
                onClick={() => page.setEditor({})}
              >
                Add user
              </Button>
            </Group>
            <TextInput
              mx="md"
              mb="lg"
              maw={340}
              aria-label="Search users"
              placeholder="Search by name or email…"
              leftSection={<IconSearch size={15} />}
              value={page.search}
              onChange={(event) => page.setSearch(event.currentTarget.value)}
            />
            {state.users.isPending ? (
              <Skeleton h={150} m="md" />
            ) : state.users.error ? (
              <Alert color="red" m="md">
                {state.users.error.message}
              </Alert>
            ) : (
              <Box px="md" pb="md">
                <Table.ScrollContainer minWidth={600}>
                  <Table>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Name</Table.Th>
                        <Table.Th>Email</Table.Th>
                        <Table.Th>Role</Table.Th>
                        <Table.Th>Status</Table.Th>
                        <Table.Th />
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {users.map((item) => (
                        <Table.Tr key={item.id}>
                          <Table.Td>
                            <Group gap="sm">
                              <Avatar
                                radius="md"
                                size={34}
                                color={
                                  item.role === "admin" ? "forest" : "stone"
                                }
                              >
                                {item.name.slice(0, 1)}
                              </Avatar>
                              <Text fw={500} size="sm">
                                {item.name}
                                {item.id === user.id && (
                                  <Text span c="dimmed" size="xs">
                                    {" "}
                                    (you)
                                  </Text>
                                )}
                              </Text>
                            </Group>
                          </Table.Td>
                          <Table.Td>{item.email}</Table.Td>
                          <Table.Td>
                            <Badge
                              variant="light"
                              color={item.role === "admin" ? "forest" : "gray"}
                              tt="none"
                              fw={500}
                            >
                              {item.role === "admin"
                                ? "Administrator"
                                : "Member"}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Badge
                              variant="dot"
                              color={item.active ? "forest" : "gray"}
                              tt="none"
                              fw={500}
                            >
                              {item.active ? "Active" : "Inactive"}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Button
                              variant="subtle"
                              size="xs"
                              rightSection={<IconArrowUpRight size={14} />}
                              onClick={() => page.setEditor({ user: item })}
                            >
                              Manage
                            </Button>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
                {!users.length && (
                  <Text py="md" c="dimmed" ta="center" size="sm">
                    No users match this search.
                  </Text>
                )}
              </Box>
            )}
          </Paper>
        </Tabs.Panel>
        <Tabs.Panel value="payment-methods">
          <PaymentMethodsPanel />
        </Tabs.Panel>
        <Tabs.Panel value="dropdowns">
          <DropdownsPanel />
        </Tabs.Panel>
        <Tabs.Panel value="activity">
          <Paper>
            <Text fw={600}>Activity history</Text>
            <Text c="dimmed" size="xs" mt={5} mb="lg">
              Latest 100 changes
            </Text>
            {state.audit.isPending ? (
              <Skeleton height={180} />
            ) : state.audit.error ? (
              <Alert color="red">{state.audit.error.message}</Alert>
            ) : (
              <Table.ScrollContainer minWidth={650}>
                <Table>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>When</Table.Th>
                      <Table.Th>Action</Table.Th>
                      <Table.Th>Person</Table.Th>
                      <Table.Th>Target</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {state.audit.data?.map((item) => (
                      <Table.Tr key={item.id}>
                        <Table.Td>
                          <Text size="xs" c="dimmed">
                            {new Date(item.created_at).toLocaleString()}
                          </Text>
                        </Table.Td>
                        <Table.Td>{item.action}</Table.Td>
                        <Table.Td>
                          <Text size="xs">{item.actor}</Text>
                        </Table.Td>
                        <Table.Td>{item.target}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Paper>
        </Tabs.Panel>
        <Tabs.Panel value="workspace">
          <Paper maw={750}>
            <Text fw={600} mb="sm">
              Workspace configuration
            </Text>
            <Table>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td>Currency</Table.Td>
                  <Table.Td>USD</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Roles</Table.Td>
                  <Table.Td>Administrator, member</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Business records</Table.Td>
                  <Table.Td>Shared viewing and editing</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Reimbursement decisions</Table.Td>
                  <Table.Td>Administrators only</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>Google Sheets sync</Table.Td>
                  <Table.Td>Disabled</Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Paper>
        </Tabs.Panel>
      </Tabs>
      {page.editor && (
        <ErrorBoundary onClose={() => page.setEditor(null)}>
          <UserEditor
            user={page.editor.user}
            currentUser={user}
            onClose={() => page.setEditor(null)}
          />
        </ErrorBoundary>
      )}
    </Stack>
  );
}
