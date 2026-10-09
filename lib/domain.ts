/**
 * Domain constants and pure business logic.
 *
 * Nothing here reads the database and nothing here renders UI, so all of it is
 * safe to unit test and safe to import from both server and client components.
 *
 * Rule of thumb applied throughout: values that a research desk could plausibly
 * change (asset types, timeframes, setup tags, teams, analysts) live in the
 * database. Values that are structural to the product (a direction is bullish,
 * bearish or neutral) live here.
 */

// ------------------------------------------------------------------ directions

export const DIRECTIONS = ['BULLISH', 'NEUTRAL', 'BEARISH'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const DIRECTION_LABEL: Record<Direction, string> = {
  BULLISH: 'Bullish',
  NEUTRAL: 'Neutral',
  BEARISH: 'Bearish',
};

export function isDirection(v: string): v is Direction {
  return (DIRECTIONS as readonly string[]).includes(v);
}

// -------------------------------------------------------------------- outcomes

/**
 * Outcome statuses. `terminal` marks a view as no longer live; `counted`
 * marks whether the outcome should participate in win-rate maths. Adding a new
 * status here (or later, in a table) does not require touching analytics code —
 * analytics groups by whatever statuses it finds.
 */
export const OUTCOME_STATUSES = [
  { code: 'PENDING', label: 'Pending', terminal: false, counted: false, tone: 'muted' },
  { code: 'ACTIVE', label: 'Active', terminal: false, counted: false, tone: 'info' },
  { code: 'TARGET_HIT', label: 'Target Hit', terminal: true, counted: true, tone: 'bull' },
  { code: 'STOP_HIT', label: 'Stop Hit', terminal: true, counted: true, tone: 'bear' },
  { code: 'INVALIDATED', label: 'Invalidated', terminal: true, counted: true, tone: 'warn' },
  { code: 'EXPIRED', label: 'Expired', terminal: true, counted: false, tone: 'muted' },
  { code: 'CLOSED_MANUALLY', label: 'Closed Manually', terminal: true, counted: true, tone: 'muted' },
] as const;

export type OutcomeStatusCode = (typeof OUTCOME_STATUSES)[number]['code'];

export function outcomeStatus(code: string) {
  return (
    OUTCOME_STATUSES.find((s) => s.code === code) ?? {
      code,
      label: humanise(code),
      terminal: true,
      counted: false,
      tone: 'muted' as const,
    }
  );
}

/** Codes that mean a view is no longer live (win/loss recorded, or closed). */
export const TERMINAL_STATUS_CODES = OUTCOME_STATUSES.filter((s) => s.terminal).map((s) => s.code) as string[];

/** Codes that mean a view is still being watched: PENDING (awaiting entry) or ACTIVE (live). */
export const OPEN_STATUS_CODES = OUTCOME_STATUSES.filter((s) => !s.terminal).map((s) => s.code) as string[];

export function isTerminalStatus(code: string): boolean {
  return TERMINAL_STATUS_CODES.includes(code);
}

// ------------------------------------------------- automatic outcome detection

export interface DetectorCandle {
  date: string;
  high: number;
  low: number;
  close: number;
}

/**
 * A view's position in its lifecycle, derived purely from price action against
 * the analyst's own levels. This function never touches the database — it is
 * given the candles since the view was filed and returns what the record should
 * say, so the same logic is testable and re-runnable without side effects.
 *
 * Lifecycle: PENDING (entry not yet reached) → ACTIVE (entry triggered, live) →
 * TARGET_HIT or STOP_HIT (terminal).
 *
 * Within a single daily candle we cannot know whether the high or the low came
 * first, so when both stop and target fall inside the same day we resolve to the
 * STOP conservatively — a desk should never be credited a win it might not have
 * taken.
 */
export function detectLifecycle(input: {
  direction: string;
  entry?: number | null;
  stopLoss?: number | null;
  /** TOUCH = intraday high/low breach; CLOSING = only close beyond level counts */
  stopLossType?: string | null;
  target?: number | null;
  candles: DetectorCandle[];
}): {
  status: 'PENDING' | 'ACTIVE' | 'TARGET_HIT' | 'STOP_HIT';
  triggeredOn: string | null;
  resolvedOn: string | null;
} | null {
  const { direction, entry, stopLoss, stopLossType, target, candles } = input;

  // Only complete, valid tradeable setups can be auto-detected.
  if (entry == null || stopLoss == null || target == null) return null;
  if (!candles.length) return null;

  // NEUTRAL views with a defined entry/stop/target are treated by their geometry:
  // if stop > entry > target it behaves bearish; if stop < entry < target it behaves bullish.
  // Pure NEUTRAL views without a directional setup return null.
  let effectiveDirection = direction;
  if (direction === 'NEUTRAL') {
    if (stopLoss > entry && target < entry) effectiveDirection = 'BEARISH';
    else if (stopLoss < entry && target > entry) effectiveDirection = 'BULLISH';
    else return null;
  }
  if (effectiveDirection !== 'BULLISH' && effectiveDirection !== 'BEARISH') return null;

  const bullish = effectiveDirection === 'BULLISH';
  const closingBasis = stopLossType === 'CLOSING';
  // Sanity: the setup must be geometrically valid.
  if (bullish && !(stopLoss < entry && entry < target)) return null;
  if (!bullish && !(stopLoss > entry && entry > target)) return null;

  let triggeredOn: string | null = null;

  for (const c of candles) {
    if (!triggeredOn) {
      // Awaiting entry. Bullish triggers when price trades up to entry (high ≥
      // entry); bearish when price trades down to entry (low ≤ entry).
      const triggered = bullish ? c.high >= entry : c.low <= entry;
      if (triggered) {
        triggeredOn = c.date;
        // The same candle can also resolve — evaluate it below.
      } else {
        continue;
      }
    }

    // Live: evaluate stop and target on this candle.
    // Closing-basis SL uses the daily close; touch basis uses the intraday extreme.
    const stopHit = closingBasis
      ? (bullish ? c.close <= stopLoss : c.close >= stopLoss)
      : (bullish ? c.low <= stopLoss : c.high >= stopLoss);
    const targetHit = bullish ? c.high >= target : c.low <= target;

    if (stopHit && targetHit) {
      // Ambiguous single-day range — resolve conservatively to the stop.
      return { status: 'STOP_HIT', triggeredOn, resolvedOn: c.date };
    }
    if (stopHit) return { status: 'STOP_HIT', triggeredOn, resolvedOn: c.date };
    if (targetHit) return { status: 'TARGET_HIT', triggeredOn, resolvedOn: c.date };
  }

  return { status: triggeredOn ? 'ACTIVE' : 'PENDING', triggeredOn, resolvedOn: null };
}

export const CONVICTION_LEVELS = [1, 2, 3, 4, 5] as const;

export function humanise(code: string) {
  return code
    .toLowerCase()
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ------------------------------------------------------------ risk / reward

export interface RiskReward {
  risk: number;
  reward: number;
  ratio: number;
}

/**
 * Risk/reward for a tradeable setup. Returns null whenever the numbers are
 * missing or degenerate — a research-only view has no R:R and we never invent
 * one. Bearish setups invert the arithmetic.
 */
export function computeRiskReward(input: {
  direction: string;
  entry?: number | null;
  stopLoss?: number | null;
  target?: number | null;
}): RiskReward | null {
  const { direction, entry, stopLoss, target } = input;
  if (entry == null || stopLoss == null || target == null) return null;
  if (!Number.isFinite(entry) || !Number.isFinite(stopLoss) || !Number.isFinite(target)) return null;

  let risk: number;
  let reward: number;

  if (direction === 'BULLISH') {
    risk = entry - stopLoss;
    reward = target - entry;
  } else if (direction === 'BEARISH') {
    risk = stopLoss - entry;
    reward = entry - target;
  } else {
    // A neutral view has no directional risk to measure.
    return null;
  }

  if (risk <= 0 || reward <= 0) return null;
  return { risk, reward, ratio: reward / risk };
}

/**
 * Realised R for an outcome, used when the desk marks a view closed without
 * typing an R value. Returns null when it cannot be derived honestly.
 */
export function impliedResultR(
  status: string,
  rr: RiskReward | null,
): number | null {
  if (!rr) return null;
  switch (status) {
    case 'TARGET_HIT':
      return rr.ratio;
    case 'STOP_HIT':
      return -1;
    case 'INVALIDATED':
      return 0;
    default:
      return null;
  }
}

// ---------------------------------------------------------------- consensus

export interface ConsensusCount {
  bullish: number;
  neutral: number;
  bearish: number;
  total: number;
  bullishPct: number;
  neutralPct: number;
  bearishPct: number;
  /** Dominant direction, or null when the desk is genuinely split. */
  leaning: Direction | null;
  /** 0 = perfectly split, 1 = unanimous. */
  agreement: number;
  /** 0 = unanimous, 1 = maximally split. Used for disagreement analytics. */
  disagreement: number;
}

export function computeConsensus(directions: string[]): ConsensusCount {
  const bullish = directions.filter((d) => d === 'BULLISH').length;
  const bearish = directions.filter((d) => d === 'BEARISH').length;
  const neutral = directions.filter((d) => d === 'NEUTRAL').length;
  const total = bullish + bearish + neutral;

  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

  let leaning: Direction | null = null;
  const max = Math.max(bullish, neutral, bearish);
  if (total > 0) {
    const tied = [bullish, neutral, bearish].filter((n) => n === max).length;
    if (tied === 1) leaning = bullish === max ? 'BULLISH' : neutral === max ? 'NEUTRAL' : 'BEARISH';
  }

  // Normalised Shannon entropy over the three buckets: independent of how many
  // analysts exist, which is what lets this work for 3 or 300 people.
  let entropy = 0;
  for (const n of [bullish, neutral, bearish]) {
    if (n === 0) continue;
    const p = n / total;
    entropy -= p * Math.log(p);
  }
  const disagreement = total <= 1 ? 0 : entropy / Math.log(3);

  return {
    bullish,
    neutral,
    bearish,
    total,
    bullishPct: pct(bullish),
    neutralPct: pct(neutral),
    bearishPct: pct(bearish),
    leaning,
    agreement: 1 - disagreement,
    disagreement,
  };
}

// -------------------------------------------------------------- formatting

const CURRENCY_SYMBOL: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
};

export function currencySymbol(currency?: string | null) {
  if (!currency) return '';
  return CURRENCY_SYMBOL[currency] ?? `${currency} `;
}

export function formatPrice(value?: number | null, currency?: string | null) {
  if (value == null || !Number.isFinite(value)) return '—';
  const decimals = Math.abs(value) < 10 ? 4 : 2;
  return `${currencySymbol(currency)}${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNumber(value?: number | null, decimals = 2) {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatR(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}R`;
}

export function formatPct(value?: number | null, decimals = 0) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}
