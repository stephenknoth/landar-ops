import {
  Alert,
  Box,
  Button,
  Center,
  Container,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { IconArrowUpRight, IconLock, IconSparkles } from "@tabler/icons-react";
import { useLoginForm } from "../hooks/useLoginForm";
import type { UserInput } from "../hooks/types";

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
    <Box mih="100vh" bg="#f7f6fa">
      <Container size={1050} py={{ base: 35, md: 90 }}>
        <Group gap={10} mb={65}>
          <ThemeIcon size={38} radius="md" color="violet">
            <IconArrowUpRight size={26} stroke={2} />
          </ThemeIcon>
          <Text size="xl" fw={700} lts={-1}>
            lándar
            <Text span c="violet.5">
              .
            </Text>
          </Text>
        </Group>
        <Group align="center" gap={70} wrap="wrap">
          <Box flex={1} miw={260}>
            <Text
              size="xs"
              fw={600}
              c="violet.7"
              lts={2}
              tt="uppercase"
              mb="lg"
            >
              A little structure. A lot of possibility.
            </Text>
            <Title order={1} size={48} lh={1.15} lts={-2} c="#28273e">
              Good things
              <br />
              work better
              <br />
              <Text span c="violet.6" inherit>
                together.
              </Text>
            </Title>
            <Text c="dimmed" mt="xl" maw={350} lh={1.8}>
              One shared space for the time, resources, and people that move
              your business forward.
            </Text>
            <Group mt={38} gap="xs">
              <IconSparkles size={18} color="#8b6cda" />
              <Text size="xs" c="dimmed">
                Built around the way you work.
              </Text>
            </Group>
          </Box>
          <Paper w={430} maw="100%" p={{ base: "xl", sm: 36 }} shadow="xs">
            <Title order={2} size={25} lts={-0.7}>
              {setup ? "Make room for what’s next." : "Welcome back."}
            </Title>
            <Text c="dimmed" size="sm" mt={8} mb={28}>
              {setup
                ? "Create your first administrator account to open your workspace."
                : "Sign in to your Lándar workspace."}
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
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) =>
                      form.setName(event.currentTarget.value)
                    }
                  />
                )}
                <TextInput
                  label="Email address"
                  placeholder="you@company.com"
                  type="email"
                  autoComplete="username"
                  required
                  value={form.email}
                  onChange={(event) => form.setEmail(event.currentTarget.value)}
                />
                <PasswordInput
                  label="Password"
                  placeholder={
                    setup ? "At least 12 characters" : "Your password"
                  }
                  minLength={setup ? 12 : 1}
                  maxLength={256}
                  required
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
                  rightSection={<IconArrowUpRight size={18} />}
                >
                  {setup ? "Create your workspace" : "Sign in"}
                </Button>
              </Stack>
            </form>
            <Center mt={24}>
              <Group gap={6}>
                <IconLock size={13} color="#9793a6" />
                <Text size="xs" c="dimmed">
                  Your business, in good company.
                </Text>
              </Group>
            </Center>
          </Paper>
        </Group>
        <Text size="xs" c="dimmed" mt={90}>
          LÁNDAR / BUSINESS OPERATIONS
        </Text>
      </Container>
    </Box>
  );
}
