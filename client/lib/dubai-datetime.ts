// Dubai wall time uses UTC+04:00 year-round for the workflow's scheduling dates.
const dubaiOffsetMs = 4 * 60 * 60 * 1000;

export function convertDubaiDateTime(value: string, direction: 'toUtc' | 'toLocal'): string | null {
  if (direction === 'toLocal') {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp)
      ? new Date(timestamp + dubaiOffsetMs).toISOString().slice(0, 16)
      : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const wallTime = Date.parse(`${value}:00.000Z`);
  if (!Number.isFinite(wallTime) || new Date(wallTime).toISOString().slice(0, 16) !== value) return null;
  return new Date(wallTime - dubaiOffsetMs).toISOString();
}
