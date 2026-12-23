import {
  test as base,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { openDb, type Db } from "./db";

type Fixtures = {
  /** Another person: a browser with its own cookies, in the same shop. */
  newVisitor: () => Promise<Page>;
};

/**
 * Errors a visitor would never see on the page: exceptions, failed
 * hydration, requests the content security policy blocked.
 */
function watchConsole(context: BrowserContext): string[] {
  const problems: string[] = [];
  context.on("weberror", (error) => {
    problems.push(String(error.error()));
  });
  context.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(`${message.page()?.url()}: ${message.text()}`);
    }
  });
  return problems;
}

export const test = base.extend<Fixtures, { db: Db }>({
  db: [
    async ({}, provide) => {
      const db = openDb();
      await provide(db);
      await db.close();
    },
    { scope: "worker" },
  ],

  context: async ({ context }, provide) => {
    const problems = watchConsole(context);
    await provide(context);
    expect(problems, "errors in the browser console").toEqual([]);
  },

  newVisitor: async ({ browser }, provide) => {
    const opened: BrowserContext[] = [];
    const problems: string[][] = [];
    await provide(async () => {
      const context = await browser.newContext();
      opened.push(context);
      problems.push(watchConsole(context));
      return context.newPage();
    });
    await Promise.all(opened.map((context) => context.close()));
    expect(problems.flat(), "errors in the browser console").toEqual([]);
  },
});

export { expect };
