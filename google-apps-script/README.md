# Hướng dẫn kết nối An Lão AI với Google Sheets (Apps Script Web App)

Hệ thống sử dụng **2 sheet** tự động khởi tạo:
- **`Chi tiết`**: Lưu từng sự kiện/bản ghi theo mã định danh duy nhất (chống trùng ID ở cột A).
- **`Tổng hợp`**: Tự động thống kê theo từng người cao tuổi (tổng bản ghi, SOS/khẩn cấp, cảnh báo cao, huyết áp trung bình, nhật ký sức khỏe, lời dặn gia đình).

## Bước 1: Tạo Google Sheets & dán mã
1. Mở [Google Sheets](https://sheets.google.com) và tạo một bảng tính mới (ví dụ: `An Lão AI - Dữ liệu Chăm sóc`).
2. Vào menu **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Xóa mã mặc định, dán toàn bộ nội dung file [Code.gs](file:///d:/AIanlao/google-apps-script/Code.gs) vào và bấm **Lưu**.

## Bước 2: (Khuyến nghị) Đặt mã bảo mật `API_TOKEN`
1. Trong Apps Script, mở **Cài đặt dự án (Project Settings)** (biểu tượng bánh răng).
2. Kéo xuống **Thuộc tính tập lệnh (Script Properties)** → bấm **Thêm thuộc tính**.
3. Đặt:
   - Property: `API_TOKEN`
   - Value: chuỗi bí mật bất kỳ (ví dụ: `anlao-secret-2026`).

## Bước 3: Triển khai Web App (`doGet` / `doPost`)
1. Bấm **Triển khai (Deploy) → Tùy chọn triển khai mới (New deployment)**.
2. Chọn loại: **Ứng dụng web (Web app)**.
3. Cấu hình:
   - **Thực thi dưới danh nghĩa (Execute as):** `Tôi (Me)`
   - **Ai có quyền truy cập (Who has access):** `Bất kỳ ai (Anyone)`
4. Bấm **Triển khai (Deploy)**, cấp quyền lần đầu nếu được hỏi, sau đó **sao chép URL Web App** (có dạng `https://script.google.com/macros/s/.../exec`).

## Bước 4: Khai báo URL vào Backend Node.js
Mở file `d:\AIanlao\backend\.env` và thêm 2 dòng:
```env
GOOGLE_SHEETS_WEBAPP_URL=https://script.google.com/macros/s/XXXX/exec
GOOGLE_SHEETS_API_TOKEN=anlao-secret-2026
```
Khởi động lại backend (`npm.cmd --prefix backend run dev`).

## Bước 5: Kiểm tra nhanh bằng Backend API
- Kiểm tra kết nối: `GET http://localhost:4000/api/sheets/status` (cần JWT token)
- Đẩy dữ liệu (tự chống trùng ID, chạy lại nhiều lần không tạo dòng trùng): `POST http://localhost:4000/api/sheets/sync`
- Đọc bảng tổng hợp từ Google Sheets: `GET http://localhost:4000/api/sheets/summary`

## Bước 6: Kiểm tra trực tiếp URL Apps Script
- Health: `https://script.google.com/macros/s/XXXX/exec?action=health&token=anlao-secret-2026`
- Chi tiết: `https://script.google.com/macros/s/XXXX/exec?action=detail&limit=20&token=anlao-secret-2026`
- Tổng hợp: `https://script.google.com/macros/s/XXXX/exec?action=summary&token=anlao-secret-2026`
