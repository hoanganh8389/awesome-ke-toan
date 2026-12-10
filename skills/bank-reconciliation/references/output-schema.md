# Dữ liệu ra (`awesome-ke-toan/bank-reconciliation-result@1`)

- `summary`: số dòng mỗi bên chia theo khớp / mơ hồ / lệch; `matches_by_confidence`; `window_days`; `every_transaction_counted_once`; `period`.
- `balances.bank|book`: `opening`, `closing`, `method`.
- `reconciliation_statement`: `bank_closing`, `book_closing`, `difference`, `opening_difference`, `items_on_bank_not_in_book`, `items_in_book_not_on_bank`, `unexplained`, `formula` (null khi thiếu số dư đầu kỳ của một bên).
- `matches[]`: `match_id`, `type` (`1:1`, `1:n`, `n:1`), `confidence` (`high|medium|low`), `rule`, `bank_ids`, `book_ids`, `amount`, `max_date_gap_days`.
- `ambiguous[]`: `group_id`, `amount`, `bank_ids`, `book_ids`, `reason`.
- `exceptions[]`: `side`, `id`, `date`, `amount`, `description`, `reference`, `category`, `suggestion`.
- `issues[]`: `code` (`COLUMN_NOT_FOUND`, `BAD_DATE`, `BAD_AMOUNT`, `BOTH_IN_AND_OUT`, `ZERO_AMOUNT`, `BALANCE_ROW_MISMATCH`, `CLOSING_MISMATCH`, `UNEXPLAINED_DIFFERENCE`, `INTERNAL_BUCKET_ERROR`), `severity`, `message`.
- `assumptions[]`: cột đã nhận ra, số được hiểu là hàng nghìn.
- `approval_status`.

ID giao dịch: `bank-L<dòng>` / `book-L<dòng>` theo số dòng trong file CSV (dòng 1 là tiêu đề) để truy về chứng từ gốc. Số tiền là chuỗi thập phân có dấu.
