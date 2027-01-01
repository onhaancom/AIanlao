// Kho tri thức chuẩn (RAG Knowledge Base) phục vụ tra cứu dẫn nguồn chính thống
// cho Trợ lý An Lão AI (Hành chính - An sinh, Y tế dự phòng, Phòng chống lừa đảo, Dịch vụ địa phương Đắk Lắk)

export const KNOWLEDGE_BASE = [
  {
    id: 'rag_bhyt_dung_tuyen',
    source_id: 'rag_bhyt_dung_tuyen',
    effective_date: '2025-07-01',
    expiry_status: 'active',
    category: 'Hành chính - An sinh',
    title: 'Hướng dẫn đi khám bệnh BHYT đúng tuyến cho người cao tuổi',
    sourceName: 'Bảo hiểm xã hội Việt Nam (BHXH VN)',
    officialUrl: 'https://baohiemxahoi.gov.vn',
    updatedAt: '2026-01-15',
    tags: ['bhyt', 'bao hiem', 'y te', 'kham benh', 'dung tuyen', 'ho so', 'giay to', 'vssid', 'vneid', 'cccd'],
    excerpt:
      'Người tham gia BHYT khi đi khám chữa bệnh cần xuất trình thẻ BHYT còn hạn sử dụng (hoặc hình ảnh thẻ trên ứng dụng VssID / VNeID) kèm giấy tờ tùy thân có ảnh (CCCD gắn chip). Nên mang theo sổ khám bệnh cũ và đơn thuốc gần nhất để bác sĩ đối chiếu bệnh mạn tính.',
    details:
      'Theo quy định hiện hành của Luật BHYT, người bệnh có thể sử dụng VNeID mức 2 hoặc ứng dụng VssID thay thế thẻ giấy. Trường hợp chuyển tuyến, cần giấy chuyển tuyến hợp lệ từ cơ sở khám chữa bệnh tuyến dưới. Người cao tuổi từ đủ 80 tuổi trở lên được ưu tiên khám trước tại cơ sở y tế công lập.',
  },
  {
    id: 'rag_bhyt_cap_lai',
    source_id: 'rag_bhyt_cap_lai',
    effective_date: '2025-07-01',
    expiry_status: 'active',
    category: 'Hành chính - An sinh',
    title: 'Thủ tục cấp lại / đổi thẻ BHYT bị mất hoặc hỏng',
    sourceName: 'Cổng Dịch vụ công Quốc gia',
    officialUrl: 'https://dichvucong.gov.vn',
    updatedAt: '2026-02-01',
    tags: ['bhyt', 'mat the', 'cap lai', 'doi the', 'hong', 'thu tuc', 'dich vu cong', 'vssid'],
    excerpt:
      'Người dân có thể đề nghị cấp lại thẻ BHYT trực tuyến qua Cổng Dịch vụ công Quốc gia, ứng dụng VssID hoặc nộp trực tiếp tại cơ quan BHXH nơi cư trú. Lưu ý: Cơ quan BHXH không bao giờ gọi điện thu phí cấp lại/nâng cấp thẻ qua tài khoản cá nhân.',
    details:
      'Hồ sơ gồm Tờ khai tham gia, điều chỉnh thông tin BHXH, BHYT (mẫu TK1-TS). Khi nộp qua người thân hoặc trực tuyến, không phải trả phí nâng cấp thẻ. Nếu có thắc mắc, liên hệ tổng đài chính thức BHXH Việt Nam: 1900 9068.',
  },
  {
    id: 'rag_tro_cap_nct',
    source_id: 'rag_tro_cap_nct',
    effective_date: '2025-07-01',
    expiry_status: 'active',
    category: 'Hành chính - An sinh',
    title: 'Chế độ trợ cấp xã hội & hưu trí xã hội cho người cao tuổi',
    sourceName: 'Cổng Dịch vụ công Quốc gia / Bộ Y tế & Lao động',
    officialUrl: 'https://dichvucong.gov.vn',
    updatedAt: '2026-01-20',
    tags: ['tro cap', 'nguoi cao tuoi', 'huu tri', 'luong huu', 'chinh sach', 'an sinh', 'ubnd', 'phuong', '80 tuoi', '75 tuoi'],
    excerpt:
      'Người cao tuổi thuộc diện hộ nghèo không có người phụng dưỡng, hoặc người đủ tuổi hưởng trợ cấp hưu trí xã hội theo Luật BHXH (không có lương hưu/trợ cấp BHXH hằng tháng) được xem xét hưởng trợ cấp hằng tháng và cấp thẻ BHYT miễn phí.',
    details:
      'Hồ sơ đề nghị nộp tại UBND xã/phường nơi cư trú (hoặc qua người thân hỗ trợ trên Cổng Dịch vụ công). Giấy tờ cơ bản gồm tờ khai theo mẫu, CCCD và xác nhận hộ cư trú. Khuyến nghị liên hệ cán bộ Lao động - TB&XH / Văn hóa - Xã hội phường để kiểm tra đúng điều kiện từng địa phương.',
  },
  {
    id: 'rag_scam_police_otp',
    source_id: 'rag_scam_police_otp',
    effective_date: '2026-01-01',
    expiry_status: 'active',
    category: 'Phòng chống lừa đảo',
    title: 'Cảnh báo thủ đoạn giả danh Công an, BHXH, chiếm đoạt mã OTP người cao tuổi',
    sourceName: 'VnExpress (cảnh báo cơ quan chức năng)',
    sourceType: 'vnexpress',
    officialUrl: 'https://vnexpress.net/tim-kiem?q=lua+dao+nguoi+cao+tuoi+BHXH+cong+an+OTP',
    updatedAt: '2026-03-10',
    tags: ['lua dao', 'cong an', 'chuyen tien', 'otp', 'ma otp', 'ngan hang', 'khoa tai khoan', 'can cuoc', 'link la', 'trung thuong', '500'],
    excerpt:
      'Theo cảnh báo trên VnExpress: đối tượng lừa đảo thường giả danh cán bộ BHXH, Công an hoặc ngân hàng, dọa khóa tài khoản/cắt lương hưu để ép người cao tuổi cài ứng dụng lạ, quét QR hoặc đọc mã OTP. Cơ quan chức năng TUYỆT ĐỐI KHÔNG yêu cầu cung cấp mật khẩu, mã OTP hay chuyển tiền qua điện thoại.',
    details:
      '3 bước xử lý an toàn: (1) Tắt máy ngay khi nghe dọa nạt hoặc thúc ép làm gấp. (2) Tuyệt đối không bấm link lạ, không cài app ngoài kho chính thức, không đọc mã OTP. (3) Gọi ngay cho con cháu hoặc công an/BHXH địa phương kiểm chứng.',
  },
  {
    id: 'rag_scam_bhyt_upgrade',
    source_id: 'rag_scam_bhyt_upgrade',
    effective_date: '2026-01-01',
    expiry_status: 'active',
    category: 'Phòng chống lừa đảo',
    title: 'Nhận diện cuộc gọi lừa đảo “nâng cấp / đồng bộ thẻ BHYT”',
    sourceName: 'Bảo hiểm xã hội Việt Nam (BHXH VN)',
    officialUrl: 'https://baohiemxahoi.gov.vn',
    updatedAt: '2026-02-18',
    tags: ['lua dao', 'bhyt', 'nang cap', 'dong bo', 'otp', 'phi', '500', 'chuyen tien', 'zalo', 'ung dung gia'],
    excerpt:
      'Thời gian gần đây xuất hiện nhiều đối tượng giả danh cán bộ BHXH yêu cầu người cao tuổi tải ứng dụng lạ (file .apk), chuyển phí nâng cấp thẻ BHYT hoặc đọc mã OTP để tích hợp VssID/VNeID. Đây hoàn toàn là hành vi lừa đảo.',
    details:
      'Mọi hướng dẫn tích hợp VNeID/VssID được thực hiện trực tiếp tại cơ quan BHXH, Công an phường hoặc thông qua ứng dụng chính thức trên Google Play / App Store. Không cài đặt file từ tin nhắn Zalo hoặc người lạ gửi.',
  },
  {
    id: 'rag_health_bp',
    source_id: 'rag_health_bp',
    effective_date: '2025-01-01',
    expiry_status: 'active',
    category: 'Dự phòng & Bệnh mạn tính',
    title: 'Hướng dẫn đo huyết áp đúng cách & phòng ngừa tăng huyết áp ở người cao tuổi',
    sourceName: 'VnExpress Sức khỏe (tổng hợp hướng dẫn y khoa)',
    sourceType: 'vnexpress',
    officialUrl: 'https://vnexpress.net/tim-kiem?q=do+huyet+ap+dung+cach+nguoi+cao+tuoi',
    updatedAt: '2026-03-10',
    tags: ['huyet ap', 'tang huyet ap', 'ha', '140', '150', '160', 'dau dau', 'chong mat', 'thuoc', 'amlodipine', 'an nhat', 'do huyet ap'],
    excerpt:
      'Theo VnExpress Sức khỏe: trước khi đo huyết áp cần nghỉ yên tĩnh 5–15 phút, tránh trà/cà phê/thuốc lá 30 phút và đi vệ sinh trước khi đo. Ngồi thẳng lưng, chân đặt phẳng sàn, bao đo ngang tim, không nói chuyện khi đo. Nên đo 2 lần cách nhau 2–3 phút rồi lấy trung bình. Khi thấy ≥ 140/90 mmHg nên nghỉ ngơi đo lại; ≥ 160/100 mmHg hoặc kèm đau ngực, khó thở cần liên hệ người thân/y tế ngay.',
    details:
      'Phòng ngừa tăng huyết áp: ăn nhạt giảm muối, tăng rau xanh – cá – ngũ cốc nguyên hạt, vận động nhẹ nhàng 30 phút/ngày (đi bộ, dưỡng sinh) và uống thuốc đều đặn theo chỉ định bác sĩ — không tự ý ngưng thuốc.',
  },
  {
    id: 'rag_health_diabetes',
    source_id: 'rag_health_diabetes',
    effective_date: '2025-01-01',
    expiry_status: 'active',
    category: 'Dự phòng & Bệnh mạn tính',
    title: 'Ăn uống kiểm soát đường huyết cho người cao tuổi mắc tiểu đường',
    sourceName: 'VnExpress Sức khỏe',
    sourceType: 'vnexpress',
    officialUrl: 'https://vnexpress.net/tim-kiem?q=tieu+duong+nguoi+cao+tuoi+kiem+soat+duong+huyet',
    updatedAt: '2026-03-10',
    tags: ['tieu duong', 'duong huyet', 'dai thao duong', 'metformin', 'ha duong huyet', 'run tay', 'va mo hoi', 'quen thuoc', 'an uong'],
    excerpt:
      'Theo VnExpress Sức khỏe: người cao tuổi nên đổi thứ tự ăn (1. Rau xanh trước → 2. Đạm/cá/đậu hũ → 3. Tinh bột sau cùng), hạn chế món hầm nhừ xay nhuyễn vì làm tăng nhanh đường huyết, ưu tiên ngũ cốc nguyên hạt và đi bộ nhẹ 10–15 phút sau ăn. Không kiêng khem quá mức tránh suy dinh dưỡng và hạ đường huyết.',
    details:
      'Khi có dấu hiệu hạ đường huyết (run tay, vã mồ hôi lạnh, tim đập nhanh, < 3.9 mmol/L) cần dùng ngay 15g đường nhanh (nước đường/kẹo) nếu còn tỉnh táo và gọi người thân. Không tự ý uống bù gấp đôi liều thuốc.',
  },
  {
    id: 'rag_safety_fall',
    source_id: 'rag_safety_fall',
    effective_date: '2025-01-01',
    expiry_status: 'active',
    category: 'Chăm sóc tại nhà & An toàn',
    title: 'Phòng ngừa té ngã tại nhà cho người cao tuổi',
    sourceName: 'VnExpress Sức khỏe',
    sourceType: 'vnexpress',
    officialUrl: 'https://vnexpress.net/tim-kiem?q=phong+ngua+te+nga+nguoi+cao+tuoi+tai+nha',
    updatedAt: '2026-03-10',
    tags: ['nga', 'te nga', 'phong tam', 'tron truot', 'bat dong', 'cap cuu', '115', 'cam bien', 'camera', 'tay vin'],
    excerpt:
      'Theo VnExpress Sức khỏe: giữ lối đi thông thoáng không dây điện vắt ngang, sàn nhà luôn khô ráo, lắp tay vịn chắc chắn ở nhà tắm/cầu thang, đủ ánh sáng (đèn cảm ứng ban đêm) và đi dép chống trượt. Nếu nghi té ngã, không gắng đứng dậy ngay mà bấm nút SOS giữ bình tĩnh chờ người thân.',
    details:
      'Kết hợp tập nhẹ giữ thăng bằng (đi bộ, dưỡng sinh, thái cực quyền), khám định kỳ thị lực/xương khớp và hạn chế xáo trộn đồ nội thất quen thuộc trong nhà.',
  },
  {
    id: 'rag_dir_daklak_hospital',
    source_id: 'rag_dir_daklak_hospital',
    effective_date: '2026-01-01',
    expiry_status: 'active',
    category: 'Địa điểm dịch vụ (Đắk Lắk)',
    title: 'Bệnh viện Đa khoa vùng Tây Nguyên & Trạm Y tế phường Tân Lợi',
    sourceName: 'Danh bạ dịch vụ địa phương Đắk Lắk (Cập nhật tham khảo)',
    officialUrl: 'https://daklak.gov.vn',
    updatedAt: '2026-02-05',
    tags: ['benh vien', 'dak lak', 'buon ma thuot', 'tay nguyen', 'tan loi', 'tram y te', 'dia chi', 'kham', 'cap cuu', '115'],
    excerpt:
      '• Bệnh viện Đa khoa vùng Tây Nguyên: 184 Trần Quý Cáp, TP. Buôn Ma Thuột, Đắk Lắk (Cấp cứu 24/7).\n• Cấp cứu toàn quốc: 115.\n• Trạm Y tế Phường Tân Lợi: Hỗ trợ sơ cứu ban đầu, quản lý bệnh không lây nhiễm và tiêm chủng người cao tuổi.',
    details:
      'Khi đi tái khám tim mạch/nội tiết, nên có người thân đi cùng và mang theo Phiếu tóm tắt trước khám xuất từ An Lão AI kèm thẻ BHYT/VNeID.',
  },
  {
    id: 'rag_dir_daklak_bhxh',
    source_id: 'rag_dir_daklak_bhxh',
    effective_date: '2026-01-01',
    expiry_status: 'active',
    category: 'Địa điểm dịch vụ (Đắk Lắk)',
    title: 'Bảo hiểm xã hội tỉnh Đắk Lắk & Tổng đài hỗ trợ BHYT',
    sourceName: 'Bảo hiểm xã hội Việt Nam',
    officialUrl: 'https://baohiemxahoi.gov.vn',
    updatedAt: '2026-02-10',
    tags: ['bhxh', 'dak lak', 'buon ma thuot', 'tong dai', '19009068', 'ubnd', 'clb', 'nguoi cao tuoi', 'tan loi'],
    excerpt:
      '• Tổng đài BHXH Việt Nam chính thức: 1900 9068 (giải đáp BHYT, VssID, lương hưu).\n• BHXH tỉnh Đắk Lắk: TP. Buôn Ma Thuột, tỉnh Đắk Lắk.\n• CLB Người cao tuổi Phường Tân Lợi: Sinh hoạt dưỡng sinh, cờ tướng, giao lưu cộng đồng tại Nhà văn hóa phường.',
    details:
      'Người cao tuổi có thể nhờ người thân đặt lịch nhắc tham gia sinh hoạt CLB trên An Lão AI để duy trì kết nối xã hội và sức khỏe tinh thần.',
  },
];
