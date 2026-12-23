import type { Metadata } from "next";
import { Suspense } from "react";

import {
  AdminHeading,
  AdminPage,
  AdminPanel,
} from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { DeleteProduct } from "@/components/admin/delete-product";
import { MissingRecord } from "@/components/admin/missing-record";
import { ProductEditor } from "@/components/admin/product-editor/product-editor";
import { ProductStatusBadge } from "@/components/admin/product-status-badge";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  attributeValues,
  brandChoices,
  categoryChoices,
  getAdminProduct,
} from "@/lib/data/admin/products";
import { getEnv } from "@/lib/env";
import { idParam } from "@/lib/validation/admin/lists";

export const metadata: Metadata = {
  title: "Sửa sản phẩm",
};

const LIST = "/admin/products";

export default function EditProductPage(
  props: PageProps<"/admin/products/[id]">,
) {
  return (
    <Suspense fallback={<AdminSkeleton shape="form" />}>
      <EditProduct {...props} />
    </Suspense>
  );
}

async function EditProduct({ params }: PageProps<"/admin/products/[id]">) {
  await requireRole(ADMIN_ONLY, LIST);
  const id = idParam((await params).id);
  const product = id === null ? null : await getAdminProduct(id);
  if (!product) {
    return (
      <MissingRecord
        title="Không có sản phẩm này"
        back={{ href: LIST, label: "Danh sách sản phẩm" }}
      />
    );
  }
  const [brands, categories, knownAttributes] = await Promise.all([
    brandChoices(),
    categoryChoices(),
    attributeValues(),
  ]);
  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Sản phẩm", href: LIST }]}
        title={product.name}
        description={<ProductStatusBadge status={product.status} />}
      />
      <ProductEditor
        key={product.id}
        product={product}
        brands={brands}
        categories={categories}
        knownAttributes={knownAttributes}
        shopUrl={getEnv().APP_URL}
      />
      <AdminPanel title="Xóa sản phẩm">
        <DeleteProduct
          id={product.id}
          name={product.name}
          keptBecause={product.keptBecause}
        />
      </AdminPanel>
    </AdminPage>
  );
}
