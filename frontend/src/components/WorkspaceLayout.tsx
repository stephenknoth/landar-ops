import type { ReactNode } from "react";
import {
  AppShell,
  Avatar,
  Box,
  Burger,
  Button,
  Divider,
  Group,
  Kbd,
  Menu,
  NavLink,
  Stack,
  Text,
  ThemeIcon,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure, useHotkeys } from "@mantine/hooks";
import {
  IconArrowUpRight,
  IconCalendar,
  IconChevronDown,
  IconClock,
  IconCube,
  IconLayoutDashboard,
  IconLogout,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconSettings,
  IconShieldCheck,
  IconTrendingUp,
  IconUser,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import { AccountModal } from "./AccountModal";
import { GlobalSearch } from "./GlobalSearch";
import type { BusinessRecord, Kind, User } from "../hooks/types";

export function WorkspaceLayout({
  user,
  children,
  onAdd,
  onSelect,
  onLogout,
  loggingOut,
}: {
  user: User;
  children: ReactNode;
  onAdd: (kind: Kind) => void;
  onSelect: (record: BusinessRecord) => void;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  const [opened, { toggle, close }] = useDisclosure();
  const [account, accountActions] = useDisclosure();
  const [search, searchActions] = useDisclosure();
  useHotkeys([["mod+k", () => searchActions.open()]]);
  const location = useLocation();
  const links = [
    { to: "/", label: "Overview", icon: IconLayoutDashboard },
    { to: "/time", label: "Time tracker", icon: IconClock },
    { to: "/expenses", label: "Expenses", icon: IconReceipt },
    { to: "/revenue", label: "Revenue", icon: IconTrendingUp },
    { to: "/assets", label: "Asset register", icon: IconCube },
  ];
  const active =
    links.find((link) => link.to === location.pathname)?.label ??
    "Administration";
  return (
    <AppShell
      header={{ height: 76 }}
      navbar={{ width: 235, breakpoint: "sm", collapsed: { mobile: !opened } }}
      padding={{ base: "md", md: 30 }}
      styles={{
        main: { background: "#f7f7fa" },
        navbar: {
          background: "#28273e",
          border: 0,
          color: "#e7e3f1",
          display: "block",
          overflowY: "auto",
          overscrollBehaviorY: "contain",
        },
        header: { borderColor: "#ebe9f0" },
      }}
    >
      <AppShell.Navbar p={20} aria-label="Workspace navigation" tabIndex={0}>
        <Box mih="100%" style={{ display: "flex", flexDirection: "column" }}>
          <Box
            component={Link}
            to="/"
            mt={9}
            mb={46}
            px={8}
            style={{ textDecoration: "none", color: "white" }}
          >
            <Group gap={9}>
              <ThemeIcon size={31} radius={9} color="#a98ae5">
                <IconArrowUpRight size={23} />
              </ThemeIcon>
              <Text fw={650} size="27px" lts={-1}>
                lándar
                <Text span c="#b99ae9">
                  .
                </Text>
              </Text>
            </Group>
          </Box>
          <Box px={11} mb={12}>
            <Text size="9px" c="#8e89a3" fw={600} lts={1.7}>
              WORKSPACE
            </Text>
          </Box>
          <Stack gap={5}>
            {links.map((link) => (
              <NavLink
                key={link.to}
                component={Link}
                to={link.to}
                label={link.label}
                active={location.pathname === link.to}
                onClick={close}
                leftSection={<link.icon size={18} stroke={1.5} />}
                rightSection={
                  location.pathname === link.to ? (
                    <Box
                      w={5}
                      h={5}
                      bg="#c5abf2"
                      style={{ borderRadius: "50%" }}
                    />
                  ) : undefined
                }
                styles={{
                  root: {
                    borderRadius: 8,
                    padding: "12px 13px",
                    color:
                      location.pathname === link.to ? "#e9d9ff" : "#aaa5bd",
                    background:
                      location.pathname === link.to ? "#403650" : "transparent",
                  },
                  label: {
                    fontSize: 13,
                    fontWeight: location.pathname === link.to ? 500 : 400,
                  },
                }}
              />
            ))}
          </Stack>
          {user.role === "admin" && (
            <>
              <Divider color="#403c52" my={25} />
              <Text px={11} size="9px" c="#8e89a3" fw={600} lts={1.7} mb={12}>
                MANAGEMENT
              </Text>
              <NavLink
                component={Link}
                to="/admin"
                onClick={close}
                label="Administration"
                leftSection={<IconShieldCheck size={18} stroke={1.5} />}
                active={location.pathname === "/admin"}
                styles={{
                  root: {
                    borderRadius: 8,
                    padding: "12px 13px",
                    color:
                      location.pathname === "/admin" ? "#e9d9ff" : "#aaa5bd",
                    background:
                      location.pathname === "/admin"
                        ? "#403650"
                        : "transparent",
                  },
                  label: { fontSize: 13 },
                }}
              />
            </>
          )}
          <Box mt="auto">
            <Box
              p={16}
              mt={35}
              mb={25}
              bg="#333047"
              style={{ borderRadius: 11 }}
            >
              <Text size="xs" c="#e3dbea" fw={500}>
                Make a little progress.
              </Text>
              <Text size="11px" c="#a49ab5" mt={7} lh={1.7}>
                The small things you track today build the business of tomorrow.
              </Text>
              <Menu position="top-start" withinPortal>
                <Menu.Target>
                  <Button
                    mt={14}
                    size="xs"
                    fullWidth
                    variant="light"
                    color="violet"
                    leftSection={<IconPlus size={13} />}
                    styles={{
                      root: { background: "#4e3e63", color: "#e1c8ff" },
                    }}
                  >
                    Quick add
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  {(["time", "expense", "revenue", "asset"] as const).map(
                    (kind) => (
                      <Menu.Item
                        key={kind}
                        onClick={() => {
                          onAdd(kind);
                          close();
                        }}
                      >
                        Add {kind === "time" ? "time entry" : kind}
                      </Menu.Item>
                    ),
                  )}
                </Menu.Dropdown>
              </Menu>
            </Box>
            <Divider color="#403c52" mb={20} />
            <Group gap={10} px={5}>
              <Avatar radius="xl" size={32} bg="#574564" c="#ecdaf8">
                L
              </Avatar>
              <Box>
                <Text size="xs" c="#e3dbea" fw={500}>
                  Lándar workspace
                </Text>
                <Text size="9px" c="#8e89a3" mt={3}>
                  BUSINESS OPERATIONS
                </Text>
              </Box>
            </Group>
          </Box>
        </Box>
      </AppShell.Navbar>
      <AppShell.Header>
        <Group
          h="100%"
          justify="space-between"
          px={{ base: "md", md: 32 }}
          gap="sm"
        >
          <Group gap="md">
            <Burger
              aria-label={opened ? "Close navigation" : "Open navigation"}
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
            />
            <Text size="xs" c="dimmed" visibleFrom="md">
              Workspace{" "}
              <Text span c="#b5b1c1" mx={10}>
                /
              </Text>
              <Text span c="#484159" fw={500}>
                {active}
              </Text>
            </Text>
          </Group>
          <Group gap="md">
            <Tooltip label="Search workspace (Ctrl/⌘ K)">
              <UnstyledButton
                onClick={searchActions.open}
                aria-label="Search workspace"
              >
                <Group gap={8}>
                  <IconSearch size={17} color="#9790a5" />
                  <Text visibleFrom="lg" size="xs" c="dimmed">
                    Search anything…
                  </Text>
                  <Kbd visibleFrom="lg" size="xs">
                    ⌘ K
                  </Kbd>
                </Group>
              </UnstyledButton>
            </Tooltip>
            <Divider orientation="vertical" h={22} visibleFrom="md" />
            <Group gap={7} visibleFrom="lg">
              <IconCalendar size={15} color="#9891a4" />
              <Text size="xs" c="dimmed">
                {new Date().toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </Text>
            </Group>
            <Menu position="bottom-end" width={235} shadow="md">
              <Menu.Target>
                <UnstyledButton aria-label="Account menu">
                  <Group gap={9}>
                    <Avatar size={33} radius="xl" color="violet">
                      {user.name.slice(0, 1)}
                    </Avatar>
                    <Box visibleFrom="md">
                      <Text size="xs" fw={500}>
                        {user.name}
                      </Text>
                      <Text size="10px" c="dimmed" mt={2}>
                        {user.role === "admin" ? "Administrator" : "Member"}
                      </Text>
                    </Box>
                    <IconChevronDown size={12} color="#8c849b" />
                  </Group>
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{user.email}</Menu.Label>
                <Menu.Item
                  leftSection={<IconUser size={15} />}
                  onClick={accountActions.open}
                >
                  Your account
                </Menu.Item>
                {user.role === "admin" && (
                  <Menu.Item
                    component={Link}
                    to="/admin"
                    leftSection={<IconSettings size={15} />}
                  >
                    Administration
                  </Menu.Item>
                )}
                <Menu.Divider />
                <Menu.Item
                  color="red"
                  leftSection={<IconLogout size={15} />}
                  disabled={loggingOut}
                  onClick={onLogout}
                >
                  Sign out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <Box maw={1560} mx="auto">
          {children}
        </Box>
      </AppShell.Main>
      {account && <AccountModal user={user} onClose={accountActions.close} />}
      {search && (
        <GlobalSearch onClose={searchActions.close} onSelect={onSelect} />
      )}
    </AppShell>
  );
}
