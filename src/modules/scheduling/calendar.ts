import type { CalendarDef } from '@/types';

/**
 * Working-day calendar.
 *
 * Converts between ISO calendar dates and integer working-day indices.
 * Index 0 is the first working day on or after `start`. All CPM arithmetic is
 * done in indices, so durations, lags and float are always in WORKING days
 * and never accidentally include weekends or holidays.
 */
export class WorkCalendar {
  readonly def: CalendarDef;
  readonly start: string;
  private holidays: Set<string>;
  private days: string[] = []; // index -> ISO date
  private lookup = new Map<string, number>(); // ISO date -> index (working days only)

  constructor(def: CalendarDef, start: string, horizonWorkDays = 4000) {
    this.def = def;
    this.start = start;
    this.holidays = new Set(def.holidays);
    let d = parseISO(start);
    while (this.days.length < horizonWorkDays) {
      const iso = toISO(d);
      if (this.isWorkDay(iso)) {
        this.lookup.set(iso, this.days.length);
        this.days.push(iso);
      }
      d = addCalendarDays(d, 1);
    }
  }

  isWorkDay(iso: string): boolean {
    const wd = parseISO(iso).getUTCDay();
    return this.def.workDays.includes(wd) && !this.holidays.has(iso);
  }

  /** ISO date of working-day index i (clamped to the horizon). */
  dateOf(i: number): string {
    const idx = Math.max(0, Math.min(this.days.length - 1, Math.round(i)));
    return this.days[idx];
  }

  /** Date an activity finishes, given its exclusive early/late finish index. */
  finishDateOf(ef: number, es: number): string {
    // A milestone (ef === es) is shown on its start day; tasks finish on day ef − 1.
    return ef > es ? this.dateOf(ef - 1) : this.dateOf(es);
  }

  /**
   * Index of the first working day on or after `iso`.
   * (A non-working date rolls forward to the next working day.)
   */
  indexOnOrAfter(iso: string): number {
    const hit = this.lookup.get(iso);
    if (hit !== undefined) return hit;
    if (iso < this.start) return 0;
    let d = parseISO(iso);
    for (let k = 0; k < 30; k++) {
      d = addCalendarDays(d, 1);
      const h = this.lookup.get(toISO(d));
      if (h !== undefined) return h;
    }
    return this.days.length - 1;
  }

  /** Index of an actual FINISH date as an exclusive index (finished at end of that day). */
  finishIndex(iso: string): number {
    return this.indexOnOrAfter(iso) + 1;
  }

  /** Signed working-day difference b − a between two ISO dates. */
  workDaysBetween(a: string, b: string): number {
    return this.indexOnOrAfter(b) - this.indexOnOrAfter(a);
  }

  get horizon(): number {
    return this.days.length;
  }
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addCalendarDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}
export function calendarDaysBetween(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
}
