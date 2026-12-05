# Cấu trúc chương trình

## Trước

```text
/
├── Start-Lab.bat, serve-lab.py, index.html, package*.json
├── bootstrap.js, engine.js, runtime.js, motors.js, order.js, parcels.js
├── experiments.js, production.js, room.js, reference-room.js, motor-scene.js
├── app.js, training-ui.js, *.css, verify*.cjs
└── assets/, vendor/, evidence/, legacy-docs/, *.md, TEST-RESULTS.txt
```

## Sau và bảng ánh xạ

Mọi tệp trong cột đầu trước đây nằm ở gốc và giữ tên trong thư mục đích.

| Tệp trước | Thư mục đích | Trách nhiệm |
|---|---|---|
| bootstrap.js | core/ | Khởi tạo ES modules và đăng ký biến dùng chung |
| engine.js | robot/ | FK, chiều dài khâu và TCP |
| runtime.js | robot/ | LabRuntime, compiler, IK, vận động và liên động thực hành |
| motors.js | production/ | MotorOrder, bốn trạm, phôi, buffer, liên động, KPI |
| order.js, parcels.js | production/ | Bộ điều phối cũ và mô phỏng bưu kiện |
| experiments.js | equipment/ | Machine Controller, servo và tín hiệu thực hành |
| production.js | equipment/ | Cấu hình thiết bị và chương trình trạm thực hành |
| room.js | simulation/ | ThreeLabScene, camera, dựng ô và vòng render |
| reference-room.js | simulation/ | Hình học phòng, biển tên, bố trí ô |
| motor-scene.js | simulation/ | Thiết bị, đầu công tác và phôi 3D |
| app.js, training-ui.js | ui/ | HMI, vòng lặp, trình soạn thảo, dạy điểm và lưu chương trình |
| assembly.css, modern.css, motor.css, stations.css, style.css, training.css | ui/ | Kiểu giao diện; thứ tự stylesheet trong HTML giữ nguyên |
| verify*.cjs | tests/ | Bảy bộ kiểm thử và fixture camera |

Launcher, server, HTML, cấu hình npm và README ở gốc. `assets/`, `vendor/`, `evidence/`, `legacy-docs/` giữ đường dẫn. Tài liệu mới nằm trong `docs/`.

## Luồng gọi

1. Batch gọi Python; Python phục vụ HTML và tài nguyên tĩnh.
2. HTML nạp các script cổ điển theo thứ tự engine → experiments → production thiết bị → runtime → order → training-ui.
3. Bootstrap nạp parcels → motors → room → app. Room import mô hình và vendor. App nối nút HMI vào runtime và MotorOrder.
4. Mỗi khung hình, app cập nhật runtime và MotorOrder trước khi gọi ThreeLabScene.render.

Không tách thêm tệp. Bốn generator trạm cùng dùng lane, phôi, runtime và các thao tác chuyển động trong MotorOrder. Runtime giữ script cổ điển để bảo toàn thứ tự biến toàn cục và cách chạy bài Lab Script.
