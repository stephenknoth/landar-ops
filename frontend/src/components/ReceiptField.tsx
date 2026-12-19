import {
  ActionIcon,
  Box,
  Button,
  Center,
  FileButton,
  Group,
  Image,
  Modal,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { IconCamera, IconX } from "@tabler/icons-react";
import type { useReceipt } from "../hooks/useReceipt";
import { brand, mobile } from "../theme";

export function ReceiptField({
  receipt,
  stored,
  disabled = false,
}: {
  receipt: ReturnType<typeof useReceipt>;
  stored?: string;
  disabled?: boolean;
}) {
  const src =
    receipt.image === undefined
      ? stored
      : receipt.image
        ? "data:image/jpeg;base64," + receipt.image
        : undefined;
  return (
    <Stack gap={5}>
      {src ? (
        <Group p={12} style={mobile.card} wrap="nowrap">
          <UnstyledButton flex={1} onClick={() => receipt.setPreview(true)}>
            <Group>
              <Image
                w={62}
                h={74}
                radius="sm"
                src={src}
                alt="Receipt thumbnail"
              />
              <Box>
                <Text fw={700}>Receipt</Text>
                <Text c="dimmed" fz={13}>
                  View full photo
                </Text>
              </Box>
            </Group>
          </UnstyledButton>
          {!disabled && (
            <ActionIcon
              variant="subtle"
              color="red"
              aria-label="Remove receipt"
              onClick={receipt.remove}
            >
              <IconX size={20} />
            </ActionIcon>
          )}
          <Modal
            opened={receipt.preview}
            onClose={() => receipt.setPreview(false)}
            title="Receipt"
            size="xl"
          >
            <Image src={src} alt="Expense receipt" fit="contain" />
          </Modal>
        </Group>
      ) : (
        !disabled && (
          <Center
            h={75}
            style={{
              borderRadius: 16,
              border: "1.5px dashed #859479",
              background: "#e7ebde",
            }}
          >
            <FileButton
              onChange={(file) => void receipt.choose(file)}
              accept="image/*"
            >
              {(props) => (
                <Button
                  {...props}
                  loading={receipt.processing}
                  variant="transparent"
                  c={mobile.green}
                  h="100%"
                  w="100%"
                  leftSection={<IconCamera size={27} stroke={1.7} />}
                >
                  <Box>
                    <Text fw={700} fz={15}>
                      Add receipt
                    </Text>
                    <Text fz={12.5} c={brand.muted}>
                      Take a photo or choose an image
                    </Text>
                  </Box>
                </Button>
              )}
            </FileButton>
          </Center>
        )
      )}
      {receipt.error && (
        <Text size="sm" c="red" role="alert">
          {receipt.error}
        </Text>
      )}
    </Stack>
  );
}
