KHUNG ẢNH NGẪU NHIÊN

1. Mở ứng dụng và chọn dự án CapCut.
2. Tự nhập Tỷ lệ rải clip video từ 0 đến 100%, ví dụ 37,5 hoặc 37.5.
   Có thể dùng thanh trượt. Mặc định là 100%.
3. Nhấn Chọn nhiều khung PNG và chọn các tệp cùng lúc.
   Nên dùng PNG trong suốt có cùng tỷ lệ với video.
4. Ứng dụng tự gán một khung ngẫu nhiên cho các clip video được chọn ngẫu nhiên.
   Ảnh tĩnh được bỏ qua. Khung bắt đầu và kết thúc đúng theo clip video.
5. Có thể mở Xem vị trí đã tạo để kiểm tra. Đổi tỷ lệ hoặc chọn lại PNG để bốc lại.
6. Đóng CapCut hoàn toàn rồi nhấn Lưu vào CapCut.

Ví dụ 30% trên 10 clip video sẽ chọn 3 clip. Số clip được làm tròn đến số
nguyên gần nhất. 0% xóa các track khung do chức năng tạo khi lưu.

Khung được đặt trên track riêng. Clip video chồng thời gian có thể cần nhiều
track khung. Chạy lại sẽ thay các track do chức năng này tạo trước đó.
PNG được sao chép vào Resources/RandomFrames trong thư mục dự án khi lưu.
Giữ thư mục này cùng dự án. Ứng dụng dùng cơ chế sao lưu JSON hiện có.
Chạy kiểm thử logic bằng lệnh node --test random-frames.test.cjs trong app.
