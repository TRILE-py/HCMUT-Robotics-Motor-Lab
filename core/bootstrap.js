// Khởi động ES modules sau khi index.html đã nạp các script cổ điển theo thứ tự phụ thuộc.
try {
  const { LabParcelOrder, parcelTasks, parcelSurfaceColors } = await import('../production/parcels.js?build=8motor');
  Object.assign(globalThis, { LabParcelOrder, parcelTasks, parcelSurfaceColors });
  const { MotorOrder, motorRoute, motorTasks, motorLabels, stationCode } = await import('../production/motors.js');
  Object.assign(globalThis, { MotorOrder, motorRoute, motorTasks, motorLabels, stationCode });
  const { ThreeLabScene } = await import('../simulation/room.js?build=8motor');
  globalThis.LabScene = ThreeLabScene;
  await import('../ui/app.js?build=8motor');
} catch (error) {
  const message=document.getElementById('sceneNotice');
  message.textContent='Không thể tải không gian 3D. Hãy chạy Start-Lab.bat, mở localhost:8765 và kiểm tra WebGL của trình duyệt.';
  console.error('HCMUT Lab initialization:',error);
}

//Khởi tạo hệ thống: chuẩn bị chương trình điều khiển, mô hình phòng Lab và giao diện trước khi vận hành.