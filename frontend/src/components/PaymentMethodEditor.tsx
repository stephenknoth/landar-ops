import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { usePaymentMethodEditor } from "../hooks/usePaymentMethodEditor";
import type { PaymentMethod } from "../hooks/types";

export function PaymentMethodEditor({
  method,
  onClose,
}: {
  method?: PaymentMethod;
  onClose: () => void;
}) {
  const form = usePaymentMethodEditor(method, onClose);
  return (
    <Modal
      opened
      onClose={onClose}
      title={method ? "Edit payment method" : "Add payment method"}
      centered
      closeOnClickOutside={false}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          form.save.mutate();
        }}
      >
        <Stack gap="md">
          <TextInput
            label="Name"
            placeholder="e.g. REI credit card"
            required
            maxLength={120}
            value={form.name}
            onChange={(event) => form.setName(event.currentTarget.value)}
            disabled={form.save.isPending}
          />
          <TextInput
            label="Default payer"
            description="Optional. Use the same payer name as the expense records."
            maxLength={120}
            value={form.payer}
            onChange={(event) => form.setPayer(event.currentTarget.value)}
            disabled={form.save.isPending}
          />
          <Select
            label="Payment source"
            required
            value={form.source}
            allowDeselect={false}
            data={["Business", "Personal"]}
            onChange={(value) => {
              if (value === "Business" || value === "Personal")
                form.setSource(value);
            }}
            disabled={form.save.isPending}
          />
          <Switch
            label="Active"
            description="Inactive methods remain on historical expenses and cannot be assigned to new expenses."
            checked={form.active}
            onChange={(event) => form.setActive(event.currentTarget.checked)}
            disabled={form.save.isPending}
          />
          <Text size="xs" c="dimmed">
            Defaults apply when selecting a method. Changing these settings does
            not change existing expenses.
          </Text>
          {form.save.error && (
            <Alert color="red">{form.save.error.message}</Alert>
          )}
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={onClose}
              disabled={form.save.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={form.save.isPending}>
              Save payment method
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
