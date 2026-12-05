# HCMUT Robotics Digital Lab V8.1 — Programmable Multi-Robot Production Line

Mô phỏng giáo dục dây chuyền lắp ráp và kiểm định động cơ điện với bốn robot Yaskawa 6 DOF. V8 giữ bố trí phòng, hệ quan sát 3D, đế robot, mô hình động học và chương trình thực hành của V7.

## 1. Chạy project

1. Giải nén toàn bộ thư mục `HCMUT_Motor_Lab_V7` (không chạy trong trình xem ZIP).
2. Trên Windows, cài Python 3 nếu chưa có. Chạy `Start-Lab.bat`.
3. Trình khởi chạy tự mở Chrome/Edge mặc định hoặc in địa chỉ `http://localhost:8765/?build=8`. Nếu cổng bận sẽ chọn cổng khác; dùng chính địa chỉ được in ra.
4. Cho phép WebGL/tăng tốc đồ họa của trình duyệt. Không mở trực tiếp `index.html` bằng file://.
5. Chọn **Xem dây chuyền**, đặt số động cơ (1–24) rồi bấm **Chạy đơn hàng**. Bấm các thẻ trạm dưới phòng 3D để quan sát từng công đoạn. Kéo chuột để xoay, cuộn để zoom, WASD để dịch góc nhìn.

Các thư viện Three.js và OrbitControls đã có trong `vendor/`. Không cần Internet, npm hay cài Node.js để **vận hành mô phỏng**. Node.js chỉ cần nếu muốn chạy bộ kiểm thử. Ubuntu/macOS: chạy `python3 serve-lab.py` trong thư mục project.

## Lập trình bốn robot dây chuyền

Mở **Lập trình robot**, chọn tab **ROBOT 01–04**, chỉnh câu lệnh rồi bấm **Kiểm tra** và **Lưu chương trình**. **Chạy riêng** cấp một phôi mẫu cho robot đang chọn. **STEP** dừng ở ranh giới từng câu lệnh. **Chạy 4 trạm** dùng bốn bản đã lưu để xử lý lô theo pipeline.

Bạn có thể dạy điểm bằng Teach Pendant hoặc nhập tọa độ TCP theo mm, xuất chương trình và điểm ra JSON, nhập JSON hoặc TXT, và khôi phục bản mặc định cho từng robot. [Hướng dẫn lập trình robot](docs/09_LAP_TRINH_ROBOT.md)

## 2. Quy trình sản xuất

Các số hiển thị theo trình tự từ trái sang phải. Chương trình lưu ID nội bộ cũ để mở được dữ liệu thực hành đã lưu.

| Trạm V8 | Trạm V7 | Công nghệ | Chức năng |
|---|---|---|---|
| 01 | 03 | ROTOR & STATOR ASSEMBLY | Gắp rotor, nâng, chuyển, căn đồng trục, lắp dọc trục và rút đầu gắp. |
| 02 | 02 | BEARING & PRESS FIT | Đặt cụm nắp/vòng bi, rút robot, kẹp, tiếp cận, đo lực theo hành trình, thu đầu ép và nhả kẹp. |
| 03 | 04 | AUTOMATIC SCREW FASTENING | Cấp vít qua ống, siết chéo theo mômen–góc, thử siết lại khi thiếu mômen. |
| 04 | 01 | END OF LINE TESTING | Kiểm tra cấu hình lắp ráp, mô phỏng đo điện/cơ, nhận và phân loại sản phẩm. |

**Đầu vào** gồm vỏ, stator và vòng bi dưới đã lắp sẵn. Băng tải đưa sản phẩm OK đi thẳng. Xi lanh tiếp cận thân sản phẩm NG, đẩy ngang khi băng tải dừng và thu về sau tín hiệu nhận khay. Mỗi khay có một vị trí. Dây chuyền chờ đổi khay đầy trong một giây mô phỏng, giữ dữ liệu sản phẩm đã thu hồi và không cần người vận hành can thiệp trong demo. 

Mô hình động cơ đặt đứng để lắp theo phương dọc trục. Đây là mô hình thiết kế minh họa, không phải thiết kế cơ khí chế tạo đã tính dung sai hoặc lực ép thực.

## 3. Điều phối và tối ưu

`production/motors.js` dùng bốn tiến trình trạng thái độc lập (generator/FSM), ba bộ đệm trung gian dung lượng 1, cơ chế giữ chỗ trước khi chuyển, khóa bàn giao và truy vết ID. Công đoạn có thể ở READY, STARVED, BLOCKED, TRANSFER, COMPLETE, PAUSED, FAULT hoặc INTERLOCK. Sản phẩm đi qua từng trạm đúng một lần, không nhân bản khi khôi phục.

- Chế độ mặc định: **Pipeline**, nhiều sản phẩm tại các trạm khác nhau.
- Chế độ đối chứng: mở **Nâng cao → Chạy tuần tự để so sánh**; chỉ cấp sản phẩm tiếp theo sau khi sản phẩm trước đã hoàn thành.
- **Cân bằng tốc độ:** 01/02/03/04 = 100/100/150/100%. Tăng hệ số mô phỏng trạm siết vít giảm nghẽn cổ chai; bấm **Tất cả 100%** để đối chứng. Đây là hệ số mô phỏng, không phải giới hạn hoặc khuyến nghị tốc độ robot thật.
- Tất cả 4 robot có thể có tác vụ đồng thời trong cấu hình mặc định. Các máy ép, băng tải và bàn thử chạy riêng, không bị tính thành thời gian robot thao tác.
- Bảng hiệu suất và Gantt tính từ các khoảng hoạt động thực của bộ mô phỏng. Không tính OEE vì chưa có dữ liệu thời gian sản xuất kế hoạch hoặc lịch bảo trì phù hợp.

## 4. Thử lỗi và an toàn

- Tạm dừng/Tiếp tục: đóng băng thời gian và trạng thái hiện tại, không cấp thêm phôi.
- E-STOP TẤT CẢ: dừng liên động và khóa servo. Nhấn **NHẢ E-STOP**, sau đó **BẬT SERVO 4 TRẠM**, cuối cùng **Tiếp tục lô**. Không tự khởi động lại khi nhả E-STOP.
- Chọn **Phôi đầu tiên** để gán lỗi chi tiết cho một sản phẩm. Chọn **Đồng hồ mô phỏng** để đổi tốc độ đồng hồ từ 0,5× đến 4×. Mở **Thử tình huống lỗi và liên động** để giả lập mất cảm biến, thiếu linh kiện, máy ép hoặc đầu siết không sẵn sàng. Chọn **Không có lỗi**, sau đó tiếp tục lô. Đây là các tín hiệu lỗi mô phỏng có chủ đích, không phải PLC I/O thật.
- Có thể mở/đóng cửa của từng trạm, bật lại servo sau khi đóng cửa, rồi tiếp tục lô.
- **Dừng tất cả** kết thúc lô hiện tại, giữ dữ liệu để truy vết. **Đặt lại lô** xóa WIP và kết quả lô khỏi mô hình, không bỏ qua khóa an toàn.
- Tùy chọn **100% lỗi vòng bi** tạo kịch bản toàn NG cho thử nghiệm. Lô thường dùng mẫu lỗi lặp xác định, để tái lập phép thử. Thiếu mômen có thể sửa bằng một lần siết lại; lỗi lực ép/lỗi vòng bi được đánh giá NG tại EOL.

## 5. Mô hình chất lượng và dữ liệu

| Đại lượng | Ngưỡng minh họa |
|---|---|
| Lực ép tối đa | 2.0–3.6 kN |
| Hành trình ép | 12 mm |
| Mômen vít cuối | 1.8–2.2 Nm |
| Tốc độ EOL | 2850–3150 rpm |
| Dòng điện | ≤ 1.8 A |
| Độ rung | ≤ 2.8 mm/s |

Giá trị trên chỉ dùng cho bài mô phỏng. Lực ép và mômen được sinh từ mô hình đường cong đơn giản; tốc độ, dòng điện và độ rung phụ thuộc lỗi mô phỏng/trạng thái ép. Kiểm tra ngoại quan dựa trên trạng thái các linh kiện/vít; camera 3D minh họa chuyển động quét, **chưa có xử lý ảnh pixel thực hay AI**. Lực/mômen không phải điều khiển lực vật lý vòng kín và không được dùng để chọn máy hoặc thông số an toàn ngoài thực tế.

Mở **Dữ liệu quá trình và hiệu suất 4 robot** để xem lực–hành trình, mômen–góc, tốc độ, dòng/rung, hiệu suất, thời gian chờ và biểu đồ Gantt. **Truy vết chi tiết** hiển thị lịch sử từng ID. **Tải CSV truy vết** xuất lịch sử; **Xuất JSON** chứa toàn bộ dữ liệu đường cong, KPI và các khoảng hoạt động. Có thể đọc báo cáo hiện hành trong console bằng `motorLabReport()` (chỉ đọc).

## 6. Thực hành robot độc lập

Khi dây chuyền không chạy, mở tab **Thực hành trạm** ở thanh đầu trang để trở lại các bài Lab Script gốc: pallet, vision, chuyển servo và máy ép. Giữ nguyên chương trình, TEACH/AUTO, điều khiển từng khớp, dạy điểm, sao lưu/nhập mã và bài mẫu. Khi đó thiết bị công nghệ cũ chỉ xuất hiện ở chế độ thực hành, không tham gia dây chuyền động cơ V8. Xem tài liệu cũ trong `legacy-docs/` nếu cần; mô tả bưu kiện ở đó là **phiên bản cũ, không phải quy trình V8**.


## 7. Kiểm thử và bàn giao

Chạy `npm.cmd test` trên Windows hoặc `npm test` trên hệ điều hành khác với Node.js 18 trở lên. Dự án dùng Three.js trong `vendor/`.

- [Changelog và kiểm toán V8](CHANGELOG_V8.md)
- [Thay đổi V8.1](CHANGELOG_V8.1.md)
- [Kết quả kiểm thử](TEST-RESULTS.txt)
- [Toàn cảnh phòng Lab](evidence/v8-overview.png)
- [Biển ĐẠI HỌC BÁCH KHOA](evidence/v8-university.png)
- [Đầu ra V7](evidence/v7-output.png) và [hành trình đẩy NG V8](evidence/v8-output.png)
- [Sản phẩm NG đã tới khay](evidence/v8-output-arrived.png)

**Engineering Debug** mặc định đóng. Mở để xem trục đế và TCP, bao vùng làm việc/băng tải, đường phân loại, mục tiêu và sai số của MoveL, công đoạn, ID phôi và trạng thái phân loại. 

V8 dùng IK giải tích hướng dụng cụ thẳng đứng, kiểm tra giới hạn khớp/vùng làm việc và đoạn tâm các khâu so với bao hình băng tải. Kiểm tra bao hình gần đúng không bao phủ toàn bộ mesh, cặp robot, tự va chạm, dây/ống và linh kiện đang cầm. Đường trượt, tín hiệu nhận khay, lực, mômen và điện/cơ thuộc mô hình giáo dục. Kết quả chưa xác nhận dung sai chế tạo, lực tiếp xúc, ma sát, độ cứng hoặc tiêu chuẩn an toàn công nghiệp.

## 8. Đọc và thuyết trình mã nguồn

- [01_TONG_QUAN_HE_THONG](docs/01_TONG_QUAN_HE_THONG.md)
- [02_CAU_TRUC_CHUONG_TRINH](docs/02_CAU_TRUC_CHUONG_TRINH.md)
- [03_GIAI_THICH_THUAT_TOAN](docs/03_GIAI_THICH_THUAT_TOAN.md)
- [04_GIAI_THICH_4_TRAM](docs/04_GIAI_THICH_4_TRAM.md)
- [05_CAU_HOI_PHAN_BIEN](docs/05_CAU_HOI_PHAN_BIEN.md)
- [06_HUONG_DAN_THUYET_TRINH](docs/06_HUONG_DAN_THUYET_TRINH.md)
- [07_CODE_INDEX](docs/07_CODE_INDEX.md)
- [Bàn giao refactor và kết quả trước/sau](docs/08_BAN_GIAO_REFACTOR.md)
- [09_LAP_TRINH_ROBOT](docs/09_LAP_TRINH_ROBOT.md)
