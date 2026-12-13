import {
  Car,
  Gift,
  HeartPulse,
  House,
  Plane,
  Popcorn,
  Receipt,
  Tag,
  UtensilsCrossed,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface Category {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Signature hue used for the category chip. */
  color: string;
  /** Translucent version of `color`, for backgrounds. */
  soft: string;
}

export const CATEGORIES: Category[] = [
  { id: 'general', label: 'Generale', icon: Receipt, color: '#c9f24d', soft: 'rgba(201,242,77,0.14)' },
  { id: 'food', label: 'Cibo e spesa', icon: UtensilsCrossed, color: '#ffb86b', soft: 'rgba(255,184,107,0.14)' },
  { id: 'home', label: 'Casa', icon: House, color: '#8f7dff', soft: 'rgba(143,125,255,0.16)' },
  { id: 'transport', label: 'Trasporti', icon: Car, color: '#5ee6a8', soft: 'rgba(94,230,168,0.14)' },
  { id: 'utilities', label: 'Bollette', icon: Zap, color: '#ffd166', soft: 'rgba(255,209,102,0.14)' },
  { id: 'leisure', label: 'Tempo libero', icon: Popcorn, color: '#ff7a6b', soft: 'rgba(255,122,107,0.14)' },
  { id: 'health', label: 'Salute', icon: HeartPulse, color: '#ff8fb1', soft: 'rgba(255,143,177,0.14)' },
  { id: 'travel', label: 'Viaggi', icon: Plane, color: '#5cc8ff', soft: 'rgba(92,200,255,0.14)' },
  { id: 'gifts', label: 'Regali', icon: Gift, color: '#e879f9', soft: 'rgba(232,121,249,0.14)' },
  { id: 'other', label: 'Altro', icon: Tag, color: '#9aa3b2', soft: 'rgba(154,163,178,0.14)' },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((category) => [category.id, category]));

export function categoryOf(id: string): Category {
  return CATEGORY_MAP.get(id) ?? CATEGORIES[CATEGORIES.length - 1];
}
