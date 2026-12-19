import { useState } from "react";
import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { useNetwork } from "@mantine/hooks";
import { useDeviceDrafts } from "../hooks/useDeviceDrafts";
import type { DeviceDraft } from "../hooks/types";

export function DeviceDrafts({
  userId,
  onOpen,
}: {
  userId: number;
  onOpen: (draft: DeviceDraft) => void;
}) {
  const { drafts, discard } = useDeviceDrafts(userId);
  const [open, setOpen] = useState(false);
  const { online } = useNetwork();
  if (online && !drafts.length) return null;
  return (
    <>
      <Button
        fullWidth
        variant="filled"
        color="ember"
        mb={12}
        onClick={() => setOpen(true)}
      >
        {online ? "Review drafts" : "Offline · Device drafts"} ({drafts.length})
      </Button>
      <Modal
        opened={open}
        onClose={() => setOpen(false)}
        title="Device drafts"
        centered
      >
        <Stack>
          <Text size="sm">
            Only saved on this device. Review and submit online to add to the
            workspace.
          </Text>
          {drafts.map((d) => (
            <Group key={d.id} justify="space-between">
              <Text flex={1} size="sm" style={{ overflowWrap: "anywhere" }}>
                {d.data.date} ·{" "}
                {d.data.kind === "expense"
                  ? d.data.vendor || "Expense"
                  : d.data.hours + " hrs"}{" "}
                {d.data.project}
              </Text>
              <Button
                disabled={!online}
                onClick={() => {
                  setOpen(false);
                  onOpen(d);
                }}
              >
                Review
              </Button>
              <Button
                variant="subtle"
                color="red"
                onClick={() => {
                  if (window.confirm("Delete this local draft?")) discard(d.id);
                }}
              >
                Delete
              </Button>
            </Group>
          ))}
        </Stack>
      </Modal>
    </>
  );
}
