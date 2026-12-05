# Chỉ mục mã nguồn

| Chức năng | Tên file | Tên hàm | Dòng code | Ý nghĩa |
|---|---|---|---:|---|
| Ánh xạ | `production/motors.js` | `motorRoute / stationCode` | [4](../production/motors.js#L4) | Thứ tự công nghệ [2,1,3,0] theo ID ô nội bộ. |
| FK | `robot/engine.js` | `kinematics` | [8](../robot/engine.js#L8) | Nhân các phép quay theo trục local để cập nhật basis, rồi cộng véc-tơ chiều dài từng khâu đã đổi sang hệ ô. Trả points, frames, basis và tip. |
| IK giải tích | `robot/runtime.js` | `solve / solveRobotPose` | [69](../robot/runtime.js#L69) | Từ độ với ngang và cao độ TCP, dùng định luật cos: cos khuỷu = (d²+h²−L₁²−L₂²)/(2L₁L₂). Thử hai hướng và hai nhánh khuỷu; chọn nghiệm trong giới hạn có tổng bình phương đổi góc nhỏ nhất. |
| IK jog | `robot/runtime.js` | `solvePosition` | [66](../robot/runtime.js#L66) | Thử nhiều tư thế khởi tạo, giảm bước dò theo từng khớp để giảm bình phương sai số FK. |
| MoveJ | `production/motors.js` | `MotorOrder.move` | [304](../production/motors.js#L304) | Nội suy q = q₀+(q₁−q₀)(3t²−2t³) và kiểm tra các mẫu. |
| MoveL | `production/motors.js` | `MotorOrder.moveLinear` | [315](../production/motors.js#L315) | Nội suy TCP thẳng theo smoothstep, giải IK theo tư thế trước và kiểm sai số, hướng, độ nhảy góc. |
| Va chạm | `production/motors.js` | `crossesBelt / validatePose` | [21](../production/motors.js#L21) | Giao khoảng tham số trên ba trục để kiểm đoạn tâm khâu với hộp bao băng tải. Phạm vi gồm giới hạn khớp và miền làm việc; chưa kiểm mesh toàn cảnh. |
| Khởi tạo lô | `production/motors.js` | `MotorOrder.start` | [126](../production/motors.js#L126) | Tạo phôi theo ID, trạng thái bốn trạm và generator theo thứ tự công nghệ. |
| FSM và buffer | `production/motors.js` | `MotorOrder.process` | [146](../production/motors.js#L146) | Generator yield descriptor chờ hoặc thao tác có thời lượng. Giữ chỗ bằng reserved, sau khi chuyển xong mới ghi phôi vào buffer một chỗ. |
| Trạm 01 | `production/motors.js` | `executeInstruction` | [203](../production/motors.js#L203) | Cấp rotor, gắp tại khay, mang theo TCP và xác nhận lắp tại điểm công nghệ. |
| Trạm 02 | `production/motors.js` | `press` | [345](../production/motors.js#L345) | Đo lực mô phỏng bằng đỉnh lực nhân tiến độ lũy thừa 1,7; đánh giá bằng lực tối đa và hành trình. |
| Trạm 03 | `production/motors.js` | `tighten` | [366](../production/motors.js#L366) | Cấp vít theo thứ tự chéo; ghi góc và mômen. Mômen ở lượt đầu tỷ lệ với bình phương tiến độ; có lượt siết lại nếu thấp. |
| Kiểm định | `production/motors.js` | `test` | [393](../production/motors.js#L393) | RPM, dòng, rung phụ thuộc lỗi vòng bi, trạng thái ép và vít; so ngưỡng và tình trạng linh kiện để quyết định. |
| Phân loại | `production/motors.js` | `unload` | [414](../production/motors.js#L414) | Kiểm tra khay; phôi OK đi thẳng, phôi NG đẩy ngang. Trong pha đẩy, Y mặt đẩy bằng Y phôi cộng độ lệch tiếp xúc. Xác nhận vị trí trước khi tăng đếm. |
| Pipeline và khóa | `production/motors.js` | `MotorOrder.tick` | [468](../production/motors.js#L468) | Duyệt từ đầu ra về đầu vào, nhiều lane tiến trong một tick. Kiểm tra cửa, E-stop, servo, AUTO và lỗi trước khi tăng đồng hồ. |
| Phục hồi | `production/motors.js` | `MotorOrder.togglePause` | [500](../production/motors.js#L500) | Tiếp tục khi người vận hành ra lệnh và điều kiện liên động đã đạt. |
| E-stop HMI | `ui/app.js` | `motorEstop.onclick` | [337](../ui/app.js#L337) | Bật hoặc nhả dừng khẩn toàn dây chuyền. |
| TEACH | `robot/runtime.js` | `LabRuntime.setMode / setServo` | [105](../robot/runtime.js#L105) | Quy định chế độ, servo và giới hạn tốc độ khi thực hành. |
| Nút thắt | `production/motors.js` | `MotorOrder.bottleneck` | [120](../production/motors.js#L120) | So sánh thời gian robot, máy và trung chuyển trên số phôi đã bàn giao. |
| KPI | `production/motors.js` | `MotorOrder.report` | [504](../production/motors.js#L504) | Năng suất = 3600 × (OK+NG)/thời gian lô; utilization = thời gian robot bận/thời gian lô; meanCycle là trung bình các chu kỳ công nghệ. |
| Đồ thị | `ui/app.js` | `drawMotorCharts` | [357](../ui/app.js#L357) | Vẽ Gantt, lực, mômen và kết quả kiểm định. |
| Local/World | `simulation/motor-scene.js` | `renderMotors` | [119](../simulation/motor-scene.js#L119) | Đổi local sang world bằng LAB_LAYOUT; trung chuyển nội suy giữa hai đầu mút trong world. |
| Mặc định | `production/station-programs.js` | `stageDefaults` | [14](../production/station-programs.js#L14) | Bốn chương trình mặc định cùng tập lệnh với bản chỉnh sửa. |
| Phân tích cú pháp | `production/station-programs.js` | `compileStation` | [32](../production/station-programs.js#L32) | Kiểm tra tham số, điểm, cấu trúc REPEAT và giữ số dòng gốc. |
| Kiểm tra và dạy điểm | `production/motors.js` | `validateProgram` | [73](../production/motors.js#L73) | Kiểm miền làm việc, nghiệm IK, sáu góc và dữ liệu TCP. |
| Chạy riêng | `production/motors.js` | `practiceProcess` | [172](../production/motors.js#L172) | Cấp phôi mẫu cho một trạm. |
| Bộ thực thi | `production/motors.js` | `executeProgram` | [184](../production/motors.js#L184) | Duyệt câu lệnh, quản lý STEP và tiến trình theo số dòng. |
| Giao diện | `ui/programming-ui.js` | `initializeProgramming` | [2](../ui/programming-ui.js#L2) | Bản nháp, bản đã lưu, bản thực thi, Teach Pendant và nhập/xuất. |
