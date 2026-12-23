import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { RowActions } from "@/components/admin/row-actions";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  adjustPointsAction,
  changeRoleAction,
  lockUserAction,
  unlockUserAction,
} from "@/lib/actions/admin/users";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listUsers,
  readUserFilters,
  type AdminUserRow,
} from "@/lib/data/admin/users";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { ROLE_LABELS } from "@/lib/domain/people-admin";
import { formatPoints } from "@/lib/domain/points";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Người dùng",
};

const PATH = "/admin/users";

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Users {...props} />
    </Suspense>
  );
}

async function Users({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readUserFilters(params);
  const page = await listUsers(filters, parsePageParam(params.page));

  return (
    <AdminPage>
      <AdminHeading title="Người dùng" />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Email, tên, số điện thoại"
        />
        <SelectFilter
          name="role"
          label="Vai trò"
          value={filters.role}
          options={optionsOf(ROLE_LABELS)}
        />
        <SelectFilter
          name="state"
          label="Tài khoản"
          value={filters.state}
          options={[
            { value: "active", label: "Đang mở" },
            { value: "locked", label: "Đã khóa" },
          ]}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="tài khoản"
        empty={{
          title: "Chưa có tài khoản nào",
          description: "Người đăng ký ở cửa hàng sẽ hiện ở đây.",
          action: (
            <Link
              href="/register"
              className={buttonClasses({ variant: "secondary" })}
            >
              Mở trang đăng ký
            </Link>
          ),
        }}
      >
        <Table label="Danh sách người dùng">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Người dùng</TableHeaderCell>
              <TableHeaderCell>Vai trò</TableHeaderCell>
              <TableHeaderCell numeric>Điểm</TableHeaderCell>
              <TableHeaderCell numeric>Đơn</TableHeaderCell>
              <TableHeaderCell>Đăng nhập gần nhất</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="min-w-56">
                  <span className="font-medium">{user.fullName}</span>
                  <p className="text-xs break-all text-ink-2">{user.email}</p>
                  {user.emailVerified ? null : (
                    <p className="text-xs text-ink-2">Chưa xác minh email</p>
                  )}
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    <Badge
                      tone={user.role === "customer" ? "neutral" : "solid"}
                    >
                      {ROLE_LABELS[user.role]}
                    </Badge>
                    {user.lockedAt === null ? null : (
                      <Badge tone="danger">Đã khóa</Badge>
                    )}
                  </span>
                </TableCell>
                <TableCell numeric>
                  {user.points.toLocaleString("vi-VN")}
                </TableCell>
                <TableCell numeric>
                  {user.orders === 0 ? (
                    0
                  ) : (
                    <Link
                      href={`/admin/orders?q=${encodeURIComponent(user.email)}`}
                      aria-label={`${user.orders} đơn của ${user.fullName}`}
                      className="inline-flex min-h-6 min-w-6 items-center justify-end underline underline-offset-4"
                    >
                      {user.orders}
                    </Link>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular">
                  {user.lastLoginAt === null
                    ? "Chưa lần nào"
                    : formatDateTimeVN(new Date(user.lastLoginAt))}
                </TableCell>
                <TableCell>
                  <Actions user={user} self={user.id === me.id} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}

function Actions({ user, self }: { user: AdminUserRow; self: boolean }) {
  return (
    <RowActions>
      <ActionDialog
        trigger="Điểm"
        triggerLabel={`Điểm của ${user.fullName}`}
        title={`Điểm của ${user.fullName}`}
        description={`Đang có ${formatPoints(user.points)}.`}
        action={adjustPointsAction}
        hidden={{ id: user.id }}
        fields={[
          {
            type: "number",
            name: "delta",
            label: "Số điểm thêm hoặc bớt",
            required: true,
            signed: true,
            hint: "Ví dụ 50 hoặc -20. 1 điểm bằng 100₫.",
          },
          {
            type: "text",
            name: "note",
            label: "Ghi chú",
            required: true,
            maxLength: 255,
            hint: "Khách đọc được ghi chú này trong lịch sử điểm.",
          },
        ]}
        submitLabel="Ghi vào ví"
      />
      {self ? null : (
        <>
          <ActionDialog
            trigger="Vai trò"
            triggerLabel={`Vai trò của ${user.fullName}`}
            title={`Vai trò của ${user.fullName}`}
            description="Nhân viên xử lý đơn, đổi trả, kho, đánh giá và hỏi đáp. Quản trị viên làm được mọi thứ. Đổi xong người này phải đăng nhập lại."
            action={changeRoleAction}
            hidden={{ id: user.id }}
            fields={[
              {
                type: "select",
                name: "role",
                label: "Vai trò",
                required: true,
                defaultValue: user.role,
                options: optionsOf(ROLE_LABELS),
              },
            ]}
            submitLabel="Đổi vai trò"
          />
          {user.lockedAt === null ? (
            <ActionDialog
              trigger="Khóa"
              triggerLabel={`Khóa tài khoản ${user.fullName}`}
              variant="ghost"
              title={`Khóa tài khoản ${user.fullName}?`}
              description="Người này bị đăng xuất ngay và không đăng nhập lại được. Đơn đã đặt vẫn xử lý bình thường."
              action={lockUserAction}
              hidden={{ id: user.id }}
              fields={[
                {
                  type: "text",
                  name: "reason",
                  label: "Lý do",
                  required: true,
                  maxLength: 255,
                  hint: "Chỉ lưu trong nhật ký quản trị.",
                },
              ]}
              submitLabel="Khóa tài khoản"
              danger
            />
          ) : (
            <ActionDialog
              trigger="Mở khóa"
              triggerLabel={`Mở khóa tài khoản ${user.fullName}`}
              variant="ghost"
              title={`Mở khóa tài khoản ${user.fullName}?`}
              description="Người này đăng nhập lại được ngay."
              action={unlockUserAction}
              hidden={{ id: user.id }}
              submitLabel="Mở khóa"
            />
          )}
        </>
      )}
    </RowActions>
  );
}
