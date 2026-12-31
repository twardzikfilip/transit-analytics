import { DelayProfileStop, DelayProfileVariant } from '../../core/models/models';

/** How long the parts of the route on the map are: the measured segments (50 m), or from stop to stop. */
export type ProfileStep = 'segment' | 'leg';

/**
 * A segment with fewer runs, or with less than this share of the runs the route's segments usually have, isn't coloured
 * nor added to a leg: the few buses seen at a route's very ends were mostly standing there.
 */
export const MIN_PROFILE_RUNS = 10;
const MIN_SHARE = 0.1;

/** A mean change in delay of this many seconds has the scale's full colour. */
export const FULL_SECONDS: Record<ProfileStep, number> = { segment: 10, leg: 45 };

/**
 * A leg ends this many segments on from the one its stop is in: buses also halt just past a stop, and the feed's delay
 * lags a report behind. Measured: legs cut here agree best with Delay generation's.
 */
const PAST_STOP = 2;

/** A part of a variant's route with the mean change in delay of the buses on it. */
export interface ProfilePart {
  points: [number, number][];
  /** Positive: buses fall behind here; null when nobody was measured on it. */
  seconds: number | null;
  runs: number;
  /** Measured too seldom to tell. */
  few: boolean;
  /** The stops around it; `to` is null for a segment with a stop in it (`from`). */
  from: string;
  to: string | null;
  /** How many segments past `from` it starts, when it is one of several between two stops; else null. */
  past: number | null;
}

/** The parts of a variant's route in a part of the day (its index in the profile's bands). */
export function profileParts(
  variant: DelayProfileVariant,
  band: number,
  step: ProfileStep,
): ProfilePart[] {
  const least = Math.max(MIN_PROFILE_RUNS, MIN_SHARE * median(variant.runs[band]));
  return step === 'segment' ? segments(variant, band, least) : legs(variant, band, least);
}

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

function segments(v: DelayProfileVariant, band: number, least: number): ProfilePart[] {
  return v.segments.map((points, i) => {
    const at = v.stops.find((s) => s.segment === i);
    const before = v.stops.filter((s) => s.segment < i).at(-1);
    const after = v.stops.find((s) => s.segment > i);
    return {
      points,
      seconds: v.gain[band][i],
      runs: v.runs[band][i],
      few: v.runs[band][i] < least,
      from: at?.name ?? before?.name ?? v.firstStop ?? '',
      to: at ? null : (after?.name ?? v.lastStop ?? ''),
      past: at ? null : i - (before?.segment ?? 0),
    };
  });
}

/**
 * From just past one stop to just past the next: the drive and the halt at its end, as Delay generation counts it. A
 * leg's change is its segments' means added up. Stops within one segment make no leg of their own.
 */
function legs(v: DelayProfileVariant, band: number, least: number): ProfilePart[] {
  const parts: ProfilePart[] = [];
  let from: DelayProfileStop | undefined = v.stops[0];
  let start = 0;
  v.stops.slice(1).forEach((to, i, rest) => {
    const end = i === rest.length - 1 ? v.segments.length : to.segment + PAST_STOP;
    if (end <= start || (i < rest.length - 1 && to.segment <= from!.segment)) return;
    const gains = v.gain[band]
      .slice(start, end)
      .filter((g, k): g is number => g !== null && v.runs[band][start + k] >= least);
    const runs = median(v.runs[band].slice(start, end));
    parts.push({
      points: v.segments.slice(start, end).flatMap((p, k) => (k ? p.slice(1) : p)),
      seconds: gains.length ? gains.reduce((a, b) => a + b, 0) : null,
      runs,
      few: runs < least,
      from: from!.name,
      to: to.name,
      past: null,
    });
    from = to;
    start = end;
  });
  return parts;
}

/** The parts where buses fall behind the most, the worst first. */
export function worstParts(parts: ProfilePart[], count: number): ProfilePart[] {
  return parts
    .filter((p) => !p.few && (p.seconds ?? 0) > 0)
    .sort((a, b) => b.seconds! - a.seconds!)
    .slice(0, count);
}
