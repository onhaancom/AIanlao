# An Lão AI — Trợ lý Sống Độc Lập (ReactJS + Node.js)

Dự án web hoàn chỉnh gồm **Backend Node.js/Express** (API + JWT + SSE thời gian thực + Gemini Structured JSON / Local Guardrails Engine) và **Frontend ReactJS/Vite/Tailwind CSS** với hai cổng giao diện tách biệt:

- **Người cao tuổi (`elderly`)**: Giao diện chữ to, dễ bấm, ưu tiên giọng nói tiếng Việt. **Không có tự đăng ký** — người thân tạo tài khoản và cấp số điện thoại + mã PIN 4–6 số.
- **Người thân / Quản trị viên (`caregiver`)**: Đăng ký & đăng nhập bằng email/mật khẩu, quản lý nhiều hồ sơ người cao tuổi, tạo/khóa/đặt lại PIN, giám sát thời gian thực, mô phỏng camera cảm biến, xem JSON Guardrails Inspector và in phiếu tóm tắt trước khám bác sĩ.

## Tài khoản Demo có sẵn

| Vai trò | Thông tin đăng nhập | Ghi chú |
| --- | --- | --- |
| **Người cao tuổi (Ông Nguyễn Văn A)** | SĐT: `0901234567` / PIN: `1234` | Tăng huyết áp, Đái tháo đường type 2 |
| **Người cao tuổi (Bà Trần Thị B)** | SĐT: `0907654321` / PIN: `5678` | Thoái hóa khớp gối, Thiếu máu nhẹ |
| **Người thân / Admin (Anh Minh)** | Email: `minh@anlao.vn` / MK: `123456` | Quản lý cả 2 hồ sơ trên |

## Cấu trúc thư mục

```text
d:\AIanlao
├── backend/                  # Node.js + Express API (port 4000)
│   ├── .env                  # Cấu hình PORT, JWT_SECRET, GEMINI_API_KEY (tùy chọn)
│   ├── data/db.json          # Tự động khởi tạo dữ liệu mẫu khi chạy lần đầu
│   └── src/
│       ├── index.js
│       ├── config.js
│       ├── db/               # Atomic JSON store + Vietnamese seed data
│       ├── middleware/       # JWT auth + role & family ownership checks
│       ├── services/         # SSE real-time broadcaster + Gemini/Fallback AI
│       └── routes/           # auth, elderly, medications, vitals, calendar, alerts, wellness, ai, dashboard
└── frontend/                 # ReactJS + Vite + Tailwind CSS + Recharts (port 5173)
    └── src/
        ├── api/client.js     # Fetch wrapper + SSE hook
        ├── context/AuthContext.jsx
        ├── hooks/useSpeech.js
        ├── components/       # ElderlyLayout, AdminLayout, SosModal, RiskBadge, Toast
        └── pages/
            ├── LoginPage.jsx
            ├── elderly/      # Home, Assistant, Medications, Calendar, Wellness, SafetyAdmin
            └── admin/        # Dashboard, Alerts, Accounts, CarePlan, MedicalSummary, Insights
```

## Cách cài đặt & chạy dự án

### 1. Cài đặt thư viện
```powershell
npm.cmd --prefix backend install
npm.cmd --prefix frontend install
```

### 2. Chạy Backend (Terminal 1)
```powershell
npm.cmd --prefix backend run dev
```
Backend chạy tại `http://localhost:4000`.

### 3. Chạy Frontend (Terminal 2)
```powershell
npm.cmd --prefix frontend run dev
```
Mở trình duyệt tại `http://localhost:5173`.

> **Tùy chọn Gemini API thật**: Mở `backend/.env` và điền `GEMINI_API_KEY=<khóa của bạn>`. Nếu để trống, backend tự động chạy **Local Vietnamese Guardrails Demo Engine** với cùng cấu trúc JSON chuẩn để demo mượt mà ngay cả khi offline.
