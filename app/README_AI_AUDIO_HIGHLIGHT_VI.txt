CAPCUT AUTOMATION PRO - AI AUDIO HIGHLIGHT (LOCAL HYBRID)

THAY ĐỔI CHÍNH
- Đã bỏ hoàn toàn yêu cầu OpenAI API Key đối với AI Audio Highlight.
- Không gửi audio hoặc subtitle lên OpenAI hay dịch vụ đám mây.
- Đọc track phụ đề tiếng Anh và tiếng Việt trực tiếp từ draft_content.json.
- Tiếng Việt chỉ dùng đối chiếu ngữ cảnh; nội dung highlight đầu ra phải là tiếng Anh.
- Rule-based NLP luôn chạy offline: nhận diện từ khóa cảm xúc, thành tựu, bước ngoặt, chủ đề và gom theo khoảng thời gian.
- Local AI tùy chọn qua Ollama tại http://127.0.0.1:11434. Nếu Ollama/model không sẵn sàng, tự động dùng kết quả Rule-based NLP.
- Không tạo lại SRT, không sửa nội dung/time của subtitle gốc.
- Khi Apply, tạo/thay thế riêng track “AI Highlights”; giữ nguyên các track khác và dùng quy trình save/backup hiện có.

DÙNG LOCAL AI (KHUYẾN NGHỊ)
1. Cài Ollama cho Windows từ https://ollama.com/download.
2. Mở PowerShell và tải model phù hợp, ví dụ:
   ollama pull qwen2.5:3b
3. Đảm bảo Ollama đang chạy (dịch vụ mặc định lắng nghe localhost:11434).
4. Mở CapCut Automation Pro, chọn project có sẵn phụ đề EN + VN.
5. Trong AI Audio Highlight, giữ model qwen2.5:3b hoặc nhập đúng tên model đã tải.
6. Nhấn Analyze Existing Subtitles, xem lại từng kết quả, sau đó Apply to CapCut Timeline.

CHẾ ĐỘ KHÔNG CÀI OLLAMA
- Module vẫn chạy Rule-based NLP hoàn toàn offline.
- Kết quả dựa trên từ khóa, điểm số và mốc thời gian subtitle; khả năng hiểu ngữ cảnh sâu sẽ thấp hơn Local AI.

BẢO TOÀN TIMELINE
- Phân tích chỉ đọc draft_content.json.
- Không thay đổi video/audio/EN subtitle/VN subtitle gốc.
- Apply tạo track text mới tên AI Highlights và gọi saveProject(false) hiện có.
- Đóng CapCut trước khi ghi dự án để tránh xung đột file; quy trình backup/guard hiện tại vẫn được sử dụng.

KIỂM THỬ / GIỚI HẠN
- Đã kiểm tra cú pháp JavaScript bằng node --check và kiểm tra cấu trúc gói ZIP.
- Chưa chạy thử Ollama trên máy Windows của người dùng và chưa thực hiện round-trip mở/lưu bằng CapCut desktop trong môi trường này.
- Model Local AI phải được tải trước; nếu không kết nối được, app tự fallback sang Rule-based NLP.


CAP NHAT TEXT HIGHLIGHT DESIGN
- Khong hien thi nguyen cau subtitle; tao cum y tieng Anh ngan (thuong 2-5 tu, toi da 7 tu).
- Tan suat muc tieu 1 highlight moi 60-120 giay; khong ep tao neu khong co y dang nho.
- Thoi gian hien thi muc tieu 3-5 giay.
- Review co 4 mau trinh bay luan phien: Cinematic Bold, Elegant Gold, Modern Editorial, Dramatic.
- Mau chu va kich thuoc duoc gan vao style text moi; khong sua subtitle goc.
- Khong thay doi do sang/opacity cua clip video goc. Nen text ban trong suot chi dung de tang do tuong phan, khong lam toi toan bo khung hinh.

CAP NHAT TEXT DESIGN & MOTION
- AI Highlights luan phien 6 style typography: Impact Cinema, Gold Serif, Editorial Blue, Dramatic Coral, Classic Story, Modern Clean.
- Font tham chieu dung font co san tren Windows (Impact, Georgia Bold, Segoe UI Semibold, Arial Bold, Times Bold, Bahnschrift).
- Moi text overlay co entrance motion nhe: scale-in + vertical settle bang CapCut common_keyframes; khong tao keyframe tren video/audio/subtitle goc.
- Motion chi ap dung cho segment thuoc track AI Highlights.
- Xem truoc trong danh sach Review co animation CSS; chuyen dong trong CapCut duoc ghi vao common_keyframes.
- Neu may khong co font duoc chi dinh, CapCut co the thay font tuong duong. Hay kiem tra font hien thi sau khi mo project.
- Chua xac nhan tren moi phien ban CapCut; sao luu project truoc khi Apply.


CAP NHAT TEXT SHADOW
- AI Highlights moi duoc bat bong chu native cua CapCut tren tung text material.
- Tham so gom mau bong, do mo, do dam, goc va khoang cach; cac preset thay doi theo 6 mau typography.
- Bong chi ap dung cho track AI Highlights, khong sua subtitle/video/audio goc.
- Can mo du an tren CapCut Desktop de kiem tra cach render thuc te theo phien ban CapCut dang cai.


CAP NHAT MULTI-MOTION (10 PRESET)
- Text Highlight luan phien 10 chuyen dong: Scale Pop, Rise In, Slide From Left, Slide From Right, Soft Zoom, Drop Settle, Gentle Drift, Punch In, Side Rise va Wide Reveal.
- Chuyen dong duoc tao bang keyframe transform tren segment AI Highlights; khong gan keyframe vao video, audio hoac subtitle goc.
- Cac preset dung scale va vi tri X/Y voi easing; khong them hieu ung Glow/blur hay animation plugin ben ngoai.
- Motion chi duoc ghi vao project khi bam Apply; can kiem tra tren CapCut Desktop va sao luu project truoc khi thu nghiem.
