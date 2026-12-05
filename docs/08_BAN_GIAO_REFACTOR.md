# Bàn giao tổ chức mã nguồn V8

Bản sao 51 tệp trước khi chỉnh sửa nằm tại `C:/Users/ASUS/AppData/Local/Temp/HCMUT-V8-before-refactor-20261204-222130`. Bản sao V7, thư viện bên thứ ba, tài nguyên và ảnh nghiệm thu vẫn ở vị trí đã có.

- **Di chuyển:** 27 tệp mã nguồn, stylesheet và bộ thử. Xem [cây trước/sau và ánh xạ từng nhóm](02_CAU_TRUC_CHUONG_TRINH.md).
- **Tách tệp:** 0. Các chương trình trạm giữ cùng MotorOrder vì sử dụng lane, phôi, runtime và trạng thái an toàn chung. Script thực hành giữ cơ chế nạp cổ điển và thứ tự đăng ký globals.
- **Bổ sung comment:** core/bootstrap.js, robot/engine.js, robot/runtime.js, production/motors.js, simulation/room.js, simulation/motor-scene.js, ui/app.js.
- **Đường dẫn:** cập nhật HTML, import ES module, đường dẫn fixture/import/read trong kiểm thử và lệnh npm. Các dòng thực thi trùng khớp bản sao sau khi chuẩn hóa đường dẫn và bỏ comment mới. Giữ nguyên nội dung Start-Lab.bat, serve-lab.py và package-lock.json.
- **Dọn dẹp:** không thấy tệp v8-browser.tmp.cjs trên đĩa ở thời điểm sao lưu. Giữ tài liệu cũ, báo cáo và ảnh hiện có.

## Kiểm tra trước và sau

Cả hai bản đều đạt 7 bộ kiểm thử. Thời gian và số lượng dưới đây lấy từ các lô độc lập với bước 0,05 s trong bộ thử Node.

| Lô V8 | Trước (s) | Sau (s) | OK/NG |
|---|---:|---:|---:|
| 1 cân bằng | 47,65 | 47,65 | 1/0 |
| 12 cân bằng | 192,75 | 192,75 | 10/2 |
| 24 cân bằng | 349,95 | 349,95 | 20/4 |
| 24 toàn NG | 365,40 | 365,40 | 0/24 |

Chrome WebGL nạp trực tiếp bằng serve-lab.py. Chạy 1 OK, 1 NG, 12 hỗn hợp và 24 hỗn hợp trong cùng phiên; các lô hoàn tất đủ sản lượng và đủ lượt ở mỗi trạm. Kiểm tra mặt đẩy tiếp xúc đúng offset, E-stop giữ nguyên tiến độ và pose đầu ra, sau đó nhả và bật servo để tiếp tục. Console/HTTP ghi nhận 0 lỗi trong lượt chạy này. Thời gian của các lô liên tiếp trong trình duyệt dùng tư thế cuối của lô trước, nên bảng đối chiếu dùng các lô Node khởi tạo độc lập. AUTO/TEACH, chương trình độc lập và hồi quy UI được kiểm tra bởi các bộ thử Node/DOM hiện có.

## Bắt đầu đọc

[Tổng quan](01_TONG_QUAN_HE_THONG.md) → [Luồng nạp](02_CAU_TRUC_CHUONG_TRINH.md) → [FSM, FK/IK và KPI](03_GIAI_THICH_THUAT_TOAN.md) → [Bốn trạm](04_GIAI_THICH_4_TRAM.md). Trước khi báo cáo, dùng [kịch bản 5/10 phút](06_HUONG_DAN_THUYET_TRINH.md), [câu hỏi phản biện](05_CAU_HOI_PHAN_BIEN.md) và [chỉ mục đến từng dòng](07_CODE_INDEX.md).
