import { useCallback, useMemo, useState } from "react";
import {
  Accordion,
  Alert,
  Button,
  Checkbox,
  FileInput,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Stepper,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { api } from "../hooks/api";
import { money } from "../hooks/format";
import {
  useEvents,
  useStreams,
  useSalesMutation,
  financialKeys,
  emptyClassification,
  sumMoney,
} from "../hooks/useTransactions";
import type {
  EventInput,
  ImportHistory,
  ImportPreview,
  ImportRequest,
  ImportRow,
  ImportSelection,
} from "../hooks/useTransactions";

interface Assignment {
  event: string;
  stream: string;
  partner: string;
}
type Grouping = "daily" | "single" | "manual";
const noAssignment: Assignment = { event: "none", stream: "", partner: "" };

export function TransactionImport({ onClose }: { onClose: () => void }) {
  const events = useEvents();
  const streams = useStreams();
  const [step, setStep] = useState(0);
  const [request, setRequest] = useState<ImportRequest | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<Grouping>("daily");
  const [groups, setGroups] = useState<Record<string, Assignment>>({});
  const [overrides, setOverrides] = useState<Record<number, Assignment>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [updates, setUpdates] = useState(() => new Set<number>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = useSalesMutation<
    ImportRequest & {
      selections: ImportSelection[];
      new_events: Record<string, EventInput>;
    },
    ImportHistory
  >("/transaction-imports/confirm", "POST", [
    "transactions",
    "transaction-imports",
    "events",
    "records",
    "summary",
    "audit",
  ]);
  const groupKey = useCallback(
    (row: ImportRow) =>
      mode === "daily"
        ? row.incoming.data.business_date
        : mode === "single"
          ? "single"
          : String(row.row),
    [mode],
  );
  const rows = useMemo(
    () => preview?.rows.filter((row) => row.state !== "unchanged") ?? [],
    [preview],
  );
  const groupedRows = useMemo(() => {
    const result = new Map<string, ImportRow[]>();
    for (const row of rows) {
      const key = groupKey(row);
      const group = result.get(key);
      if (group) group.push(row);
      else result.set(key, [row]);
    }
    return result;
  }, [rows, groupKey]);
  const defaultGroup = useCallback(
    (key: string): Assignment => ({
      ...noAssignment,
      event: mode === "manual" ? "none" : "new:" + key,
    }),
    [mode],
  );
  const assignment = useCallback(
    (row: ImportRow): Assignment =>
      overrides[row.row] ??
      (row.previous
        ? {
            event:
              row.previous.event_id === null
                ? "none"
                : String(row.previous.event_id),
            stream: row.previous.revenue_stream,
            partner: row.previous.partner,
          }
        : (groups[groupKey(row)] ?? defaultGroup(groupKey(row)))),
    [overrides, groups, groupKey, defaultGroup],
  );
  const eventName = useCallback(
    (key: string) =>
      names[key] ??
      (mode === "daily"
        ? "Pop-up · " + key
        : mode === "single"
          ? "Imported sales event"
          : "Sale event · " + key),
    [names, mode],
  );
  const eventsById = useMemo(
    () => new Map(events.data?.map((event) => [String(event.id), event])),
    [events.data],
  );
  const { selected, selections, newEvents } = useMemo(() => {
    const selected: ImportRow[] = [];
    const selections: ImportSelection[] = [];
    const newEvents: Record<string, EventInput> = {};
    for (const row of rows) {
      if (row.state !== "new" && !updates.has(row.row)) continue;
      selected.push(row);
      const value = assignment(row);
      const key = value.event.startsWith("new:") ? value.event.slice(4) : null;
      selections.push({
        ...emptyClassification,
        notes: row.previous?.notes ?? "",
        project_revenue_id: row.previous?.project_revenue_id ?? null,
        row: row.row,
        expected_revision: row.previous?.revision ?? null,
        confirm_update: row.state === "changed",
        event_id:
          value.event === "none" || key !== null ? null : Number(value.event),
        new_event_key: key,
        revenue_stream:
          value.stream || eventsById.get(value.event)?.revenue_stream || "",
        partner: value.partner,
      });
      if (key === null) continue;
      const date = row.incoming.data.business_date;
      const event = newEvents[key];
      if (event) {
        if (date < event.start_date) event.start_date = date;
        if (date > event.end_date) event.end_date = date;
      } else {
        newEvents[key] = {
          name: eventName(key),
          start_date: date,
          end_date: date,
          location: row.incoming.details.location,
          notes: "",
          revenue_stream: groups[key]?.stream ?? "",
        };
      }
    }
    return { selected, selections, newEvents };
  }, [rows, updates, assignment, eventsById, eventName, groups]);
  const upload = async (file: File | null) => {
    if (!file) {
      setPreview(null);
      setRequest(null);
      return;
    }
    setBusy(true);
    setError("");
    setPreview(null);
    setRequest(null);
    try {
      const payload: ImportRequest = {
        filename: file.name,
        csv_text: await file.text(),
        source_id: 1,
      };
      const result = await api<ImportPreview>(
        "/transaction-imports/preview",
        "POST",
        payload,
      );
      setRequest(payload);
      setPreview(result);
      setGroups({});
      setOverrides({});
      setNames({});
      setUpdates(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const controls = (
    value: Assignment,
    change: (value: Assignment) => void,
    key: string,
  ) => (
    <Group align="end" grow wrap="wrap">
      <Select
        label="Event"
        searchable
        data={[
          { value: "none", label: "No event" },
          { value: "new:" + key, label: "Create event" },
          ...(events.data ?? []).map((event) => ({
            value: String(event.id),
            label: event.name + " · " + event.start_date,
          })),
        ]}
        value={value.event}
        onChange={(event) => change({ ...value, event: event ?? "none" })}
      />
      {value.event.startsWith("new:") && (
        <TextInput
          label="Event name"
          value={eventName(value.event.slice(4))}
          onChange={(e) => {
            const name = e.currentTarget.value;
            setNames((old) => ({ ...old, [value.event.slice(4)]: name }));
          }}
        />
      )}
      <Select
        label="Revenue stream"
        clearable
        searchable
        data={streams}
        value={value.stream || null}
        onChange={(stream) => change({ ...value, stream: stream ?? "" })}
      />
      <TextInput
        label="Partner (optional)"
        value={value.partner}
        onChange={(e) => change({ ...value, partner: e.currentTarget.value })}
      />
    </Group>
  );
  return (
    <Modal
      opened
      onClose={onClose}
      title="Import transactions"
      size="xl"
      closeOnClickOutside={false}
    >
      <Stack>
        <Stepper active={step} size="sm" allowNextStepsSelect={false}>
          <Stepper.Step label="Upload" />
          <Stepper.Step label="Assign events" />
          <Stepper.Step label="Review and import" />
        </Stepper>
        {step === 0 && (
          <>
            <Select
              label="Source"
              data={["Square POS"]}
              value="Square POS"
              readOnly
            />
            <FileInput
              label="Square CSV file"
              accept=".csv,text/csv"
              onChange={(file) => void upload(file)}
              disabled={busy}
            />
            {busy && <Text>Validating file…</Text>}
            {preview && (
              <>
                <Title order={4}>
                  {preview.rows.length} valid payments · {preview.issues.length}{" "}
                  issues
                </Title>
                <Group grow wrap="wrap">
                  {financialKeys.map((key) => (
                    <Paper key={key} withBorder p="xs">
                      <Text size="xs" tt="capitalize">
                        {key.replaceAll("_", " ")}
                      </Text>
                      <Text fw={600}>{money(preview.totals[key])}</Text>
                    </Paper>
                  ))}
                </Group>
                {preview.issues.map((issue) => (
                  <Alert key={issue.row} color="orange">
                    Row {issue.row}: {issue.message}
                  </Alert>
                ))}
                <Text>
                  {preview.rows.filter((r) => r.state === "unchanged").length}{" "}
                  unchanged duplicates ·{" "}
                  {preview.rows.filter((r) => r.state === "changed").length}{" "}
                  changed payments
                </Text>
              </>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <SegmentedControl
              fullWidth
              value={mode}
              onChange={(value) => {
                setMode(value as Grouping);
                setGroups({});
                setOverrides({});
                setNames({});
              }}
              data={[
                { value: "daily", label: "One per day" },
                { value: "single", label: "Single event" },
                { value: "manual", label: "Manual" },
              ]}
            />
            {[...groupedRows].map(([key, group]) => (
              <Paper key={key} withBorder p="sm">
                <Stack gap="xs">
                  <Group justify="space-between">
                    <Text fw={600}>
                      {mode === "manual"
                        ? group[0].incoming.data.description || "Payment"
                        : key}
                    </Text>
                    <Text>
                      {group.length} payments ·{" "}
                      {money(
                        sumMoney(
                          group.map((row) => row.incoming.data),
                          "net_sales",
                        ),
                      )}
                    </Text>
                  </Group>
                  {controls(
                    groups[key] ?? defaultGroup(key),
                    (value) => setGroups((old) => ({ ...old, [key]: value })),
                    key,
                  )}
                  <Accordion variant="separated">
                    <Accordion.Item value="rows">
                      <Accordion.Control>Individual payments</Accordion.Control>
                      <Accordion.Panel>
                        <Stack>
                          {group.map((row) => (
                            <Paper key={row.row} withBorder p="xs">
                              <Stack gap="xs">
                                <Text size="sm">
                                  {row.incoming.data.business_date} ·{" "}
                                  {row.incoming.data.description || "Payment"} ·{" "}
                                  {money(row.incoming.data.net_sales)}
                                </Text>
                                {controls(
                                  assignment(row),
                                  (value) =>
                                    setOverrides((old) => ({
                                      ...old,
                                      [row.row]: value,
                                    })),
                                  key,
                                )}
                                {overrides[row.row] && (
                                  <Button
                                    size="xs"
                                    variant="subtle"
                                    onClick={() =>
                                      setOverrides((old) =>
                                        Object.fromEntries(
                                          Object.entries(old).filter(
                                            ([id]) => Number(id) !== row.row,
                                          ),
                                        ),
                                      )
                                    }
                                  >
                                    Reset override
                                  </Button>
                                )}
                              </Stack>
                            </Paper>
                          ))}
                        </Stack>
                      </Accordion.Panel>
                    </Accordion.Item>
                  </Accordion>
                </Stack>
              </Paper>
            ))}
            {!rows.length && (
              <Alert>
                All payments are unchanged. No new events will be created.
              </Alert>
            )}
          </>
        )}
        {step === 2 && preview && (
          <>
            <Title order={4}>
              {selected.length} payments selected ·{" "}
              {money(
                sumMoney(
                  selected.map((row) => row.incoming.data),
                  "net_sales",
                ),
              )}{" "}
              net sales
            </Title>
            <SimpleGrid cols={{ base: 2, sm: 4 }}>
              {financialKeys.map((key) => (
                <Paper key={key} withBorder p="xs">
                  <Text size="xs" tt="capitalize">
                    {key.replaceAll("_", " ")}
                  </Text>
                  <Text fw={600}>
                    {money(
                      sumMoney(
                        selected.map((row) => row.incoming.data),
                        key,
                      ),
                    )}
                  </Text>
                </Paper>
              ))}
            </SimpleGrid>
            {Object.values(newEvents).map((event) => (
              <Text key={event.name + event.start_date}>
                Create {event.name} · {event.start_date} – {event.end_date}
              </Text>
            ))}
            <Text>
              {preview.rows.filter((row) => row.state === "unchanged").length}{" "}
              unchanged duplicates will be skipped.
            </Text>
            {preview.issues.map((issue) => (
              <Alert key={issue.row} color="orange">
                Row {issue.row} will be skipped: {issue.message}
              </Alert>
            ))}
            <Table.ScrollContainer minWidth={540}>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Payment</Table.Th>
                    <Table.Th>Net sales</Table.Th>
                    <Table.Th>Event / classification</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {rows.map((row) => (
                    <Table.Tr key={row.row}>
                      <Table.Td>
                        {row.incoming.data.description || "Payment"}
                        <Text size="xs">{row.incoming.data.business_date}</Text>
                        {row.state === "changed" && (
                          <>
                            <Checkbox
                              label="Confirm update"
                              checked={updates.has(row.row)}
                              onChange={(e) => {
                                const checked = e.currentTarget.checked;
                                setUpdates((old) => {
                                  const next = new Set(old);
                                  if (checked) next.add(row.row);
                                  else next.delete(row.row);
                                  return next;
                                });
                              }}
                            />
                            <Stack gap={2}>
                              {Object.entries(row.incoming.data)
                                .filter(
                                  ([key, value]) =>
                                    !Object.keys(emptyClassification).includes(
                                      key,
                                    ) &&
                                    JSON.stringify(value) !==
                                      JSON.stringify(
                                        row.previous?.[
                                          key as keyof NonNullable<
                                            ImportRow["previous"]
                                          >
                                        ],
                                      ),
                                )
                                .map(([key, value]) => (
                                  <Text key={key} size="xs">
                                    {key}:{" "}
                                    {String(
                                      row.previous?.[
                                        key as keyof NonNullable<
                                          ImportRow["previous"]
                                        >
                                      ],
                                    )}{" "}
                                    → {String(value)}
                                  </Text>
                                ))}
                              {Object.entries(row.incoming.details)
                                .filter(
                                  ([key, value]) =>
                                    value !==
                                    row.previous?.square_details?.[
                                      key as keyof ImportRow["incoming"]["details"]
                                    ],
                                )
                                .map(([key, value]) => (
                                  <Text key={key} size="xs">
                                    {key}:{" "}
                                    {
                                      row.previous?.square_details?.[
                                        key as keyof ImportRow["incoming"]["details"]
                                      ]
                                    }{" "}
                                    → {value}
                                  </Text>
                                ))}
                            </Stack>
                          </>
                        )}
                      </Table.Td>
                      <Table.Td>{money(row.incoming.data.net_sales)}</Table.Td>
                      <Table.Td>
                        {assignment(row).event === "none"
                          ? "No event"
                          : assignment(row).event.startsWith("new:")
                            ? eventName(assignment(row).event.slice(4))
                            : eventsById.get(assignment(row).event)?.name}
                        <Text size="xs">
                          {assignment(row).stream || "Unclassified"} ·{" "}
                          {assignment(row).partner || "Business"}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </>
        )}
        {(error || confirm.error) && (
          <Alert color="red">{error || confirm.error?.message}</Alert>
        )}
        <Group justify="space-between">
          <Button
            variant="default"
            onClick={() => (step ? setStep(step - 1) : onClose())}
            disabled={confirm.isPending}
          >
            {step ? "Back" : "Cancel"}
          </Button>
          {step < 2 ? (
            <Button
              disabled={!preview || !preview.rows.length || busy}
              onClick={() => setStep(step + 1)}
            >
              Continue
            </Button>
          ) : (
            <Button
              loading={confirm.isPending}
              onClick={() =>
                request &&
                confirm.mutate(
                  { ...request, selections, new_events: newEvents },
                  { onSuccess: onClose },
                )
              }
            >
              Confirm import
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
