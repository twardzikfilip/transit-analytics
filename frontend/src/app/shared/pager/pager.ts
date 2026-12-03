import { Component, Injectable, computed, effect, inject, input, output } from '@angular/core';
import { MatPaginator, MatPaginatorIntl, PageEvent } from '@angular/material/paginator';
import { PageMeta } from '../../core/models/models';
import { activeLang, t, tn } from '../../core/i18n/t';
import { formatLocalNumber } from '../i18n/locale-pipes';

/** Number of the `i`-th row of a page, counted across pages (row 1 of page 2 of 50 is 51). */
export function rowNumber(page: PageMeta | null | undefined, i: number): number {
  return (page ? page.number * page.size : 0) + i + 1;
}

/** The paginator's texts in the language shown; the range reads "Page 2 of 31 · 1,083 stops". */
@Injectable()
export class PagerIntl extends MatPaginatorIntl {
  noun = 'pager.rows';

  override getRangeLabel = (page: number, size: number, length: number): string => {
    const pages = Math.max(1, Math.ceil(length / Math.max(1, size)));
    const count = tn(this.noun, length);
    return pages > 1
      ? `${t('pager.pageOf', { page: formatLocalNumber(page + 1), pages: formatLocalNumber(pages) })} ${count}`
      : count;
  };

  /** Re-reads the labels (after a change of language or noun) and tells the paginator. */
  refresh(): void {
    this.firstPageLabel = t('pager.first');
    this.lastPageLabel = t('pager.last');
    this.previousPageLabel = t('pager.previous');
    this.nextPageLabel = t('pager.next');
    this.changes.next();
  }
}

/** "Page 2 of 31 · 1,083 stops" with first/previous/next/last buttons (Material's paginator), for server pages. */
@Component({
  selector: 'app-pager',
  imports: [MatPaginator],
  providers: [{ provide: MatPaginatorIntl, useClass: PagerIntl }],
  template: `
    @if (page(); as p) {
      <mat-paginator
        [class.single]="p.totalPages <= 1"
        [length]="p.totalElements"
        [pageIndex]="p.number"
        [pageSize]="p.size"
        [hidePageSize]="true"
        [showFirstLastButtons]="true"
        (page)="onPage($event)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 0.25rem 0;
    }
    mat-paginator {
      background: transparent;
    }
    /* One page: only the count. */
    mat-paginator.single ::ng-deep .mat-mdc-paginator-navigation-first,
    mat-paginator.single ::ng-deep .mat-mdc-paginator-navigation-previous,
    mat-paginator.single ::ng-deep .mat-mdc-paginator-navigation-next,
    mat-paginator.single ::ng-deep .mat-mdc-paginator-navigation-last {
      display: none;
    }
  `,
})
export class Pager {
  private readonly intl = inject(MatPaginatorIntl) as PagerIntl;
  readonly page = input<PageMeta | null>(null);
  /** What is being counted: a plural translation key, e.g. 'pager.stops'. */
  readonly noun = input('pager.rows');
  /** Zero-based page index. */
  readonly pageChange = output<number>();

  private readonly labels = computed(() => ({ noun: this.noun(), lang: activeLang() }));

  constructor() {
    effect(() => {
      this.intl.noun = this.labels().noun;
      this.intl.refresh();
    });
  }

  protected onPage(event: PageEvent): void {
    this.pageChange.emit(event.pageIndex);
  }
}
