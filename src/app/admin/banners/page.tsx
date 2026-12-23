import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import type { FieldSpec } from "@/components/admin/fields";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { PhaseBadge, WindowText } from "@/components/admin/phase";
import { RowActions } from "@/components/admin/row-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  deleteBannerAction,
  saveBannerAction,
} from "@/lib/actions/admin/marketing";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listBanners,
  PLACEMENT_LABELS,
  readBannerFilters,
  type AdminBannerRow,
} from "@/lib/data/admin/marketing";
import { toVnInput } from "@/lib/domain/datetime";
import { PHASE_LABELS } from "@/lib/domain/schedule";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Banner",
};

const PATH = "/admin/banners";

export default function BannersPage(props: PageProps<"/admin/banners">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Banners {...props} />
    </Suspense>
  );
}

const inputTime = (at: number | null | undefined): string =>
  at == null ? "" : toVnInput(new Date(at));

const fieldsOf = (banner?: AdminBannerRow): FieldSpec[] => [
  {
    type: "text",
    name: "title",
    label: "Tiêu đề",
    required: true,
    maxLength: 160,
    defaultValue: banner?.title,
  },
  {
    type: "text",
    name: "subtitle",
    label: "Dòng phụ",
    maxLength: 255,
    defaultValue: banner?.subtitle,
  },
  {
    type: "image",
    name: "imageUrl",
    label: "Ảnh",
    required: true,
    defaultValue: banner?.imageUrl ?? "",
    hint: "Ảnh ngang. Chữ nằm bên trái ảnh, đừng viết chữ vào ảnh.",
  },
  {
    type: "text",
    name: "linkUrl",
    label: "Trang khi bấm vào",
    required: true,
    maxLength: 500,
    mono: true,
    defaultValue: banner?.linkUrl,
    hint: "Đường dẫn trong cửa hàng, ví dụ /c/switch hoặc /flash-sale.",
  },
  {
    type: "select",
    name: "placement",
    label: "Vị trí",
    required: true,
    half: true,
    defaultValue: banner?.placement ?? "home_hero",
    options: optionsOf(PLACEMENT_LABELS),
    hint: "Đầu trang hiện 2 banner đầu tiên, dải giữa trang hiện 1.",
  },
  {
    type: "number",
    name: "sort",
    label: "Thứ tự",
    required: true,
    half: true,
    defaultValue: String(banner?.sort ?? 0),
    hint: "Số nhỏ đứng trước.",
  },
  {
    type: "datetime",
    name: "startsAt",
    label: "Hiện từ",
    half: true,
    defaultValue: inputTime(banner?.startsAt),
    hint: "Để trống thì hiện ngay.",
  },
  {
    type: "datetime",
    name: "endsAt",
    label: "Hiện đến",
    half: true,
    defaultValue: inputTime(banner?.endsAt),
    hint: "Để trống thì hiện tới khi tắt. Trang chủ đổi theo giờ hẹn trong khoảng 5 phút.",
  },
  {
    type: "checkbox",
    name: "isActive",
    label: "Đang bật",
    defaultValue: (banner?.isActive ?? true) ? "on" : "",
  },
];

async function Banners({ searchParams }: PageProps<"/admin/banners">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readBannerFilters(params);
  const page = await listBanners(
    filters,
    parsePageParam(params.page),
    new Date(),
  );

  const create = (
    <ActionDialog
      trigger="Tạo banner"
      variant="primary"
      size="md"
      title="Tạo banner"
      action={saveBannerAction}
      fields={fieldsOf()}
      submitLabel="Tạo banner"
      wide
    />
  );

  return (
    <AdminPage>
      <AdminHeading title="Banner" actions={create} />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tiêu đề hoặc đường dẫn" />
        <SelectFilter
          name="placement"
          label="Vị trí"
          value={filters.placement}
          options={optionsOf(PLACEMENT_LABELS)}
        />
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
        unit="banner"
        empty={{
          title: "Chưa có banner nào",
          description: "Banner hiện ở đầu trang chủ.",
          action: create,
        }}
      >
        <Table label="Danh sách banner">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Banner</TableHeaderCell>
              <TableHeaderCell>Vị trí</TableHeaderCell>
              <TableHeaderCell numeric>Thứ tự</TableHeaderCell>
              <TableHeaderCell>Thời gian</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((banner) => (
              <TableRow key={banner.id}>
                <TableCell className="min-w-80">
                  <div className="flex items-center gap-3">
                    <Image
                      src={banner.imageUrl}
                      alt=""
                      width={112}
                      height={56}
                      className="h-14 w-28 shrink-0 border border-rule bg-photo object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-medium">{banner.title}</p>
                      <p className="font-mono text-xs break-all text-ink-2">
                        {banner.linkUrl}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {PLACEMENT_LABELS[banner.placement]}
                </TableCell>
                <TableCell numeric>{banner.sort}</TableCell>
                <TableCell>
                  <WindowText
                    startsAt={banner.startsAt}
                    endsAt={banner.endsAt}
                  />
                </TableCell>
                <TableCell>
                  <PhaseBadge phase={banner.phase} />
                </TableCell>
                <TableCell>
                  <RowActions>
                    <ActionDialog
                      trigger="Sửa"
                      triggerLabel={`Sửa banner ${banner.title}`}
                      title="Sửa banner"
                      action={saveBannerAction}
                      hidden={{ id: banner.id }}
                      fields={fieldsOf(banner)}
                      submitLabel="Lưu banner"
                      wide
                    />
                    <ActionDialog
                      trigger="Xóa"
                      triggerLabel={`Xóa banner ${banner.title}`}
                      variant="ghost"
                      title={`Xóa banner ${banner.title}?`}
                      description="Không khôi phục lại được. Muốn tạm ẩn thì chỉ cần tắt."
                      action={deleteBannerAction}
                      hidden={{ id: banner.id }}
                      submitLabel="Xóa banner"
                      danger
                    />
                  </RowActions>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
