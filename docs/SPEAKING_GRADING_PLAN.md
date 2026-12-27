# Kế hoạch chấm Speaking trên ScoreLeaf

## Bản miễn phí đang triển khai

Vào Practice by part, chọn Writing hoặc Speaking. Score writing kiểm tra bài viết. Score recording chạy Whisper tiny.en trên thiết bị rồi kiểm tra bản chép lời. Có thể sửa văn bản và chọn Score transcript. Nếu không tải được mô hình, người dùng có thể tự nhập lại lời mình đã nói. Tải mô hình từ Hugging Face cần mạng lần đầu. Bộ chấm cục bộ không gửi bản thu hoặc bài làm đến dịch vụ chấm.

Quy tắc trong `apps/web/src/lib/productive/score.ts` dùng dấu hiệu từ ngữ theo từng đề, cấu trúc, một số mẫu lỗi ngữ pháp và độ đa dạng từ. Kết quả chỉ là ước tính luyện tập. Bộ chấm có thể bỏ sót lỗi hoặc không nhận ra cách diễn đạt tương đương. Mỗi tiêu chí tối đa 1/4 khi thiếu dấu hiệu đúng chủ đề, 2/4 khi quá ngắn, lặp nhiều hoặc thiếu dấu hiệu câu hoàn chỉnh. Chỉ lưu 10 điểm mới nhất mỗi đề theo tài khoản trên trình duyệt. Bản nháp Writing vẫn lưu riêng như trước.

Các bước dùng VPS và chấm AI phía máy chủ bên dưới thuộc giai đoạn tiếp theo. Bản miễn phí không yêu cầu quyền beta, khóa API hoặc bật PRODUCTIVE_GRADING.

## Mục tiêu bản đầu

Học viên chọn Speaking trong Practice by part, thu âm, nghe lại, nộp bài và nhận điểm luyện tập trên 100. Có thể đóng tab và xem lại kết quả sau khi đăng nhập. Phạm vi ban đầu gồm 5 câu trả lời ngắn và 5 câu nêu quan điểm trong catalog hiện tại.

## Cách tính điểm

Mỗi tiêu chí nhận từ 0 đến 4 theo mô tả mức trong catalog. Worker tính tổng các tích điểm tiêu chí với trọng số, chia 4 rồi làm tròn một lần. Lưu phiên bản tiêu chí và model cùng kết quả.

| Dạng đề | Nội dung | Mạch lạc | Ngữ pháp | Từ vựng |
| --- | --- | --- | --- | --- |
| Trả lời câu hỏi | Đúng trọng tâm và đủ ý 45% | 15% | 20% | 20% |
| Nêu quan điểm | Quan điểm và lý do 40% | 20% | 20% | 20% |

Ví dụ, câu trả lời ngắn đạt lần lượt 3, 2, 3, 4 được 76/100. Hiển thị “ScoreLeaf practice score” và “Based on transcript only”. Chưa quy đổi sang điểm thi TOEIC. Phát âm, trọng âm và ngữ điệu cần đánh giá từ âm thanh ở giai đoạn riêng.

## Các công việc theo thứ tự

| Mức | Công việc | Nghiệm thu |
| --- | --- | --- |
| P0.1 | Sửa cú pháp TypeScript trong worker/productive.mjs. Thêm node --check và chạy thử worker với dịch vụ giả lập trong CI. | Node 22 chạy được worker. Kiểm thử cả Writing vì dùng chung tiến trình. |
| P0.2 | Đối chiếu migration 008 với Supabase triển khai thật, bucket riêng productive-audio, quyền tài khoản, hàng đợi và quyền nhận việc. | Hai người dùng không đọc được bản thu hay điểm của nhau. Nộp trùng chỉ tạo một việc. |
| P0.3 | Dựng worker trên VPS với ffmpeg, ffprobe, whisper.cpp và dịch vụ chấm. Giữ khóa riêng trên server. | Nộp một bài thật khi laptop đã tắt. Worker nhận việc, phiên âm, chấm và lưu điểm sau khi khởi động lại. |
| P1.1 | Kiểm tra âm lượng, thời lượng và lời nói. Cho thu lại nếu bản thu im lặng, hỏng hoặc không đủ lời để đánh giá. | Hiển thị lý do và nút Record again. Không gán 0 cho lỗi thu âm hay lỗi dịch vụ. |
| P1.2 | Kiểm tra đủ 4 tiêu chí, không lặp, điểm hợp lệ, trích dẫn có trong transcript. Tính điểm bằng mã và kiểm tra kết quả với bộ mẫu. | Bài thiếu ý được giải thích. Kết quả sai cấu trúc không được công bố. |
| P1.3 | Hiển thị trạng thái hàng đợi, phiên âm và chấm. Trình bày tổng điểm, từng tiêu chí, transcript, dẫn chứng, câu mẫu và tối đa 3 việc cần cải thiện. | Tải lại vẫn xem được kết quả. Học viên nghe lại, xóa bài hoặc làm lại cùng đề và xem chênh lệch điểm. |
| P1.4 | Kiểm tra hạn mức, lỗi kết nối, hết ngân sách, tiến trình treo và xóa audio. Theo dõi tuổi việc trong hàng đợi. | Không trừ lượt hai lần khi thử lại do lỗi hệ thống. Bản thu được xóa theo yêu cầu và theo thời hạn 90 ngày. |
| P2 | Kiểm định với 24 bản thu được người chấm độc lập, chia đều hai dạng. Thử Chrome, Edge và Safari iOS. | Ít nhất 80% bài lệch tối đa 10 điểm, không có trích dẫn bịa, 90% nhận điểm trong 120 giây khi hàng đợi trống. |

## Phát hành

1. Kiểm tra cấu hình thực tế và chi phí trước khi chạy API trả phí. Giữ hạn mức thử nghiệm 2 bài mỗi ngày UTC cho mỗi tài khoản và kiểm tra ngân sách dự phòng 5 USD/tháng dùng chung với Writing.
2. Khi worker hoạt động ổn định, bật PRODUCTIVE_GRADING cho nhóm productive_beta. Tách quyền Speaking khỏi Writing trước khi mở rộng cho tất cả người dùng đã đăng nhập. Đồng bộ quyền ở Next.js và Supabase.
3. Khi đạt tiêu chí kiểm định, mở rộng từng nhóm. Nếu worker ngừng hoạt động, tạm ngừng nhận bài mới, duy trì tự luyện và quyền đọc lịch sử.
4. Giai đoạn sau thử đánh giá độ dễ hiểu, nhịp nói, trọng âm và ngữ điệu trực tiếp trên âm thanh. Kiểm định bằng mẫu nhiều giọng trước khi tính vào tổng điểm.
