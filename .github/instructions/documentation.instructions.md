---
applyTo: "README.md,KNOWLEDGE.md"
---

# Tài liệu README và KNOWLEDGE

## Quy trình trước khi sửa

- Đọc mục lục ở đầu tài liệu trước khi đọc chi tiết. Xác định đúng section hiện có, phạm vi người đọc và mức sâu kỹ thuật; không chèn thông tin mới vào section kế cận chỉ vì thuận tay.
- Nếu nội dung chưa có section phù hợp, tạo heading và cập nhật mục lục ngay trong cùng thay đổi.
- Sau khi đổi heading, kiểm tra lại mục lục, liên kết neo và chạy `git -c core.whitespace=cr-at-eol diff --check` để không coi ký hiệu kết thúc dòng CRLF của README là khoảng trắng thừa.

## Phân vai tài liệu

- [README.md](../../README.md) dùng ngôn ngữ tự nhiên, thiên về tính năng và trải nghiệm; người đọc chính là người dùng. Ưu tiên giải thích “có gì, dùng thế nào, số liệu nghĩa là gì, giới hạn nào cần biết”. Tránh tên bảng, RPC, khóa storage và chi tiết migration nếu không cần cho người dùng.
- [KNOWLEDGE.md](../../KNOWLEDGE.md) dùng ngôn ngữ kỹ thuật; người đọc chính là developer và kỹ thuật viên. Lưu hợp đồng triển khai, ranh giới dữ liệu, luồng xử lý, bất biến, quyền truy cập và checklist đã xác minh.
- Khi quan hệ hoặc thuật toán khó đọc, KNOWLEDGE có thể dùng sơ đồ Mermaid và bảng so sánh nếu chúng giúp tra cứu nhanh hơn; không dùng hình minh họa chỉ để trang trí.
- Giữ một nguồn chân lý cho mỗi ý: README mô tả ý nghĩa ở mức người dùng và liên kết tới KNOWLEDGE khi cần chi tiết; KNOWLEDGE chứa cơ chế kỹ thuật và không lặp văn diễn giải hướng người dùng.
