import api from './api';
import type {
  CycleListItem,
  PersonalCycle,
  PersonalExpense,
  SectionDraft,
} from '../types/personal';

export const personalApi = {
  getCurrentCycle: async (): Promise<PersonalCycle | null> => {
    const { data } = await api.get<{ cycle: PersonalCycle | null }>('/personal/cycles/current');
    return data.cycle;
  },

  createCycle: async (payload: {
    totalAmount: number;
    sections: SectionDraft[];
    label?: string;
    startDate?: string;
    endDate?: string;
    saveAsTemplate?: boolean;
  }): Promise<PersonalCycle> => {
    const { data } = await api.post<PersonalCycle>('/personal/cycles', payload);
    return data;
  },

  listCycles: async (): Promise<CycleListItem[]> => {
    const { data } = await api.get<CycleListItem[]>('/personal/cycles');
    return data;
  },

  getCycleById: async (id: string): Promise<PersonalCycle> => {
    const { data } = await api.get<PersonalCycle>(`/personal/cycles/${id}`);
    return data;
  },

  updateTotal: async (
    cycleId: string,
    payload: { totalAmount: number; rescaleFromTemplate?: boolean }
  ): Promise<PersonalCycle> => {
    const { data } = await api.patch<PersonalCycle>(`/personal/cycles/${cycleId}/total`, payload);
    return data;
  },

  addTopUp: async (
    cycleId: string,
    payload: { amount: number; note?: string; date?: string }
  ): Promise<PersonalCycle> => {
    const { data } = await api.post<PersonalCycle>(`/personal/cycles/${cycleId}/topup`, payload);
    return data;
  },

  addSection: async (
    cycleId: string,
    payload: { name: string; allocated: number; color: string }
  ): Promise<PersonalCycle> => {
    const { data } = await api.post<PersonalCycle>(`/personal/cycles/${cycleId}/sections`, payload);
    return data;
  },

  updateSection: async (
    cycleId: string,
    sectionId: string,
    payload: { name?: string; allocated?: number; color?: string }
  ): Promise<PersonalCycle> => {
    const { data } = await api.patch<PersonalCycle>(
      `/personal/cycles/${cycleId}/sections/${sectionId}`,
      payload
    );
    return data;
  },

  deleteSection: async (
    cycleId: string,
    sectionId: string,
    moveToSectionId?: string
  ): Promise<PersonalCycle> => {
    const qs = moveToSectionId ? `?moveToSectionId=${encodeURIComponent(moveToSectionId)}` : '';
    const { data } = await api.delete<PersonalCycle>(
      `/personal/cycles/${cycleId}/sections/${sectionId}${qs}`
    );
    return data;
  },

  transfer: async (
    cycleId: string,
    payload: { fromSectionId: string; toSectionId: string; amount: number }
  ): Promise<PersonalCycle> => {
    const { data } = await api.post<PersonalCycle>(`/personal/cycles/${cycleId}/transfer`, payload);
    return data;
  },

  listExpenses: async (params?: {
    cycleId?: string;
    sectionId?: string;
    limit?: number;
  }): Promise<PersonalExpense[]> => {
    const { data } = await api.get<PersonalExpense[]>('/personal/expenses', { params });
    return data;
  },

  createExpense: async (payload: {
    cycleId: string;
    sectionId: string;
    amount: number;
    note?: string;
    date?: string;
  }): Promise<PersonalExpense> => {
    const { data } = await api.post<PersonalExpense>('/personal/expenses', payload);
    return data;
  },

  updateExpense: async (
    id: string,
    payload: { amount?: number; sectionId?: string; note?: string; date?: string }
  ): Promise<PersonalExpense> => {
    const { data } = await api.patch<PersonalExpense>(`/personal/expenses/${id}`, payload);
    return data;
  },

  deleteExpense: async (id: string): Promise<void> => {
    await api.delete(`/personal/expenses/${id}`);
  },

  getTemplate: async (): Promise<{ sections: SectionDraft[] }> => {
    const { data } = await api.get<{ sections: SectionDraft[] }>('/personal/template');
    return data;
  },

  saveTemplate: async (sections: SectionDraft[]): Promise<{ sections: SectionDraft[] }> => {
    const { data } = await api.put<{ sections: SectionDraft[] }>('/personal/template', { sections });
    return data;
  },
};
