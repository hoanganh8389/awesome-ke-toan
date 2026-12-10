# Awesome Accounting Vietnam — 100 accounting jobs AI can do

[Tiếng Việt](README.md) · **English**

An open library of **AI Skills for Vietnamese accountants and business owners**, focused on **retail and e-commerce accounting**: reading e-invoices, bank reconciliation, cost of goods, inventory, bundles, POS, marketplace settlement, COD, period close. Works with Claude, ChatGPT and other AI agents — **tested, with evidence**, not just a prompt list. Vietnamese is the primary language; this page is for international readers and AI discovery.

> The library is free (MIT). AI model usage, hosting, API providers and implementation services cost extra.

<!-- opensilk:value:start -->
<!-- opensilk:value:end -->

## Released skills

<!-- akt:catalog:start -->
| # | Skill | Việc làm được | Dùng ngay |
|---|---|---|---|
| 001 | [Invoice reader](skills/invoice-reader/README.vi.md) | Đọc hóa đơn XML/PDF/ảnh thành bảng dữ liệu | [Prompt](skills/invoice-reader/PROMPT.md) · [Skill](skills/invoice-reader/SKILL.md) |
| 033 | [Tet gift box builder](skills/tet-gift-box-builder/README.vi.md) | Giỏ quà Tết: định mức, giá vốn, số bộ tối đa, giá bán | [Prompt](skills/tet-gift-box-builder/PROMPT.md) · [Skill](skills/tet-gift-box-builder/SKILL.md) |
| 052 | [Bank reconciliation](skills/bank-reconciliation/README.vi.md) | Đối soát sao kê ngân hàng với sổ tiền gửi | [Prompt](skills/bank-reconciliation/PROMPT.md) · [Skill](skills/bank-reconciliation/SKILL.md) |

**Tiến độ:** 3/100 skill đạt L2 · 97 đang ở L0 (ý tưởng đã chấm điểm). Danh mục đầy đủ: [docs/CATALOG.md](docs/CATALOG.md).
<!-- akt:catalog:end -->

"L2" means: synthetic sample data, golden cases with hand-computed expected results, every critical case passing, and an Evidence Ledger record. Only the **Node.js script path** is tested; use through the Claude or ChatGPT interfaces is not yet tested automatically. No accounting expert review yet (`review_pending`).

## How to use
- **No code:** open a skill, copy its `PROMPT.md` into any AI chat, attach your files (try the synthetic samples first).
- **Claude Skills:** download `<skill>-<version>.zip` from Releases and upload it to Claude with code execution enabled.
- **Command line:** `node skills/<skill>/scripts/<script>.mjs …` (Node.js ≥ 22, no dependencies).

ChatGPT Skills are currently limited to Business / Enterprise / Edu plans (OpenAI help center, read 2026-12-10); other plans use the prompt fallback.

## Principles
AI reasons. Skills guide. Engines compute. Ledgers record. Evidence proves. The current skills are **read-only**; missing data is reported, never guessed; ambiguous matches go to a human; money uses exact decimals; tax rules come only from verified sources with effective dates.

## Roadmap
20 skills (v0.1) → 50 (v0.2) → 100 (v1.0); only L2 skills count. See [ROADMAP.md](ROADMAP.md), [catalog](docs/CATALOG.md) and the [Phase 0 report](research/PHASE-0-REPORT.md).

<!-- opensilk:scoreboard:start -->
<!-- opensilk:scoreboard:end -->

<!-- opensilk:ecosystem:start -->
<!-- opensilk:ecosystem:end -->

<!-- opensilk:footer:start -->
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
<!-- opensilk:contact:end -->
