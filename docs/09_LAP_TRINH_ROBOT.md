# Lập trình bốn robot dây chuyền

## Chạy và chỉnh sửa

1. Mở Lab qua `Start-Lab.bat`. Bấm **Lập trình robot** và chọn **ROBOT 01–04**. Mỗi tab có bản nháp riêng.
2. Thử thay `SPEED PANEL` thành `SPEED 60` rồi thêm `WAIT 2` ngay dưới. Bấm **Kiểm tra** để xem lỗi theo dòng và **Lưu chương trình** để áp dụng.
3. Bấm **STEP** để chạy từng lệnh hoặc **Chạy riêng** để chạy robot đang chọn. Hệ thống cấp một phôi mẫu có sẵn công đoạn trước đó. Robot 04 vẫn thử và phân loại phôi trong phiên chạy riêng.
4. Dấu ▶ chỉ dòng hoạt động, ✓ chỉ dòng đã chạy, ! chỉ lỗi. Bảng theo dõi hiển thị trạng thái, lý do chờ, ID phôi, thời gian lệnh, góc khớp và TCP. **Xem bản thực thi** mở bản chụp từ lúc bắt đầu.
5. Dùng **Tạm dừng**, **Tiếp tục**, **Dừng** và **Đặt lại**. Khi có liên động, khôi phục cửa, E-stop và servo trước khi tiếp tục. Việc lưu hoặc khôi phục cần đợi chu trình kết thúc hoặc đã dừng.
6. Chọn số động cơ trong **Điều khiển đơn hàng** rồi bấm **Chạy 4 trạm**. Nút **Chạy đơn hàng** cũng dùng các bản đã lưu và hỗ trợ chế độ so sánh tuần tự.

## Lệnh mô phỏng

Đây là ngôn ngữ mô phỏng của project. Yaskawa INFORM dùng cú pháp và bộ điều khiển riêng. Từ khóa và tên điểm nhận chữ hoa hoặc chữ thường. Ký tự `#` mở chú thích.

| Lệnh | Robot | Tác dụng |
|---|---|---|
| `WAIT PART` | 01–04 | Lệnh mở đầu. MotorOrder cấp phôi vào đồ gá trước khi chạy mã công nghệ. |
| `HOME`, `MOVEJ HOME` | 01–04 | Nội suy góc khớp về HOME. |
| `MOVEJ TÊN_ĐIỂM` | 01–04 | Dùng góc đã dạy hoặc nghiệm IK của TCP, rồi nội suy góc khớp. |
| `MOVEL TÊN_ĐIỂM` | 01–04 | Giải IK dọc đường TCP thẳng và kiểm tra hướng, sai số, tính liên tục. |
| `SPEED 10` … `SPEED 200`, `SPEED PANEL` | 01–04 | Điều chỉnh tốc độ theo phần trăm hoặc theo thanh tốc độ. |
| `WAIT 0` … `WAIT 60` | 01–04 | Chờ theo giây mô phỏng. Số thập phân dùng dấu chấm. |
| `PREPARE ROTOR`, `PREPARE CAP` | 01, 02 tương ứng | Cấp linh kiện tại khay. |
| `GRIP OPEN`, `GRIP CLOSE` | 01, 02 | Mở hoặc đóng đầu gắp. Để gắp linh kiện đã cấp, robot cần đến điểm lấy bằng MOVEL. |
| `INSERT ROTOR`, `PLACE CAP` | 01, 02 tương ứng | Xác nhận đã gắp và đã đến điểm lắp bằng MOVEL trước khi lắp và nhả. |
| `CHECK ALIGNMENT` | 01 | Ghi trạng thái lắp rotor. |
| `CLAMP ON`, `PRESS START`, `CLAMP OFF` | 02 | Kẹp, chạy ép và thu đầu ép, đưa cụm ép về vị trí đỗ rồi nhả kẹp. Máy ép cần nắp, HOME, kẹp và xác nhận vị trí. |
| `CHECK FORCE`, `CHECK STROKE` | 02 | Ghi lực và hành trình đã đo. |
| `SCREW 1` … `SCREW 4`, `CHECK TORQUE` | 03 | Định vị, cấp vít, đưa đầu siết tới lỗ, siết, siết lại khi thiếu mômen và rút đầu siết. CHECK ghi số vít đạt. |
| `CAMERA SCAN` | 04 | Kiểm tra trạng thái linh kiện mô phỏng tại một điểm quan sát. |
| `MOTOR TEST 3` | 04 | Kết nối, thử động cơ 3 giây, đo RPM/dòng/rung và ngắt đầu đo. Cho phép 0.1 đến 30 giây. |
| `CHECK SPEED`, `CHECK CURRENT`, `CHECK VIBRATION`, `CHECK QUALITY` | 04 | Ghi kết quả đo và kiểm định. |
| `REPEAT n` … `END` | 01–04 | Lặp 1 đến 20 lần, tối đa 3 cấp và 512 lệnh sau khi mở rộng. |
| `TRANSFER NEXT`, `SORT OK_NG` | 01–03, 04 tương ứng | Kết thúc chương trình. MotorOrder giữ chỗ buffer và bàn giao, hoặc vận hành phân loại. |

Robot 03 mặc định siết chéo **1 → 3 → 2 → 4**. Có thể đổi thứ tự. Bộ phân tích báo lỗi nếu lặp vít. Nếu bỏ sót vít, EOL nhận trạng thái thực tế và xếp phôi vào NG. Đường cong trong báo cáo V8 đánh số theo thứ tự chéo mặc định, tương ứng vít chương trình 1, 3, 2, 4.

## Dạy điểm và lưu trữ

- Mở **Điểm công tác và TEACH**, nhập tên điểm rồi bấm **Mở Teach Pendant**. Tên bắt đầu bằng chữ cái. Phần còn lại có thể gồm chữ cái, chữ số và gạch dưới.
- Dùng jog hoặc thanh trượt khớp. Khi robot dừng, bấm **Ghi TCP + 6 khớp vào dây chuyền**. Có thể nhập XYZ theo mm rồi bấm **Ghi tọa độ vào bản nháp** để dùng IK cho điểm mới.
- Quay về **Lập trình robot**, dùng điểm trong MOVEJ hoặc MOVEL, lưu rồi chuyển robot về **AUTO**. Dùng **Cân bằng tốc độ** nếu cần đặt lại 100/100/150/100% sau TEACH.
- `HOME`, `PICK_CONTACT`, `ASSEMBLY_CONTACT` gắn với cơ khí. Các điểm khác có thể chỉnh. Quỹ đạo vẫn được kiểm tra khi chạy, kể cả khi điểm đích đã hợp lệ.
- **Khôi phục điểm mặc định** đặt lại điểm trong bản nháp. **Khôi phục mặc định** đặt lại mã và điểm đã lưu của tab. **Xuất JSON** mang theo mã và điểm. Khi nhập TXT, bộ kiểm tra dùng thư viện điểm hiện có. Tệp hợp lệ được đưa vào bản nháp trước khi lưu.

## Câu lệnh điều khiển mô hình như thế nào?

`compileStation` đổi mã thành lệnh có số dòng. `MotorOrder.start` chụp mã và điểm đã lưu. `executeProgram` duyệt lệnh. `executeInstruction` gọi thao tác chuyển động hoặc thiết bị. `tick` cập nhật góc khớp, linh kiện, máy ép, đầu siết và đầu đo để Three.js vẽ.

MotorOrder duyệt từ trạm 04 về 01 trong mỗi tick. Mỗi buffer giữ một phôi và được đặt chỗ trước khi bàn giao. Trạm trước chờ khi buffer đầy. MotorOrder quản lý băng tải, ID, OK/NG và KPI. Chương trình từng robot chỉ tác động lên robot, thiết bị và phôi của trạm. [Chỉ mục file, hàm và dòng mã](07_CODE_INDEX.md)

## Câu hỏi thuyết trình

- **Đổi WAIT hoặc SPEED làm gì?** WAIT giữ tư thế theo thời gian chờ. SPEED thay tốc độ robot. Máy ép và băng tải dùng đồng hồ công nghệ riêng.
- **Vì sao 4 robot cùng chạy?** Bộ điều phối có một tiến trình riêng cho mỗi trạm. Bốn trạm có thể thao tác trên bốn phôi khác nhau.
- **Bỏ qua một công đoạn thì sao?** Cờ lắp ráp và phép đo phản ánh thao tác thực. Kết quả kiểm định quyết định đường ra của phôi.
- **Camera kiểm gì?** Camera mô phỏng tại bốn điểm quan sát và đọc trạng thái linh kiện. Thử điện/cơ dùng công thức RPM, dòng và rung của V8.
- **Phạm vi kiểm tra va chạm?** Hệ thống kiểm giới hạn khớp, vùng làm việc, bao băng tải và liên động thiết bị. Bài thực hành dùng hướng TCP chuẩn và bao hình gần đúng.
