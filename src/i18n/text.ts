/**
 * Bilingual text produced by the engine (warnings, prerequisites, report narrative).
 * The engine is language-neutral: it returns both languages and the interface picks one.
 */
import { parseISO } from '@/modules/scheduling/calendar';

export type Lang = 'en' | 'ar';
export interface Bi { en: string; ar: string }
export const bi = (en: string, ar: string): Bi => ({ en, ar });
/** Same text in both languages (IDs, numbers). */
export const same = (s: string): Bi => ({ en: s, ar: s });
export const joinBi = (parts: Bi[], sep = '; ', sepAr = '؛ '): Bi => ({ en: parts.map((p) => p.en).join(sep), ar: parts.map((p) => p.ar).join(sepAr) });

const M_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const M_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** Date as "05 Feb 2027" / "05 فبراير 2027" (Western digits in both languages). */
export function fmtDateL(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = parseISO(iso);
  const m = (lang === 'ar' ? M_AR : M_EN)[d.getUTCMonth()];
  return `${String(d.getUTCDate()).padStart(2, '0')} ${m} ${d.getUTCFullYear()}`;
}
export function fmtMonthL(iso: string, lang: Lang): string {
  const d = parseISO(iso);
  return lang === 'ar' ? `${M_AR[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` : `${M_EN[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}
export const dateBi = (iso: string | null | undefined): Bi => ({ en: fmtDateL(iso, 'en'), ar: fmtDateL(iso, 'ar') });
/** "12 working days" / "12 يوم عمل". */
export const wdBi = (n: number): Bi => ({ en: `${n} working day${Math.abs(n) === 1 ? '' : 's'}`, ar: `${n} يوم عمل` });

/** Display text of a recovery action in the chosen language. */
export function actionText(a: { description: string; descriptionAr?: string }, lang: Lang): string {
  return lang === 'ar' && a.descriptionAr ? a.descriptionAr : a.description;
}
