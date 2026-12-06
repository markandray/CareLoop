/** Mulberry32 with an independent unsigned 32-bit state for each call site. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

export function lognormalDelay(
  median: number,
  spread: number,
  radial: number,
  angle: number,
): number {
  // 1 - radial avoids log(0) when the generator returns zero.
  const normal =
    Math.sqrt(-2 * Math.log(1 - radial)) * Math.cos(2 * Math.PI * angle);
  return median * Math.exp(spread * normal);
}

export function bernoulli(draw: number, probability: number): boolean {
  return draw < probability;
}

export function quantile(
  values: readonly number[],
  fraction: number,
): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return (
    sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower)
  );
}
