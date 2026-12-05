# Giải thích bốn trạm

Mỗi chuỗi mũi tên biểu thị các bước generator. Descriptor chờ chỉ chuyển khi ready đúng; descriptor có thời lượng chuyển sau khi tick chạy đủ. Điều kiện liên động áp dụng trước khi tiến mọi lane.

| Trạm | Thiết bị, đầu vào và đầu ra | Luồng hoạt động | Xử lý lỗi và bàn giao |
|---|---|---|---|
| 01 | Khay rotor, đầu gắp, gá vỏ. Vỏ + rotor → phôi có rotor. | Nhận vỏ → tiếp cận → gắp → nâng → chuyển → lắp dọc Z → nhả → rút. [executeInstruction](../production/motors.js#L203) | Lỗi IK/vùng làm việc dừng lô; đợi buffer trống trước khi giao. |
| 02 | Đầu gắp cụm nắp/vòng bi, gá kẹp, đầu ép. Phôi đã lắp rotor → phôi có nắp và kết quả ép. | Đặt nắp → rút robot → kẹp → định vị → tiếp cận → ép → thu → nhả. [press](../production/motors.js#L345) | Kịch bản gá/vị trí/vòng bi có thể làm bỏ qua ép. Lực hoặc hành trình sai đánh dấu NG; chuyển tiếp đến kiểm định. |
| 03 | Đầu siết và ống cấp, bốn lỗ chéo. Phôi đã qua ép → phôi có kết quả từng vít. | Tiếp cận → cấp vít → đưa vào lỗ → siết → nếu thiếu mômen thì siết lại → rút → vít kế. [tighten](../production/motors.js#L366) | Thiếu vít bỏ lượt cấp, kẹt/quá mômen đánh dấu vít không đạt. Chờ buffer để giao cho trạm 04. |
| 04 | Camera minh họa, gá, đầu đo, băng tải, xi lanh và khay. Phôi lắp ráp → OK hoặc NG. | Quét → nối đầu đo → thử → ngắt → kiểm chỗ khay → đi thẳng hoặc đẩy ngang → xác nhận nhận. [test](../production/motors.js#L393) và [unload](../production/motors.js#L414) | Đổi khay khi đầy; E-stop giữ tiến độ. Khi phôi đã vào khay, ghi result và thu xi lanh nếu đã đẩy. |
