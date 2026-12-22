import { type ReactNode, useState, useEffect } from "react";
import {
  ActionIcon,
  Box,
  Center,
  Drawer,
  Group,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import {
  IconClockHour4,
  IconReceipt,
  IconLayoutGrid,
  IconDots,
  IconPlus,
  IconUser,
  IconShieldCheck,
  IconTrendingUp,
  IconCube,
  IconLogout,
  IconSearch,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import { brand, mobile } from "../theme";
import type { Kind, User } from "../hooks/types";
import { MountainMark } from "./MountainMark";
import { Contours } from "./MobileHeader";

const routes = [
  { to: "/", label: "Overview", icon: IconLayoutGrid },
  { to: "/time", label: "Time", icon: IconClockHour4 },
  { to: "/expenses", label: "Expenses", icon: IconReceipt },
  { to: "/revenue", label: "Revenue", icon: IconTrendingUp },
  { to: "/events", label: "Events", icon: IconClockHour4 },
  { to: "/transactions", label: "Transactions", icon: IconReceipt },
  { to: "/assets", label: "Assets", icon: IconCube },
  { to: "/admin", label: "Administration", icon: IconShieldCheck },
];
const options = [
  { kind: "time", label: "Log time", icon: IconClockHour4 },
  { kind: "expense", label: "Add expense", icon: IconReceipt },
  { kind: "revenue", label: "Add revenue", icon: IconTrendingUp },
  { kind: "asset", label: "Add asset", icon: IconCube },
] as const;

export function MobileLayout({
  user,
  children,
  onAccount,
  onSearch,
  onAdd,
  onLogout,
  loggingOut,
}: {
  user: User;
  children: ReactNode;
  onAccount: () => void;
  onSearch: () => void;
  onAdd: (kind: Kind) => void;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  const [sheet, show] = useState<"Add record" | "More" | null>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <Box
      mih="100dvh"
      bg={brand.background}
      pos="relative"
      pt="env(safe-area-inset-top)"
      pb="calc(100px + env(safe-area-inset-bottom))"
    >
      <Box
        pos="absolute"
        top={0}
        left={0}
        w="100%"
        h={
          pathname === "/admin"
            ? "calc(74px + env(safe-area-inset-top))"
            : "calc(180px + env(safe-area-inset-top))"
        }
        bg={mobile.green}
        style={{ overflow: "hidden" }}
      >
        <Contours />
      </Box>
      <Group
        component="header"
        px={20}
        h={74}
        pos="relative"
        justify="space-between"
        c={brand.surface}
      >
        <UnstyledButton component={Link} to="/">
          <Group gap={9}>
            <MountainMark width={44} />
            <Text fz={25} style={mobile.heading}>
              Lándar
            </Text>
          </Group>
        </UnstyledButton>
        <Group gap={10}>
          <ActionIcon
            aria-label="Search workspace"
            variant="transparent"
            c={brand.surface}
            size={42}
            onClick={onSearch}
          >
            <IconSearch size={23} />
          </ActionIcon>
          <ActionIcon
            aria-label="Your account"
            radius="xl"
            bg="#ebdbbc"
            c={mobile.green}
            size={36}
            onClick={onAccount}
          >
            <Text fw={700}>{user.name.slice(0, 1)}</Text>
          </ActionIcon>
        </Group>
      </Group>
      <Box
        component="main"
        pos="relative"
        px={16}
        pt={pathname === "/admin" ? 16 : 0}
      >
        {children}
      </Box>
      <Group
        component="nav"
        aria-label="Workspace navigation"
        gap={0}
        px={5}
        w="100%"
        pos="fixed"
        bottom={0}
        left={0}
        bg={brand.surface}
        pb="env(safe-area-inset-bottom)"
        style={{ zIndex: 100, borderTop: mobile.edge }}
      >
        {[
          ...routes.slice(0, 2),
          null,
          routes[2],
          { to: "", label: "More", icon: IconDots },
        ].map((item) => {
          if (!item)
            return (
              <Center w="20%" key="add">
                <ActionIcon
                  aria-label="Quick add"
                  bg={mobile.accent}
                  size={50}
                  radius="xl"
                  onClick={() => show("Add record")}
                >
                  <IconPlus size={26} />
                </ActionIcon>
              </Center>
            );
          const active = item.to
            ? pathname === item.to
            : !routes.slice(0, 3).some((r) => r.to === pathname);
          const icon = (
            <Stack
              gap={4}
              align="center"
              justify="center"
              h={72}
              c={active ? mobile.green : brand.muted}
            >
              <Center
                w={48}
                h={29}
                bg={active ? mobile.sage : undefined}
                style={{ borderRadius: 17 }}
              >
                <item.icon size={22} stroke={active ? 2.2 : 1.8} />
              </Center>
              <Text fz={11.3} lh={1.2} fw={active ? 700 : 500}>
                {item.label}
              </Text>
            </Stack>
          );
          return item.to ? (
            <UnstyledButton
              key={item.to}
              component={Link}
              to={item.to}
              w="20%"
              aria-current={active ? "page" : undefined}
            >
              {icon}
            </UnstyledButton>
          ) : (
            <UnstyledButton key="more" w="20%" onClick={() => show("More")}>
              {icon}
            </UnstyledButton>
          );
        })}
      </Group>
      <Drawer
        opened={!!sheet}
        title={sheet}
        onClose={() => show(null)}
        position="bottom"
        size="auto"
        radius="xl"
        styles={{
          title: { ...mobile.heading, fontSize: 24 },
          content: { maxHeight: "90dvh" },
        }}
      >
        <Stack
          gap={9}
          pb="calc(12px + env(safe-area-inset-bottom))"
          onClick={() => show(null)}
        >
          {sheet === "Add record" ? (
            options.map(({ kind, label, icon: Icon }) => (
              <UnstyledButton
                key={kind}
                style={mobile.card}
                p={14}
                onClick={() => onAdd(kind)}
              >
                <Group>
                  <Icon size={21} />
                  {label}
                </Group>
              </UnstyledButton>
            ))
          ) : (
            <>
              {routes
                .slice(3)
                .filter((r) => r.to !== "/admin" || user.role === "admin")
                .map(({ to, label, icon: Icon }) => (
                  <UnstyledButton
                    key={to}
                    component={Link}
                    to={to}
                    style={mobile.card}
                    p={14}
                  >
                    <Group>
                      <Icon size={21} />
                      {label}
                    </Group>
                  </UnstyledButton>
                ))}
              <UnstyledButton p={13} onClick={onAccount}>
                <Group>
                  <IconUser size={21} />
                  Your account
                </Group>
              </UnstyledButton>
              <UnstyledButton
                p={13}
                c="red.8"
                disabled={loggingOut}
                onClick={onLogout}
              >
                <Group>
                  <IconLogout size={21} />
                  Sign out
                </Group>
              </UnstyledButton>
            </>
          )}
        </Stack>
      </Drawer>
    </Box>
  );
}
