import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  careStartDays,
  completerTimingNote,
  disclaimer,
  stallSensitivityScales,
  hoursPerDay,
  scenarioNames,
  simulationConfig,
  type Scenario,
} from './config';
import { simulate } from './simulate';

type Result = ReturnType<typeof simulate>;

const percent = (value: number | null) =>
  value === null ? '—' : `${(value * 100).toFixed(1)}%`;
const percentGap = (value: number) =>
  `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)} pp`;
const days = (value: number | null) =>
  value === null ? '—' : value.toFixed(1);

function table(headers: string[], rows: (string | number)[][]) {
  return [headers, headers.map(() => '---'), ...rows]
    .map((row) => `| ${row.join(' | ')} |`)
    .join('\n');
}

function headline(results: Result[]) {
  return table(
    [
      'Scenario',
      'Arm',
      ...careStartDays.map((day) => `Care started by day ${day}`),
      'Documented outcome',
      'Unresolved',
      'Timely stall detection',
    ],
    results.flatMap((result) =>
      (['baseline', 'careLoop'] as const).map((arm) => {
        const m = result[arm].overall;
        return [
          result.scenario,
          arm === 'baseline' ? 'Baseline' : 'CareLoop',
          ...careStartDays.map((day) => percent(m.careStartedByDay[day])),
          percent(m.documentedOutcomeShare),
          percent(m.unresolvedShare),
          percent(m.timelyDetectionShare),
        ];
      }),
    ),
  );
}

const outcomeLabels: Record<string, string> = {
  completedCareShare: 'Care started',
  documentedOutcomeShare: 'Documented outcome',
  unresolvedShare: 'Unresolved',
  acknowledgementShare: 'Acknowledged',
  attendanceShare: 'Attended',
  medianCareDays: `Median days · ${completerTimingNote}`,
  p90CareDays: `P90 days · ${completerTimingNote}`,
  timelyDetectionShare: 'Timely stall detection',
};

function details(result: Result) {
  const arms = [
    ['Baseline', result.baseline],
    ['CareLoop', result.careLoop],
  ] as const;
  const timing = arms.flatMap(([arm, data]) =>
    data.byLanguage.map(({ language, n, metrics }) => [
      arm,
      language,
      n,
      ...careStartDays.map((day) =>
        metrics ? percent(metrics.careStartedByDay[day]) : 'Suppressed',
      ),
    ]),
  );
  const fairness = arms.flatMap(([arm, data]) =>
    data.fairness.flatMap(({ language, n, outcomes }) => {
      if (!outcomes) return [[arm, language, n, 'Suppressed', '—', '—']];
      return Object.entries(outcomes).map(([key, { value, gap }]) => {
        const duration = key.endsWith('Days');
        return [
          arm,
          language,
          n,
          outcomeLabels[key],
          duration ? days(value) : percent(value),
          gap === null
            ? '—'
            : duration
              ? `${gap >= 0 ? '+' : ''}${gap.toFixed(1)} d`
              : percentGap(gap),
        ];
      });
    }),
  );
  const stalls = Object.entries(result.baseline.overall.stallsByStage).map(
    ([key, baseline]) => [
      key,
      baseline,
      result.careLoop.overall.stallsByStage[
        key as keyof typeof result.baseline.overall.stallsByStage
      ],
    ],
  );
  return [
    `### ${result.scenario}\n`,
    table(
      [
        'Arm',
        'Language',
        'n',
        ...careStartDays.map((day) => `Care started by day ${day}`),
      ],
      timing,
    ),
    '',
    table(
      ['Arm', 'Median days', 'P90 days'],
      arms.map(([arm, { overall }]) => [
        arm,
        days(overall.medianCareDays),
        days(overall.p90CareDays),
      ]),
    ),
    `\n${completerTimingNote}\n`,
    table(['Stage', 'Baseline stalls', 'CareLoop stalls'], stalls),
    '\nGaps are each group’s value minus the overall value in the same arm.\n',
    table(['Arm', 'Language', 'n', 'Outcome', 'Value', 'Gap'], fairness),
  ].join('\n');
}

function integerOption(
  value: string | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number,
) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(number) ||
    number < min ||
    number > max
  ) {
    throw new Error(`--${name} must be an integer between ${min} and ${max}.`);
  }
  return number;
}

function run() {
  const { values } = parseArgs({
    options: {
      seed: { type: 'string' },
      size: { type: 'string' },
      scenario: { type: 'string' },
      'baseline-scale': { type: 'string' },
    },
  });
  const scale = values['baseline-scale'];
  const baselineScale =
    scale === undefined ? simulationConfig.baselineScale : Number(scale);
  if (
    scale !== undefined &&
    (scale.trim() === '' ||
      !Number.isFinite(baselineScale) ||
      baselineScale < 0)
  ) {
    throw new Error('--baseline-scale must be a finite non-negative number.');
  }
  const config = {
    ...simulationConfig,
    baselineScale,
    seed: integerOption(
      values.seed,
      'seed',
      simulationConfig.seed,
      0,
      0xffffffff,
    ),
    size: integerOption(
      values.size,
      'size',
      simulationConfig.size,
      1,
      Number.MAX_SAFE_INTEGER,
    ),
  };
  const selected = scenarioNames.find(
    (name): name is Scenario => name === values.scenario,
  );
  if (values.scenario !== undefined && !selected) {
    throw new Error(`--scenario must be one of ${scenarioNames.join(', ')}.`);
  }
  const docs = resolve(__dirname, '../../../docs');
  const reportPath = resolve(docs, '10-Simulation.md');
  const report = readFileSync(reportPath, 'utf8');
  const start = '<!-- SIMULATION:START -->';
  const end = '<!-- SIMULATION:END -->';
  const before = report.indexOf(start);
  const after = report.indexOf(end);
  if (
    before < 0 ||
    after < before ||
    report.indexOf(start, before + 1) !== -1 ||
    report.indexOf(end, after + 1) !== -1
  ) {
    throw new Error('Expected exactly one ordered simulation marker pair.');
  }

  const results = (selected ? [selected] : scenarioNames).map((scenario) =>
    simulate(config, scenario),
  );
  const baselineStallSensitivity = stallSensitivityScales.map(
    (baselineScale) => {
      const { baseline, careLoop } = simulate(
        { ...config, baselineScale },
        'central',
      );
      const outcomes = ({ overall }: typeof baseline) => ({
        completedCareShare: overall.completedCareShare,
        unresolvedShare: overall.unresolvedShare,
      });
      return {
        baselineScale,
        baseline: outcomes(baseline),
        careLoop: outcomes(careLoop),
      };
    },
  );
  const sensitivity = table(
    [
      'Baseline stall scale',
      'Baseline care started',
      'CareLoop care started',
      'Baseline unresolved',
      'CareLoop unresolved',
    ],
    baselineStallSensitivity.map(({ baselineScale, baseline, careLoop }) => [
      baselineScale.toFixed(1),
      percent(baseline.completedCareShare),
      percent(careLoop.completedCareShare),
      percent(baseline.unresolvedShare),
      percent(careLoop.unresolvedShare),
    ]),
  );
  const summary = headline(results);
  const cohort = `Cohort of ${config.size.toLocaleString('en-US')} cases, seed ${config.seed}, ${config.horizonHours / hoursPerDay} days, baseline stall scale ${baselineScale}.`;
  const block = [
    `> **${disclaimer}**`,
    cohort,
    summary,
    '### Baseline-stall sensitivity (central recovery)',
    sensitivity,
    ...results.map(details),
  ].join('\n\n');
  writeFileSync(
    resolve(docs, 'simulation-results.json'),
    JSON.stringify(
      {
        disclaimer,
        seed: config.seed,
        size: config.size,
        baselineScale,
        scenarios: results,
        baselineStallSensitivity,
      },
      null,
      2,
    ) + '\n',
  );
  writeFileSync(
    reportPath,
    `${report.slice(0, before + start.length)}\n\n${block}\n\n${report.slice(after)}`,
  );
  console.log(
    `\n${cohort}\n\n${summary}\n\nBaseline-stall sensitivity (central recovery)\n\n${sensitivity}\n\nFull results written to docs/10-Simulation.md and docs/simulation-results.json.`,
  );
}

console.log(disclaimer);
try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
