import {
  DelayReasonSchema, TransitionRequestSchema, transitionMatrix,
  type CaseState, type ClosureReason, type TransitionRequest,
} from '@careloop/shared';
import { convertDubaiDateTime } from './dubai-datetime';

type FormKey = Exclude<TransitionRequest['transitionKey'], 'REVIEW_CASE'>;
type Field = {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'datetime' | 'date' | 'provider' | 'staff';
  required: boolean;
  options?: readonly string[];
  source?: 'providers' | 'staff';
  hint?: string;
  maxLength?: number;
};

type FormConfig = { fields: readonly Field[]; closureReason?: ClosureReason };

const textarea = (name: string, label: string, maxLength: number, required = true): Field =>
  ({ name, label, type: 'textarea', maxLength, required });
const datetime = (name: string, label: string, required: boolean): Field =>
  ({ name, label, type: 'datetime', required, hint: 'Enter local time in Asia/Dubai.' });

export const delayReasonField: Field = {
  name: 'delayReason', label: 'Delay reason', type: 'select', required: true, options: DelayReasonSchema.options,
};
const referralFields: Field[] = [
  { name: 'toProviderId', label: 'Receiving provider', type: 'provider', source: 'providers', required: true },
  textarea('referralReason', 'Referral reason', 2000),
];
const appointmentFields: Field[] = [
  datetime('scheduledAt', 'Appointment date and time', true),
  { name: 'location', label: 'Location', type: 'text', required: true, maxLength: 500 },
];
const closure = (closureReason: ClosureReason, fields: Field[] = []): FormConfig => ({
  closureReason,
  fields: [
    textarea('documentedReason', 'Documented reason', 2000),
    { name: 'closureProposalId', label: 'Closure proposal ID', type: 'text', required: false,
      maxLength: 36, hint: 'Enter the ID only when referencing an existing proposal.' },
    ...fields,
  ],
});
const declined = closure('PATIENT_DECLINED');
const unreachable = closure('UNREACHABLE_AFTER_ATTEMPTS');
const transfer = closure('TRANSFERRED_OUT', [
  { name: 'externalProviderName', label: 'External provider name', type: 'text', required: true, maxLength: 200 },
  { name: 'facilityContact', label: 'Facility contact', type: 'text', required: true, maxLength: 500 },
  textarea('handoverSummary', 'Handover summary', 4000),
]);

export const transitionForms: Record<FormKey, FormConfig> = {
  REQUEST_CONFIRMATION: { fields: [] },
  CREATE_REFERRAL_FROM_REVIEW: { fields: referralFields },
  CREATE_REFERRAL_AFTER_CONFIRMATION: { fields: referralFields },
  REASSIGN_REFERRAL: { fields: [...referralFields, textarea('rejectionReason', 'Rejection reason', 2000, false)] },
  ACCEPT_REFERRAL: { fields: [] },
  SCHEDULE_APPOINTMENT: { fields: appointmentFields },
  RESCHEDULE_APPOINTMENT: { fields: [...appointmentFields, delayReasonField] },
  START_CARE: { fields: [textarea('carePlan', 'Care plan', 4000), datetime('followUpAt', 'Follow-up date and time', false)] },
  CLOSE_AFTER_REVIEW_PATIENT_DECLINED: declined,
  CLOSE_NOT_CONFIRMED: closure('NOT_CONFIRMED'),
  CLOSE_CONFIRMATION_PATIENT_DECLINED: declined,
  CLOSE_CONFIRMATION_UNREACHABLE: unreachable,
  CLOSE_REFERRAL_PATIENT_DECLINED: declined,
  CLOSE_REFERRAL_UNREACHABLE: unreachable,
  CLOSE_REFERRAL_TRANSFERRED_OUT: transfer,
  CLOSE_ACCEPTED_REFERRAL_PATIENT_DECLINED: declined,
  CLOSE_ACCEPTED_REFERRAL_UNREACHABLE: unreachable,
  CLOSE_ACCEPTED_REFERRAL_TRANSFERRED_OUT: transfer,
  CLOSE_SCHEDULED_PATIENT_DECLINED: declined,
  CLOSE_SCHEDULED_UNREACHABLE: unreachable,
  CLOSE_SCHEDULED_TRANSFERRED_OUT: transfer,
  CLOSE_COMPLETED_CARE: closure('COMPLETED_CARE', [
    textarea('careCompletionSummary', 'Care completion summary', 4000),
    textarea('postTreatmentFindings', 'Post-treatment findings', 4000, false),
    textarea('surveillancePlan', 'Surveillance plan', 4000, false),
  ]),
  CLOSE_CARE_TRANSFERRED_OUT: transfer,
};

export function isConfiguredTransition(key: string): key is FormKey {
  return Object.hasOwn(transitionForms, key);
}

export function buildTransitionRequest(
  key: FormKey,
  values: Readonly<Record<string, string>>,
  expectedState: CaseState,
  options: { now?: string; needsDelayReason?: boolean } = {},
): { success: true; data: TransitionRequest } | { success: false; message: string } {
  const config = transitionForms[key];
  const from = transitionMatrix.find((row) => row.key === key)?.from;
  if (expectedState !== from) return { success: false, message: 'This action is unavailable in the current case state.' };
  const evidence: Record<string, string> = {};
  if (config.closureReason) evidence.closureReason = config.closureReason;
  if (key === 'ACCEPT_REFERRAL') evidence.referralId = values.referralId;
  for (const field of config.fields) {
    if (field.name === 'delayReason') continue;
    const value = values[field.name]?.trim();
    if (!value && !field.required) continue;
    if (!value) return { success: false, message: `Enter ${field.label.toLowerCase()}.` };
    if (field.type === 'datetime') {
      const utc = convertDubaiDateTime(value, 'toUtc');
      if (!utc) return { success: false, message: `Enter a valid ${field.label.toLowerCase()}.` };
      if (options.now && Date.parse(utc) <= Date.parse(options.now)) {
        return { success: false, message: `${field.label} must be in the future.` };
      }
      if (field.name === 'followUpAt' && options.now && Date.parse(utc) - Date.parse(options.now) > 180 * 86_400_000) {
        return { success: false, message: 'Follow-up must be within 180 days.' };
      }
      evidence[field.name] = utc;
    } else {
      evidence[field.name] = value;
    }
  }
  const needsDelayReason = key === 'RESCHEDULE_APPOINTMENT' || (key === 'REASSIGN_REFERRAL' && options.needsDelayReason);
  if (needsDelayReason && !values.delayReason) return { success: false, message: 'Select a delay reason.' };
  const result = TransitionRequestSchema.safeParse({
    transitionKey: key, expectedState, evidence,
    ...(needsDelayReason && { delayReason: values.delayReason }),
  });
  return result.success ? result : { success: false, message: 'Check the information provided and try again.' };
}
