import { t } from '../../core/i18n/t';
import { DayPart } from '../../core/models/models';

/** A part of the day's name, in the language shown (the backend's when it isn't known here). */
export function dayPartLabel(part: DayPart): string {
  const key = `delayGen.bands.${part.key}`;
  const text = t(key);
  return text === key ? part.label : text;
}
