VIDEO NỀN NGẪU NHIÊN

1. Chọn dự án và track video đích trong mục Video nền ngẫu nhiên.
2. Chọn một hoặc nhiều video nền từ máy, hoặc bật Dùng nền có sẵn bên dưới
   nếu chỉ muốn thu clip. Vùng không có nền bên dưới sẽ bị đen. Để thêm video
   nền mới cần FFprobe (thuộc FFmpeg) để đọc
   thời lượng và kích thước. Ứng dụng tìm công cụ trong PATH hoặc thư mục
   FFmpeg cài qua WinGet. FFmpeg cũng dùng để tạo ba ảnh xem mẫu.
3. Danh sách gồm clip video Scale 100%, không có biến đổi/keyframe. Ảnh tĩnh
   và clip chồng thời gian trên cùng track được bỏ qua. Clip đủ điều kiện sẽ
   được tự chọn. Các track phụ đề, chữ, sticker và video khác không ảnh hưởng
   đến việc chọn. Tên video có dấu hiệu chữ/logo sẽ được nhắc kiểm tra.
4. Kiểm tra logo/chữ nằm sẵn trong hình. Có thể xem mẫu hoặc mở video gốc để
   kiểm tra toàn bộ đoạn theo mốc thời gian hiển thị. Ảnh mẫu không bảo đảm
   phát hiện mọi logo/chữ. Công cụ chưa nhận diện chữ/logo trực tiếp trong
   hình. Bỏ chọn clip có logo/chữ gắn trong hình chưa che.
   Clip có cảnh báo phải được chọn riêng từng clip sau khi kiểm tra.
5. Nhấn Thêm nền tự động. Clip gốc chuyển lên track ngay phía trên và thu
   xuống 75%. Video nền ngẫu nhiên thay đúng vị trí và thời lượng của clip
   trên track cũ. Nền tắt tiếng, âm thanh clip gốc được giữ nguyên.
6. Đóng CapCut hoàn toàn rồi nhấn Lưu vào CapCut.

Video nền ngắn hơn clip đích sẽ được lặp đến hết clip. Video quá ngắn cần hơn
500 đoạn lặp sẽ được bỏ qua. Các tệp nền được
sao chép vào Resources/RandomBackgrounds trong dự án khi lưu. Giữ thư mục này
cùng dự án. Chạy lại chức năng sẽ thay track nền do chức năng tạo trước đó.
Clip có chuyển cảnh gắn với clip sẽ được bỏ qua để tránh làm hỏng chuyển cảnh.
Kiểm thử logic bằng lệnh node --test random-backgrounds.test.cjs trong app.
