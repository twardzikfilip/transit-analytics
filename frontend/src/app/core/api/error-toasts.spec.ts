import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  ErrorToasts,
  TOAST_MS,
  errorToast,
  errorToastInterceptor,
  provideErrorToasts,
} from './error-toasts';

describe('errorToastInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let toasts: ErrorToasts;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorToastInterceptor])),
        provideHttpClientTesting(),
        provideErrorToasts(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ErrorToasts);
    vi.spyOn(toasts, 'show');
  });

  afterEach(() => {
    backend.verify();
    TestBed.inject(MatSnackBar).dismiss();
    vi.useRealTimers();
  });

  /** Sends a GET, answers it as given, and returns what reached the caller. */
  function answer(
    status: number,
    body: string | object | null,
    statusText = 'Error',
  ): { error?: HttpErrorResponse } {
    const got: { error?: HttpErrorResponse } = {};
    http.get('/api/fleet').subscribe({ error: (e: HttpErrorResponse) => (got.error = e) });
    backend.expectOne('/api/fleet').flush(body, { status, statusText });
    // Toasts are views of the application: render them.
    TestBed.inject(ApplicationRef).tick();
    return got;
  }

  it("toasts a 4xx answer with the backend's message, and still passes the error on", () => {
    const got = answer(404, { detail: 'No line 999' }, 'Not Found');
    expect(toasts.show).toHaveBeenCalledWith({ title: 'Not found (404)', message: 'No line 999' });
    expect(got.error?.status).toBe(404);
  });

  it("toasts a 5xx answer with the backend's message", () => {
    answer(500, { detail: 'Database unavailable' }, 'Internal Server Error');
    expect(toasts.show).toHaveBeenCalledWith({
      title: 'Server error (500)',
      message: 'Database unavailable',
    });
    answer(503, null, 'Service Unavailable');
    expect(toasts.show).toHaveBeenLastCalledWith({
      title: 'Server error (503)',
      message: 'Service Unavailable',
    });
  });

  it('shows the toast in the page, as text', () => {
    answer(400, { detail: '<b>from</b> must be before to' }, 'Bad Request');
    expect(toasts.show).toHaveBeenCalledTimes(1);
    const toast = document.querySelector('.error-toast app-error-toast');
    expect(toast?.textContent).toContain('Request refused (400)');
    // Not read as HTML: the tags show as they are.
    expect(toast?.textContent).toContain('<b>from</b> must be before to');
    expect(toast?.querySelector('b')).toBeNull();
  });

  /** Renders, and lets a closing toast finish (after the next render, in a microtask). */
  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      TestBed.inject(ApplicationRef).tick();
      for (let j = 0; j < 5; j++) await Promise.resolve();
    }
  }

  it('shows the same error once while its toast is up (a polling map), others one after another', async () => {
    vi.useFakeTimers();
    vi.mocked(toasts.show).mockRestore();
    const shown = () => [...document.querySelectorAll('app-error-toast .toast-title')];
    for (let i = 0; i < 3; i++) answer(502, { detail: 'Live feed down' }, 'Bad Gateway');
    answer(500, { detail: 'Database unavailable' }, 'Internal Server Error');
    expect(shown().map((e) => e.textContent)).toEqual(['Server error (502)']);

    // The same error again restarts its timer: still up after the first one would have ended.
    vi.advanceTimersByTime(TOAST_MS - 1000);
    answer(502, { detail: 'Live feed down' }, 'Bad Gateway');
    vi.advanceTimersByTime(2000);
    await settle();
    expect(shown().map((e) => e.textContent)).toEqual(['Server error (502)']);

    // Then the next one, in its turn.
    vi.advanceTimersByTime(TOAST_MS);
    await settle();
    expect(shown().map((e) => e.textContent)).toEqual(['Server error (500)']);
  });

  it('closes a toast with its button', async () => {
    answer(404, { detail: 'No line 999' }, 'Not Found');
    (document.querySelector('app-error-toast button.close') as HTMLButtonElement).click();
    await settle();
    expect(document.querySelector('app-error-toast')).toBeNull();
  });

  it('leaves successful answers alone', () => {
    http.get('/api/fleet').subscribe();
    backend.expectOne('/api/fleet').flush({ ok: true });
    expect(toasts.show).not.toHaveBeenCalled();
  });

  it('words the other cases', () => {
    const err = (status: number, error: unknown = null, statusText = 'Error') =>
      new HttpErrorResponse({ status, error, statusText });
    expect(errorToast(err(0), '/api/fleet').title).toBe('No connection');
    expect(errorToast(err(401), '/api/auth/login')).toEqual({
      title: 'Not signed in',
      message: 'Invalid username or password.',
    });
    expect(errorToast(err(401), '/api/fleet').title).toBe('Signed out (401)');
    expect(errorToast(err(403, { message: 'Admins only' }), '/api/x')).toEqual({
      title: 'Not allowed (403)',
      message: 'Admins only',
    });
    expect(errorToast(err(422, 'Plain text reason'), '/api/x').message).toBe('Plain text reason');
    // A proxy's HTML error page isn't shown as such.
    expect(errorToast(err(502, '<html>Bad gateway</html>', 'Bad Gateway'), '/api/x').message).toBe(
      'Bad Gateway',
    );
  });
});
