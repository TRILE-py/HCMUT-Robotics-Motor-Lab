# Giải thích thuật toán

| Chủ đề | Vị trí | Nguyên lý |
|---|---|---|
| Ánh xạ | [`motorRoute / stationCode` · `production/motors.js:4`](../production/motors.js#L4) | Thứ tự công nghệ [2,1,3,0] theo ID ô nội bộ. |
| FK | [`kinematics` · `robot/engine.js:8`](../robot/engine.js#L8) | Nhân các phép quay theo trục local để cập nhật basis, rồi cộng véc-tơ chiều dài từng khâu đã đổi sang hệ ô. Trả points, frames, basis và tip. |
| IK giải tích | [`solve / solveRobotPose` · `robot/runtime.js:69`](../robot/runtime.js#L69) | Từ độ với ngang và cao độ TCP, dùng định luật cos: cos khuỷu = (d²+h²−L₁²−L₂²)/(2L₁L₂). Thử hai hướng và hai nhánh khuỷu; chọn nghiệm trong giới hạn có tổng bình phương đổi góc nhỏ nhất. |
| IK jog | [`solvePosition` · `robot/runtime.js:66`](../robot/runtime.js#L66) | Thử nhiều tư thế khởi tạo, giảm bước dò theo từng khớp để giảm bình phương sai số FK. |
| MoveJ | [`MotorOrder.move` · `production/motors.js:304`](../production/motors.js#L304) | Nội suy q = q₀+(q₁−q₀)(3t²−2t³) và kiểm tra các mẫu. |
| MoveL | [`MotorOrder.moveLinear` · `production/motors.js:315`](../production/motors.js#L315) | Nội suy TCP thẳng theo smoothstep, giải IK theo tư thế trước và kiểm sai số, hướng, độ nhảy góc. |
| Va chạm | [`crossesBelt / validatePose` · `production/motors.js:21`](../production/motors.js#L21) | Giao khoảng tham số trên ba trục để kiểm đoạn tâm khâu với hộp bao băng tải. Phạm vi gồm giới hạn khớp và miền làm việc; chưa kiểm mesh toàn cảnh. |
| Khởi tạo lô | [`MotorOrder.start` · `production/motors.js:126`](../production/motors.js#L126) | Kiểm tra và chụp bản chương trình đã lưu, tạo phôi theo ID rồi khởi tạo tiến trình cho bốn trạm. |
| FSM và buffer | [`MotorOrder.process` · `production/motors.js:146`](../production/motors.js#L146) | Generator yield descriptor chờ hoặc thao tác có thời lượng. Giữ chỗ bằng reserved, sau khi chuyển xong mới ghi phôi vào buffer một chỗ. |
| Biên dịch | [`compileStation` · `production/station-programs.js:32`](../production/station-programs.js#L32) | Kiểm tra lệnh, tham số và tên điểm theo trạm. Mở rộng REPEAT và giữ số dòng gốc. |
| Thực thi | [`executeProgram` · `production/motors.js:184`](../production/motors.js#L184) | Gọi thao tác chuyển động hoặc thiết bị theo từng lệnh. STEP tạm dừng trước lệnh kế tiếp trong chế độ chạy riêng. |
| Trạm 01 | [`executeInstruction` · `production/motors.js:203`](../production/motors.js#L203) | Cấp rotor tại khay, gắp sau khi đến PICK_CONTACT bằng MOVEL và xác nhận lắp tại ASSEMBLY_CONTACT. |
| Trạm 02 | [`press` · `production/motors.js:345`](../production/motors.js#L345) | Đo lực mô phỏng bằng đỉnh lực nhân tiến độ lũy thừa 1,7; đánh giá bằng lực tối đa và hành trình. |
| Trạm 03 | [`tighten` · `production/motors.js:366`](../production/motors.js#L366) | Chương trình mặc định cấp vít theo thứ tự chéo; ghi góc và mômen. Mômen ở lượt đầu tỷ lệ với bình phương tiến độ; có lượt siết lại nếu thấp. |
| Kiểm định | [`test` · `production/motors.js:393`](../production/motors.js#L393) | RPM, dòng, rung phụ thuộc lỗi vòng bi, trạng thái ép và vít; so ngưỡng và tình trạng linh kiện để quyết định. |
| Phân loại | [`unload` · `production/motors.js:414`](../production/motors.js#L414) | Kiểm tra khay; phôi OK đi thẳng, phôi NG đẩy ngang. Trong pha đẩy, Y mặt đẩy bằng Y phôi cộng độ lệch tiếp xúc. Xác nhận vị trí trước khi tăng đếm. |
| Pipeline và khóa | [`MotorOrder.tick` · `production/motors.js:468`](../production/motors.js#L468) | Duyệt từ đầu ra về đầu vào, nhiều lane tiến trong một tick. Kiểm tra cửa, E-stop, servo, AUTO và lỗi trước khi tăng đồng hồ. |
| Phục hồi | [`MotorOrder.togglePause` · `production/motors.js:500`](../production/motors.js#L500) | Tiếp tục khi người vận hành ra lệnh và điều kiện liên động đã đạt. |
| E-stop HMI | [`motorEstop.onclick` · `ui/app.js:337`](../ui/app.js#L337) | Bật hoặc nhả dừng khẩn toàn dây chuyền. |
| TEACH | [`LabRuntime.setMode / setServo` · `robot/runtime.js:105`](../robot/runtime.js#L105) | Quy định chế độ, servo và giới hạn tốc độ khi thực hành. |
| Nút thắt | [`MotorOrder.bottleneck` · `production/motors.js:120`](../production/motors.js#L120) | So sánh thời gian robot, máy và trung chuyển trên số phôi đã bàn giao. |
| KPI | [`MotorOrder.report` · `production/motors.js:504`](../production/motors.js#L504) | Năng suất = 3600 × (OK+NG)/thời gian lô; utilization = thời gian robot bận/thời gian lô; meanCycle là trung bình các chu kỳ công nghệ. |
| Đồ thị | [`drawMotorCharts` · `ui/app.js:357`](../ui/app.js#L357) | Vẽ Gantt, lực, mômen và kết quả kiểm định. |
| Local/World | [`renderMotors` · `simulation/motor-scene.js:119`](../simulation/motor-scene.js#L119) | Đổi local sang world bằng LAB_LAYOUT; trung chuyển nội suy giữa hai đầu mút trong world. |
