# Hướng dẫn thuyết trình

Mở trước `production/motors.js`, `robot/runtime.js` và `simulation/motor-scene.js`. Mở [Code Index](07_CODE_INDEX.md) để nhảy tới dòng cần giải thích. Khởi động bằng Start-Lab.bat hoặc python serve-lab.py.

## 5 phút

1. **0–1 phút** — Mở toàn cảnh, chỉ luồng 01 → 04, chạy lô một phôi lỗi vòng bi.
2. **1–2 phút** — Mở motorRoute, start, process; giải thích ánh xạ và buffer.
3. **2–3 phút** — Mở moveLinear và insert; chỉ thao tác lắp theo trục Z.
4. **3–4 phút** — Mở góc kiểm định; theo dõi unload, xi lanh và xác nhận khay.
5. **4–5 phút** — Chỉ report, điều kiện Resume và phạm vi mô phỏng.

## 10 phút

1. **0–2 phút** — Toàn cảnh, vật tư đầu vào, công việc bốn trạm; chạy lô 12.
2. **2–4 phút** — Mở process và tick; liên hệ lane/buffer với HMI.
3. **4–6 phút** — Từ kinematics sang solve, đối chiếu MoveJ/MoveL.
4. **6–8 phút** — Mở press, tighten, test và các biểu đồ lực, mômen, kiểm định.
5. **8–9 phút** — Đến trạm 04, diễn giải unload, thử E-stop và khôi phục.
6. **9–10 phút** — Đọc KPI, nêu phạm vi kiểm va chạm và giới thiệu TEACH/Lab Script.
