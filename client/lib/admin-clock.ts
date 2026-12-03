import { AdvanceDemoClockRequestSchema } from '@careloop/shared';
import { formatStaffDubaiDateTime } from './doctor-case';

export const clockUnits = AdvanceDemoClockRequestSchema.shape.unit.options;
const minutesPerUnit = { MINUTES: 1, HOURS: 60, DAYS: 1440 };

export function validateClockAdvance(amountText: string, unitText: string) {
  const unit = AdvanceDemoClockRequestSchema.shape.unit.safeParse(unitText);
  const amount = Number(amountText);
  if (!unit.success || !/^\d+$/.test(amountText.trim()) || !Number.isSafeInteger(amount) || amount <= 0) return null;
  const minutes = amount * minutesPerUnit[unit.data];
  if (minutes > 30 * minutesPerUnit.DAYS) return null;
  // The API caps the numeric amount at 365 regardless of unit. Convert larger inputs
  // to a coarser unit while preserving the requested duration in a single call.
  if (amount <= 365) return { amount, unit: unit.data };
  const milliseconds = minutes * 60_000;
  for (const unit of ['HOURS', 'DAYS'] as const) {
    const factor = minutesPerUnit[unit] * 60_000;
    const converted = milliseconds / factor;
    // The server requires an exact integer millisecond offset after multiplication.
    if (converted <= 365 && converted * factor === milliseconds) return { amount: converted, unit };
  }
  return null;
}

export function clockResultMessage(now: string, escalationsRaised?: number): string {
  const time = `New time: ${formatStaffDubaiDateTime(now)} (Asia/Dubai).`;
  return escalationsRaised === undefined ? `Clock reset. ${time}` : `${time} The escalation sweep raised ${escalationsRaised} escalations.`;
}
