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
  tags: string[];
  created_at: string;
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
  }[];
}

export interface Home {
  today: string;
  safe_to_spend: SafeToSpend;
  period: Period;
  top_categories: Category[];
  last_account_id: string | null;
  has_accounts: boolean;
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  prefs: { theme?: "light" | "dark" };
}
