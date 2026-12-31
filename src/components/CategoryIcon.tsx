import {
  ArrowLeftRight,
  ArrowDownLeft,
  Car,
  HeartPulse,
  Home,
  Receipt,
  Scale,
  ShoppingBag,
  Smartphone,
  Target,
  Utensils,
} from 'lucide-react';
import type { ExpenseCategoryCode, TransactionType } from '../types/finance';

interface CategoryIconProps {
  type: TransactionType;
  category?: ExpenseCategoryCode;
  className?: string;
}

export function CategoryIcon({ type, category, className = 'w-4 h-4' }: CategoryIconProps) {
  if (type === 'income') {
    return <ArrowDownLeft className={className} aria-hidden="true" />;
  }
  if (type === 'withdrawal') {
    return <ArrowLeftRight className={className} aria-hidden="true" />;
  }

  switch (category) {
    case 'Kns':
      return <Utensils className={className} aria-hidden="true" />;
    case 'Trs':
      return <Car className={className} aria-hidden="true" />;
    case 'Prb':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'Rmh':
      return <Home className={className} aria-hidden="true" />;
    case 'Tgh':
      return <Receipt className={className} aria-hidden="true" />;
    case 'Top':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'Kes':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'Slh':
      return <Scale className={className} aria-hidden="true" />;
    case 'Tab':
      return <Target className={className} aria-hidden="true" />;
    default:
      return <Utensils className={className} aria-hidden="true" />;
  }
}
