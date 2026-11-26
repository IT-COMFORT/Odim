// Kanban stages: built-in defaults per industry, and helpers shared by the
// Kanban board and Tizim konstruktori. Saved stages (from the API) replace the
// defaults for that industry once an admin has edited them.

export interface StageDef {
  id: string;
  title: string;
  color: string;
  isWon: boolean; // the "sold / closed" stage
}

export type IndustryKey = 'avtosalon' | 'beauty' | 'agency' | 'plumbing';

export const INDUSTRY_KEYS: IndustryKey[] = ['avtosalon', 'beauty', 'agency', 'plumbing'];

export const DEFAULT_STAGES: Record<IndustryKey, StageDef[]> = {
  avtosalon: [
    { id: 'col-1', title: 'Lid keldi', color: '#AE00FF', isWon: false },
    { id: 'col-2', title: 'Test-drayv', color: '#002BFF', isWon: false },
    { id: 'col-3', title: 'Qaror qabul qilish', color: '#F59E0B', isWon: false },
    { id: 'col-4', title: 'Shartnoma', color: '#00FF2B', isWon: false },
    { id: 'col-5', title: 'Mashina topshirildi', color: '#10B981', isWon: true }
  ],
  beauty: [
    { id: 'col-1', title: "So'rov", color: '#AE00FF', isWon: false },
    { id: 'col-2', title: 'Vaqt bron qilindi', color: '#002BFF', isWon: false },
    { id: 'col-3', title: "Xizmat ko'rsatildi", color: '#F59E0B', isWon: false },
    { id: 'col-4', title: "To'lov qilindi", color: '#10B981', isWon: true }
  ],
  agency: [
    { id: 'col-1', title: 'Brif olindi', color: '#AE00FF', isWon: false },
    { id: 'col-2', title: 'KP yuborildi', color: '#002BFF', isWon: false },
    { id: 'col-3', title: 'Shartnoma', color: '#F59E0B', isWon: false },
    { id: 'col-4', title: 'Ish jarayonda', color: '#8B5CF6', isWon: false },
    { id: 'col-5', title: 'Qabul qilindi', color: '#10B981', isWon: true }
  ],
  plumbing: [
    { id: 'col-1', title: 'Buyurtma', color: '#AE00FF', isWon: false },
    { id: 'col-2', title: 'Qoldiq tekshirildi', color: '#002BFF', isWon: false },
    { id: 'col-3', title: "To'lov", color: '#F59E0B', isWon: false },
    { id: 'col-4', title: "Yuk jo'natildi", color: '#10B981', isWon: true }
  ]
};

/** Colours offered for stages in Tizim konstruktori. */
export const STAGE_COLORS = [
  '#AE00FF', '#7C3AED', '#002BFF', '#0EA5E9', '#14B8A6', '#10B981',
  '#22C55E', '#84CC16', '#F59E0B', '#F97316', '#EF4444', '#EC4899', '#64748B'
];

const LEGACY_INDUSTRY: Record<string, IndustryKey> = {
  car_dealership: 'avtosalon',
  beauty_salon: 'beauty',
  marketing_agency: 'agency',
  plumbing_store: 'plumbing'
};

/** Older versions of Tizim konstruktori stored different industry ids. */
export function normalizeIndustry(value: string | null | undefined): IndustryKey {
  const v = (value || '').trim();
  if ((INDUSTRY_KEYS as string[]).includes(v)) return v as IndustryKey;
  return LEGACY_INDUSTRY[v] || 'avtosalon';
}

export function getStoredIndustry(): IndustryKey {
  try {
    return normalizeIndustry(localStorage.getItem('odim_selected_industry'));
  } catch {
    return 'avtosalon';
  }
}

export function defaultStagesFor(industry: string): StageDef[] {
  return DEFAULT_STAGES[normalizeIndustry(industry)].map(s => ({ ...s }));
}

/** Saved stages win; otherwise the industry defaults. */
export function resolveStages(industry: string, saved: StageDef[] | null | undefined): StageDef[] {
  return saved && saved.length > 0 ? saved.map(s => ({ ...s })) : defaultStagesFor(industry);
}

export function newStageId(existing: StageDef[]): string {
  let id = '';
  do {
    id = `col-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  } while (existing.some(s => s.id === id));
  return id;
}

/** Tells other open tabs (Kanban) that stages changed. */
export const STAGES_VERSION_KEY = 'odim_kanban_stages_version';
