import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  careStartDays,
  disclaimer,
  stallSensitivityScales,
  scenarioNames,
  simulationConfig,
} from '../src/simulation/config';
import {
  bernoulli,
  lognormalDelay,
  quantile,
  seededRandom,
} from '../src/simulation/random';
import { simulate } from '../src/simulation/simulate';

const config = { ...simulationConfig, size: 600 };

describe('simulation random helpers', () => {
  it('preserves the first five Mulberry32 outputs for seed 42', () => {
    const random = seededRandom(42);
    expect(Array.from({ length: 5 }, () => random())).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099,
      0.6697340414393693, 0.17481389874592423,
    ]);
  });

  it('interpolates quantiles without mutating the input', () => {
    const values = [10, 0, 30, 20];
    expect(quantile(values, 0.5)).toBe(15);
    expect(quantile(values, 0.9)).toBe(27);
    expect(quantile([6], 0.9)).toBe(6);
    expect(quantile([], 0.5)).toBeNull();
    expect(values).toEqual([10, 0, 30, 20]);
  });

  it('handles zero spread, zero radial draw and Bernoulli boundaries', () => {
    expect(lognormalDelay(8, 0, 0.5, 0.5)).toBe(8);
    expect(lognormalDelay(8, 0.6, 0, 0)).toBe(8);
    expect(lognormalDelay(8, 0.6, 0.5, 0)).toBeGreaterThan(8);
    expect(bernoulli(0, 0)).toBe(false);
    expect(bernoulli(0.999, 1)).toBe(true);
    expect(bernoulli(0.5, 0.5)).toBe(false);
  });
});

describe('paired screening simulation', () => {
  it('serializes repeatably at the same seed and changes at a different seed', () => {
    const output = JSON.stringify(simulate(config, 'central'));
    expect(JSON.stringify(simulate(config, 'central'))).toBe(output);
    const next = simulate({ ...config, seed: config.seed + 1 }, 'central');
    expect(next.baseline).not.toEqual(simulate(config, 'central').baseline);
  });

  it('matches both complete arm reports when all recovery is zero, with shared late rescue', () => {
    const result = simulate(config, 'control');
    expect(result.careLoop).toEqual(result.baseline);
    const noRecovery = {
      ...config,
      recovery: { ...config.recovery, central: config.recovery.control },
    };
    const custom = simulate(noRecovery, 'central');
    expect(custom.careLoop).toEqual(custom.baseline);
    expect(
      simulate({ ...config, lateRescueProbability: 0 }, 'control').baseline
        .overall.completedCareShare,
    ).toBeLessThan(result.baseline.overall.completedCareShare);
  });

  it('never loses a completer when any one recovery probability increases across several seeds', () => {
    for (const seed of [1, 12, 42, 20261206]) {
      const seeded = { ...config, seed, horizonHours: 24 * 35 };
      const base = simulate(seeded, 'central').careLoop.overall
        .completedCareShare;
      for (const level of [0, 1, 2] as const) {
        const central: [number, number, number] = [...seeded.recovery.central];
        central[level] += 0.3;
        const raised = { ...seeded, recovery: { ...seeded.recovery, central } };
        expect(
          simulate(raised, 'central').careLoop.overall.completedCareShare,
        ).toBeGreaterThanOrEqual(base);
      }
    }
  });

  it('accounts for every case and keeps shares within bounds', () => {
    for (const scenario of scenarioNames) {
      const { baseline, careLoop } = simulate(config, scenario);
      for (const arm of [baseline, careLoop]) {
        expect(arm.byLanguage.reduce((sum, group) => sum + group.n, 0)).toBe(
          config.size,
        );
        for (const metrics of [
          arm.overall,
          ...arm.byLanguage.map((row) => row.metrics),
        ]) {
          if (!metrics) continue;
          for (const [key, value] of Object.entries(metrics)) {
            if (!key.endsWith('Share') || value === null) continue;
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
          }
          expect(
            metrics.documentedOutcomeShare + metrics.unresolvedShare,
          ).toBeCloseTo(1);
          expect(metrics.documentedOutcomeShare).toBeGreaterThanOrEqual(
            metrics.completedCareShare,
          );
        }
      }
    }
  });

  it('reports bounded cumulative care starts for every visible group and arm', () => {
    for (const scenario of scenarioNames) {
      const { baseline, careLoop } = simulate(config, scenario);
      for (const arm of [baseline, careLoop]) {
        for (const metrics of [
          arm.overall,
          ...arm.byLanguage.map((row) => row.metrics),
        ]) {
          if (!metrics) continue;
          let previous = 0;
          for (const day of careStartDays) {
            const share = metrics.careStartedByDay[day];
            expect(share).toBeGreaterThanOrEqual(previous);
            expect(share).toBeLessThanOrEqual(1);
            previous = share;
          }
          expect(metrics.careStartedByDay[120]).toBe(
            metrics.completedCareShare,
          );
        }
      }
    }
  });

  it('starts care for all 4,000 default seeded cases by day 120 when stalls are zero', () => {
    const { baseline, careLoop } = simulate(
      { ...simulationConfig, baselineScale: 0 },
      'central',
    );
    expect(baseline.overall.completedCareShare).toBe(1);
    expect(careLoop.overall).toEqual(baseline.overall);
    expect(
      Object.values(baseline.overall.stallsByStage).every(
        (count) => count === 0,
      ),
    ).toBe(true);
  });

  it('suppresses groups below ten and displays the group at exactly ten', () => {
    for (const size of [9, 10]) {
      const result = simulate(
        { ...config, size, languageMix: { EN: 1, AR: 0, OTHER: 0 } },
        'central',
      );
      for (const arm of [result.baseline, result.careLoop]) {
        expect(arm.byLanguage[0].n).toBe(size);
        expect(arm.byLanguage[0].suppressed).toBe(size === 9);
        expect(arm.byLanguage[0].metrics === null).toBe(size === 9);
        expect(arm.byLanguage[1]).toEqual({
          language: 'AR',
          n: 0,
          suppressed: true,
          metrics: null,
        });
        expect(arm.fairness[1].outcomes).toBeNull();
        if (size === 10)
          expect(arm.fairness[0].outcomes?.completedCareShare.gap).toBe(0);
      }
    }
  });

  it('lets an unacknowledged notification coexist with care start', () => {
    const noAcknowledgement = {
      ...config,
      lateRescueProbability: 0,
      stages: {
        ...config.stages,
        acknowledge: { ...config.stages.acknowledge, stallProbability: 1 },
      },
    };
    const result = simulate(noAcknowledgement, 'control');
    expect(result.baseline.overall.acknowledgementShare).toBe(0);
    expect(result.baseline.overall.completedCareShare).toBeGreaterThan(0);
  });

  it('matches checked-in JSON byte for byte and carries the assumption warning', () => {
    const file = readFileSync(
      resolve(__dirname, '../../docs/simulation-results.json'),
      'utf8',
    );
    const { seed, size, baselineScale, scenarios } = JSON.parse(file) as {
      seed: number;
      size: number;
      baselineScale: number;
      scenarios: { scenario: (typeof scenarioNames)[number] }[];
    };
    expect(scenarios.length).toBeGreaterThan(0);
    const reportConfig = { ...simulationConfig, seed, size, baselineScale };
    const baselineStallSensitivity = stallSensitivityScales.map(
      (baselineScale) => {
        const { baseline, careLoop } = simulate(
          { ...reportConfig, baselineScale },
          'central',
        );
        const metrics = ({
          overall: { completedCareShare, unresolvedShare },
        }: typeof baseline) => ({
          completedCareShare,
          unresolvedShare,
        });
        return {
          baselineScale,
          baseline: metrics(baseline),
          careLoop: metrics(careLoop),
        };
      },
    );
    expect(file).toBe(
      JSON.stringify(
        {
          disclaimer,
          seed,
          size,
          baselineScale,
          scenarios: scenarios.map(({ scenario }) =>
            simulate(reportConfig, scenario),
          ),
          baselineStallSensitivity,
        },
        null,
        2,
      ) + '\n',
    );
  });
});
