import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { ProductEditor } from "@/components/admin/product-editor/product-editor";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  attributeValues,
  brandChoices,
  categoryChoices,
} from "@/lib/data/admin/products";
import { getEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Thêm sản phẩm",
};

export default function NewProductPage() {
  return (
    <Suspense fallback={<AdminSkeleton shape="form" />}>
      <NewProduct />
    </Suspense>
  );
}

async function NewProduct() {
  await requireRole(ADMIN_ONLY, "/admin/products/new");
  const [brands, categories, knownAttributes] = await Promise.all([
    brandChoices(),
    categoryChoices(),
    attributeValues(),
  ]);
  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Sản phẩm", href: "/admin/products" }]}
        title="Thêm sản phẩm"
      />
      <ProductEditor
        product={null}
        brands={brands}
        categories={categories}
        knownAttributes={knownAttributes}
        shopUrl={getEnv().APP_URL}
      />
    </AdminPage>
  );
}
