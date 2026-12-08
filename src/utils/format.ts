import { parseISO } from '@/modules/scheduling/calendar';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  if (iso === 'Immediate') return 'Immediate';
  const d = parseISO(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function fmtMonth(iso: string): string {
  const d = parseISO(iso);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}
export const pct = (x: number, dp = 1) => `${x.toFixed(dp)}%`;
export const signed = (n: number, unit = 'wd') => (n === 0 ? `0 ${unit}` : `${n > 0 ? '+' : '−'}${Math.abs(n)} ${unit}`);
export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}
