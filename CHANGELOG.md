# Nhật ký thay đổi

Nguồn nhật ký nội bộ cho người phát triển và vận hành Vi Vu, theo [Keep a Changelog 1.1.0](https://keepachangelog.com/vi/1.1.0/).

Bản dành cho người dùng ở [changelog.html](./changelog.html) dùng ngôn ngữ ngắn gọn hơn và được đưa vào ứng dụng. Hai bản giữ cùng các mốc phiên bản và phân loại thay đổi, nhưng không cần giống nhau từng câu.

## [Unreleased]

### Added

- Tab **Tư liệu Quê Bác** có khối **Thông tin bản địa cho @Sen** để quản trị viên thêm, tìm, sửa và xóa từng câu kiến thức địa phương 5–500 ký tự. Có thể dán nhiều dòng một lúc; mỗi dòng được lưu thành một bản ghi riêng để tìm kiếm, embedding và quản lý độc lập. Nút **Chép tất cả**/**Chép** hỗ trợ chuyển dữ liệu giữa dev/production. Nút **Viết lại AI** tạo phương án mới để đối chiếu với câu gốc, có **Viết lại tiếp** và chỉ cập nhật DB khi admin bấm **Lưu câu mới**. Câu đã lưu được đưa ngay vào full-text/semantic RAG của @Sen (không nằm trong Git hay hướng dẫn viên), còn bảng được bảo vệ bằng RLS/grant chỉ cho admin; cần áp các migration dữ liệu bản địa/loại usage `rewrite` và deploy lại `chat-bot`.
- Thêm Live Editor chỉ chạy local (`npm run editor`, trang `editor.html` trên `127.0.0.1`): đặt nhà, cây, đồ trang trí, xe, người từ Catalog; dời/xoay/co giãn bằng gizmo; vẽ lối đi mới, sửa hoặc ẩn đường và nhà/cây gốc; vẽ tuyến cho xe/người di chuyển với kiểu đi, tốc độ, nghỉ, lệch giờ. Có hoàn tác, kiểm tra điểm đến/tuyến/lối đi, xem diff rồi ghi thẳng vào `src/scene-edits.js` (không dùng DB). `readMap` áp chỉnh sửa trước khi dựng collision/walkways; bản build không chứa editor hay API ghi file.
- Live Editor: nhà có sẵn (kể cả nhà có lối vào trong nhà) có gizmo và xem trước tức thì; cửa, sàn và lối dẫn vào đi theo nhà. Thêm chỉ báo chạm đất (Bám đất, Hạ xuống đất), kiểu chuột “bản đồ” (kéo trái dời, kéo phải xoay) bên cạnh kiểu “quỹ đạo”, phím mũi tên/+/−/T/N/Home, nút góc nhìn và bấm đúp để bay tới. Ô tìm kiếm tăng dần (`/` hoặc `Ctrl + K`) theo tên, id, tọa độ mét hoặc GPS; lỗi Kiểm tra bấm được để bay tới và cắm ghim tại chỗ lỗi. Thanh trạng thái chia hai phần: trạng thái chung của bản đồ và vật đang chọn/ghim (tên, chip chạm đất, tọa độ mét + GPS mở Google Maps); id trong Thuộc tính có nút chép nhanh. Kiểm tra quét chạm đất mọi mô hình, kể cả vật chưa lưu và gốc từng cây OSM sinh hàng loạt: lún là lỗi (trừ vật chìm trong vùng nước), lơ lửng là cảnh báo với nhà, cây, xe, người. Giếng thêm từ Catalog không còn bị Bám đất nâng lơ lửng.
- Live Editor: nút **Vẽ lối đi** mở bản đồ 2D trải phẳng (nhà thành bóng, cây thành chấm, bật/tắt nền vệ tinh) để vẽ lớp nền ngay trên OSM: lối đi theo loại, vùng cảnh quan (bãi cỏ, ao hồ, sân lát, bãi xe, khuôn viên), bùng binh có đảo cỏ, và kéo nút để sửa ranh giới vùng gốc (khôi phục được). Lưu vào `edits.paths`/`areas`/`shapes`; về 3D tự dựng lại ao và tán cây theo lối mới. Kiểm tra lớp nền: vùng tự cắt, ao đè nhà là lỗi; lối cắt nước/nhà, đầu lối cụt, vòng lối chưa nối là cảnh báo. Nút **Vẽ tuyến** (**M**) luôn bật, thành bảng quản lý mọi tuyến xe/người (chọn, đổi kiểu đi, vẽ lại, đảo chiều). Phân biệt thuật ngữ lối (road) và tuyến (route) trong `AGENTS.md`.
- Live Editor tách thành ba chế độ **Vật thể** (**V**), **Cảnh quan** (**L**), **Tuyến đường** (**M**); cột trái đổi theo chế độ: Catalog, bộ vẽ lớp nền, hoặc danh sách xe/người có tuyến (kèm nút Xem 2D/3D). Cảnh quan sửa được footprint nhà, vùng và layout có sẵn (bãi cỏ hồ sen/bãi xe, hàng rào, sân vận động, xe đang đỗ, cây cố định/cây đa) bằng tay nắm thông minh: kéo cạnh/góc, dời, co giãn, xoay; hình tròn dùng tâm + bán kính; Ctrl/Shift/Alt hỗ trợ snap, giữ tỉ lệ và resize đối xứng. Về 3D mô hình, collision và avoidance của layout được dựng lại cùng nhau. Footprint nội bộ của cây OSM/xe chạy/chặn phụ được gắn nhãn collision-only thay vì cho sửa riêng. Công cụ **Cây** (**C**) trồng/đổi dáng tán; nút **Lớp phủ Vi Vu** so với OSM gốc. Nút **Reset** vẫn hoàn tác được sau reset.
- Dashboard quản trị bổ sung thống kê ẩn danh về thời gian hoạt động, lượt dùng Đi bộ/Bay/tour 360°/Góp ý/sơ đồ vị trí và các địa điểm được giữ xem ít nhất 8 giây. Dữ liệu cập nhật theo phiên, không lưu đường đi hay sự kiện từng thao tác.
- Hướng dẫn viên lưu lịch sử ẩn danh của từng vòng giải đố và kết quả `số câu đúng/tổng số câu` vào dashboard quản trị. Máy chủ tự chấm và chống cộng trùng; không lưu lựa chọn hay nội dung câu hỏi.
- Dashboard quản trị theo dõi được tổng số lần từng tài khoản hỏi trợ lý @Sen, số lượt trong 30 ngày và thời điểm hỏi gần nhất; bảng tổng hợp không lưu nội dung câu hỏi.
- Tab **Tư liệu Quê Bác** lưu và cho quản trị viên rà soát từng câu hỏi gửi @Sen cùng câu trả lời, điểm đang xem, nguồn và trạng thái có tư liệu hay cần tối ưu. Nhật ký được ghi cùng giao dịch với tin bot, chỉ admin đọc qua RLS/RPC, có lọc theo thời gian/trạng thái và phân trang để đọc lại câu cũ; áp toàn bộ các migration Sen mới trước khi deploy `chat-bot`.
- Tab tư liệu trên trang quản trị có hàng chờ câu hỏi @Sen chưa trả lời được (`knowledge_bot_misses`, chỉ lưu câu hỏi, điểm đang xem và thời điểm; tự xóa sau 90 ngày) để biết nên viết thêm bài nào. Admin chọn nhiều câu (hoặc chọn tất cả) để xử lý một lần qua RPC `resolve_bot_misses`, có thể kèm **ghi chú cho Sen** lưu ở `vivu.knowledge_bot_notes`; ghi chú được gửi kèm mọi câu hỏi sau đó như chỉ dẫn của ban quản trị (ví dụ cách đáp câu trêu đùa) và quản lý/xóa được ngay trong tab. Cần push migration `20261225120000_knowledge_bot_notes.sql`.
- @Sen dùng được nhà cung cấp LLM kiểu OpenAI khác (Gemini, Groq, OpenRouter, Ollama…) qua secret `LLM_BASE_URL`/`LLM_API_KEY`/`LLM_MODEL`; mặc định vẫn là OpenAI. Thêm `npm run sen:eval:dev` chấm Sen bằng bộ câu hỏi chuẩn trên Supabase dev.
- Tab tư liệu trên trang quản trị có nút **Kiểm tra kết nối LLM**: gửi một câu hỏi mẫu qua đúng đường trả lời của @Sen (kèm embedding khi dùng OpenAI) và báo nhà cung cấp, model, thời gian phản hồi hoặc lỗi gốc. Chỉ admin gọi được.
- Dashboard quản trị có khối **Chi phí gọi LLM**: tự đếm lượt gọi, lỗi, token vào/ra theo ngày, model và loại (trả lời, embedding, kiểm tra, viết lại tư liệu) vào `vivu.llm_usage_daily`, ước tính USD 30 ngày và hôm nay theo secret giá `LLM_PRICE_INPUT_PER_M`/`LLM_PRICE_OUTPUT_PER_M`/`LLM_EMBEDDING_PRICE_PER_M`. Không lưu nội dung câu hỏi hay người hỏi; cần push migration `20261225102000_llm_usage_daily.sql` cùng migration mở loại `rewrite` trước khi deploy function.
- Góc nhìn thứ ba ở Đi bộ/Bay hỗ trợ cuộn chuột thu phóng từ khoảng cách hiện tại đến xa gấp bốn lần, giữ mức zoom khi đổi góc nhìn. Chuyển góc nhìn thứ nhất vẫn dùng nút riêng, không tự đổi khi cuộn sát.
- Thêm bốn nhân vật GLB CC0/CC-BY và năm mẫu xe CC0/CC-BY cho xe đỗ và xe chạy; tất cả được chuẩn hóa tỷ lệ và nạp tăng dần. Nhân vật có `Idle`, `Walk`, `Run` và ba clip chạy theo hướng, nhưng hệ thống vẫn chặn mọi root-motion gây giật lùi.
- Thêm project skill `poly-pizza-import` cùng lệnh `asset:locomotion` để tái sử dụng quy trình kiểm tra giấy phép, prune animation, tối ưu GLB, ghi credit và kiểm chứng model Poly Pizza.
- Avatar GLB đổi mượt giữa đứng yên, đi, chạy và chạy lui/ngang; avatar procedural tăng stride/gait khi chạy. Trạng thái locomotion được đồng bộ sang người dùng online khác.
- Thêm một `CAR Model` chạy vòng quanh khu di tích trên tuyến đường bộ hiện có, thay một instance xe trước đó thay vì tăng số actor.
- Hồ sơ Vi Vu giờ hiện ảnh xem trước trực quan và cho phép chọn riêng mẫu người ở Đi bộ, máy bay ở Bay hoặc giữ “Bất ngờ mỗi chuyến”. Bốn nhân vật Poly Pizza đã nhập cũng vào chung catalog và danh sách ngẫu nhiên; lựa chọn được lưu theo tài khoản và thay ngay trên phiên hiện tại mà không bắt đầu lại hành trình.
- La bàn trên bản đồ trở thành nút có giải thích: kim quay đúng hướng bắc, label cố định hiển thị độ lệch so với phương bắc; bấm để quay camera về bắc mà vẫn giữ vị trí/độ cao.
- Thêm phím tắt `M` để bật/tắt sơ đồ vị trí, `F` để mở góp ý và `C` để mở trò chuyện chung; toàn bộ phím tắt bản đồ được quản lý tập trung.
- Thêm chat global: khách xem được cửa sổ tin gần đây nhưng chỉ tài khoản đã đăng nhập mới gửi tin; nút bên phải thích ứng mobile/PC, Enter gửi, Shift + Enter xuống dòng, badge và ba nhịp rung hoặc sáng viền khi thiết bị giảm chuyển động, cùng sự kiện vào/rời. Chủ tin và quản trị viên có thể xóa tin mà vẫn ở lại khung chat; quyền xem/xóa đều được kiểm soát ở DB qua `CHAT_HISTORY_MINUTES` và allowlist quản trị.
- Trong chat, gõ `@` để mở gợi ý kiểu Facebook gồm thành viên đang online và `@Sen`; chọn bằng ↑/↓, Enter/Tab hoặc chạm. Tên được nhắc tô nổi trong tin và người nhận thấy thông báo, còn server từ chối mention người đã rời phòng.
- Thêm trợ lý `@Sen` trong chat chung: thành viên gõ `@Sen` kèm câu hỏi, Edge Function `chat-bot` tra kho tư liệu đã duyệt (full-text + embedding tùy chọn), nhờ OpenAI diễn đạt và đăng câu trả lời công khai có trích câu hỏi và link nguồn; thiếu key hoặc OpenAI lỗi thì trích đoạn tư liệu khớp nhất. Mặc định 5 câu/thành viên/giờ; cần secret `LLM_API_KEY` và triển khai function theo SETUP.
- Thêm hướng dẫn viên tại khu nhà trưng bày với hai mục **Nghe kể** và **Giải đố** (vòng 5 câu), đọc từ cùng kho 50 bài ngắn và 100 câu đố trích từ Bảo tàng Hồ Chí Minh, Cổng Chính phủ, Cổng du lịch Nghệ An và Báo Nghệ An. Mọi môi trường chỉ hiện nội dung đã được người duyệt.
- Thêm tab **Tư liệu Quê Bác** trong `admin.html` để quản trị viên đọc, lọc, tìm, sửa và duyệt/bỏ duyệt/ngưng dùng bài cùng câu đố, kèm duyệt hàng loạt câu đố của một bài hoặc toàn bộ bài/câu đố đang chờ sau một lượt đọc. Bài và câu đố giờ lưu trên Supabase; `knowledge:seed:dev|prod` nạp bản nháp JSON mà không ghi đè chỉnh sửa, thay cho `knowledge:approve/sync`. Function `chat-bot` tự bù embedding cho bài vừa duyệt hoặc vừa sửa.
- Thành viên đã đăng nhập có thể bấm vào chỉ số thời gian/quãng đường đang Vi Vu để mở ngay popup phía trên nút, xem tổng hành trình trọn đời của chính tài khoản.
- Thêm bộ nhận diện tìm kiếm cho từng trang công khai: mô tả, canonical, Open Graph, Twitter Card, JSON-LD, sitemap và robots; khi chuyển sang domain `namdan.net`, chỉ cần đổi URL production tập trung.

### Changed

- Hướng dẫn trong pane **Thuộc tính** của Live Editor được ngắt thành các dòng phím tắt riêng, dễ đọc và quét nhanh hơn.
- Function `chat-bot` chỉ còn đọc secret `LLM_API_KEY`/`LLM_BASE_URL`/`LLM_MODEL`; bỏ `OPENAI_API_KEY` và `OPENAI_MODEL`. Embedding chỉ bật khi nhà cung cấp là OpenAI. Project đang đặt secret cũ cần chuyển sang `LLM_*` theo SETUP.
- Đi bộ và Bay có collision 3D liên tục cho actor: người chơi không xuyên nhà, nước, cây, người, xe hay người Vi Vu khác; máy bay đủ cao vẫn bay qua vật cản. Camera góc nhìn thứ ba không tham gia hitbox và giữ khoảng nhìn tự do.
- Thay Hooded Adventurer mang kiếm bằng Business Man không mang vũ khí, tiếp tục đi trên cùng tuyến và giữ cả hai bản GLB của Hooded Adventurer trong kho để có thể dùng lại sau.
- Bỏ khung sọc chữ U dưới xe đỗ để không giống khung hiển thị hitbox; footprint va chạm vẫn giữ nguyên theo layout.
- Lựa chọn lớp nền, tự xoay, nhạc, chuyển động cảnh vật và ba loại nhãn giờ tự lưu vào hồ sơ Supabase của thành viên, rồi được áp lại sau khi đăng nhập mà không cần bấm Lưu hồ sơ. Người chưa đăng nhập vẫn dùng Tùy chọn tại bản đồ và chỉ lưu nhạc cùng ba loại nhãn trên thiết bị như cũ.
- Tên ngẫu nhiên của khách Vi Vu đổi từ chuỗi ký hiệu khó đọc sang 50 biệt danh thân quen về du khách, đường xa, hành trình và hoa sen; danh sách dùng chung khi bắt đầu Vi Vu và chọn bí danh trong Hồ sơ. Tên cũ dạng `Du khách C946` được tự đổi, còn tên khách tự chọn vẫn giữ nguyên.
- Nâng cấp sơ đồ vị trí: phóng to/thu nhỏ và kéo trên PC/mobile, marker khác ngoài khung hiện sát mép kèm hướng; người đang Vi Vu dùng icon riêng biệt, la bàn và nút đóng được đồng bộ theo icon/theme của ứng dụng.
- Nút Đăng xuất chuyển vào Hồ sơ Vi Vu; trên điện thoại có thể bấm trực tiếp mà không cần trạng thái hover, đồng thời xác nhận trước khi đăng xuất.
- Dashboard quản trị chuyển thống kê hành trình theo người sang trọn đời, đồng thời bổ sung sort từng cột và phân trang 10 người.
- Tên tác giả góp ý và bình luận được bôi đậm để dễ phân biệt trong thread.
- Luồng deploy GitHub Pages chỉ dry-run và áp migration Supabase production khi `supabase/migrations/` có thay đổi; lỗi migration sẽ chặn deploy, còn deploy không liên quan schema vẫn tiếp tục bình thường.
- Trang quản trị và graph nguồn quản trị được `noindex` rõ ràng để không xuất hiện trong kết quả tìm kiếm; sitemap chỉ chứa các trang công khai.
- @Sen hỏi thẳng Gemini (`generateContent`) khi `LLM_BASE_URL` trỏ tới Gemini (dùng chung `LLM_API_KEY`/`LLM_MODEL`, không có secret Gemini riêng): gửi kèm tư liệu đã duyệt, ghi chú admin, lịch sử phiên và công cụ Google Search, nên trả lời được cả câu ngoài kho tư liệu kèm tên nguồn web chính thống và khối Search Suggestions. Gemini lỗi thì quay về nhánh RAG cũ. Bật/tắt tra cứu bằng `GEMINI_GROUNDING`. Kết quả grounding được đăng công khai trong chat chung, chưa khớp điều khoản Gemini API; rủi ro đã được chấp nhận và ghi trong SETUP.
- @Sen đọc toàn bộ tư liệu đã duyệt khi kho còn nhỏ (dưới `KNOWLEDGE_FULL_CONTEXT_CHARS`, mặc định 60.000 ký tự) thay vì chỉ 4 bài tìm được, nên ít trả lời “chưa có tư liệu” sai. Sen hiểu câu hỏi nối tiếp nhờ tối đa `KNOWLEDGE_HISTORY_TURNS` (mặc định 5) lượt hỏi–đáp @Sen gần nhất của chính người hỏi trong phiên chat hiện tại, và biết điểm đang mở ở pane địa điểm để trả lời câu kiểu “chỗ này là gì?”.

### Fixed

- Sen không còn gặp lỗi chọn nhầm overload `knowledge_search`: migration mới bỏ định nghĩa 3 tham số cũ, giữ đúng hàm 4 tham số đang hợp nhất bài đã duyệt và câu bản địa, để tìm kiếm bằng tên hoặc RPC được ổn định.
- Nút **Viết lại AI** trong tab tư liệu dùng riêng model nhẹ `gemini-3.5-flash-lite`, không còn lỗi `502` vì model dùng hết ngân sách ngắn cho suy luận nội bộ. Luồng viết lại có đủ token cho phần suy nghĩ và JSON kết quả, đồng thời báo rõ lý do nếu nhà cung cấp vẫn chặn hoặc trả phản hồi rỗng.
- Khôi phục đồng bộ thống kê hoạt động theo phiên: RPC kiểm tra số khóa JSON bằng hàm có sẵn trong PostgreSQL, thay vì trả lỗi `404/42883`. Chỉ cần áp migration Supabase, không cần thay đổi frontend.
- Đồng bộ lại checkpoint hành trình không còn lỗi `409/23505` hay `401/42501` trên `tour_sessions`: client ghi qua RPC `record_tour_session`, phiên đã lưu được trả về thành công mà không sửa số liệu cũ hay mở quyền đọc bảng; các lần gửi trùng trong một tab được gộp. Cần áp migration `20261206061223_tour_sessions_idempotent_insert.sql` trước khi deploy frontend.
- Xoay camera khi Đi bộ/Bay không còn xoay nhân vật hoặc máy bay đang đứng yên; góc nhìn thứ ba quan sát được nhiều phía của actor. Hướng actor được đồng bộ riêng, giữ nguyên khi chỉ đổi độ cao và theo đích khi Tự vi vu dù camera nhìn quanh.
- Pane Chi tiết/Tùy chọn dùng bộ nút minimized 30px trên điện thoại; khung trò chuyện chung chuyển thành sheet toàn màn hình dưới top bar, để lại nhiều chỗ hơn cho nội dung và bàn phím.
- Màn hình điện thoại lại hiện và cập nhật sơ đồ vị trí trong cả chế độ Đi bộ/Bay, kể cả khi xoay ngang thiết bị; sơ đồ thu gọn để không đè cụm điều khiển.
- Giao diện bản đồ điện thoại không còn tràn ngang: top bar và thanh trạng thái tự co theo màn hình, ổn định theo safe area và không hiện thanh cuộn ngoài ý muốn.
- Gửi bình luận không còn lỗi khi trình duyệt kết thúc vòng đời sự kiện submit trong lúc đợi Supabase và không hiện thông báo thành công dư thừa.
- Dashboard quản trị tải lại được danh sách khách Vi Vu thay vì lỗi không khớp kiểu dữ liệu email của RPC.
- Nhạc nền không còn bị lỗi trên GitHub Pages khi trình duyệt tải từng đoạn MP3.

### Security

- Thống kê tham quan, giải đố và @Sen không thu IP, User-Agent, tọa độ camera, đường đi hay lựa chọn câu hỏi; dashboard chỉ trả tổng hợp, còn nhật ký nội dung hỏi–đáp @Sen chỉ dành cho quản trị viên qua RLS/RPC và tự xóa khi tài khoản bị xóa. Client không có quyền ghi vào các bảng nhật ký.
- Góp ý và bình luận không còn trả hoặc hiển thị email tài khoản; nhãn tác giả chỉ dùng tên hiển thị hoặc bí danh đã cấu hình.
- Bundle frontend không còn chứa bản nháp tư liệu hay đáp án câu đố: hướng dẫn viên chỉ nhận mục đã duyệt qua RPC, đáp án được chấm ở server; bảng tư liệu chỉ admin đọc/sửa qua RLS và grant theo cột. Câu đố nháp có đáp án chuyển sang `private/knowledge/quiz.json` (bị `.gitignore`, dev server trả 403) để không lọt vào repo công khai.

## [0.4.0] — 04/12/2026

### Added

- Thêm nhạc nền trong **Tùy chọn**, bật mặc định, chọn ngẫu nhiên bài khởi đầu và bắt đầu cùng chế độ tự xoay sau khoảng chờ cấu hình.
- Thêm bộ điều khiển bài trước/sau, phát/tạm dừng và tải bài hiện tại. Playlist được quét đệ quy từ thư mục `music/` lúc chạy hoặc build nên thêm, đổi tên và xóa file không cần sửa mã.
- Thêm nút thu gọn ở giữa mép trái trên điện thoại để hiện hoặc ẩn các pane địa điểm, Chi tiết, Tùy chọn và Góp ý.
- Thêm chế độ Vi Vu online: khách chưa đăng nhập vẫn dùng được tên riêng hoặc tên ngẫu nhiên, xuất hiện cùng khách khác, xem khoảng cách và ghim góp ý khi di chuyển.
- Thêm system notice ở cạnh trên giữa khi khách đặt chân đến hoặc rời Làng Sen; khách ở Toàn cảnh vẫn nhận thông báo.
- Thêm hồ sơ Vi Vu để đổi tên hiển thị, bí danh và tùy chọn mặc định vi vu ẩn danh mà không bắt buộc đăng nhập.
- Thêm thống kê thời gian, quãng đường và số phiên Đi bộ/Bay trong quản trị, tổng hợp riêng cho tài khoản đã đăng nhập và khách trình duyệt.
- Thêm nhiều mẫu máy bay và chọn ngẫu nhiên mẫu người/máy bay mỗi lần bắt đầu hoặc chuyển chế độ.
- Phóng to sơ đồ vị trí để xem khách đang Vi Vu; bấm điểm trống để bắt đầu Đi bộ hoặc tự di chuyển tới đó, đóng sơ đồ bằng nút, `Esc` hoặc bấm ra ngoài.

### Changed

- Đổi lời nhắn ở luồng Bắt đầu Vi Vu và Lưu hành trình theo giọng thân mật, nêu rõ khách chưa đăng nhập vẫn có thể tham quan và lưu thống kê.
- Bấm Đi bộ/Bay chuyển chế độ ngay và dùng tên provider, tên hồ sơ hoặc bí danh hiện có thay vì mở form nhập vai mỗi lần.
- Đổi tên hiển thị hoặc bí danh sẽ cập nhật góp ý, bình luận và actor online hiện tại.
- Dev và production dùng chung tên schema Supabase `vivu`; profile/project quyết định môi trường. Feedback chỉ lưu `author_id`, còn tên, email và bí danh lấy từ hồ sơ hiện tại.
- Khách mới được chào riêng trong khi khách khác nhận thông báo đã đến Làng Sen; lời tạm biệt được gửi nhất quán khi rời.
- Khách ở Toàn cảnh chỉ nhận tổng số người đang Vi Vu, không hiện tên từng người vừa vào hoặc rời.
- Nhân vật chỉ chạy hoạt cảnh tay/chân khi thực sự di chuyển và giữ tư thế nghỉ khi đứng yên.
- Mở ghim, thread góp ý hoặc pane địa điểm trong Đi bộ/Bay không kết thúc phiên Vi Vu; các loại nhãn có thể bật/tắt riêng.
- Lưu riêng tùy chọn nhãn địa điểm, ghim góp ý và tên du khách trên thiết bị hoặc hồ sơ Supabase; mặc định ẩn nhãn địa điểm nhưng hiện ghim và tên khách.
- Khi rời Vi Vu, khách chưa đăng nhập được gợi ý nhận hành trình vào tài khoản nhưng vẫn lưu thống kê khi bỏ qua đăng nhập.
- Trên điện thoại, bộ đếm lượt truy cập thu thành nút tròn; popup tự đóng khi chạm ra ngoài hoặc hết thời gian cấu hình.
- Bỏ nhãn đầu trang không còn dùng, làm nổi bật nút Góp ý và đổi liên kết phiên bản thành nút dễ nhận biết.
- Thu gọn nhóm Góp ý, Đăng nhập và Chạy nhanh trên điện thoại; roster mặc định chỉ hiện tối đa 10 người gần nhất với giới hạn cấu hình được.

### Fixed

- Chrome chặn autoplay nhạc không còn phát cảnh báo lỗi khi chưa có thao tác người dùng.
- Popup Chi tiết/Tùy chọn trên điện thoại giới hạn đúng chiều rộng pane.
- Nút hiện/ẩn pane trên điện thoại luôn giữ ở giữa chiều cao màn hình, không bị ảnh hưởng bởi transform của pane.
- Thao tác đổi Đi bộ/Bay hoặc rời nhiều lần được xếp hàng idempotent, tránh lỗi Presence và ghi trùng phiên thống kê.
- Đóng phiên an toàn khi có lỗi hoặc thoát trang đột ngột; checkpoint thời gian/quãng đường được đồng bộ lại mà không ghi trùng.
- Không gửi system notice khi chưa có ai đang Vi Vu.

### Security

- Thông tin hồ sơ công khai được đọc qua RPC giới hạn 500 tác giả mỗi lần; email chỉ trả cho chính chủ, admin hoặc tác giả nội dung công khai không ẩn danh.
- Hồ sơ tiếp tục được RLS bảo vệ; Presence chỉ mang trạng thái tạm thời và không lưu tọa độ hay đường đi vào thống kê hành trình.

## [0.3.0] — 03/12/2026

### Added

- Thêm bãi xe, xe khách, ô tô, xe máy và xe đạp theo tuyến minh họa, cùng điều phối lộ trình, điểm đỗ và khoảng cách an toàn.
- Thêm bộ đếm lượt truy cập, số người dùng ước tính và chuỗi thống kê 30 ngày cho quản trị viên.
- Thêm bộ lọc nội dung tiếng Việt và lý do kiểm duyệt; nội dung đáng nghi chờ duyệt thay vì tự công bố.
- Bổ sung nhóm nhà vườn phỏng dựng quanh nhà Nguyễn Sinh Sắc, Nguyễn Danh Khai và Vương Hoàng Mỹ, gồm lối đất đỏ, rào, tre, cây cau, cổng và biển dẫn đường.
- Thêm **Ẩn toàn bộ nhãn** trong Tùy chọn để quan sát cảnh 3D không bị nhãn che khuất.
- Thêm **Ghim góp ý** cạnh cụm chế độ tham quan, cho phép chọn tọa độ trực tiếp và cấu hình hiệu ứng nảy.
- Thêm `npm run db:copy:prod-to-dev` để chạy thử, kiểm tra khóa ngoại và đồng bộ dữ liệu production sang dev an toàn hơn.

### Changed

- Trong chế độ Tự vi vu, phím **Q/E** và **R** đổi điểm đến hoặc chọn điểm ngẫu nhiên mà không thoát chế độ hiện tại.
- Toàn cảnh tự xoay sau một khoảng không thao tác và có thể bật/tắt trong Tùy chọn.
- Người đi bộ và phương tiện dùng chung cơ chế tránh va chạm để chờ, lùi hoặc né làn ổn định; xe nhường người tại giao cắt.
- Điều chỉnh footprint và bố cục cảnh quanh ba nếp nhà theo góc đối chiếu VR360 và StarGlobal.
- Góp ý chờ duyệt chỉ hiện marker cho tác giả; marker riêng tư, đã xóa, bị từ chối hoặc đã xử lý cập nhật theo đúng quyền xem.
- Gom tọa độ và Google Maps thành một nút; bỏ nút sao chép tọa độ riêng.
- Thu gọn pane Chi tiết trên điện thoại, phân nhóm nguồn đối chiếu và tạm ẩn nội dung phụ khi mở nguồn.
- Gom hướng dẫn Supabase, OAuth và cấu hình môi trường vào nguồn thiết lập tập trung.

### Fixed

- Sửa marker góp ý chưa duyệt hoặc riêng tư có thể xuất hiện cho người không có quyền xem.
- Sửa chuyển động xe tại đoạn vào/ra dùng chung một làn để tránh đứng khóa hoặc nhập tuyến lặp.

### Security

- Siết GRANT/RLS cho hồ sơ, quản trị, góp ý và bình luận theo vai trò `anon`, `authenticated` và admin.
- Cấp quyền tối thiểu cho `service_role` trên schema ứng dụng để vận hành admin mà không mở rộng quyền người dùng.

## [0.2.0] — 02/12/2026

### Added

- Thêm trang quản trị kiểm duyệt góp ý, bình luận, nội dung gắn cờ, nhật ký trạng thái, graph quản trị và công cụ cấp quyền admin.
- Thêm đăng nhập OAuth theo cấu hình môi trường, có thể bật hoặc tắt từng nhà cung cấp.
- Thêm thông báo `toast` thống nhất cho thành công, cảnh báo, lỗi và xác nhận.
- Thêm Điều khoản sử dụng và mở rộng chính sách quyền riêng tư cho góp ý, bình luận và dữ liệu đăng nhập.
- Tách profile dev/production cho Supabase, thêm quy trình migration qua CLI và lệnh giải phóng port.
- Thêm Service Worker cho production và tải chi tiết cảnh tăng dần sau khung nền đầu tiên.

### Changed

- Góp ý trở thành panel tích hợp trong cảnh 3D, hỗ trợ thảo luận, riêng tư/công khai, ẩn danh, bình luận và trạng thái kiểm duyệt.
- Cấu hình Supabase dùng schema riêng cho profile; OAuth callback được tách theo môi trường.
- Quản trị hỗ trợ tự duyệt nội dung sạch, giới hạn gửi, tên provider, email liên hệ và trạng thái kiểm duyệt rõ hơn.
- Cải thiện thanh điều khiển, trang quản trị/graph và bố cục mobile theo hệ nút dùng chung.
- Hiệu ứng dựng cảnh nhường frame và tôn trọng thiết lập giảm chuyển động.

### Fixed

- Sửa bố cục và trạng thái cũ khi đóng/mở panel đăng nhập, thông báo hoặc góp ý.
- Sửa luồng kiểm tra quyền trang admin và trạng thái đăng nhập.
- Giảm tình trạng asset nặng chặn khung cảnh nền; development không đăng ký Service Worker production.

### Security

- Tách quyền feedback, bình luận, hồ sơ, admin và hàm kiểm tra quyền bằng RLS cho từng schema.
- Chuyển giới hạn gửi và quyền duyệt sang chính sách dữ liệu Supabase.

## [0.1.0] — 01/12/2026

### Added

- Dựng bản đồ 3D đầu tiên cho Khu di tích Kim Liên với ảnh vệ tinh Sentinel, dữ liệu OSM, nhà, hồ, sân, cây và tuyến vào khu di tích.
- Thêm chế độ **Toàn cảnh**, **Đi bộ** và **Bay** với điều khiển chuột, cảm ứng, bàn phím và danh sách điểm đến.
- Thêm tuyến từ Quốc lộ 46 tới bãi xe, lối đi nội bộ, sơ đồ thu nhỏ và chuyển lớp vệ tinh/sơ đồ.
- Thêm người tham quan, hướng dẫn viên, xe, cờ, mặt nước, đài phun và tùy chọn tạm dừng hoạt cảnh.
- Phỏng dựng Giếng Cốc, cụm nhà Làng Sen, hồ sen, sân chính, cổng, đền, nhà tưởng niệm và công trình phụ trợ.
- Thêm liên kết Google Maps, tour VR360, nguồn đối chiếu, dữ liệu StarGlobal và graph nối điểm đến với nguồn tham khảo.
- Thêm trang graph công khai, góp ý cộng đồng, bình luận, kiểm duyệt, trang quyền riêng tư và quy trình xóa dữ liệu.
- Thêm app icon và quy trình deploy GitHub Pages.

### Changed

- Chia mặt đường, cây, cỏ, hàng rào và công trình thành module mô hình tái sử dụng, đồng thời gắn mức độ chắc chắn cho phần phỏng dựng.
- Kết nối bãi xe với các cụm điểm đến qua lộ trình tránh nhà, ao, bồn cây, tường và vật cản.

### Security

- Góp ý công khai chỉ xuất hiện sau khi duyệt; nội dung riêng tư chỉ dành cho tác giả và quản trị viên.
