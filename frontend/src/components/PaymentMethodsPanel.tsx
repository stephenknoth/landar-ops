import { ErrorBoundary } from "./ErrorBoundary";
import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Skeleton,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { IconPlus, IconSearch } from "@tabler/icons-react";
import { usePaymentMethodsPage } from "../hooks/usePaymentMethods";
import { PaymentMethodEditor } from "./PaymentMethodEditor";

export function PaymentMethodsPanel() {
  const state = usePaymentMethodsPage();
  return (
    <>
      <Paper p="md">
        <Group justify="space-between" mb="md">
          <Text fw={600}>Payment methods</Text>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => state.setEditor({})}
          >
            Add payment method
          </Button>
        </Group>
        <TextInput
          aria-label="Search payment methods"
          placeholder="Search name or payer…"
          leftSection={<IconSearch size={15} />}
          value={state.search}
          onChange={(event) => state.setSearch(event.currentTarget.value)}
          maw={360}
          mb="md"
        />
        {state.methods.isPending ? (
          <Skeleton h={120} />
        ) : state.methods.error ? (
          <Alert color="red">
            {state.methods.error.message}
            <Button
              variant="subtle"
              onClick={() => void state.methods.refetch()}
            >
              Retry
            </Button>
          </Alert>
        ) : (
          <Box>
            <Table.ScrollContainer minWidth={650}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Name</Table.Th>
                    <Table.Th>Default payer</Table.Th>
                    <Table.Th>Payment source</Table.Th>
                    <Table.Th>Status</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {state.filtered.map((method) => (
                    <Table.Tr key={method.id}>
                      <Table.Td>
                        <Text size="sm" fw={500}>
                          {method.name}
                        </Text>
                      </Table.Td>
                      <Table.Td>{method.default_paid_by || "—"}</Table.Td>
                      <Table.Td>{method.payment_source}</Table.Td>
                      <Table.Td>
                        <Badge
                          variant="dot"
                          color={method.active ? "forest" : "gray"}
                          tt="none"
                        >
                          {method.active ? "Active" : "Inactive"}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="subtle"
                          size="xs"
                          onClick={() => state.setEditor({ method })}
                        >
                          Edit
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {!state.filtered.length && (
              <Text c="dimmed" size="sm" py="md">
                {state.search
                  ? "No matching payment methods."
                  : "No payment methods configured."}
              </Text>
            )}
          </Box>
        )}
      </Paper>
      {state.editor && (
        <ErrorBoundary onClose={() => state.setEditor(null)}>
          <PaymentMethodEditor
            method={state.editor.method}
            onClose={() => state.setEditor(null)}
          />
        </ErrorBoundary>
      )}
    </>
  );
}
