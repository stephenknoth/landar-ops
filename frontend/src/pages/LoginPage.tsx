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
import { IconArrowRight, IconLock } from "@tabler/icons-react";
import { MountainMark } from "../components/MountainMark";
import { useLoginForm } from "../hooks/useLoginForm";
import type { UserInput } from "../hooks/types";
import { brand } from "../theme";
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
        style={{ backgroundPosition: "center 60%" }}
      >
        <Overlay color="#15200f" backgroundOpacity={0.43} zIndex={0} />
        <Stack
          justify="space-between"
          p={{ base: 28, sm: 44, lg: 58 }}
          mih={{ base: 380, md: "100dvh" }}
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
            <Text size="10px" lts={2.4} fw={600} mb={20}>
              TRAILS. COMMUNITY. EVERYTHING IN BETWEEN.
            </Text>
            <Title
              order={1}
              size="clamp(42px, 5vw, 76px)"
              lh={0.99}
              lts={-2}
              c={brand.sidebarText}
            >
              Everything is
              <br />
              better outside.
            </Title>
            <Text
              ff={brand.serif}
              size="21px"
              lh={1.4}
              mt={24}
              maw={340}
              c="#eeede4"
            >
              The work behind the days outside.
            </Text>
          </Box>
          <Text size="10px" lts={1.8} mt={30}>
            LÁNDAR / BUSINESS OPERATIONS
          </Text>
        </Stack>
      </BackgroundImage>
      <Stack
        justify="center"
        p={{ base: 28, sm: 48, lg: 72 }}
        mih={{ base: 520, md: "100dvh" }}
      >
        <Box w="100%" maw={410} mx="auto">
          <Text size="10px" c={brand.ember} lts={2} fw={700} mb={18}>
            YOUR SHARED BASECAMP
          </Text>
          <Title order={2} size={36} lts={-1} lh={1.1}>
            {setup ? "Start something good." : "Welcome back."}
          </Title>
          <Text
            c="dimmed"
            ff={brand.serif}
            size="19px"
            lh={1.5}
            mt={12}
            mb={32}
          >
            {setup
              ? "Create your first administrator account to open your Lándar workspace."
              : "A clear space for the people, time, and resources that bring it all together."}
          </Text>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void form.submit().catch(() => undefined);
            }}
          >
            <Stack gap="lg">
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
          <Group gap={7} mt={22} justify="center">
            <IconLock size={13} color={brand.muted} />
            <Text size="xs" c="dimmed">
              A private space for your team.
            </Text>
          </Group>
          <Group
            gap={10}
            mt={46}
            pt={22}
            style={{ borderTop: `1px solid ${brand.border}` }}
            c={brand.muted}
          >
            <MountainMark width={30} />
            <Text size="10px" lts={1.3}>
              GROUNDED IN THE GOOD STUFF.
            </Text>
          </Group>
        </Box>
      </Stack>
    </SimpleGrid>
  );
}
