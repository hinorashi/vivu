# Nghiên cứu: RAG hỏi đáp kiến thức Quê Bác cho Vi Vu

> Ngày nghiên cứu: 2026-12-06. Tài liệu **tư vấn**, chưa triển khai; không phải hợp đồng kỹ thuật của app. Quy ước: **[Sự kiện]** có nguồn chính thức; **[Đề xuất]** là ý kiến; **[Chưa chắc]** cần kiểm chứng. Giá, model, giới hạn gói đổi nhanh nên chỉ ghi nơi kiểm tra.

## Mục lục

1. [Tóm tắt](#1-tóm-tắt)
2. [Supabase](#2-supabase)
3. [OpenAI](#3-openai)
4. [Chạy cục bộ: corpus và model](#4-chạy-cục-bộ-corpus-và-model)
5. [Pipeline tri thức và an toàn](#5-pipeline-tri-thức-và-an-toàn)
6. [Nguồn chính thức ứng viên](#6-nguồn-chính-thức-ứng-viên)
7. [So sánh ba hướng MVP và rollout](#7-so-sánh-ba-hướng-mvp-và-rollout)
8. [Áp dụng cho Vi Vu](#8-áp-dụng-cho-vi-vu)
9. [Chi phí, rủi ro, câu hỏi mở](#9-chi-phí-rủi-ro-câu-hỏi-mở)

## 1. Tóm tắt

- **[Đề xuất]** Bắt đầu bằng corpus nhỏ, đã duyệt thủ công, truy hồi có trích dẫn và **từ chối khi thiếu bằng chứng**; LLM chỉ là lớp diễn đạt tùy chọn.
- **[Sự kiện]** Supabase cung cấp Postgres, pgvector, full-text search, Storage, Auth/RLS, Edge Functions, queue. Nó **không tự là model sinh văn bản và không tự crawl web**; embedding vẫn cần model/API ngoài hoặc model trong Edge Runtime.
- **[Sự kiện]** OpenAI File Search là công cụ được quản lý cho Responses API, truy vấn vector store gồm file bạn đã tải lên. Tài liệu không mô tả nó tự thu thập nội dung web.
- **[Đề xuất]** Quiz/NPC chấm điểm bằng dữ liệu tất định đã duyệt; LLM chỉ giải thích sau khi đáp án đã được chốt.

## 2. Supabase

### 2.1 Khả năng đã xác minh

- **pgvector**: extension `vector` lưu embedding trong cột Postgres; số chiều phải khớp model ([Vector columns](https://supabase.com/docs/guides/ai/vector-columns), [pgvector](https://supabase.com/docs/guides/database/extensions/pgvector)).
- **Hybrid search**: chạy tìm từ khóa (`tsvector`) và ngữ nghĩa (pgvector) riêng, rồi hợp nhất, ví dụ bằng Reciprocal Rank Fusion ([Hybrid search](https://supabase.com/docs/guides/ai/hybrid-search)). Keyword search phù hợp khi cần thuật ngữ/định danh chính xác ([Keyword search](https://supabase.com/docs/guides/ai/keyword-search)).
- **Full-text search**: dựa trên `to_tsvector`/`to_tsquery`; ví dụ chính thức dùng cấu hình `english` ([Full text search](https://supabase.com/docs/guides/database/full-text-search)). Cấu hình gồm parser và dictionary ([PostgreSQL 12.7](https://www.postgresql.org/docs/current/textsearch-configuration.html)).
- **[Chưa chắc] Tiếng Việt**: tôi không tìm thấy trong tài liệu Supabase một cấu hình tiếng Việt dựng sẵn. Cần thử trên dữ liệu thật: `simple`, bỏ dấu (`unaccent`), trigram, hoặc tách cụm từ ở bước nạp liệu. Dấu thanh và từ ghép (Làng Sen, Hoàng Trù, Nam Đàn) dễ làm keyword search sai nếu chưa chuẩn hóa. **[Đề xuất]** đo bằng bộ eval ở mục 5.4 trước khi chọn.
- **Embedding trong Edge Runtime**: hiện chỉ hỗ trợ `gte-small` (384 chiều) ([Generate Embeddings](https://supabase.com/docs/guides/ai/quickstarts/generate-text-embeddings)). Trang không nói về chất lượng tiếng Việt → **[Chưa chắc]**; cần đánh giá hoặc dùng API embedding đa ngữ.
- **Automatic embeddings**: hướng dẫn chính thức ghép trigger + `pgmq` + `pg_net` + `pg_cron` + Edge Function gọi API embedding (ví dụ OpenAI), có retry ([Automatic embeddings](https://supabase.com/docs/guides/ai/automatic-embeddings)). Đây là mẫu tham khảo, không phải bật-là-chạy.
- **RLS/Auth**: RLS là lớp phân quyền trong DB; bảng ở schema được expose mà không có RLS có thể bị đọc/ghi bởi role có grant ([RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)).
- **Edge Functions**: TypeScript/Deno, gateway có thể xác thực JWT ([Edge Functions](https://supabase.com/docs/guides/functions)). Secret lưu trong Dashboard/CLI; local đọc `supabase/functions/.env`, không commit file này ([Secrets](https://supabase.com/docs/guides/functions/secrets)).
- **Storage**: file bucket, signed URL, quyền qua RLS ([Storage](https://supabase.com/docs/guides/storage)). Phù hợp lưu bản gốc/snapshot đã được phép lưu.
- **Local Supabase**: `supabase start` cần container runtime; hợp để thử schema/function/RLS không tốn quota ([Local development](https://supabase.com/docs/guides/local-development)). Nó là backend cục bộ cho dev, **không** thay cho offline trong trình duyệt của người dùng.

### 2.2 Đề xuất

- Dùng hybrid nếu corpus lớn lên; với vài chục bài thì BM25/FTS đơn giản có thể đủ.
- Bảng nội dung có RLS rõ; client đọc qua RPC/Edge Function hẹp, không cho client ghi corpus.
- Tách project dev/prod, secret chỉ ở server (xem mục 8).

## 3. OpenAI

### 3.1 Sự kiện

- **File Search** là hosted tool trong Responses API; truy hồi ngữ nghĩa và từ khóa trên vector store của file đã tải lên ([File search](https://developers.openai.com/api/docs/guides/tools-file-search)). Kết quả có annotation `file_citation` (file_id, filename); muốn xem đoạn truy hồi cần `include: ["file_search_call.results"]` (cùng trang).
- Có thể giới hạn `max_num_results` để giảm token/latency (đổi lại chất lượng), lọc theo `attributes` (tối đa 16 cặp key-value mỗi file), tinh chỉnh `score_threshold` và trọng số hybrid ([Retrieval](https://developers.openai.com/api/docs/guides/retrieval)).
- Chunking `auto` hiện dùng 800 token, overlap 400; có thể đặt static ([API reference](https://developers.openai.com/api/reference/resources/vector_stores/subresources/files/methods/create)). Việc chunk theo từng file nên bài ngắn, chuẩn hóa sẵn sẽ dễ kiểm soát hơn.
- Xóa file khỏi vector store là eventually consistent: kết quả có thể còn chứa nội dung file đã xóa trong thời gian ngắn ([Retrieval](https://developers.openai.com/api/docs/guides/retrieval)). **[Đề xuất]** quy trình gỡ nội dung vi phạm quyền phải tính độ trễ này.
- **Dữ liệu**: từ 2023-03-01 dữ liệu gửi API không dùng để huấn luyện trừ khi bạn chọn tham gia; log chống lạm dụng mặc định giữ tới 30 ngày; `/v1/vector_stores` và `/v1/files` giữ application state đến khi xóa và không đủ điều kiện ZDR; `/v1/embeddings` có abuse log 30 ngày, ZDR eligible ([Data controls](https://developers.openai.com/api/docs/guides/your-data)).
- **Structured Outputs** ép đầu ra theo JSON Schema nhưng ứng dụng vẫn phải xử lý refusal/incomplete và kiểm tra quy tắc nghiệp vụ mà schema không diễn đạt ([Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)). Hệ quả: **không bảo đảm nội dung lịch sử đúng**; cần kiểm tra citation/ngày bằng code.
- **Giá**: tính theo token input/output của model; tự quản retrieval còn có chi phí embedding. Managed File Search tính thêm phí gọi tool và lưu vector store. [Pricing](https://developers.openai.com/api/docs/pricing) tại ngày 2026-12-06 ghi File Search trong Responses API là **2,50 USD/1.000 lượt gọi**, lưu trữ **0,10 USD/GB/ngày**, miễn phí 1 GB; token đưa vào model vẫn tính riêng. `text-embedding-3-small` là **0,02 USD/triệu token**, `text-embedding-3-large` là **0,13 USD/triệu token** ở bảng Standard. Đây là giá tham khảo, chưa gồm hosting/thuế; kiểm tra lại khi triển khai.

### 3.2 Managed File Search vs tự quản Supabase + embeddings

| Tiêu chí | OpenAI managed | Supabase + embeddings tự quản |
|---|---|---|
| Dựng nhanh | Nhanh: tải file, tạo vector store | Chậm hơn: schema, chunk, embed, RPC |
| Kiểm soát chunk/rank/metadata | Có tùy chọn nhưng đóng hộp | Toàn quyền, kiểm thử được bằng SQL |
| Metadata nguồn/quyền | Attributes giới hạn 16 cặp | Cột tùy ý, có RLS, audit |
| Dữ liệu rời hệ thống | Corpus lên OpenAI | Chỉ văn bản gửi embedding/generation |
| Xóa/thu hồi quyền | Eventually consistent | Xóa hàng ngay trong DB (vẫn còn bản đã gửi embedding theo retention) |
| Khóa nhà cung cấp | Cao hơn | Thấp hơn (đổi model được, phải embed lại) |

**[Đề xuất]** Managed phù hợp thử nghiệm với tư liệu chắc chắn được phép đưa lên; dài hạn nên tự quản nếu cần kiểm toán nguồn/quyền.

## 4. Chạy cục bộ: corpus và model

- **Offline corpus ≠ offline inference.** Có thể gói FAQ/bài đã duyệt thành JSON và tìm bằng BM25/IndexedDB mà không cần model; câu trả lời là đoạn trích có nguồn. Cái này không cần GPU.
- **Trong trình duyệt**: WebLLM chạy LLM bằng WebGPU, có hỗ trợ web worker ([WebLLM docs](https://webllm.mlc.ai/docs/)). WebGPU hiện **không phải Baseline** (MDN: chưa chạy ở mọi trình duyệt phổ biến) và cần secure context ([MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)).
- **Rủi ro [Đề xuất, suy luận từ đặc tính GPU]**: model phải tải trọng số, tốn bộ nhớ, và cạnh tranh GPU với cảnh Three.js đang render. Cần đo FPS/VRAM trên máy yếu trước khi cân nhắc; không đưa vào bundle khởi động.
- **Ollama** là runtime máy cục bộ/server có API; model local chạy trên máy cài Ollama, không phải trong trình duyệt khách ([Ollama docs](https://docs.ollama.com/)). Hợp cho dev/eval riêng tư; nếu phục vụ người dùng web thì cần backend được bảo vệ và hạ tầng inference riêng, không còn là offline trên máy khách.
- **[Chưa chắc]** chất lượng tiếng Việt của model nhỏ chạy cục bộ; phải đo trên eval riêng.

## 5. Pipeline tri thức và an toàn

### 5.1 Nạp liệu có kiểm soát (không live-search mỗi câu)

1. **Allowlist** domain/loại trang; mỗi nguồn có người duyệt và ghi nhận điều khoản sử dụng.
2. Nạp **ngoại tuyến theo lô**, có người xem; không crawl theo câu hỏi của người dùng.
3. Chuẩn hóa văn bản, giữ bản trích hợp lệ; bản gốc chỉ lưu nếu quyền cho phép.
4. Chia chunk theo cấu trúc bài (đề mục), kèm ngữ cảnh: tiêu đề, địa danh, mốc thời gian.
5. Dedup theo hash; gắn trạng thái duyệt; mới đưa vào index.
6. Phiên bản hóa; khi nguồn đổi hoặc rút quyền thì vô hiệu hóa chunk.

### 5.2 Metadata đề xuất

`source_id`, `doc_id`, `chunk_id` (ổn định), `place_id` (nullable), `topic`, `source_url`, `title`, `publisher`, `published_at`, `retrieved_at`, `version`, `review_status`, `rights` (xem 5.3), `text_hash`, `language`. **Không** buộc mọi tài liệu có `place_id` — Hoàng Trù hoặc mộ bà Hoàng Thị Loan nằm ngoài cảnh hiện tại (mục 8).

### 5.3 Quyền sử dụng

Công khai trên web **không** đồng nghĩa được lưu, trích hay tái xuất bản. Trường `rights` nên có: `unknown | link_only | quote_ok | licensed | own_written`. **[Đề xuất]** mặc định `link_only` cho tới khi có xác nhận bằng văn bản/điều khoản; liên hệ đơn vị nắm quyền khi cần.

### 5.4 Truy hồi, từ chối, an toàn

- Truy hồi: lọc metadata → hybrid/BM25 → (tuỳ chọn) rerank → ngưỡng điểm. Nếu không đạt ngưỡng hoặc không có đoạn trích, trả lời "chưa có đủ tư liệu" kèm gợi ý nguồn.
- **Prompt injection**: văn bản nạp vào là *dữ liệu không đáng tin*, cả nguồn web lẫn đầu vào người dùng. OWASP ghi RAG và fine-tuning không loại bỏ hoàn toàn rủi ro này ([OWASP LLM01:2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)). Biện pháp: tách vai trò system/data, không cho tài liệu ra lệnh, không cấp tool/secret cho model, kiểm tra citation bằng code, giới hạn độ dài/tần suất.
- **Eval tiếng Việt** (bộ nhỏ do con người viết): sự kiện, ngày tháng, địa danh/biến thể có dấu và không dấu, câu hỏi không có đáp án, câu hỏi gài, trích dẫn. Chỉ số gợi ý: recall@k của chunk đúng, tỷ lệ trích dẫn đúng nguồn, tỷ lệ từ chối đúng với câu unanswerable, tỷ lệ bịa ngày/tên, độ trễ, chi phí/câu.
- **NPC/quiz**: câu hỏi, đáp án, điểm nằm trong dữ liệu đã duyệt, chấm tất định phía server; LLM chỉ giải thích sau khi có kết quả. **Không** khẳng định NPC là lời nói thật của nhân vật lịch sử; ghi rõ "người dẫn chuyện/minh họa".

## 6. Nguồn chính thức ứng viên

Kiểm tra truy cập ngày 2026-12-06. Quyền tái sử dụng của các nguồn Chính phủ, Bảo tàng và Visit Nghe An **chưa xác minh**; cần đọc điều khoản/hỏi đơn vị trước khi lưu hoặc trích. Mục Văn hóa số có nhãn giấy phép nhưng nguồn gốc và phạm vi áp dụng cần đối chiếu thêm.

| Nguồn | Trạng thái xác minh | Dùng gợi ý |
|---|---|---|
| Cổng Thông tin điện tử Chính phủ — [Chủ tịch Hồ Chí Minh](https://chinhphu.vn/chu-tich-ho-chi-minh-68380) | Truy cập được; tiêu đề "Chủ tịch Hồ Chí Minh". Tóm tắt tìm kiếm nêu sinh 19-5-1890 ở Kim Liên, Nam Đàn, Nghệ An | Mốc tiểu sử; trích ngắn kèm link |
| Bảo tàng Hồ Chí Minh — [baotanghochiminh.vn](https://baotanghochiminh.vn) | Truy cập được (tin tức, trưng bày, bảo tàng ảo). `/robots.txt` chuyển về trang chủ nên không đọc được quy tắc robots | Tư liệu hiện vật/chuyên đề; chưa lưu nguyên văn |
| Visit Nghe An — [Khu di tích quốc gia Kim Liên](https://visitnghean.gov.vn/tin-tuc/khu-di-tich-quoc-gia-kim-lien) | Truy cập được nhưng bản fetch chỉ trả một câu mở đầu; kết quả tìm kiếm có đoạn dài hơn (thành lập 1956, 205 ha) — **cần kiểm tra trực tiếp trang đầy đủ** | Mô tả khu di tích |
| Kho dữ liệu Văn hóa số Quốc gia — [mục Kim Liên](https://dt.gov.vn/data/khu-di-tich-lich-su-kim-lien) | Truy cập được; bản ghi ghi **“Chưa xác nhận”**, nguồn cung cấp là cộng đồng Wikimedia, quyền sử dụng CC BY-SA; ảnh ghi CC BY-SA 3.0. Cần xác minh phiên bản giấy phép nội dung và chủ quản | Nguồn thứ cấp để tìm tài liệu gốc, **không coi là hồ sơ lịch sử đã xác nhận** chỉ vì nằm trên tên miền `.gov.vn` |

**Kiểm tra URL do [README](../../README.md) tham chiếu**: `https://dulichnamdan.nghean.gov.vn/vi/nhacunguyensinhsac` và `/vi/dinhlangsen` đều trả **404** trong lần kiểm tra; trang gốc `dulichnamdan.nghean.gov.vn` trả trang IIS mặc định; một URL `detailnews/?t=khu-di-tich-kim-lien&id=news_170` từ kết quả tìm kiếm cũng 404. **Kết luận: chưa xác minh được tính khả dụng hiện tại; không dùng làm nguồn đến khi tìm được URL còn sống.** Chưa xác định website chính thức riêng của Ban quản lý Khu di tích Kim Liên; nên liên hệ đơn vị để xin bộ tư liệu có nguồn và quyền sử dụng rõ ràng.

Facts trong báo cáo này về di tích chỉ dùng để minh họa việc chọn nguồn, không phải corpus đã duyệt.

## 7. So sánh ba hướng MVP và rollout

| | A. Offline curated, không LLM | B. Managed OpenAI prototype | C. Supabase + OpenAI dài hạn |
|---|---|---|---|
| Cách làm | JSON đã duyệt, BM25/FAQ, trích đoạn + link | Vector store + File Search + Responses | Postgres (FTS+pgvector) + Edge Function + queue |
| Ưu | Rẻ, riêng tư, dễ đoán, không phụ thuộc mạng | Nhanh, có citation sẵn | Kiểm soát nguồn/quyền/xóa/eval |
| Nhược | Hiểu diễn đạt tự do hạn chế, không tự tổng hợp câu trả lời | Ít kiểm soát, dữ liệu rời hệ thống, khóa nhà cung cấp | Công vận hành, cần bảo mật |
| Hợp khi | Corpus nhỏ, ưu tiên chính xác | Thử thị trường nhanh | Corpus lớn lên, nhiều nguồn |

**[Đề xuất gợi ý, không phải chuẩn]** rollout: (1) A với khoảng 30-50 bài ngắn và 50-100 quiz, đo eval; (2) nếu câu tự do cần thiết, thử B trên một tập con rights đã rõ; (3) chuyển C khi cần quản trị nguồn/quyền. Con số trên chỉ để dựng thử nghiệm; điều chỉnh theo kết quả eval.

## 8. Áp dụng cho Vi Vu

Dựa trên [README](../../README.md), phần [kiến trúc và ranh giới](../../KNOWLEDGE.md#kiến-trúc-và-ranh-giới), [trò chuyện chung](../../KNOWLEDGE.md#trò-chuyện-chung), [global-chat.js](../../src/global-chat.js) và [supabase-config.js](../../src/supabase-config.js). Toàn bộ mục này là **đề xuất**, tính năng chưa tồn tại.

- App là Vite/Three.js phục vụ tĩnh; đã có Supabase client/Auth và chat cộng đồng riêng. **[Đề xuất]** service tri thức là lớp riêng, dùng chung cho bot và NPC.
- Bot hỏi đáp **riêng tư mặc định**; không ghi câu hỏi hoặc đáp án vào `global_chat` công khai, trừ khi người dùng chọn chia sẻ rõ ràng.
- Client chỉ gửi `place_id`/`npc_id` để lọc corpus; server quyết định quyền, tập bài và đáp án quiz. Không tin client.
- Khóa OpenAI chỉ nằm ở backend/Edge Function, không trong biến `VITE_*`. Nếu cho khách chưa đăng nhập hỏi, cần hạn mức và chống lạm dụng phía server; CORS hoặc ID trình duyệt không phải bằng chứng danh tính. Quiz offline có thể chấm trên client cho vui, nhưng điểm thưởng/bảng xếp hạng đáng tin phải do server kiểm tra.
- Schema ứng dụng hiện duy nhất `vivu`; nếu thêm bảng tri thức, quyết định schema/RLS khi triển khai. Dev và prod là hai project: tách corpus, secret, khóa API.
- Giữ **skeleton-first**: UI hỏi đáp tải theo nhu cầu (`import()`), không đưa SDK/model nặng vào bundle khởi động.
- `src/places.js` có ID ổn định và ghi chú du lịch/phỏng dựng; ghi chú và graph OSM **không tự là sự thật lịch sử** hay corpus đã kiểm duyệt. Taxonomy kiến thức tách khỏi tọa độ cảnh: tư liệu Hoàng Trù, mộ bà Hoàng Thị Loan có thể có `topic`/`site` nhưng `place_id` rỗng.
- Không cập nhật KNOWLEDGE/README về RAG khi chưa triển khai.

## 9. Chi phí, rủi ro, câu hỏi mở

**Công thức chi phí mỗi tháng cho retrieval tự quản** (điền số từ bảng giá tại thời điểm triển khai, quy đổi giá token về cùng đơn vị):

`Chi phí ≈ nạp liệu một lần (token văn bản × giá embedding)`
`+ N_câu × token_embedding_câu_hỏi × giá embedding`
`+ N_câu_dùng_LLM × (token_ngữ_cảnh_truy_hồi + token_prompt) × giá input`
`+ N_câu_dùng_LLM × token_câu_trả_lời × giá output`
`+ lưu trữ/hosting (Supabase hoặc vector store) + công vận hành`

Với **managed File Search**, không cộng riêng phí embedding như luồng tự quản; thay phần retrieval bằng phí lượt gọi File Search và lưu vector store theo bảng giá, vẫn cộng token model. Lượt gọi tool không nhất thiết bằng số câu hỏi. Nạp lại tài liệu đã thay đổi cũng phát sinh công việc/chi phí; cache cần gắn phiên bản corpus để tránh trả nội dung đã bị thu hồi.

Giảm chi phí: cache câu hỏi thường gặp, giới hạn top-k, trả lời không LLM khi đủ chính xác, giới hạn tần suất theo người dùng.

**Rủi ro chính**: sai lịch sử do tóm tắt; quyền nội dung; prompt injection qua tài liệu; lộ secret khi gọi từ client; chi phí tăng đột biến; GPU/bộ nhớ khi chạy model trong cảnh 3D; dữ liệu cá nhân trong câu hỏi.

**Chưa xác minh**: quyền tái sử dụng các nguồn ở mục 6 ngoài nhãn CC BY-SA đã thấy (còn cần đối chiếu phạm vi/phiên bản); chất lượng embedding/FTS cho tiếng Việt; URL du lịch Nam Đàn do README tham chiếu; website riêng của Khu di tích Kim Liên; giá/giới hạn hiện hành khi triển khai; điều khoản robots của các site.

**Tài liệu gốc chính**: Supabase (hybrid-search, automatic-embeddings, RLS, functions/secrets), OpenAI (file search, retrieval, your-data, structured outputs, pricing), PostgreSQL text search, WebLLM, MDN WebGPU, OWASP LLM01 — các URL nằm inline ở trên.