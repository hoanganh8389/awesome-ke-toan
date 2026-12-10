# Đóng góp

## Chuyên gia kế toán, thuế, setup — không cần biết code
Mở issue theo mẫu **"Đóng góp quy trình (chuyên gia)"** và mô tả:
1. Việc cần làm (ai làm, khi nào, bao lâu một lần).
2. Dữ liệu vào (file gì, cột gì) — **dùng dữ liệu đã làm giả**, không dán dữ liệu thật.
3. Các bước bạn đang làm tay, công thức.
4. Lỗi hay gặp và cách phát hiện.
5. Khi nào phải dừng lại hỏi / xin duyệt.
6. Kết quả mong muốn và cách tự kiểm tra.
7. Căn cứ (văn bản, điều khoản, ngày hiệu lực) nếu liên quan luật.

Maintainer (có AI hỗ trợ) chuyển thành SKILL.md + test, gửi lại bạn duyệt. Bạn được ghi tên tác giả/người duyệt **nếu đồng ý**; có thể kèm link hồ sơ tự nguyện. Dịch vụ trả phí của bạn (setup, đào tạo) được giới thiệu ở mục riêng, tách bạch với nội dung miễn phí.

## Nhà phát triển
- Đọc [docs/SKILL-STANDARD.md](docs/SKILL-STANDARD.md) và [AGENTS.md](AGENTS.md).
- Một PR = một skill hoặc một thay đổi có ý nghĩa; `npm run check` phải xanh.
- Giá trị mong đợi trong `tests/golden.mjs` tính tay hoặc từ nguồn độc lập, **không** chép từ output của script đang kiểm thử.
- Skill upstream tốt sẵn có: ưu tiên dẫn link + hướng dẫn Việt Nam thay vì viết lại; tôn trọng giấy phép và ghi công.

## Ghi công
Không xóa tên tác giả khi chỉnh sửa/fork. Không đưa bí quyết hay dữ liệu doanh nghiệp khi chưa có quyền.
