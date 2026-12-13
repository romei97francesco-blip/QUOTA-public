import type { CurrencyBalance, NetBalance, PublicUser, Transfer } from '../../../shared/types';
import type { SplitType } from '../../../shared/splits';

export type { CurrencyBalance, NetBalance, PublicUser, SplitType, Transfer };

export interface SpaceSummary {
  id: number;
  currency: string;
  memberCount: number;
  expenseCount: number;
  lastExpenseOn: string | null;
  balances: CurrencyBalance;
  myNetCents: number;
}

export interface ExpenseShare {
  userId: number;
  shareCents: number;
  weight: number;
}

export interface Expense {
  id: number;
  description: string;
  amountCents: number;
  currency: string;
  category: string;
  paidBy: number;
  payer: PublicUser;
  spentOn: string;
  notes: string | null;
  splitType: SplitType;
  createdAt: string;
  updatedAt: string;
  shares: ExpenseShare[];
  commentCount: number;
  settled: boolean;
}

export interface Comment {
  id: number;
  body: string;
  createdAt: string;
  user: PublicUser;
}

export interface ExpenseDetail extends Expense {
  comments: Comment[];
}

export interface Settlement {
  id: number;
  fromUser: PublicUser;
  toUser: PublicUser;
  amountCents: number;
  currency: string;
  settledOn: string;
  note: string | null;
  createdAt: string;
}

export interface ActivityItem {
  id: number;
  type: string;
  createdAt: string;
  actor: PublicUser | null;
  payload: Record<string, unknown>;
  /** Present only for expense events: whether the expense is fully settled. */
  settled?: boolean;
}

export interface SpaceStats {
  currency: string;
  monthly: { month: string; totalCents: number }[];
  categories: { category: string; totalCents: number }[];
  members: { userId: number; paidCents: number; shareCents: number }[];
}

export interface SpaceDetail {
  space: SpaceSummary;
  members: PublicUser[];
  balances: CurrencyBalance;
  stats: SpaceStats;
}

export interface Overview {
  members: PublicUser[];
  space: SpaceSummary;
  overall: CurrencyBalance[];
  recentExpenses: Expense[];
  recentActivity: ActivityItem[];
  month: {
    current: { currency: string; totalCents: number }[];
    previous: { currency: string; totalCents: number }[];
  };
}

export interface Status {
  configured: boolean;
  memberCount: number;
}

export interface SessionPayload {
  user: PublicUser;
  members: PublicUser[];
}

export interface ApiToken {
  id: number;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

/** Returned only once, right after creation: the plaintext token is not stored. */
export interface CreatedApiToken extends ApiToken {
  token: string;
}

export interface ShoppingItem {
  id: number;
  name: string;
  quantity: string;
  category: string;
  checked: boolean;
  needed: boolean;
  assignedTo: number | null;
  createdAt: string;
  updatedAt: string;
  checkedAt: string | null;
}
