import type { ClosureReason, Language } from '@careloop/shared';
import {
  careStartDays,
  completerTimingNote,
  disclaimer,
  hoursPerDay,
  type Scenario,
  type SimulationConfig,
  type Stage,
} from './config';
import { bernoulli, lognormalDelay, quantile, seededRandom } from './random';

const languages: readonly Language[] = ['EN', 'AR', 'OTHER'];
const stages: readonly Stage[] = [
  'review',
  'notify',
  'acknowledge',
  'referralAcceptance',
  'scheduling',
  'attendance',
  'careStart',
];
type DocumentedReason = Extract<
  ClosureReason,
  'PATIENT_DECLINED' | 'UNREACHABLE_AFTER_ATTEMPTS' | 'TRANSFERRED_OUT'
>;
const closureReasons: readonly DocumentedReason[] = [
  'PATIENT_DECLINED',
  'UNREACHABLE_AFTER_ATTEMPTS',
  'TRANSFERRED_OUT',
];

function byStage<T>(make: (stage: Stage) => T): Record<Stage, T> {
  return {
    review: make('review'),
    notify: make('notify'),
    acknowledge: make('acknowledge'),
    referralAcceptance: make('referralAcceptance'),
    scheduling: make('scheduling'),
    attendance: make('attendance'),
    careStart: make('careStart'),
  };
}

function drawCase(config: SimulationConfig, random: () => number) {
  const roll =
    random() *
    languages.reduce(
      (total, language) => total + config.languageMix[language],
      0,
    );
  const language: Language =
    roll < config.languageMix.EN
      ? 'EN'
      : roll < config.languageMix.EN + config.languageMix.AR
        ? 'AR'
        : 'OTHER';
  return {
    language,
    stages: byStage((key) => {
      const stage = config.stages[key];
      return {
        delay: Math.ceil(
          lognormalDelay(stage.medianHours, stage.spread, random(), random()),
        ),
        stall: bernoulli(
          random(),
          Math.min(
            1,
            config.baselineScale *
              stage.stallProbability *
              stage.languageMultiplier[language],
          ),
        ),
        lateRescue: bernoulli(random(), config.lateRescueProbability),
        recoveries: [random(), random(), random()],
        closure: bernoulli(random(), config.documentedClosureProbability),
        closureReason: random(),
      };
    }),
  };
}

type CaseDraws = ReturnType<typeof drawCase>;
type StageDraws = CaseDraws['stages'][Stage];

function stageEvents(
  config: SimulationConfig,
  scenario: Scenario | null,
  key: Stage,
  draws: StageDraws,
  start: number,
) {
  // Jump between events on the hourly clock. Attendance starts at the scheduled visit time.
  const sla = config.stages[key].slaHours;
  const due = start + sla;
  if (!draws.stall)
    return { finish: start + draws.delay, flag: Infinity, close: Infinity };

  const { escalation } = config;
  const lateRescue = draws.lateRescue
    ? due + config.lateRescueDelayHours
    : Infinity;
  if (scenario === null)
    return { finish: lateRescue, flag: Infinity, close: Infinity };

  const flag = Math.floor(due + escalation.level1OverdueHours) + 1;
  const level2 = Math.ceil(due + escalation.level2OverduePeriods * sla);
  const level3 = Math.min(
    Math.ceil(due + escalation.level3OverduePeriods * sla),
    level2 + escalation.level2UnclearedHours,
  );
  const responses = [flag, level2, level3].map(
    (raised, i) => raised + escalation.responseHours[i],
  );
  const finish = Math.min(
    lateRescue,
    ...responses.filter((_, i) =>
      bernoulli(draws.recoveries[i], config.recovery[scenario][i]),
    ),
  );
  const canClose = draws.closure && key !== 'review' && key !== 'acknowledge';
  return {
    finish,
    flag,
    close: canClose && finish === Infinity ? Math.max(...responses) : Infinity,
  };
}

interface CaseOutcome {
  language: Language;
  careHours: number | null;
  closure: DocumentedReason | null;
  acknowledged: boolean;
  attended: boolean;
  stalls: Stage[];
  timelyDetections: number;
}

function followCase(
  config: SimulationConfig,
  scenario: Scenario | null,
  draws: CaseDraws,
): CaseOutcome {
  const outcome: CaseOutcome = {
    language: draws.language,
    careHours: null,
    closure: null,
    acknowledged: false,
    attended: false,
    stalls: [],
    timelyDetections: 0,
  };
  let hour = 0;
  let end = config.horizonHours;
  let notifiedAt: number | undefined;

  function recordStall(key: Stage, start: number, flag: number, stop: number) {
    if (!draws.stages[key].stall) return;
    outcome.stalls.push(key);
    if (
      flag <= stop &&
      flag <= start + config.stages[key].slaHours + config.detectionGraceHours
    ) {
      outcome.timelyDetections++;
    }
  }

  for (const key of stages) {
    if (key === 'acknowledge') continue;
    if (key === 'attendance') hour += config.appointmentLeadHours;
    if (hour > end) break;
    const stageDraws = draws.stages[key];
    const { finish, flag, close } = stageEvents(
      config,
      scenario,
      key,
      stageDraws,
      hour,
    );
    recordStall(key, hour, flag, Math.min(finish, close, end));

    if (finish > end) {
      if (close <= end) {
        // Before referral, the modeled pathway only permits decline after review.
        outcome.closure =
          key === 'notify'
            ? 'PATIENT_DECLINED'
            : closureReasons[
                Math.floor(stageDraws.closureReason * closureReasons.length)
              ];
        end = close;
      }
      break;
    }
    hour = finish;
    if (key === 'notify') notifiedAt = hour;
    if (key === 'attendance') outcome.attended = true;
    if (key === 'careStart') {
      outcome.careHours = hour;
      end = hour;
    }
  }

  // Acknowledgement follows notification in parallel and never holds up clinical progress.
  if (notifiedAt !== undefined) {
    const { finish, flag } = stageEvents(
      config,
      scenario,
      'acknowledge',
      draws.stages.acknowledge,
      notifiedAt,
    );
    recordStall('acknowledge', notifiedAt, flag, Math.min(finish, end));
    outcome.acknowledged = finish <= end;
  }
  return outcome;
}

function summarize(cases: CaseOutcome[]) {
  const n = cases.length;
  const careDays = cases.flatMap(({ careHours }) =>
    careHours === null ? [] : [careHours / hoursPerDay],
  );
  const closuresByReason = Object.fromEntries(
    closureReasons.map((reason) => [
      reason,
      cases.filter(({ closure }) => closure === reason).length,
    ]),
  );
  const closed = cases.filter(({ closure }) => closure !== null).length;
  return {
    careStartedByDay: Object.fromEntries(
      careStartDays.map((day) => [
        day,
        careDays.filter((start) => start <= day).length / n,
      ]),
    ),
    completedCareShare: careDays.length / n,
    documentedOutcomeShare: (careDays.length + closed) / n,
    unresolvedShare: (n - careDays.length - closed) / n,
    acknowledgementShare:
      cases.filter(({ acknowledged }) => acknowledged).length / n,
    attendanceShare: cases.filter(({ attended }) => attended).length / n,
    medianCareDays: quantile(careDays, 0.5),
    p90CareDays: quantile(careDays, 0.9),
    stallsByStage: byStage(
      (key) => cases.filter(({ stalls }) => stalls.includes(key)).length,
    ),
    closuresByReason,
  };
}

function timelyDetectionShare(cases: CaseOutcome[]) {
  const stalls = cases.reduce(
    (count, outcome) => count + outcome.stalls.length,
    0,
  );
  return stalls
    ? cases.reduce((count, outcome) => count + outcome.timelyDetections, 0) /
        stalls
    : null;
}

const fairnessKeys = [
  'completedCareShare',
  'documentedOutcomeShare',
  'unresolvedShare',
  'acknowledgementShare',
  'attendanceShare',
  'medianCareDays',
  'p90CareDays',
] as const;

function aggregate(
  cases: CaseOutcome[],
  minGroupSize: number,
  tracked: boolean,
) {
  const keys = tracked
    ? [...fairnessKeys, 'timelyDetectionShare' as const]
    : fairnessKeys;
  const overall = {
    ...summarize(cases),
    timelyDetectionShare: tracked ? timelyDetectionShare(cases) : null,
  };
  const byLanguage = languages.map((language) => {
    const group = cases.filter((outcome) => outcome.language === language);
    const n = group.length;
    const suppressed = n < minGroupSize;
    const metrics = suppressed
      ? null
      : {
          ...summarize(group),
          timelyDetectionShare: tracked ? timelyDetectionShare(group) : null,
        };
    return { language, n, suppressed, metrics };
  });
  const fairness = byLanguage.map(({ language, n, suppressed, metrics }) => ({
    language,
    n,
    suppressed,
    outcomes:
      metrics &&
      Object.fromEntries(
        keys.map((key) => {
          const value = metrics[key];
          const reference = overall[key];
          return [
            key,
            {
              value,
              gap:
                value === null || reference === null ? null : value - reference,
            },
          ];
        }),
      ),
  }));
  return { n: cases.length, overall, byLanguage, fairness };
}

export function simulate(config: SimulationConfig, scenario: Scenario) {
  const random = seededRandom(config.seed);
  const cohort = Array.from({ length: config.size }, () =>
    drawCase(config, random),
  );
  const tracked = config.recovery[scenario].some(
    (probability) => probability > 0,
  );
  return {
    disclaimer,
    scenario,
    baselineScale: config.baselineScale,
    completerTimingNote,
    seed: config.seed,
    size: config.size,
    horizonDays: config.horizonHours / hoursPerDay,
    baseline: aggregate(
      cohort.map((draws) => followCase(config, null, draws)),
      config.minGroupSize,
      false,
    ),
    careLoop: aggregate(
      cohort.map((draws) =>
        followCase(config, tracked ? scenario : null, draws),
      ),
      config.minGroupSize,
      tracked,
    ),
  };
}
