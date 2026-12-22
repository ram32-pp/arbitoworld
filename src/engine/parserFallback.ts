import { clamp, type ScenarioId, type UniverseRule } from '@/schema/ruleSchema';

/**
 * Deterministic natural-language misconception compiler.
 * Works 100% offline with zero eval() and strict Zod-compatible outputs.
 * Returns structured { ok, rule, assumption, warning } or { ok: false, error }.
 */

export type LocalParseResult =
  | {
      ok: true;
      rule: UniverseRule;
      assumption?: string;
      warning?: string;
    }
  | {
      ok: false;
      error: string;
      warning?: string;
    };

function extractNumber(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)/);
  if (!m || !m[1]) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function extractMultiplier(text: string): number | null {
  if (/\btwice|double|2\s*x|2×\b/i.test(text)) return 2.0;
  if (/\bthrice|triple|3\s*x|3×\b/i.test(text)) return 3.0;
  if (/\bhalf|0\.5\s*x\b/i.test(text)) return 0.5;
  if (/\bquadruple|4\s*x|4×\b/i.test(text)) return 4.0;
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:x|times|×|fold)/i);
  if (!m || !m[1]) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseMisconceptionLocally(
  rawPrompt: string,
  fallbackScenario: ScenarioId = 'projectile'
): LocalParseResult {
  const prompt = rawPrompt.trim();
  const p = prompt.toLowerCase();

  // --- 0. Velocity / Speed coupled to height gained (e.g. "velocity is equals to the height it gains") ---
  if (
    /\b(velocity|speed|v)\b/.test(p) &&
    /\b(height|high|altitude|y|elevation|gains?|climbs?|rises?)\b/.test(p)
  ) {
    const kMatch = p.match(/(\d+(?:\.\d+)?)\s*(?:x|times|×|\*)\s*(?:the\s*)?(?:height|h|altitude)/i);
    const k = kMatch && kMatch[1] ? clamp(Number.parseFloat(kMatch[1]), 0.1, 5.0) : 1.0;
    const assumption = `Assumed: |v| = max(4.0, ${k.toFixed(1)}·h) m/s (launch floor prevents stall at y=0)`;

    return {
      ok: true,
      assumption,
      warning: 'Unit ambiguity resolved: mapped speed magnitude to height gained',
      rule: {
        scenarioId: 'projectile',
        displayName: `Speed ∝ Height (|v| = ${k.toFixed(1)}·h)`,
        userPrompt: prompt,
        realityEquation: 'x = v₀x·t,  y = v₀y·t − ½gt²',
        wrongEquation: `|v| = max(4.0, ${k.toFixed(1)} · max(0, y − y₀))`,
        diffHighlight: 'Speed directly coupled to height instead of energy conservation',
        assumption,
        ahaInsight:
          'In reality, speed decreases as a projectile gains height because kinetic energy converts into gravitational potential energy (v² = v₀² − 2gy). Coupling speed positively to height produces an unnatural runaway climb.',
        source: 'fallback',
        confidence: 0.9,
        params: {
          launchAngleDeg: 45,
          launchSpeed: 38,
          impetusCutoff: 0.65,
          gravity: 9.81,
          airDrag: false,
          wrongMode: 'linear-velocity-height',
          gravityMultiplier: 1.0,
          dragCoeff: 0,
          heightVelocityCoupling: k,
          speedScale: 1.0,
        },
      },
    };
  }

  // --- 0b. Zero gravity / reverse gravity / gravity multiplier ---
  if (
    /\b(zero|no|without|off)\s*gravity\b|\bgravity\s*(?:is|=|turns?)?\s*(?:0|zero|off|none)\b|\bweightless\b/.test(
      p
    ) &&
    !/\borbit|planet|satellite\b/.test(p)
  ) {
    const assumption = 'Applied g = 0 m/s² to the test universe after launch';
    return {
      ok: true,
      assumption,
      rule: {
        scenarioId: 'projectile',
        displayName: 'Zero Gravity After Launch',
        userPrompt: prompt,
        realityEquation: 'x = v₀x·t,  y = v₀y·t − ½gt²',
        wrongEquation: 'a = (0, 0)  (constant velocity)',
        diffHighlight: 'Gravity disabled (g_wrong = 0)',
        assumption,
        ahaInsight:
          'Without gravity pulling downward from t = 0, a launched body obeys Newton’s First Law literally and travels forever along a straight tangent line at constant speed.',
        source: 'fallback',
        confidence: 0.92,
        params: {
          launchAngleDeg: 45,
          launchSpeed: 38,
          impetusCutoff: 0.65,
          gravity: 9.81,
          airDrag: false,
          wrongMode: 'constant-speed',
          gravityMultiplier: 0,
          dragCoeff: 0,
          heightVelocityCoupling: 1.0,
          speedScale: 1.0,
        },
      },
    };
  }

  if (
    /\b(reverse|invert(?:ed)?|negative|upward)\s*gravity\b|\bgravity\s*(?:pulls?|points?)\s*up\b/.test(
      p
    )
  ) {
    const mult = extractMultiplier(p) ?? 1.0;
    const gMult = clamp(-mult, -1.5, -0.2);
    const assumption = `Inverted gravity set to ${gMult.toFixed(1)}× Earth g`;
    return {
      ok: true,
      assumption,
      rule: {
        scenarioId: 'projectile',
        displayName: `Inverted Gravity (${gMult.toFixed(1)}× g)`,
        userPrompt: prompt,
        realityEquation: 'a_y = −g  (−9.81 m/s²)',
        wrongEquation: `a_y = +${Math.abs(gMult * 9.81).toFixed(1)} m/s²`,
        diffHighlight: 'Gravity sign flipped upward',
        assumption,
        ahaInsight:
          'Flipping the sign of gravitational acceleration turns a bounded parabolic arc into an upward-accelerating escape trajectory with no apex.',
        source: 'fallback',
        confidence: 0.91,
        params: {
          launchAngleDeg: 45,
          launchSpeed: 38,
          impetusCutoff: 0.65,
          gravity: 9.81,
          airDrag: false,
          wrongMode: 'ballistic',
          gravityMultiplier: gMult,
          dragCoeff: 0,
          heightVelocityCoupling: 1.0,
          speedScale: 1.0,
        },
      },
    };
  }

  if (
    /\bgravity\b/.test(p) &&
    /\b(strong|weak|twice|double|half|triple|heavy|light|times|x|×|moon|mars|jupiter|\d+)\b/.test(p) &&
    !/\b(orbit|planet|satellite|rocket|kepler|1\/r|heav(?:y|ier)\s+(?:object|mass|ball|hammer|body))\b/.test(p)
  ) {
    let gMult = 2.0;
    if (/\bmoon|lunar\b/.test(p)) gMult = 1.62 / 9.81;
    else if (/\bmars\b/.test(p)) gMult = 3.72 / 9.81;
    else if (/\bjupiter\b/.test(p)) gMult = 24.8 / 9.81;
    else if (/\bhalf|weaker|lighter\b/.test(p)) gMult = 0.5;
    else {
      const m = extractMultiplier(p);
      if (m !== null) gMult = clamp(m, 0.1, 4.0);
    }

    const assumption = `Applied g_wrong = ${gMult.toFixed(2)}× Earth g (${(gMult * 9.81).toFixed(1)} m/s²)`;
    return {
      ok: true,
      assumption,
      rule: {
        scenarioId: 'projectile',
        displayName: `Gravity ${gMult.toFixed(2)}× Strength`,
        userPrompt: prompt,
        realityEquation: 'a_y = −g  (9.81 m/s²)',
        wrongEquation: `a_y = −${gMult.toFixed(2)}·g  (${(gMult * 9.81).toFixed(1)} m/s²)`,
        diffHighlight: `Gravity multiplier = ${gMult.toFixed(2)}×`,
        assumption,
        ahaInsight:
          'Both apex height and horizontal range scale inversely with gravity (1/g). Doubling gravitational pull cuts peak height and landing distance cleanly in half.',
        source: 'fallback',
        confidence: 0.93,
        params: {
          launchAngleDeg: 45,
          launchSpeed: 38,
          impetusCutoff: 0.65,
          gravity: 9.81,
          airDrag: false,
          wrongMode: 'ballistic',
          gravityMultiplier: gMult,
          dragCoeff: 0,
          heightVelocityCoupling: 1.0,
          speedScale: 1.0,
        },
      },
    };
  }

  // --- 1. Gravity / Free Fall ---
  if (
    /\b(heav|fall|drop|feather|hammer|galileo|aristotle|free\s*fall|weight|mass.*fast|air\s*resistance|vacuum|moon|jupiter)\b/.test(
      p
    ) &&
    !/\b(orbit|planet|satellite|rocket|kepler|1\/r)\b/.test(p)
  ) {
    const mult = extractMultiplier(p);
    const isLighterFaster = /\blight(?:er)?\b.*\bfast/i.test(p);
    const airOn = /\b(air|drag|feather|atmosphere|wind)\b/.test(p) && !/\b(vacuum|no air)\b/.test(p);
    let gravity = 9.81;
    if (/\bmoon|lunar\b/.test(p)) gravity = 1.62;
    else if (/\bmars\b/.test(p)) gravity = 3.72;
    else if (/\bjupiter\b/.test(p)) gravity = 24.8;

    let massExponent = 0.85;
    if (isLighterFaster) {
      massExponent = -0.6;
    } else if (mult !== null) {
      massExponent = clamp(Math.log10(mult) / Math.log10(5) + 0.35, 0.25, 2.0);
    } else if (/\bproportional|linear|twice\b/.test(p)) {
      massExponent = 1.0;
    }

    return {
      ok: true,
      rule: {
        scenarioId: 'gravity',
        displayName: isLighterFaster
          ? 'Lighter Falls Faster'
          : mult
            ? `Heavy Drop (${mult.toFixed(1)}× bias)`
            : "Aristotle's Heavy Drop",
        userPrompt: prompt,
        realityEquation: airOn
          ? 'a = g − (c_d·ρ·A / 2m)·v|v|'
          : 'a = g (independent of m)',
        wrongEquation: `a = g · (m / m₀)^${massExponent.toFixed(2)}`,
        diffHighlight: 'Mass exponent ≠ 0',
        ahaInsight:
          'Gravitational force grows with mass, but inertia resists acceleration by the exact same factor, so m cancels out. Air drag is what fooled Aristotle with feathers vs. stones.',
        source: 'fallback',
        confidence: 0.88,
        params: {
          heavyMass: 12,
          lightMass: 1,
          gravity,
          airResistance: airOn,
          massExponent,
          dropHeight: 60,
        },
      },
    };
  }

  // --- 2. Orbital Mechanics ---
  if (
    /\b(orbit|planet|satellite|rocket|thrust|kepler|1\/r|inverse|square|escape|space)\b/.test(p)
  ) {
    const isThrust = /\b(thrust|fuel|engine|push|constant\s*force|stop|stall|boost|power)\b/.test(p);
    const isCutoff = /\b(cutoff|zero\s*gravity|no\s*gravity.*space|escape|float\s*away)\b/.test(p);
    const invPowerMatch = p.match(/1\s*\/\s*r\s*(?:\^|\*\*|to\s*the)?\s*(\d+(?:\.\d+)?)/);
    const expWordMatch = p.match(/(?:inverse|power|exponent)\s*(?:linear|cube|cubed|1|3|4)/);

    let gravityExponent = 1.25;
    let misconceptionMode: 'inverse-power' | 'thrust-required' | 'radial-cutoff' = 'inverse-power';
    let displayName = 'Inverse-Power Gravity Error';
    let wrongEquation = 'a = −GM / r^1.25';
    let diffHighlight = 'Exponent p ≠ 2.0';

    if (isThrust) {
      misconceptionMode = 'thrust-required';
      displayName = 'Constant-Thrust Orbit';
      wrongEquation = 'v_θ → 0 without engine thrust';
      diffHighlight = 'Tangential inertia removed';
    } else if (isCutoff) {
      misconceptionMode = 'radial-cutoff';
      displayName = 'Zero-Gravity Above Atmosphere';
      wrongEquation = 'g = 0 for r > r_cutoff';
      diffHighlight = 'Gravity truncated radially';
    } else if (invPowerMatch && invPowerMatch[1]) {
      gravityExponent = clamp(Number.parseFloat(invPowerMatch[1]), 0.5, 3.5);
      if (Math.abs(gravityExponent - 2.0) < 0.05) gravityExponent = 1.25;
      displayName = `1/r^${gravityExponent.toFixed(2)} Gravity Law`;
      wrongEquation = `a = −GM / r^${gravityExponent.toFixed(2)}`;
      diffHighlight = `Exponent p = ${gravityExponent.toFixed(2)} ≠ 2`;
    } else if (expWordMatch) {
      if (p.includes('cube') || p.includes('3')) gravityExponent = 2.85;
      else if (p.includes('linear') || p.includes('1')) gravityExponent = 1.0;
      displayName = `1/r^${gravityExponent.toFixed(2)} Gravity Law`;
      wrongEquation = `a = −GM / r^${gravityExponent.toFixed(2)}`;
      diffHighlight = `Exponent p = ${gravityExponent.toFixed(2)} ≠ 2`;
    } else if (/\b1\/r\b/.test(p)) {
      gravityExponent = 1.0;
      displayName = 'Inverse-Linear Gravity (1/r)';
      wrongEquation = 'a = −GM / r^1.00';
      diffHighlight = 'Exponent p = 1.0 ≠ 2';
    }

    const speedRatio = /\bfast|escape\b/.test(p) ? 1.28 : /\bslow|crash\b/.test(p) ? 0.78 : 1.0;

    return {
      ok: true,
      rule: {
        scenarioId: 'orbit',
        displayName,
        userPrompt: prompt,
        realityEquation: 'a = −GM / r² · r̂',
        wrongEquation,
        diffHighlight,
        ahaInsight:
          'Orbits are not floating without gravity — satellites fall continuously around the planet while their tangential momentum keeps missing the surface. Only an exact 1/r² law produces closed Kepler ellipses.',
        source: 'fallback',
        confidence: 0.9,
        params: {
          launchSpeedRatio: speedRatio,
          altitudeKm: 650,
          gravityExponent,
          misconceptionMode,
        },
      },
    };
  }

  // --- 3. Braking Distance / Kinetic Energy ---
  if (
    /\b(brak|stop|car|skid|speed.*dist|linear.*stop|crash|ice|wet|asphalt|kinetic|road|reaction|mph|km\/h|kmh)\b/.test(
      p
    )
  ) {
    const speedMatch = p.match(/(\d+(?:\.\d+)?)\s*(?:km\/h|kmh|kph|mph)/i);
    let speedKmh = 100;
    if (speedMatch && speedMatch[1]) {
      const val = Number.parseFloat(speedMatch[1]);
      speedKmh = p.includes('mph') ? clamp(val * 1.609, 30, 160) : clamp(val, 30, 160);
    } else {
      const n = extractNumber(p);
      if (n !== null && n >= 30 && n <= 160) speedKmh = n;
    }

    let frictionMu = 0.75;
    if (/\bice|black\s*ice|frozen\b/.test(p)) frictionMu = 0.16;
    else if (/\bwet|rain|slippery\b/.test(p)) frictionMu = 0.45;
    else if (/\bdry|asphalt\b/.test(p)) frictionMu = 0.8;

    const exponent = /\bcub|v\^3|3\b/.test(p) ? 2.5 : 1.0;

    return {
      ok: true,
      rule: {
        scenarioId: 'braking',
        displayName:
          exponent === 1 ? 'Linear Stopping Intuition' : `Braking d ∝ v^${exponent.toFixed(1)}`,
        userPrompt: prompt,
        realityEquation: 'd = v·t_r + v² / (2·μ·g)',
        wrongEquation: `d = v·t_r + k · v^${exponent.toFixed(1)}`,
        diffHighlight: `Velocity exponent ${exponent.toFixed(1)} ≠ 2`,
        ahaInsight:
          'Kinetic energy scales with the square of speed (½mv²). Doubling your speed from 50 to 100 km/h multiplies braking distance by 4×, not 2× — turning a safe stop into a high-speed collision.',
        source: 'fallback',
        confidence: 0.91,
        params: {
          speedKmh,
          frictionMu,
          reactionTime: 0.8,
          speedExponent: exponent,
          compareDoubleSpeed: /\bdouble|2x|twice\b/.test(p),
        },
      },
    };
  }

  // --- 4. Force & Inertia ---
  if (
    /\b(force|inertia|momentum|f\s*=\s*mv|f=mv|newton|push|friction|slide|sled|coast|stop\s*when|keep\s*moving|rest|constant\s*velocity|constant\s*speed)\b/.test(
      p
    )
  ) {
    const isInstant = /\binstant|immediately|zero\s*momentum|stops\s*at\s*once\b/.test(p);
    const wrongMode: 'instant-stop' | 'decay' | 'force-equals-mv' = isInstant
      ? 'instant-stop'
      : /\bf\s*=\s*mv|f=mv|proportional\s*to\s*v\b/.test(p)
        ? 'force-equals-mv'
        : 'decay';

    const mu = /\bice|frictionless|zero\s*friction|no\s*friction\b/.test(p)
      ? 0
      : /\bconcrete|rough|high\s*friction\b/.test(p)
        ? 0.35
        : 0.04;

    return {
      ok: true,
      rule: {
        scenarioId: 'inertia',
        displayName:
          wrongMode === 'instant-stop' ? 'Instant Stop Without Force' : 'Impetus: F = m·v',
        userPrompt: prompt,
        realityEquation: 'F_net = m · a  (dv/dt = F/m)',
        wrongEquation:
          wrongMode === 'instant-stop'
            ? 'v = 0 immediately when F = 0'
            : 'v = F / m  (F = m·v)',
        diffHighlight: 'Force mapped to velocity, not acceleration',
        ahaInsight:
          'A net force changes velocity; it is not required to maintain velocity. In low friction, a body glides onward indefinitely once pushed — Newton’s First Law only looks strange because everyday friction silently acts as a brake.',
        source: 'fallback',
        confidence: 0.89,
        params: {
          appliedForce: 120,
          mass: 10,
          frictionMu: mu,
          pulseDuration: 1.5,
          velocityDecay: 4.5,
          wrongMode,
        },
      },
    };
  }

  // --- 5. Projectile Motion ---
  if (
    /\b(projectile|cannon|throw|ball|arc|parabol|impetus|straight\s*down|cliff|bullet|angle|launch|shoot|drag|air)\b/.test(
      p
    )
  ) {
    const angleMatch = p.match(/(\d+(?:\.\d+)?)\s*(?:°|deg|degree)/i);
    const launchAngleDeg =
      angleMatch && angleMatch[1] ? clamp(Number.parseFloat(angleMatch[1]), 15, 80) : 45;
    const isLinear = /\blinear|straight\s*line|diagonal\b/.test(p);
    const isUpward = /\bupward|curve\s*up|float\b/.test(p);
    const hasHeavyDrag = /\bheavy\s*drag|high\s*drag|strong\s*drag|air\s*resistance|drag\b/.test(p);

    const wrongMode = hasHeavyDrag
      ? 'ballistic'
      : isUpward
        ? 'upward-curve'
        : isLinear
          ? 'linear-fall'
          : 'sharp-drop';

    const dragCoeff = hasHeavyDrag ? 0.55 : 0;

    return {
      ok: true,
      assumption: hasHeavyDrag ? 'Added quadratic air drag (c_d = 0.55) to test universe' : undefined,
      rule: {
        scenarioId: 'projectile',
        displayName: hasHeavyDrag
          ? 'Heavy Air Drag Trajectory'
          : wrongMode === 'sharp-drop'
            ? 'Medieval Impetus Drop'
            : wrongMode === 'linear-fall'
              ? 'Linear Diagonal Fall'
              : 'Upward Impetus Arc',
        userPrompt: prompt,
        realityEquation: 'x = v₀x·t,  y = v₀y·t − ½gt²',
        wrongEquation: hasHeavyDrag
          ? 'a = −g − c_d·|v|·v  (c_d = 0.55)'
          : wrongMode === 'sharp-drop'
            ? 'Straight line until impetus = 0, then x = const'
            : wrongMode === 'linear-fall'
              ? 'Linear diagonal decay toward ground'
              : 'Accelerated climb before sudden stall',
        diffHighlight: hasHeavyDrag
          ? 'Strong atmospheric drag enabled'
          : 'Horizontal & vertical motions coupled wrongly',
        ahaInsight: hasHeavyDrag
          ? 'Air drag opposes motion proportionally to speed squared, shortening range and turning the symmetric parabola into a steep asymmetric plunge.'
          : 'Medieval impetus theory imagined a projectile travels in a straight line until its push "runs out," then plunges vertically. In reality, gravity acts continuously from t = 0 while horizontal velocity stays constant, carving a smooth parabola.',
        source: 'fallback',
        confidence: 0.87,
        params: {
          launchAngleDeg,
          launchSpeed: 38,
          impetusCutoff: 0.65,
          gravity: 9.81,
          airDrag: false,
          wrongMode,
          gravityMultiplier: 1.0,
          dragCoeff,
          heightVelocityCoupling: 1.0,
          speedScale: 1.0,
        },
      },
    };
  }

  // --- 6. Compound Growth ---
  if (
    /\b(compound|interest|money|wealth|invest|exponential|linear\s*growth|percent|%|saving|bank|dollar|gdp|doubl|inflation|return)\b/.test(
      p
    )
  ) {
    const rateMatch = p.match(/(\d+(?:\.\d+)?)\s*%/);
    const yearsMatch = p.match(/(\d+(?:\.\d+)?)\s*(?:yr|year|years)/i);
    const amountMatch = p.match(/\$\s*(\d+(?:,\d+)*(?:\.\d+)?)/);

    const annualRatePct = rateMatch && rateMatch[1] ? clamp(Number.parseFloat(rateMatch[1]), 2, 25) : 10;
    const horizonYears =
      yearsMatch && yearsMatch[1] ? clamp(Number.parseFloat(yearsMatch[1]), 5, 40) : 25;
    const principal =
      amountMatch && amountMatch[1]
        ? clamp(Number.parseFloat(amountMatch[1].replace(/,/g, '')), 100, 100000)
        : 10000;

    return {
      ok: true,
      rule: {
        scenarioId: 'compounding',
        displayName: `Linear ${annualRatePct}% Growth Bias`,
        userPrompt: prompt,
        realityEquation: 'A(t) = P · (1 + r)^t',
        wrongEquation: 'A(t) = P · (1 + r · t)',
        diffHighlight: 'Exponent t moved to linear multiplier',
        ahaInsight:
          'Human brains extrapolate linearly because most everyday changes are additive. At 10% annual return over 30 years, exponential compounding produces 17.4× your principal — more than 4.3× what linear thinking predicts.',
        source: 'fallback',
        confidence: 0.92,
        params: {
          principal,
          annualRatePct,
          horizonYears,
          perceivedExponent: 1.0,
          compoundingFreq: /\bmonth/i.test(p) ? 'monthly' : 'annual',
        },
      },
    };
  }

  // --- Unrecognized / gibberish prompt: NEVER silently run a default preset! ---
  void fallbackScenario;
  return {
    ok: false,
    error:
      'Could not parse a physics rule from that prompt. Try "velocity equals height gained", "gravity is twice as strong", or "zero gravity after launch".',
  };
}
