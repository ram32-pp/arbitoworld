import { z } from 'zod';

export const ScenarioIdSchema = z.enum([
  'gravity',
  'inertia',
  'orbit',
  'projectile',
  'braking',
  'compounding',
]);
export type ScenarioId = z.infer<typeof ScenarioIdSchema>;

export const RuleSourceSchema = z.enum(['preset', 'ai', 'local-parser', 'fallback', 'custom']);
export type RuleSource = z.infer<typeof RuleSourceSchema>;

export const ViewModeSchema = z.enum(['split', 'overlay', 'blind']);
export type ViewMode = z.infer<typeof ViewModeSchema>;

// --- Scenario Parameter Schemas (strictly bounded to prevent NaN / Infinity / div-by-zero) ---

export const GravityParamsSchema = z.object({
  heavyMass: z.number().finite().min(0.5).max(100), // kg
  lightMass: z.number().finite().min(0.05).max(20), // kg
  gravity: z.number().finite().min(1.0).max(30.0), // m/s^2
  airResistance: z.boolean(),
  massExponent: z.number().finite().min(-1.0).max(2.0), // wrong rule: a = g * (m/m0)^k
  dropHeight: z.number().finite().min(20).max(120), // m
});
export type GravityParams = z.infer<typeof GravityParamsSchema>;

export const InertiaParamsSchema = z.object({
  appliedForce: z.number().finite().min(10).max(250), // N
  mass: z.number().finite().min(1).max(50), // kg
  frictionMu: z.number().finite().min(0).max(0.5), // surface friction coefficient
  pulseDuration: z.number().finite().min(0.3).max(4.0), // s
  velocityDecay: z.number().finite().min(0.5).max(12.0), // wrong rule: decay rate after force ends
  wrongMode: z.enum(['instant-stop', 'decay', 'force-equals-mv']),
});
export type InertiaParams = z.infer<typeof InertiaParamsSchema>;

export const OrbitParamsSchema = z.object({
  launchSpeedRatio: z.number().finite().min(0.45).max(1.55), // fraction of circular orbital speed v_c
  altitudeKm: z.number().finite().min(200).max(1600), // visual orbital altitude
  gravityExponent: z.number().finite().min(0.5).max(3.5), // wrong rule: 1/r^p (reality p = 2)
  misconceptionMode: z.enum(['inverse-power', 'thrust-required', 'radial-cutoff']),
});
export type OrbitParams = z.infer<typeof OrbitParamsSchema>;

export const ProjectilePathModeSchema = z.enum([
  'ballistic',
  'sharp-drop',
  'linear-fall',
  'upward-curve',
  'linear-velocity-height',
  'constant-speed',
]);
export type ProjectilePathMode = z.infer<typeof ProjectilePathModeSchema>;

export const ProjectileParamsSchema = z.object({
  launchAngleDeg: z.number().finite().min(10).max(85), // degrees
  launchSpeed: z.number().finite().min(15).max(70), // m/s
  impetusCutoff: z.number().finite().min(0.25).max(0.95), // fraction of range where impetus dies
  gravity: z.number().finite().min(1.6).max(25.0), // m/s^2
  airDrag: z.boolean(),
  wrongMode: ProjectilePathModeSchema,
  gravityMultiplier: z.number().finite().min(-1.5).max(4.0).default(1.0),
  dragCoeff: z.number().finite().min(0).max(1.5).default(0),
  heightVelocityCoupling: z.number().finite().min(0).max(5.0).default(1.0),
  speedScale: z.number().finite().min(0.25).max(2.5).default(1.0),
  angleOverrideDeg: z.number().finite().min(10).max(85).optional(),
});
export type ProjectileParams = z.infer<typeof ProjectileParamsSchema>;

export const BrakingParamsSchema = z.object({
  speedKmh: z.number().finite().min(30).max(160), // km/h
  frictionMu: z.number().finite().min(0.12).max(0.95), // road grip
  reactionTime: z.number().finite().min(0.3).max(2.0), // s
  speedExponent: z.number().finite().min(0.5).max(2.5), // wrong rule: d_brake ~ v^k (reality k=2)
  compareDoubleSpeed: z.boolean(),
});
export type BrakingParams = z.infer<typeof BrakingParamsSchema>;

export const CompoundingParamsSchema = z.object({
  principal: z.number().finite().min(100).max(100000), // USD
  annualRatePct: z.number().finite().min(2).max(25), // %
  horizonYears: z.number().finite().min(5).max(40), // years
  perceivedExponent: z.number().finite().min(0.5).max(1.5), // 1.0 = simple linear; lower = sublinear
  compoundingFreq: z.enum(['annual', 'monthly']),
});
export type CompoundingParams = z.infer<typeof CompoundingParamsSchema>;

// --- Discriminated Union Rule AST Schema ---

const BaseRuleMeta = {
  displayName: z.string().min(2).max(80),
  userPrompt: z.string().max(300).optional(),
  realityEquation: z.string().min(1).max(120),
  wrongEquation: z.string().min(1).max(120),
  diffHighlight: z.string().min(1).max(100),
  assumption: z.string().max(220).optional(),
  ahaInsight: z.string().min(10).max(420),
  source: RuleSourceSchema,
  confidence: z.number().finite().min(0).max(1),
};

export const GravityRuleSchema = z.object({
  scenarioId: z.literal('gravity'),
  ...BaseRuleMeta,
  params: GravityParamsSchema,
});

export const InertiaRuleSchema = z.object({
  scenarioId: z.literal('inertia'),
  ...BaseRuleMeta,
  params: InertiaParamsSchema,
});

export const OrbitRuleSchema = z.object({
  scenarioId: z.literal('orbit'),
  ...BaseRuleMeta,
  params: OrbitParamsSchema,
});

export const ProjectileRuleSchema = z.object({
  scenarioId: z.literal('projectile'),
  ...BaseRuleMeta,
  params: ProjectileParamsSchema,
});

export const BrakingRuleSchema = z.object({
  scenarioId: z.literal('braking'),
  ...BaseRuleMeta,
  params: BrakingParamsSchema,
});

export const CompoundingRuleSchema = z.object({
  scenarioId: z.literal('compounding'),
  ...BaseRuleMeta,
  params: CompoundingParamsSchema,
});

export const UniverseRuleSchema = z.discriminatedUnion('scenarioId', [
  GravityRuleSchema,
  InertiaRuleSchema,
  OrbitRuleSchema,
  ProjectileRuleSchema,
  BrakingRuleSchema,
  CompoundingRuleSchema,
]);

export type UniverseRule = z.infer<typeof UniverseRuleSchema>;

export const VisualOptionsSchema = z.object({
  showVectors: z.boolean(),
  showStrobe: z.boolean(),
  showTrails: z.boolean(),
  showGrid: z.boolean(),
});
export type VisualOptions = z.infer<typeof VisualOptionsSchema>;

export const DEFAULT_VISUAL_OPTIONS: VisualOptions = {
  showVectors: true,
  showStrobe: true,
  showTrails: true,
  showGrid: true,
};

// --- Shareable URL Hash Codec ---

export const ShareStateSchema = z.object({
  v: z.literal(1),
  mode: ViewModeSchema,
  rule: UniverseRuleSchema,
  visuals: VisualOptionsSchema.optional(),
});
export type ShareState = z.infer<typeof ShareStateSchema>;

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b !== undefined) binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeShareHash(state: ShareState): string {
  try {
    const validated = ShareStateSchema.parse(state);
    return `#u=${toBase64Url(JSON.stringify(validated))}`;
  } catch {
    return '';
  }
}

export function decodeShareHash(hash: string): ShareState | null {
  try {
    if (!hash || !hash.includes('u=')) return null;
    const match = hash.match(/(?:#|&)u=([A-Za-z0-9\-_]+)/);
    if (!match || !match[1]) return null;
    const raw = fromBase64Url(match[1]);
    if (raw.length > 8192) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = ShareStateSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Semantic color interpolation from Diagnostic Amber (#F59E0B) toward
 * Critical Coral (#F43F5E) when normalized divergence exceeds 60%.
 */
export function getWrongRuleColor(divergencePct: number): string {
  const d = clamp(divergencePct, 0, 100);
  if (d <= 60) return '#F59E0B';
  const t = clamp((d - 60) / 40, 0, 1);
  const r = Math.round(lerp(0xf5, 0xf4, t));
  const g = Math.round(lerp(0x9e, 0x3f, t));
  const b = Math.round(lerp(0x0b, 0x5e, t));
  return `rgb(${r}, ${g}, ${b})`;
}
