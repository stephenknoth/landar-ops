import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDeviceDrafts } from "./useDeviceDrafts";
import { useRecords } from "./useRecords";
import { useSummary } from "./useSummary";
import { useRecordMutations } from "./useRecordMutations";
import { useRecordEditor } from "./useRecordEditor";
import { useDashboard } from "./useDashboard";
import { useRecordList } from "./useRecordList";
import { useGlobalSearch } from "./useGlobalSearch";
import { RecordEditor } from "../components/RecordEditor";
import { exportCsv } from "./format";
import type {
  BusinessRecord,
  DropdownCatalog,
  ExpenseEntry,
  PaymentMethod,
  Summary,
  User,
} from "./types";

const user: User = {
  id: 2,
  name: "Nathalie",
  email: "member@example.com",
  role: "member",
  active: true,
};
const emptySummary: Summary = {
  total_hours: "0",
  time_value: "0",
  expenses: "0",
  revenue_received: "0",
  project_contribution: "0",
  reimbursements_owed: "0",
  asset_value: "0",
  asset_count: 0,
  pending_reimbursements: 0,
  contributions: [],
};
const emptyDropdowns: DropdownCatalog = { revision: 0, lists: [] };

const dropdownCatalog: DropdownCatalog = {
  revision: 7,
  lists: [
    {
      id: 1,
      name: "Departments",
      active: true,
      revision: 2,
      updated_at: "2026-12-15T12:00:00Z",
      options: [
        {
          id: 11,
          value: "Operations",
          label: "Business Operations",
          active: false,
          sort_order: 0,
        },
        {
          id: 12,
          value: "Marketing",
          label: "Marketing",
          active: true,
          sort_order: 1,
        },
      ],
      assignments: [
        {
          id: 31,
          kind: "expense",
          label: "Department",
          field_key: "custom_department",
          target_field: null,
          required: true,
          active: true,
          sort_order: 0,
        },
        {
          id: 32,
          kind: "revenue",
          label: "Department",
          field_key: "custom_department",
          target_field: null,
          required: false,
          active: true,
          sort_order: 0,
        },
      ],
    },
    {
      id: 2,
      name: "Expense categories",
      active: true,
      revision: 1,
      updated_at: "2026-12-15T12:00:00Z",
      options: [
        {
          id: 21,
          value: "Equipment",
          label: "Supplies",
          active: true,
          sort_order: 0,
        },
      ],
      assignments: [
        {
          id: 41,
          kind: "expense",
          label: "Category",
          field_key: "category",
          target_field: "category",
          required: true,
          active: true,
          sort_order: 0,
        },
      ],
    },
  ],
};
const dropdownRecord: BusinessRecord = {
  id: 11,
  created_by: 1,
  updated_by: 1,
  updated_at: "2026-12-15T12:00:00Z",
  revision: 1,
  source: "Application",
  dropdown_values: { "31": 11 },
  data: {
    kind: "expense",
    date: "2026-12-14",
    paid_by: "Annalou",
    vendor: "Supplier",
    category: "Legacy equipment",
    project: "",
    description: "",
    amount: "25.10",
    payment_method_id: null,
    payment_source: "Business",
    financial_treatment: "Business Expense",
    reimbursement_status: "Not applicable",
    receipt_link: "",
    notes: "",
  },
};

function testProvider() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});

describe("shared record flows", () => {
  it("keeps a draft on the device for its owner until submission succeeds", async () => {
    const { wrapper, client } = testProvider();
    let available = false;
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/dropdowns") return Response.json(emptyDropdowns);
      if (init?.method === "POST" && !available)
        return Response.json({ detail: "Unavailable" }, { status: 503 });
      return Response.json(url.includes("/summary") ? emptySummary : []);
    });
    vi.stubGlobal("fetch", request);
    const owner = renderHook(() => useDeviceDrafts(user.id), { wrapper });
    const editor = renderHook(() => useRecordEditor({ kind: "time" }, user, vi.fn()), { wrapper });
    act(() => editor.result.current.setField("hours", "2.25"));
    act(() => editor.result.current.saveDraft());
    await waitFor(() => expect(owner.result.current.drafts).toHaveLength(1));
    const [local] = owner.result.current.drafts;
    expect(request.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    const other = renderHook(() => useDeviceDrafts(user.id + 1), { wrapper });
    expect(other.result.current.drafts).toHaveLength(0);
    const review = renderHook(() => useRecordEditor({ kind: "time", local }, user, vi.fn()), { wrapper });
    await waitFor(() => expect(review.result.current.dropdowns.isSuccess).toBe(true));
    expect(review.result.current.draft).toMatchObject({ hours: "2.25" });
    await act(async () => { await expect(review.result.current.submit()).rejects.toThrow("Unavailable"); });
    expect(owner.result.current.drafts).toHaveLength(1);
    available = true;
    await act(async () => { await review.result.current.submit(); });
    await waitFor(() => expect(owner.result.current.drafts).toHaveLength(0));
    client.clear();
  });

  it("filters outstanding revenue by period without offsetting other debts with overpayments", async () => {
    const year = new Date().getFullYear();
    const records: BusinessRecord[] = [
      {
        contract: "1000.00",
        received: "400.00",
        date: `${year}-01-01`,
        status: "Partially paid" as const,
      },
      {
        contract: "200.00",
        received: "0.00",
        date: `${year - 1}-01-01`,
        status: "Unpaid" as const,
      },
      {
        contract: "50.00",
        received: "60.00",
        date: `${year}-01-01`,
        status: "Paid" as const,
      },
    ].map((entry, index) => ({
      id: index + 1,
      created_by: 1,
      updated_by: 1,
      revision: 1,
      updated_at: `${entry.date}T12:00:00Z`,
      source: "Application",
      dropdown_values: {},
      data: {
        kind: "revenue",
        date: entry.date,
        revenue_stream: "Consulting",
        project: "",
        client: `Client ${index + 1}`,
        generated_by: "Annalou",
        delivered_by: "Nathalie",
        contract_value: entry.contract,
        amount_received: entry.received,
        receipt_mode: index === 0 ? "Transaction-backed" : "Manual",
        direct_expenses: "0.00",
        member_compensation: "0.00",
        payment_status: entry.status,
        notes: "",
      },
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url.includes("/summary")
            ? emptySummary
            : url.includes("/payment-methods")
              ? []
              : url.includes("/transactions")
                ? [{ business_date: `${year}-01-01`, net_sales: "400.00", project_revenue_id: 1 }, { business_date: `${year}-01-01`, net_sales: "7.50", project_revenue_id: null }]
                : records,
        ),
      ),
    );
    const { wrapper, client } = testProvider();
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(result.current.records.isSuccess).toBe(true));
    expect(result.current.outstandingRevenue).toBe(800);
    await waitFor(() => expect(result.current.months[0].revenue).toBe(467.5));
    expect(result.current.unpaidCount).toBe(1);
    expect(result.current.partialCount).toBe(1);
    act(() => result.current.setPeriod("year"));
    expect(result.current.outstandingRevenue).toBe(600);
    expect(result.current.unpaidCount).toBe(0);
    expect(result.current.partialCount).toBe(1);
    client.clear();
  });

  it("refetches the record list and financial totals after a successful mutation", async () => {
    const data: ExpenseEntry = {
      kind: "expense",
      date: "2026-12-14",
      paid_by: "Annalou",
      vendor: "Print shop",
      category: "Marketing",
      project: "",
      description: "",
      amount: "25.10",
      payment_method_id: null,
      payment_source: "Business",
      financial_treatment: "Business Expense",
      reimbursement_status: "Not applicable",
      receipt_link: "",
      notes: "",
    };
    const stored: BusinessRecord = {
      id: 3,
      data,
      created_by: 1,
      updated_by: 1,
      revision: 1,
      source: "Application",
      updated_at: "2026-12-14T12:00:00Z",
      dropdown_values: {},
    };
    let saved = false;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/payment-methods")) return Response.json([]);
      if (init?.method === "POST") {
        saved = true;
        return Response.json(stored, { status: 201 });
      }
      if (url.includes("/summary"))
        return Response.json({
          ...emptySummary,
          expenses: saved ? "25.10" : "0",
        });
      return Response.json(saved ? [stored] : []);
    });
    vi.stubGlobal("fetch", fetchMock);
    const { wrapper, client } = testProvider();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(
      () => ({ records: useRecords(), summary: useSummary(), ...useRecordMutations() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.records.isSuccess).toBe(true));
    expect(result.current.summary.data?.expenses).toBe("0");
    await act(async () => {
      await result.current.save.mutateAsync({ data });
    });
    await waitFor(() =>
      expect(result.current.summary.data?.expenses).toBe("25.10"),
    );
    expect(result.current.records.data?.[0].id).toBe(3);
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/records" && init?.method === "GET",
      ),
    ).toHaveLength(2);
    expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([["records"], ["summary"], ["audit"]]);
    client.clear();
  });

  it("preserves an unsaved edit and exposes a conflicting revision for the user", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/dropdowns") return Response.json(emptyDropdowns);
        if (init?.method === "PUT")
          return Response.json(
            {
              detail:
                "This record was changed by another user. Refresh and try again.",
            },
            { status: 409 },
          );
        return Response.json(url.includes("/summary") ? emptySummary : []);
      }),
    );
    const record: BusinessRecord = {
      id: 1,
      data: {
        kind: "time",
        date: "2026-12-14",
        partner: "Annalou",
        category: "Administration",
        project: "",
        description: "",
        hours: "2.25",
        hourly_rate: "50",
        compensation_paid: "0",
        notes: "",
      },
      created_by: 1,
      updated_by: 1,
      revision: 1,
      source: "Application",
      updated_at: "2026-12-14T12:00:00Z",
      dropdown_values: {},
    };
    const onClose = vi.fn();
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "time", record }, user, onClose),
      { wrapper },
    );
    await waitFor(() => expect(result.current.dropdowns.isSuccess).toBe(true));
    act(() => result.current.setField("notes", "My unsaved update"));
    await act(async () => {
      await expect(result.current.submit()).rejects.toThrow(
        "changed by another user",
      );
    });
    await waitFor(() => expect(result.current.save.isError).toBe(true));
    expect(result.current.draft.notes).toBe("My unsaved update");
    expect(onClose).not.toHaveBeenCalled();
    expect(result.current.protectedExpense).toBe(false);
    client.clear();
  });

  it("keeps the funding and review state consistent when financial treatment changes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(url.includes("/summary") ? emptySummary : []),
      ),
    );
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "expense" }, user, vi.fn()),
      { wrapper },
    );
    act(() => result.current.setField("financial_treatment", "Reimbursement"));
    expect(result.current.draft).toMatchObject({
      payment_source: "Personal",
      reimbursement_status: "Pending",
    });
    act(() => result.current.setField("payment_source", "Business"));
    expect(result.current.draft).toMatchObject({
      financial_treatment: "Business Expense",
      reimbursement_status: "Not applicable",
    });
    act(() =>
      result.current.setField("financial_treatment", "Capital Contribution"),
    );
    expect(result.current.draft).toMatchObject({
      payment_source: "Personal",
      reimbursement_status: "Not applicable",
    });
    await waitFor(() => expect(result.current.save.isPending).toBe(false));
    client.clear();
  });
});

describe("payment methods on expenses", () => {
  it("prefills payer and source on selection, allows overrides, and normalizes business funding", async () => {
    const methods: PaymentMethod[] = [
      {
        id: 1,
        name: "REI credit card",
        default_paid_by: "Annalou",
        payment_source: "Personal",
        active: true,
        revision: 1,
        updated_at: "2026-12-14T12:00:00Z",
      },
      {
        id: 2,
        name: "Business checking",
        default_paid_by: "",
        payment_source: "Business",
        active: true,
        revision: 1,
        updated_at: "2026-12-14T12:00:00Z",
      },
      {
        id: 3,
        name: "Old card",
        default_paid_by: "Annalou",
        payment_source: "Personal",
        active: false,
        revision: 1,
        updated_at: "2026-12-14T12:00:00Z",
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url.includes("/payment-methods")
            ? methods
            : url.includes("/summary")
              ? emptySummary
              : [],
        ),
      ),
    );
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "expense" }, user, vi.fn()),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.paymentMethods.isSuccess).toBe(true),
    );
    expect(result.current.methodOptions.map((option) => option.value)).toEqual([
      "1",
      "2",
    ]);
    act(() => result.current.setField("payment_method_id", "1"));
    expect(result.current.draft).toMatchObject({
      payment_method_id: 1,
      paid_by: "Annalou",
      payment_source: "Personal",
    });
    act(() => result.current.setField("paid_by", "Nathalie"));
    act(() => result.current.setField("financial_treatment", "Reimbursement"));
    act(() => result.current.setField("payment_method_id", "2"));
    expect(result.current.draft).toMatchObject({
      payment_method_id: 2,
      paid_by: "Nathalie",
      payment_source: "Business",
      financial_treatment: "Business Expense",
      reimbursement_status: "Not applicable",
    });
    act(() => result.current.setField("payment_source", "Personal"));
    expect(result.current.draft).toMatchObject({
      payment_method_id: 2,
      payment_source: "Personal",
    });
    act(() => result.current.setField("payment_method_id", ""));
    expect(result.current.draft).toMatchObject({
      payment_method_id: null,
      paid_by: "Nathalie",
      payment_source: "Personal",
    });
    act(() => result.current.setField("payment_source", "Business"));
    act(() => result.current.setField("financial_treatment", "Member Loan"));
    expect(result.current.draft).toMatchObject({
      financial_treatment: "Member Loan",
      payment_source: "Personal",
      reimbursement_status: "Not applicable",
    });
    client.clear();
  });

  it("retains an inactive historical method and preserves expense values when method defaults change", async () => {
    const method: PaymentMethod = {
      id: 1,
      name: "Old REI card",
      default_paid_by: "Other payer",
      payment_source: "Business",
      active: false,
      revision: 2,
      updated_at: "2026-12-14T12:00:00Z",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url.includes("/payment-methods")
            ? [method]
            : url.includes("/summary")
              ? emptySummary
              : [],
        ),
      ),
    );
    const record: BusinessRecord = {
      id: 3,
      created_by: 1,
      updated_by: 1,
      revision: 1,
      source: "Application",
      updated_at: "2026-12-14T12:00:00Z",
      dropdown_values: {},
      data: {
        kind: "expense",
        date: "2026-12-14",
        paid_by: "Annalou",
        vendor: "Supplier",
        category: "Equipment",
        project: "",
        description: "",
        amount: "100.00",
        payment_method_id: 1,
        payment_source: "Personal",
        financial_treatment: "Business Expense",
        reimbursement_status: "Not applicable",
        receipt_link: "",
        notes: "",
      },
    };
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "expense", record }, user, vi.fn()),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.paymentMethods.isSuccess).toBe(true),
    );
    expect(result.current.methodOptions).toEqual([
      { value: "1", label: "Old REI card (inactive)", disabled: false },
    ]);
    expect(result.current.draft).toMatchObject({
      paid_by: "Annalou",
      payment_source: "Personal",
      payment_method_id: 1,
    });
    act(() => result.current.setField("notes", "Updated historical expense"));
    expect(result.current.draft).toMatchObject({
      paid_by: "Annalou",
      payment_source: "Personal",
      payment_method_id: 1,
      notes: "Updated historical expense",
    });
    client.clear();
  });
});

describe("administrator-defined dropdowns", () => {
  it("keeps add-form categories as selects while loading and accepts choices rather than search text", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      addListener: vi.fn(), removeListener: vi.fn(),
    })));
    vi.stubGlobal("ResizeObserver", class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    });
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true, value: vi.fn(),
    });
    let resolveCatalog: (response: Response) => void = () => undefined;
    const pendingCatalog = new Promise<Response>((resolve) => { resolveCatalog = resolve; });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/dropdowns") return pendingCatalog;
      return Response.json(url.startsWith("/api/summary") ? emptySummary : []);
    }));
    const { wrapper, client } = testProvider();
    render(
      <MantineProvider env="test">
        <RecordEditor state={{ kind: "expense" }} user={user} onClose={vi.fn()} />
      </MantineProvider>,
      { wrapper },
    );
    const category = screen.getByLabelText(/Category/, { selector: "input" }) as HTMLInputElement;
    expect(category.disabled).toBe(true);
    await act(async () => { resolveCatalog(Response.json(dropdownCatalog)); });
    await waitFor(() => expect(category.disabled).toBe(false));
    fireEvent.click(category);
    fireEvent.click(await screen.findByRole("option", { name: "Supplies" }));
    expect(category.value).toBe("Supplies");
    fireEvent.change(category, { target: { value: "Unlisted category" } });
    fireEvent.blur(category);
    await waitFor(() => expect(category.value).toBe("Supplies"));
    fireEvent.click(screen.getByLabelText(/Paid by/, { selector: "input" }));
    expect(await screen.findByRole("option", { name: "Annalou" })).toBeDefined();
    client.clear();
  });

  it("renders area-specific choices and saves permanent option identifiers with configuration revision", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/dropdowns") return Response.json(dropdownCatalog);
      if (url.startsWith("/api/summary")) return Response.json(emptySummary);
      if (url === "/api/payment-methods") return Response.json([]);
      if (init?.method === "POST") {
        const input = JSON.parse(String(init.body)) as {
          data: ExpenseEntry;
          dropdown_values: Record<string, number>;
        };
        return Response.json({
          ...dropdownRecord,
          id: 30,
          data: input.data,
          dropdown_values: input.dropdown_values,
        });
      }
      return Response.json([dropdownRecord]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const { wrapper, client } = testProvider();
    const onClose = vi.fn();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "expense" }, user, onClose),
      { wrapper },
    );
    await waitFor(() => expect(result.current.dropdowns.isSuccess).toBe(true));
    expect(
      result.current.customFields.map((field) => field.assignment.id),
    ).toEqual([31]);
    expect(
      result.current.customFields[0].options.map((option) => option.value),
    ).toEqual(["12"]);
    act(() => {
      result.current.setField("vendor", "Supplier");
      result.current.setField("category", "Equipment");
      result.current.setField("amount", "25.10");
      result.current.setDropdownValue("31", "12");
    });
    await act(async () => {
      await result.current.submit();
    });
    const request = fetchMock.mock.calls.find(
      ([url, options]) => url === "/api/records" && options?.method === "POST",
    );
    expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({
      data: { category: "Equipment" },
      dropdown_values: { "31": 12 },
      dropdown_revision: 7,
    });
    expect(onClose).toHaveBeenCalledOnce();
    client.clear();
  });

  it("retains archived selections and legacy text, grandfathers missing required values, and tracks unsaved dropdown changes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url === "/api/dropdowns"
            ? dropdownCatalog
            : url.startsWith("/api/summary")
              ? emptySummary
              : url === "/api/payment-methods"
                ? []
                : [dropdownRecord],
        ),
      ),
    );
    const { wrapper, client } = testProvider();
    const onClose = vi.fn();
    const { result, unmount } = renderHook(
      () =>
        useRecordEditor(
          { kind: "expense", record: dropdownRecord },
          user,
          onClose,
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.dropdowns.isSuccess).toBe(true));
    expect(result.current.customFields[0].options).toContainEqual({
      value: "11",
      label: "Business Operations (archived)",
      disabled: false,
    });
    expect(result.current.boundFields[0].options).toContainEqual({
      value: "Legacy equipment",
      label: "Legacy equipment (previous value)",
      disabled: false,
    });
    act(() => result.current.setDropdownValue("31", "12"));
    act(() => result.current.close());
    expect(result.current.confirmDiscard).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(dropdownRecord.dropdown_values).toEqual({ "31": 11 });
    unmount();
    const legacy = renderHook(
      () =>
        useRecordEditor(
          {
            kind: "expense",
            record: { ...dropdownRecord, dropdown_values: {} },
          },
          user,
          vi.fn(),
        ),
      { wrapper },
    );
    await waitFor(() =>
      expect(legacy.result.current.dropdowns.isSuccess).toBe(true),
    );
    expect(legacy.result.current.customFields[0].required).toBe(false);
    client.clear();
  });

  it("subscribes only to records for the focused records hook", async () => {
    const fetchMock = vi.fn(async () => Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    const { wrapper, client } = testProvider();
    const { result } = renderHook(() => useRecords(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock.mock.calls).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/records", expect.anything());
    client.clear();
  });

  it("refreshes searchable values in record lists and global search when catalogs change", async () => {
    const record = {
      ...dropdownRecord,
      data: { ...dropdownRecord.data, payment_method_id: 1 },
    };
    const method: PaymentMethod = {
      id: 1,
      name: "Original card",
      default_paid_by: "",
      payment_source: "Business",
      active: true,
      revision: 1,
      updated_at: "2026-12-14T12:00:00Z",
    };
    const fetchMock = vi.fn(async (url: string) =>
      Response.json(
        url === "/api/dropdowns"
          ? dropdownCatalog
          : url === "/api/payment-methods"
            ? [method]
            : [record],
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => ({
        list: useRecordList("expense"),
        global: useGlobalSearch(),
      }),
      { wrapper },
    );
    await waitFor(() =>
      expect(
        result.current.list.paymentMethods.isSuccess &&
          result.current.list.dropdowns.isSuccess &&
          result.current.list.recordsQuery.isSuccess,
      ).toBe(true),
    );
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
      "/api/dropdowns",
      "/api/payment-methods",
      "/api/records",
    ]);
    act(() => {
      result.current.list.setSearch("new card");
      result.current.global.setQuery("new card");
    });
    expect(result.current.list.filtered).toEqual([]);
    expect(result.current.global.matches).toEqual([]);
    act(() =>
      client.setQueryData(["payment-methods"], [{ ...method, name: "New card" }]),
    );
    await waitFor(() => {
      expect(result.current.list.filtered).toEqual([record]);
      expect(result.current.global.matches).toEqual([record]);
    });
    act(() => {
      result.current.list.setSearch("renamed department");
      result.current.global.setQuery("renamed department");
    });
    const renamed = structuredClone(dropdownCatalog);
    renamed.lists[0].options[0].label = "Renamed department";
    act(() => client.setQueryData(["dropdowns"], renamed));
    await waitFor(() => {
      expect(result.current.list.filtered).toEqual([record]);
      expect(result.current.global.matches).toEqual([record]);
    });
    client.clear();
  });

  it("searches renamed choices, filters unassigned selections, and exports readable formula-safe dropdown values", async () => {
    const records = [
      dropdownRecord,
      { ...dropdownRecord, id: 12, dropdown_values: {} },
      { ...dropdownRecord, id: 13, dropdown_values: { "31": 12 } },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        Response.json(
          url === "/api/dropdowns"
            ? dropdownCatalog
            : url.startsWith("/api/summary")
              ? emptySummary
              : url === "/api/payment-methods"
                ? []
                : records,
        ),
      ),
    );
    const { wrapper, client } = testProvider();
    const { result } = renderHook(() => useRecordList("expense"), { wrapper });
    await waitFor(() =>
      expect(
        result.current.dropdowns.isSuccess &&
          result.current.recordsQuery.isSuccess,
      ).toBe(true),
    );
    act(() => result.current.setSearch("Business operations"));
    expect(result.current.filtered.map((record) => record.id)).toEqual([11]);
    act(() => {
      result.current.setSearch("");
      result.current.setDropdownFilter("31", "unassigned");
    });
    expect(result.current.filtered.map((record) => record.id)).toEqual([12]);
    act(() => result.current.setDropdownFilter("31", "12"));
    expect(result.current.filtered.map((record) => record.id)).toEqual([13]);
    let downloaded: Blob | undefined;
    vi.stubGlobal("URL", {
      createObjectURL: (value: Blob) => {
        downloaded = value;
        return "blob:test";
      },
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    const renamed = structuredClone(dropdownCatalog);
    renamed.lists[0].options[1].label = "=2+2";
    exportCsv(result.current.filtered, "dropdown-records", [], renamed);
    expect(downloaded).toBeDefined();
    const exported = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(downloaded!);
    });
    expect(exported).toContain('"dropdown_custom_department"');
    expect(exported).toContain('"\'=2+2"');
    client.clear();
  });
});
