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
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure, useHotkeys } from "@mantine/hooks";
import {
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
import { MountainMark } from "./MountainMark";
import { brand } from "../theme";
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
        main: { background: brand.background },
        navbar: {
          background: brand.sidebar,
          border: 0,
          color: brand.sidebarText,
          display: "block",
          overflowY: "auto",
          overscrollBehaviorY: "contain",
        },
        header: { borderColor: brand.border, background: brand.surface },
      }}
    >
      <AppShell.Navbar p={20} aria-label="Workspace navigation" tabIndex={0}>
        <Box mih="100%" style={{ display: "flex", flexDirection: "column" }}>
          <Box
            component={Link}
            to="/"
            mt={9}
            mb={36}
            px={8}
            style={{ textDecoration: "none", color: brand.sidebarText }}
          >
            <Group gap={12}>
              <MountainMark width={48} />
              <Text ff={brand.heading} fw={800} size="29px" lts={-1}>
                Lándar
              </Text>
            </Group>
          </Box>
          <Box px={11} mb={12}>
            <Text size="9px" c={brand.sidebarMuted} fw={600} lts={1.7}>
              BASECAMP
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
                      bg={brand.sand}
                      style={{ borderRadius: "50%" }}
                    />
                  ) : undefined
                }
                styles={{
                  root: {
                    borderRadius: 5,
                    padding: "12px 13px",
                    color:
                      location.pathname === link.to
                        ? brand.sidebarText
                        : brand.sidebarMuted,
                    background:
                      location.pathname === link.to
                        ? brand.sidebarActive
                        : "transparent",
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
              <Divider color={brand.sidebarActive} my={25} />
              <Text
                px={11}
                size="9px"
                c={brand.sidebarMuted}
                fw={600}
                lts={1.7}
                mb={12}
              >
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
                    borderRadius: 5,
                    padding: "12px 13px",
                    color:
                      location.pathname === "/admin"
                        ? brand.sidebarText
                        : brand.sidebarMuted,
                    background:
                      location.pathname === "/admin"
                        ? brand.sidebarActive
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
              mt={28}
              mb={25}
              bg={brand.sidebarPanel}
              style={{ borderRadius: 6 }}
            >
              <Text size="21px" c={brand.sidebarText} ff={brand.serif} lh={1.2}>
                Everything is better outside.
              </Text>
              <Text size="11px" c={brand.sidebarMuted} mt={10} lh={1.7}>
                Keep things in order. Make more room for the outdoors.
              </Text>
              <Menu position="top-start" withinPortal>
                <Menu.Target>
                  <Button
                    mt={14}
                    size="xs"
                    fullWidth
                    variant="light"
                    color="forest"
                    leftSection={<IconPlus size={13} />}
                    styles={{
                      root: { background: "#48533e", color: brand.sidebarText },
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
            <Divider color={brand.sidebarActive} mb={20} />
            <Group gap={10} px={5}>
              <Box
                p={5}
                bg={brand.sidebarActive}
                c={brand.sidebarText}
                style={{ borderRadius: 4 }}
              >
                <MountainMark width={24} />
              </Box>
              <Box>
                <Text size="xs" c={brand.sidebarText} fw={500}>
                  Lándar workspace
                </Text>
                <Text size="9px" c={brand.sidebarMuted} mt={3}>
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
              Basecamp{" "}
              <Text span c="gray.5" mx={10}>
                /
              </Text>
              <Text span c={brand.ink} fw={500}>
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
                  <IconSearch size={17} color={brand.muted} />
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
              <IconCalendar size={15} color={brand.muted} />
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
                    <Avatar size={33} radius="xl" color="forest">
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
                    <IconChevronDown size={12} color={brand.muted} />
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
