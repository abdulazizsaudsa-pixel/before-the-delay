/** Fixed categorical entity colours (validated for the dark surface #0d1729). */
export const SERIES = {
  baseline: '#5b8def',
  planned: '#5b8def',
  reported: '#2bb5a6',
  unmitigated: '#e76624',
  forecast: '#e76624',
  recovery: '#c46fd6',
  physical: '#c46fd6',
} as const;
/** Reserved status colours — always paired with an icon or label. */
export const STATUS = { good: '#34d399', warn: '#fbbf24', bad: '#fb7185', neutral: '#94a3b8' } as const;
export const AXIS = { grid: '#1d2d4a', tick: '#8193b2', text: '#cbd5e1' } as const;
