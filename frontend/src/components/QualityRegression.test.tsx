import type { ReactNode } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../App";
import { RevenuePage } from "../pages/RevenuePage";
import { TransactionImport } from "./TransactionImport";
import { useSalesMutation } from "../hooks/useTransactions";
import { useAdmin } from "../hooks/useAdmin";

const user = {
  id: 1,
  name: "Partner",
  email: "partner@example.com",
  role: "admin",
  active: true,
};
const summary = {
  revenue_received: "0",
  contributions: [],
  total_hours: "0",
  project_contribution: "0",
  expenses: "0",
  reimbursements_owed: "0",
  time_value: "0",
  asset_count: 0,
  asset_value: "0",
};
let client: QueryClient;
function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <MantineProvider env="test">
        <MemoryRouter>{children}</MemoryRouter>
      </MantineProvider>
    </QueryClientProvider>
  );
}
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0, staleTime: Infinity },
    },
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function response(url: string) {
  if (url.includes("/summary")) return Response.json(summary);
  if (url === "/api/dropdowns")
    return Response.json({ revision: 0, lists: [] });
  if (url === "/api/auth/status")
    return Response.json({ setup_required: false });
  if (url === "/api/auth/me") return Response.json(user);
  return Response.json([]);
}

it("keeps an open editor through an authentication failure and recovery, then requires login on 401", async () => {
  let status = 200;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/auth/me" && status !== 200
        ? Response.json({ detail: "Unavailable" }, { status })
        : response(url),
    ),
  );
  render(<App />, { wrapper: Wrapper });
  fireEvent.click(await screen.findByRole("button", { name: "Add expense" }));
  const vendor = await screen.findByLabelText(/Vendor/);
  fireEvent.change(vendor, { target: { value: "Unsaved vendor" } });
  status = 503;
  await act(async () => {
    await client.refetchQueries({ queryKey: ["me"] });
  });
  expect(
    await screen.findByText("Workspace connection interrupted"),
  ).toBeDefined();
  expect((vendor as HTMLInputElement).value).toBe("Unsaved vendor");
  expect(screen.getByLabelText(/Vendor/)).toBe(vendor);
  status = 200;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.queryByText("Workspace connection interrupted")).toBeNull(),
  );
  expect(screen.getByLabelText(/Vendor/)).toBe(vendor);
  status = 401;
  await act(async () => {
    await client.refetchQueries({ queryKey: ["me"] });
  });
  await waitFor(() => expect(screen.queryByLabelText(/Vendor/)).toBeNull());
  expect(screen.getByLabelText(/Email/)).toBeDefined();
});

it("keeps record-based revenue visible while transaction data is pending or failed", async () => {
  let resolve: (value: Response) => void = () => undefined;
  const pending = new Promise<Response>((done) => {
    resolve = done;
  });
  let recovered = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/transactions" && !recovered ? pending : response(url),
    ),
  );
  render(<RevenuePage onAdd={vi.fn()} onSelect={vi.fn()} />, {
    wrapper: Wrapper,
  });
  const manual = screen.getByText("Manual project receipts").parentElement!;
  const sales = screen.getByText("Transaction net sales").parentElement!;
  await waitFor(() => expect(within(manual).getByText("$0.00")).toBeDefined());
  expect(within(sales).queryByText("$0.00")).toBeNull();
  await act(async () =>
    resolve(Response.json({ detail: "Sales unavailable" }, { status: 503 })),
  );
  expect(await within(sales).findByText("Sales unavailable")).toBeDefined();
  expect(within(manual).getByText("$0.00")).toBeDefined();
  recovered = true;
  fireEvent.click(within(sales).getByRole("button", { name: "Retry" }));
  expect(await within(sales).findByText("$0.00")).toBeDefined();
});

it("invalidates transaction-dependent query families and only refreshes me for current-user administration", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json(url.endsWith("/2") ? { ...user, id: 2 } : user),
    ),
  );
  const keys = [
    ["records"],
    ["summary", "2026-01-01", ""],
    ["transactions"],
    ["audit"],
    ["events"],
    ["me"],
    ["users"],
  ];
  for (const key of keys) client.setQueryData(key, key[0] === "me" ? user : []);
  const transaction = renderHook(
    () =>
      useSalesMutation("/transactions", "POST", [
        "transactions",
        "records",
        "summary",
        "audit",
      ]),
    { wrapper: Wrapper },
  );
  await act(async () => {
    await transaction.result.current.mutateAsync({});
  });
  expect(
    keys.filter((key) => client.getQueryState(key)?.isInvalidated),
  ).toEqual(keys.slice(0, 4));
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const admin = renderHook(() => useAdmin(), { wrapper: Wrapper });
  await act(async () => {
    await admin.result.current.save.mutateAsync({
      id: user.id,
      input: {
        name: user.name,
        email: user.email,
        role: "admin",
        active: true,
      },
    });
  });
  expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
    ["users"],
    ["audit"],
    ["me"],
  ]);
  invalidate.mockClear();
  await act(async () => {
    await admin.result.current.save.mutateAsync({
      id: 2,
      input: {
        name: "Other user",
        email: "other@example.com",
        role: "member",
        active: true,
      },
    });
  });
  expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
    ["users"],
    ["audit"],
  ]);
});

it.each([
  ["One per day", ["2026-12-02", "2026-12-01"], ["2026-12-02", "2026-12-01"]],
  ["Single event", ["single", "single"], ["single"]],
  ["Manual", [null, null], []],
])(
  "preserves import selections and event ranges in %s mode",
  async (mode, selectionKeys, eventKeys) => {
    const incoming = (date: string, location: string) => ({
      data: { business_date: date, net_sales: "1", description: "Payment" },
      details: { location },
    });
    const rows = [
      {
        row: 1,
        state: "new",
        incoming: incoming("2026-12-02", "First"),
        previous: null,
      },
      {
        row: 2,
        state: "new",
        incoming: incoming("2026-12-01", "Second"),
        previous: null,
      },
      {
        row: 3,
        state: "unchanged",
        incoming: incoming("2026-12-03", "Third"),
        previous: null,
      },
      {
        row: 4,
        state: "changed",
        incoming: incoming("2026-12-04", "Fourth"),
        previous: {
          event_id: 7,
          revenue_stream: "Retail",
          partner: "Partner",
          notes: "Existing notes",
          project_revenue_id: 8,
          revision: 3,
        },
      },
    ];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/confirm")) {
        expect(init?.method).toBe("POST");
        return Response.json({});
      }
      if (url.endsWith("/preview"))
        return Response.json({ rows, issues: [], totals: {} });
      return response(url);
    });
    vi.stubGlobal("fetch", fetchMock);
    const onClose = vi.fn();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { container } = render(<TransactionImport onClose={onClose} />, {
      wrapper: Wrapper,
    });
    const file = new File(["csv"], "sales.csv");
    Object.defineProperty(file, "text", { value: async () => "csv" });
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText("4 valid payments · 0 issues");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByText(mode as string));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Confirm update" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transaction-imports/confirm",
        expect.anything(),
      ),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
      ["transactions"],
      ["transaction-imports"],
      ["events"],
      ["records"],
      ["summary"],
      ["audit"],
    ]);
    const call = fetchMock.mock.calls.find(([url]) => url.endsWith("/confirm"));
    const body = JSON.parse(String(call?.[1]?.body));
    expect(
      body.selections.map(
        (selection: { new_event_key: string | null }) =>
          selection.new_event_key,
      ),
    ).toEqual([...selectionKeys, null]);
    expect(body.selections[2]).toMatchObject({
      row: 4,
      event_id: 7,
      expected_revision: 3,
      confirm_update: true,
      revenue_stream: "Retail",
      partner: "Partner",
      notes: "Existing notes",
      project_revenue_id: 8,
    });
    expect(Object.keys(body.new_events)).toEqual(eventKeys);
    if (mode === "Single event")
      expect(body.new_events.single).toMatchObject({
        start_date: "2026-12-01",
        end_date: "2026-12-02",
        location: "First",
      });
  },
);
