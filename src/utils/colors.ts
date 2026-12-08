/**
 * Colour tokens for the light content surface.
 * Chart entities (validated on #ffffff with the categorical palette checker: all-pairs
 * CVD ΔE ≥ 12.6, normal-vision ΔE ≥ 23): current forecast blue, scenario without
 * intervention orange, scenario with recovery aqua. Baseline is a neutral grey and the
 * contractor's reported programme a dashed slate line, so neither competes for a hue.
 * Orange and aqua are below 3:1 contrast on white, so every chart carries direct
 * labels or a table. Status colours (red / amber / green) always come with an icon or text.
 */
export const C = {
  base: '#94a3b8',
  rep: '#475569',
  fc: '#257de0',
  um: '#f47230',
  rc: '#00b894',
  crit: '#dc2626',
  warn: '#d97706',
  ok: '#16a34a',
  grid: '#eef1f5',
  axis: '#64748b',
};
