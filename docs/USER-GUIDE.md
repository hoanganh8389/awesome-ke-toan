# Hướng dẫn cho người không lập trình

## Dùng ngay trong 5 phút (mục tiêu, chưa đo)
1. Mở skill cần dùng trong [danh mục](CATALOG.md) (ví dụ [đọc hóa đơn](../skills/invoice-reader/README.vi.md)).
2. Mở file **PROMPT.md** của skill, bấm sao chép.
3. Mở ChatGPT / Claude / Gemini, dán prompt, đính kèm file (thử trước bằng **dữ liệu mẫu** trong thư mục `examples/input`).
4. Đọc kết quả; mục "lỗi" là việc cần xử lý. Đối chiếu vài dòng với chứng từ gốc.

## Cài skill vào Claude (chính xác hơn, vì máy tự kiểm tra số)
1. Vào trang Releases của repo, tải `<tên-skill>-<phiên bản>.zip` (kèm `SHA256SUMS` để kiểm tra file).
2. Trong Claude: bật *Code execution*, vào phần Skills/Plugins → tải lên file zip (tên thư mục trong zip phải trùng tên skill — gói của chúng tôi đã đúng).
3. Hỏi tự nhiên: "đọc giúp các hóa đơn này", "đối soát ngân hàng tháng 11", "tính giỏ quà Tết từ file tồn kho".
Gói nào có Skills: xem [trang trợ giúp của Anthropic](https://support.claude.com/en/articles/12512180-use-skills-in-claude) (đọc ngày 2026-12-10, danh sách gói chưa chắc chắn); cần bật code execution; Enterprise cần quản trị viên bật. Chưa kiểm thử tự động trên Claude.ai — báo lỗi nếu gặp.

## ChatGPT
Skills trong ChatGPT hiện dành cho gói Business / Enterprise / Edu (trang trợ giúp OpenAI, 2026-12-10). Gói Free/Plus: dùng PROMPT.md.

## Muốn tự động hóa
Cần kết nối (email, ngân hàng, sàn, phần mềm kế toán) và người phụ trách kỹ thuật. Mỗi skill có mục "Bước tiếp theo". Có thể phát sinh phí model AI, hạ tầng, nhà cung cấp API, dịch vụ triển khai.

## Dữ liệu của bạn
Script chạy trên máy bạn, không gửi dữ liệu đi. Khi dùng qua chat, file được gửi tới nhà cung cấp AI — chỉ dùng dữ liệu doanh nghiệp đã cho phép.
