import type { Role } from '@careloop/shared';
import type { TranslationKey } from './i18n/en';

export interface ShellNavItem {
  labelKey: TranslationKey;
  href: string;
  isPlanned?: boolean;
}

const ROLE_NAV_ITEMS: Record<Role, readonly ShellNavItem[]> = {
  PATIENT: [
    { labelKey: 'nav_casesAndTracker', href: '/patient' },
    { labelKey: 'nav_notifications', href: '/patient/notifications' },
    { labelKey: 'nav_consent', href: '/patient/consent' },
    { labelKey: 'nav_consults', href: '/patient/consults', isPlanned: true },
  ],
  DOCTOR: [
    { labelKey: 'nav_worklist', href: '/doctor' },
    { labelKey: 'nav_attentionQueue', href: '/doctor/attention', isPlanned: true },
    { labelKey: 'nav_referrals', href: '/doctor/referrals', isPlanned: true },
    { labelKey: 'nav_consults', href: '/doctor/consults', isPlanned: true },
  ],
  COORDINATOR: [
    { labelKey: 'nav_attentionQueue', href: '/coordinator' },
    { labelKey: 'nav_allCases', href: '/coordinator/cases', isPlanned: true },
    { labelKey: 'nav_dispatchOutbox', href: '/coordinator/notifications', isPlanned: true },
    { labelKey: 'nav_appointments', href: '/coordinator/appointments', isPlanned: true },
  ],
  ADMIN: [
    { labelKey: 'nav_operationalKpis', href: '/admin' },
    { labelKey: 'nav_attentionEscalations', href: '/admin/attention', isPlanned: true },
    { labelKey: 'nav_casesDirectory', href: '/admin/cases', isPlanned: true },
    { labelKey: 'nav_cohortSimulation', href: '/admin/simulation', isPlanned: true },
    { labelKey: 'nav_auditTrail', href: '/admin/audit', isPlanned: true },
  ],
};

/** Hide planned navigation entries for patients while retaining them for staff. */
export function getVisibleRoleNavItems(role: Role): ShellNavItem[] {
  const items = ROLE_NAV_ITEMS[role] ?? [];
  if (role === 'PATIENT') {
    return items.filter((item) => !item.isPlanned);
  }
  return [...items];
}
