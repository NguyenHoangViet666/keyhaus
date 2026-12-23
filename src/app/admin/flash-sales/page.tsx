import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { FlashSaleDialog } from "@/components/admin/flash-sale-dialog";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { PhaseBadge, WindowText } from "@/components/admin/phase";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listFlashSales,
  readFlashSaleFilters,
} from "@/lib/data/admin/marketing";
import { PHASE_LABELS } from "@/lib/domain/schedule";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Flash sale",
};

const PATH = "/admin/flash-sales";

export default function FlashSalesPage(props: PageProps<"/admin/flash-sales">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FlashSales {...props} />
    </Suspense>
  );
}

async function FlashSales({ searchParams }: PageProps<"/admin/flash-sales">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readFlashSaleFilters(params);
  const page = await listFlashSales(
    filters,
    parsePageParam(params.page),
    new Date(),
  );

  const create = <FlashSaleDialog />;

  return (
    <AdminPage>
      <AdminHeading title="Flash sale" actions={create} />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tên flash sale" />
        <SelectFilter
          name="phase"
          label="Trạng thái"
          value={filters.phase}
          options={optionsOf(PHASE_LABELS)}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="flash sale"
        empty={{
          title: "Chưa có flash sale nào",
          description: "Giá giảm trong một khung giờ, giới hạn số lượng.",
          action: create,
        }}
      >
        <Table label="Danh sách flash sale">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Tên</TableHeaderCell>
              <TableHeaderCell>Thời gian</TableHeaderCell>
              <TableHeaderCell numeric>Biến thể</TableHeaderCell>
              <TableHeaderCell numeric>Suất đã bán</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((sale) => (
              <TableRow key={sale.id}>
                <TableCell className="min-w-56">
                  <Link
                    href={`${PATH}/${sale.id}`}
                    className="inline-block py-0.5 font-medium underline-offset-4 hover:underline"
                  >
                    {sale.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <WindowText startsAt={sale.startsAt} endsAt={sale.endsAt} />
                </TableCell>
                <TableCell numeric>{sale.items}</TableCell>
                <TableCell numeric>
                  {sale.sold}/{sale.quota}
                </TableCell>
                <TableCell>
                  <PhaseBadge phase={sale.phase} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
