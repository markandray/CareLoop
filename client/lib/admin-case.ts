import { CaseDetailAdminSchema } from '@careloop/shared';
import { getDoctorCaseViewMode } from './doctor-case';

export function getAdminCaseScreen(value: unknown) {
  if (typeof value === 'object' && value !== null && 'view' in value &&
      (value.view === 'FULL' || value.view === 'REFERRAL_PACKET') &&
      getDoctorCaseViewMode({ view: value.view }) === 'FULL') {
    const result = CaseDetailAdminSchema.safeParse(value);
    if (result.success) return { view: 'FULL', data: result.data } as const;
  }
  return { view: 'UNAVAILABLE' } as const;
}
