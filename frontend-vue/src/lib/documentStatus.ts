export const SOON_DAYS = 30;

export const STATUS = {
  PAGO: 'pago',
  VENCIDO: 'vencido',
  VENCENDO: 'vencendo',
  EM_DIA: 'em_dia',
  SEM_VENCIMENTO: 'sem_vencimento',
} as const;

export type DocStatus = typeof STATUS[keyof typeof STATUS];

export const STATUS_LABEL: Record<string, string> = {
  pago: 'Pago',
  vencido: 'Vencido',
  vencendo: 'Vence em breve',
  em_dia: 'Em dia',
  sem_vencimento: 'Sem vencimento',
};

export const STATUS_STYLE: Record<string, { badge: string; row: string; dot: string }> = {
  pago: { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', row: '', dot: 'bg-emerald-500' },
  vencido: { badge: 'bg-red-50 text-red-700 border-red-200', row: 'bg-red-50/40', dot: 'bg-red-500' },
  vencendo: { badge: 'bg-amber-50 text-amber-700 border-amber-200', row: 'bg-amber-50/40', dot: 'bg-amber-500' },
  em_dia: { badge: 'bg-sky-50 text-sky-700 border-sky-200', row: '', dot: 'bg-sky-500' },
  sem_vencimento: { badge: 'bg-slate-100 text-slate-500 border-slate-200', row: '', dot: 'bg-slate-400' },
};

export function getDocStatus(doc: { paid?: boolean; due_date?: string | null }, today = new Date()): DocStatus {
  if (doc.paid) return STATUS.PAGO;
  if (!doc.due_date) return STATUS.SEM_VENCIMENTO;
  const [y, m, d] = doc.due_date.slice(0, 10).split('-').map(Number);
  const due = new Date(y, m - 1, d);
  const diffTime = due.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (days < 0) return STATUS.VENCIDO;
  if (days <= SOON_DAYS) return STATUS.VENCENDO;
  return STATUS.EM_DIA;
}

export function daysUntilDue(doc: { due_date?: string | null }, today = new Date()): number | null {
  if (!doc.due_date) return null;
  const [y, m, d] = doc.due_date.slice(0, 10).split('-').map(Number);
  const due = new Date(y, m - 1, d);
  const diffTime = due.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
