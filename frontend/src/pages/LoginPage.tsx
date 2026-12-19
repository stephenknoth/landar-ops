import {
  Alert,
  BackgroundImage,
  Box,
  Button,
  Group,
  Overlay,
  PasswordInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMobile } from "../hooks/useMobile";
import { IconMail, IconLock, IconArrowRight } from "@tabler/icons-react";
import { MountainMark } from "../components/MountainMark";
import { useLoginForm } from "../hooks/useLoginForm";
import type { UserInput } from "../hooks/types";
import { brand, mobile } from "../theme";
import basecamp from "../theme/assets/basecamp.jpg";

export function LoginPage({
  setup,
  pending,
  error,
  onSubmit,
}: {
  setup: boolean;
  pending: boolean;
  error: Error | null;
  onSubmit: (input: UserInput) => Promise<unknown>;
}) {
  const phone = useMobile();
  const form = useLoginForm(onSubmit);
  return (
    <SimpleGrid
      cols={{ base: 1, md: 2 }}
      spacing={0}
      mih="100dvh"
      bg={brand.background}
    >
      <BackgroundImage
        src={basecamp}
        pos="relative"
        style={{ backgroundPosition: phone ? "center 50%" : "center 60%" }}
      >
        <Overlay
          color="#15200f"
          gradient={
            phone
              ? "linear-gradient(180deg,#142a25b0,#1a231200 44%,#17201433 57%,#101e14e8 96%)"
              : undefined
          }
          backgroundOpacity={0.43}
          zIndex={0}
        />
        <Stack
          justify="space-between"
          p={{ base: 26, sm: 44, lg: 58 }}
          pt={phone ? "calc(26px + env(safe-area-inset-top))" : undefined}
          pb={phone ? 65 : undefined}
          mih={{
            base: setup ? "36dvh" : "clamp(310px, 58dvh, 670px)",
            md: "100dvh",
          }}
          c={brand.sidebarText}
          pos="relative"
          style={{ zIndex: 1 }}
        >
          <Group gap={16} wrap="nowrap">
            <MountainMark width={64} />
            <Text ff={brand.heading} fw={800} size="38px" lts={-1.5}>
              Lándar
            </Text>
          </Group>
          <Box mt={60} mb={{ base: 0, md: 30 }}>
            <Title
              order={1}
              size={phone ? "clamp(34px,11vw,46px)" : "clamp(42px, 5vw, 76px)"}
              lh={0.99}
              lts={-2}
              c={brand.sidebarText}
            >
              Everything is
              <br />
              better outside.
            </Title>
          </Box>
        </Stack>
      </BackgroundImage>
      <Stack
        justify="center"
        p={{ base: 28, sm: 48, lg: 72 }}
        mih={{ base: 0, md: "100dvh" }}
        mt={phone ? -35 : 0}
        bg={brand.background}
        pos="relative"
        style={phone ? { borderRadius: "26px 26px 0 0" } : undefined}
        pb={phone ? "calc(30px + env(safe-area-inset-bottom))" : undefined}
      >
        <Box w="100%" maw={410} mx="auto">
          <Title order={2} size={28} mb="lg">
            {setup ? "Workspace setup" : "Sign in"}
          </Title>
          {setup && (
            <Text c="dimmed" size="sm" mb="lg">
              Create the first administrator account.
            </Text>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void form.submit().catch(() => undefined);
            }}
          >
            <Stack gap={phone ? 14 : "lg"}>
              {setup && (
                <TextInput
                  label="Your name"
                  placeholder="Full name"
                  required
                  maxLength={120}
                  size="md"
                  autoComplete="name"
                  value={form.name}
                  onChange={(event) => form.setName(event.currentTarget.value)}
                />
              )}
              <TextInput
                label="Email address"
                radius={phone ? 12 : undefined}
                leftSection={phone ? <IconMail size={19} /> : undefined}
                styles={
                  phone
                    ? {
                        input: { height: 50 },
                        label: {
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 5,
                        },
                      }
                    : undefined
                }
                placeholder="you@company.com"
                type="email"
                autoComplete="username"
                size="md"
                required
                value={form.email}
                onChange={(event) => form.setEmail(event.currentTarget.value)}
              />
              <PasswordInput
                label="Password"
                radius={phone ? 12 : undefined}
                leftSection={phone ? <IconLock size={19} /> : undefined}
                styles={
                  phone
                    ? {
                        input: { height: 50 },
                        label: {
                          fontSize: 13,
                          fontWeight: 600,
                          marginBottom: 5,
                        },
                      }
                    : undefined
                }
                placeholder={setup ? "At least 12 characters" : "Your password"}
                minLength={setup ? 12 : 1}
                maxLength={256}
                required
                size="md"
                autoComplete={setup ? "new-password" : "current-password"}
                value={form.password}
                onChange={(event) =>
                  form.setPassword(event.currentTarget.value)
                }
              />
              {error && <Alert color="red">{error.message}</Alert>}
              <Button
                type="submit"
                h={phone ? 54 : undefined}
                bg={phone ? mobile.green : undefined}
                radius={phone ? 14 : undefined}
                size="md"
                fullWidth
                loading={pending}
                mt={6}
                rightSection={<IconArrowRight size={18} />}
              >
                {setup ? "Create your workspace" : "Sign in"}
              </Button>
            </Stack>
          </form>
        </Box>
      </Stack>
    </SimpleGrid>
  );
}
