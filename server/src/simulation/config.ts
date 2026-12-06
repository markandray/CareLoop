import type { Language } from '@careloop/shared';
import { workflowConfig, type SlaKey } from '../config/workflowConfig';

export const disclaimer =
  'Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.';

export const careStartDays = [30, 60, 90, 120] as const;
export const stallSensitivityScales = [0.5, 1, 1.5] as const; // Illustrative lower, default and higher stall rates.
export const completerTimingNote =
  'Among completers only (not comparable between arms: CareLoop includes cases rescued late).';

export const hoursPerDay = 24;
const msPerHour = 3_600_000;
const routineHours = (key: SlaKey) =>
  workflowConfig.slaMs[key].ROUTINE / msPerHour;

const stage = (
  key: SlaKey,
  stallProbability: number,
  languageMultiplier: Record<Language, number>,
) => {
  const slaHours = routineHours(key);
  return {
    slaHours,
    medianHours: slaHours * 0.5, // Assume ordinary handoffs typically use half their SLA.
    spread: 0.6, // Assume moderate variability on the log scale.
    stallProbability,
    languageMultiplier,
  };
};

const sameByLanguage = { EN: 1, AR: 1, OTHER: 1 }; // Assume identical stall chances at provider-led handoffs.
const communication = { EN: 1, AR: 1.4, OTHER: 1.7 }; // Assume extra barriers at communication-sensitive handoffs.

export const scenarioNames = [
  'cautious',
  'central',
  'optimistic',
  'control',
] as const;
export type Scenario = (typeof scenarioNames)[number];
type Levels = readonly [number, number, number];

export const simulationConfig = {
  baselineScale: 1, // Assume the listed stall probabilities in the default run.
  size: 4_000, // Assume a cohort large enough to show the language breakdown.
  seed: 20261206, // Assume a fixed walkthrough-date seed for repeatability.
  horizonHours: 120 * hoursPerDay, // Assume four months of observation.
  minGroupSize: 10, // Assume this disclosure floor for synthetic subgroup results.
  languageMix: { EN: 0.55, AR: 0.35, OTHER: 0.1 }, // Illustrative mix.
  stages: {
    review: stage('reviewAfterNew', 0.04, sameByLanguage), // Assume occasional review backlog.
    notify: stage('notificationDispatch', 0.07, communication), // Assume some updates are never dispatched.
    acknowledge: stage('patientAcknowledgement', 0.16, communication), // Assume some updates go unacknowledged.
    referralAcceptance: stage('referralAcceptance', 0.14, sameByLanguage), // Assume handoff friction.
    scheduling: stage('appointmentScheduling', 0.09, sameByLanguage), // Assume booking delays can stall cases.
    attendance: stage('appointmentAttendanceGrace', 0.13, communication), // Assume missed visits.
    careStart: stage('appointmentRecoveryWindow', 0.05, sameByLanguage), // Assume occasional documentation stalls.
  },
  appointmentLeadHours: 7 * hoursPerDay, // Assume appointments take place a week after booking.
  detectionGraceHours: hoursPerDay, // Assume one extra day as the detection reporting window.
  lateRescueProbability: 0.05, // Assume some stalls resolve independently of tracking.
  lateRescueDelayHours: 14 * hoursPerDay, // Assume the shared rescue occurs two weeks after the SLA.
  escalation: {
    level1OverdueHours: workflowConfig.thresholds.level1OverdueMs / msPerHour,
    level2OverduePeriods: workflowConfig.thresholds.level2OverduePeriods,
    level3OverduePeriods: workflowConfig.thresholds.level3OverduePeriods,
    level2UnclearedHours:
      workflowConfig.thresholds.level2UnclearedMs / msPerHour,
    failedContactAttempts: workflowConfig.thresholds.failedContactAttempts,
    responseHours: [24, 36, 48] as Levels, // Assume longer staff response times at higher levels.
  },
  documentedClosureProbability: 0.35, // Assume some exhausted cases have evidence and clinician sign-off.
  recovery: {
    cautious: [0.12, 0.08, 0.05], // Assume limited outreach effectiveness.
    central: [0.25, 0.18, 0.12], // Assume moderate outreach effectiveness.
    optimistic: [0.4, 0.28, 0.18], // Assume stronger outreach effectiveness.
    control: [0, 0, 0], // Assume no intervention to check equality with baseline.
  } satisfies Record<Scenario, Levels>,
};

export type SimulationConfig = typeof simulationConfig;
export type Stage = keyof SimulationConfig['stages'];
