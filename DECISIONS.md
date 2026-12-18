# DECISIONS

## 2026-12-19: Tự bật Docker daemon trong container
- Bối cảnh: `docker info` báo không kết nối được `/var/run/docker.sock`, nhưng máy có sẵn `/usr/bin/dockerd`.
- Quyết định: chạy `dockerd` nền (log ở thư mục scratchpad của phiên), không đổi cấu hình hệ thống nào khác. Đã thử kéo `mysql:8.0` và chạy container thử thành công nên làm đủ các phase thay vì chế độ "không có MySQL".
- Hệ quả: nếu container của phiên khởi động lại thì phải chạy lại `dockerd` trước `docker compose up -d --wait`.

## 2026-12-19: Làm trên nhánh `claude/keyhaus-build`
- Bối cảnh: repo clone từ GitHub, đang ở `main`. PLAN không nói nhánh.
- Quyết định: commit và tag trên nhánh riêng `claude/keyhaus-build`, không đụng `main`. Không push (luật số 4).
- Hệ quả: người dùng tự quyết khi nào push / merge.
