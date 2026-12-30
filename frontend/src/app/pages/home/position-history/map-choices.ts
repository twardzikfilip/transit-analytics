import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Store } from '@ngrx/store';
import { t } from '../../../core/i18n/t';
import { localTime } from '../../../shared/format/time';
import { positionHistoryFeature } from '../../../store/position-history/position-history.reducer';

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** The live map's lines and operators (mapRoute, mapAgency in the URL; empty for all), and what they cover today. */
export interface MapChoices {
  routes: Signal<string[]>;
  agencies: Signal<string[]>;
  /** "today from 03:20 · lines 2, 10 · BKM", or with all lines and operators; empty until today is known. */
  coverage: Signal<string>;
  /** A text for the chosen lines, from its key for none (all lines), one ({{route}}) and several ({{routes}}). */
  linesText: (all: string, one: string, several: string) => string;
}

/** Reads the choices; call in a component's injection context. */
export function injectMapChoices(): MapChoices {
  const params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  const today = inject(Store).selectSignal(positionHistoryFeature.selectToday);
  const routes = computed(() => params().getAll('mapRoute'), { equal: sameList });
  const agencies = computed(() => params().getAll('mapAgency'), { equal: sameList });
  const linesText = (all: string, one: string, several: string) => {
    const chosen = routes();
    if (!chosen.length) return t(all);
    return chosen.length === 1
      ? t(one, { route: chosen[0] })
      : t(several, { routes: chosen.join(', ') });
  };
  const coverage = computed(() => {
    const day = today();
    if (!day) return '';
    return t('history.coverage', {
      // In Białystok's time, wherever the page is opened (the timetable's times are the city's).
      window: t('history.todayLower', { time: localTime(day.from) }),
      routes: linesText('history.allLinesLower', 'history.lineLower', 'history.linesLower'),
      operators: agencies().length ? agencies().join(', ') : t('history.allOperatorsLower'),
    });
  });
  return { routes, agencies, coverage, linesText };
}
