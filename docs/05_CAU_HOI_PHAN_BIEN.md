# Câu hỏi phản biện

1. **Vì sao trạm 01 có ID 2?** motorRoute ánh xạ thứ tự công nghệ sang ID ô nội bộ. stationCode trả số hiển thị.
2. **Robot chạy song song thế nào?** Mỗi lane có generator và đồng hồ thao tác riêng; tick tiến các lane trong cùng một vòng lặp.
3. **Hai phôi có thể chiếm một buffer không?** process đợi buffer và reserved đều trống, khóa trước trung chuyển, rồi xác nhận tại đích.
4. **MoveJ và MoveL khác nhau thế nào?** MoveJ nội suy góc. MoveL nội suy vị trí TCP và gọi IK ở từng điểm.
5. **IK dùng nghiệm nào?** solve thử các hướng và nhánh khuỷu, lọc giới hạn và lấy nghiệm gần tư thế hiện tại.
6. **Có AI hoặc điều khiển lực thật không?** Camera minh họa quét; quyết định điện/cơ và lực ép đến từ trạng thái và công thức mô phỏng.
7. **Khi nào tăng bộ đếm NG?** Khi unload xác nhận phôi ở tọa độ nhận và khay có chỗ.
8. **Nhả E-stop có tự chạy không?** Cần khôi phục servo và ra lệnh tiếp tục; tick giữ tiến độ trong khi bị liên động.
9. **Va chạm kiểm tra đến đâu?** Tâm khâu so với hộp bao băng tải, giới hạn khớp và miền làm việc. Không kiểm mesh toàn cảnh.
10. **Năng suất có tính NG?** Có. Năng suất dùng số OK+NG đã vào khay. Tỷ lệ đạt tính riêng.
