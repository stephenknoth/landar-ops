import type { ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWorkspace } from "./useWorkspace";
import { useRecordEditor } from "./useRecordEditor";
import { useDashboard } from "./useDashboard";
import type {
  BusinessRecord,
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
});

describe("shared record flows", () => {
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
              : records,
        ),
      ),
    );
    const { wrapper, client } = testProvider();
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(result.current.records.isSuccess).toBe(true));
    expect(result.current.outstandingRevenue).toBe(800);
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
    const { result } = renderHook(() => useWorkspace(), { wrapper });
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
    client.clear();
  });

  it("preserves an unsaved edit and exposes a conflicting revision for the user", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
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
    };
    const onClose = vi.fn();
    const { wrapper, client } = testProvider();
    const { result } = renderHook(
      () => useRecordEditor({ kind: "time", record }, user, onClose),
      { wrapper },
    );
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
