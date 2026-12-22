export type Role = "admin" | "member";
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}
export type Kind = "time" | "expense" | "revenue" | "asset";
export type Money = string;
export interface PaymentMethodInput {
  name: string;
  default_paid_by: string;
  payment_source: "Business" | "Personal";
  active: boolean;
}
export interface PaymentMethod extends PaymentMethodInput {
  id: number;
  revision: number;
  updated_at: string;
}
interface DatedEntry {
  event_id?: number | null;
  date: string;
  notes: string;
}
export interface TimeEntry extends DatedEntry {
  kind: "time";
  partner: string;
  category: string;
  project: string;
  description: string;
  hours: string;
  hourly_rate: Money;
  compensation_paid: Money;
}
export interface ExpenseEntry extends DatedEntry {
  kind: "expense";
  paid_by: string;
  vendor: string;
  category: string;
  project: string;
  description: string;
  amount: Money;
  payment_method_id: number | null;
  payment_source: "Business" | "Personal";
  financial_treatment:
    | "Business Expense"
    | "Reimbursement"
    | "Capital Contribution"
    | "Member Loan"
    | "Pending Review";
  reimbursement_status:
    "Not applicable" | "Pending" | "Approved" | "Paid" | "Rejected";
  receipt_link: string;
}
export interface RevenueEntry extends DatedEntry {
  kind: "revenue";
  revenue_stream: string;
  project: string;
  client: string;
  generated_by: string;
  delivered_by: string;
  contract_value: Money;
  amount_received: Money;
  receipt_mode?: "Manual" | "Transaction-backed";
  direct_expenses: Money;
  member_compensation: Money;
  payment_status: "Unpaid" | "Partially paid" | "Paid";
}
export interface AssetEntry {
  kind: "asset";
  asset: string;
  category: string;
  quantity: number;
  legal_owner: string;
  assigned_user: string;
  original_purchase_price: Money;
  current_market_value: Money;
  ownership_classification:
    | "Personal - Shared Use"
    | "Personal - Leased"
    | "Capital Contribution"
    | "Company-Owned"
    | "Licensed"
    | "Pending Decision"
    | "Business-owned"
    | "Personally-owned"
    | "Shared"
    | "Leased";
  purchase_date: string;
  maintenance_responsibility: string;
  insurance_responsibility: string;
  notes: string;
}
export type Entry = TimeEntry | ExpenseEntry | RevenueEntry | AssetEntry;
export interface BusinessRecord {
  id: number;
  data: Entry;
  created_by: number | null;
  updated_by: number | null;
  updated_at: string;
  revision: number;
  source: string;
  has_receipt?: boolean;
  dropdown_values: Record<string, number>;
}

export interface DropdownOptionInput {
  id?: number | null;
  label: string;
  sort_order: number;
  active: boolean;
}
export interface DropdownOption extends DropdownOptionInput {
  id: number;
  value: string;
}
export interface DropdownAssignmentInput {
  id?: number | null;
  kind: Kind;
  label: string;
  field_key: string;
  target_field: "category" | "revenue_stream" | null;
  required: boolean;
  sort_order: number;
  active: boolean;
}
export interface DropdownAssignment extends DropdownAssignmentInput {
  id: number;
}
export interface DropdownListInput {
  name: string;
  active: boolean;
  options: DropdownOptionInput[];
  assignments: DropdownAssignmentInput[];
}
export interface DropdownList extends DropdownListInput {
  id: number;
  revision: number;
  updated_at: string;
  options: DropdownOption[];
  assignments: DropdownAssignment[];
}
export interface DropdownCatalog {
  revision: number;
  lists: DropdownList[];
}
export interface Contribution {
  partner: string;
  hours: string;
  hours_percentage: string;
  time_value: Money;
  compensation_paid: Money;
  personal_expenses: Money;
  reimbursements_owed: Money;
  capital_contributions: Money;
  revenue_generated: Money;
}
export interface Summary {
  total_hours: string;
  time_value: Money;
  expenses: Money;
  revenue_received: Money;
  project_contribution: Money;
  transaction_processing_fees?: Money;
  reimbursements_owed: Money;
  asset_value: Money;
  asset_count: number;
  pending_reimbursements: number;
  contributions: Contribution[];
}
export interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  target: string;
  created_at: string;
}
export interface UserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}
export interface UserUpdate {
  name: string;
  email: string;
  role: Role;
  active: boolean;
  password?: string;
}
export interface DeviceDraft {
  id: string;
  data: TimeEntry | ExpenseEntry;
  dropdownValues: Record<string, number | null>;
  receipt?: string;
}
export interface EditorState {
  local?: DeviceDraft;
  kind: Kind;
  record?: BusinessRecord;
}
