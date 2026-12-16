/** Share of sown seeds that germinated, as a whole percent. Null when nothing was recorded, or the numbers cannot be right. */
export function germinationPercent(g: { sown: number; germinated: number } | null | undefined): { pct: number; sown: number; germinated: number } | null {
  if (!g || !Number.isFinite(g.sown) || !Number.isFinite(g.germinated) || g.sown <= 0 || g.germinated < 0 || g.germinated > g.sown) return null;
  return { pct: Math.round((g.germinated / g.sown) * 100), sown: g.sown, germinated: g.germinated };
}
