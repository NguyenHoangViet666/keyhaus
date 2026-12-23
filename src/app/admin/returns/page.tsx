import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { ReturnStatusBadge } from "@/components/after-sales/return-status-badge";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import { listReturns, readReturnFilters } from "@/lib/data/admin/returns";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import {
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
} from "@/lib/domain/returns";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Đổi trả",
};

const PATH = "/admin/returns";

export default function ReturnsPage(props: PageProps<"/admin/returns">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Returns {...props} />
    </Suspense>
  );
}

async function Returns({ searchParams }: PageProps<"/admin/returns">) {
  await requireRole(STAFF_ROLES, PATH);
  const params = await searchParams;
  const filters = readReturnFilters(params);
  const page = await listReturns(filters, parsePageParam(params.page));

  return (
    <AdminPage>
      <AdminHeading title="Đổi trả" />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Mã yêu cầu, mã đơn, tên, email"
        />
        <SelectFilter
          name="status"
          label="Trạng thái"
          value={filters.status}
          options={[
            { value: "open", label: "Cần xử lý" },
            ...optionsOf(RETURN_STATUS_LABELS),
          ]}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="yêu cầu"
        empty={{
          title: "Chưa có yêu cầu đổi trả nào",
          description: "Khách gửi yêu cầu từ đơn đã giao.",
          action: (
            <Link
              href="/admin/orders?status=delivered"
              className={buttonClasses({ variant: "secondary" })}
            >
              Xem đơn đã giao
            </Link>
          ),
        }}
      >
        <Table label="Danh sách yêu cầu đổi trả">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Mã yêu cầu</TableHeaderCell>
              <TableHeaderCell>Đơn hàng</TableHeaderCell>
              <TableHeaderCell>Lý do</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell numeric>Số món</TableHeaderCell>
              <TableHeaderCell numeric>Đã hoàn</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((request) => (
              <TableRow key={request.code}>
                <TableCell>
                  <Link
                    href={`${PATH}/${request.code}`}
                    className="inline-block py-0.5 font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
                  >
                    {request.code}
                  </Link>
                  <p className="font-mono text-xs whitespace-nowrap text-ink-2">
                    {formatDateTimeVN(new Date(request.createdAt))}
                  </p>
                </TableCell>
                <TableCell>
                  <Link
                    href={`/admin/orders/${request.orderCode}`}
                    className="inline-block py-0.5 font-mono whitespace-nowrap underline-offset-4 hover:underline"
                  >
                    {request.orderCode}
                  </Link>
                  <p className="text-xs text-ink-2">{request.customer}</p>
                </TableCell>
                <TableCell>{RETURN_REASON_LABELS[request.reason]}</TableCell>
                <TableCell>
                  <ReturnStatusBadge status={request.status} />
                </TableCell>
                <TableCell numeric>{request.units}</TableCell>
                <TableCell numeric>
                  {request.refundAmount === null
                    ? "–"
                    : formatVnd(request.refundAmount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
