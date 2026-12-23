import { vi } from "vitest";

/**
 * Stand-ins for the request-bound Next.js APIs (`next/headers`,
 * `next/navigation`, `next/cache`) so Server Actions and the DAL can run in
 * Vitest against the real test database. Each "browser" has its own cookie
 * jar, which is how a test plays two devices of the same user.
 *
 * Usage in a test file (vi.mock is hoisted, so import inside the factory):
 *   vi.mock("next/headers", async () => (await import("./helpers/next-request")).nextHeadersMock);
 */

export type StoredCookie = {
  name: string;
  value: string;
  options: Record<string, unknown>;
};

type Browser = { jar: Map<string, StoredCookie>; headers: Headers };

const DEFAULT_HEADERS = {
  "x-forwarded-for": "203.0.113.10",
  "user-agent": "vitest",
};

const browsers = new Map<string, Browser>();
let current = "default";

function browser(): Browser {
  let found = browsers.get(current);
  if (!found) {
    found = { jar: new Map(), headers: new Headers(DEFAULT_HEADERS) };
    browsers.set(current, found);
  }
  return found;
}

/** Switch to (or create) a named browser; later calls act from it. */
export function switchBrowser(
  name: string,
  headers: Record<string, string> = {},
): void {
  current = name;
  const target = browser();
  for (const [key, value] of Object.entries(headers))
    target.headers.set(key, value);
}

/** Forget every browser and go back to "default". */
export function resetBrowsers(): void {
  browsers.clear();
  current = "default";
}

export function cookieJar(): Map<string, StoredCookie> {
  return browser().jar;
}

const cookieStore = {
  get(name: string) {
    const cookie = browser().jar.get(name);
    return cookie ? { name, value: cookie.value } : undefined;
  },
  getAll() {
    return [...browser().jar.values()].map(({ name, value }) => ({
      name,
      value,
    }));
  },
  has(name: string) {
    return browser().jar.has(name);
  },
  set(name: string, value: string, options: Record<string, unknown> = {}) {
    browser().jar.set(name, { name, value, options });
  },
  delete(name: string) {
    browser().jar.delete(name);
  },
};

export const nextHeadersMock = {
  cookies: async () => cookieStore,
  headers: async () => browser().headers,
};

/** What `redirect()` throws in tests. */
export class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect(${url})`);
    this.name = "RedirectSignal";
  }
}

/** What `notFound()` throws in tests (a 404 page in the app). */
export class NotFoundSignal extends Error {
  constructor() {
    super("notFound()");
    this.name = "NotFoundSignal";
  }
}

export const nextNavigationMock = {
  redirect: (url: string): never => {
    throw new RedirectSignal(url);
  },
  notFound: (): never => {
    throw new NotFoundSignal();
  },
};

export const nextCacheMock = {
  io: vi.fn(async () => {}),
  refresh: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  // Cached functions run as plain functions in tests.
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
};

const afterTasks: Array<() => unknown> = [];

/** `after()` keeps its work here; `runAfterTasks` plays "response sent". */
export const nextServerMock = {
  after: vi.fn((task: () => unknown) => {
    afterTasks.push(task);
  }),
  connection: vi.fn(async () => {}),
};

export async function runAfterTasks(): Promise<void> {
  for (const task of afterTasks.splice(0)) await task();
}

/** Awaits an action that should end in `redirect()`, returns the target. */
export async function redirectOf(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    if (error instanceof RedirectSignal) return error.url;
    throw error;
  }
  throw new Error("expected a redirect, but the call returned normally");
}

export function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}
