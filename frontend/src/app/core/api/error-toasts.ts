import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EnvironmentProviders,
  Injectable,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import {
  MAT_SNACK_BAR_DATA,
  MatSnackBar,
  MatSnackBarRef,
  MatSnackBarLabel,
  MatSnackBarActions,
} from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { t } from '../i18n/t';

/** What a toast says: the kind of failure, and the backend's explanation. */
export interface ToastMessage {
  title: string;
  message: string;
}

/** How long a toast stays up; another error with the same text restarts it. */
export const TOAST_MS = 8000;

/** A toast (Material's snack bar): the kind of failure in bold, the explanation as plain text, and a close button. */
@Component({
  selector: 'app-error-toast',
  imports: [MatSnackBarLabel, MatSnackBarActions, MatIconButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div matSnackBarLabel class="toast" role="alert">
      <strong class="toast-title">{{ data.title }}</strong>
      <span class="toast-message">{{ data.message }}</span>
    </div>
    <div matSnackBarActions>
      <button
        matIconButton
        type="button"
        class="close"
        [attr.aria-label]="t('errors.close')"
        (click)="ref.dismiss()"
      >
        ×
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-start;
    }
    .toast {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      font-size: 0.9rem;
    }
    .toast-title {
      font-weight: 600;
    }
    .close {
      color: #fff;
      font-size: 1.3rem;
    }
  `,
})
export class ErrorToast {
  protected readonly t = t;
  protected readonly data = inject<ToastMessage>(MAT_SNACK_BAR_DATA);
  protected readonly ref = inject(MatSnackBarRef);
}

/**
 * How the backend's errors reach the user: as a toast in the corner, never as text on a page. A snack bar shows one
 * at a time, so further errors wait their turn; one with the same text as the shown or a waiting toast is not added
 * again (a map that polls every few seconds), and only restarts the shown one's timer.
 */
@Injectable({ providedIn: 'root' })
export class ErrorToasts {
  private readonly snackBar = inject(MatSnackBar);
  private shown: { toast: ToastMessage; ref: MatSnackBarRef<ErrorToast>; timer: number } | null =
    null;
  private readonly waiting: ToastMessage[] = [];
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.shown?.timer);
    });
  }

  show(toast: ToastMessage): void {
    if (this.shown && same(this.shown.toast, toast)) {
      this.restartTimer();
      return;
    }
    if (this.waiting.some((w) => same(w, toast))) return;
    this.waiting.push(toast);
    if (!this.shown) this.next();
  }

  private next(): void {
    const toast = this.waiting.shift();
    if (!toast || this.destroyed) return;
    const ref = this.snackBar.openFromComponent(ErrorToast, {
      data: toast,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
      panelClass: 'error-toast',
      politeness: 'assertive',
    });
    this.shown = { toast, ref, timer: 0 };
    this.restartTimer();
    ref.afterDismissed().subscribe(() => {
      clearTimeout(this.shown?.timer);
      this.shown = null;
      this.next();
    });
  }

  private restartTimer(): void {
    const shown = this.shown;
    if (!shown) return;
    clearTimeout(shown.timer);
    shown.timer = setTimeout(() => shown.ref.dismiss(), TOAST_MS) as unknown as number;
  }
}

function same(a: ToastMessage, b: ToastMessage): boolean {
  return a.title === b.title && a.message === b.message;
}

/** Kept for the app's configuration: the toasts need nothing set up beyond Material's snack bar. */
export function provideErrorToasts(): EnvironmentProviders {
  return makeEnvironmentProviders([]);
}

/** Shows a toast for every API error answer (4xx, 5xx, or no server at all), then passes the error on. */
export const errorToastInterceptor: HttpInterceptorFn = (req, next) => {
  const toasts = inject(ErrorToasts);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 400)) {
        toasts.show(errorToast(error, req.url));
      }
      return throwError(() => error);
    }),
  );
};

/** The toast for an error answer: what kind of failure as the title, the backend's explanation as the text. */
export function errorToast(
  error: HttpErrorResponse,
  url: string,
): { title: string; message: string } {
  if (error.status === 0) {
    return { title: t('errors.noConnection'), message: t('errors.unreachable') };
  }
  if (error.status === 401 && url.endsWith('/api/auth/login')) {
    return { title: t('errors.notSignedIn'), message: t('errors.badLogin') };
  }
  const kind =
    error.status === 401
      ? 'signedOut'
      : error.status === 403
        ? 'notAllowed'
        : error.status === 404
          ? 'notFound'
          : error.status < 500
            ? 'refused'
            : 'serverError';
  return { title: t(`errors.${kind}`, { status: error.status }), message: backendMessage(error) };
}

/** The backend's own explanation (problem details: `detail`, else `message` or `error`), else the HTTP status text. */
function backendMessage(error: HttpErrorResponse): string {
  const body = error.error as unknown;
  // A plain-text body; not an HTML error page (e.g. from a proxy), which would read as markup.
  if (typeof body === 'string' && body.trim() && !body.trim().startsWith('<')) return body.trim();
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    for (const key of ['detail', 'message', 'error', 'title']) {
      if (typeof b[key] === 'string' && (b[key] as string).trim()) return (b[key] as string).trim();
    }
  }
  return error.statusText && error.statusText !== 'OK' ? error.statusText : `HTTP ${error.status}`;
}
