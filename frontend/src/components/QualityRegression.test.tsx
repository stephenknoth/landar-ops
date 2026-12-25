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
import { WorkspaceLayout } from "./WorkspaceLayout";
import { ErrorBoundary } from "./ErrorBoundary";
import { TransactionsPage } from "../pages/TransactionsPage";
import { financialKeys } from "../hooks/useTransactions";
import { RevenuePage } from "../pages/RevenuePage";
import { TransactionImport } from "./TransactionImport";
import { useSalesMutation } from "../hooks/useTransactions";
import { useAdmin } from "../hooks/useAdmin";

const user = {
  id: 1,
  name: "Partner",
  email: "partner@example.com",
  role: "admin" as const,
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

it("preserves routed content and global search across responsive changes", async () => {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  let mobile = false;
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(max-width: 47.99em)" && mobile,
      addEventListener: (
        _: string,
        listener: (event: { matches: boolean }) => void,
      ) => {
        if (query === "(max-width: 47.99em)") listeners.add(listener);
      },
      removeEventListener: (
        _: string,
        listener: (event: { matches: boolean }) => void,
      ) => listeners.delete(listener),
    })),
  );
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => response(url)),
  );
  render(
    <WorkspaceLayout
      user={user}
      onAdd={vi.fn()}
      onSelect={vi.fn()}
      onLogout={vi.fn()}
      loggingOut={false}
    >
      <input aria-label="Unsaved page input" />
    </WorkspaceLayout>,
    { wrapper: Wrapper },
  );
  const input = screen.getByLabelText("Unsaved page input");
  fireEvent.change(input, { target: { value: "draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Search workspace" }));
  const search = await screen.findByRole("textbox", { name: /search/i });
  fireEvent.change(search, { target: { value: "supplier" } });
  for (const matches of [true, false]) {
    mobile = matches;
    act(() => listeners.forEach((listener) => listener({ matches })));
    expect(screen.getByLabelText("Unsaved page input")).toBe(input);
    expect((input as HTMLInputElement).value).toBe("draft");
    expect(screen.getByRole("textbox", { name: /search/i })).toBe(search);
    expect((search as HTMLInputElement).value).toBe("supplier");
  }
});

it("isolates rendering errors and retries the failed content", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let broken = true;
  function Content() {
    if (broken) throw new Error("Render failure");
    return <div>Recovered content</div>;
  }
  render(
    <>
      <div>Navigation</div>
      <ErrorBoundary>
        <Content />
      </ErrorBoundary>
    </>,
    { wrapper: Wrapper },
  );
  expect(screen.getByText("Navigation")).toBeDefined();
  expect(screen.getByText("Something went wrong")).toBeDefined();
  broken = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByText("Recovered content")).toBeDefined();
});

it("paginates the register while totals and export include every filtered transaction", async () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id: i + 1,
    timestamp: `2026-12-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
    business_date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    description: `Payment ${i + 1}`,
    channel: "Online",
    payment_methods: ["Card"],
    revenue_stream: "",
    event_id: null,
    source_id: 1,
    ...Object.fromEntries(financialKeys.map((key) => [key, "1"])),
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/transactions" ? Response.json(rows) : response(url),
    ),
  );
  render(<TransactionsPage />, { wrapper: Wrapper });
  await screen.findByText("30 transactions");
  expect(screen.getAllByRole("row")).toHaveLength(26);
  expect(screen.getByRole("button", { name: "Payment 30" })).toBeDefined();
  expect(screen.getAllByText("$30.00")).toHaveLength(financialKeys.length);
  fireEvent.click(screen.getByRole("button", { name: "2" }));
  expect(screen.getAllByRole("row")).toHaveLength(6);
  let downloaded: Blob | undefined;
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob) => {
      downloaded = blob;
      return "blob:test";
    },
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => undefined,
  );
  fireEvent.click(screen.getByRole("button", { name: "CSV export" }));
  const csv = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(downloaded!);
  });
  expect(csv.split("\r\n")).toHaveLength(31);
  act(() => client.setQueryData(["transactions"], rows.slice(0, 20)));
  await screen.findByText("20 transactions");
  expect(screen.getAllByRole("row")).toHaveLength(21);
  act(() => client.setQueryData(["transactions"], rows));
  await screen.findByText("30 transactions");
  expect(screen.getAllByRole("row")).toHaveLength(26);
  fireEvent.click(screen.getByRole("button", { name: "2" }));
  fireEvent.change(screen.getByLabelText("From"), {
    target: { value: "2026-12-02" },
  });
  expect(screen.getByText("29 transactions")).toBeDefined();
  expect(screen.getAllByRole("row")).toHaveLength(26);
});
