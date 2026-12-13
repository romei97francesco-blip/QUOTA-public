import type { SplitType } from './lib/splits.js';
import type { PublicUser } from '../../shared/types.js';

export type { PublicUser };

export interface UserRow {
  id: number;
  name: string;
  username: string;
  password_hash: string;
  color: string;
  created_at: string;
}

export interface GroupRow {
  id: number;
  name: string;
  emoji: string;
  currency: string;
  archived: number;
  created_by: number | null;
  created_at: string;
}

export interface ExpenseRow {
  id: number;
  group_id: number;
  description: string;
  amount_cents: number;
  currency: string;
  category: string;
  paid_by: number;
  spent_on: string;
  notes: string | null;
  split_type: SplitType;
  created_by: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  payer_name: string;
  payer_username: string;
  payer_color: string;
  group_name: string;
  group_emoji: string;
  comment_count: number;
}

export interface ShareRow {
  expense_id: number;
  user_id: number;
  share_cents: number;
  weight: number;
}

export interface SettlementRow {
  id: number;
  group_id: number;
  from_user: number;
  to_user: number;
  amount_cents: number;
  currency: string;
  settled_on: string;
  note: string | null;
  created_by: number;
  created_at: string;
  deleted_at: string | null;
}

export interface CommentRow {
  id: number;
  expense_id: number;
  user_id: number;
  body: string;
  created_at: string;
  user_name: string;
  user_color: string;
  user_username: string;
}

export interface ShoppingItemRow {
  id: number;
  group_id: number;
  name: string;
  quantity: string;
  category: string;
  checked: number;
  needed: number;
  created_by: number | null;
  assigned_to: number | null;
  created_at: string;
  updated_at: string;
  checked_at: string | null;
}

export function toPublicUser(user: UserRow | PublicUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    color: user.color,
  };
}
