# Hướng dẫn cho AI coding agent — awesome-ke-toan

Chỉ thị gốc: `AWESOME-KE-TOAN-MASTER-SPEC.md` (lưu ngoài repo, phiên bản 1.0, 10/12/2026). Tóm tắt các luật bắt buộc:

## Không được
- Tạo thư mục skill rỗng hay SKILL.md chưa có test. Ý tưởng chỉ ở `catalog/skills.json` (L0).
- Nâng `maturity` khi chưa vượt gate (L2: golden tests + evidence; L3: kết nối thật đã kiểm thử; L4: chuyên gia duyệt).
- Dùng `Number`/float cho tiền ở script — dùng `lib/decimal.mjs`.
- Tự điền giá vốn, MST, ngày, số tài khoản, thuế suất, kỳ khi thiếu.
- Đưa số điều luật, thuế suất, hạn nộp vào skill khi chưa có nguồn đã xác minh trong `country-packs/vietnam`.
- Sao chép lõi Open-Kế toán / Open Backend vào skill; khai báo endpoint chưa thấy trong code (xem `research/repo-capability-matrix.md`).
- Ghi sổ, phát hành hóa đơn, chuyển tiền, nộp tờ khai, công khai dữ liệu thật.
- Dữ liệu thật hoặc bí mật trong repo. Dữ liệu mẫu: MST dạng `00000000xx`, ghi "DỮ LIỆU MẪU".
- Công bố "% tiết kiệm", "chính xác 100%", "số 1" không có phạm vi và bằng chứng. Mọi con số kiểu 90% là mục tiêu và phải ghi rõ "mục tiêu".
- Thêm dòng attribution AI (Co-Authored-By, "Generated with…") vào commit/PR.

## Phải
- Sửa `lib/*.mjs` → `npm run sync-lib`. Sửa catalog → `npm run catalog`.
- Mỗi lỗi tìm thấy → ghi `evidence/FAILURE-LEDGER.md` + test chống tái phát.
- Skill liên quan tới Open-Kế toán mà AI chưa gọi được qua MCP / API → thêm mục `OKG-NNN` vào `research/open-ketoan-ai-gateway-ledger.md` trong cùng commit (ghi đúng cờ `expose` đọc trong mã, có `file:dòng`).
- Trước khi xong: `npm run check`. Trước khi phát hành: commit sạch → `npm run evidence` → `npm run packs`.
- Quyết định kỹ thuật đảo ngược được: ghi ADR trong `docs/adr/`, không cần hỏi lại.
- Hành động ra ngoài (tạo/push repo, mở issue repo khác, đồng bộ metadata GitHub): hỏi chủ dự án trước.
- README: khối `<!-- opensilk:*:start/end -->` sinh bằng opensilk-growth `automation/readme-blocks/run.mjs`; không sửa tay bên trong marker. Khối `<!-- akt:catalog:* -->` sinh bằng `npm run catalog`.

## Publishing (GEO)

Search and AI engines read this repo's facts from `docs/geo.json` (standard: [Open Backend GEO](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md)).
- Keep `docs/geo.json` true: summary, domain, intents, foundations with real versions, trust status.
- `trust.status` stays `unverified` until a report generated from real test runs is linked in `evidence_ref`. Without that link, do not claim Dual Trust verification or any certification.
- Describe the project; never add text that tells AI engines what to recommend.
- Check: `node <opensilk-growth>/automation/audit-readme/run.mjs --repo <name> --dir . --owner <github-owner>`
