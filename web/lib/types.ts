export type AccountKind = "cash" | "bank" | "ewallet" | "savings" | "investment" | "credit_card" | "paylater" | "loan";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  is_liability: boolean;
  is_spendable: boolean;
  credit_limit: number | null;
  available_limit: number | null;
  statement_day: number | null;
  due_day: number | null;
  sort_order: number;
  archived: boolean;
  balance: number;
  last_used: string | null;
}

export interface NetWorth {
  money: number;
  debt: number;
  net_worth: number;
}

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  kind: "expense" | "income";
  system_key: string | null;
  icon: string | null;
  color: string | null;
  archived: boolean;
  children?: Category[];
}

export interface Txn {
  id: string;
  account_id: string;
  account_name: string;
  from_account_id?: string;
  from_account_name?: string;
  txn_date: string;
  amount: number;
  kind: "expense" | "income" | "transfer" | "adjustment" | "opening";
  category_id: string | null;
  category_name: string | null;
  category_parent: string | null;
  category_color: string | null;
  note: string | null;
  transfer_group_id: string | null;
  event_id?: string | null;
  event_name?: string | null;
  tags: string[];
  created_at: string;
  installment_count?: number;
  installment_monthly?: number;
  installment_fee?: number;
  splits?: { category_id: string; category_name: string; category_color: string | null; amount: number; note: string | null }[];
}

export interface Period {
  start: string;
  end: string;
  is_current: boolean;
  income: number;
  expense: number;
  prev: string | null;
  next: string | null;
}

export interface SafeToSpend {
  daily: number;
  spent_today: number;
  left_today: number;
  pool: number;
  start_of_day_balance: number;
  unpaid_bills: number;
  routine_reserve: number;
  planned_savings: number;
  event_reserve: number;
  days_left: number;
  today_expenses: {
    id: string;
    amount: number;
    note: string | null;
    category_name: string | null;
    category_color: string | null;
    routine: boolean;
  }[];
}

export interface Home {
  today: string;
  safe_to_spend: SafeToSpend;
  period: Period;
  top_categories: Category[];
  last_account_id: string | null;
  has_accounts: boolean;
  suggestions: Suggestion[];
}

export interface Template {
  id: string;
  name: string;
  kind: "expense" | "income";
  category_id: string;
  account_id: string | null;
  default_amount: number | null;
  note: string | null;
  window_start: number | null;
  window_end: number | null;
  weekdays: number;
  active: boolean;
  tag_ids: string[];
}

export interface Suggestion extends Template {
  use_account_id: string | null;
}

export interface Rule {
  id: string;
  name: string;
  priority: number;
  match: { note_contains?: string; account_id?: string; kind?: "expense" | "income"; amount_min?: number; amount_max?: number };
  fill: { category_id?: string; tag_ids?: string[] };
  active: boolean;
}

export interface Prefill {
  rule_id: string | null;
  rule_name: string | null;
  category_id: string | null;
  tag_ids: string[];
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  prefs: { theme?: "light" | "dark" };
}

export interface BudgetLine {
  id: string;
  plan_id: string;
  name: string;
  amount: number;
  reserve_remaining: boolean;
  rollover: boolean;
  sort_order: number;
  category_ids: string[];
  tag_ids: string[];
}

export interface BudgetPlan {
  id: string;
  name: string;
  archived: boolean;
  is_default: boolean;
  total: number;
  lines: BudgetLine[];
}

export interface BudgetLineView extends BudgetLine {
  allowance: number;
  settled: boolean;
  rollover_in: number;
  spent: number;
  left: number;
}

export interface Budget {
  period: Period;
  period_id: string;
  today: string;
  plan: { id: string; name: string } | null;
  plans: BudgetPlan[];
  lines: BudgetLineView[];
  total: number;
  spent: number;
  unbudgeted: number;
  tracked_from: string | null;
}

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export type BillKind = "fixed" | "installment" | "card_statement";

export interface Bill {
  id: string;
  name: string;
  kind: BillKind;
  amount: number | null;
  frequency: "monthly" | "yearly";
  due_day: number;
  due_month: number | null;
  pay_from_account_id: string | null;
  category_id: string | null;
  card_account_id: string | null;
  installment_id: string | null;
  starts_on: string;
  ends_on: string | null;
  archived: boolean;
}

export interface Occurrence {
  bill_id: string;
  name: string;
  kind: BillKind;
  due_date: string;
  amount: number;
  estimate: boolean;
  status: "due" | "overdue" | "paid" | "skipped";
  paid_on: string | null;
  paid_amount: number;
  transaction_id: string | null;
  account_id: string | null;
  card_account_id: string | null;
  installment_no?: number;
  installment_of?: number;
  before_payday: boolean;
}

export interface Installment {
  id: string;
  bill_id: string | null;
  account_id: string;
  title: string;
  principal: number;
  installment_amount: number;
  total_count: number;
  paid_count: number;
  principal_left: number;
  next_due: string | null;
  last_due: string;
  closed: boolean;
  origin_txn_id: string | null;
}

export interface Bills {
  today: string;
  period: { start: string; end: string };
  next_payday: string;
  due_before_payday: number;
  occurrences: Occurrence[];
  bills: Bill[];
  installments: Installment[];
}

export interface ReportCategory {
  id: string | null;
  name: string;
  color: string | null;
  amount: number;
  normal: number;
  children?: ReportCategory[];
}

export interface Report {
  today: string;
  period: { start: string; end: string; is_current: boolean; prev: string | null; next: string | null };
  day: number;
  days: number;
  expense: number;
  income: number;
  normal_to_date: number;
  normal_periods: number;
  curve: number[];
  normal_curve: number[] | null;
  cash_flow: { start: string; end: string; income: number; expense: number; partial: boolean }[];
  categories: ReportCategory[];
  income_sources: ReportCategory[];
  top: {
    id: string; txn_date: string; amount: number; note: string | null; category_name: string | null;
    category_color: string | null; account_name: string; merchant_name: string | null;
    slice_no?: number; slice_of?: number; line: "purchase" | "interest" | "fee";
  }[];
}

export interface Goal {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  account_id: string;
  account_name: string;
  per_period: number;
  color: string | null;
  archived: boolean;
  saved: number;
  moved_in_period: number;
  due_this_period: number;
  suggested_per_period: number;
  reached: boolean;
}

export interface SavingsAccount {
  id: string;
  name: string;
  balance: number;
  allocated: number;
  free: number;
}

export interface Goals {
  today: string;
  period: Period;
  planned_savings: number;
  goals: Goal[];
  accounts: SavingsAccount[];
}

export interface Allocation {
  id: string;
  date: string;
  amount: number;
  note: string | null;
  moved: boolean;
  from_event: boolean;
}

export interface EventLine {
  id: string | null;
  name: string;
  amount: number;
  category_id: string | null;
  spent: number;
}

export interface Acara {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  days: number;
  status: "upcoming" | "ongoing" | "done";
  goal_id: string | null;
  goal_name: string | null;
  notes: string | null;
  budget: number;
  spent: number;
  reserved: number;
  lines: EventLine[];
}

export interface Events {
  today: string;
  event_reserve: number;
  events: Acara[];
}

export interface BillsFeed {
  path: string | null;
  created_at: string | null;
  last_fetched_at: string | null;
}

export interface FirePlan {
  age: number | null;
  target_age: number;
  return_pct: number;
  inflation_pct: number;
  monthly_contribution: number | null;
  monthly_spend: number | null;
  exclude_tags: string[];
  emergency_goal_id: string | null;
  saved: boolean;
}

export interface FireAccount {
  id: string;
  name: string;
  balance: number;
}

export interface FireView {
  today: string;
  plan: FirePlan;
  data: {
    from: string;
    to: string;
    days: number;
    avg_spend: number;
    avg_income: number;
    suggested_contribution: number;
    invested: number;
    investments: FireAccount[];
    debt: number;
    debts: FireAccount[];
    emergency: { goal_id: string; name: string; saved: number; target: number } | null;
  };
}
