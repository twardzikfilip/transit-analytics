import { LivePosition, RouteRef, RouteSubtype } from '../../../core/models/models';

/** The city operator (Białystok's BKM), listed first. */
export const CITY_AGENCY = 'BKM';

/** The delay filter's choices, in minutes late. */
export const DELAY_OPTIONS = [1, 2, 5, 10] as const;

/** Reads the delay filter from the URL; null (all vehicles) when unset or not one of the choices. */
export function parseMinDelay(value: string | null): number | null {
  const minutes = Number(value);
  return value && (DELAY_OPTIONS as readonly number[]).includes(minutes) ? minutes : null;
}

/**
 * Vehicles running more than `minMinutes` late. With no filter, all vehicles; with a filter, vehicles whose delay
 * is unknown are left out.
 */
export function delayedOver(positions: LivePosition[], minMinutes: number | null): LivePosition[] {
  if (minMinutes === null) return positions;
  const threshold = minMinutes * 60;
  return positions.filter((p) => p.delaySeconds !== null && p.delaySeconds > threshold);
}

/** Vehicles of the chosen operators; none chosen = all. */
export function ofAgencies(positions: LivePosition[], agencies: string[]): LivePosition[] {
  return agencies.length
    ? positions.filter((p) => !!p.agency && agencies.includes(p.agency))
    : positions;
}

/** Vehicles on the chosen lines; none chosen = all. */
export function ofRoutes(positions: LivePosition[], routes: string[]): LivePosition[] {
  return routes.length
    ? positions.filter((p) => !!p.routeName && routes.includes(p.routeName))
    : positions;
}

/** One bus picked in the search: by its number, or by its brigade (a brigade runs one bus at a time). */
export type LiveTarget = { kind: 'vehicle' | 'brigade'; id: string };

/** The picked bus; null = all. */
export function ofTarget(positions: LivePosition[], target: LiveTarget | null): LivePosition[] {
  if (!target) return positions;
  return positions.filter((p) =>
    target.kind === 'vehicle' ? p.vehicleNumber === target.id : p.brigade === target.id,
  );
}

/**
 * Operators to choose from: every one ever recorded, those on the map now and the chosen ones (so a choice stays in
 * the list), the city's first.
 */
export function agencyOptions(
  recorded: string[],
  positions: LivePosition[],
  selected: string[] = [],
): string[] {
  const names = new Set([...recorded, ...selected]);
  positions.forEach((p) => p.agency && names.add(p.agency));
  return [...names].sort(
    (a, b) => Number(b === CITY_AGENCY) - Number(a === CITY_AGENCY) || a.localeCompare(b),
  );
}

/** The line filter's groups, in this order; night lines are urban, after the day ones. */
export type LineGroupKey = 'urban' | 'suburban' | 'regional';
export const LINE_GROUPS: LineGroupKey[] = ['urban', 'suburban', 'regional'];
const GROUP_OF: Record<RouteSubtype, LineGroupKey> = {
  urban: 'urban',
  night_urban: 'urban',
  suburban: 'suburban',
  regional: 'regional',
};

export interface LineGroup {
  key: LineGroupKey;
  routes: string[];
}

/** Line numbers in natural order: 2, 10, 100, N1. */
const naturally = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/**
 * Lines to choose from, grouped by kind: every bus line of the chosen operators (all operators when none is chosen),
 * plus lines on the map now that the list lacks. Lines only seen on the live feed have no known operator: they are
 * offered when no operator is chosen. Trains (no live-feed operator) are never offered.
 */
export function lineGroups(
  routes: RouteRef[],
  positions: LivePosition[],
  agencies: string[],
): LineGroup[] {
  const ofChosen = (agency: string | null) =>
    !agencies.length || (!!agency && agencies.includes(agency));
  const kinds = new Map<string, RouteSubtype>();
  for (const r of routes) {
    const offered = r.agency ? ofChosen(r.agency) : r.id === null && !agencies.length;
    if (offered && !kinds.has(r.name)) kinds.set(r.name, r.subtype);
  }
  for (const p of positions) {
    if (p.routeName && p.subtype && !kinds.has(p.routeName) && ofChosen(p.agency))
      kinds.set(p.routeName, p.subtype);
  }
  const night = (name: string) => Number(kinds.get(name) === 'night_urban');
  return LINE_GROUPS.map((key) => ({
    key,
    routes: [...kinds.keys()]
      .filter((name) => GROUP_OF[kinds.get(name)!] === key)
      .sort((a, b) => night(a) - night(b) || naturally(a, b)),
  })).filter((g) => g.routes.length);
}

/** Operators' names as riders know them; a code not listed shows as it is. */
const AGENCY_NAMES: Record<string, string> = {
  BKM: 'BKM',
  WSCHODEXPRESS: 'Wschód Express',
  TUROSN: 'Turośń Kościelna',
};

export function agencyName(code: string): string {
  return AGENCY_NAMES[code] ?? code;
}
