# HCMUT Robotics Digital Lab V8

## Sao lưu và phạm vi

Bản V7 gồm 45 tệp được sao lưu trước khi sửa tại `C:/Users/ASUS/AppData/Local/Temp/HCMUT-V7-20261204-214500`. Thư mục nguồn không kèm Git. V8 dùng các tọa độ đế, mô hình động học sáu khớp, tường, sàn, trần, ánh sáng, bố trí trạm và chương trình thực hành của V7.

## Kiểm toán và sửa chữa

| Mức | Khu vực | Nguyên nhân V7 | Thay đổi V8 |
|---|---|---|---|
| P1 | Phân loại EOL | Motor nội suy thẳng tới một ô khay, có thành phần X, Y và Z đồng thời. Mô hình đầu đẩy đổi Y theo vị trí phôi và nhánh đạt/lỗi. Ray dẫn, vị trí tiếp xúc và cao độ mặt đỡ không dùng chung quy luật với đường chạy. | Đường OK thẳng theo X. Nhánh NG gồm tiếp cận, đẩy cùng trục tại cao độ băng tải, máng dốc, xác nhận khay, thu xi lanh. Bổ sung mặt nối, cửa trên ray dẫn và đế đỡ khay. |
| P1 | Trạm 01 | V7 chỉ dùng IK Cartesian khi lắp. Các bước kẹp, nâng và rút nội suy khớp, làm TCP có thể lệch hướng tiếp cận. | MoveL cho đoạn kẹp, nâng, lắp và rút. Lấy vị trí linh kiện theo FK khi mang. Kiểm tra sai số, góc đầu công tác và tính liên tục của nghiệm trên đoạn. Bỏ bước về HOME sau lắp rotor. |
| P1 | Trạm 02 | Đầu ép và chuyển động nắp chạy theo các hàm đồng thời, làm nắp có thể hạ trước tiếp xúc. | Tách các pha kẹp, định vị, tiếp cận, ép, thu và nhả. Hành trình nắp, đầu ép và đường lực lấy cùng tiến độ. Thêm lỗi lệch, quá lực, thiếu hành trình, thiếu vòng bi, gá chưa kẹp và mất xác nhận. |
| P1 | Trạm 03 | Tiếp cận/rút vít bằng nội suy khớp. Góc quay hiển thị và góc đo dùng hệ số khác nhau. | MoveL dọc trục khi đưa vít và rút bit. Đồng bộ góc hiển thị với mômen–góc. Giữ cấp vít qua ống và một lần siết lại khi mômen thấp. Thêm thiếu vít, kẹt vít và quá mômen. |
| P1 | Trạm 04 | Góc trục quay dùng hệ số cố định, rồi đặt về 0. | Tích phân RPM mô phỏng qua pha tăng tốc, giữ tốc và giảm tốc. Thân đứng yên, đầu đo và gá theo trạng thái. Điện/rung phản ánh tình trạng ép, vòng bi và vít. |
| P1 | Vùng làm việc | Kiểm tra giới hạn theo các khung hình đã chạy, chưa kiểm tra đoạn link qua mặt băng tải. | Lấy mẫu MoveJ/MoveL trước chuyển động, kiểm tra giới hạn và giao đoạn tâm link với hộp bao băng tải. Báo trạm và nguyên nhân khi chặn. |
| P2 | Quyền sở hữu và báo cáo | Lịch sử chỉ có thời điểm/sự kiện. KPI chu kỳ công nghệ bỏ qua thời gian chờ/trao phôi. | Ghi số trạm vào lịch sử và CSV, ID vật lý trong JSON. Tách thời gian công nghệ, chuyển giao, máy phụ, chờ, chiếm dụng và lưu trạng thái khay. |
| P3 | Đánh số và bảng tên | Số cũ theo ID khởi tạo. Biển trường trùng vùng nhìn với màn hình/đồ họa phía trên. | Mã trạm hiển thị từ motorRoute. Biển trường ghi đầy đủ dấu, tăng chiều cao và chuyển sang vùng giữa hai bảng theo màu gốc. Dùng PNG cắt theo khung biểu trưng để sửa logo đen trong WebGL. |
| P3 | Kiểm tra vận hành | Trạng thái chi tiết và lỗi TCP khó quan sát. | Engineering Debug với trục đế và TCP, bao vùng làm việc/băng tải, mục tiêu, sai số, ID phôi, FSM và đường phân loại. Thêm điều chỉnh đồng hồ mô phỏng. |

## Tọa độ đầu ra trước và sau

Tọa độ local EOL, đơn vị cảnh trước hệ số 0,82 của trạm.

| Thông số | V7 | V8 |
|---|---|---|
| Tâm tại phân loại | x 1,35 · y 0 · z 1,343 | x 1,42 · y 0 · z 1,343 |
| Khay OK | Hai cột x 1,34/1,73 · y +0,61/+1,00 · z 1,11 | Một chỗ x 2,14 · y 0 · z 1,343 |
| Khay NG | Hai cột x 1,34/1,73 · y −0,61/−1,00 · z 1,11 | Một chỗ x 1,42 · y −0,96 · z 1,23 |
| Mặt đẩy NG | Vị trí suy từ nhánh kết quả/phôi | y +0,320 nghỉ → +0,175 tiếp xúc → −0,280 hết đẩy |
| Thân xi lanh | Thanh hiển thị 0,18 | Thân dài 0,69 theo trục Y, có hai gối đỡ |
| Tâm phôi hết đẩy | Không có điểm xác nhận riêng | y −0,455 · z 1,343, đi tiếp theo máng |
| Biển trường, tâm x/y/z | 5,80 / 7,05 / 3,94 | 4,53 / 6,94 / 3,98 |

## So sánh năng suất

Cùng chuỗi lỗi, số phôi, bước 0,05 s và hệ số tốc độ của từng hàng. Năng suất gồm cả OK và NG. Tuổi lô đo từ lúc phát lệnh đến khi xong chu trình cuối cùng. Chu kỳ trạm đo đến lúc công đoạn công nghệ kết thúc, trước phần chờ và bàn giao. Hai phiên bản dùng cơ cấu vật lý mô phỏng và sức chứa khay khác nhau, vì vậy các số đo phản ánh chi phí của những thay đổi này.

| Lô | OK/NG | V7 (s) | V8 (s) | V7 (phôi/giờ) | V8 (phôi/giờ) |
|---|---:|---:|---:|---:|---:|
| 1 cân bằng | 1/0 | 43,25 | 47,65 | 83,24 | 75,55 |
| 12 pipeline cân bằng | 10/2 | 172,30 | 192,75 | 250,73 | 224,12 |
| 24 pipeline cân bằng | 20/4 | 312,90 | 349,95 | 276,13 | 246,89 |
| 24 toàn NG | 0/24 | 313,90 | 365,40 | 275,25 | 236,45 |
| 12 tuần tự | 10/2 | 521,55 | 579,90 | 82,83 | 74,50 |
| 12 pipeline 100% | 10/2 | 206,15 | 233,80 | 209,56 | 184,77 |

| Chu kỳ công nghệ trung bình, lô 12 cân bằng | V7 (s) | V8 (s) |
|---|---:|---:|
| 01 Rotor/stator | 6,55 | 7,38 |
| 02 Ép | 8,40 | 10,45 |
| 03 Siết vít | 8,70 | 9,85 |
| 04 EOL đến hết kiểm định | 9,45 | 9,45 |

Trạm 02 chiếm tài nguyên lâu nhất theo thời gian hoạt động trên mỗi phôi trong cấu hình cân bằng. Trạm 03 là nút thắt khi cả bốn robot chạy 100%. Pipeline cân bằng V8 giảm 66,8% thời gian so với V8 tuần tự và 17,6% so với V8 pipeline 100%. 

## Ma trận kiểm thử

| Ca yêu cầu | Kết quả và lớp kiểm tra |
|---|---|
| 1–3 · Lô 1, 12 và 24 | Hoàn tất trong Node và Chrome WebGL. |
| 4–6 · Toàn OK, toàn NG, hỗn hợp | Toàn OK trong Node. Toàn NG và hỗn hợp trong Node lẫn Chrome. |
| 7–8 · Khay đầy, buffer đầy | Node xác nhận phôi chờ và giữ ID; lô 24 Chrome hoàn tất qua đổi khay/buffer. |
| 9–12 · Thiếu linh kiện, lực ép, mômen, cảm biến | Node kiểm tra lỗi thiết bị, dừng, khôi phục và các kịch bản sản phẩm. |
| 13–14 · IK và va chạm | Node chèn lỗi IK và đoạn khâu cắt bao băng tải; chặn công đoạn, giữ sản phẩm và báo trạm. |
| 15–16 · E-stop robot và xi lanh | Chrome kiểm tra HMI E-stop trong lô; Node kiểm tra riêng E-stop khi robot chạy và đầu đẩy đang tiếp xúc. |
| 17–18 · Dừng khi bàn giao, khôi phục | Node kiểm tra STOP giữ vị trí giữa hai trạm, PAUSE/RESUME và khôi phục liên động. STOP kết thúc lô, giữ truy vết. |
| 19–20 · Tốc độ robot và đồng hồ | Node đổi tốc độ từng robot giữa lô. Các mức đồng hồ được triển khai qua chia bước; chưa chạy đủ bốn mức trong WebGL. |
| 21 · Nhiều lô | Chrome chạy liên tiếp ba lô; Node chạy lại sau lô toàn NG. |
| 22–23 · AUTO/TEACH và bài độc lập | Bộ hồi quy Node/DOM kiểm tra điều khiển, bài mẫu, dạy điểm, servo và an toàn. |
| 24 · KPI, báo cáo | Node kiểm tra số lượng, ID, truy vết, phiên bản JSON, số trạm và phép so sánh. Chrome kiểm tra số lượng/đồng thời từ báo cáo trong phiên. |

## Tệp chỉnh sửa

- `motors.js`, `motor-scene.js`, `room.js`, `reference-room.js`
- `app.js`, `index.html`, `bootstrap.js`, `motor.css`
- `Start-Lab.bat`, `serve-lab.py`, `package.json`, `package-lock.json`
- `verify-motor.cjs`, `verify-motor-ui.cjs`
- `README.md`, `CHANGELOG_V8.md`, `TEST-RESULTS.txt`, ảnh trong `evidence/`

## Giới hạn còn lại

- Kiểm tra va chạm bao phủ băng tải, biên vùng làm việc và cửa ra NG gần đúng. Khoảng hở giữa robot với robot, tự va chạm và các cặp mesh khác chưa được kiểm toán đầy đủ. Lỗi IK/hình học kết thúc lô an toàn và cần xử lý/đặt lại, trong khi lỗi mô phỏng thiết bị và liên động hỗ trợ tiếp tục.
- Ca mất cảm biến và lỗi gá là tình huống mô phỏng xác định. Camera EOL dùng trạng thái lắp ráp và dữ liệu điện/cơ mô phỏng. Khay được đổi theo bộ định thời; quá trình mang khay cũ ra khỏi phòng không được mô hình hóa.
- MoveL kiểm tra TCP thẳng, hướng Z và tính liên tục của nghiệm. Không có mô hình gia tốc/mômen từng trục theo thông số robot thật hoặc bộ lập quỹ đạo thời gian tối ưu.
- Engineering Debug hiện bao phủ TCP, giới hạn trạm, bao băng tải, FSM, ID phôi và bộ phân loại. Các overlay bao va chạm tổng quát, tầm nhìn camera và toàn bộ quỹ đạo chưa triển khai.
- Chưa đo độ ổn định FPS/bộ nhớ dài hạn trên GPU mục tiêu hoặc hiệu chuẩn lực, độ rung, ma sát và dung sai cơ khí với thiết bị thật.
