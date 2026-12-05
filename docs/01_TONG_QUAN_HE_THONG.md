# Tổng quan hệ thống

HCMUT Robotics Digital Lab V8 mô phỏng dây chuyền lắp ráp và kiểm định động cơ điện. Người vận hành đặt số phôi, theo dõi bốn robot Yaskawa 6 bậc tự do và truy vết kết quả theo ID.

| Trạm | ID ô | Nhiệm vụ |
|---|---:|---|
| 01 | 2 | Lấy rotor từ khay và lắp dọc trục vào vỏ có stator/vòng bi dưới |
| 02 | 1 | Lắp cụm nắp/vòng bi, kẹp và ép |
| 03 | 3 | Cấp vít tự động và siết theo thứ tự chéo |
| 04 | 0 | Kiểm định điện/cơ và đưa phôi tới khay OK hoặc NG |

Ba bộ đệm một chỗ nối các công đoạn. Các trạm thực hiện thao tác song song khi có phôi và tài nguyên. Mô hình Three.js đọc vị trí, tư thế và trạng thái thiết bị do bộ điều phối sinh ra. Robot Studio dùng bộ thực thi Lab Script độc lập cho bài thực hành.
