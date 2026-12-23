"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { productHref } from "@/components/shop/nav-data";
import { saveProductAction } from "@/lib/actions/admin/products";
import type { AdminProductDTO, Choice } from "@/lib/data/admin/products";
import type { ProductAttributeKey } from "@/lib/domain/enums";

import { useAdminForm } from "../use-admin-form";
import { useImageUpload } from "../use-image-upload";
import { AttributesPanel } from "./attributes-panel";
import {
  blankProduct,
  draftOf,
  errorsByRow,
  newKey,
  payloadOf,
  TABS,
  tabOf,
  type DraftErrors,
  type ProductDraft,
  type TabName,
} from "./draft";
import { ImagesPanel } from "./images-panel";
import { InfoPanel } from "./info-panel";
import { SeoPanel } from "./seo-panel";
import { SpecsPanel } from "./specs-panel";
import { VariantsPanel } from "./variants-panel";

export type ProductEditorProps = {
  /** null: a new product. */
  product: AdminProductDTO | null;
  brands: ReadonlyArray<Choice>;
  categories: ReadonlyArray<Choice>;
  knownAttributes: Readonly<Record<ProductAttributeKey, ReadonlyArray<string>>>;
  /** Address of the shop, for the search result preview. */
  shopUrl: string;
};

export type PanelProps = {
  draft: ProductDraft;
  change: (patch: Partial<ProductDraft>) => void;
  errors: DraftErrors;
};

/**
 * Product form in six tabs (PLAN Phase 8). Everything typed lives in one
 * draft; saving sends it as a whole and takes back what the server stored.
 */
export function ProductEditor({
  product,
  brands,
  categories,
  knownAttributes,
  shopUrl,
}: ProductEditorProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(() =>
    product ? draftOf(product) : blankProduct(),
  );
  const [saved, setSaved] = useState(() => JSON.stringify(payloadOf(draft)));
  const [tab, setTab] = useState<TabName>("info");
  const [errors, setErrors] = useState<DraftErrors>({});
  const [faultyTabs, setFaultyTabs] = useState<ReadonlySet<TabName>>(new Set());

  const payload = JSON.stringify(payloadOf(draft));
  const dirty = payload !== saved;

  const form = useAdminForm(
    saveProductAction,
    (stored) => {
      const next = draftOf(stored);
      setErrors({});
      setFaultyTabs(new Set());
      setDraft(next);
      setSaved(JSON.stringify(payloadOf(next)));
      if (draft.id === null) router.replace(`/admin/products/${stored.id}`);
    },
    ({ fieldErrors = {} }) => {
      const paths = Object.keys(fieldErrors);
      const tabs = new Set(paths.map(tabOf));
      setErrors(errorsByRow(fieldErrors, draft));
      setFaultyTabs(tabs);
      // The first problem in the order of the tabs; focus follows it.
      const first = TABS.find(({ value }) => tabs.has(value));
      if (first && !tabs.has(tab)) setTab(first.value);
    },
  );
  const images = useImageUpload((image) =>
    setDraft((current) => ({
      ...current,
      images: [
        ...current.images,
        { key: newKey(), id: null, url: image.url, alt: "" },
      ],
    })),
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const panel: PanelProps = {
    draft,
    change: (patch) => setDraft((current) => ({ ...current, ...patch })),
    errors,
  };

  return (
    <form {...form.formProps} className="flex min-w-0 flex-col gap-6">
      <input type="hidden" name="payload" value={payload} />
      {form.failure ? (
        <Alert tone="danger" tabIndex={-1} title={form.failure.error}>
          {faultyTabs.size > 0
            ? `Xem lại phần ${TABS.filter(({ value }) => faultyTabs.has(value))
                .map(({ label }) => label)
                .join(", ")}.`
            : null}
        </Alert>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.value === value);
          if (next) setTab(next.value);
        }}
      >
        <TabList aria-label="Các phần của sản phẩm">
          {TABS.map(({ value, label }) => (
            <Tab key={value} value={value}>
              {label}
              {faultyTabs.has(value) ? (
                <span className="size-1.5 bg-danger">
                  <span className="sr-only">có lỗi</span>
                </span>
              ) : null}
            </Tab>
          ))}
        </TabList>
        <TabPanel value="info">
          <InfoPanel {...panel} brands={brands} categories={categories} />
        </TabPanel>
        <TabPanel value="variants">
          <VariantsPanel {...panel} />
        </TabPanel>
        <TabPanel value="images">
          <ImagesPanel {...panel} upload={images} />
        </TabPanel>
        <TabPanel value="attributes">
          <AttributesPanel {...panel} known={knownAttributes} />
        </TabPanel>
        <TabPanel value="specs">
          <SpecsPanel {...panel} />
        </TabPanel>
        <TabPanel value="seo">
          <SeoPanel {...panel} shopUrl={shopUrl} />
        </TabPanel>
      </Tabs>

      {/* Buttons on the left: toasts appear in the bottom right corner. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-ink bg-paper px-4 py-3 lg:mx-0 lg:px-0">
        <Button
          type="submit"
          variant="primary"
          loading={form.pending}
          loadingLabel="Đang lưu"
          disabled={images.busy}
        >
          {draft.id === null ? "Tạo sản phẩm" : "Lưu thay đổi"}
        </Button>
        {product?.status === "active" ? (
          <Link
            href={productHref(product.slug)}
            className={buttonClasses({ variant: "ghost" })}
          >
            Xem ngoài cửa hàng
          </Link>
        ) : null}
        <p className="text-sm text-ink-2" aria-live="polite">
          {images.busy
            ? "Đang tải ảnh lên"
            : dirty
              ? "Có thay đổi chưa lưu"
              : ""}
        </p>
      </div>
    </form>
  );
}
