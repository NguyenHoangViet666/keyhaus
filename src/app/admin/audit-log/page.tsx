import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { ChangeList } from "@/components/admin/change-list";
import {
  DayFilter,
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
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
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listAuditActors,
  listAuditLog,
  readAuditFilters,
  type AuditRow,
} from "@/lib/data/admin/audit-log";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from "@/lib/domain/audit";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Nhật ký",
};

const PATH = "/admin/audit-log";

export default function AuditLogPage(props: PageProps<"/admin/audit-log">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AuditLog {...props} />
    </Suspense>
  );
}

const labelOf = (labels: Readonly<Record<string, string>>, key: string) =>
  labels[key] ?? key;

async function AuditLog({ searchParams }: PageProps<"/admin/audit-log">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readAuditFilters(params);
  const [page, actors] = await Promise.all([
    listAuditLog(filters, parsePageParam(params.page)),
    listAuditActors(),
  ]);

  return (
    <AdminPage>
      <AdminHeading
        title="Nhật ký"
        description="Mọi thay đổi làm trong trang quản trị. Không ai sửa hay xóa được."
      />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Mã đơn, SKU, tên, email, nội dung"
        />
        <SelectFilter
          name="by"
          label="Người làm"
          value={filters.by}
          options={actors.map((actor) => ({
            value: String(actor.id),
            label: `${actor.fullName} (${actor.email})`,
          }))}
        />
        <SelectFilter
          name="entity"
          label="Loại đối tượng"
          value={filters.entity}
          options={optionsOf(AUDIT_ENTITY_LABELS)}
        />
        <DayFilter name="from" label="Từ ngày" value={filters.from} />
        <DayFilter name="to" label="Đến ngày" value={filters.to} />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="mục"
        empty={{
          title: "Chưa có gì trong nhật ký",
          description: "Mỗi thay đổi ở trang quản trị được ghi lại ở đây.",
          action: (
            <Link
              href="/admin"
              className={buttonClasses({ variant: "secondary" })}
            >
              Về tổng quan
            </Link>
          ),
        }}
      >
        <Table label="Nhật ký quản trị">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Lúc</TableHeaderCell>
              <TableHeaderCell>Người làm</TableHeaderCell>
              <TableHeaderCell>Việc</TableHeaderCell>
              <TableHeaderCell>Thay đổi</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((entry) => (
              <TableRow key={entry.id} className="align-top">
                <TableCell className="font-mono text-xs whitespace-nowrap">
                  {formatDateTimeVN(new Date(entry.at))}
                </TableCell>
                <TableCell className="min-w-44">
                  {entry.actor ? (
                    <>
                      {entry.actor.name}
                      <p className="text-xs break-all text-ink-2">
                        {entry.actor.email}
                      </p>
                    </>
                  ) : (
                    "Hệ thống"
                  )}
                  {entry.ip ? (
                    <p className="font-mono text-xs text-ink-2">{entry.ip}</p>
                  ) : null}
                </TableCell>
                <TableCell className="min-w-52">
                  <span className="font-medium">
                    {labelOf(AUDIT_ACTION_LABELS, entry.action)}
                  </span>
                  <Target entry={entry} />
                </TableCell>
                <TableCell className="min-w-96">
                  <ChangeList
                    entity={entry.entityType}
                    changes={entry.changes}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}

/** The record that was changed, by name while it still exists. */
function Target({ entry }: { entry: AuditRow }) {
  const kind = labelOf(AUDIT_ENTITY_LABELS, entry.entityType);
  return (
    <p className="max-w-64 text-xs break-words text-ink-2">
      {entry.record?.href ? (
        <Link
          href={entry.record.href}
          className="inline-block py-0.5 underline underline-offset-4 hover:text-ink"
        >
          {entry.record.name}
        </Link>
      ) : (
        (entry.record?.name ?? `${kind} ${entry.entityId}`)
      )}
    </p>
  );
}
