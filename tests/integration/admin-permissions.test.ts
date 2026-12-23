import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { Suspense, isValidElement, type ReactNode } from "react";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb } from "@/lib/db/client";

import { ACCOUNTS, lastAuditId, signInAs } from "./helpers/admin";
import {
  NotFoundSignal,
  RedirectSignal,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { resetShop } from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);

/**
 * PLAN 7.4, 7.5: every admin action, page and route checks the role itself.
 * The lists below say who may use what. Anything new under these folders
 * makes this file fail until it is listed, and then until it checks.
 */

type Access = "staff" | "admin";

const ACTIONS: Record<string, Access> = {
  "feedback.answerQuestionAction": "staff",
  "feedback.replyReviewAction": "staff",
  "feedback.setQuestionStatusAction": "staff",
  "feedback.setReviewStatusAction": "staff",
  "inventory.adjustStockAction": "staff",
  "marketing.deleteBannerAction": "admin",
  "marketing.deleteCouponAction": "admin",
  "marketing.deleteFlashSaleAction": "admin",
  "marketing.removeFlashItemAction": "admin",
  "marketing.saveBannerAction": "admin",
  "marketing.saveCouponAction": "admin",
  "marketing.saveFlashItemAction": "admin",
  "marketing.saveFlashSaleAction": "admin",
  "marketing.switchFlashSaleAction": "admin",
  "orders.changeTrackingAction": "staff",
  "orders.markRefundedAction": "staff",
  "orders.moveOrderAction": "staff",
  "orders.moveReturnAction": "staff",
  "products.confirmImportAction": "admin",
  "products.deleteProductAction": "admin",
  "products.previewImportAction": "admin",
  "products.saveProductAction": "admin",
  "products.setProductStatusAction": "admin",
  "taxonomy.deleteBrandAction": "admin",
  "taxonomy.deleteCategoryAction": "admin",
  "taxonomy.saveBrandAction": "admin",
  "taxonomy.saveCategoryAction": "admin",
  "uploads.uploadImageAction": "admin",
  "users.adjustPointsAction": "admin",
  "users.changeRoleAction": "admin",
  "users.lockUserAction": "admin",
  "users.unlockUserAction": "admin",
};

const ROUTES: Record<string, Access> = {
  "GET export/orders": "admin",
  "GET import/sample": "admin",
};

const PAGES: Record<string, Access> = {
  "/": "staff",
  "/audit-log": "admin",
  "/banners": "admin",
  "/brands": "admin",
  "/categories": "admin",
  "/coupons": "admin",
  "/flash-sales": "admin",
  "/flash-sales/[id]": "admin",
  "/inventory": "staff",
  "/orders": "staff",
  "/orders/[code]": "staff",
  "/products": "admin",
  "/products/[id]": "admin",
  "/products/import": "admin",
  "/products/new": "admin",
  "/questions": "staff",
  "/returns": "staff",
  "/returns/[code]": "staff",
  "/reviews": "staff",
  "/users": "admin",
};

type Loaded = Record<string, unknown>;

const load = (file: string): Promise<Loaded> => import(path.resolve(file));
const files = (pattern: string) => globSync(pattern).sort();

const VISITORS = ["anonymous", "customer", "staff", "admin"] as const;
type Visitor = (typeof VISITORS)[number];

const mayUse = (visitor: Visitor, access: Access) =>
  visitor === "admin" || visitor === access;

const visitAs = (visitor: Visitor) =>
  switchBrowser(visitor === "anonymous" ? "anonymous" : ACCOUNTS[visitor]);

/** Runs `run` as every kind of visitor and checks who gets through. */
async function expectAccess(
  what: string,
  access: Access,
  run: () => Promise<unknown>,
) {
  for (const visitor of VISITORS) {
    visitAs(visitor);
    const outcome = await run().then(
      () => "allowed",
      (error: unknown) => {
        if (error instanceof RedirectSignal) return `redirect ${error.url}`;
        if (error instanceof NotFoundSignal) return "not found";
        throw error;
      },
    );
    const wanted = mayUse(visitor, access)
      ? "allowed"
      : visitor === "anonymous"
        ? expect.stringContaining("redirect /login?next=")
        : "not found";
    expect({ what, visitor, outcome }).toEqual({
      what,
      visitor,
      outcome: wanted,
    });
  }
}

beforeAll(async () => {
  await resetShop();
  resetBrowsers();
  for (const email of Object.values(ACCOUNTS)) await signInAs(email);
});

afterAll(closeDb);

describe("server actions", () => {
  it("are all listed here", async () => {
    const found: string[] = [];
    for (const file of files("src/lib/actions/admin/*.ts")) {
      expect(readFileSync(file, "utf8"), file).toMatch(/^"use server";/);
      const loaded = await load(file);
      for (const [name, value] of Object.entries(loaded)) {
        if (typeof value === "function") {
          found.push(`${path.basename(file, ".ts")}.${name}`);
        }
      }
    }
    expect(found.sort()).toEqual(Object.keys(ACTIONS).sort());
  });

  it("live in no other admin folder, where nothing would check them", () => {
    const strays = files("src/{app,components,lib}/**/*.{ts,tsx}").filter(
      (file) =>
        /admin/.test(file) &&
        !file.startsWith("src/lib/actions/admin/") &&
        /^\s*["']use server["']/m.test(readFileSync(file, "utf8")),
    );
    expect(strays).toEqual([]);
  });

  it("let nobody through without the role, and change nothing", async () => {
    const lastEntry = await lastAuditId();
    for (const [name, access] of Object.entries(ACTIONS)) {
      const [file, action] = name.split(".") as [string, string];
      const run = (await load(`src/lib/actions/admin/${file}.ts`))[action] as (
        previous: null,
        data: FormData,
      ) => Promise<{ ok: boolean }>;
      // An empty form: whoever has the role is told what is missing.
      await expectAccess(name, access, async () => {
        expect(await run(null, new FormData()), name).toMatchObject({
          ok: false,
        });
      });
    }
    expect(await lastAuditId()).toBe(lastEntry);
  });
});

describe("route handlers", () => {
  const folder = "src/app/api/admin";
  const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

  it("are all listed here", async () => {
    const found: string[] = [];
    for (const file of files(`${folder}/**/route.ts`)) {
      const route = path.dirname(path.relative(folder, file));
      const loaded = await load(file);
      found.push(
        ...METHODS.filter((method) => method in loaded).map(
          (method) => `${method} ${route}`,
        ),
      );
    }
    expect(found.sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it("answer only to the role", async () => {
    for (const [name, access] of Object.entries(ROUTES)) {
      const [method, route] = name.split(" ") as [string, string];
      const run = (await load(`${folder}/${route}/route.ts`))[method] as (
        request: NextRequest,
      ) => Promise<Response>;
      await expectAccess(name, access, async () => {
        const response = await run(
          new NextRequest(`http://localhost:3000/api/admin/${route}`),
        );
        expect(response.status).toBe(200);
        await response.text();
      });
    }
  });
});

describe("pages", () => {
  const folder = "src/app/admin";

  /** Async components of a page: the ones that read data. */
  function asyncParts(node: ReactNode): Array<() => Promise<unknown>> {
    if (Array.isArray(node)) return node.flatMap(asyncParts);
    if (!isValidElement<{ children?: ReactNode }>(node)) return [];
    const { type, props } = node;
    if (typeof type === "function" && type.constructor.name === "AsyncFunction")
      return [() => (type as (props: unknown) => Promise<unknown>)(props)];
    if (type !== Suspense && typeof type === "function") return [];
    return asyncParts(props.children);
  }

  it("are all listed here", () => {
    const found = files(`${folder}/**/page.tsx`).map(
      (file) => `/${path.dirname(path.relative(folder, file))}`,
    );
    expect(found.map((route) => (route === "/." ? "/" : route)).sort()).toEqual(
      Object.keys(PAGES).sort(),
    );
  });

  it("check the role before they read anything", async () => {
    const [order] = await query<{ code: string }>(
      "SELECT code FROM orders ORDER BY id LIMIT 1",
    );
    const [request] = await query<{ code: string }>(
      "SELECT code FROM return_requests ORDER BY id LIMIT 1",
    );
    const params: Record<string, Record<string, string>> = {
      "/orders/[code]": { code: order?.code ?? "" },
      "/returns/[code]": { code: request?.code ?? "" },
      "/products/[id]": {
        id: String(await scalar("SELECT MIN(id) FROM products")),
      },
      "/flash-sales/[id]": {
        id: String(await scalar("SELECT MIN(id) FROM flash_sales")),
      },
    };
    for (const [route, access] of Object.entries(PAGES)) {
      const page = (await load(path.join(folder, route, "page.tsx")))
        .default as (props: unknown) => ReactNode | Promise<ReactNode>;
      await expectAccess(route, access, async () => {
        const parts = asyncParts(
          await page({
            params: Promise.resolve(params[route] ?? {}),
            searchParams: Promise.resolve({}),
          }),
        );
        expect(parts.length, `${route} reads data in no async part`).not.toBe(
          0,
        );
        // Every part on its own: they stream independently.
        const outcomes = await Promise.allSettled(parts.map((part) => part()));
        const refused = outcomes.filter(
          (outcome) => outcome.status === "rejected",
        );
        if (refused.length === 0) return;
        expect(refused.length, `${route} shows a part`).toBe(parts.length);
        throw refused[0]?.reason;
      });
    }
  });
});
