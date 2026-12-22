import { clamp, type CompoundingParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  CompoundingState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

function formatMoney(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}k`;
  return `$${Math.round(v)}`;
}

function calcRealityValue(p: CompoundingParams, year: number): number {
  const r = p.annualRatePct / 100;
  if (p.compoundingFreq === 'monthly') {
    return p.principal * Math.pow(1 + r / 12, 12 * year);
  }
  return p.principal * Math.pow(1 + r, year);
}

function calcWrongValue(p: CompoundingParams, year: number): number {
  const r = p.annualRatePct / 100;
  if (Math.abs(p.perceivedExponent - 1.0) < 0.02) {
    return p.principal * (1 + r * year);
  }
  return p.principal * (1 + r * Math.pow(Math.max(0, year), p.perceivedExponent));
}

export const compoundingScenario: ScenarioDefinition = {
  id: 'compounding',
  title: 'Compound Growth',
  shortTitle: 'Compounding',
  subtitle: 'Linear Brain vs. Exponential Reality',
  duration: 10.0,
  defaultRule: {
    scenarioId: 'compounding',
    displayName: 'Simple Linear Growth Bias',
    realityEquation: 'A(t) = P · (1 + r)^t',
    wrongEquation: 'A(t) = P · (1 + r · t)',
    diffHighlight: 'Time t is additive, not exponential',
    ahaInsight:
      'Human intuition extrapolates linearly. At 10% annual return over 30 years, compounding multiplies capital by 17.4× — over 4× larger than linear mental math predicts.',
    source: 'preset',
    confidence: 1,
    params: {
      principal: 10000,
      annualRatePct: 10,
      horizonYears: 30,
      perceivedExponent: 1.0,
      compoundingFreq: 'annual',
    },
  },
  controls: [
    { key: 'principal', label: 'Principal (P)', unit: '$', min: 1000, max: 100000, step: 1000, type: 'range' },
    { key: 'annualRatePct', label: 'Annual Rate (r)', unit: '%', min: 2, max: 22, step: 0.5, type: 'range' },
    { key: 'horizonYears', label: 'Horizon', unit: 'yr', min: 5, max: 40, step: 1, type: 'range' },
    {
      key: 'perceivedExponent',
      label: 'Wrong Time Exponent',
      unit: '',
      min: 0.6,
      max: 1.3,
      step: 0.05,
      type: 'range',
      amber: true,
    },
    {
      key: 'compoundingFreq',
      label: 'Compounding',
      unit: '',
      min: 0,
      max: 1,
      step: 1,
      type: 'select',
      options: [
        { value: 'annual', label: 'Annual' },
        { value: 'monthly', label: 'Monthly' },
      ],
    },
  ],
  createInitialState(rule: UniverseRule) {
    const p = rule.params as CompoundingParams;
    const base: CompoundingState = {
      kind: 'compounding',
      year: 0,
      value: p.principal,
      multiple: 1,
      points: [{ year: 0, value: p.principal }],
    };
    return {
      reality: { ...base, points: [...base.points] },
      wrong: { ...base, points: [...base.points] },
    };
  },
  step(
    rule: UniverseRule,
    realityU: UniverseState,
    wrongU: UniverseState,
    t: number,
    _dt: number,
    _userHoldPush: boolean,
    events: SimEvent[]
  ) {
    const p = rule.params as CompoundingParams;
    const r = { ...(realityU as CompoundingState) };
    const w = { ...(wrongU as CompoundingState) };

    const progress = clamp(t / 9.2, 0, 1);
    const year = progress * p.horizonYears;
    const rVal = calcRealityValue(p, year);
    const wVal = calcWrongValue(p, year);

    const prevMult = r.multiple;
    r.year = year;
    r.value = rVal;
    r.multiple = rVal / p.principal;
    w.year = year;
    w.value = wVal;
    w.multiple = wVal / p.principal;

    if (prevMult < 2 && r.multiple >= 2) {
      events.push({ t, universe: 'reality', label: `2× at yr ${year.toFixed(1)}`, severity: 'info' });
    }
    if (prevMult < 4 && r.multiple >= 4) {
      events.push({ t, universe: 'reality', label: `4× at yr ${year.toFixed(1)}`, severity: 'warning' });
    }
    if (prevMult < 10 && r.multiple >= 10) {
      events.push({ t, universe: 'reality', label: `10× at yr ${year.toFixed(1)}`, severity: 'critical' });
    }

    const lastR = r.points[r.points.length - 1];
    if (!lastR || year - lastR.year >= p.horizonYears / 90) {
      r.points = [...r.points.slice(-100), { year, value: rVal }];
      w.points = [...w.points.slice(-100), { year, value: wVal }];
    }

    const finalGap = Math.max(1, rVal - wVal);
    const divergencePct = clamp((finalGap / Math.max(1, rVal)) * 115, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(_rule, realityU, wrongU): ReadoutItem[] {
    const r = realityU as CompoundingState;
    const w = wrongU as CompoundingState;
    const gap = r.value - w.value;
    return [
      { label: `Yr ${r.year.toFixed(1)} Value`, realityValue: formatMoney(r.value), wrongValue: formatMoney(w.value) },
      { label: 'Multiple', realityValue: `${r.multiple.toFixed(1)}×`, wrongValue: `${w.multiple.toFixed(1)}×` },
      { label: 'Gap Lost', realityValue: formatMoney(Math.max(0, gap)), wrongValue: '$0' },
    ];
  },
};
