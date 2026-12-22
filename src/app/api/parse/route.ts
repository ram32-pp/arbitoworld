import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseMisconceptionLocally } from '@/engine/parserFallback';
import { ScenarioIdSchema, UniverseRuleSchema } from '@/schema/ruleSchema';

const ParseRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(300),
  currentScenario: ScenarioIdSchema.optional(),
});

const SYSTEM_INSTRUCTION = `You are a physics misconception compiler for the Wrong-Universe Simulator.
Convert the user's natural-language misconception into a SINGLE valid JSON object strictly matching the discriminated union schema below.
Return ONLY raw JSON (no markdown fences, no prose).

Allowed scenarioId values and exact params objects:
1. "gravity": { heavyMass (0.5..100), lightMass (0.05..20), gravity (1..30), airResistance (boolean), massExponent (-1..2), dropHeight (20..120) }
2. "inertia": { appliedForce (10..250), mass (1..50), frictionMu (0..0.5), pulseDuration (0.3..4), velocityDecay (0.5..12), wrongMode ("instant-stop"|"decay"|"force-equals-mv") }
3. "orbit": { launchSpeedRatio (0.45..1.55), altitudeKm (200..1600), gravityExponent (0.5..3.5), misconceptionMode ("inverse-power"|"thrust-required"|"radial-cutoff") }
4. "projectile": { launchAngleDeg (10..85), launchSpeed (15..70), impetusCutoff (0.25..0.95), gravity (1.6..25), airDrag (boolean), wrongMode ("ballistic"|"sharp-drop"|"linear-fall"|"upward-curve"|"linear-velocity-height"|"constant-speed"), gravityMultiplier (-1.5..4.0), dragCoeff (0..1.5), heightVelocityCoupling (0..5.0), speedScale (0.25..2.5), angleOverrideDeg (optional, 10..85) }
5. "braking": { speedKmh (30..160), frictionMu (0.12..0.95), reactionTime (0.3..2), speedExponent (0.5..2.5), compareDoubleSpeed (boolean) }
6. "compounding": { principal (100..100000), annualRatePct (2..25), horizonYears (5..40), perceivedExponent (0.5..1.5), compoundingFreq ("annual"|"monthly") }

Important parameter rules for "projectile" (prevent double-counting):
- "gravity" is the SHARED base/reality gravity (default 9.81 m/s^2). For wrong-universe gravity tweaks (e.g. 2x gravity, zero gravity, reverse gravity), leave "gravity": 9.81 and ONLY change "gravityMultiplier".
- "airDrag" toggles realistic drag for BOTH sides; "dragCoeff" applies ONLY to the wrong-universe model.
- "launchAngleDeg" is the shared baseline angle; "angleOverrideDeg" (optional) overrides ONLY the wrong-universe launch angle.

Required top-level fields:
- scenarioId
- displayName (2..80 chars)
- realityEquation (concise human-readable string)
- wrongEquation (concise human-readable string)
- diffHighlight (short phrase identifying the broken assumption)
- assumption (optional string noting any unit mapping or modeling assumption)
- ahaInsight (concise 2-sentence explanation, 10..420 chars)
- source: "ai"
- confidence: number 0..1
- params: matching the scenarioId above.`;

function stripMarkdownFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function normalizeAiRulePayload(parsed: unknown, prompt: string): unknown {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return parsed;
  }
  const obj = { ...(parsed as Record<string, unknown>) };
  obj.source = 'ai';
  obj.userPrompt = prompt;
  if (typeof obj.displayName === 'string') {
    obj.displayName = obj.displayName.trim().slice(0, 80);
  }
  if (typeof obj.ahaInsight === 'string') {
    obj.ahaInsight = obj.ahaInsight.trim().slice(0, 420);
  }
  if (typeof obj.assumption === 'string') {
    obj.assumption = obj.assumption.trim().slice(0, 220);
  }
  if (typeof obj.diffHighlight === 'string') {
    obj.diffHighlight = obj.diffHighlight.trim().slice(0, 100);
  }
  return obj;
}

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body', source: 'fallback' as const },
      { status: 400 }
    );
  }

  const reqParsed = ParseRequestSchema.safeParse(rawBody);
  if (!reqParsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Prompt must be between 1 and 300 characters.',
        source: 'fallback' as const,
      },
      { status: 400 }
    );
  }

  const { prompt, currentScenario = 'projectile' } = reqParsed.data;
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let warning: string | undefined;

  if (apiKey) {
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const generationConfig: Record<string, unknown> = {
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
      };
      // Only attach thinkingConfig for gemini-2.5* models; skip when GEMINI_MODEL targets newer/other models
      if (/^gemini-2\.5(?:-|$)/i.test(model)) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Active scenario context: "${currentScenario}". User misconception: "${prompt}"`,
                },
              ],
            },
          ],
          generationConfig,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: {
            finishReason?: string;
            content?: { parts?: { text?: string }[] };
          }[];
        };
        const candidate = data.candidates?.[0];
        const finishReason = candidate?.finishReason;
        const rawText = candidate?.content?.parts?.[0]?.text;

        if (rawText && (!finishReason || finishReason === 'STOP')) {
          const cleaned = stripMarkdownFences(rawText);
          const parsedJson: unknown = JSON.parse(cleaned);
          const normalized = normalizeAiRulePayload(parsedJson, prompt);
          const validated = UniverseRuleSchema.safeParse(normalized);
          if (validated.success) {
            return NextResponse.json({
              ok: true,
              rule: {
                ...validated.data,
                userPrompt: prompt,
                source: 'ai' as const,
              },
              source: 'gemini' as const,
              assumption: validated.data.assumption,
            });
          } else {
            console.warn(
              '[api/parse] Gemini JSON failed Zod validation:',
              validated.error.issues[0]?.message
            );
            warning = 'AI output failed validation — used offline parser';
          }
        } else {
          console.warn(
            `[api/parse] Gemini empty or truncated response: finishReason=${finishReason ?? 'UNKNOWN'}`
          );
          warning = 'Gemini returned an empty or truncated response — used offline parser';
        }
      } else {
        console.warn(`[api/parse] Gemini API error: HTTP ${response.status} ${response.statusText}`);
        warning = `Gemini API error (HTTP ${response.status}) — used offline parser`;
      }
    } catch (err) {
      const reason = err instanceof Error ? err.name : 'Network error';
      console.warn(`[api/parse] Gemini request failed: ${reason}`);
      warning = `Gemini unavailable (${reason}) — used offline parser`;
    } finally {
      clearTimeout(timeout);
    }
  } else {
    warning = 'Offline parser — set GEMINI_API_KEY in .env.local';
  }

  const localResult = parseMisconceptionLocally(prompt, currentScenario);
  if (!localResult.ok) {
    return NextResponse.json({
      ok: false,
      error: localResult.error,
      source: 'fallback' as const,
      warning,
    });
  }

  return NextResponse.json({
    ok: true,
    rule: localResult.rule,
    source: 'fallback' as const,
    assumption: localResult.assumption,
    warning: localResult.warning ?? warning,
  });
}
