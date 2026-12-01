# Ghi chú bảo trì

- JavHD dùng iframe Vidara: lấy `filecode` từ URL `/e/{code}` rồi POST JSON tới `/api/stream`, gửi URL iframe làm `Referer`; API trả URL HLS.
- Rphang hiện dùng domain `rphang.land`. Video quảng cáo có thể nằm ngoài bài viết, nên chỉ lấy media trong `.message-body .bbWrapper`.
- Viet69 có thể trả link Googlevideo trong HTML Blogger với dấu ngoặc được mã hóa thành `&quot;`; giải mã dấu phân cách và neo regex vào hostname để tránh lấy nhầm cả chuỗi HTML làm URL phát.
- 3xChina dùng player HGCloud chuyển tiếp sang Audinifer; giải mã cấu hình JWPlayer dạng Dean Edwards để lấy URL HLS mới mỗi lượt phát.
- Player 3xChina có thể trả HLS4 với segment ảnh; ưu tiên các nguồn dự phòng HLS3/HLS2 mà player gốc tự chuyển sang khi HLS4 lỗi.
- VnShow chạy PeerTube tại `s1.vnchich.vip`; dùng `/api/v1` cho danh sách, tìm kiếm và chi tiết. Bỏ qua file có nhãn `Audio only`; `vnchichv2.top` hiện trả trang Cloudron 404.
- MemoJav lấy HLS qua `/hls/get_video_info.php`; tham số `sig`/`sts` đổi theo thời gian và phản hồi JSON có tiền tố `for (;;);`, nên tạo chữ ký mới mỗi lượt phát.
- RapeLust l?u MP4 tr?c ti?p trong JSON thu?c t?nh `data-item` c?a player Flowplayer; ngu?n m?u tr? `video/mp4` v? ph?t ???c v?i URL g?c.
- JavOpen gi?u iframe `embedorigin.cc` trong `textarea#raw-payload` d?ng Base64; x?c minh Turnstile tr??c khi g?i extractor c?a SkyStream.

- KanAV lấy danh sách qua `/api/next?page=1&category=...`; domain hoạt động là `kanav.so` (`kanav.ad` trả 404).
- JavOpen xác minh Turnstile rồi thử mọi server trong `.pagination.post-tape`; `embedorigin.cc` hiện trả 401, còn VIDS.ST có URL MP4 trực tiếp.

- JavDB là trang dữ liệu; trang phim có magnet links dùng được làm nguồn torrent, nhưng trang xem trực tuyến chuyển hướng tới đăng nhập.
- SE.video t?m ki?m qua `/find/?q=`; link MP4 c? token ??ng n?m trong `flashvars.video_url` v? `video_alt_url`, n?n t?i l?i trang xem khi ph?n gi?i stream.
- MemoJav t?m ki?m to?n kho qua `render_video_sitemap.xml` (g?m URL, ti?u ??, m? t? v? thumbnail), thay v? ch? qu?t v?i trang m?i nh?t; cache ch? m?c trong 15 ph?t v? sitemap l?n.
- Bộ lọc plugin người lớn được thu hẹp: bỏ chặn các từ chung như school/student/young girl/boy, barely legal và mã 2k8; vẫn chặn cụm tuổi dưới 18 và nhãn tuổi học đường rõ ràng. Bộ lọc chỉ đọc metadata, không xác minh được tuổi diễn viên.
- Thêm 10 plugin MeSex, XViet69Z, HotSexVietnam, SexVietTuyenChon, XVietnamese, VIPWank, PornOne, Vietnamporn, BigPorn và HQPornSearch. Lọc nhãn tuổi vị thành niên và dấu hiệu rò rỉ chỉ bật trong các plugin mới; các ứng viên đang trả 403 hoặc không có trang video đã bị loại, không tìm cách vượt chặn.
- Latest ten use `lib/latest-vietnamese-adult-site.js`; keep it separate from `lib/adult-only-site.js` used by the earlier ten. MeSex embeds expose content via `EMBED_CONFIG.hls_url`/`storage_url` and ads via `tvc_mp4`, so only parse the content fields, never page-wide media URLs.
- SkyStream's repo manifest and plugin catalog use the raw `refs/heads/main` URLs; generated `.sky` bundle URLs use jsDelivr because the older raw paths and raw `.sky` requests returned HTTP 503 during repository-list troubleshooting. The workflow reapplies the raw catalog URL after `skystream deploy`.
- `latest-vietnamese-adult-site.js` has opt-in recommendation parsing and VideoObject microdata extraction for the nine targeted plugins; keep these options off elsewhere unless verified.
- HotSexVietnam, Viet69Dev, and SexVietTuyenChon currently return HLS playlists whose first segments are PNG images from `p16/p19-ad-site-sign-sg.tiktokcdn.com`; this is an upstream invalid source, not a plugin URL-parsing issue.
- Related-video support is opt-in in the shared Vietnamese-site helpers; plugin detail parsers use their existing card parsers and exclude the current item before returning recommendations.
- Beeg video items carry their source tag slug in the opaque item URL so the detail loader can request same-tag recommendations without guessing a category.
