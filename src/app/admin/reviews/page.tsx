import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AboutProduct } from "@/components/admin/about-product";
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
import { Rating } from "@/components/ui/rating";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  replyReviewAction,
  setReviewStatusAction,
} from "@/lib/actions/admin/feedback";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import {
  listReviews,
  readReviewFilters,
  type AdminReviewRow,
} from "@/lib/data/admin/feedback";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { REVIEW_REPLY_MAX, REVIEW_STATUS_LABELS } from "@/lib/domain/reviews";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Đánh giá",
};

const PATH = "/admin/reviews";

export default function ReviewsPage(props: PageProps<"/admin/reviews">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Reviews {...props} />
    </Suspense>
  );
}

async function Reviews({ searchParams }: PageProps<"/admin/reviews">) {
  await requireRole(STAFF_ROLES, PATH);
  const params = await searchParams;
  const filters = readReviewFilters(params);
  const page = await listReviews(filters, parsePageParam(params.page));

  return (
    <AdminPage>
      <AdminHeading title="Đánh giá" />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Sản phẩm, khách, nội dung"
        />
        <SelectFilter
          name="status"
          label="Trạng thái"
          value={filters.status}
          options={optionsOf(REVIEW_STATUS_LABELS)}
        />
        <SelectFilter
          name="rating"
          label="Số sao"
          value={filters.rating}
          options={["5", "4", "3", "2", "1"].map((rating) => ({
            value: rating,
            label: `${rating} sao`,
          }))}
        />
        <SelectFilter
          name="reply"
          label="Trả lời"
          value={filters.reply}
          options={[
            { value: "no", label: "Chưa trả lời" },
            { value: "yes", label: "Đã trả lời" },
          ]}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="đánh giá"
        empty={{
          title: "Chưa có đánh giá nào",
          description: "Khách viết được đánh giá sau khi nhận hàng.",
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
        <Table label="Danh sách đánh giá">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Đánh giá</TableHeaderCell>
              <TableHeaderCell>Sản phẩm</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((review) => (
              <TableRow key={review.id} className="align-top">
                <TableCell className="min-w-80">
                  <Rating value={review.rating} />
                  <p className="mt-1 font-medium">{review.title}</p>
                  <p className="max-w-2xl whitespace-pre-line">{review.body}</p>
                  {review.reply ? (
                    <p className="mt-2 max-w-2xl border-l border-rule-strong pl-3 whitespace-pre-line text-ink-2">
                      {review.reply}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="min-w-56">
                  <AboutProduct product={review.product} hash="danh-gia" />
                  <p className="text-xs text-ink-2">{review.customer}</p>
                  <p className="text-xs text-ink-2">
                    <span className="font-mono">{review.orderCode}</span>,{" "}
                    {formatDateTimeVN(new Date(review.at))}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge tone={review.status === "hidden" ? "warn" : "ok"}>
                    {REVIEW_STATUS_LABELS[review.status]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Actions review={review} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}

function Actions({ review }: { review: AdminReviewRow }) {
  const whose = `đánh giá của ${review.customer} về ${review.product.name}`;
  return (
    <RowActions>
      <ActionDialog
        trigger={review.reply ? "Sửa trả lời" : "Trả lời"}
        triggerLabel={`${review.reply ? "Sửa trả lời" : "Trả lời"} ${whose}`}
        title={review.title}
        description="Câu trả lời hiện công khai dưới đánh giá."
        action={replyReviewAction}
        hidden={{ id: review.id }}
        fields={[
          {
            type: "textarea",
            name: "reply",
            label: "Trả lời của KeyHaus",
            rows: 5,
            maxLength: REVIEW_REPLY_MAX,
            defaultValue: review.reply ?? "",
            hint: review.reply ? "Xóa hết chữ để bỏ câu trả lời." : undefined,
          },
        ]}
        submitLabel="Lưu câu trả lời"
      />
      {review.status === "published" ? (
        <ActionDialog
          trigger="Ẩn"
          triggerLabel={`Ẩn ${whose}`}
          variant="ghost"
          title="Ẩn đánh giá này?"
          description="Khách không thấy nữa và điểm trung bình của sản phẩm tính lại, bỏ đánh giá này ra."
          action={setReviewStatusAction}
          hidden={{ id: review.id, status: "hidden" }}
          submitLabel="Ẩn đánh giá"
          danger
        />
      ) : (
        <ActionDialog
          trigger="Hiện"
          triggerLabel={`Hiện ${whose}`}
          variant="ghost"
          title="Hiện lại đánh giá này?"
          description="Đánh giá lại được tính vào điểm trung bình của sản phẩm."
          action={setReviewStatusAction}
          hidden={{ id: review.id, status: "published" }}
          submitLabel="Hiện đánh giá"
        />
      )}
    </RowActions>
  );
}
