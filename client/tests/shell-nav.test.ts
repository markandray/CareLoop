import { describe, expect, it } from 'vitest';
import { getVisibleRoleNavItems } from '../lib/shell-nav';
import { getLocalizedProviderName } from '../lib/providers';

describe('shell navigation and provider localization helpers', () => {
  it('hides planned navigation items for patients and keeps them for staff', () => {
    const patientItems = getVisibleRoleNavItems('PATIENT');
    expect(patientItems.some((item) => item.isPlanned)).toBe(false);
    expect(patientItems.map((item) => item.href)).toEqual([
      '/patient',
      '/patient/notifications',
      '/patient/consent',
    ]);

    for (const role of ['DOCTOR', 'COORDINATOR', 'ADMIN'] as const) {
      const staffItems = getVisibleRoleNavItems(role);
      expect(staffItems.some((item) => item.isPlanned)).toBe(true);
    }
  });

  it('selects Arabic provider name when language is AR and falls back otherwise', () => {
    const provider = {
      name: 'Sheikh Khalifa Hospital',
      nameAr: 'مستشفى الشيخ خليفة',
    };
    expect(getLocalizedProviderName(provider, 'AR')).toBe('مستشفى الشيخ خليفة');
    expect(getLocalizedProviderName(provider, 'EN')).toBe('Sheikh Khalifa Hospital');
    expect(getLocalizedProviderName(provider, 'OTHER')).toBe('Sheikh Khalifa Hospital');
    expect(getLocalizedProviderName({ name: 'Clinic', nameAr: null }, 'AR')).toBe('Clinic');
    expect(getLocalizedProviderName({ name: 'Clinic', nameAr: '   ' }, 'AR')).toBe('Clinic');
    expect(getLocalizedProviderName(null, 'AR')).toBeNull();
  });
});
