# HCMUT Robotics Digital Lab · phiên bản 5

Ứng dụng mô phỏng giáo dục chạy trong trình duyệt với WebGL và Three.js. Chạy `Start-Lab.bat` để mở bản v5 từ thư mục này. Trình khởi chạy in URL và tự mở trình duyệt. Nếu cổng 8765 đang bận, nó mở bản v5 trên cổng khác. Cần chạy qua HTTP để tải các module 3D; không mở trực tiếp file HTML. Các thư viện được lưu trong `vendor/`, không cần cài npm để sử dụng.

## Bắt đầu nhanh

- **Xem robot phân loại phôi.** Bấm **Xem robot phân loại → Chạy mẫu**. Góc nhìn từ trên chếch xuống cho thấy robot gắp phôi trên băng tải và đặt vào khay **NG**, **NGẮN** hoặc **DÀI**.
- **Xem dây chuyền.** Bấm **Chạy đơn hàng** và chọn góc **Cắt mái** để theo dõi bưu kiện qua bốn công đoạn.
- **Thực hành trạm.** Khi đơn hàng đã dừng, bấm **Thực hành trạm** và chọn trạm. Bấm **Chạy mẫu** để xem quy trình, **Sửa chương trình** để mở Robot Studio và **Chạy thử** để chạy mã trong trình soạn thảo. Nếu nút chạy bị khóa, xem điều kiện cần xử lý ngay cạnh nút.
- **Dạy tư thế bằng tay cầm:** Chọn **TEACH**, bật servo, chỉnh khớp rồi bấm **Chèn tư thế** để thêm lệnh `MOVE` vào chương trình.
- **Chia sẻ để người khác sửa:** Bấm nút tải xuống ở Robot Studio và gửi tệp `.lab`. Người nhận chọn đúng trạm, bấm **Nhập**, rồi chỉnh mã và chạy thử. Tệp JSON của đơn hàng dùng để xem kết quả sản xuất. Khi chạy đơn hàng, bộ điều phối dùng quy trình phối hợp có sẵn.

## Dây chuyền và thực hành bốn trạm

Trong **Nâng cao** của chế độ thực hành, nút **Chạy 4 trạm riêng** khởi động mã đang nạp ở các trạm đủ điều kiện AUTO. **Chạy mẫu** dùng thiết lập và số chu kỳ của trạm, đồng thời giữ mã đã lưu. Để chỉnh mã của mẫu, chọn **Nạp mẫu vào trình soạn thảo** trong Robot Studio. Thao tác này thay nội dung hiện tại bằng mẫu.

| Trạm | Quy trình | Thiết lập và thông số |
| --- | --- | --- |
| 01 · Xếp pallet | Cảm biến phát hiện phôi, robot gắp và xếp hai vị trí trên hai tầng | Pallet chứa 4 phôi. Tự đổi pallet hoặc chọn giữ để kiểm tra và bấm **Đổi pallet đầy** khi trạm chờ |
| 02 · Kiểm phẩm camera | Đo tâm, góc và tỷ lệ kích thước trên ảnh mô phỏng, sau đó phân vào ba khay | Phôi ngắn, phôi dài và NG. Chọn ngưỡng ±30° hoặc ±55°. Bấm **Mở camera** để xem vùng đo |
| 03 · Trung chuyển servo | Robot nạp mâm, sau đó mâm A xoay, trục C nâng và trục B chuyển phôi | Chọn tự động hoặc chờ tín hiệu **Lấy phôi · DI_24** trong mục tín hiệu I/O. Theo dõi vị trí A/B/C, xung thả phôi và tổng sản lượng |
| 04 · Ép chốt & thử lực | Robot nạp đồ gá và rút về HOME. Đầu ép hạ, giữ lực, hồi rồi robot phân vào khay đạt hoặc NG | Dung sai chuẩn 1,80–2,60 kN hoặc dung sai hẹp 2,00–2,40 kN. Theo dõi lực trong lúc ép và kết quả gần nhất |

**Trình diễn:** Chạy cả bốn trạm ở mặc định, chuyển sang góc **Cắt mái** để quan sát, rồi chọn từng trạm để theo dõi chỉ số. Thử tạm dừng một trạm giữa chu kỳ và quan sát ba trạm kia vẫn chạy. Nếu dừng hẳn giữa lúc robot đang giữ phôi hoặc trạm ép đang có phôi trên đồ gá, dùng nút **↺** để đặt lại trạm trước khi chạy lại từ đầu. **Tạm dừng** và **Tiếp tục** giữ nguyên vị trí trong chu trình.

### Dây chuyền xử lý bưu kiện

Chọn lô từ 4 đến 24 kiện rồi bấm **Chạy đơn hàng**. Cả bốn trạm cần ở AUTO, bật servo và đóng cửa. Các công đoạn xử lý nhiều kiện song song. Mỗi vị trí nhận trên băng tải chỉ nhận kiện mới khi vị trí đó trống.

| Thiết bị | Buồng máy | Nhiệm vụ |
| --- | --- | --- |
| Robot cấp kiện | 03 | Hút bưu kiện từ khay cấp lên băng tải |
| Camera và xi lanh gạt | 02 | Kiểm tra mặt trên, gạt kiện lỗi xuống khay loại |
| Robot đóng thùng | 04 | Đóng kiện đạt vào thùng, tối đa 6 kiện mỗi thùng |
| Robot nhập tủ | 01 | Dùng hai giác hút đưa thùng đã đóng vào ô trống trong tủ xuất hàng |

Chọn **Xem trạm kiểm lỗi** để theo dõi 5 khay, mỗi khay chứa tối đa 5 kiện lỗi. Băng tải đổi khay khi có kiện lỗi tiếp theo và khay hiện tại đã đầy. Bật **Nâng cao → Mô phỏng 100% kiện lỗi** để thử tải. Chọn **Xem tủ xuất hàng** để theo dõi tủ mở nắp, robot đặt thùng vào một trong bốn ô trống, rồi tủ đóng nắp. Khi hết lô, robot nhập cả thùng chưa đầy. **Truy vết chi tiết** và báo cáo JSON lưu kết quả kiểm tra và hành trình của từng kiện.

### Số liệu và kịch bản báo cáo

Giao diện hiển thị quy mô lô, số kiện đã kiểm, tỷ lệ đạt ngoại quan và thời gian mô phỏng. Tỷ lệ đạt bằng số kiện camera đánh dấu OK chia cho số kiện đã kiểm. Bộ đếm **đã loại** tăng khi xi lanh đưa kiện vào khay, còn bộ đếm **thùng trong tủ** tăng sau khi robot nhập thùng và tủ đóng nắp.

| Kịch bản mô phỏng | Đã kiểm | Đạt ngoại quan | Đã loại | Đã đóng | Thùng trong tủ | Thời gian mô phỏng |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 24 kiện, thiết lập mặc định | 24 | 15 (62,5%) | 9 | 15 | 3 | 182,00 s |
| 24 kiện, bật 100% kiện lỗi | 24 | 0 (0%) | 24 | 0 | 0 | 163,45 s |

Kết quả lấy từ `npm.cmd test` với bước mô phỏng 0,05 giây trong `verify-room.cjs`. Lô mặc định tạo ba thùng chứa lần lượt 6, 6 và 3 kiện. Lô toàn lỗi lấp năm khay với số kiện lần lượt là 5, 5, 5, 5 và 4. Hai kịch bản dùng bề mặt kiện sinh sẵn, nên các tỷ lệ mô tả dữ liệu đầu vào của mô phỏng và các mốc thời gian phụ thuộc bước cập nhật.

1. Chọn 24 kiện và **Chạy đơn hàng**. Dùng góc **Cắt mái** để giới thiệu tuyến 03 → 02 → 04 → 01.
2. Chọn **Xem trạm kiểm lỗi** để giải thích quyết định của camera. Chọn **Xem tủ xuất hàng** để minh họa đóng thùng và nhập tủ.
3. Khi lô hoàn tất, chụp bảng chỉ số và bấm **Tải CSV truy vết**. CSV chứa mã kiện, kết quả camera, thùng, ô tủ và một dòng cho mỗi sự kiện. Nếu Excel gộp dữ liệu vào một cột, nhập tệp dưới dạng UTF-8 với dấu phẩy phân cột. Tệp JSON trong **Nâng cao** chứa thêm thống kê tổng hợp và danh sách khay loại.
4. Bật **Nâng cao → Mô phỏng 100% kiện lỗi**, chạy lại 24 kiện và quan sát lúc băng tải đổi khay. Lưu CSV trước khi chạy lô mới để giữ dữ liệu của lô trước.

### Mã nguồn quy trình

- [parcels.js](parcels.js) điều phối dây chuyền xử lý bưu kiện và ghi lịch sử từng kiện.
- [production.js](production.js) định nghĩa chu trình, cấu hình và lệnh mới của từng trạm, phân loại theo ngưỡng góc hoặc lực, cập nhật thống kê.
- [runtime.js](runtime.js) biên dịch LAB SCRIPT, điều phối đồng hồ mô phỏng và liên động từng trạm. [experiments.js](experiments.js) xử lý ảnh camera và trình tự trục servo.
- [room.js](room.js) dựng pallet, khay phân loại, đầu ép và mô hình bốn trạm trong phòng Bách khoa – Yaskawa. [app.js](app.js) cập nhật bảng điều khiển, chương trình theo trạm và nút chạy đồng thời.
- [training-ui.js](training-ui.js) xuất báo cáo phiên JSON gồm chu kỳ, trạng thái và chỉ số sản xuất từng trạm.

Ảnh camera được vẽ từ phôi mô phỏng rồi đọc lại từ pixel để xác định tâm, góc và tỷ lệ dài/rộng. Lực ép sử dụng các giá trị mẫu để minh họa hiện tượng vượt dung sai. Kết quả thử lực phục vụ mô phỏng giáo dục.

## Thực hành theo All_TN-Robot.pdf

- **Bài 1 · Tay cầm robot.** Chọn bài hoặc bấm tay cầm 3D bên trái mặt trước buồng máy. Chọn TEACH và bật servo để chỉnh từng khớp (JOINT) hoặc dịch TCP theo trục trạm (CARTESIAN), đầu công cụ (TOOL) và hệ người dùng xoay quanh Z (USER). PLAY tương ứng với AUTO. Tay cầm hỗ trợ START, HOLD, E-STOP và chèn tư thế vào chương trình.
- **Bài 2 · Machine Controller.** Nạp mẫu I/O và xem các tín hiệu giữa bộ điều khiển, robot và cảm biến. Nút đọc trạng thái mô phỏng một lượt hỏi đáp Ethernet trong trình duyệt.
- **Bài 3 · Truyền động servo.** Mẫu tự động chạy mâm xoay A, thanh trượt ngang B và trục nâng C để chuyển phôi. Tiến trình và vị trí ba trục hiển thị trong Robot Studio và trên mô hình 3D.
- **Bài 4 · Máy tính.** Chọn Bài 4 trong thanh bài thí nghiệm để mở phiên mô phỏng, đọc TCP và khớp, ra lệnh di chuyển XYZ trong AUTO hoặc tạm dừng và tiếp tục.
- **Bài 5 · Thị giác máy.** Bấm camera trên băng tải để mở khung hình. Viền sáng đánh dấu vùng gắp và vạch qua tâm cho thấy hướng đo được của phôi. Nạp mẫu để robot gắp, xoay và phân loại.

Giao tiếp Ethernet, máy tính và camera chạy nội bộ trong mô phỏng trình duyệt. Hình tay cầm và các thiết bị 3D là mô hình minh họa. Hệ USER hiện hỗ trợ xoay quanh Z và tay cầm dùng nút Servo ON/OFF của mô phỏng.

## Không gian phòng thí nghiệm

- Bốn buồng máy xếp thẳng hàng dọc tường sau. Lối đi trước máy để trống. Mặt bằng minh họa khoảng 19,2 × 13,7 đơn vị mô hình.
- Sàn gỗ sồi toàn phòng có vân và mạch ghép, tường trắng có dải xanh, rèm cuốn ngang lớn bên trái, trần thả ô vuông và đèn panel, bảng Yaskawa Mechatro Lab / i³-Mechatronics, tranh kỹ thuật, tủ dụng cụ, dây cáp và bảng điện trong từng buồng máy. Logo Bách khoa chính thức vẫn có trên tường và giao diện.
- **Cả bốn trạm đều lập trình và điều khiển được.** Mỗi trạm có một robot sáu khớp gắn đầu nam châm điện, băng tải cấp khối sắt, cảm biến, cửa và nút dừng khẩn riêng.
- Góc nhìn mặc định từ trong phòng theo ảnh mẫu. Chế độ Cắt mái và Mặt bằng ẩn trần/tường bên để quan sát tổng thể; bấm từng trạm để xem gần. Dựng hình phối cảnh, bóng đổ, vật liệu kim loại và kính; có tùy chọn đồ họa Đẹp/Nhẹ.
- Bấm vào buồng máy, cánh tay robot, tủ HMI hoặc tay cầm để mở trạm. Cũng có thể chọn trạm bằng bốn nút dưới mô hình hoặc danh sách trong Robot Studio.
- Kéo chuột để xoay, chuột phải để dịch góc nhìn, cuộn để thu phóng; bấm vào mô hình rồi dùng WASD để dịch góc nhìn. Nhấn Esc hoặc ← Toàn phòng để quay lại toàn cảnh.
- Tên trường và biển tên HCMUT × Yaskawa trong phòng. Logo tải từ [mục nhận diện thương hiệu chính thức](https://hcmut.edu.vn/img/nhanDienThuongHieu/01_logobachkhoasang.png). Bản gốc giữ tại `assets/hcmut-logo.png`; `assets/hcmut-logo.svg` nhúng nguyên PNG và dùng viewport để bỏ phần lề trắng khi hiển thị, không vẽ lại hay thay đổi hình logo. Thiết kế không ngụ ý sản phẩm được trường hoặc Yaskawa chứng nhận.

## Có thể thực hành

- Quan sát buồng máy 3D, robot sáu khớp, khung nhôm, băng tải, cảm biến, tủ HMI và máy lập trình.
- Điều khiển sáu góc khớp, bật/tắt nam châm và băng tải, ghi điểm MOVE.
- Soạn, tự lưu trên trình duyệt, nhập và tải xuống chương trình `.lab` riêng từng trạm; chạy từng bước, tạm dừng/tiếp tục và theo dõi tiến độ, nhật ký lỗi có số dòng.
- Chạy mẫu để nam châm hút khối sắt từ băng tải rồi nhả vào khay. Bài thị giác phân loại khối sắt theo tỷ lệ chiều dài và chiều rộng.
- Mô phỏng liên động cửa và dừng khẩn cấp, chỉnh tốc độ từ 10% đến 200%.

## Quy trình vận hành và công cụ mới

- **AUTO:** chạy toàn bộ chương trình. **TEACH:** điều khiển khớp, jog TCP theo X/Y/Z của trạm, lưu/gọi điểm và thực thi từng bước. Khi chọn TEACH, tốc độ giới hạn 25%. Chuyển chế độ yêu cầu trạm đã dừng.
- **Servo ON/OFF:** tắt servo sẽ dừng chương trình và băng tải; cửa mở hoặc dừng khẩn đang bật sẽ ngăn bật lại servo. Nút đặt lại ↺ khôi phục trạm về cấu hình ban đầu (AUTO, Servo ON, cửa đóng).
- **TCP:** hiển thị vị trí đầu công cụ trong hệ trục mô hình của trạm, quy đổi sang mm; jog theo bước 1/5/10 mm bằng động học nghịch gần đúng. Tỉ lệ hình vẽ không phải hiệu chuẩn tọa độ robot thật.
- **Điểm đã dạy:** mỗi trạm lưu tối đa 100 điểm dạng `P001`, gồm sáu góc khớp. Dùng TEACH để Lưu tư thế hoặc Đến điểm. Chèn đưa cả khai báo POINT và MOVE vào chương trình. Xóa/ghi đè điểm không làm thay đổi đoạn khai báo đã chèn trong văn bản; cần chèn lại nếu muốn cập nhật chương trình.
- **Kiểm tra chương trình:** kiểm tra cú pháp, giới hạn góc, điểm tồn tại và robot sở hữu điểm trước khi chạy; không khẳng định chu trình sẽ không lỗi công nghệ, không kiểm tra va chạm.
- **Chẩn đoán:** xem lỗi mô phỏng `SIM-PROGRAM`, xác nhận lỗi sau khi khôi phục liên động, thử cảm biến mất tín hiệu hoặc kẹt ON. PICK vẫn kiểm tra phôi thực tế, không tạo phôi chỉ vì tín hiệu ON.
- **Sao lưu cả phòng:** xuất/nhập JSON chứa chương trình, thư viện điểm, chế độ và tốc độ của bốn trạm. Chấp nhận chương trình nháp chưa hoàn chỉnh. Kiểm tra toàn bộ cấu trúc, tên điểm và giới hạn góc trước khi khôi phục. Chỉ nhập khi tất cả trạm và băng tải đã dừng. Khi mở bản sao lưu, các robot về tư thế ban đầu, **Servo OFF**; bật servo tại trạm trước khi tiếp tục. Không khôi phục chuyển động, phôi, bộ đếm hoặc nhật ký.
- **Báo cáo phiên:** xuất JSON gồm chu kỳ, số phôi, thời gian mô phỏng, góc khớp, lỗi và nhật ký của từng trạm. Đây là dữ liệu mô phỏng, không phải báo cáo vận hành thiết bị thật.

## Cách sử dụng từng trạm

1. Chọn máy trong phòng hoặc nhấn Thực hành ngay. Camera đưa đến gần, Robot Studio mở đúng chương trình của máy đó.
2. Chọn bài mẫu Làm quen các khớp, Gắp và đặt phôi hoặc Hai robot phối hợp. Nhấn Chạy (Ctrl+Enter), hoặc Bước để thực thi một lệnh mỗi lần.
3. Dừng trạm, chọn TEACH để chỉnh từng khớp, jog TCP, điều khiển nam châm/băng tải hoặc Chèn tư thế. Chèn tư thế thêm `ROBOT A` và `MOVE` tại con trỏ. Tab Điểm đã dạy cho phép đặt tên và lưu tư thế riêng.
4. Nút Tạm dừng (Space khi không nhập văn bản hoặc chọn nút) giữ nguyên tư thế, phôi, băng tải và thời gian; Chạy/Tiếp tục sẽ tiếp tục tại chỗ. Nút Dừng kết thúc chương trình, lần chạy sau bắt đầu từ đầu. Nút đặt lại ↺ khôi phục riêng mô phỏng của trạm, giữ chương trình.
5. Chọn một máy khác để mở chương trình và bảng điều khiển của nó. **Các trạm đang chạy tiếp tục hoạt động độc lập**, kể cả khi quay lại toàn cảnh. Thẻ trạm cho biết trạng thái và số chu kỳ. Nút Dừng tất cả dừng chương trình và băng tải ở mọi trạm.

Cửa an toàn và dừng khẩn cấp chỉ tác động trạm đang chọn. Mỗi trạm giữ riêng vị trí khớp, phôi, I/O, tốc độ, nhật ký, tiến độ chương trình và số chu kỳ trong phiên. **Nội dung chương trình và thư viện điểm** lưu qua lần tải lại trang; trạng thái chuyển động, phôi và nhật ký không lưu. Chương trình cũ của phiên bản trước được chuyển sang trạm 01 khi chưa có chương trình riêng.

## Ngôn ngữ LAB SCRIPT

Robot Yaskawa Motoman dùng **INFORM**, một ngôn ngữ lệnh chuyên dụng cho robot, không phải hợp ngữ CPU. Các lệnh điển hình: `MOVJ` (chuyển động khớp), `MOVL` (chuyển động thẳng), `DOUT` (ngõ ra số), `WAIT` (chờ điều kiện). Job thường lưu dạng `.JBI`. Xem [tài liệu chính thức của hãng](https://knowledge.motoman.com/hc/en-us/articles/33634309555730-Programming-Languages-Developer-Tools).

Ứng dụng hiện dùng LAB SCRIPT, ngôn ngữ giáo dục đơn giản, chưa phải bộ thông dịch INFORM và chưa nạp/chạy được job `.JBI` thực tế. Góc tính bằng độ, thời gian bằng giây. `#` bắt đầu chú thích.

```text
ROBOT A
HOME
REPEAT 3
  MAGNET OFF
  CONVEYOR ON
  WAIT SENSOR
  CONVEYOR OFF
  PICK
  PLACE
  HOME
  CYCLE
END
```

Các lệnh khác: `MOVE S L U R B T`, `MAGNET ON`, `WAIT 1`. Giới hạn khớp minh họa lần lượt: ±170, −85…150, ±170, ±180, ±125, ±180 độ. `PICK` và `PLACE` tự tìm tư thế bằng động học nghịch gần đúng; `MOVE` nội suy góc khớp. Nút Ghi điểm chèn góc hiện tại vào vị trí con trỏ. Dừng chương trình bắt đầu lại từ đầu; chạy từng bước giữ vị trí thực thi để tiếp tục.

Điểm có tên được dùng như sau:

```text
POINT P001 A 0 20 -55 0 35 0
ROBOT A
MOVE P001
```

`POINT` khai báo tên, robot và sáu góc. `MOVE P001` yêu cầu đã chọn đúng robot sở hữu điểm. Xuất `.lab` tự thêm các khai báo từ thư viện để chạy độc lập; nhập `.lab` không di chuyển robot cho đến khi thực thi.

## Giới hạn

Mô hình được dựng dựa trên ảnh tham khảo, chưa có kích thước, mã robot, thông số DH, sơ đồ PLC hoặc I/O thực tế của trường. Bố trí phòng là thiết kế minh họa, chưa phải bản sao đo đạc. Không mô phỏng chính xác động lực học, va chạm, lực hút nam châm, PLC, quỹ đạo MOVL/MOVC hoặc thời gian chu kỳ thiết bị thật. Phôi sau khi đặt được đếm và hiển thị ở khay tương ứng. Không kết nối hoặc điều khiển robot thật. Có thể chạy ngoại tuyến qua máy chủ HTTP cục bộ; font Google có font dự phòng.

## Kiểm tra và thư viện

`npm.cmd test` kiểm tra trình biên dịch, bốn chương trình chạy đồng thời, số phôi, tạm dừng/tiếp tục, liên động từng trạm, lỗi cảm biến, các góc camera, chọn robot bằng raycast thật, luồng giao diện, AUTO/TEACH, Servo, jog TCP, thư viện điểm, xuất chương trình độc lập và khôi phục bản sao lưu. Kiểm tra mã và hình học không thay thế đối chiếu trực quan trên trình duyệt. Công cụ kiểm tra trực quan hiện chưa hỗ trợ chính sách URL của Cốc Cốc trong môi trường này.

Three.js 0.180.0 được lưu cục bộ, giấy phép tại `vendor/THREE-LICENSE.txt`. Nếu chỉnh thư viện: `npm.cmd install --ignore-scripts`. `reference-room.js` dựng kiến trúc/nội thất theo ảnh; `room.js` quản lý mô hình và tương tác 3D; `runtime.js` chứa trình thông dịch độc lập cho từng trạm; `training-ui.js` quản lý điểm, chẩn đoán, sao lưu; `app.js` quản lý giao diện; `engine.js` cung cấp động học khớp.
