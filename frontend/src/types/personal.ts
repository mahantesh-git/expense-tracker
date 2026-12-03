export type AllocationMode = 'amount' | 'percent';

export interface PersonalSection {
  _id: string;
  name: string;
  allocated: number;
  color: string;
  order: number;
  archived: boolean;
  spent: number;
  remaining: number;
  usedPct: number;
  overspent: boolean;
}

export interface CycleSummary {
  total: number;
  allocated: number;
  unallocated: number;
  totalSpent: number;
  remaining: number;
}

export interface IncomeTopUp {
  _id: string;
  amount: number;
  note: string;
  date: string;
}

export interface SectionTransfer {
  _id: string;
  fromSectionId: string;
  toSectionId: string;
  amount: number;
  date: string;
}

export interface PersonalCycle {
  _id: string;
  label: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
  sections: PersonalSection[];
  summary: CycleSummary;
  topUps: IncomeTopUp[];
  transfers: SectionTransfer[];
  shouldPromptNewCycle: boolean;
}

export interface CycleListItem {
  _id: string;
  label: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
  totalSpent: number;
  remaining: number;
  sectionCount: number;
}

export interface PersonalExpense {
  _id: string;
  cycle: string;
  sectionId: string;
  amount: number;
  note: string;
  date: string;
  createdAt?: string;
}

export interface SectionDraft {
  name: string;
  color: string;
  mode: AllocationMode;
  value: number;
}

export const SECTION_COLORS = [
  '#e03d52',
  '#34d399',
  '#60a5fa',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#2dd4bf',
  '#fb923c',
];
