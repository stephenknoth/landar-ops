import { useState } from "react";
import {
  Box,
  Button,
  Group,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useNetwork } from "@mantine/hooks";
import { MountainMark } from "../components/MountainMark";
import { ReceiptField } from "../components/ReceiptField";
import { useReceipt } from "../hooks/useReceipt";
import { useDeviceDrafts } from "../hooks/useDeviceDrafts";
import { initialEntry } from "../hooks/useRecordEditor";
import { brand, mobile } from "../theme";

export function OfflinePage({
  userId,
  finish,
}: {
  userId: number;
  finish: () => void;
}) {
  const { online } = useNetwork();
  const { store } = useDeviceDrafts(userId, false);
  const [draft, setDraft] = useState<ReturnType<typeof initialEntry> | null>(
    null,
  );
  const receipt = useReceipt();
  return (
    <Box
      bg={brand.background}
      mih="100dvh"
      pt="calc(40px + env(safe-area-inset-top))"
      px={20}
    >
      <Stack maw={460} mx="auto">
        <Group>
          <MountainMark />
          <Title>Lándar</Title>
        </Group>
        <Text>
          {online ? "Connection restored." : "You’re offline."}{" "}
          {userId
            ? "Drafts stay on this device for the last signed-in account. Complete them online before submitting."
            : "Connect to sign in before using offline drafts."}
        </Text>
        {draft && (draft.kind === "time" || draft.kind === "expense") ? (
          <Stack>
            <TextInput
              label="Date"
              type="date"
              value={draft.date}
              onChange={(e) =>
                setDraft({ ...draft, date: e.currentTarget.value })
              }
            />
            {draft.kind === "time" ? (
              <TextInput
                label="Hours"
                inputMode="decimal"
                value={draft.hours}
                onChange={(e) =>
                  setDraft({ ...draft, hours: e.currentTarget.value })
                }
              />
            ) : (
              <>
                <TextInput
                  label="Vendor"
                  value={draft.vendor}
                  onChange={(e) =>
                    setDraft({ ...draft, vendor: e.currentTarget.value })
                  }
                />
                <TextInput
                  label="Amount"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft({ ...draft, amount: e.currentTarget.value })
                  }
                />
                <ReceiptField receipt={receipt} />
              </>
            )}
            <TextInput
              label="Project"
              value={draft.project}
              onChange={(e) =>
                setDraft({ ...draft, project: e.currentTarget.value })
              }
            />
            <TextInput
              label="Description"
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.currentTarget.value })
              }
            />
            <Button
              bg={mobile.green}
              size="md"
              disabled={receipt.processing}
              onClick={() => {
                if (
                  store({
                    data: draft,
                    dropdownValues: {},
                    receipt:
                      draft.kind === "expense" ? receipt.image : undefined,
                  })
                ) {
                  setDraft(null);
                  receipt.remove();
                  finish();
                }
              }}
            >
              Save draft on device
            </Button>
            <Button
              variant="subtle"
              onClick={() => {
                setDraft(null);
                receipt.remove();
                finish();
              }}
            >
              Cancel
            </Button>
          </Stack>
        ) : (
          <>
            {!!userId &&
              (["time", "expense"] as const).map((kind) => (
                <Button
                  size="md"
                  radius="md"
                  bg={mobile.green}
                  key={kind}
                  onClick={() => setDraft(initialEntry(kind, { name: "" }))}
                >
                  {kind === "time" ? "Log time" : "Add expense"}
                </Button>
              ))}
            {online && <Button onClick={finish}>Return to workspace</Button>}
          </>
        )}
      </Stack>
    </Box>
  );
}
