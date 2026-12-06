import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { reviewErrorMessage } from '../lib/doctor-review';
import { mayRequestTransitionConsent } from '../lib/workflow-actions';

const refused = new ApiError('CONSENT_REQUIRED', 'Case transition was rejected.', 403);

describe('transition consent feedback', () => {
  it('maps CONSENT_REQUIRED to instructions naming the selected provider', () => {
    expect(reviewErrorMessage(refused, { consentProviderName: 'Al Bateen Community Health Clinic' })).toBe(
      'The patient has not agreed to share information with Al Bateen Community Health Clinic. Ask the patient for consent, then try again.',
    );
  });

  it('offers Request consent only for a consent refusal with a destination and origin-provider access', () => {
    expect(mayRequestTransitionConsent(refused, 'clinic', true)).toBe(true);
    expect(mayRequestTransitionConsent(refused, undefined, true)).toBe(false);
    expect(mayRequestTransitionConsent(refused, 'clinic', false)).toBe(false);
    expect(mayRequestTransitionConsent(new ApiError('FORBIDDEN', 'Forbidden', 403), 'clinic', true)).toBe(false);
  });
});
