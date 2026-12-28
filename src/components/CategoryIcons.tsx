import React from 'react';
import {
  BookOpen,
  Car,
  Coffee,
  Dumbbell,
  Gamepad2,
  Gift,
  Heart,
  Home,
  Music,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Utensils,
  Zap,
} from 'lucide-react-native';
import type { Category, CategoryIconKey } from '../db/types';
import type { ResolvedThemeMode } from '../theme/tokens';

export const CATEGORY_ICON_KEYS: CategoryIconKey[] = [
  'cart',
  'utensils',
  'coffee',
  'car',
  'gamepad',
  'bag',
  'home',
  'heart',
  'bolt',
  'plane',
  'gift',
  'music',
  'dumbbell',
  'book',
  'tag',
];

const ICON_MAP: Record<
  CategoryIconKey,
  React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>
> = {
  cart: ShoppingCart,
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  gamepad: Gamepad2,
  bag: ShoppingBag,
  home: Home,
  heart: Heart,
  bolt: Zap,
  plane: Plane,
  gift: Gift,
  music: Music,
  dumbbell: Dumbbell,
  book: BookOpen,
  tag: Tag,
};

export const PAIRED_SWATCHES: { light: string; dark: string }[] = [
  { light: '#2F7D57', dark: '#7EC699' },
  { light: '#C45D3B', dark: '#E89B6C' },
  { light: '#A66D24', dark: '#EBC16D' },
  { light: '#3A7499', dark: '#8BBCD8' },
  { light: '#7B5399', dark: '#C7A0D9' },
  { light: '#B54B6E', dark: '#E595A8' },
  { light: '#515E99', dark: '#A8B0DC' },
  { light: '#2A7F76', dark: '#76C7BA' },
  { light: '#C44545', dark: '#E87A7A' },
  { light: '#6C7D32', dark: '#B7C97E' },
];

export function getCategoryColor(
  category: Pick<Category, 'colorLight' | 'colorDark'>,
  mode: ResolvedThemeMode
): string {
  return mode === 'light' ? category.colorLight : category.colorDark;
}

export function CategoryIcon({
  name,
  size = 16,
  color,
  strokeWidth = 1.9,
}: {
  name: CategoryIconKey;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon size={size} color={color} strokeWidth={strokeWidth} />;
}
