# Ghi chú bảo trì

- JavHD dùng iframe Vidara: lấy `filecode` từ URL `/e/{code}` rồi POST JSON tới `/api/stream`, gửi URL iframe làm `Referer`; API trả URL HLS.
- Rphang hiện dùng domain `rphang.land`. Video quảng cáo có thể nằm ngoài bài viết, nên chỉ lấy media trong `.message-body .bbWrapper`.
- Viet69 có thể trả link Googlevideo trong HTML Blogger với dấu ngoặc được mã hóa thành `&quot;`; giải mã dấu phân cách và neo regex vào hostname để tránh lấy nhầm cả chuỗi HTML làm URL phát.
- 3xChina dùng player HGCloud chuyển tiếp sang Audinifer; giải mã cấu hình JWPlayer dạng Dean Edwards để lấy URL HLS mới mỗi lượt phát.
- Player 3xChina có thể trả HLS4 với segment ảnh; ưu tiên các nguồn dự phòng HLS3/HLS2 mà player gốc tự chuyển sang khi HLS4 lỗi.
- VnShow chạy PeerTube tại `s1.vnchich.vip`; dùng `/api/v1` cho danh sách, tìm kiếm và chi tiết. Bỏ qua file có nhãn `Audio only`; `vnchichv2.top` hiện trả trang Cloudron 404.
- MemoJav lấy HLS qua `/hls/get_video_info.php`; tham số `sig`/`sts` đổi theo thời gian và phản hồi JSON có tiền tố `for (;;);`, nên tạo chữ ký mới mỗi lượt phát.
