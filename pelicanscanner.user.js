// ==UserScript==
// @name         pelicanscanner
// @namespace    https://github.com/kiendzbodoi/pelicanscanner
// @version      1.1.0
// @description  An AI auto-answer software for Edunext which auto answers questions on FlipClassroom. Works using Gemini API, available for Edunext (FU and FSC version only.)
// @author       ndglol (modded by kiennpt)
// @match        https://fsc-edunext.fpt.edu.vn/*
// @match        https://fu-edunext.fpt.edu.vn/*
// @match        https://edunext.fpt.edu.vn/*
// @updateURL    https://raw.githubusercontent.com/kiendzbodoi/pelicanscanner/main/pelicanscanner.user.js
// @downloadURL  https://raw.githubusercontent.com/kiendzbodoi/pelicanscanner/main/pelicanscanner.user.js
// @run-at       document-start
// @noframes
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_setClipboard
// @grant        GM_registerMenuCommand
// @grant        GM_notification
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @grant        GM_addElement
// @connect      generativelanguage.googleapis.com
// @connect      *
// ==/UserScript==

/*
 * ---------------------------------------------------------------------------
 * PELICANSCANNER - bản đồ mã nguồn (tìm các dấu § để nhảy tới từng phần)
 *
 *  §1  Hằng số & cài đặt mặc định     §8   Tìm ô chat / khung chat / nút gửi (VI/EN)
 *  §2  Trạng thái                     §9   (đã gỡ: không còn đọc phản hồi từ khung AI của trang)
 *  §3  Log, thông báo, lưu cài đặt    §10  Trích đáp án (thận trọng)
 *  §4  Chuẩn hoá văn bản & timer nền  §11  Ghi vào ô chat + mô phỏng sự kiện
 *  §5  Trích text, KaTeX & Canvas     §12  Clipboard (+ §12b Gemini API đa phương thức)
 *  §6  Selector thủ công, iframe      §12c Ngữ cảnh bài học & lịch sử chat
 *  §7  Quét câu hỏi (DOM + Canvas)    §13  Giao diện popup, theme & hồ sơ JSON
 *  §7b Quét dự phòng khi lỗi định dạng §14  Vòng AFK, bảng Ý định, chống ngủ tab
 *  §14b Tự chuyển sang bài tiếp theo (giới hạn số bài, tiếp tục sau khi tải lại trang)
 *
 *  [v0.0.6] SỬA LỖI "AFK: chatbot có vẻ đang bận (đã bấm nút gửi nhưng ô chat vẫn còn chữ)":
 *   - Không còn trả lời lại câu hỏi CŨ: bỏ qua thẻ câu hỏi đã có tin nhắn "Trả lời:" của học sinh, lời hỏi "sẵn sàng",
 *     hoặc dấu hiệu "Đang phân tích... / Đang chờ phản hồi..." nằm phía sau nó (xem cardState, scanMarkers).
 *   - Không bấm nút gửi khi nó đang bị khoá / đang quay / là nút Dừng (tránh huỷ phản hồi của chatbot), và đợi chatbot xử lý xong.
 *   - Nếu trong lúc đợi gửi mà chatbot ra câu khác, đáp án cũ bị huỷ và xoá khỏi ô chat (không gửi nhầm cho câu mới).
 *   - Cài đặt mới: waitWhenBusy (bật mặc định) và busyMarkers.
 *
 *  [v0.0.6] TÍNH NĂNG MỚI - QUÉT MÔN HỌC / CHỦ ĐỀ (§12d): script tự đọc môn + bài đang học từ đường dẫn trên trang
 *   (vd. "FHL3_12HHOC / 12A2 / Hóa học 12 - KNTT / Bài 8 - Amine") và/hoặc chủ đề bạn tự nhập (vd. "Vật lý lượng tử"),
 *   rồi gửi kèm Gemini ở MỌI câu hỏi để bot hiểu đúng môn, lớp và chương trình. Cài đặt mới: subjectAutoScan, studySubject.
 *
 *  [v0.0.7] BỎ GIỚI HẠN THỜI GIAN CHỜ: sau khi gửi đáp án, AFK đợi mãi cho tới khi chatbot ra câu mới (hoặc lời nhắn kết thúc),
 *   không còn tự tạm dừng sau 120 giây. Cũng không còn tạm dừng vì "bài mới không thấy chatbot" hay "chatbot vẫn đang xử lý" quá lâu.
 *   Muốn dừng thì bấm "Dừng". Đã gỡ các cài đặt nextQuestionTimeoutSec, lessonIdleTimeoutSec (bản lưu cũ có các khoá này sẽ tự bị bỏ qua).
 *
 *  [v0.0.7] QUÉT DỰ PHÒNG (§7b): khi chatbot gặp lỗi prompt và câu hỏi hiện ra thành chữ thường (không có thẻ "Câu hỏi", không có dòng
 *   "Hãy trả lời theo định dạng sau nhé"), script vẫn đọc phần tin nhắn mới nhất của chatbot (sau tin nhắn "Trả lời:" cuối cùng của học sinh)
 *   và coi là câu hỏi nếu nó giống một câu hỏi. Cài đặt mới: looseScan, hintGraceSec (thay cho requireHint: không còn chờ vô hạn dòng hướng dẫn).
 *   Nếu quét không ra gì quá 30 giây, script ghi vào nhật ký vài dòng cuối của khung chat để chẩn đoán.
 *
 *  [v0.0.7 - giao diện gọn] CHỈ ĐỔI BỐ CỤC, KHÔNG ĐỔI LOGIC: màn hình chính chỉ còn trạng thái, 9 nút (Bắt đầu | Dừng | Quét /
 *   Chép câu hỏi | Điền đáp án | Hỏi Gemini / Gemini API | Cài đặt | Prompt Editor) và nhật ký cuộn được. Các ô Môn học, Câu hỏi,
 *   Đáp án, Ngữ cảnh cùng nhóm "Cài đặt prompt nâng cao" (PROMPT_KEYS) chuyển vào hộp thoại "Prompt Editor" (buildPromptEditor, §13).
 *
 *  [v1.1.0] TỰ LÀM LẠI KHI BỊ PHẢN BÁC (autoRedoWrong, maxRedoRounds): trước đây khi chatbot hỏi lại đúng câu đó quá maxSameQuestionTries lần
 *   (= đáp án sai) thì AFK tạm dừng "để bạn tự xem". Giờ script tự quét lại ngữ cảnh (buildContext chế độ deep: bắt buộc lấy mô tả bài +
 *   đoạn chat có cả lời nhận xét/gợi ý của chatbot, ngân sách ngữ cảnh x1,5) rồi hỏi Gemini làm lại, loại các đáp án đã bị phản bác
 *   (buildPrompt tham số redo). Chỉ tạm dừng khi đã làm lại quá maxRedoRounds lần cho cùng một câu (hoặc chạm maxAutoAnswers).
 *
 *  [v1.2.0] GIAO DIỆN MỚI (CHỈ ĐỔI BỐ CỤC, KHÔNG ĐỔI LOGIC AFK): "Cài đặt" và "Gemini API" giờ mở thành hộp thoại giống Prompt Editor
 *   (cùng dùng makeModal, §13) thay vì bung ngay trên màn hình chính; nhấn Esc hoặc bấm ra ngoài để đóng. Đã gỡ các nút làm tay
 *   "Chép câu hỏi", "Điền đáp án", "Hỏi Gemini" (và hai lệnh menu Tampermonkey Ask Gemini / Fill answer) vì đã có chế độ AFK tự động.
 *   Màn hình chính còn: trạng thái, 6 nút (Bắt đầu | Dừng | Quét | Gemini API | Cài đặt | Prompt Editor) và nhật ký (Chép log, Đặt lại trạng thái).
 *
 *  [v2.12.0] NHÁNH MODDED BY KIENNPT (tích hợp xuyên suốt vào cấu trúc lõi):
 *   - Đọc đề bài Canvas (.webp trên chat-widget-49.js) kết hợp văn bản, trích KaTeX chuẩn (annotation + fallback MathML/DOM),
 *     giữ nguyên gợi ý <aside class="qd-aside"> và gợi ý sau dòng định dạng, xử lý bảng 3 lựa chọn "LÀM RÕ Ý ĐỊNH".
 *   - Chống báo động giả (UI tiếng Anh), chống lặp câu cũ, chống gửi "Sẵn sàng" và kết thúc buổi học giả.
 *   - Tăng tốc chạy nền khi ẩn tab (§4/§14: Web Worker + Silent Audio + rAF), hỗ trợ gửi đa năng (Việt/Anh) & cảnh báo 20 phút.
 *   - Tuỳ biến giao diện trong Cài đặt: Sáng / Tối (giữ accent xanh đen) / Tự custom RGB (11 phần tử), ghép ảnh nền (fill cover)
 *     kèm độ mờ Blur/Opacity/Alpha, quản lý tối đa 30 hồ sơ giao diện (Profiles) và Import/Export file .json.
 *
 *  [v2.12.1] Bổ sung nhận diện nút trả lời "Sẵn sàng" / "Ready" với điều kiện chống nhầm câu hỏi.
 *  [v2.12.2] Sửa vị trí nút: Edunext đặt nút trong .feedback-container, là phần tử riêng dưới .chat-messages,
 *     không nằm trong .assistant-row. Tìm nút ở feedback-container gắn sau tin nhắn assistant mới nhất.
 *  [v2.12.3] Chuyển namespace và URL cập nhật/tải xuống sang repository kiendzbodoi/pelicanscanner.
 *  [v1.1.0] Mở rộng tùy chỉnh giao diện cho TRANG EDUNEXT (tách riêng với theme popup):
 *   - Preset Dark Mode xám tối trung tính + điểm nhấn xanh dịu (#3b82f6), công tắc Mặc định / Dark Mode / Custom.
 *   - Chỉnh trực tiếp CSS Custom Properties (--pe-*) theo 7 nhóm thành phần (dựa trên DOM thật EduNext), chống FOUC tại document-start.
 *   - Ảnh nền trang: hỗ trợ HTTPS (fallback GM_xmlhttpRequest khi bị CSP chặn) + ảnh local nén <= 700KB (lưu kèm profile khi <= 300KB).
 *   - Bảo vệ tuyệt đối <canvas>, <img>, <video>, không dùng filter: invert(1), không chạm logic quét/Gemini API.
 *
 * CÁCH HOẠT ĐỘNG (bấm "Bắt đầu"):
 *  quét thẻ "Câu hỏi" mới nhất -> đợi chatbot viết xong (chữ đứng yên) -> ghép NGỮ CẢNH bài học ->
 *  hỏi Gemini -> điền "Trả lời: <đáp án>" vào ô chat -> gửi -> đợi câu hỏi tiếp theo -> lặp lại.
 *  Hết buổi học: nếu bật "Tự chuyển bài" thì bấm nút bài tiếp theo (tối đa N bài) rồi làm tiếp.
 *  Tự dừng khi thấy lời nhắn kết thúc buổi học (và hết giới hạn bài), khi Gemini lỗi liên tục,
 *  khi đạt giới hạn số câu, hoặc khi bạn bấm "Dừng". (Từ v0.0.7 không còn tự dừng vì chờ câu mới quá lâu.)
 *
 * NGUYÊN TẮC AN TOÀN:
 *  - Chỉ chạy trên tên miền EduNext (kiểm tra cả @match lẫn hostname lúc chạy).
 *  - Script chỉ gửi TIN NHẮN TRẢ LỜI trong khung chat (phím Enter hoặc nút "Nộp câu trả lời" của khung chat).
 *    isForbiddenControl() vẫn chặn mọi nút Nộp bài / Hoàn thành / Kết thúc / Câu tiếp theo, kể cả khi bạn đặt selector.
 *  - Ngoại lệ DUY NHẤT cho việc chuyển bài: nút "Bài tiếp theo" / chip "Học bài tiếp theo" (nhãn hoặc selector do bạn đặt; có thể nằm trong hoặc ngoài khung chat),
 *    chỉ bấm khi đã thấy lời nhắn kết thúc buổi học, bị chặn nếu nhãn có Nộp bài / Hoàn thành / Kết thúc / Chấm điểm...
 *    (isDangerousNav). Số bài tối đa mỗi lần chạy do bạn đặt (maxLessons).
 *  - Yêu cầu mạng duy nhất: tới generativelanguage.googleapis.com. Không tải thư viện ngoài.
 *  - Gemini API key lưu riêng bằng GM_setValue, không nằm trong cài đặt hay log.
 *  - Với @noframes, script chỉ chạy ở tài liệu chính; iframe khác nguồn không truy cập được.
 * ---------------------------------------------------------------------------
 */
(function () {
  'use strict';

  // ===========================================================================
  // §1  HẰNG SỐ & CÀI ĐẶT MẶC ĐỊNH
  // ===========================================================================
  const APP = "pelicanscanner";
  const VERSION = '1.1.0';
  const ROOT_ID = 'ndg-edunext-ai-scanner-root';
  const PAGE_THEME_STYLE_ID = 'ndg-edunext-page-theme-style';
  const STORE_KEY = 'ndgEdunextScanner.settings.v1';
  const THEME_STORE_KEY = 'ndgEdunextScanner.theme.v1';       // tuỳ biến giao diện popup + cấu hình trang EduNext (schema v2)
  const PAGE_BG_STORE_KEY = 'ndgEdunextScanner.pageBgData.v1'; // ảnh nền local của trang EduNext (tách riêng để nhẹ lúc document-start)
  const THEME_PROFILES_KEY = 'ndgEdunextScanner.themeProfiles.v1'; // danh sách hồ sơ giao diện custom đã lưu
  const THEME_SCHEMA_VERSION = 2;
  const MAX_THEME_PROFILES = 30;                              // số hồ sơ giao diện custom tối đa
  const PAGE_BG_MAX_BYTES = 700 * 1024;                       // giới hạn ảnh nền local toàn trang sau nén (~700 KB)
  const PAGE_BG_PROFILE_MAX_BYTES = 300 * 1024;               // chỉ lưu kèm ảnh nền local vào profile/JSON khi <= 300 KB
  const CONTEXT_STORE_KEY = 'ndgEdunextScanner.context.v1';   // ngữ cảnh tự dán, lưu riêng cho từng trang
  const HANDOFF_KEY = 'ndgEdunextScanner.handoff.v1';         // sessionStorage: giữ trạng thái khi trang tải lại lúc chuyển bài
  const RESUME_WINDOW_MS = 120000;   // sau khi bấm "Bài tiếp theo", trang phải tải lại và chạy tiếp trong chừng này ms
  const MAX_CONTEXT_PAGES = 40;  // số trang tối đa lưu ngữ cảnh tự dán
  const MAX_LOG = 80;            // số dòng log tối đa giữ trong bộ nhớ
  const SUBMIT_PATIENCE_MS = 30000;   // chatbot đang viết (nút gửi biến mất / Enter bị bỏ qua): đợi gửi tối đa chừng này ms rồi mới tạm dừng
  const MAX_CANDIDATES = 60;     // giới hạn số ứng viên chấm điểm mỗi lần quét
  const MAX_TEXT_NODES = 20000;  // giới hạn số text node duyệt khi tìm nhãn "Câu hỏi"
  const MAX_WALK_NODES = 6000;   // giới hạn số node khi trích text của một phần tử
  const TWENTY_MINUTES_MS = 20 * 60 * 1000; // cảnh báo nếu phiên làm một bài kéo dài quá 20 phút

  // Chỉ chạy trên EduNext, chỉ ở cửa sổ trên cùng và không chạy hai lần (tránh nhân đôi popup).
  if (!/(?:^|[.-])edunext\.fpt\.edu\.vn$/i.test(location.hostname)) return;
  if (window.top !== window.self) return;
  if (document.getElementById(ROOT_ID)) return;

  const DEFAULT_PREFIX =
    'Bạn đang giúp học sinh giải bài tập. Nếu là bài toán hoặc khoa học tự nhiên, HÃY TRÌNH BÀY NGẮN GỌN TỪNG BƯỚC TÍNH TOÁN NHÁP trước để đảm bảo chính xác tuyệt đối (nếu kết quả có căn thức không khai căn chẵn được thì giữ nguyên dạng sqrt(...) hoặc \sqrt{...}). Sau khi tính xong, ở DÒNG CUỐI CÙNG, bắt buộc chốt lại kết quả theo đúng định dạng: "Đáp án: <kết quả cuối cùng>" (dòng cuối chỉ ghi kết quả, không giải thích thêm ở dòng cuối).';

  // [v0.0.4] Các giá trị mặc định cũ của nextLessonLabels: nếu cài đặt đã lưu vẫn đúng bằng giá trị cũ thì tự nâng lên mặc định mới
  // (nếu không, bản lưu cũ sẽ đè mặc định mới và nút "Học bài tiếp theo" vẫn không được nhận ra).
  const OLD_NEXT_LABEL_DEFAULTS = ['Bài tiếp theo|Bài học tiếp theo|Hoạt động tiếp theo|Bài kế tiếp|Next lesson|Next activity'];

  const DEFAULTS = Object.freeze({
    questionSelector: '',
    aiInputSelector: '',           // ô chat của chatbot (nơi điền câu trả lời)
    aiSendSelector: '',
    frameSelector: '',
    questionLabels: 'Câu hỏi|Question',
    looseScan: true,               // [v0.0.7] quét dự phòng: chatbot lỗi định dạng (không thẻ "Câu hỏi"/không dòng hướng dẫn) vẫn đọc tin nhắn mới nhất như câu hỏi (xem §7b)
    hintGraceSec: 6,               // [v0.0.7] thiếu dòng "Hãy trả lời theo định dạng sau nhé": đợi chữ đứng yên chừng này giây rồi vẫn trả lời (thay cho requireHint, không chờ vô hạn)
    ignoreLabels: 'File|Link|Tệp|Tệp tin|Tập tin|Liên kết|Đường dẫn|Tải lên|Upload|Đính kèm',   // chữ của dải nút/tab giao diện ("File | Link | Question"): không phải câu hỏi
    promptPrefix: DEFAULT_PREFIX,
    answerPrefix: 'Trả lời:',
    subjectAutoScan: true,         // [v0.0.6] tự quét môn/bài đang học từ đường dẫn trên trang và gửi kèm Gemini (xem §12d)
    studySubject: '',              // [v0.0.6] môn/chủ đề bạn tự chọn hôm nay (vd. "Vật lý lượng tử"); ưu tiên hơn phần tự quét
    contextEnabled: true,          // [v0.0.3] gửi kèm ngữ cảnh bài học cho Gemini (xem §12c)
    contextUsePage: true,          // tự lấy mô tả bài học trên trang (phần ngoài khung chat)
    contextUseHistory: true,       // tự lấy đoạn chat nằm trước câu hỏi hiện tại
    contextMaxChars: 6000,         // tổng số ký tự ngữ cảnh tối đa gửi kèm
    contextSearch: false,          // cho Gemini tra Google với câu hỏi nhắc tới bài thực hành/video/tài liệu
    endMarkers: 'Gợi ý ôn tập & lời nhắn|Hẹn gặp em ở buổi học tiếp theo',
    autoReady: true,               // lời mời chuyển phần hoặc nút "Sẵn sàng"/"Ready" -> tự trả lời, không cần Gemini
    readyMarkers: 'sẵn sàng chuyển sang phần tiếp theo',
    readyReply: 'Sẵn sàng',
    waitWhenBusy: true,            // [v0.0.6] bỏ qua câu hỏi đã được trả lời/đang được chatbot xử lý; không gửi hay bấm nút khi chatbot đang bận
    busyMarkers: 'Đang phân tích|Đang chờ phản hồi|Đang suy nghĩ|Đang xử lý|Đang soạn|Đang viết|Đang gõ|Đang tạo',   // [v0.0.6] chữ báo chatbot đang bận
    minQuestionLength: 5,
    maxQuestionLength: 4000,
    pollIntervalMs: 1000,          // nhịp kiểm tra của vòng AFK
    questionSettleMs: 1500,        // chữ câu hỏi phải đứng yên chừng này ms mới coi là "viết xong"
    maxAutoAnswers: 60,            // giới hạn an toàn: số câu tự trả lời tối đa mỗi lần chạy
    maxSameQuestionTries: 2,       // cùng một câu bị hỏi lại quá số lần này thì dừng (hoặc tự làm lại nếu bật autoRedoWrong)
    autoRedoWrong: true,           // [v1.1.0] chatbot phản bác (hỏi lại cùng câu) quá maxSameQuestionTries: tự quét lại ngữ cảnh và làm lại thay vì tạm dừng
    verifyOnRebuttal: true,
    maxRedoRounds: 5,              // [v1.1.0] số lần tự làm lại tối đa cho MỘT câu; quá số này mới tạm dừng cho bạn xem
    autoNextLesson: false,         // [v0.0.3] hết buổi học thì tự bấm "Bài tiếp theo" và làm tiếp
    maxLessons: 3,                 // số bài tối đa mỗi lần chạy (tính cả bài hiện tại)
    nextLessonSelector: '',        // selector nút "Bài tiếp theo" (để trống = dò theo nhãn)
    nextLessonLabels: 'Học bài tiếp theo|Bài tiếp theo|Bài học tiếp theo|Hoạt động tiếp theo|Bài kế tiếp|Next lesson|Next activity',   // [v0.0.4] thêm "Học bài tiếp theo" (chip dưới lời nhắn kết thúc của chatbot)
    nextLessonDelaySec: 4,         // đợi chừng này giây sau khi hết bài rồi mới bấm sang bài tiếp
    nextLessonWaitSec: 25,         // sau khi bấm, đợi trang đổi bài tối đa chừng này giây
    autoAnswer: true,
    autoSubmit: true,
    submitWithEnter: true,
    geminiModel: 'gemini-flash-latest',
    geminiFallbackModel: 'gemini-flash-lite-latest',
    geminiRetries: 3,
    geminiTimeoutSec: 60,
    debugMode: false,
    debug: false
  });

  // Khoảng giá trị hợp lệ [min, max] cho các cài đặt số (chống giá trị vô lý).
  const RANGES = {
    minQuestionLength: [1, 500],
    maxQuestionLength: [100, 20000],
    contextMaxChars: [500, 30000],
    pollIntervalMs: [300, 5000],
    questionSettleMs: [500, 10000],
    maxAutoAnswers: [1, 500],
    maxSameQuestionTries: [1, 5],
    maxRedoRounds: [1, 20],
    maxLessons: [1, 30],
    nextLessonDelaySec: [1, 60],
    nextLessonWaitSec: [5, 120],
    hintGraceSec: [0, 60],
    geminiRetries: [0, 6],
    geminiTimeoutSec: [10, 300]
  };

  // Mô tả các trường trong phần Cài đặt (giao diện được dựng từ bảng này).
  const SETTINGS_SCHEMA = [
    { key: 'questionSelector', type: 'selector', label: 'Question Selector (thẻ câu hỏi)', help: 'Để trống = tự dò theo nhãn "Câu hỏi"/"Question" và lấy thẻ câu hỏi MỚI NHẤT trong khung chat.' },
    { key: 'aiInputSelector', type: 'selector', label: 'Chat Input Selector (ô nhập trả lời của chatbot)', help: 'Ô chat bên phải, nơi điền câu trả lời. Để trống = tự dò. Có thể trỏ vào khung bao ngoài, script sẽ tìm ô nhập bên trong.' },
    { key: 'aiSendSelector', type: 'selector', label: 'Send Button Selector (nút gửi, tuỳ chọn)', help: 'Chỉ dùng khi Enter không gửi được. Nút kiểu Nộp bài/Hoàn thành/Tiếp theo luôn bị từ chối; riêng nút "Nộp câu trả lời" của khung chat thì được phép.' },
    { key: 'frameSelector', type: 'selector', label: 'Chat iframe Selector (chỉ để chẩn đoán)', help: 'Nếu chatbot nằm trong iframe, nhập selector của iframe để log cho biết có truy cập được hay không.' },
    { key: 'questionLabels', type: 'text', label: 'Nhãn câu hỏi (ngăn cách bằng |)', help: '"Câu hỏi" và "Question" luôn được hỗ trợ thêm.' },
    { key: 'ignoreLabels', type: 'text', label: 'Chữ giao diện cần bỏ qua (ngăn cách bằng |)', help: 'Dải nút/tab như "File | Link | Question" ở đầu khung chat KHÔNG phải câu hỏi. Khối nào chỉ gồm các chữ này (và nhãn câu hỏi) sẽ bị bỏ qua.' },
    { key: 'looseScan', type: 'bool', label: 'Quét dự phòng: khi chatbot lỗi định dạng (câu hỏi hiện ra thành chữ thường, không có thẻ "Câu hỏi" / dòng hướng dẫn) vẫn đọc tin nhắn mới nhất của chatbot như một câu hỏi' },
    { key: 'hintGraceSec', type: 'number', label: 'Thiếu dòng "Hãy trả lời theo định dạng sau nhé": đợi chữ đứng yên (giây) rồi vẫn trả lời', help: 'Từ 0 đến 60. Chatbot lỗi có thể không kèm dòng hướng dẫn; script không chờ vô hạn nữa mà trả lời sau chừng này giây chữ đứng yên.' },
    { key: 'promptPrefix', type: 'textarea', label: 'Prompt Prefix (đoạn dẫn gửi kèm cho Gemini)', help: 'Đặt trước câu hỏi, cách một dòng trống. Nên giữ yêu cầu "Đáp án: ..." trên một dòng để script trích đúng.' },
    { key: 'answerPrefix', type: 'text', label: 'Tiền tố câu trả lời gửi vào chat', help: 'Ví dụ "Trả lời:" (đúng định dạng chatbot yêu cầu). Để trống nếu chỉ muốn gửi nguyên đáp án.' },
    { key: 'subjectAutoScan', type: 'bool', label: 'Môn học: tự quét môn/bài đang học từ đường dẫn trên trang (vd. "FHL3_12HHOC / 12A2 / Hóa học 12 - KNTT / Bài 8 - Amine") và gửi kèm Gemini ở mọi câu hỏi' },
    { key: 'studySubject', type: 'text', label: 'Môn học / chủ đề hôm nay (tự nhập, tuỳ chọn)', help: 'Vd. "Vật lý lượng tử". Gửi kèm mọi câu hỏi và được ưu tiên hơn phần tự quét. Cũng sửa được ở ô "Môn học / chủ đề" trong popup. Nhớ xoá/sửa khi đổi môn.' },
    { key: 'contextEnabled', type: 'bool', label: 'Ngữ cảnh: gửi kèm ngữ cảnh bài học cho Gemini (cần cho câu hỏi kiểu "Trong bài thực hành, ...")' },
    { key: 'contextUsePage', type: 'bool', label: 'Ngữ cảnh: tự lấy mô tả bài học trên trang (phần ngoài khung chat, vd. cột bên trái)' },
    { key: 'contextUseHistory', type: 'bool', label: 'Ngữ cảnh: tự lấy đoạn chat nằm trước câu hỏi hiện tại (chatbot đã giảng/hỏi gì)' },
    { key: 'contextMaxChars', type: 'number', label: 'Ngữ cảnh tối đa gửi kèm (ký tự)', help: 'Từ 500 đến 30000. Ô "Ngữ cảnh" tự dán được ưu tiên trước, rồi mô tả bài, các câu đã trả lời, cuối cùng là đoạn chat gần nhất.' },
    { key: 'contextSearch', type: 'bool', label: 'Cho Gemini tra Google (Search grounding) với câu hỏi nhắc tới bài thực hành/video/tài liệu (chậm hơn, tốn hạn mức hơn; tự tắt nếu model không hỗ trợ)' },
    { key: 'endMarkers', type: 'text', label: 'Lời nhắn kết thúc buổi học (ngăn cách bằng |)', help: 'Khi một trong các cụm này xuất hiện SAU câu hỏi cuối, AFK tự dừng (hoặc chuyển bài nếu bật Tự chuyển bài).' },
    { key: 'autoReady', type: 'bool', label: 'Tự trả lời lời mời chuyển phần hoặc nút "Sẵn sàng" / "Ready" (không cần Gemini)' },
    { key: 'readyMarkers', type: 'text', label: 'Cụm nhận diện lời hỏi "sẵn sàng" (ngăn cách bằng |)', help: 'Câu nào của chatbot chứa một trong các cụm này (và nằm sau thẻ câu hỏi cuối) thì script tự gửi câu trả lời bên dưới. Nút có nhãn chính xác "Sẵn sàng" hoặc "Ready" được nhận diện riêng.' },
    { key: 'readyReply', type: 'text', label: 'Câu trả lời gửi đi', help: 'Gửi nguyên văn, không thêm tiền tố "Trả lời:".' },
    { key: 'waitWhenBusy', type: 'bool', label: 'Chống trả lời lại câu cũ: bỏ qua câu hỏi đã có tin nhắn "Trả lời:" / lời hỏi "sẵn sàng" / chữ "Đang phân tích..." phía sau; không gửi và không bấm nút khi chatbot còn đang xử lý' },
    { key: 'busyMarkers', type: 'text', label: 'Chữ báo "chatbot đang xử lý" (ngăn cách bằng |)', help: 'Dòng ngắn trong khung chat bắt đầu bằng một trong các cụm này (vd. "Đang phân tích...", "Đang chờ phản hồi...") thì coi là chatbot đang bận.' },
    { key: 'minQuestionLength', type: 'number', label: 'Độ dài câu hỏi tối thiểu (ký tự)', help: 'Từ 1 đến 500.' },
    { key: 'maxQuestionLength', type: 'number', label: 'Độ dài câu hỏi tối đa (ký tự)', help: 'Từ 100 đến 20000. Bỏ qua khi bạn dùng selector thủ công.' },
    { key: 'pollIntervalMs', type: 'number', label: 'Nhịp kiểm tra của AFK (ms)', help: 'Từ 300 đến 5000.' },
    { key: 'questionSettleMs', type: 'number', label: 'Đợi câu hỏi "viết xong" (ms)', help: 'Chữ câu hỏi phải đứng yên chừng này ms mới gửi Gemini. Từ 500 đến 10000. Tăng lên nếu chatbot viết chậm.' },
    { key: 'maxAutoAnswers', type: 'number', label: 'Giới hạn số câu tự trả lời mỗi lần chạy', help: 'Chốt an toàn chống lặp vô hạn. Từ 1 đến 500.' },
    { key: 'maxSameQuestionTries', type: 'number', label: 'Số lần trả lời tối đa cho cùng một câu', help: 'Nếu chatbot hỏi lại đúng câu đó (thường do đáp án sai), lần sau Gemini được báo đáp án cũ là sai. Từ 1 đến 5. Quá số này: bật \"Tự làm lại\" bên dưới thì script tự quét lại ngữ cảnh và làm tiếp, tắt thì tạm dừng.' },
    { key: 'autoRedoWrong', type: 'bool', label: 'Tự làm lại khi chatbot phản bác (hỏi lại cùng câu quá số lần trên): tự quét lại ngữ cảnh + nhận xét của chatbot rồi hỏi Gemini lại, không tạm dừng' },
    { key: 'verifyOnRebuttal', type: 'bool', label: 'Verify khi Edunext phản bác: Canvas kèm gợi ý chữ bên dưới thì Gemini kiểm tra đáp án cũ và đề xuất đáp án sửa' },
    { key: 'maxRedoRounds', type: 'number', label: 'Số lần tự làm lại tối đa cho một câu', help: 'Từ 1 đến 20. Chốt an toàn: làm lại quá số này mà chatbot vẫn phản bác thì mới tạm dừng cho bạn xem.' },
    { key: 'autoNextLesson', type: 'bool', label: 'Tự chuyển bài: hết buổi học thì bấm "Bài tiếp theo" và làm tiếp (tối đa số bài bên dưới)' },
    { key: 'maxLessons', type: 'number', label: 'Số bài tối đa mỗi lần chạy (tính cả bài hiện tại)', help: 'Từ 1 đến 30. Ví dụ 3 = bài hiện tại + 2 bài kế tiếp, rồi tự dừng.' },
    { key: 'nextLessonSelector', type: 'selector', label: 'Next Lesson Selector (nút bài tiếp theo, tuỳ chọn)', help: 'Để trống = dò theo nhãn bên dưới (xét cả nút trong và ngoài khung chat). Nếu không dò ra, dùng DevTools lấy selector của nút rồi dán vào đây.' },
    { key: 'nextLessonLabels', type: 'text', label: 'Nhãn nút bài tiếp theo (ngăn cách bằng |)', help: 'So khớp phần đầu nhãn của nút/liên kết. Nút có chữ Nộp bài/Hoàn thành/Kết thúc/Chấm điểm... luôn bị từ chối.' },
    { key: 'nextLessonDelaySec', type: 'number', label: 'Đợi trước khi sang bài tiếp (giây)', help: 'Từ 1 đến 60.' },
    { key: 'nextLessonWaitSec', type: 'number', label: 'Đợi trang đổi bài sau khi bấm (giây)', help: 'Quá thời gian này mà trang không đổi thì tạm dừng. Từ 5 đến 120.' },
    { key: 'autoAnswer', type: 'bool', label: 'Auto-answer (AFK): bấm Bắt đầu là tự quét, hỏi Gemini, điền và gửi' },
    { key: 'autoSubmit', type: 'bool', label: 'Tự gửi câu trả lời sau khi điền (tắt = chỉ điền, bạn tự bấm gửi)' },
    { key: 'submitWithEnter', type: 'bool', label: 'Gửi bằng phím Enter trong ô chat (tắt = chỉ dùng nút gửi)' },
    { key: 'geminiModel', type: 'text', label: 'Gemini model', help: 'Ví dụ gemini-flash-latest. Bấm "Kiểm tra key" trong khung Gemini API để xem model khả dụng.' },
    { key: 'geminiFallbackModel', type: 'text', label: 'Gemini model dự phòng', help: 'Dùng xen kẽ khi model chính báo quá tải (503/429). Để trống nếu không cần.' },
    { key: 'geminiRetries', type: 'number', label: 'Số lần thử lại khi Gemini lỗi tạm thời', help: 'Từ 0 đến 6. Chờ tăng dần 2s, 4s, 8s, 15s...' },
    { key: 'geminiTimeoutSec', type: 'number', label: 'Thời gian chờ Gemini (giây)', help: 'Từ 10 đến 300.' },
    { key: 'debugMode', type: 'bool', label: 'Debug mode: hiện Dashboard trên màn chính', help: 'Bật rồi bấm Lưu để hiện nút Debug ở màn chính. Các lệnh kiểm tra nằm trong Dashboard.' },
    { key: 'debug', type: 'bool', label: 'Debug: ghi chi tiết cách dò phần tử vào log', help: 'Chỉ hiện khi Debug mode bật. Bật riêng mục này nếu cần xem log chi tiết về selector và phần tử được dò.' }
  ];

  // [giao diện gọn] Cài đặt liên quan tới prompt/ngữ cảnh nằm trong hộp thoại "Prompt Editor" (mục "Cài đặt prompt nâng cao");
  // phần còn lại ở mục Cài đặt. Hai nhóm dùng chung SETTINGS_SCHEMA và lưu cùng một nơi (state.settings), chỉ khác chỗ hiển thị.
  const PROMPT_KEYS = ['promptPrefix', 'answerPrefix', 'subjectAutoScan', 'contextEnabled', 'contextUsePage', 'contextUseHistory', 'contextMaxChars', 'contextSearch'];
  function isPromptKey(key) { return PROMPT_KEYS.indexOf(key) !== -1; }
  const MAIN_KEYS = SETTINGS_SCHEMA.map(function (f) { return f.key; }).filter(function (k) { return !isPromptKey(k); });

  // Nhãn/ghi chú dùng để nhận diện. Toàn bộ so khớp dựa trên văn bản đã chuẩn hoá NFC.
  const ANSWER_LABEL_ONLY_RE = /^(?:trả lời|đáp án|answer|your answer|câu trả lời)\s*[:：]?$/iu;
  const ANSWER_ATTR_RE = /^(?:trả lời|đáp án|answer|your answer|câu trả lời|nhập (?:đáp án|câu trả lời|kết quả))/iu;
  const AI_CUE_RE = /(?<![\p{L}\p{N}])(?:ai|ask|enter)(?![\p{L}\p{N}])|hỏi|tác vụ|yêu cầu|trợ lý|tin nhắn|message|chat/iu;
  const SEARCH_CUE_RE = /tìm kiếm|search/iu;
  const STOP_LINE_RE = /^(?:trả lời|đáp án|answer|your answer)\s*[:：]?$/iu;
  const NOISE_LINE_RE = /^(?:feedback|gợi ý|hint|đã chấm bằng ai)(?:[\s:：.].*)?$/iu;
  const VOLATILE_LINE_RE = /^(?:(?:thời gian|còn lại|time|remaining)\s*[:：]?\s*)?\d{1,2}:\d{2}(?::\d{2})?$/iu;
  // Dòng hướng dẫn định dạng mà chatbot thêm SAU câu hỏi (hỗ trợ cả tiếng Việt & tiếng Anh).
  // Vừa là ranh giới cắt câu hỏi, vừa là dấu hiệu "chatbot đã viết xong câu hỏi".
  const FORMAT_HINT_RE = /\[\s*(?:đáp\s*án\s*của\s*bạn|your\s*answer)\s*\]|trả\s*lời\s*theo\s*(?:định\s*dạng|mẫu)\s*sau|điền\s*đáp\s*án\s*theo\s*mẫu\s*sau|(?:please\s+answer\s+using|use)\s+this\s+(?:answer\s+)?format/iu;
  const HAS_QUESTION_BOX_RE = /(?:^|\n)\s*(?:câu\s*hỏi|question)\s*\d*\s*[:：]|\[\s*(?:đáp\s*án\s*của\s*bạn|your\s*answer)\s*\]|(?:use|please\s+answer\s+using)\s+this\s+(?:answer\s+)?format/iu;
  const END_LESSON_SIGNAL_RE = /^_*END(?:_LESSON)?_*$|(?:gợi\s*ý\s*ôn\s*tập\s*&\s*lời\s*nhắn|hẹn\s*gặp\s*(?:lại\s*)?em\s*ở\s*buổi\s*học\s*tiếp\s*theo|chúc\s*mừng\s*(?:em|bạn)\s*(?:đã\s*)?hoàn\s*thành\s*(?:buổi\s*học|bài\s*học)|thời\s*gian\s*buổi\s*học\s*:\s*khoảng|điểm\s*buổi\s*học\s*:\s*\d+|study\s*tips\s*&\s*final\s*notes|see\s*you\s*in\s*the\s*next\s*lesson)/iu;
  const REAL_CHATBOT_ERR_TEXT_RE = /(?:xin\s*lỗi\s*,?\s*hệ\s*thống\s*(?:chưa|không)\s*xử\s*lý\s*được\s*câu\s*hỏi\s*này|không\s*nhận\s*được\s*phản\s*hồi\s*từ\s*máy\s*chủ\s*trò\s*chuyện|sorry\s*,?\s*the\s*system\s*(?:could\s*not|cannot|can't)\s*process\s*this\s*question)/iu;
  const CHATBOT_ERROR_SIGNAL_RE = /^_*CHATBOT_ERROR_*$/i;
  const READY_SIGNAL_RE = /^_*READY_*$|^sẵn\s*sàng$/iu;
  const REBUTTAL_CUE_RE = /(?:chưa|không)\s*(?:hoàn\s*toàn\s*)?(?:chính\s*xác|đúng|hợp\s*lý|đầy\s*đủ|đáp\s*ứng|đi\s*vào\s*nội\s*dung)|bạn\s*đang\s*nhầm\s*lẫn|đáp\s*án\s*(?:chưa|không|sai)|sai\s*rồi|thử\s*lại\s*lần\s*nữa|thử\s*suy\s*nghĩ\s*lại|thử\s*sửa\s*lại|xem\s*lại|kiểm\s*tra\s*lại|\b(?:incorrect|not\s+quite|wrong\s+answer|try\s+again)\b/iu;
  const NEXT_SECTION_PROMPT_RE = /(?:sẵn\s*sàng\s*chuyển\s*sang\s*phần\s*tiếp\s*theo|hỏi\s*thêm\s*về\s*lý\s*thuyết\s*hay\s*chuyển\s*sang\s*phần\s*tiếp\s*theo|chuyển\s*sang\s*phần\s*tiếp\s*theo\s*(?:luôn|nhé|chưa)|ready\s+to\s+move\s+on\s+to\s+the\s+next\s+(?:part|section))/iu;
  const EN_VI_BUSY_LINE_RE = /^[^\p{L}\p{N}]*(?:processing|analyzing|thinking|waiting\s+for\s+response|loading|generating|đang\s*(?:chuẩn\s*bị|phân\s*tích|chờ\s*phản\s*hồi|suy\s*nghĩ|xử\s*lý|soạn|viết|gõ|tạo))(?:[\s.…!]*)$/iu;
  const CANVAS_PATH_NOISE_RE = /^chat-canvas\/|(?:^|\/)[0-9a-f-]{16,}\.(?:webp|png|jpe?g)$/i;
  const EXTRA_UI_NOISE_RE = /chatbot\s+can\s+make\s+mistakes|verify\s+important\s+information|enter\s+starts\s+a\s+new\s+line|enter\s+for\s+a\s+new\s+line|shift\s*\+\s*enter\s+also\s+adds|choose\s+['"]?submit\s+answer['"]?\s+to\s+submit|chờ\s+bạn\s+chọn\s+ở\s+phía\s+trên|không\s+cần\s+nhập\s+văn\s+bản|làm\s+rõ\s+ý\s+định|ý\s+nào\s+dưới\s+đây\s+đúng\s+với\s+bạn\s+nhất|bạn\s+muốn\s+tiếp\s+tục\s+thế\s+nào|tick\s+vào\s+mục\s+phù\s+hợp|chọn\s+một\s+mục\s+bên\s+dưới|có\s+thể\s+đổi\s+lựa\s+chọn\s+trước\s+khi\s+xác\s+nhận|^(?:0[123]|tiếp\s*tục\s*sang\s*phần\s*sau|hỏi\s*lý\s*thuyết|giải\s*thích\s*đơn\s*giản\s*hơn|xác\s*nhận\s*lựa\s*chọn(?:\s*→)?|choose\s+an\s+action|type\s+your\s+question\.{0,3}|nhập\s+câu\s+hỏi\s+của\s+bạn\.{0,3}|submit\s*answers?|get\s*a\s*hint|detailed\s*explanation|simplified\s*explanation|review\s*concepts|custom\s*request|feedback|sẵn\s*sàng|thử\s*lại|retry|graded\s+by\s+ai|đã\s+chấm\s+bằng\s+ai|đã\s+dùng\s+bộ\s+đệm|cached|gợi\s*ý)$/iu;
  // Dòng mã định danh tin nhắn (ObjectId 24 ký tự hex hoặc UUID) hiển thị dưới tin nhắn: không phải nội dung câu hỏi.
  // Gemini trả lời kiểu "Vui lòng cung cấp nội dung câu hỏi" = script đã gửi nhầm một vùng KHÔNG phải câu hỏi.
  // Câu trả lời như vậy tuyệt đối không được gửi vào chat.
  const NO_QUESTION_REPLY_RE = /(?:vui lòng|xin|hãy|bạn (?:chưa|cần))\s+(?:cung cấp|gửi|nhập|cho (?:tôi|mình) biết)[^.\n]{0,40}(?:câu hỏi|đề bài|nội dung)|chưa (?:có|thấy|nhận được|cung cấp)[^.\n]{0,30}(?:câu hỏi|đề bài|nội dung)|(?:không|chưa) (?:có|thấy) câu hỏi|please (?:provide|share|send)[^.\n]{0,40}(?:question|content)|no question (?:was )?(?:provided|found)/iu;
  const ID_LINE_RE = /^(?:[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  // [v0.0.3] Câu hỏi nhắc tới một tài liệu/bài thực hành/video CỤ THỂ mà bản thân câu hỏi không chứa (cần ngữ cảnh mới trả lời được).
  const NEEDS_CONTEXT_RE = /(?:trong|theo|ở|dựa\s+(?:vào|trên)|căn\s+cứ|quan\s+sát|như)\s+(?:bài\s+|phần\s+|buổi\s+)?(?:thực\s+hành|thí\s+nghiệm|video|clip|bài\s+giảng|bài\s+học|tài\s+liệu|sách\s+giáo\s+khoa|sgk|slide|hình|bảng|đoạn\s+văn|bài\s+đọc|đồ\s+thị|sơ\s+đồ|phiếu|hoạt\s+động|mô\s+hình)|bài\s+thực\s+hành|\bin\s+(?:the\s+)?(?:lab|experiment|video|reading|text|passage|figure|table|lecture)\b/iu;
  // [v0.0.3] Gemini từ chối vì thiếu thông tin/ngữ cảnh: không được gửi câu này vào chat, thử lại hoặc nhờ người dùng dán ngữ cảnh.
  const NO_CONTEXT_REPLY_RE = /(?:không|chưa)\s+(?:có\s+|đủ\s+)*(?:thông\s+tin|dữ\s+liệu|ngữ\s+cảnh|tài\s+liệu)|thiếu\s+(?:thông\s+tin|ngữ\s+cảnh|dữ\s+liệu)|cần\s+(?:thêm\s+)?(?:thông\s+tin|ngữ\s+cảnh)|không\s+thể\s+(?:xác\s+định|trả\s+lời)|(?:insufficient|not\s+enough|missing|no)\s+(?:context|information|data)|(?:cannot|can't|unable\s+to)\s+(?:determine|answer)/iu;
  // Nút mà script KHÔNG BAO GIỜ được bấm (nộp bài, kết thúc, câu tiếp theo, chấm điểm...).
  const FORBIDDEN_CLICK_RE = /(?:nộp\s*bài|nộp|hoàn\s*thành|kết\s*thúc|finish|submit\s+(?:quiz|test|exam|assessment|answers?|attempt)|end\s+(?:quiz|test|exam)|next|tiếp\s*theo|tiếp\s*tục|câu\s*(?:tiếp|sau)|previous|check\s+answer|kiểm\s*tra\s*đáp\s*án|chấm\s*điểm)/iu;
  // [v0.0.3] Với nút CHUYỂN BÀI: vẫn chặn mọi thứ liên quan nộp/hoàn thành/kết thúc/chấm điểm/làm lại; chỉ bỏ "tiếp theo/next".
  const FORBIDDEN_NAV_RE = /(?:nộp|hoàn\s*thành|kết\s*thúc|finish|submit|complete|end\s+(?:quiz|test|exam)|check\s+answer|kiểm\s*tra\s*đáp\s*án|chấm\s*điểm|bắt\s*đầu\s*(?:làm|thi)|start\s+(?:quiz|test|exam|attempt)|làm\s*lại|học\s*lại|bài\s*hiện\s*tại|redo|restart|retry|reset|xóa|xoá|delete)/iu;
  // Ngoại lệ duy nhất: nút gửi câu trả lời của khung chat (hỗ trợ cả tiếng Việt & tiếng Anh).
  // Cụm này được gỡ khỏi nhãn trước khi đối chiếu FORBIDDEN_CLICK_RE; "Nộp bài" / "Submit quiz" vẫn bị chặn như cũ.
  const SUBMIT_ANSWER_PHRASE_RE = /(?:nộp\s*câu\s*trả\s*lời|submit\s*answers?)/giu;
  const SUBMIT_ANSWER_ONLY_RE = /^[^\p{L}\p{N}]*(?:nộp\s*câu\s*trả\s*lời|submit\s*answers?)[^\p{L}\p{N}]*$/iu;
  // Nhãn của nút gửi: chỉ xét phần đầu nhãn (bỏ ký hiệu đầu dòng như "➤ Gửi").
  const SEND_LABEL_RE = /^(?:gửi|trả lời|nộp câu trả lời|hỏi|send|ask|submit|enter)(?![\p{L}\p{N}])/iu;
  // [v0.0.5 / v2.x] Menu tác vụ hình tròn của khung chat (Việt & Anh). Chỉ "Nộp câu trả lời" / "Submit answer" là nút gửi đáp án;
  // các mục còn lại KHÔNG BAO GIỜ được bấm.
  const INTENT_LABEL_RE = /^[^\p{L}\p{N}]*(?:yêu\s*cầu\s*khác|hỏi\s*kiến\s*thức|gợi\s*ý|giải\s*thích(?:\s*kỹ)?|nói\s*dễ\s*hiểu|get\s*a\s*hint|detailed\s*explanation|simplified\s*explanation|review\s*concepts|custom\s*request|thử\s*lại|retry)(?![\p{L}\p{N}])/iu;
  const INTENT_EXACT_RE = /^[^\p{L}\p{N}]*(?:yêu\s*cầu\s*khác|hỏi\s*kiến\s*thức|gợi\s*ý|giải\s*thích\s*kỹ|nói\s*dễ\s*hiểu|get\s*a\s*hint|detailed\s*explanation|simplified\s*explanation|review\s*concepts|custom\s*request)[^\p{L}\p{N}]*$/iu;

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS', 'BUTTON', 'TEXTAREA', 'SELECT', 'INPUT', 'OPTION', 'IFRAME', 'HEAD']);
  // Bản dịch "chỉ dành cho trình đọc màn hình" (KaTeX/MathJax nhân đôi công thức) - bỏ để không lặp chữ.
  const HIDDEN_TEXT_SELECTOR = '.katex-mathml, mjx-assistive-mml, .MathJax_Preview, .MJX_Assistive_MathML, .sr-only, .visually-hidden';
  const BLOCK_DISPLAY_RE = /^(?:block|flex|grid|list-item|table(?!-cell)|flow-root)/;
  const EDITABLE_SELECTOR = 'textarea, input, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]';

  const PHASE_LABELS = {
    idle: 'Chờ', running: 'Đang theo dõi', scanning: 'Đang quét', ready: 'Sẵn sàng',
    waiting: 'Chờ Gemini', captured: 'Đã có đáp án', filling: 'Đang điền', submitting: 'Đang gửi',
    stopped: 'Đã dừng', done: 'Hoàn tất', paused: 'Tạm dừng'
  };

  // Bảng màu giao diện (Tối & Sáng đều giữ accent xanh đen #1c2437 / #2d5bd1 như mặc định; Custom chỉnh tự do theo RGB + ảnh nền)
  const THEME_COLOR_FIELDS = [
    { key: 'bg', label: 'Nền chính (khung & hộp thoại)' },
    { key: 'headBg', label: 'Nền tiêu đề / Accent xanh đen' },
    { key: 'headText', label: 'Chữ thanh tiêu đề' },
    { key: 'inputBg', label: 'Nền ô nhập & Nhật ký' },
    { key: 'text', label: 'Chữ chính' },
    { key: 'muted', label: 'Chữ phụ / Chú thích' },
    { key: 'btnBg', label: 'Nền nút thường' },
    { key: 'btnText', label: 'Chữ nút thường' },
    { key: 'primaryBg', label: 'Nền nút chính (Bắt đầu / Lưu)' },
    { key: 'primaryText', label: 'Chữ nút chính' },
    { key: 'border', label: 'Viền khung & nút' }
  ];
  const THEME_PRESETS = Object.freeze({
    dark: Object.freeze({
      bg: [20, 24, 33],
      headBg: [28, 36, 55],
      headText: [230, 234, 242],
      inputBg: [13, 16, 23],
      text: [230, 234, 242],
      muted: [143, 155, 181],
      btnBg: [38, 49, 75],
      btnText: [230, 234, 242],
      primaryBg: [45, 91, 209],
      primaryText: [255, 255, 255],
      border: [58, 70, 102]
    }),
    light: Object.freeze({
      bg: [244, 247, 252],
      headBg: [28, 36, 55],
      headText: [230, 234, 242],
      inputBg: [255, 255, 255],
      text: [20, 24, 33],
      muted: [75, 88, 120],
      btnBg: [226, 233, 247],
      btnText: [20, 24, 33],
      primaryBg: [45, 91, 209],
      primaryText: [255, 255, 255],
      border: [180, 194, 222]
    })
  });

  // ---- Cấu hình giao diện TRANG EDUNEXT (tách riêng với theme popup #ndg-edunext-ai-scanner-root) ----
  // Preset Dark Mode xám tối trung tính + điểm nhấn xanh dịu (#3b82f6); bất biến (không bị xoá khi reset custom).
  const PAGE_THEME_PRESETS = Object.freeze({
    darkGray: Object.freeze({
      pageBg: '#121212',
      pageBgAlt: '#181818',
      surface: '#1e1e1e',
      surfaceElevated: '#2a2a2a',
      headerBg: '#202020',
      sidebarBg: '#202020',
      textPrimary: '#e4e4e7',
      textSecondary: '#a1a1aa',
      textLink: '#60a5fa',
      border: '#363636',
      divider: '#3f3f46',
      accent: '#3b82f6',
      accentHover: '#60a5fa',
      accentActive: '#2563eb',
      accentText: '#ffffff',
      btnBg: '#2a2a2a',
      btnHover: '#363636',
      btnText: '#e4e4e7',
      chatBg: '#181818',
      assistantBg: '#222222',
      userBg: '#2e2e2e',
      questionBg: '#242424',
      asideBg: '#1f1f1f',
      feedbackBg: '#1e1e1e',
      inputBg: '#181818',
      inputText: '#e4e4e7',
      inputPlaceholder: '#71717a',
      inputBorder: '#3f3f46',
      inputFocus: '#3b82f6',
      overlayColor: '#121212'
    })
  });
  const PAGE_THEME_GROUPS = Object.freeze([
    {
      id: 'page',
      title: '1. Nền trang chính',
      fields: [
        { key: 'pageBg', label: 'Nền trang gốc (html/body)' },
        { key: 'pageBgAlt', label: 'Nền vùng nội dung chính' }
      ]
    },
    {
      id: 'surface',
      title: '2. Bề mặt card, panel, sidebar & header',
      fields: [
        { key: 'surface', label: 'Card / panel mặc định' },
        { key: 'surfaceElevated', label: 'Bề mặt nổi / hover / modal' },
        { key: 'headerBg', label: 'Header / thanh tab' },
        { key: 'sidebarBg', label: 'Sidebar trái / chọn học kỳ' }
      ]
    },
    {
      id: 'text',
      title: '3. Chữ chính, chữ phụ & liên kết',
      fields: [
        { key: 'textPrimary', label: 'Chữ chính' },
        { key: 'textSecondary', label: 'Chữ phụ / chú thích' },
        { key: 'textLink', label: 'Màu liên kết (link)' }
      ]
    },
    {
      id: 'border',
      title: '4. Viền & đường phân cách',
      fields: [
        { key: 'border', label: 'Viền card / khung' },
        { key: 'divider', label: 'Đường kẻ / divider' }
      ]
    },
    {
      id: 'accent',
      title: '5. Màu nhấn & nút bấm',
      fields: [
        { key: 'accent', label: 'Màu nhấn chính (accent)' },
        { key: 'accentHover', label: 'Accent khi di chuột (hover)' },
        { key: 'accentActive', label: 'Accent khi nhấn (active)' },
        { key: 'accentText', label: 'Chữ trên nút accent' },
        { key: 'btnBg', label: 'Nền nút thường' },
        { key: 'btnHover', label: 'Nền nút thường khi hover' },
        { key: 'btnText', label: 'Chữ nút thường' }
      ]
    },
    {
      id: 'chat',
      title: '6. Khung chat & câu hỏi',
      fields: [
        { key: 'chatBg', label: 'Nền khung chat' },
        { key: 'assistantBg', label: 'Tin nhắn chatbot' },
        { key: 'userBg', label: 'Tin nhắn học sinh' },
        { key: 'questionBg', label: 'Khối câu hỏi bài tập' },
        { key: 'asideBg', label: 'Khối gợi ý (aside)' },
        { key: 'feedbackBg', label: 'Khay nút phản hồi / Sẵn sàng' }
      ]
    },
    {
      id: 'input',
      title: '7. Ô nhập liệu & tìm kiếm',
      fields: [
        { key: 'inputBg', label: 'Nền ô nhập liệu' },
        { key: 'inputText', label: 'Chữ ô nhập liệu' },
        { key: 'inputPlaceholder', label: 'Chữ gợi ý (placeholder)' },
        { key: 'inputBorder', label: 'Viền ô nhập liệu' },
        { key: 'inputFocus', label: 'Viền khi focus' }
      ]
    }
  ]);
  const PAGE_BG_DEFAULTS = Object.freeze({
    source: '',
    type: 'none', // none | url | local
    overlayOpacity: 55,
    surfaceOpacity: 88,
    blur: 4,
    size: 'cover', // cover | contain
    position: 'center center',
    attachment: 'fixed' // fixed | scroll
  });
  const PAGE_BG_POSITIONS = Object.freeze([
    { value: 'center center', label: 'Giữa (center)' },
    { value: 'top center', label: 'Trên - giữa (top)' },
    { value: 'bottom center', label: 'Dưới - giữa (bottom)' },
    { value: 'left center', label: 'Trái (left)' },
    { value: 'right center', label: 'Phải (right)' }
  ]);

  // ===========================================================================
  // §2  TRẠNG THÁI (một nơi duy nhất, không có biến toàn cục rời rạc)
  // ===========================================================================
  const state = {
    settings: Object.assign({}, DEFAULTS),
    theme: null,                   // cấu hình giao diện popup + page (schema v2)
    themeProfiles: [],             // danh sách hồ sơ giao diện custom đã lưu (hỗ trợ tạo/chuyển đổi/import/export)
    pageBgData: '',                // dữ liệu ảnh nền local của trang EduNext (lưu ở PAGE_BG_STORE_KEY)
    pageBgResolvedUrl: '',         // URL đã xác thực hoặc blob/data URL fallback sau khi vượt CSP
    pageBgStatus: '',              // thông báo trạng thái nạp ảnh nền trang (ok / fallback / error)
    phase: 'idle',                 // idle | running | scanning | ready | waiting | captured | filling | submitting | stopped | done | paused
    statusMsg: 'Sẵn sàng. Bấm Bắt đầu để chạy AFK, hoặc Quét để quét thử.',
    running: false,                // vòng AFK/theo dõi đang chạy?
    afkActive: false,              // đang ở chế độ tự trả lời (để tắt thông báo lặp)
    everStopped: false,
    busy: { scan: false, send: false, fill: false },
    scannedHash: '',               // hash câu hỏi hiện hiển thị trong popup
    questionEl: null,
    questionInfo: '',
    fullResponse: '',
    answerSource: '',
    answerUncertain: false,
    answerEdited: false,
    waitToken: 0,                  // tăng lên để huỷ mọi yêu cầu Gemini đang chạy
    afkToken: 0,                   // tăng lên để huỷ vòng AFK đang chạy
    afk: null,                     // dữ liệu của lần chạy AFK hiện tại (xem newAfkRun)
    lessons: { done: 0 },          // [v0.0.3] số bài đã xong trong lần chạy này (giữ qua các bài, kể cả khi trang tải lại)
    loopTimer: null,
    aiPanelEl: null,               // khung chat (dùng để tìm nút gửi)
    pendingConfirm: null,
    logs: [],
    notifyTs: new Map(),
    reportedFrames: new Set(),
    booted: false,
    menusRegistered: false,
    renderQueued: false,
    readyDone: new WeakSet(),      // lời hỏi "sẵn sàng" đã trả lời: nhớ qua các lần bấm Bắt đầu lại (không gửi "Sẵn sàng" lần nữa)
    readyTsLast: 0,                // lần trả lời "sẵn sàng" gần nhất (cũng nhớ qua các lần chạy)
    subject: null,                 // [v0.0.6] kết quả quét môn học gần nhất (xem scanSubject)
    listEl: null,                  // [v0.0.7] danh sách tin nhắn cuộn được trong khung chat (quét dự phòng)
    listTs: 0,                     // [v0.0.7] lần dò danh sách tin nhắn gần nhất
    handledEls: new WeakSet(),     // [v0.0.6] thẻ câu hỏi đã được trả lời (nhớ qua các lần bấm Bắt đầu lại, để không trả lời lại câu cũ)
    canvasData: '',                // dữ liệu ảnh Base64 của Canvas hiện tại (nếu câu hỏi nằm trên Canvas)
    clarifyHandled: new WeakSet(), // bảng "Làm rõ ý định" đã tự động xử lý
    canvasImgRetries: new WeakMap() // số lần thử trích xuất ảnh Canvas thất bại trên mỗi phần tử
  };
  const ui = { fields: {}, buttons: {} };

  // ===========================================================================
  // §3  LOG, THÔNG BÁO, LƯU CÀI ĐẶT
  // ===========================================================================
  function log(msg, level) {
    const mark = level === 'error' ? 'x' : level === 'warn' ? '!' : '-';
    state.logs.push(new Date().toLocaleTimeString() + ' ' + mark + ' ' + msg);
    if (state.logs.length > MAX_LOG) state.logs.splice(0, state.logs.length - MAX_LOG);
    // console chỉ dùng khi bật Debug (theo yêu cầu).
    if (state.settings.debug) {
      try { (level === 'error' ? console.error : console.log)('[' + APP + ' ' + VERSION + '] ' + msg); } catch (_) { /* bỏ qua */ }
    }
    queueRender();
  }
  function dlog(msg) { if (state.settings.debug) log('[dbg] ' + msg); }
  function logError(context, err) { log(context + ': ' + ((err && err.message) || err), 'error'); }

  // Thông báo Tampermonkey có chống lặp: cùng một sự kiện không báo lại trong 3 giây.
  // Khi AFK đang chạy, chỉ thông báo các sự kiện quan trọng (force = true: kết thúc / tạm dừng).
  function notify(key, text, force) {
    if (state.afkActive && !force) return;
    const now = Date.now();
    const last = state.notifyTs.get(key);
    if (last && now - last < 3000) return;
    state.notifyTs.set(key, now);
    if (state.notifyTs.size > 30) state.notifyTs.clear();
    try {
      if (typeof GM_notification === 'function') GM_notification({ title: APP, text: text, timeout: 2500 });
    } catch (e) { dlog('GM_notification lỗi: ' + e.message); }
  }

  function clampNum(v, min, max, dflt) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : dflt;
  }
  // Làm sạch mọi giá trị đọc từ kho lưu / form: đúng kiểu, đúng khoảng.
  function sanitizeSettings(raw) {
    const s = Object.assign({}, DEFAULTS);
    for (const k of Object.keys(DEFAULTS)) {
      if (!raw || !(k in raw)) continue;
      const dv = DEFAULTS[k];
      if (typeof dv === 'boolean') s[k] = !!raw[k];
      else if (typeof dv === 'number') s[k] = clampNum(raw[k], RANGES[k][0], RANGES[k][1], dv);
      else s[k] = String(raw[k] == null ? '' : raw[k]).slice(0, 4000).trim();
    }
    if (!s.questionLabels) s.questionLabels = DEFAULTS.questionLabels;
    if (!s.readyReply) s.readyReply = DEFAULTS.readyReply;
    if (!s.nextLessonLabels || OLD_NEXT_LABEL_DEFAULTS.indexOf(s.nextLessonLabels) >= 0) s.nextLessonLabels = DEFAULTS.nextLessonLabels;
    if (!s.debugMode) s.debug = false;
    if (s.maxQuestionLength <= s.minQuestionLength) s.maxQuestionLength = s.minQuestionLength + 1;
    return s;
  }
  function loadSettings() {
    let saved = {};
    try {
      if (typeof GM_getValue === 'function') {
        const raw = GM_getValue(STORE_KEY, '');
        if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } else {
        log('GM_getValue không khả dụng: dùng cài đặt mặc định cho phiên này.', 'warn');
      }
    } catch (e) { logError('Đọc cài đặt', e); }
    state.settings = sanitizeSettings(saved);
  }
  function persistSettings() {
    try {
      if (typeof GM_setValue !== 'function') throw new Error('GM_setValue không khả dụng');
      GM_setValue(STORE_KEY, JSON.stringify(state.settings));
      return true;
    } catch (e) { logError('Lưu cài đặt', e); return false; }
  }

  // ---- Tuỳ biến giao diện (Sáng / Tối / Custom RGB + Hình nền) --------------
  function cloneRgbPalette(src) {
    const out = {};
    THEME_COLOR_FIELDS.forEach(function (f) {
      const c = (src && src[f.key]) || THEME_PRESETS.dark[f.key];
      out[f.key] = [
        clampNum(c[0], 0, 255, THEME_PRESETS.dark[f.key][0]),
        clampNum(c[1], 0, 255, THEME_PRESETS.dark[f.key][1]),
        clampNum(c[2], 0, 255, THEME_PRESETS.dark[f.key][2])
      ];
    });
    return out;
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) { return clampNum(v, 0, 255, 0).toString(16).padStart(2, '0'); }).join('');
  }
  function hexToRgb(hex) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
  }
  function safeCssBgUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (!/^(?:data:image\/[a-zA-Z0-9.+-]+;base64,|https?:\/\/|blob:https?:\/\/)/i.test(s)) return '';
    return s.replace(/[\r\n\0]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }
  function safePageHex(raw, fallback) {
    const s = String(raw || '').trim();
    const m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return fallback;
    if (m[1].length === 3) {
      return '#' + m[1].split('').map(function (c) { return c + c; }).join('').toLowerCase();
    }
    return '#' + m[1].toLowerCase();
  }
  function hexToRgbTriplet(hex, fallback) {
    const rgb = hexToRgb(safePageHex(hex, fallback || '#1e1e1e')) || [30, 30, 30];
    return rgb[0] + ',' + rgb[1] + ',' + rgb[2];
  }
  function estimateDataUrlBytes(dataUrl) {
    const s = String(dataUrl || '');
    const idx = s.indexOf(';base64,');
    if (idx === -1) return 0;
    const b64 = s.slice(idx + 8).replace(/\s+/g, '');
    const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
    return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
  }
  function clonePageColors(src) {
    const base = PAGE_THEME_PRESETS.darkGray;
    const out = {};
    Object.keys(base).forEach(function (k) {
      out[k] = safePageHex(src && src[k], base[k]);
    });
    return out;
  }
  function sanitizePageBg(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const validPos = PAGE_BG_POSITIONS.some(function (p) { return p.value === raw.position; });
    const srcRaw = String(raw.source || '').trim();
    let type = (raw.type === 'url' || raw.type === 'local' || raw.type === 'none') ? raw.type : 'none';
    let source = '';
    if (type === 'url' || (!raw.type && /^https:\/\//i.test(srcRaw))) {
      if (/^https:\/\//i.test(srcRaw)) { type = 'url'; source = srcRaw.slice(0, 2000); }
      else { type = 'none'; source = ''; }
    } else if (type === 'local') {
      // Ảnh local thực tế lưu ở PAGE_BG_STORE_KEY để theme.v1 luôn nhỏ gọn; chỉ giữ source rỗng nếu chỉ là metadata.
      source = '';
    } else {
      type = 'none';
      source = '';
    }
    return {
      source: source,
      type: type,
      overlayOpacity: clampNum(raw.overlayOpacity, 0, 95, PAGE_BG_DEFAULTS.overlayOpacity),
      surfaceOpacity: clampNum(raw.surfaceOpacity, 35, 100, PAGE_BG_DEFAULTS.surfaceOpacity),
      blur: clampNum(raw.blur, 0, 24, PAGE_BG_DEFAULTS.blur),
      size: raw.size === 'contain' ? 'contain' : 'cover',
      position: validPos ? raw.position : PAGE_BG_DEFAULTS.position,
      attachment: raw.attachment === 'scroll' ? 'scroll' : 'fixed'
    };
  }
  function sanitizePageTheme(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const mode = (raw.mode === 'dark' || raw.mode === 'custom' || raw.mode === 'off') ? raw.mode : 'off';
    return {
      mode: mode,
      colors: clonePageColors(raw.colors || PAGE_THEME_PRESETS.darkGray),
      bg: sanitizePageBg(raw.bg)
    };
  }
  function sanitizeTheme(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const mode = (raw.mode === 'light' || raw.mode === 'custom' || raw.mode === 'dark') ? raw.mode : 'dark';
    const baseColors = mode === 'light' ? THEME_PRESETS.light : THEME_PRESETS.dark;
    const colors = cloneRgbPalette(raw.colors || baseColors);
    const bgRaw = String(raw.bgImage || '').trim();
    const bgImage = /^(?:data:image\/[a-zA-Z0-9.+-]+;base64,|https?:\/\/)/i.test(bgRaw) ? bgRaw.slice(0, 2500000) : '';
    // Migration tự động từ schema v1 (không có .page) -> giữ nguyên theme popup, để page.mode = 'off' (không tự đổi màu trang cũ)
    const page = sanitizePageTheme(raw.page);
    return {
      schemaVersion: THEME_SCHEMA_VERSION,
      mode: mode,
      colors: colors,
      bgImage: bgImage,
      bgBlur: clampNum(raw.bgBlur, 0, 24, 0),
      bgOpacity: clampNum(raw.bgOpacity, 0, 100, 45),
      panelAlpha: clampNum(raw.panelAlpha, 30, 100, 80),
      activeProfileId: String(raw.activeProfileId || '').trim().slice(0, 64),
      page: page
    };
  }
  function loadPageBgData() {
    try {
      if (typeof GM_getValue !== 'function') return '';
      const raw = String(GM_getValue(PAGE_BG_STORE_KEY, '') || '').trim();
      if (!raw || !/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(raw)) return '';
      if (estimateDataUrlBytes(raw) > PAGE_BG_MAX_BYTES * 1.15) return '';
      return raw;
    } catch (e) { logError('Đọc ảnh nền trang', e); return ''; }
  }
  function persistPageBgData(dataUrl) {
    try {
      if (typeof GM_setValue !== 'function') return false;
      GM_setValue(PAGE_BG_STORE_KEY, dataUrl ? String(dataUrl) : '');
      return true;
    } catch (e) { logError('Lưu ảnh nền trang', e); return false; }
  }
  function loadTheme() {
    let saved = {};
    try {
      if (typeof GM_getValue === 'function') {
        const raw = GM_getValue(THEME_STORE_KEY, '');
        if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
      }
    } catch (e) { logError('Đọc giao diện', e); }
    state.theme = sanitizeTheme(saved);
    state.pageBgData = state.theme.page.bg.type === 'local' ? loadPageBgData() : '';
  }
  function persistTheme() {
    try {
      if (typeof GM_setValue !== 'function') return false;
      GM_setValue(THEME_STORE_KEY, JSON.stringify(state.theme));
      return true;
    } catch (e) { logError('Lưu giao diện', e); return false; }
  }
  function sanitizeThemeProfile(raw, idx) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const base = sanitizeTheme(Object.assign({}, raw, { mode: 'custom' }));
    const fallbackId = 'tp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7) + (idx ? '_' + idx : '');
    const id = String(raw.id || fallbackId).trim().slice(0, 64) || fallbackId;
    const name = collapseWs(String(raw.name || '')).slice(0, 60) || ('Hồ sơ ' + ((idx || 0) + 1));
    let pageOut = null;
    if (raw.page && typeof raw.page === 'object') {
      const sp = sanitizePageTheme(raw.page);
      let bgInline = '';
      if (sp.bg.type === 'local' && typeof raw.page.bgData === 'string' && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(raw.page.bgData)) {
        if (estimateDataUrlBytes(raw.page.bgData) <= PAGE_BG_PROFILE_MAX_BYTES) bgInline = raw.page.bgData;
      }
      pageOut = {
        mode: sp.mode,
        colors: sp.colors,
        bg: sp.bg,
        bgData: bgInline
      };
    }
    const prof = {
      id: id,
      name: name,
      parts: {
        popup: raw.parts && typeof raw.parts.popup === 'boolean' ? raw.parts.popup : true,
        page: raw.parts && typeof raw.parts.page === 'boolean' ? raw.parts.page : !!pageOut
      },
      colors: base.colors,
      bgImage: base.bgImage,
      bgBlur: base.bgBlur,
      bgOpacity: base.bgOpacity,
      panelAlpha: base.panelAlpha,
      updatedAt: Number(raw.updatedAt) || Date.now()
    };
    if (pageOut) prof.page = pageOut;
    return prof;
  }
  function loadThemeProfiles() {
    let list = [];
    try {
      if (typeof GM_getValue === 'function') {
        const raw = GM_getValue(THEME_PROFILES_KEY, '');
        if (raw) {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (Array.isArray(parsed)) list = parsed;
        }
      }
    } catch (e) { logError('Đọc hồ sơ giao diện', e); }
    const seenIds = new Set();
    state.themeProfiles = list.slice(0, MAX_THEME_PROFILES).map(function (item, idx) {
      const p = sanitizeThemeProfile(item, idx);
      while (seenIds.has(p.id)) p.id = 'tp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      seenIds.add(p.id);
      return p;
    });
  }
  function persistThemeProfiles() {
    try {
      if (typeof GM_setValue !== 'function') return false;
      GM_setValue(THEME_PROFILES_KEY, JSON.stringify(state.themeProfiles));
      return true;
    } catch (e) { logError('Lưu hồ sơ giao diện', e); return false; }
  }
  function findThemeProfile(id) {
    if (!id) return null;
    return (state.themeProfiles || []).find(function (p) { return p.id === id; }) || null;
  }
  function uniqueProfileName(baseName, ignoreId) {
    const clean = collapseWs(String(baseName || '')).slice(0, 52) || 'Hồ sơ giao diện';
    const exists = function (candidate) {
      const low = candidate.toLowerCase();
      return (state.themeProfiles || []).some(function (p) { return p.id !== ignoreId && p.name.toLowerCase() === low; });
    };
    if (!exists(clean)) return clean;
    for (let n = 2; n < 100; n++) {
      const cand = clean + ' (' + n + ')';
      if (!exists(cand)) return cand;
    }
    return clean + ' ' + Date.now().toString(36);
  }
  function applyThemeProfile(profile) {
    if (!profile) return;
    const hasPopup = profile.parts && typeof profile.parts.popup === 'boolean' ? profile.parts.popup : true;
    const hasPage = profile.parts && typeof profile.parts.page === 'boolean' ? profile.parts.page : !!profile.page;
    const page = hasPage ? sanitizePageTheme(profile.page) : (state.theme && state.theme.page);
    let missingPageImage = false;
    if (hasPage) {
      const data = String(profile.page.bgData || '');
      state.pageBgData = page.bg.type === 'local' && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(data) && estimateDataUrlBytes(data) <= PAGE_BG_PROFILE_MAX_BYTES ? data : '';
      if (page.bg.type === 'local' && !state.pageBgData) {
        page.bg.type = 'none';
        missingPageImage = true;
      }
      persistPageBgData(state.pageBgData);
      state.pageBgStatus = missingPageImage ? 'Hồ sơ không chứa ảnh nền local.' : '';
    }
    const current = state.theme || sanitizeTheme({});
    state.theme = sanitizeTheme(Object.assign({}, current, hasPopup ? {
      mode: 'custom',
      colors: cloneRgbPalette(profile.colors),
      bgImage: profile.bgImage,
      bgBlur: profile.bgBlur,
      bgOpacity: profile.bgOpacity,
      panelAlpha: profile.panelAlpha
    } : {}, {
      activeProfileId: profile.id,
      page: page
    }));
    applyTheme();
    if (hasPage) applyPageTheme(true);
    persistTheme();
    return missingPageImage;
  }
  function slugifyFileName(name) {
    const s = nfc(String(name || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
    return s || 'custom';
  }
  function downloadJsonFile(filename, dataObj) {
    const json = JSON.stringify(dataObj, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } finally {
      a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) { /* bỏ qua */ } }, 1500);
    }
  }
  function parseImportedThemeProfiles(rawText, fallbackName) {
    const data = JSON.parse(String(rawText || ''));
    let rawList = [];
    if (Array.isArray(data)) {
      rawList = data;
    } else if (data && typeof data === 'object') {
      if (Array.isArray(data.profiles)) rawList = data.profiles;
      else if (data.profile && typeof data.profile === 'object') rawList = [data.profile];
      else if ((data.popup && typeof data.popup === 'object') || (data.page && typeof data.page === 'object')) rawList = [data];
      else if (data.colors && typeof data.colors === 'object') rawList = [data];
    }
    if (!rawList.length) throw new Error('Tệp JSON không chứa dữ liệu hồ sơ giao diện hợp lệ.');
    return rawList.map(function (item, idx) {
      if (!item || typeof item !== 'object') throw new Error('Hồ sơ thứ ' + (idx + 1) + ' không hợp lệ.');
      const hasNestedPopup = item.popup && typeof item.popup === 'object';
      const legacyPopup = !!(item.colors && typeof item.colors === 'object');
      const hasPopup = !!(hasNestedPopup || legacyPopup);
      const hasPage = !!(item.page && typeof item.page === 'object');
      if (!hasPopup && !hasPage) throw new Error('Hồ sơ thứ ' + (idx + 1) + ' không chứa cấu hình Popup hoặc EduNext.');
      const popup = hasNestedPopup ? item.popup : (hasPopup ? item : {});
      const page = hasPage ? item.page : undefined;
      const copy = Object.assign({}, popup, {
        id: item.id,
        name: item.name || fallbackName,
        updatedAt: item.updatedAt,
        parts: { popup: hasPopup, page: hasPage },
        page: page
      });
      return sanitizeThemeProfile(copy, idx);
    });
  }
  function activeThemePalette(t) {
    t = t || state.theme || sanitizeTheme({});
    if (t.mode === 'dark') return THEME_PRESETS.dark;
    if (t.mode === 'light') return THEME_PRESETS.light;
    return t.colors || THEME_PRESETS.dark;
  }
  function applyTheme() {
    if (!ui.root) return;
    const t = state.theme || sanitizeTheme({});
    const pal = activeThemePalette(t);
    const st = ui.root.style;
    const setRgb = function (name, arr) { st.setProperty(name, arr[0] + ',' + arr[1] + ',' + arr[2]); };
    setRgb('--pab-bg-rgb', pal.bg);
    setRgb('--pab-head-rgb', pal.headBg);
    setRgb('--pab-head-text-rgb', pal.headText);
    setRgb('--pab-input-rgb', pal.inputBg);
    setRgb('--pab-text-rgb', pal.text);
    setRgb('--pab-muted-rgb', pal.muted);
    setRgb('--pab-btn-rgb', pal.btnBg);
    setRgb('--pab-btn-text-rgb', pal.btnText);
    setRgb('--pab-primary-rgb', pal.primaryBg);
    setRgb('--pab-primary-text-rgb', pal.primaryText);
    setRgb('--pab-border-rgb', pal.border);

    const lum = 0.299 * pal.bg[0] + 0.587 * pal.bg[1] + 0.114 * pal.bg[2];
    if (lum > 140) {
      st.setProperty('--pab-confirm-bg', '#fff7e0');
      st.setProperty('--pab-confirm-text', '#3b2d00');
      st.setProperty('--pab-confirm-border', '#d99b00');
      st.setProperty('--pab-shadow', '0 10px 32px rgba(15,23,42,.22),0 0 0 1px rgba(28,36,55,.12)');
    } else {
      st.setProperty('--pab-confirm-bg', '#241f10');
      st.setProperty('--pab-confirm-text', '#f3e8c5');
      st.setProperty('--pab-confirm-border', '#ffc857');
      st.setProperty('--pab-shadow', '0 10px 32px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.07)');
    }

    const safeBg = t.mode === 'custom' ? safeCssBgUrl(t.bgImage) : '';
    const hasBg = !!safeBg;
    ui.root.setAttribute('data-theme', t.mode);
    ui.root.setAttribute('data-has-bg', hasBg ? '1' : '0');
    st.setProperty('--pab-bg-img', hasBg ? 'url("' + safeBg + '")' : 'none');
    st.setProperty('--pab-bg-blur', (t.bgBlur || 0) + 'px');
    st.setProperty('--pab-bg-opacity', String((t.bgOpacity == null ? 45 : t.bgOpacity) / 100));
    const sAlpha = hasBg ? ((t.panelAlpha == null ? 80 : t.panelAlpha) / 100) : 1;
    st.setProperty('--pab-surface-alpha', String(sAlpha));
    st.setProperty('--pab-btn-alpha', String(hasBg ? Math.min(1, sAlpha + 0.1) : 1));
  }

  // ---- Engine CSS cho TRANG EDUNEXT (bám DOM thật, chống FOUC, bảo vệ <canvas>/<img>/<video>) ----
  const pageBgUrlCache = new Map();
  let pageBgLoadSeq = 0;
  let pageThemeStyleInjected = false;

  const PAGE_THEME_CSS = (function buildPageThemeCSS() {
    const T = 'html[data-pe-theme="dark"],html[data-pe-theme="custom"]';
    const BG = 'html[data-pe-theme="dark"][data-pe-has-bg="1"],html[data-pe-theme="custom"][data-pe-has-bg="1"]';
    const NOT_OWN = ':not(#' + ROOT_ID + '):not(#' + ROOT_ID + ' *)';
    const pageRule = function (selectors, declarations, pseudo) {
      return selectors.split(',').map(function (s) {
        return 'html[data-pe-theme] ' + s.trim() + NOT_OWN + (pseudo || '');
      }).join(',') + '{' + declarations + '}';
    };
    const scopedRule = function (selectors, declarations, pseudo) {
      const scoped = ['.class-detail-page', '.chat-popup', '.homepage-layout'].map(function (scope) {
        return selectors.split(',').map(function (s) { return scope + ' ' + s.trim(); }).join(',');
      }).join(',');
      return pageRule(scoped, declarations, pseudo);
    };
    const detailRule = function (selectors, declarations) {
      return pageRule(selectors.split(',').map(function (s) {
        return '.class-detail-page ' + s.trim();
      }).join(','), declarations);
    };
    return [
      // Chế độ nền & thanh cuộn tối dịu (không dùng filter: invert)
      'html[data-pe-theme="dark"],html[data-pe-theme="custom"]{color-scheme:dark;background-color:var(--pe-page-bg,#121212)!important;color:var(--pe-text-primary,#e4e4e7)}',
      'html[data-pe-theme="dark"] body,html[data-pe-theme="custom"] body{background-color:transparent!important;color:var(--pe-text-primary,#e4e4e7)}',
      // Lớp ảnh nền & overlay tách biệt (z-index âm, pointer-events:none, không bọc quanh <canvas>)
      'html[data-pe-has-bg="1"]::before{content:"";position:fixed;inset:-32px;z-index:-2;pointer-events:none;background-image:var(--pe-bg-img,none);background-size:var(--pe-bg-size,cover);background-position:var(--pe-bg-pos,center center);background-repeat:no-repeat;filter:blur(var(--pe-bg-blur,0px));transform:translateZ(0);will-change:transform}',
      'html[data-pe-has-bg="1"][data-pe-bg-attach="scroll"]::before{position:absolute;min-height:100%;inset:0}',
      'html[data-pe-has-bg="1"]::after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background-color:rgba(var(--pe-overlay-rgb,18,18,18),var(--pe-overlay-opacity,0.55))}',
      // Vùng khung chính EduNext (khi có ảnh nền -> cho phép nhìn xuyên qua nền ngoài)
      'html[data-pe-theme="dark"] .main-layout,html[data-pe-theme="custom"] .main-layout,' +
      'html[data-pe-theme="dark"] .content-navigation,html[data-pe-theme="custom"] .content-navigation,' +
      'html[data-pe-theme="dark"] .site-main,html[data-pe-theme="custom"] .site-main,' +
      'html[data-pe-theme="dark"] .homepage-layout,html[data-pe-theme="custom"] .homepage-layout,' +
      'html[data-pe-theme="dark"] .homepage-left-container,html[data-pe-theme="custom"] .homepage-left-container,' +
      'html[data-pe-theme="dark"] .cl-container,html[data-pe-theme="custom"] .cl-container,' +
      'html[data-pe-theme="dark"] .cl-content,html[data-pe-theme="custom"] .cl-content,' +
      'html[data-pe-theme="dark"] .cl-course-list,html[data-pe-theme="custom"] .cl-course-list,' +
      'html[data-pe-theme="dark"] [role="tabpanel"],html[data-pe-theme="custom"] [role="tabpanel"]{' +
      'background-color:rgba(var(--pe-page-bg-alt-rgb,24,24,24),var(--pe-page-shell-alpha,1));color:var(--pe-text-primary,#e4e4e7)}',
      'html[data-pe-has-bg="1"] .main-layout,html[data-pe-has-bg="1"] .content-navigation,html[data-pe-has-bg="1"] .site-main,html[data-pe-has-bg="1"] .homepage-layout,html[data-pe-has-bg="1"] .homepage-left-container,html[data-pe-has-bg="1"] .cl-container,html[data-pe-has-bg="1"] .cl-content,html[data-pe-has-bg="1"] .cl-course-list,html[data-pe-has-bg="1"] [role="tabpanel"]{background-color:transparent!important}',
      // Sidebar trái (react-pro-sidebar: dùng class semantic, bỏ qua hash .css-*)
      'html[data-pe-theme="dark"] .left-navigation,html[data-pe-theme="custom"] .left-navigation,' +
      'html[data-pe-theme="dark"] .ps-sidebar-container,html[data-pe-theme="custom"] .ps-sidebar-container,' +
      'html[data-pe-theme="dark"] .ps-menu-root,html[data-pe-theme="custom"] .ps-menu-root{' +
      'background-color:rgba(var(--pe-sidebar-rgb,32,32,32),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary,#e4e4e7);border-right:1px solid var(--pe-divider,#3f3f46)}',
      'html[data-pe-theme="dark"] .ps-menu-button,html[data-pe-theme="custom"] .ps-menu-button{color:var(--pe-text-secondary,#a1a1aa)!important;background-color:transparent!important}',
      'html[data-pe-theme="dark"] .ps-menu-button:hover,html[data-pe-theme="custom"] .ps-menu-button:hover{background-color:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-primary,#e4e4e7)!important}',
      // Header & thanh tabs (MUI Tabs semantic)
      'html[data-pe-theme="dark"] .edu-tabs-header,html[data-pe-theme="custom"] .edu-tabs-header,' +
      'html[data-pe-theme="dark"] .MuiTabs-root,html[data-pe-theme="custom"] .MuiTabs-root,' +
      'html[data-pe-theme="dark"] .w-chat-header,html[data-pe-theme="custom"] .w-chat-header{' +
      'background-color:rgba(var(--pe-header-rgb,32,32,32),var(--pe-surface-alpha,1))!important;border-bottom:1px solid var(--pe-divider,#3f3f46);color:var(--pe-text-primary,#e4e4e7)}',
      'html[data-pe-theme="dark"] .MuiTab-root,html[data-pe-theme="custom"] .MuiTab-root{color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .MuiTab-root.Mui-selected,html[data-pe-theme="custom"] .MuiTab-root.Mui-selected{color:var(--pe-accent-hover,#60a5fa)!important}',
      'html[data-pe-theme="dark"] .MuiTabs-indicator,html[data-pe-theme="custom"] .MuiTabs-indicator{background-color:var(--pe-accent,#3b82f6)!important}',
      // Course list header, notice, semester sidebar
      'html[data-pe-theme="dark"] .cl-header__title,html[data-pe-theme="custom"] .cl-header__title,' +
      'html[data-pe-theme="dark"] .cl-semester-nav__title,html[data-pe-theme="custom"] .cl-semester-nav__title,' +
      'html[data-pe-theme="dark"] .cl-card__title,html[data-pe-theme="custom"] .cl-card__title{color:var(--pe-text-primary,#e4e4e7)!important}',
      'html[data-pe-theme="dark"] .cl-header__greeting,html[data-pe-theme="custom"] .cl-header__greeting,' +
      'html[data-pe-theme="dark"] .cl-semester-nav__group-title,html[data-pe-theme="custom"] .cl-semester-nav__group-title,' +
      'html[data-pe-theme="dark"] .cl-semester-nav__full-name,html[data-pe-theme="custom"] .cl-semester-nav__full-name,' +
      'html[data-pe-theme="dark"] .cl-card__code,html[data-pe-theme="custom"] .cl-card__code,' +
      'html[data-pe-theme="dark"] .cl-card__meta,html[data-pe-theme="custom"] .cl-card__meta{color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .cl-notice,html[data-pe-theme="custom"] .cl-notice{background-color:rgba(var(--pe-surface-rgb,30,30,30),var(--pe-surface-alpha,1))!important;border:1px solid var(--pe-border,#363636)!important;color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .cl-semester-nav,html[data-pe-theme="custom"] .cl-semester-nav{background-color:rgba(var(--pe-sidebar-rgb,32,32,32),var(--pe-surface-alpha,1))!important;border:1px solid var(--pe-border,#363636)!important;color:var(--pe-text-primary,#e4e4e7)}',
      'html[data-pe-theme="dark"] .cl-semester-nav__count,html[data-pe-theme="custom"] .cl-semester-nav__count{background-color:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .cl-semester-nav__item,html[data-pe-theme="custom"] .cl-semester-nav__item{background-color:transparent!important;color:var(--pe-text-secondary,#a1a1aa)!important;border-color:transparent!important}',
      'html[data-pe-theme="dark"] .cl-semester-nav__item:hover,html[data-pe-theme="custom"] .cl-semester-nav__item:hover{background-color:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-primary,#e4e4e7)!important}',
      'html[data-pe-theme="dark"] .cl-semester-nav__item--active,html[data-pe-theme="custom"] .cl-semester-nav__item--active{background-color:rgba(var(--pe-accent-rgb,59,130,246),0.16)!important;color:var(--pe-accent-hover,#60a5fa)!important;border-color:var(--pe-accent,#3b82f6)!important}',
      'html[data-pe-theme="dark"] .cl-semester-nav__current,html[data-pe-theme="custom"] .cl-semester-nav__current{background-color:var(--pe-accent,#3b82f6)!important}',
      // Course cards
      'html[data-pe-theme="dark"] .cl-card,html[data-pe-theme="custom"] .cl-card,' +
      'html[data-pe-theme="dark"] [role="dialog"]' + NOT_OWN + ',html[data-pe-theme="custom"] [role="dialog"]' + NOT_OWN + ',' +
      'html[data-pe-theme="dark"] .MuiPaper-root' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiPaper-root' + NOT_OWN + '{' +
      'background-color:rgba(var(--pe-surface-rgb,30,30,30),var(--pe-surface-alpha,1))!important;border-color:var(--pe-border,#363636)!important;color:var(--pe-text-primary,#e4e4e7)}',
      'html[data-pe-theme="dark"] .cl-card:hover,html[data-pe-theme="custom"] .cl-card:hover{border-color:var(--pe-accent,#3b82f6)!important}',
      'html[data-pe-theme="dark"] .cl-card__footer,html[data-pe-theme="custom"] .cl-card__footer{background-color:rgba(var(--pe-elevated-rgb,42,42,42),var(--pe-surface-alpha,1))!important;border-top:1px solid var(--pe-divider,#3f3f46)!important}',
      'html[data-pe-theme="dark"] .cl-card__badge,html[data-pe-theme="custom"] .cl-card__badge{background-color:rgba(var(--pe-accent-rgb,59,130,246),0.18)!important;color:var(--pe-accent-hover,#60a5fa)!important;border-color:rgba(var(--pe-accent-rgb,59,130,246),0.35)!important}',
      'html[data-pe-theme="dark"] .cl-card__icon,html[data-pe-theme="custom"] .cl-card__icon{background-color:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-primary,#e4e4e7)!important}',
      'html[data-pe-theme="dark"] .cl-card__arrow,html[data-pe-theme="custom"] .cl-card__arrow{color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .cl-card__chat-btn,html[data-pe-theme="custom"] .cl-card__chat-btn{background-color:transparent!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .cl-card__chat-btn:hover,html[data-pe-theme="custom"] .cl-card__chat-btn:hover{background-color:var(--pe-surface-elevated,#2a2a2a)!important}',
      // Divider, đường kẻ & bảng
      scopedRule('hr', 'border-color:var(--pe-divider)!important'),
      scopedRule('table', 'color:var(--pe-text-primary);border-color:var(--pe-divider)'),
      scopedRule('th', 'background-color:rgba(var(--pe-elevated-rgb),var(--pe-surface-alpha,1))!important;border-color:var(--pe-divider)!important'),
      scopedRule('td', 'border-color:var(--pe-border)!important'),
      // Liên kết
      scopedRule('a', 'color:var(--pe-text-link)'),
      // Nút bấm & màu nhấn (accent)
      'html[data-pe-theme="dark"] .edu-button,html[data-pe-theme="custom"] .edu-button,' +
      'html[data-pe-theme="dark"] .cl-btn-refresh,html[data-pe-theme="custom"] .cl-btn-refresh,' +
      'html[data-pe-theme="dark"] .MuiButton-containedPrimary' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiButton-containedPrimary' + NOT_OWN + '{' +
      'background-color:var(--pe-accent,#3b82f6)!important;color:var(--pe-accent-text,#ffffff)!important;border-color:var(--pe-accent,#3b82f6)!important}',
      'html[data-pe-theme="dark"] .edu-button:hover,html[data-pe-theme="custom"] .edu-button:hover,' +
      'html[data-pe-theme="dark"] .cl-btn-refresh:hover,html[data-pe-theme="custom"] .cl-btn-refresh:hover,' +
      'html[data-pe-theme="dark"] .MuiButton-containedPrimary:hover' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiButton-containedPrimary:hover' + NOT_OWN + '{' +
      'background-color:var(--pe-accent-hover,#60a5fa)!important}',
      'html[data-pe-theme="dark"] .edu-button:active,html[data-pe-theme="custom"] .edu-button:active,' +
      'html[data-pe-theme="dark"] .MuiButton-containedPrimary:active' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiButton-containedPrimary:active' + NOT_OWN + '{' +
      'background-color:var(--pe-accent-active,#2563eb)!important}',
      'html[data-pe-theme="dark"] .right-panel-toggle,html[data-pe-theme="custom"] .right-panel-toggle,' +
      'html[data-pe-theme="dark"] .MuiButton-outlined' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiButton-outlined' + NOT_OWN + '{' +
      'background-color:var(--pe-btn-bg,#2a2a2a)!important;color:var(--pe-btn-text,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .right-panel-toggle:hover,html[data-pe-theme="custom"] .right-panel-toggle:hover,' +
      'html[data-pe-theme="dark"] .MuiButton-outlined:hover' + NOT_OWN + ',html[data-pe-theme="custom"] .MuiButton-outlined:hover' + NOT_OWN + '{' +
      'background-color:var(--pe-btn-hover,#363636)!important}',
      // Ô nhập liệu & thanh tìm kiếm
      'html[data-pe-theme="dark"] .cl-toolbar__search,html[data-pe-theme="custom"] .cl-toolbar__search{' +
      'background-color:var(--pe-input-bg,#181818)!important;border:1px solid var(--pe-input-border,#3f3f46)!important;color:var(--pe-input-text,#e4e4e7)!important}',
      scopedRule('.cl-toolbar__search-input,input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]),textarea,select',
        'background-color:var(--pe-input-bg)!important;color:var(--pe-input-text)!important;border-color:var(--pe-input-border)!important'),
      scopedRule('input,textarea', 'color:var(--pe-input-placeholder)!important', '::placeholder'),
      scopedRule('input:focus,textarea:focus,select:focus', 'border-color:var(--pe-input-focus)!important;outline-color:var(--pe-input-focus)!important'),
      // Khung chat & câu hỏi (EduNext chat-widget-49)
      'html[data-pe-theme="dark"] #chat-popup,html[data-pe-theme="custom"] #chat-popup,' +
      'html[data-pe-theme="dark"] .chat-window,html[data-pe-theme="custom"] .chat-window,' +
      'html[data-pe-theme="dark"] .chat-messages,html[data-pe-theme="custom"] .chat-messages{' +
      'background-color:rgba(var(--pe-chat-bg-rgb,24,24,24),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .assistant-row .message-container,html[data-pe-theme="custom"] .assistant-row .message-container{' +
      'background-color:var(--pe-assistant-bg,#222222)!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .user-row .message-user,html[data-pe-theme="custom"] .user-row .message-user{' +
      'background-color:var(--pe-user-bg,#2e2e2e)!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-divider,#3f3f46)!important}',
      'html[data-pe-theme="dark"] .exercise-question-block,html[data-pe-theme="custom"] .exercise-question-block{' +
      'background-color:var(--pe-question-bg,#242424)!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .qd-aside,html[data-pe-theme="custom"] .qd-aside{' +
      'background-color:var(--pe-aside-bg,#1f1f1f)!important;color:var(--pe-text-secondary,#a1a1aa)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .feedback-container,html[data-pe-theme="custom"] .feedback-container,' +
      'html[data-pe-theme="dark"] .intent-clarification,html[data-pe-theme="custom"] .intent-clarification{' +
      'background-color:var(--pe-feedback-bg,#1e1e1e)!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important}',
      'html[data-pe-theme="dark"] .w-chat-input,html[data-pe-theme="custom"] .w-chat-input{' +
      'background-color:var(--pe-input-bg,#181818)!important;border-top:1px solid var(--pe-divider,#3f3f46)!important}',
      'html[data-pe-theme="dark"] .w-chat-input__hint,html[data-pe-theme="custom"] .w-chat-input__hint{color:var(--pe-text-secondary,#a1a1aa)!important}',
      'html[data-pe-theme="dark"] .w-send-btn,html[data-pe-theme="custom"] .w-send-btn{background-color:var(--pe-accent,#3b82f6)!important;color:var(--pe-accent-text,#ffffff)!important}',
      'html[data-pe-theme="dark"] .w-send-btn:hover,html[data-pe-theme="custom"] .w-send-btn:hover{background-color:var(--pe-accent-hover,#60a5fa)!important}',
      // Trang chi tiết lớp. Chỉ tô các bề mặt đã xác nhận qua DOM.
      // Một số bề mặt dùng background shorthand hoặc nền gradient của giao diện sáng.
      pageRule('.cl-semester-nav,.cl-semester-nav__header,.cl-semester-nav__list,.cl-semester-nav__group,.cl-semester-nav__group-items',
        'background:rgba(var(--pe-sidebar-rgb),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      pageRule('.cl-semester-nav__group-title,.cl-semester-nav__name,.cl-semester-nav__full-name',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.cl-semester-nav__item', 'background:transparent!important;border-color:transparent!important'),
      pageRule('.cl-semester-nav__item:hover', 'background:var(--pe-surface-elevated)!important'),
      pageRule('.cl-semester-nav__item--active', 'background:rgba(var(--pe-accent-rgb),0.18)!important;border-color:var(--pe-accent)!important'),
      pageRule('.cl-semester-nav__item--active .cl-semester-nav__name,.cl-semester-nav__item--active .cl-semester-nav__full-name',
        'color:var(--pe-accent-hover)!important'),
      // Khung danh sách bài có màu nền inline trên phần tử bao ngoài.
      pageRule('.chat-widget-anchor > div:has(.w-sidebar-btn),.chat-widget-anchor > div:has(.w-sidebar-btn) > div,.w-lesson-list',
        'background:rgba(var(--pe-sidebar-rgb),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-widget-anchor > div:has(.w-sidebar-btn) > div > div[style*="color"],.w-lesson-item__progress',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.chat-widget-anchor > div:has(.w-sidebar-btn) .text-gray-800,.chat-widget-anchor > div:has(.w-sidebar-btn) .text-gray-700',
        'color:var(--pe-text-primary)!important'),
      pageRule('.chat-widget-anchor > div:has(.w-sidebar-btn) .text-gray-600,.chat-widget-anchor > div:has(.w-sidebar-btn) .text-gray-500',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.chat-widget-anchor .w-sidebar-btn,.chat-widget-anchor .w-filter-badge,.w-lesson-item',
        'background:var(--pe-btn-bg)!important;color:var(--pe-btn-text)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-widget-anchor .w-sidebar-btn:hover,.w-lesson-item:hover',
        'background:var(--pe-btn-hover)!important'),
      pageRule('.w-lesson-item--active,.w-lesson-item--active:hover',
        'background:rgba(var(--pe-accent-rgb),0.18)!important;border-color:var(--pe-accent)!important'),
      pageRule('.w-lesson-item__title,.w-lesson-item__index', 'color:var(--pe-text-primary)!important'),
      pageRule('.w-lesson-item__index', 'background:var(--pe-surface-elevated)!important'),
      pageRule('.w-lesson-item--active .w-lesson-item__index',
        'background:var(--pe-accent)!important;color:var(--pe-accent-text)!important'),
      pageRule('.w-lesson-item__progress--complete', 'color:#4ade80!important'),
      // Nền trang bao quanh cửa sổ chat, kể cả các lớp có nền sáng từ EduNext.
      pageRule('#chat-widget-container .chat-overlay',
        'background:var(--pe-page-bg,#121212)!important'),
      'html[data-pe-theme="custom"][data-pe-has-bg="1"] #chat-widget-container .chat-overlay' + NOT_OWN + '{' +
        'background-color:var(--pe-page-bg,#121212)!important;' +
        'background-image:linear-gradient(rgba(var(--pe-overlay-rgb,18,18,18),var(--pe-overlay-opacity,0.55)),rgba(var(--pe-overlay-rgb,18,18,18),var(--pe-overlay-opacity,0.55))),var(--pe-bg-img,none)!important;' +
        'background-size:cover,var(--pe-bg-size,cover)!important;background-position:center,var(--pe-bg-pos,center center)!important;background-repeat:no-repeat!important}',
      pageRule('.site-main,.homepage-layout,.homepage-left-container,.lesson-detail-tab,.lesson-detail-tab #simple-tabpanel',
        'background:rgba(var(--pe-page-bg-alt-rgb,24,24,24),var(--pe-page-shell-alpha,1))!important;color:var(--pe-text-primary)!important'),
      pageRule('.site-main:has(.cl-container--course-chat),.homepage-layout:has(.cl-container--course-chat),.homepage-left-container:has(.cl-container--course-chat),.lesson-detail-tab:has(.cl-container--course-chat),#simple-tabpanel:has(.cl-container--course-chat)',
        'background:rgba(var(--pe-page-bg-alt-rgb,24,24,24),var(--pe-page-shell-alpha,1))!important;color:var(--pe-text-primary)!important'),
      pageRule('#chat-widget-container > div:has(.chat-with-notebook)',
        'background:transparent!important'),
      // Trạng thái chưa chọn bài hoặc chưa bắt đầu học.
      pageRule('.ant-card:has(> .ant-card-body [aria-label="Xem trước"]),.ant-card:has(> .ant-card-body [aria-label="Preview"])',
        'background:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-primary,#e4e4e7)!important;border-color:var(--pe-border,#363636)!important'),
      pageRule('.ant-card:has(> .ant-card-body [aria-label="Xem trước"]) > .ant-card-body div[title],.ant-card:has(> .ant-card-body [aria-label="Preview"]) > .ant-card-body div[title]',
        'color:var(--pe-text-primary,#e4e4e7)!important'),
      pageRule('.ant-card:has(> .ant-card-body [aria-label="Xem trước"]) > .ant-card-body span[style*="999px"],.ant-card:has(> .ant-card-body [aria-label="Preview"]) > .ant-card-body span[style*="999px"]',
        'background:var(--pe-btn-bg,#2a2a2a)!important;color:var(--pe-text-secondary,#a1a1aa)!important'),
      pageRule('.ant-card:has(> .ant-card-body [aria-label="Xem trước"]) [role="button"][aria-label="Xem trước"],.ant-card:has(> .ant-card-body [aria-label="Preview"]) [role="button"][aria-label="Preview"]',
        'background:var(--pe-btn-bg,#2a2a2a)!important;color:var(--pe-accent-hover,#60a5fa)!important'),
      pageRule('.ant-card:has(> .ant-card-body [aria-label="Xem trước"]) [aria-label="Xem trước"] + span,.ant-card:has(> .ant-card-body [aria-label="Preview"]) [aria-label="Preview"] + span',
        'color:var(--pe-text-secondary,#a1a1aa)!important'),
      pageRule('#chat-popup .chat-window,#chat-popup .chat-content,#chat-popup .chat-body--centered',
        'background:rgba(var(--pe-chat-bg-rgb,24,24,24),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary,#e4e4e7)!important'),
      pageRule('#chat-popup .chat-empty-state',
        'background:var(--pe-surface-elevated,#2a2a2a)!important;color:var(--pe-text-primary,#e4e4e7)!important;border:1px solid var(--pe-border,#363636)!important'),
      'html[data-pe-theme="dark"] #chat-popup .chat-body--centered' + NOT_OWN + ',html[data-pe-theme="dark"] #chat-popup .chat-body--centered :not(button):not(button *):not(svg):not(svg *)' + NOT_OWN + '{color:#fff!important}',
      'html[data-pe-theme="dark"] #chat-popup .chat-body--centered button' + NOT_OWN + ',html[data-pe-theme="dark"] #chat-popup .chat-body--centered button *' + NOT_OWN + '{color:#fff!important}',
      pageRule('.homepage-left-container .lesson-detail-tab,.cl-container--course-chat,.chat-widget-anchor,.chat-with-notebook',
        'background:transparent!important'),
      pageRule('.chat-popup .chat-window,.chat-popup .chat-content,.chat-popup .chat-body--centered',
        'background:rgba(var(--pe-chat-bg-rgb),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary)!important'),
      pageRule('.chat-popup .chat-empty-state,.chat-popup .chat-body--centered div:has(> button)',
        'background:var(--pe-surface-elevated)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-popup .chat-empty-state__title', 'color:var(--pe-text-primary)!important'),
      pageRule('.chat-popup .chat-empty-state__hint', 'color:var(--pe-text-secondary)!important'),
      pageRule('#lesson-sidebar .bg-gray-50,#lesson-sidebar .bg-white',
        'background:var(--pe-surface-elevated)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-popup .chat-content,.chat-popup .chat-body',
        'background-color:rgba(var(--pe-chat-bg-rgb),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary)!important'),
      pageRule('.chat-popup .chat-body:not(:has(.message-container)) div[style*="background"]:not(button *),.chat-popup .chat-body:not(:has(.message-container)) p[style*="background"]:not(button *)',
        'background-color:var(--pe-surface-elevated)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-popup .chat-body:not(:has(.message-container)) div[style*="color"]:not(button *),.chat-popup .chat-body:not(:has(.message-container)) p[style*="color"]:not(button *),.chat-popup .chat-body:not(:has(.message-container)) span[style*="color"]:not(button *)',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.chat-popup .chat-body:not(:has(.message-container)) .text-gray-800,.chat-popup .chat-body:not(:has(.message-container)) .text-gray-700',
        'color:var(--pe-text-primary)!important'),
      pageRule('.chat-popup .chat-body:not(:has(.message-container)) .text-gray-600,.chat-popup .chat-body:not(:has(.message-container)) .text-gray-500',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.cl-semester-nav__group,.cl-semester-nav__list,.cl-semester-nav__copy',
        'background-color:transparent!important;color:var(--pe-text-secondary)!important'),
      pageRule('.cl-semester-nav__name,.cl-semester-nav__copy .cl-semester-nav__full-name',
        'color:inherit!important'),
      pageRule('.ps-menu-icon,.ps-menu-label', 'background-color:transparent!important'),
      pageRule('.class-detail-page', 'background-color:transparent!important;color:var(--pe-text-primary)!important'),
      detailRule('.class-detail-header,.class-detail-action,.course-detail-list-heading',
        'background-color:var(--pe-page-bg-alt)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-divider)!important'),
      detailRule('.class-detail-header h1,.class-detail-header__main p,.class-detail-header__main strong,.class-detail-header__owner,.class-detail-header__owner strong,.course-detail-list-heading h2,.course-detail-list-heading p',
        'color:var(--pe-text-primary)!important'),
      detailRule('.class-detail-header__breadcrumb,.class-detail-header__breadcrumb span,.class-detail-header__owner span,.slot-card-header__meta,.slot-quick-navigation__date,.slot-quick-navigation__time',
        'color:var(--pe-text-secondary)!important'),
      detailRule('.body-main,.body-left,.course-detail-workspace,.course-detail-content,.container-sessions,.course-detail-list-column,.slot-quick-navigation-column',
        'background-color:transparent!important;color:var(--pe-text-primary)!important'),
      detailRule('.class-quick-selector,.slot-quick-navigation,.slot-card-collapsible,.slot-card-header-row,.slot-card-summary,.slot-card-footer,.card,.card-header,.card-body',
        'background-color:rgba(var(--pe-surface-rgb),var(--pe-surface-alpha,1))!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important'),
      detailRule('.class-quick-selector__header,.slot-quick-navigation__header,.slot-card-header__title,.slot-card-header__copy,.slot-history-button,.class-info-btn',
        'color:var(--pe-text-primary)!important'),
      detailRule('.class-quick-selector__list button,.slot-history-button,.class-info-btn',
        'background-color:var(--pe-btn-bg)!important;border-color:var(--pe-border)!important'),
      detailRule('.slot-history-button__label,.class-info-btn__label,.slot-quick-navigation__copy',
        'color:var(--pe-text-primary)!important'),
      detailRule('.slot-quick-navigation__item,.page-button,.paging-button,.page-button-all,.page-input,.class-detail-filter__field select',
        'background-color:var(--pe-btn-bg)!important;color:var(--pe-btn-text)!important;border-color:var(--pe-border)!important'),
      detailRule('.slot-quick-navigation__item:hover,.page-button:hover,.paging-button:hover',
        'background-color:var(--pe-btn-hover)!important'),
      detailRule('.slot-quick-navigation__item.is-active,.class-quick-selector .is-active,.page-button.active,.slot-quick-navigation__number',
        'background-color:var(--pe-btn-bg)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-accent)!important'),
      detailRule('.slot-card-header__number,.class-quick-selector__indicator',
        'background-color:var(--pe-surface-elevated)!important;color:var(--pe-accent-hover)!important'),
      detailRule('.class-detail-action__tools,.class-detail-filter,.course-detail-pagination,.paging-filter,.page-controls',
        'background-color:transparent!important;color:var(--pe-text-primary)!important;border-color:var(--pe-divider)!important'),
      // Chat: mỗi bề mặt có một lớp nền, giữ nguyên ảnh và canvas bên trong.
      pageRule('.chat-popup .w-chat-header,.chat-popup .chat-footer,.chat-popup .chat-disclaimer,.chat-popup .chat-context-path',
        'background-color:rgba(var(--pe-chat-bg-rgb,24,24,24),var(--pe-surface-alpha,1))!important;color:var(--pe-text-secondary)!important;border-color:var(--pe-divider)!important'),
      pageRule('.chat-popup .w-chat-header,.chat-popup .chat-footer',
        'background-color:rgba(var(--pe-chat-bg-rgb,24,24,24),var(--pe-surface-alpha,1))!important'),
      pageRule('.chat-popup .w-chat-input__card,.chat-popup .w-chat-input__intent-panel,.chat-popup .w-md-editor,.chat-popup .w-md-editor-content,.chat-popup .w-md-editor-area,.chat-popup .w-md-editor-text',
        'background-color:var(--pe-input-bg)!important;color:var(--pe-input-text)!important;border-color:var(--pe-input-border)!important'),
      pageRule('.chat-popup .w-chat-input__header,.chat-popup .w-chat-input__body,.chat-popup .w-chat-input__composer-row,.chat-popup .w-chat-input__tabs',
        'background-color:transparent!important;color:var(--pe-input-text)!important'),
      pageRule('.chat-popup .exercise-intent-column__item,.chat-popup .quick-insert-btn',
        'background-color:var(--pe-btn-bg)!important;color:var(--pe-btn-text)!important;border-color:var(--pe-border)!important'),
      pageRule('.chat-popup .exercise-intent-column__item:hover,.chat-popup .quick-insert-btn:hover',
        'background-color:var(--pe-btn-hover)!important'),
      pageRule('.chat-popup .message-meta-row,.chat-popup .message-timestamp,.chat-popup .w-chat-input__hint,.chat-popup .exercise-intent-column__label',
        'color:var(--pe-text-secondary)!important'),
      pageRule('.chat-popup .content-safety-banner',
        'background-color:var(--pe-surface-elevated)!important;color:var(--pe-text-primary)!important;border-color:var(--pe-border)!important')
    ].join('\n');
  })();

  function ensurePageThemeStyle() {
    if (pageThemeStyleInjected || document.getElementById(PAGE_THEME_STYLE_ID)) return;
    pageThemeStyleInjected = true;
    try {
      if (typeof GM_addStyle === 'function') { GM_addStyle(PAGE_THEME_CSS); return; }
    } catch (_) { /* fallback */ }
    const st = document.createElement('style');
    st.id = PAGE_THEME_STYLE_ID;
    st.textContent = PAGE_THEME_CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function activePagePalette(p) {
    p = p || (state.theme && state.theme.page) || sanitizePageTheme({});
    if (p.mode === 'custom') return clonePageColors(p.colors);
    return clonePageColors(PAGE_THEME_PRESETS.darkGray);
  }
  function resolvePageBgSource(p, triggerFetch) {
    if (!p || p.mode !== 'custom' || !p.bg || p.bg.type === 'none') return '';
    if (p.bg.type === 'local') return safeCssBgUrl(state.pageBgData);
    if (p.bg.type === 'url' && /^https:\/\//i.test(p.bg.source || '')) {
      const url = p.bg.source;
      if (pageBgUrlCache.has(url)) return safeCssBgUrl(pageBgUrlCache.get(url));
      if (triggerFetch) fetchPageBgWithFallback(url);
      return safeCssBgUrl(url);
    }
    return '';
  }
  function fetchPageBgWithFallback(url) {
    if (!url || !/^https:\/\//i.test(url)) return;
    const seq = ++pageBgLoadSeq;
    state.pageBgStatus = 'Đang kiểm tra ảnh nền...';
    const img = new Image();
    img.onload = function () {
      if (seq !== pageBgLoadSeq) return;
      pageBgUrlCache.set(url, url);
      state.pageBgStatus = 'Đã tải ảnh nền HTTPS.';
      if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
    };
    img.onerror = function () {
      if (seq !== pageBgLoadSeq) return;
      if (typeof GM_xmlhttpRequest !== 'function') {
        state.pageBgStatus = 'Không tải được ảnh nền (bị chặn CSP hoặc URL lỗi).';
        pageBgUrlCache.set(url, '');
        applyPageTheme(false);
        if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
        return;
      }
      state.pageBgStatus = 'Ảnh bị chặn CSP, đang tải dự phòng qua GM_xmlhttpRequest...';
      if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
      GM_xmlhttpRequest({
        method: 'GET',
        url: url,
        responseType: 'blob',
        timeout: 10000,
        onload: function (res) {
          if (seq !== pageBgLoadSeq) return;
          if (res.status >= 200 && res.status < 300 && res.response && /^image\//i.test(res.response.type || 'image/')) {
            const blobUrl = URL.createObjectURL(res.response);
            pageBgUrlCache.set(url, blobUrl);
            state.pageBgStatus = 'Đã tải ảnh nền qua fallback GM_xmlhttpRequest.';
          } else {
            pageBgUrlCache.set(url, '');
            state.pageBgStatus = 'Không tải được ảnh nền (HTTP ' + res.status + ').';
          }
          applyPageTheme(false);
          if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
        },
        onerror: function () {
          if (seq !== pageBgLoadSeq) return;
          pageBgUrlCache.set(url, '');
          state.pageBgStatus = 'Lỗi mạng khi tải ảnh nền.';
          applyPageTheme(false);
          if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
        },
        ontimeout: function () {
          if (seq !== pageBgLoadSeq) return;
          pageBgUrlCache.set(url, '');
          state.pageBgStatus = 'Hết thời gian tải ảnh nền.';
          applyPageTheme(false);
          if (ui.theme && typeof syncThemeUI === 'function') syncThemeUI();
        }
      });
    };
    img.src = url;
  }
  function applyPageTheme(triggerBgFetch) {
    const html = document.documentElement;
    if (!html) return;
    const p = (state.theme && state.theme.page) || sanitizePageTheme({});
    if (p.mode === 'off') {
      html.removeAttribute('data-pe-theme');
      html.removeAttribute('data-pe-has-bg');
      html.removeAttribute('data-pe-bg-attach');
      return;
    }
    ensurePageThemeStyle();
    const pal = activePagePalette(p);
    const st = html.style;
    html.setAttribute('data-pe-theme', p.mode);

    st.setProperty('--pe-page-bg', pal.pageBg);
    st.setProperty('--pe-page-bg-alt', pal.pageBgAlt);
    st.setProperty('--pe-page-bg-alt-rgb', hexToRgbTriplet(pal.pageBgAlt, '#181818'));
    st.setProperty('--pe-surface-rgb', hexToRgbTriplet(pal.surface, '#1e1e1e'));
    st.setProperty('--pe-elevated-rgb', hexToRgbTriplet(pal.surfaceElevated, '#2a2a2a'));
    st.setProperty('--pe-header-rgb', hexToRgbTriplet(pal.headerBg, '#202020'));
    st.setProperty('--pe-sidebar-rgb', hexToRgbTriplet(pal.sidebarBg, '#202020'));
    st.setProperty('--pe-surface-elevated', pal.surfaceElevated);
    st.setProperty('--pe-text-primary', pal.textPrimary);
    st.setProperty('--pe-text-secondary', pal.textSecondary);
    st.setProperty('--pe-text-link', pal.textLink);
    st.setProperty('--pe-border', pal.border);
    st.setProperty('--pe-divider', pal.divider);
    st.setProperty('--pe-accent', pal.accent);
    st.setProperty('--pe-accent-rgb', hexToRgbTriplet(pal.accent, '#3b82f6'));
    st.setProperty('--pe-accent-hover', pal.accentHover);
    st.setProperty('--pe-accent-active', pal.accentActive);
    st.setProperty('--pe-accent-text', pal.accentText);
    st.setProperty('--pe-btn-bg', pal.btnBg);
    st.setProperty('--pe-btn-hover', pal.btnHover);
    st.setProperty('--pe-btn-text', pal.btnText);
    st.setProperty('--pe-chat-bg-rgb', hexToRgbTriplet(pal.chatBg, '#181818'));
    st.setProperty('--pe-assistant-bg', pal.assistantBg);
    st.setProperty('--pe-user-bg', pal.userBg);
    st.setProperty('--pe-question-bg', pal.questionBg);
    st.setProperty('--pe-aside-bg', pal.asideBg);
    st.setProperty('--pe-feedback-bg', pal.feedbackBg);
    st.setProperty('--pe-input-bg', pal.inputBg);
    st.setProperty('--pe-input-text', pal.inputText);
    st.setProperty('--pe-input-placeholder', pal.inputPlaceholder);
    st.setProperty('--pe-input-border', pal.inputBorder);
    st.setProperty('--pe-input-focus', pal.inputFocus);

    const safeBg = resolvePageBgSource(p, triggerBgFetch !== false);
    const hasBg = !!safeBg;
    html.setAttribute('data-pe-has-bg', hasBg ? '1' : '0');
    html.setAttribute('data-pe-bg-attach', p.bg.attachment === 'scroll' ? 'scroll' : 'fixed');
    st.setProperty('--pe-bg-img', hasBg ? 'url("' + safeBg + '")' : 'none');
    st.setProperty('--pe-bg-blur', (p.bg.blur || 0) + 'px');
    st.setProperty('--pe-bg-size', p.bg.size === 'contain' ? 'contain' : 'cover');
    st.setProperty('--pe-bg-pos', p.bg.position || 'center center');
    st.setProperty('--pe-overlay-rgb', hexToRgbTriplet(pal.overlayColor, '#121212'));
    st.setProperty('--pe-overlay-opacity', String((p.bg.overlayOpacity == null ? 55 : p.bg.overlayOpacity) / 100));
    const sAlpha = hasBg ? ((p.bg.surfaceOpacity == null ? 88 : p.bg.surfaceOpacity) / 100) : 1;
    st.setProperty('--pe-surface-alpha', String(sAlpha));
    st.setProperty('--pe-page-shell-alpha', hasBg ? '0' : '1');
  }
  function applyPageThemeEarly() {
    try {
      if (typeof GM_getValue !== 'function') return;
      const raw = GM_getValue(THEME_STORE_KEY, '');
      const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
      state.theme = sanitizeTheme(parsed);
      if (state.theme.page.mode !== 'off') {
        if (state.theme.page.bg.type === 'local') state.pageBgData = loadPageBgData();
        applyPageTheme(false);
      }
    } catch (_) { /* không làm gián đoạn khởi động */ }
  }
  applyPageThemeEarly();

  // ===========================================================================
  // §4  CHUẨN HOÁ VĂN BẢN
  // ===========================================================================
  // NFC (ghép dấu) giúp so khớp tiếng Việt khi trang dùng dạng tổ hợp rời (NFD);
  // KHÔNG dùng NFKC nên chỉ số dưới như ₃, ký hiệu × ÷ − = giữ nguyên.
  // Chỉ gộp khoảng trắng; giữ nguyên xuống dòng có ý nghĩa và mọi dấu câu.
  function nfc(s) { return String(s == null ? '' : s).normalize('NFC'); }
  function normalizeText(raw) {
    return nfc(raw)
      .replace(/\u00a0/g, ' ')              // NBSP -> khoảng trắng thường
      .replace(/[\u200b\ufeff]/g, '')       // ký tự rộng bằng không
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  function collapseWs(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function truncate(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }
  function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function cleanScannedText(rawText) {
    if (!rawText) return '';
    return String(rawText).split('\n').map(function (l) {
      return l.replace(/^[🧠⚡🔍💡🎯🚀✨🤔🎉💌💪📝🤖🧑‍🎓•\s]+/u, '').trim();
    }).filter(function (l) {
      return l && !EXTRA_UI_NOISE_RE.test(l) && !EN_VI_BUSY_LINE_RE.test(l) && !ID_LINE_RE.test(l) && !VOLATILE_LINE_RE.test(l) && !CANVAS_PATH_NOISE_RE.test(l) && !/^INT:\s*\S+$/i.test(l);
    }).join('\n').trim();
  }

  // Bộ đếm thời gian dùng Web Worker để không bị trình duyệt bóp tốc độ khi chuyển sang tab khác.
  const bgTimers = (function createBgTimers() {
    let worker = null;
    const pending = new Map();
    let seq = 1;
    try {
      const workerCode = [
        'const timers = new Map();',
        'self.onmessage = function(e) {',
        '  const d = e.data;',
        '  if (d.cmd === "set") {',
        '    const tid = setTimeout(function() { timers.delete(d.id); self.postMessage(d.id); }, d.ms);',
        '    timers.set(d.id, tid);',
        '  } else if (d.cmd === "clear") {',
        '    const tid = timers.get(d.id);',
        '    if (tid !== undefined) { clearTimeout(tid); timers.delete(d.id); }',
        '  }',
        '};'
      ].join('\n');
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      worker = new Worker(URL.createObjectURL(blob));
      worker.onmessage = function (e) {
        const cb = pending.get(e.data);
        if (cb) { pending.delete(e.data); try { cb(); } catch (_) { /* bỏ qua */ } }
      };
    } catch (_) {
      worker = null; // Dự phòng setTimeout thường nếu CSP chặn blob worker
    }
    return {
      set: function (fn, ms) {
        if (!worker) return setTimeout(fn, ms);
        const id = seq++;
        pending.set(id, fn);
        worker.postMessage({ cmd: 'set', id: id, ms: Math.max(0, Number(ms) || 0) });
        return id;
      },
      clear: function (id) {
        if (id == null) return;
        if (!worker) { clearTimeout(id); return; }
        pending.delete(id);
        worker.postMessage({ cmd: 'clear', id: id });
      }
    };
  })();
  function fastTimeout(fn, ms) { return bgTimers.set(fn, ms); }
  function clearFastTimeout(id) { bgTimers.clear(id); }
  function sleep(ms) { return new Promise(function (r) { fastTimeout(r, ms); }); }
  // FNV-1a 32-bit: nhanh, đủ tốt để nhận biết "văn bản đã đổi".
  function hashText(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  // Hash câu hỏi: bỏ khoảng trắng thừa và các dòng đồng hồ đếm giờ để tránh "câu mới" giả.
  function hashQuestion(text) {
    const kept = text.split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l && !VOLATILE_LINE_RE.test(l); });
    return hashText(collapseWs(kept.join(' ')));
  }

  // ===========================================================================
  // §5  KIỂM TRA HIỂN THỊ, HÌNH HỌC, TRÍCH VĂN BẢN
  // ===========================================================================
  function isOwnUI(el) { return !!(el && el.closest && el.closest('#' + ROOT_ID)); }
  function styleOf(el) { return ((el.ownerDocument && el.ownerDocument.defaultView) || window).getComputedStyle(el); }

  // Toạ độ tuyệt đối trong cửa sổ trên cùng (cộng thêm vị trí iframe cùng nguồn nếu phần tử nằm trong iframe).
  function rectOf(el) {
    const r = el.getBoundingClientRect();
    let left = r.left, top = r.top;
    try {
      let win = el.ownerDocument.defaultView;
      while (win && win.frameElement) {
        const fr = win.frameElement.getBoundingClientRect();
        left += fr.left; top += fr.top;
        win = win.parent;
      }
    } catch (_) { /* iframe khác nguồn: giữ toạ độ hiện có */ }
    return { left: left, top: top, right: left + r.width, bottom: top + r.height, width: r.width, height: r.height };
  }

  // "Nhìn thấy được" = đã gắn vào DOM, có kích thước thật, không bị display/visibility/opacity ẩn,
  // và không nằm hẳn ngoài màn hình theo chiều ngang (menu trượt ẩn bên trái/phải).
  // Nút "sr-only" (1px) bị loại nhờ ngưỡng kích thước. Cuộn dọc không tính là ẩn.
  function isVisible(el) {
    try {
      if (!el || el.nodeType !== 1 || !el.isConnected) return false;
      const r = rectOf(el);
      if (r.width < 2 || r.height < 2) return false;
      if (r.right <= 0 || r.left >= window.innerWidth) return false;
      const cs = styleOf(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || parseFloat(cs.opacity) === 0) return false;
      // checkVisibility() (Chromium/Firefox mới) bắt thêm ca tổ tiên bị ẩn; trình duyệt cũ bỏ qua vì rect đã kiểm.
      if (typeof el.checkVisibility === 'function' &&
          !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      return true;
    } catch (_) { return false; }
  }

  // Trích công thức từ khối KaTeX: ưu tiên <annotation encoding="application/x-tex">, rồi <annotation> khác,
  // rồi chuyển cây MathML đệ quy (tránh bỏ sót công thức khi EduNext ẩn/gỡ <annotation>).
  function wrapTexArg(s) {
    s = String(s || '').trim();
    return s.length > 1 ? '{' + s + '}' : s;
  }
  function mathmlToText(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.data.replace(/\s+/g, ' ').trim();
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'annotation' || tag === 'annotation-xml') return '';
    if (tag === 'mspace') return ' ';
    const kids = [];
    for (let c = node.firstChild; c; c = c.nextSibling) {
      const part = mathmlToText(c);
      if (part) kids.push(part);
    }
    if (tag === 'semantics') return kids[0] || '';
    if (tag === 'msub' && kids.length >= 2) return kids[0] + '_' + wrapTexArg(kids[1]);
    if (tag === 'msup' && kids.length >= 2) return kids[0] + '^' + wrapTexArg(kids[1]);
    if (tag === 'msubsup' && kids.length >= 3) return kids[0] + '_' + wrapTexArg(kids[1]) + '^' + wrapTexArg(kids[2]);
    if (tag === 'mfrac' && kids.length >= 2) return '\\frac{' + kids[0] + '}{' + kids[1] + '}';
    if (tag === 'msqrt') return '\\sqrt{' + kids.join('') + '}';
    if (tag === 'mroot' && kids.length >= 2) return '\\sqrt[' + kids[1] + ']{' + kids[0] + '}';
    if ((tag === 'munder' || tag === 'mover' || tag === 'munderover') && kids.length >= 2) {
      const base = kids[0];
      const mods = kids.slice(1).join(', ');
      return /[→←⇌⟶⟵]|->/.test(base) ? (base + '(' + mods + ')') : (base + ' ' + mods);
    }
    if (tag === 'mtable') {
      const rows = [];
      for (let r = node.firstChild; r; r = r.nextSibling) {
        const rt = mathmlToText(r);
        if (rt) rows.push(rt);
      }
      return rows.join('\n');
    }
    if (tag === 'mtr') return kids.join(' ');
    if (tag === 'mi' || tag === 'mn' || tag === 'mo' || tag === 'mtext' || tag === 'ms') {
      return (node.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return kids.join(tag === 'mrow' || tag === 'mstyle' || tag === 'mpadded' ? '' : ' ');
  }
  function extractKatexText(katexEl) {
    if (!katexEl) return '';
    const ann = katexEl.querySelector('annotation[encoding="application/x-tex"]') ||
      katexEl.querySelector('.katex-mathml annotation');
    let tex = (ann && ann.textContent) ? ann.textContent.trim() : '';
    if (!tex) {
      const mathEl = katexEl.querySelector('.katex-mathml math') || katexEl.querySelector('math');
      if (mathEl) tex = collapseWs(mathmlToText(mathEl));
    }
    if (!tex) return '';
    const isDisplay = !!(katexEl.closest && katexEl.closest('.katex-display'));
    const looksLikeTex = /\\[a-zA-Z]+|[_^{}]/.test(tex);
    const formatted = looksLikeTex ? (' $' + tex + '$ ') : (' ' + tex + ' ');
    return isDisplay ? ('\n' + formatted + '\n') : formatted;
  }

  // Trích chữ đang hiển thị của một phần tử trực tiếp trên DOM thật (không cloneNode để giữ nguyên xuống dòng & display: block).
  // Tự duyệt cây: bỏ SCRIPT/STYLE/SVG/nút/ô nhập/phần tử ẩn, trích KaTeX qua extractKatexText, chèn xuống dòng quanh phần tử khối.
  // [v0.0.3] skip(node) (tuỳ chọn): trả về true để bỏ qua cả nhánh đó (vd. khung chat khi lấy mô tả bài học).
  function extractVisibleText(root, skip) {
    if (!root) return '';
    const parts = [];
    let visited = 0;
    const walk = function (node, preserve) {
      if (++visited > MAX_WALK_NODES) return;
      if (node.nodeType === 3) { parts.push(preserve ? node.data : node.data.replace(/[\t\n\r\f ]+/g, ' ')); return; }
      if (node.nodeType !== 1 || node.id === ROOT_ID) return;
      const tag = node.tagName.toUpperCase();   // SVG có tagName chữ thường -> đưa về hoa
      if (SKIP_TAGS.has(tag) || node.matches(HIDDEN_TEXT_SELECTOR)) return;
      if (skip && skip(node)) return;
      if (tag === 'BR') { parts.push('\n'); return; }
      if (node.classList && node.classList.contains('katex')) {
        const katexStr = extractKatexText(node);
        if (katexStr) { parts.push(katexStr); return; }
      }
      const cs = styleOf(node);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const block = BLOCK_DISPLAY_RE.test(cs.display);
      const keep = /^pre/.test(cs.whiteSpace);
      if (block) parts.push('\n');
      for (let c = node.firstChild; c; c = c.nextSibling) walk(c, keep);
      if (block) parts.push('\n');
    };
    walk(root, false);
    return parts.join('');
  }
  function extractText(el, skip) { return normalizeText(extractVisibleText(el, skip)); }

  // Cầu nối MAIN world: bắt đồng bộ ảnh .webp trên Canvas qua URL.createObjectURL, createImageBitmap, fetch, drawImage & React Fiber.
  (function installCanvasMainWorldBridge() {
    try {
      const bridgeCode = '(' + function () {
        if (window.__ndgBridgeV7) return;
        window.__ndgBridgeV7 = true;

        const imgDataCache = new Map();
        const bitmapSourceMap = new WeakMap();
        const pendingCanvasBySource = new WeakMap();

        function blobToDataUrlPromise(blob) {
          return new Promise(function (resolve) {
            try {
              const reader = new FileReader();
              reader.onloadend = function () {
                const res = typeof reader.result === 'string' && reader.result.length > 200 ? reader.result : '';
                resolve(res);
              };
              reader.onerror = function () { resolve(''); };
              reader.readAsDataURL(blob);
            } catch (_) { resolve(''); }
          });
        }

        try {
          if (window.URL && window.URL.createObjectURL && !window.URL.__ndgHookedV7) {
            const origCreateObjUrl = window.URL.createObjectURL;
            window.URL.createObjectURL = function (obj) {
              const bUrl = origCreateObjUrl.apply(this, arguments);
              try {
                if (obj instanceof Blob && (!obj.type || /^image\//i.test(obj.type) || obj.size > 400)) {
                  blobToDataUrlPromise(obj).then(function (dataUrl) {
                    if (dataUrl) imgDataCache.set(bUrl, dataUrl);
                  });
                }
              } catch (_) {}
              return bUrl;
            };
            window.URL.__ndgHookedV7 = true;
          }
        } catch (_) {}

        try {
          const imgProto = window.HTMLImageElement && window.HTMLImageElement.prototype;
          const srcDesc = imgProto && Object.getOwnPropertyDescriptor(imgProto, 'src');
          if (srcDesc && srcDesc.set && !imgProto.__ndgImgHookedV7) {
            imgProto.__ndgImgHookedV7 = true;
            Object.defineProperty(imgProto, 'src', {
              configurable: true,
              enumerable: true,
              get: srcDesc.get,
              set: function (val) {
                try {
                  const s = String(val || '');
                  this.__ndgRawSrc = s;
                  if (/^https?:\/\//i.test(s) && s.indexOf(location.host) === -1 && !this.__ndgNoCorsRetry) {
                    this.crossOrigin = 'anonymous';
                    if (!this.__ndgErrBound) {
                      this.__ndgErrBound = true;
                      this.addEventListener('error', function () {
                        if (this.crossOrigin && !this.__ndgNoCorsRetry) {
                          this.__ndgNoCorsRetry = true;
                          this.removeAttribute('crossorigin');
                          this.crossOrigin = null;
                          srcDesc.set.call(this, s);
                        }
                      });
                    }
                  }
                } catch (_) {}
                return srcDesc.set.call(this, val);
              }
            });
          }
        } catch (_) {}

        try {
          const origFetch = window.fetch;
          if (origFetch && !origFetch.__ndgHookedV7) {
            window.fetch = async function (input) {
              const res = await origFetch.apply(this, arguments);
              try {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
                if (/image\/|\.webp|\.png|chat-canvas/i.test(ct + ' ' + url)) {
                  const clone = res.clone();
                  clone.blob().then(function (b) {
                    return blobToDataUrlPromise(b);
                  }).then(function (dataUrl) {
                    if (dataUrl) {
                      if (url) imgDataCache.set(url, dataUrl);
                      const mKey = url.match(/[0-9a-f]{24,}-[0-9a-f-]+\.webp/i);
                      if (mKey) imgDataCache.set(mKey[0], dataUrl);
                    }
                  }).catch(function () {});
                }
              } catch (_) {}
              return res;
            };
            window.fetch.__ndgHookedV7 = true;
          }
        } catch (_) {}

        try {
          const origCIB = window.createImageBitmap;
          if (origCIB && !origCIB.__ndgHookedV7) {
            window.createImageBitmap = async function (source) {
              const bmp = await origCIB.apply(this, arguments);
              try {
                if (source instanceof Blob) {
                  const dataUrl = await blobToDataUrlPromise(source);
                  if (dataUrl) {
                    bitmapSourceMap.set(bmp, { dataUrl: dataUrl });
                    const waitingCv = pendingCanvasBySource.get(bmp);
                    if (waitingCv) waitingCv.setAttribute('data-ndg-dataurl', dataUrl);
                  }
                } else if (source && (source.currentSrc || source.src || source.__ndgRawSrc)) {
                  const u = source.currentSrc || source.src || source.__ndgRawSrc;
                  bitmapSourceMap.set(bmp, { url: u, dataUrl: imgDataCache.get(u) || '' });
                }
              } catch (_) {}
              return bmp;
            };
            window.createImageBitmap.__ndgHookedV7 = true;
          }
        } catch (_) {}

        try {
          const Proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
          if (Proto && !Proto.__ndgDrawHookedV7) {
            Proto.__ndgDrawHookedV7 = true;
            const origDraw = Proto.drawImage;
            Proto.drawImage = function (source) {
              const res = origDraw.apply(this, arguments);
              try {
                const cv = this.canvas;
                if (cv && source) {
                  pendingCanvasBySource.set(source, cv);
                  const srcUrl = source.currentSrc || source.src || source.__ndgRawSrc || '';
                  if (srcUrl) {
                    if (srcUrl.indexOf('data:image/') === 0) cv.setAttribute('data-ndg-dataurl', srcUrl);
                    else {
                      cv.setAttribute('data-ndg-img-url', srcUrl);
                      if (imgDataCache.has(srcUrl)) cv.setAttribute('data-ndg-dataurl', imgDataCache.get(srcUrl));
                    }
                  }
                  const bmInfo = bitmapSourceMap.get(source);
                  if (bmInfo) {
                    if (bmInfo.dataUrl) cv.setAttribute('data-ndg-dataurl', bmInfo.dataUrl);
                    if (bmInfo.url) {
                      cv.setAttribute('data-ndg-img-url', bmInfo.url);
                      if (imgDataCache.has(bmInfo.url)) cv.setAttribute('data-ndg-dataurl', imgDataCache.get(bmInfo.url));
                    }
                  }
                  if (!cv.getAttribute('data-ndg-dataurl')) {
                    try {
                      const d = cv.toDataURL('image/png');
                      if (d && d.length > 3000) cv.setAttribute('data-ndg-dataurl', d);
                    } catch (_) {}
                  }
                }
              } catch (_) {}
              return res;
            };
          }
        } catch (_) {}

        function syncCanvasFiber(canvas) {
          if (!canvas.getAttribute('data-ndg-dataurl')) {
            try {
              const directData = canvas.toDataURL('image/png');
              if (directData && directData.length > 3000) {
                canvas.setAttribute('data-ndg-dataurl', directData);
              }
            } catch (_) {}
          }

          const chatListEl = canvas.closest('.chat-messages');
          const rowEl = canvas.closest('.assistant-row') || canvas.closest('.message-container') || canvas.parentElement;
          const nodes = [];
          let cur = canvas;
          while (cur && cur !== chatListEl && cur !== document.body && nodes.length < 10) {
            nodes.push(cur);
            if (cur === rowEl) break;
            cur = cur.parentElement;
          }

          let foundKey = '';
          let foundUrl = canvas.getAttribute('data-ndg-img-url') || '';
          const realTexts = [];
          const seen = new Set();

          function walk(val, depth) {
            if (!val || depth > 8) return;
            if (typeof val === 'string') {
              const s = val.trim();
              if (!s || s.length > 500000) return;
              if (s.indexOf('data:image/') === 0 && s.length > 1000) {
                canvas.setAttribute('data-ndg-dataurl', s);
                return;
              }
              if (/^(?:https?:\/\/|blob:https?:\/\/)/i.test(s) && /(?:\.webp|\.png|\.jpe?g|chat-canvas|blob:)/i.test(s)) {
                if (!foundUrl) foundUrl = s;
                return;
              }
              if (/^chat-canvas\/|(?:^|\/)[0-9a-f-]{16,}\.(?:webp|png)$/i.test(s)) {
                if (!foundKey) foundKey = s;
                return;
              }
              if (s.length >= 15 && s.length <= 8000 && (s.match(/\s+/g) || []).length >= 3 && !/^(?:https?:|blob:|chat-canvas|Bấm để phóng to|Phóng to)/i.test(s)) {
                if ((s.match(/\p{L}/gu) || []).length >= 8) realTexts.push(s);
              }
              return;
            }
            if (typeof val !== 'object' || seen.has(val)) return;
            seen.add(val);

            if (val instanceof Blob && !canvas.getAttribute('data-ndg-dataurl')) {
              blobToDataUrlPromise(val).then(function (d) { if (d) canvas.setAttribute('data-ndg-dataurl', d); });
              return;
            }
            if (val.nodeType === 1) {
              if (val.tagName === 'IMG' && (val.currentSrc || val.src)) {
                if (!foundUrl) foundUrl = val.currentSrc || val.src;
              }
              return;
            }
            if (val instanceof Map) {
              val.forEach(function (mVal, mKey) {
                walk(mKey, depth + 1);
                walk(mVal, depth + 1);
              });
              return;
            }
            if (Array.isArray(val)) {
              if (val.length > 1 && typeof val[0] === 'object' && val[0] && ('intent' in val[0] || 'role' in val[0] || 'sender' in val[0])) {
                return;
              }
              for (let i = 0; i < val.length && i < 30; i++) walk(val[i], depth + 1);
              return;
            }
            const keys = Object.keys(val);
            for (let j = 0; j < keys.length && j < 35; j++) {
              const k = keys[j];
              if (k === 'children' || k === 'style' || k === 'className' || k.charAt(0) === '_') continue;
              walk(val[k], depth + 1);
            }
          }

          for (let n = 0; n < nodes.length; n++) {
            const el = nodes[n];
            const keys = Object.keys(el);
            for (let i = 0; i < keys.length; i++) {
              const k = keys[i];
              if (k.indexOf('__reactProps$') === 0) walk(el[k], 0);
              else if (k.indexOf('__reactFiber$') === 0) {
                let fib = el[k];
                for (let up = 0; up < 12 && fib; up++, fib = fib.return) {
                  if (fib.stateNode && fib.stateNode.nodeType === 1) {
                    if (fib.stateNode === chatListEl || (chatListEl && fib.stateNode.contains(chatListEl))) break;
                    if (rowEl && !rowEl.contains(fib.stateNode) && !fib.stateNode.contains(rowEl)) break;
                  }
                  walk(fib.memoizedProps, 0);
                  let hk = fib.memoizedState;
                  for (let hc = 0; hc < 15 && hk; hc++, hk = hk.next) {
                    walk(hk.memoizedState, 0);
                    if (hk.memoizedState && typeof hk.memoizedState === 'object' && 'current' in hk.memoizedState) {
                      walk(hk.memoizedState.current, 0);
                    }
                  }
                }
              }
            }
          }

          if (foundKey) {
            canvas.setAttribute('data-ndg-canvas-key', foundKey);
            const tailMatch = foundKey.match(/[0-9a-f]{24,}-[0-9a-f-]+\.webp/i);
            if (!canvas.getAttribute('data-ndg-dataurl')) {
              const cached = imgDataCache.get(foundKey) || (tailMatch && imgDataCache.get(tailMatch[0]));
              if (cached) canvas.setAttribute('data-ndg-dataurl', cached);
            }
          }
          if (foundUrl) {
            canvas.setAttribute('data-ndg-img-url', foundUrl);
            if (!canvas.getAttribute('data-ndg-dataurl') && imgDataCache.has(foundUrl)) {
              canvas.setAttribute('data-ndg-dataurl', imgDataCache.get(foundUrl));
            }
            if (!canvas.getAttribute('data-ndg-dataurl') && !canvas.__ndgFetchingUrl) {
              canvas.__ndgFetchingUrl = true;
              fetch(foundUrl).then(function (r) { return r.blob(); }).then(function (b) {
                return blobToDataUrlPromise(b);
              }).then(function (d) {
                if (d) {
                  imgDataCache.set(foundUrl, d);
                  canvas.setAttribute('data-ndg-dataurl', d);
                }
              }).catch(function () {});
            }
          }

          const oldAttr = canvas.getAttribute('data-ndg-text') || '';
          if (/^chat-canvas\/|\.webp$/i.test(oldAttr)) {
            canvas.removeAttribute('data-ndg-text');
          }
          if (realTexts.length) {
            realTexts.sort(function (a, b) { return b.length - a.length; });
            canvas.setAttribute('data-ndg-text', realTexts[0]);
          }
        }

        function pollCanvases() {
          const list = document.querySelectorAll('canvas[data-testid="chat-canvas-message"], .chat-messages canvas');
          for (let i = 0; i < list.length; i++) {
            try { syncCanvasFiber(list[i]); } catch (_) {}
          }
        }
        pollCanvases();
        setInterval(pollCanvases, 300);
      } + ')();';

      let injected = false;
      try {
        if (typeof GM_addElement === 'function') {
          GM_addElement('script', { textContent: bridgeCode });
          injected = !!(typeof unsafeWindow !== 'undefined' && unsafeWindow.__ndgBridgeV7);
        }
      } catch (_) { /* CSP hoặc Tampermonkey cũ: thử cách chèn script bên dưới */ }
      if (!injected) {
        const sEl = document.createElement('script');
        const existingScript = document.querySelector('script[nonce]');
        if (existingScript && existingScript.nonce) sEl.nonce = existingScript.nonce;
        sEl.textContent = bridgeCode;
        (document.head || document.documentElement).appendChild(sEl);
        sEl.remove();
      }
    } catch (_) {}
  })();

  function getSingleCanvasText(canvas) {
    if (!canvas) return '';
    const fromAttr = (canvas.getAttribute('data-ndg-text') || '').trim();
    if (fromAttr && fromAttr.length >= 10 && !CANVAS_PATH_NOISE_RE.test(fromAttr)) {
      return normalizeText(fromAttr);
    }
    return '';
  }

  // Đợi tối đa 3.5 giây để ảnh WebP vẽ xong lên Canvas và trích xuất Base64
  async function ensureCanvasBase64(canvas) {
    if (!canvas) return '';
    for (let wait = 0; wait < 14; wait++) {
      const fromAttr = canvas.getAttribute('data-ndg-dataurl') || '';
      if (fromAttr && fromAttr.indexOf('data:image/') === 0 && fromAttr.length > 1000) {
        return fromAttr;
      }
      try {
        const d = canvas.toDataURL('image/png');
        if (d && d.length > 3000) return d;
      } catch (_) {}
      if (wait < 13) await sleep(250);
    }

    const imgUrl = canvas.getAttribute('data-ndg-img-url') || '';
    if (imgUrl && /^https?:\/\//i.test(imgUrl) && typeof GM_xmlhttpRequest === 'function') {
      try {
        const b64 = await new Promise(function (resolve) {
          GM_xmlhttpRequest({
            method: 'GET',
            url: imgUrl,
            responseType: 'blob',
            timeout: 10000,
            onload: function (res) {
              if (res.status >= 200 && res.status < 300 && res.response) {
                const reader = new FileReader();
                reader.onloadend = function () { resolve(reader.result || ''); };
                reader.onerror = function () { resolve(''); };
                reader.readAsDataURL(res.response);
              } else resolve('');
            },
            onerror: function () { resolve(''); },
            ontimeout: function () { resolve(''); }
          });
        });
        if (b64 && b64.length > 1000) {
          canvas.setAttribute('data-ndg-dataurl', b64);
          return b64;
        }
      } catch (_) {}
    }
    return '';
  }

  // Mô tả ngắn một phần tử cho log debug (không chứa giá trị ô nhập).
  function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'); }
  function suggestSelector(el) {
    try {
      if (el.id && el.ownerDocument.querySelectorAll('#' + cssEsc(el.id)).length === 1) return '#' + cssEsc(el.id);
      const tag = el.tagName.toLowerCase();
      const attrs = ['data-testid', 'aria-label', 'name', 'placeholder', 'role'];
      for (let i = 0; i < attrs.length; i++) {
        const v = el.getAttribute(attrs[i]);
        if (v && v.length < 60) return tag + '[' + attrs[i] + '="' + v.replace(/"/g, '\\"') + '"]';
      }
      // Bỏ các class trông như sinh tự động (css-xxxx, số dài) vì hay đổi giữa các lần build.
      const cls = Array.from(el.classList).filter(function (c) { return !/\d{3,}|^css-|^jsx-|^sc-/.test(c); }).slice(0, 2);
      return tag + cls.map(function (c) { return '.' + cssEsc(c); }).join('');
    } catch (_) { return ''; }
  }
  function describeEl(el) {
    try {
      const r = rectOf(el);
      return suggestSelector(el) + ' @' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height);
    } catch (_) { return '(không mô tả được)'; }
  }
  function logTop(kind, list) {
    if (!state.settings.debug) return;
    list.slice(0, 3).forEach(function (c, i) { dlog(kind + ' #' + (i + 1) + ' điểm=' + Math.round(c.score) + ' ' + describeEl(c.el)); });
  }

  // ===========================================================================
  // §6  SELECTOR THỦ CÔNG & IFRAME
  // ===========================================================================
  // Kiểm tra cú pháp selector bằng querySelector (không bao giờ eval chuỗi người dùng).
  function validateSelector(sel) {
    try { document.createDocumentFragment().querySelector(sel); return ''; }
    catch (e) { return 'Selector không hợp lệ (' + ((e && e.message) || e) + ')'; }
  }

  // Tài liệu của iframe cùng nguồn (được phép đọc). Iframe khác nguồn -> null, và kết quả được nhớ
  // để KHÔNG dò lại nhiều lần (tránh ném DOMException lặp).
  const frameCache = new WeakMap();
  function frameDoc(frame) {
    const src = frame.getAttribute('src') || '';
    const cached = frameCache.get(frame);
    if (cached && cached.doc === null && cached.src === src) return null;
    let doc = null;
    try {
      doc = frame.contentDocument || (frame.contentWindow && frame.contentWindow.document) || null;
      if (doc) void doc.body;               // truy cập thử: khác nguồn sẽ ném SecurityError
    } catch (_) { doc = null; }
    frameCache.set(frame, { src: src, doc: doc });
    return doc;
  }
  function getRoots() {
    const roots = [document];
    const frames = document.querySelectorAll('iframe, frame');
    for (let i = 0; i < frames.length && i < 20; i++) {
      const f = frames[i];
      if (isOwnUI(f) || !isVisible(f)) continue;
      const d = frameDoc(f);
      if (d && d.documentElement) roots.push(d);
    }
    return roots;
  }
  function queryAll(selector) {
    const out = [];
    getRoots().forEach(function (root) {
      try { out.push.apply(out, Array.prototype.slice.call(root.querySelectorAll(selector), 0, 400)); }
      catch (e) { if (root === document) throw e; }
    });
    return out;
  }
  // Giải thích vì sao có thể không thấy điều khiển của AI: iframe khác nguồn.
  function frameHint() {
    const parts = [];
    const s = state.settings;
    if (s.frameSelector) {
      const m = resolveManual(s.frameSelector, 'AI iframe');
      if (m.el) parts.push('iframe cấu hình: ' + ((m.el.tagName === 'IFRAME' && frameDoc(m.el)) ? 'truy cập được' : 'KHÔNG truy cập được (khác nguồn)'));
      else if (m.error) parts.push(m.error);
    }
    const blocked = [];
    document.querySelectorAll('iframe, frame').forEach(function (f) {
      if (isOwnUI(f) || !isVisible(f) || frameDoc(f)) return;
      let host = '';
      try { host = new URL(f.getAttribute('src') || '', location.href).hostname; } catch (_) { /* bỏ qua */ }
      blocked.push(host || '(không rõ)');
    });
    if (blocked.length) {
      const hosts = Array.from(new Set(blocked)).slice(0, 3).join(', ');
      parts.push('có iframe khác nguồn không truy cập được: ' + hosts + '. Xem nhật ký để biết cách xử lý');
      blocked.forEach(function (h) {
        if (!state.reportedFrames.has(h)) { state.reportedFrames.add(h); log('Iframe khác nguồn (' + h + ') bị trình duyệt chặn truy cập; cần userscript riêng với @match của iframe đó.', 'warn'); }
      });
    }
    return parts.length ? ' (' + parts.join('; ') + ')' : '';
  }

  // Selector thủ công: LUÔN được thử trước heuristic. Mặc định lấy phần tử hiển thị đầu tiên.
  // Không im lặng bỏ qua khi selector khớp phần tử bị ẩn - báo lỗi cụ thể. Không tự rơi về heuristic
  // (tránh dán nhầm vào ô khác); muốn quay lại tự dò thì xoá selector.
  function resolveManual(selector, label) {
    const bad = validateSelector(selector);
    if (bad) return { els: [], error: label + ': ' + bad };
    let all = [];
    try { all = queryAll(selector).filter(function (el) { return !isOwnUI(el); }); }
    catch (e) { return { els: [], error: label + ': ' + ((e && e.message) || e) }; }
    const visible = all.filter(isVisible);
    if (visible.length) return { els: visible, el: visible[0] };
    if (all.length) return { els: [], error: label + ': selector khớp ' + all.length + ' phần tử nhưng tất cả đang bị ẩn.' };
    return { els: [], error: label + ': selector không khớp phần tử nào trên trang.' };
  }

  // Ô nhập liệu: chỉ nhận textarea, input dạng chữ/số, contenteditable, role=textbox.
  // Cố ý loại password/hidden/file/checkbox... để không đụng dữ liệu nhạy cảm.
  function classifyEditable(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea') return 'textarea';
    if (tag === 'input') {
      const t = (el.getAttribute('type') || 'text').toLowerCase();
      return (t === 'text' || t === 'search' || t === 'number') ? 'input' : null;
    }
    const ce = el.getAttribute('contenteditable');
    if (el.isContentEditable || (ce !== null && ce !== 'false')) return 'contenteditable';
    if (el.getAttribute('role') === 'textbox') return 'textbox';
    return null;
  }
  function asEditable(el) {
    if (classifyEditable(el)) return el;
    const inner = el.querySelector(EDITABLE_SELECTOR);
    return (inner && classifyEditable(inner) && isVisible(inner)) ? inner : null;
  }
  function collectEditables() {
    return queryAll(EDITABLE_SELECTOR).filter(function (el) {
      return !isOwnUI(el) && classifyEditable(el) && isVisible(el);
    }).slice(0, 300);
  }
  function unusableReason(el) {
    if (!el || !el.isConnected) return 'phần tử đã bị gỡ khỏi trang';
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return 'ô nhập đang bị vô hiệu hóa (disabled)';
    if (el.readOnly || el.getAttribute('aria-readonly') === 'true') return 'ô nhập chỉ đọc (read-only)';
    return '';
  }
  function getFieldValue(el) {
    if (!el) return '';
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'input') return el.value || '';
    return el.innerText !== undefined ? el.innerText : (el.textContent || '');
  }

  // ===========================================================================
  // §7  QUÉT CÂU HỎI (luôn lấy thẻ câu hỏi MỚI NHẤT trong khung chat)
  // ===========================================================================
  // Nhãn câu hỏi có thể cấu hình; "Câu hỏi" và "Question" luôn được thêm vào.
  let labelCache = { key: '', val: null };
  function labelRegexes() {
    const key = state.settings.questionLabels;
    if (labelCache.key === key && labelCache.val) return labelCache.val;
    const configured = key.split(/[|,;]/).map(function (s) { return s.trim(); }).filter(Boolean);
    const alt = Array.from(new Set(configured.concat(['Câu hỏi', 'Question']))).map(escapeRegExp).join('|');
    const num = '(?:\\s*(?:#|số|no\\.?)?\\s*\\d{1,3})?';
    const val = {
      // Nút văn bản chỉ chứa nhãn: "Câu hỏi", "Câu hỏi 3:", "Question 2"
      only: new RegExp('^(?:' + alt + ')' + num + '\\s*[:：.]?$', 'iu'),
      // Nhãn nằm ngay đầu một đoạn dài hơn: "Câu hỏi: Tính 2 + 3"
      inline: new RegExp('^(?:' + alt + ')(?:\\s*\\d{1,3})?\\s*[:：]\\s*\\S', 'iu'),
      // Cắt nhãn ở đầu văn bản gửi AI. Đòi dấu ":" "." xuống dòng hoặc hết chuỗi sau nhãn để không cắt nhầm câu như "Câu hỏi này rất khó".
      strip: new RegExp('^\\s*(?:' + alt + ')' + num + '(?:\\s*[:：.][ \\t]*\\n?|[ \\t]*\\n|[ \\t]*$)', 'iu')
    };
    labelCache = { key: key, val: val };
    return val;
  }
  function stripLeadingLabel(text, re) { return text.replace(re.strip, ''); }
  // Ranh giới câu hỏi: cắt ở dòng "Trả lời", "Feedback", "Gợi ý", "Đã chấm bằng AI", dòng hướng dẫn định dạng
  // (hỗ trợ cả tiếng Việt & tiếng Anh) và dòng mã tin nhắn; đồng thời giữ lại phần gợi ý/nhận xét nằm sau dòng định dạng.
  function cutBoundaries(text) {
    const raw = String(text || '');
    const lines = raw.split('\n');
    let cutIdx = lines.length;
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (STOP_LINE_RE.test(l) || NOISE_LINE_RE.test(l) || FORMAT_HINT_RE.test(l) || ID_LINE_RE.test(l) ||
          /^answer\s*[:：]\s*\[\s*your\s*answer\s*\]/iu.test(l)) {
        cutIdx = i;
        break;
      }
    }
    const base = lines.slice(0, cutIdx).join('\n').trim();
    const hintsAfter = [];
    let passedFormatHint = false;
    for (let j = 0; j < lines.length; j++) {
      const l = lines[j].replace(/^[🧠⚡🔍💡🎯🚀✨🤔\s]+/u, '').trim();
      if (!l || ID_LINE_RE.test(l) || VOLATILE_LINE_RE.test(l) || STOP_LINE_RE.test(l) ||
          EXTRA_UI_NOISE_RE.test(l) || EN_VI_BUSY_LINE_RE.test(l) || CANVAS_PATH_NOISE_RE.test(l)) continue;
      if (/^(?:feedback|đã\s+chấm\s+bằng\s+ai)(?:[\s:：.].*)?$/iu.test(l)) continue;
      if (FORMAT_HINT_RE.test(l)) { passedFormatHint = true; continue; }
      if (passedFormatHint && l.length > 15 && !/^sửa\s*công\s*thức/iu.test(l)) {
        hintsAfter.push(l);
      }
    }
    if (hintsAfter.length) {
      return (base ? base + '\n' : '') + '(Gợi ý/Nhận xét đi kèm: ' + hintsAfter.join(' ') + ')';
    }
    return base;
  }
  function countNoise(text) {
    let n = 0;
    text.split('\n').forEach(function (l) { if (NOISE_LINE_RE.test(l.trim())) n++; });
    return n;
  }

  // Chữ giao diện cần bỏ qua (cài đặt "ignoreLabels"): một dòng chỉ gồm một trong các chữ này.
  let uiWordCache = { key: null, re: null };
  function uiWordRegex() {
    const key = state.settings.ignoreLabels;
    if (uiWordCache.key === key) return uiWordCache.re;
    const parts = String(key || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean);
    const re = parts.length
      ? new RegExp('^(?:' + parts.map(function (p) { return escapeRegExp(nfc(p)).replace(/\s+/g, '\\s+'); }).join('|') + ')\\s*[:：.]?$', 'iu')
      : null;
    uiWordCache = { key: key, re: re };
    return re;
  }
  // Dòng rỗng, dòng chỉ có nhãn câu hỏi ("Question", "Câu hỏi 3:") hoặc chữ giao diện ("File", "Link").
  function isUiWordLine(line, re) {
    const t = nfc(line).trim();
    if (!t) return true;
    const u = uiWordRegex();
    return re.only.test(t) || !!(u && u.test(t));
  }
  // Nhãn "Question" nằm trong nút/tab, hoặc đứng cạnh các nhãn giao diện khác ("File | Link | Question") = thanh công cụ,
  // KHÔNG phải thẻ câu hỏi của chatbot.
  const UI_CONTROL_SELECTOR = 'button, summary, select, [role="tab"], [role="tablist"], [role="menuitem"], [role="option"], [role="radio"]';
  function isUiStrip(el) {
    if (el.closest && el.closest(UI_CONTROL_SELECTOR)) return true;
    const u = uiWordRegex();
    if (!u) return false;
    let node = el;
    for (let up = 0; up < 2 && node && node !== document.body; up++, node = node.parentElement) {
      for (let d = 0; d < 2; d++) {
        let sib = d ? node.nextElementSibling : node.previousElementSibling;
        for (let k = 0; k < 3 && sib; k++, sib = d ? sib.nextElementSibling : sib.previousElementSibling) {
          const t = nfc(sib.textContent || '').trim();
          if (t && t.length <= 30 && u.test(t)) return true;
        }
      }
    }
    return false;
  }

  // Tìm các "hộp nhãn" bằng cách duyệt TEXT NODE (không quét mọi phần tử: nhanh hơn nhiều trên trang lớn).
  function findLabelBoxes(re) {
    const boxes = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    // Duyệt toàn bộ rồi chỉ giữ 12 hộp CUỐI (mới nhất): đoạn chat dài có thể có hơn 12 thẻ "Câu hỏi",
    // nếu dừng ở 12 hộp đầu thì sẽ bỏ sót câu hỏi mới nhất.
    while (walker.nextNode() && n++ < MAX_TEXT_NODES) {
      const node = walker.currentNode;
      const t = nfc(node.data).trim();
      if (!t) continue;
      const isOnly = t.length <= 40 && re.only.test(t);
      const isInline = !isOnly && re.inline.test(t);
      if (!isOnly && !isInline) continue;
      const parent = node.parentElement;
      if (!parent || isOwnUI(parent) || SKIP_TAGS.has(parent.tagName.toUpperCase()) || !isVisible(parent)) continue;
      if (isUiStrip(parent)) continue;          // thanh "File | Link | Question" / nút / tab: bỏ qua
      let box = parent;
      if (isOnly) {
        // Leo lên khi phần tử cha vẫn chỉ chứa mỗi nhãn (vd <h3><span>Câu hỏi</span></h3>).
        while (box.parentElement && box.parentElement !== document.body && labelOnly(box.parentElement, re)) box = box.parentElement;
      }
      if (seen.has(box)) continue;
      seen.add(box);
      boxes.push({ box: box, inline: isInline });
      if (boxes.length > 12) boxes.shift();
    }
    return boxes;
  }
  function labelOnly(el, re) { const t = el.textContent; return t.length <= 40 && re.only.test(nfc(t).trim()); }

  // Ứng viên nội dung câu hỏi quanh một nhãn: vài phần tử anh em phía sau nhãn, và tối đa 3 tổ tiên (thẻ bao).
  function candidatesFor(lb) {
    const list = [];
    if (lb.inline) {
      list.push(lb.box);
      if (lb.box.parentElement) list.push(lb.box.parentElement);
    } else {
      let sib = lb.box.nextElementSibling;
      for (let i = 0; i < 3 && sib; i++, sib = sib.nextElementSibling) list.push(sib);
      let anc = lb.box.parentElement;
      for (let i = 0; i < 3 && anc && anc !== document.body; i++, anc = anc.parentElement) list.push(anc);
    }
    return list.filter(function (e) {
      return e && e !== document.body && e !== document.documentElement && !isOwnUI(e) && isVisible(e);
    });
  }

  // Chấm điểm ứng viên câu hỏi. Điểm thưởng: hiển thị, kích thước hợp lý, gần nhãn, gần ô nhập đáp án.
  // Điểm phạt: nhiễu UI, chứa nhãn "Trả lời", chứa ô nhập, quá lớn/nhiều phần tử con, nằm trong menu/sidebar.
  function scoreQuestionCandidate(el, lb, re, editables, boxes) {
    const s = state.settings;
    const raw = extractText(el);
    const stripped = stripLeadingLabel(raw, re);
    const hasAnswerLabel = stripped.split('\n').some(function (l) { return STOP_LINE_RE.test(l.trim()); });
    const noise = countNoise(stripped);
    const text = cutBoundaries(stripped);
    if (text.length < s.minQuestionLength) {
      const imgs = Array.from(el.querySelectorAll('img')).some(function (i) { return isVisible(i) && rectOf(i).width >= 80; });
      return { ok: false, imageOnly: imgs };
    }
    if (text.length > s.maxQuestionLength) return { ok: false };
    // Chỉ toàn nhãn/chữ giao diện ("File", "Link", "Question") thì không phải câu hỏi.
    const meaningful = text.split('\n').filter(function (l) { return !isUiWordLine(l, re); }).join('\n').trim();
    if (meaningful.length < s.minQuestionLength) return { ok: false };

    const r = rectOf(el), lr = rectOf(lb.box);
    const dy = el.contains(lb.box) ? 0 : Math.max(0, r.top - lr.bottom);
    let score = 20;                                              // nền: đã hiển thị
    score += Math.max(0, 30 - dy / 8);                           // gần nhãn
    if (r.width >= 200) score += 8;
    if (r.height >= 16 && r.height <= 700) score += 8;
    if (text.length <= 600) score += 8;
    else score -= Math.min(30, (text.length - 600) / 100);       // khối quá dài thường là cả trang
    score -= Math.min(44, noise * 22);
    if (hasAnswerLabel) score -= 18;                             // thẻ bao cả phần trả lời -> ưu tiên ứng viên sạch hơn
    if (editables.some(function (e) { return el.contains(e); })) score -= 20;
    score -= Math.min(24, el.getElementsByTagName('*').length / 12);
    if (el.closest('nav, header, footer, aside, [role="navigation"], [role="banner"], [role="complementary"]')) score -= 40;
    if (r.width * r.height > window.innerWidth * window.innerHeight * 0.6) score -= 30;
    // (Đã bỏ điểm phạt cột bên phải: câu hỏi của chatbot chính là nằm trong khung chat bên phải.)
    // Khối chứa NHIỀU thẻ "Câu hỏi" (cả luồng chat) sẽ cho ra câu cũ nhất: phạt nặng để thẻ đơn lẻ luôn thắng.
    if (boxes && boxes.filter(function (b) { return el.contains(b.box); }).length > 1) score -= 60;
    if (lb.newest) score += 40;                                  // thẻ "Câu hỏi" cuối cùng trong trang = câu mới nhất
    if (/[?=:\d]/.test(text)) score += 4;
    // Nhiều thẻ câu hỏi cùng hiện: thẻ nào có ô nhập đáp án ngay bên dưới thì là thẻ đang làm.
    if (editables.some(function (e) { const er = rectOf(e); const gap = er.top - r.bottom; return gap >= -20 && gap <= 500 && er.left <= r.right + 50; })) score += 12;
    return { ok: true, el: el, text: text, score: score, anchor: lb.box };   // [v0.0.6] anchor = nhãn "Câu hỏi" của thẻ (el có thể là khối bao rất lớn)
  }

  // Phạm vi quét câu hỏi = KHUNG CHAT bên phải. Cột bên trái (mô tả hoạt động: "HS đọc, nghiên cứu SGK ... / Custom / On-going")
  // cũng có nhãn "Question"/"Câu hỏi" nên trước đây bị quét nhầm thành câu hỏi (rồi Gemini trả lời "On-going" vào chat).
  // Có khung chat -> chỉ nhận phần tử nằm trong khung đó; chưa dò ra khung chat -> chỉ nhận phần tử nằm ở nửa bên phải màn hình.
  function chatScope() {
    let panel = null;
    try { const f = findAIInput({ quiet: true }); if (f.el) panel = findAIPanel(f.el); } catch (_) { /* dùng toạ độ thay thế */ }
    return function (el) {
      if (!el || !el.isConnected) return false;
      if (panel && panel.isConnected) return panel.contains(el);
      return isRightSide(rectOf(el));
    };
  }

  // Quét theo nhãn "Câu hỏi" (cách cũ). Trả về { text, el, source, score } hoặc { error }.
  function detectQuestionLabelled() {
    const s = state.settings;
    const re = labelRegexes();
    if (s.questionSelector) {
      const m = resolveManual(s.questionSelector, 'Question');
      if (m.error) return { error: m.error };
      const text = stripLeadingLabel(extractText(m.el), re).trim();
      dlog('Câu hỏi qua selector: ' + describeEl(m.el));
      if (text.length < s.minQuestionLength) return { error: 'Vùng câu hỏi theo selector quá ngắn hoặc chỉ có hình ảnh. Hãy nhập tay vào ô câu hỏi.' };
      return { text: text, el: m.el, source: 'selector', score: 0, anchor: m.el };   // chọn thủ công: bỏ qua giới hạn độ dài tối đa
    }
    const inChat = chatScope();
    const allBoxes = findLabelBoxes(re);
    const boxes = allBoxes.filter(function (b) { return inChat(b.box); });   // bỏ nhãn ở cột trái / ngoài khung chat
    if (!boxes.length) {
      if (allBoxes.length) dlog('Bỏ qua ' + allBoxes.length + ' nhãn câu hỏi nằm ngoài khung chat (vd. cột mô tả hoạt động bên trái).');
      return { error: allBoxes.length
        ? 'Chưa thấy câu hỏi trong khung chat (chỉ thấy nhãn \"Câu hỏi\"/\"Question\" ở ngoài khung chat nên bỏ qua). Đợi chatbot ra câu hỏi, hoặc đặt Question Selector / nhập tay.'
        : 'Không thấy nhãn "Câu hỏi"/"Question" đang hiển thị. Hãy thử đặt Question Selector hoặc nhập tay.' };
    }
    const editables = collectEditables();
    const seen = new Set();
    const scored = [];
    let imageOnly = false;
    boxes[boxes.length - 1].newest = true;
    // Duyệt từ hộp mới nhất trở về trước: nếu chạm giới hạn MAX_CANDIDATES thì phần bị bỏ là thẻ cũ, không phải thẻ mới.
    boxes.slice().reverse().forEach(function (lb) {
      candidatesFor(lb).forEach(function (cand) {
        if (seen.has(cand) || seen.size >= MAX_CANDIDATES) return;
        seen.add(cand);
        if (!inChat(cand)) return;                 // tổ tiên rộng bao cả cột trái lẫn khung chat cũng bị loại
        const r = scoreQuestionCandidate(cand, lb, re, editables, boxes);
        if (r.imageOnly) imageOnly = true;
        if (r.ok) scored.push(r);
      });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    logTop('Ứng viên câu hỏi', scored);
    if (!scored.length) {
      return { error: imageOnly
        ? 'Câu hỏi có vẻ chỉ là hình ảnh, chưa đọc được chữ. Hãy nhập tay vào ô câu hỏi.'
        : 'Thấy nhãn câu hỏi nhưng không có nội dung hợp lệ (kiểm tra độ dài tối thiểu/tối đa hoặc đặt selector).' };
    }
    return { text: scored[0].text, el: scored[0].el, source: 'heuristic', score: scored[0].score, anchor: scored[0].anchor };
  }

  // ===========================================================================
  // §7b  QUÉT DỰ PHÒNG KHI CHATBOT LỖI ĐỊNH DẠNG  [MỚI v0.0.7]
  // ===========================================================================
  // Khi chatbot gặp lỗi prompt, câu hỏi có thể hiện ra thành CHỮ THƯỜNG: không có thẻ "Câu hỏi", không có dòng
  // "Hãy trả lời theo định dạng sau nhé". Quét theo nhãn (detectQuestionLabelled) khi đó không thấy gì và AFK chờ mãi.
  // Quét dự phòng không cần nhãn: lấy phần chữ của khung chat nằm SAU dấu mốc cuối cùng (tin nhắn "Trả lời:" của học sinh,
  // lời hỏi "sẵn sàng", chữ "Đang phân tích...", lời nhắn kết thúc), bỏ chữ giao diện, rồi xét xem nó có giống một câu hỏi không.
  //  - 'strong' = có dòng hướng dẫn định dạng / các phương án A. B. / "Câu hỏi 3:" / "Đúng hay sai" ... -> chắc là câu hỏi.
  //  - 'weak'   = chỉ có dấu "?" hoặc câu yêu cầu ("Hãy...", "Cho biết...") và không giống lời nhận xét -> đợi lâu hơn rồi mới trả lời.
  // Sau lời nhắn kết thúc buổi học chỉ nhận 'strong' (tránh trả lời nhầm phần tổng kết).
  const LOOSE_NOISE_RES = [
    /chatbot\s+có\s+thể\s+mắc\s+lỗi|tự\s+kiểm\s+chứng\s+độ\s+tin\s+cậy/iu,                  // dòng cảnh báo dưới khung chat
    /^(?:enter|shift)\b.{0,40}(?:gửi|dòng|send|line)/iu,                                        // "Enter để gửi · Shift+Enter xuống dòng"
    /^(?:text|math|mới|\+\s*mới|new(?:\s+chat)?|fpt\s+education)$/iu                            // tab Text/Math, nút Mới, logo
  ];
  const LOOSE_STRONG_RE = /(?:^|\n)\s*(?:câu\s*hỏi|question)\s*\d{0,3}\s*[:：.]|(?:chọn|khoanh)\s+(?:đáp\s*án|phương\s*án)|đúng\s+hay\s+sai|điền\s+(?:vào\s+)?chỗ\s+trống/iu;
  const LOOSE_OPTION_RE = /(?:^|\n)\s*\(?[A-Da-d][.)]\s*\S[^\n]*\n\s*\(?[A-Da-d][.)]\s*\S/;          // ít nhất hai dòng phương án A. / B)
  const LOOSE_ASK_RE = /[?？]/;
  const LOOSE_IMPERATIVE_RE = /(?:^|[.!:;\n]\s*)(?:hãy|em\s+hãy|bạn\s+hãy|cho\s+biết|xác\s+định|tính|viết|nêu|điền|chọn|giải\s+thích|trình\s+bày|so\s+sánh|phân\s+biệt|liệt\s+kê|dự\s+đoán|tìm|hoàn\s+thành|cân\s+bằng|which|what|choose|select|calculate|write|explain|fill|identify|determine)(?![\p{L}\p{N}])/iu;
  const LOOSE_LEAD_RE = /nắm\s+rất\s+chắc|làm\s+tốt|giỏi\s+lắm|chúc\s+mừng|(?:thử\s+thách|câu\s+hỏi|bài\s+tập|phần)\s+(?:tiếp\s+theo|kế\s+tiếp)|cùng\s+(?:chuyển|sang|làm|thử|tiếp)/iu;   // lời chuyển tiếp trước câu hỏi
  const LOOSE_FEEDBACK_RE = /^[^\p{L}\p{N}]*(?:chính\s*xác|đúng(?!\s+hay\s+sai)|chưa\s*(?:chính\s*xác|đúng)|không\s*(?:chính\s*xác|đúng)|sai|tuyệt|giỏi|chúc\s*mừng|rất\s*tốt|correct|incorrect|well\s*done|great)(?![\p{L}\p{N}])/iu;

  function isLooseNoiseText(t) {
    for (let i = 0; i < LOOSE_NOISE_RES.length; i++) if (LOOSE_NOISE_RES[i].test(t)) return true;
    // Dòng đường dẫn "FHL3_12HHOC / 12A2 / Hóa học 12 - KNTT / Bài 9 - ..." nằm trong khung chat.
    if (t.length <= 240 && (t.match(CRUMB_SEP_RE) || []).length >= 2) {
      const segs = crumbSplit(t);
      if (segs.length >= 3 && segs.some(function (x) { return LESSON_SEG_RE.test(x) || CODE_SEG_RE.test(x) || STRONG_CLASS_RE.test(x); })) return true;
    }
    return false;
  }
  // Phần tử khối (block) gần nhất; dừng ở stop.
  function closestBlock(el, stop) {
    let n = el;
    while (n && n !== stop && n !== document.body) {
      try { if (BLOCK_DISPLAY_RE.test(styleOf(n).display)) return n; } catch (_) { /* thử cấp trên */ }
      n = n.parentElement;
    }
    return n || el;
  }
  // Danh sách tin nhắn = phần tử cuộn được (overflow-y auto/scroll) lớn nhất trong khung chat mà không chứa ô nhập.
  // Dòng cảnh báo, đường dẫn và ô nhập nằm NGOÀI danh sách này nên không lẫn vào câu hỏi. Không dò ra thì bỏ qua (chỉ lọc theo chữ).
  function findMessageList(panel) {
    if (!panel || !panel.isConnected) return null;
    const c = state.listEl;
    if (c && c.isConnected && panel.contains(c)) return c;
    const now = Date.now();
    if (now - state.listTs < 4000) return null;                  // vừa dò mà không ra: đừng dò lại mỗi nhịp
    state.listTs = now;
    let best = null, bestH = 0;
    const all = panel.querySelectorAll('*');
    const lim = Math.min(all.length, 4000);
    for (let i = 0; i < lim; i++) {
      const el = all[i];
      if (el.clientHeight < 120 || el.scrollHeight <= el.clientHeight + 4) continue;
      let oy = '';
      try { oy = styleOf(el).overflowY; } catch (_) { continue; }
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      if (el.querySelector(EDITABLE_SELECTOR)) continue;
      if (el.scrollHeight > bestH) { best = el; bestH = el.scrollHeight; }
    }
    state.listEl = best;
    return best;
  }
  // Mọi text node đang hiển thị trong khung chat (theo thứ tự DOM), bỏ nút/chip, ô nhập, chữ ẩn của công thức và chữ giao diện.
  // Khối .katex được gộp thành 1 mục duy nhất qua extractKatexText để không vỡ công thức và không lãng phí MAX_TEXT_NODES.
  function looseWalk(root, inChat, listEl) {
    const out = [];
    const seenKatex = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n++ < MAX_TEXT_NODES) {
      const node = walker.currentNode;
      if (!node.data) continue;
      const t = nfc(node.data).trim();
      if (!t) continue;
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName.toUpperCase()) || isOwnUI(parent)) continue;
      if (!inChat(parent)) continue;
      if (parent.closest(HIDDEN_TEXT_SELECTOR) || parent.closest(EDITABLE_SELECTOR)) continue;
      const katexEl = parent.closest('.katex');
      if (katexEl) {
        if (seenKatex.has(katexEl)) continue;
        seenKatex.add(katexEl);
        if (!isVisible(katexEl)) continue;
        const kt = collapseWs(extractKatexText(katexEl)) || t;
        out.push({ node: katexEl, parent: katexEl, t: kt, inList: !!(listEl && listEl.contains(katexEl)) });
        continue;
      }
      const clk = parent.closest(CLICKABLE_ANCESTOR);
      if (clk && (clk.textContent || '').length <= 120) continue;     // chip / nút bấm, không phải tin nhắn
      if (!isVisible(parent)) continue;
      if (isLooseNoiseText(t) || ID_LINE_RE.test(t) || VOLATILE_LINE_RE.test(t)) continue;
      out.push({ node: node, parent: parent, t: t, inList: !!(listEl && listEl.contains(parent)) });
    }
    return out;
  }
  function looseScope() {
    const panel = (state.aiPanelEl && state.aiPanelEl.isConnected) ? state.aiPanelEl : currentPanel();
    const inChat = panel ? function (el) { return panel.contains(el); } : function (el) { return isRightSide(rectOf(el)); };
    const listEl = panel ? findMessageList(panel) : null;
    let nodes = looseWalk(panel || document.body, inChat, listEl);
    if (listEl) { const inList = nodes.filter(function (x) { return x.inList; }); if (inList.length) nodes = inList; }
    if (nodes.length > 400) nodes = nodes.slice(-400);
    return { panel: panel, inChat: inChat, nodes: nodes };
  }

  // Trả về { text, el, anchor, source: 'loose', strength, hasHint, firstNode, marks } hoặc null.
  function detectQuestionLoose() {
    const s = state.settings;
    const sc = looseScope();
    const nodes = sc.nodes, panel = sc.panel;
    if (!nodes.length) return null;
    const marks = scanMarkers({ watch: true });
    // Dấu mốc CUỐI CÙNG trong khung chat: tin nhắn "Trả lời:" của học sinh / lời hỏi "sẵn sàng" / "Đang phân tích..." / lời nhắn kết thúc.
    let boundary = null, kind = '';
    // Tin nhắn "Sẵn sàng" của chính script gửi KHÔNG có tiền tố "Trả lời:": cũng là tin nhắn của học sinh, tính là dấu mốc.
    const echo = nfc(s.readyReply).trim().toLowerCase();
    let readyEcho = null;
    if (echo) for (let i = nodes.length - 1; i >= 0; i--) { if (nodes[i].t.toLowerCase() === echo) { readyEcho = nodes[i].node; break; } }
    [['reply', marks.reply], ['reply', readyEcho], ['ready', marks.readyAny], ['busy', marks.busy], ['end', marks.end]].forEach(function (p) {
      const nd = p[1];
      if (!nd || !nd.isConnected || (panel && nd.parentElement && !panel.contains(nd.parentElement))) return;
      if (!boundary || isStrictlyAfter(boundary, nd)) { boundary = nd; kind = p[0]; }
    });
    let start = 0;
    if (boundary) {
      const bBlock = closestBlock(boundary.parentElement, panel);
      start = nodes.length;
      for (let i = 0; i < nodes.length; i++) {
        if (isStrictlyAfter(boundary, nodes[i].node) && !(bBlock && bBlock.contains(nodes[i].parent))) { start = i; break; }
      }
    }
    const region = nodes.slice(start);
    if (!region.length) return null;                           // sau dấu mốc chưa có chữ nào: chatbot chưa viết gì
    const first = region[0], last = region[region.length - 1];
    let lca = first.parent;
    while (lca && !lca.contains(last.parent)) lca = lca.parentElement;
    if (!lca) return null;
    const keep = new Set();
    region.forEach(function (x) { for (let e = x.parent; e; e = e.parentElement) { keep.add(e); if (e === lca) break; } });
    const raw = extractText(lca, function (el) { return !keep.has(el); });

    const re = labelRegexes();
    const endRe = endMarkerRegex(), readyRe = readyMarkerRegex(), busyRe = busyMarkerRegex(), replyRe = studentReplyRegex();
    const lines = [];
    raw.split('\n').forEach(function (l) {
      const t = nfc(l).trim();
      if (!t || ID_LINE_RE.test(t) || VOLATILE_LINE_RE.test(t) || isLooseNoiseText(t)) return;
      if ((endRe && endRe.test(t)) || (readyRe && readyRe.test(t))) return;
      if (busyRe && t.length <= 60 && busyRe.test(t)) return;
      if (replyRe && replyRe.test(t)) return;
      lines.push(t);
    });
    // Bỏ các dòng nhận xét/chuyển tiếp đứng đầu ("Chính xác!", "Cùng chuyển sang thử thách tiếp theo nào:") khi phía sau còn nội dung.
    let trimmed = false;
    while (lines.length > 1 && !LOOSE_ASK_RE.test(lines[0]) && !LOOSE_IMPERATIVE_RE.test(lines[0]) && (LOOSE_FEEDBACK_RE.test(lines[0]) || LOOSE_LEAD_RE.test(lines[0]))) { lines.shift(); trimmed = true; }
    let text = cutBoundaries(stripLeadingLabel(lines.join('\n'), re)).trim();
    if (text.length < s.minQuestionLength || text.length > s.maxQuestionLength) return null;
    if ((text.match(/\p{L}/gu) || []).length < 8) return null;

    const hasHint = FORMAT_HINT_RE.test(raw);
    const strong = hasHint || LOOSE_STRONG_RE.test(text) || LOOSE_OPTION_RE.test(text);
    let weak = false;
    if (!strong) {
      const asks = LOOSE_ASK_RE.test(text) || LOOSE_IMPERATIVE_RE.test(text);
      const feedbackOnly = LOOSE_FEEDBACK_RE.test(text) && !LOOSE_ASK_RE.test(text);
      weak = asks && !feedbackOnly && text.length >= 15;
      if (weak && trimmed && !LOOSE_ASK_RE.test(text)) weak = false;   // sau lời nhận xét mà không có dấu "?": có thể chỉ là lời khuyên ("Hãy ghi nhớ..."), không đoán
    }
    if (!strong && !weak) return null;
    if (kind === 'end' && !strong) return null;                  // sau lời nhắn kết thúc: chỉ nhận dấu hiệu chắc chắn
    const el = closestBlock(first.parent, panel);
    return { text: text, el: el, anchor: el, source: 'loose', score: 0, strength: strong ? 'strong' : 'weak', hasHint: hasHint, firstNode: first.node, marks: marks };
  }

  // Trích toàn bộ văn bản (Canvas + DOM + KaTeX) của một hàng tin nhắn .assistant-row / .user-row.
  // Không gọi cleanContextLines ở đây để giữ nguyên nhãn "Câu hỏi" và dòng hướng dẫn định dạng cho cutBoundaries/HAS_QUESTION_BOX_RE.
  function extractRowCombinedText(row) {
    if (!row) return '';
    const pieces = [];
    const addPiece = function (s) {
      const clean = cleanScannedText(normalizeText(s));
      if (!clean) return;
      for (let i = 0; i < pieces.length; i++) {
        if (pieces[i].indexOf(clean) !== -1) return;
        if (clean.indexOf(pieces[i]) !== -1) { pieces[i] = clean; return; }
      }
      pieces.push(clean);
    };

    const canvases = row.querySelectorAll('canvas');
    for (let i = 0; i < canvases.length; i++) {
      const ct = getSingleCanvasText(canvases[i]);
      if (ct) addPiece(ct);
    }

    const msgBox = row.querySelector('.assistant-message-stack, .user-message-stack, .message-container') || row;
    const rawDom = extractText(msgBox, function (node) {
      if (!node || !node.matches) return false;
      return node.matches('.qd-aside--loading, .message-meta-row, .message-timestamp, .message-intent-badge, .source-badge, .user-avatar-wrapper, .assistant-avatar, button');
    });
    if (rawDom) addPiece(rawDom);

    return pieces.join('\n\n').trim();
  }

  function queryChatRows(panel) {
    let rows = document.querySelectorAll('.chat-messages > .user-row, .chat-messages > .assistant-row');
    if (!rows.length && panel && panel.isConnected) {
      rows = panel.querySelectorAll('.user-row, .assistant-row');
    }
    return rows;
  }

  function detectQuestionByText() {
    const lab = detectQuestionLabelled();
    const s = state.settings;
    if (s.questionSelector || !s.looseScan) return lab;          // chọn thủ công / tắt quét dự phòng: giữ nguyên cách cũ
    let loose = null;
    try { loose = detectQuestionLoose(); } catch (e) { dlog('Quét dự phòng lỗi: ' + ((e && e.message) || e)); }
    if (!loose) return lab;
    if (lab.error) return loose;
    if (!lab.anchor || !lab.anchor.isConnected || !isStrictlyAfter(lab.anchor, loose.firstNode)) return lab;   // câu dự phòng không nằm sau thẻ: thẻ thắng
    if (loose.text.indexOf(lab.text.slice(0, 40)) >= 0) return lab;                                           // cùng nội dung với thẻ
    if (loose.strength === 'strong') return loose;
    const m = loose.marks;
    const done = state.handledEls.has(lab.anchor) || !!(m && ((m.reply && isStrictlyAfter(lab.anchor, m.reply)) || (m.readyAny && isStrictlyAfter(lab.anchor, m.readyAny))));
    return done ? loose : lab;
  }

  // Quét thống nhất ĐỒNG THỜI CANVAS + TEXT (DOM thật): ưu tiên selector thủ công, xử lý bảng Làm rõ ý định,
  // theo dõi lượt tin nhắn mới nhất (.assistant-row) kèm Canvas (.webp) và văn bản/KaTeX.
  function detectQuestion() {
    state.canvasData = '';
    if (state.settings.questionSelector) return detectQuestionByText();

    const clarifyBox = document.querySelector('.chat-messages > .intent-clarification, .intent-clarification');
    if (clarifyBox && isVisible(clarifyBox) && !state.clarifyHandled.has(clarifyBox)) {
      return { error: 'Đang tự động chọn "01 Tiếp tục sang phần sau" trên bảng Làm rõ ý định...' };
    }

    const panel = currentPanel();
    const rows = queryChatRows(panel);
    let lastUserRow = null;
    const turnRows = [];
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].classList.contains('user-row')) {
        lastUserRow = rows[i];
        break;
      }
      if (rows[i].classList.contains('assistant-row')) turnRows.unshift(rows[i]);
    }

    const textScan = detectQuestionByText();
    if (textScan && !textScan.error) {
      if (lastUserRow && textScan.el && !isStrictlyAfter(lastUserRow, textScan.el)) {
        textScan.error = 'Thẻ câu hỏi chữ thuộc về lượt cũ (đã qua).';
        delete textScan.text;
      } else if (textScan.text) {
        const cleanedScan = cleanScannedText(textScan.text);
        if (cleanedScan.length < state.settings.minQuestionLength) {
          textScan.error = 'Chỉ thấy chữ trạng thái giao diện...';
          delete textScan.text;
        } else {
          textScan.text = cleanedScan;
        }
      }
    }

    if (!rows.length) return textScan;

    const lastRow = rows[rows.length - 1];
    if (state.settings.waitWhenBusy && lastRow.classList.contains('user-row')) {
      return { error: 'Đang chờ chatbot phản hồi câu hỏi tiếp theo...' };
    }
    if (!turnRows.length) return textScan;

    const newestAssistantRow = turnRows[turnRows.length - 1];
    const loadingAside = newestAssistantRow.querySelector('.qd-aside--loading');
    if (loadingAside && isVisible(loadingAside)) {
      return { error: 'Đang đợi chatbot tải xong phần Gợi ý (Đang chuẩn bị...)...' };
    }

    const badge = newestAssistantRow.querySelector('.message-intent-badge');
    const bTitle = badge ? (badge.getAttribute('title') || badge.textContent || '') : '';

    const rawCanvases = newestAssistantRow.querySelectorAll('canvas[data-testid="chat-canvas-message"], canvas');
    let lastCanvas = null;
    for (let cIdx = rawCanvases.length - 1; cIdx >= 0; cIdx--) {
      const c = rawCanvases[cIdx];
      if (!isOwnUI(c) && isVisible(c) && c.width >= 80 && c.height >= 30) {
        lastCanvas = c;
        break;
      }
    }
    const anchorEl = lastCanvas || newestAssistantRow;

    if (state.settings.waitWhenBusy && state.handledEls.has(anchorEl)) {
      return { error: 'Lượt tin nhắn gần nhất đã được trả lời, đang đợi câu hỏi mới...' };
    }

    const turnTexts = [];
    for (let tIdx = 0; tIdx < turnRows.length; tIdx++) {
      const rt = cleanScannedText(extractRowCombinedText(turnRows[tIdx]));
      if (rt) turnTexts.push(rt);
    }
    if (textScan && !textScan.error && textScan.text) {
      const tsClean = cleanScannedText(textScan.text);
      if (tsClean) {
        const alreadyIn = turnTexts.some(function (x) { return x.indexOf(tsClean) !== -1 || tsClean.indexOf(x) !== -1; });
        if (!alreadyIn) turnTexts.push(tsClean);
      }
    }

    const combinedTurnText = turnTexts.join('\n\n').trim();
    const hasQBox = HAS_QUESTION_BOX_RE.test(combinedTurnText) || !!newestAssistantRow.querySelector('.exercise-question-block');
    const hasAsideHint = !!newestAssistantRow.querySelector('.qd-aside, [data-testid="question-decomposition"]');

    const endRe = endMarkerRegex();
    if (!lastCanvas && !hasQBox && combinedTurnText && ((endRe && endRe.test(combinedTurnText)) || END_LESSON_SIGNAL_RE.test(combinedTurnText))) {
      return { error: 'Phát hiện lời nhắn kết thúc buổi học.' };
    }

    const isSes = /^(?:START_SESSION|INT:\s*SES|SES)$/i.test(bTitle.trim()) || /START_SESSION/i.test(bTitle);
    if (isSes && state.settings.autoReady) {
      return { error: 'Đang tự động trả lời "Sẵn sàng" cho phần mở đầu...' };
    }

    const readyRe = readyMarkerRegex();
    if (!lastCanvas && !hasQBox && combinedTurnText && state.settings.autoReady && ((readyRe && readyRe.test(combinedTurnText)) || NEXT_SECTION_PROMPT_RE.test(combinedTurnText))) {
      return { error: 'Đang tự động trả lời "Sẵn sàng" để chuyển sang phần tiếp theo...' };
    }

    if (lastCanvas) {
      const dataUrl = lastCanvas.getAttribute('data-ndg-dataurl') || '';
      if (dataUrl && dataUrl.length > 1000) state.canvasData = dataUrl;

      const canvasKey = lastCanvas.getAttribute('data-ndg-canvas-key') || lastCanvas.getAttribute('data-ndg-img-url') ||
        (dataUrl ? hashText(dataUrl) : (lastCanvas.width + 'x' + lastCanvas.height + '_' + turnRows.length));

      let canvasPromptText = '[Nội dung tin nhắn nằm trong HÌNH ẢNH CANVAS đính kèm (Mã: ' + truncate(canvasKey, 80) + ')]';
      if (combinedTurnText) {
        canvasPromptText += '\n\n[Gợi ý / Nhận xét bằng chữ đi kèm bên dưới Canvas]:\n' + combinedTurnText;
      }

      return {
        text: canvasPromptText,
        el: anchorEl,
        anchor: anchorEl,
        canvasEl: lastCanvas,
        hasAsideHint: hasAsideHint,
        hasTextContent: combinedTurnText.length >= state.settings.minQuestionLength,
        source: 'loose',
        score: 100,
        strength: 'strong',
        hasHint: true
      };
    }

    if (combinedTurnText && combinedTurnText.length >= state.settings.minQuestionLength) {
      const re = labelRegexes();
      const cleanedQ = cutBoundaries(stripLeadingLabel(combinedTurnText, re)).trim() || combinedTurnText;
      return {
        text: cleanedQ,
        el: anchorEl,
        anchor: anchorEl,
        hasAsideHint: hasAsideHint,
        hasTextContent: true,
        source: 'loose',
        score: 100,
        strength: 'strong',
        hasHint: true
      };
    }

    return textScan;
  }
  // Chẩn đoán: vài dòng cuối của khung chat, ghi vào nhật ký khi đợi quá 30 giây mà chưa thấy câu hỏi mới (không ghi lặp cùng nội dung).
  function scanDiagnostics(sinceTs, now) {
    const a = state.afk;
    if (!a || !sinceTs || now - sinceTs < 30000 || now - a.diagTs < 60000) return;
    let info = '';
    try {
      const sc = looseScope();
      // Dòng cuối là tin nhắn của học sinh hoặc chữ "Đang phân tích...": chatbot chưa nói gì mới, không có gì để chẩn đoán.
      const lastT = sc.nodes.length ? sc.nodes[sc.nodes.length - 1].t : '';
      const rr = studentReplyRegex(), br = busyMarkerRegex();
      if (!lastT || rr.test(lastT) || (br && lastT.length <= 60 && br.test(lastT))) return;
      info = (sc.panel ? 'khung chat dò được' : 'chưa dò ra khung chat (dùng nửa phải màn hình)') + '; ' + sc.nodes.length + ' dòng chữ; cuối: ' +
        sc.nodes.slice(-6).map(function (x) { return '"' + truncate(x.t, 70) + '"'; }).join(' | ');
    } catch (_) { return; }
    if (info === a.diagKey) return;
    a.diagKey = info; a.diagTs = now;
    log('Đã đợi ' + Math.round((now - sinceTs) / 1000) + ' giây mà chưa có câu hỏi mới. ' + info +
      '. Nếu trong đó có câu hỏi mà script không nhận, hãy gửi dòng này cho người phát triển.', 'warn');
  }

  // ---- Ô đáp án -------------------------------------------------------------
  // Tìm nhãn "Trả lời/Answer" gắn với ô nhập: thuộc tính (aria-label, placeholder, <label for>) rồi
  // các phần tử anh em đứng trước (leo tối đa 4 cấp, mỗi cấp xem 3 anh em).
  function answerLabelNearby(el) {
    const cues = [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('title')];
    if (el.labels) Array.prototype.forEach.call(el.labels, function (l) { cues.push(l.textContent); });
    const by = el.getAttribute('aria-labelledby');
    if (by) by.split(/\s+/).forEach(function (id) { const t = el.ownerDocument.getElementById(id); if (t) cues.push(t.textContent); });
    if (cues.some(function (c) { return c && ANSWER_ATTR_RE.test(nfc(c).trim()); })) return 'attr';
    let node = el;
    for (let up = 0; up < 4 && node && node !== el.ownerDocument.body; up++, node = node.parentElement) {
      let sib = node.previousElementSibling;
      for (let k = 0; k < 3 && sib; k++, sib = sib.previousElementSibling) {
        const t = sib.textContent;
        if (t && t.length <= 60 && ANSWER_LABEL_ONLY_RE.test(nfc(t).trim())) return 'sibling';
      }
    }
    return '';
  }
  // ===========================================================================
  // §8  TÌM Ô CHAT (nơi điền câu trả lời), KHUNG CHAT, NÚT GỬI
  // ===========================================================================
  function isRightSide(r) { return (r.left + r.width / 2) > window.innerWidth * 0.55; }

  // Chấm điểm ô nhập AI: placeholder gợi ý AI, nằm bên phải/dưới màn hình, rộng; phạt ô giống ô đáp án hoặc ô tìm kiếm.
  function scoreAIInput(el) {
    const kind = classifyEditable(el);
    const r = rectOf(el);
    const cue = nfc((el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('name') || ''));
    let score = 0;
    if (AI_CUE_RE.test(cue)) score += 20;
    if (isRightSide(r)) score += 20;
    if (r.top > window.innerHeight * 0.7) score += 15;
    else if (r.top > window.innerHeight * 0.5) score += 10;
    if (r.width >= 280) score += 15;
    else if (r.width >= 200) score += 10;
    else if (r.width < 80) score -= 30;
    score += kind === 'textarea' ? 6 : kind === 'input' ? 3 : 1;   // textarea > input > contenteditable > role=textbox
    if (ANSWER_ATTR_RE.test(nfc(el.getAttribute('placeholder') || '').trim()) || answerLabelNearby(el) === 'sibling') score -= 25;
    if ((el.getAttribute('type') || '').toLowerCase() === 'search' || SEARCH_CUE_RE.test(cue)) score -= 40;
    if (el.closest('nav, header, [role="search"], [role="navigation"]')) score -= 40;
    return score;
  }
  function findAIInput(opts) {
    const quiet = !!(opts && opts.quiet);
    const s = state.settings;
    const dbg = function (m) { if (!quiet) dlog(m); };
    if (s.aiInputSelector) {
      const m = resolveManual(s.aiInputSelector, 'Chat input');
      if (m.error) return { el: null, error: m.error };
      const el = asEditable(m.el);
      if (!el) return { el: null, error: 'Chat input: phần tử theo selector không phải ô nhập liệu.' };
      const why = unusableReason(el);
      if (why) return { el: null, error: 'Chat input: ' + why };
      dbg('Ô chat qua selector: ' + describeEl(el));
      return { el: el, source: 'selector' };
    }
    const direct = document.querySelector('#chat-popup textarea.w-md-editor-text-input, .w-chat-input textarea, textarea.w-md-editor-text-input');
    if (direct && isVisible(direct) && !unusableReason(direct)) {
      state.aiPanelEl = document.querySelector('#chat-popup, .chat-window') || findAIPanel(direct);
      dbg('Ô chat trực tiếp: ' + describeEl(direct) + (state.aiPanelEl ? ' | khung chat: ' + describeEl(state.aiPanelEl) : ''));
      return { el: direct, source: 'heuristic', score: 100 };
    }
    const scored = collectEditables().filter(function (el) { return !unusableReason(el); })
      .map(function (el) { return { el: el, score: scoreAIInput(el) }; });
    scored.sort(function (a, b) { return b.score - a.score; });
    if (!quiet) logTop('Ứng viên ô chat', scored);
    // Ngưỡng 28: một ô đáp án rộng bên trái không đủ điểm; ô chat bên phải hoặc có placeholder AI thì đủ.
    if (!scored.length || scored[0].score < 28) return { el: null, error: 'Không tìm thấy ô chat của chatbot' + frameHint() };
    state.aiPanelEl = findAIPanel(scored[0].el);
    dbg('Ô chat: ' + describeEl(scored[0].el) + (state.aiPanelEl ? ' | khung chat: ' + describeEl(state.aiPanelEl) : ''));
    return { el: scored[0].el, source: 'heuristic', score: scored[0].score };
  }

  // Khung AI: ưu tiên #chat-popup / .chat-window; nếu không có thì leo từ ô nhập lên tổ tiên chứa danh sách tin nhắn
  // mà vẫn tách biệt với phần điều hướng/cột trái (nới ngưỡng chiều rộng lên 85% để không cắt hụt khi người dùng phóng to khung chat).
  function findAIPanel(inputEl) {
    const directPanel = (inputEl && inputEl.closest && inputEl.closest('#chat-popup, .chat-window')) ||
      document.querySelector('#chat-popup, .chat-window');
    if (directPanel && !isOwnUI(directPanel) && isVisible(directPanel)) return directPanel;

    const vw = window.innerWidth;
    if (inputEl && inputEl.isConnected) {
      let best = null;
      let bestHasMessages = false;
      let node = inputEl.parentElement;
      const body = inputEl.ownerDocument.body;
      while (node && node !== body && node !== inputEl.ownerDocument.documentElement) {
        if (node.querySelector('nav, [role="navigation"]')) break;
        const r = rectOf(node);
        const hasMsg = !!(node.querySelector('.chat-messages, .assistant-row, .message-assistant'));
        if (r.width > vw * 0.85 && best) break;
        if (r.width <= vw * 0.85 && r.height >= 150) {
          if (!best || hasMsg || !bestHasMessages) {
            best = node;
            if (hasMsg) bestHasMessages = true;
          }
        }
        node = node.parentElement;
      }
      if (best) return best;
    }
    const cands = queryAll('aside, [role="complementary"], [role="dialog"], [class*="chat" i], [class*="assistant" i], [class*="copilot" i], [class*="drawer" i], [class*="tutor" i]')
      .filter(function (el) { return !isOwnUI(el) && isVisible(el); }).slice(0, 80);
    let best = null, bestScore = 29;
    cands.forEach(function (el) {
      const r = rectOf(el);
      let score = 0;
      if (isRightSide(r)) score += 25;
      if (r.width >= 240 && r.width <= vw * 0.5) score += 10;
      if (r.height >= 250) score += 10;
      if (el.querySelector(EDITABLE_SELECTOR)) score += 20;
      if (AI_CUE_RE.test(nfc((el.className && el.className.baseVal === undefined ? el.className : '') + ' ' + (el.getAttribute('aria-label') || '')))) score += 10;
      if (r.width * r.height > window.innerWidth * window.innerHeight * 0.6) score -= 30;
      if (score > bestScore) { best = el; bestScore = score; }
    });
    return best;
  }

  // ---- Nút gửi của AI -------------------------------------------------------
  function controlLabel(el) {
    const raw = el.getAttribute('aria-label') || el.getAttribute('title') || (el.tagName === 'INPUT' ? el.value : '') || el.textContent || '';
    return collapseWs(nfc(raw));
  }
  // Lớp chặn an toàn: nút có nhãn nộp bài/kết thúc/tiếp theo... bị loại hoàn toàn (kể cả khi người dùng đặt selector).
  // Ngoại lệ duy nhất: cụm "Nộp câu trả lời" (nút gửi câu trả lời của khung chat) được gỡ khỏi nhãn trước khi kiểm tra.
  // Mọi nhãn khác (Nộp bài, Hoàn thành, Kết thúc, Tiếp theo...) vẫn bị chặn như cũ.
  function isForbiddenControl(el) {
    const all = [el.getAttribute('aria-label'), el.getAttribute('title'), el.tagName === 'INPUT' ? el.value : '', el.textContent].join(' ');
    return FORBIDDEN_CLICK_RE.test(collapseWs(nfc(all)).replace(SUBMIT_ANSWER_PHRASE_RE, ' '));
  }
  // Số cấp tổ tiên (tính từ ô nhập) đầu tiên chứa cả nút, với điều kiện tổ tiên đó còn "nhỏ" (không phải cả trang).
  function sharedAncestorDepth(inputEl, btn) {
    let node = inputEl.parentElement;
    for (let d = 1; d <= 5 && node && node !== node.ownerDocument.body; d++, node = node.parentElement) {
      if (node.contains(btn)) return rectOf(node).width <= window.innerWidth * 0.7 ? d : 0;
    }
    return 0;
  }
  function findAISendButton(inputEl) {
    const s = state.settings;
    if (s.aiSendSelector) {
      const m = resolveManual(s.aiSendSelector, 'Send button');
      if (m.error) return { el: null, error: m.error };
      if (isForbiddenControl(m.el)) return { el: null, error: 'Send button: nút này giống nút nộp bài/tiếp theo nên bị từ chối vì an toàn.' };
      dlog('Nút gửi qua selector: ' + describeEl(m.el));
      return { el: m.el, source: 'selector' };
    }
    if (!inputEl || !inputEl.isConnected) return { el: null, error: 'Mất ô chat trước khi tìm nút gửi.' };
    const ir = rectOf(inputEl);
    const scored = [];
    queryAll('button, [role="button"], input[type="submit"], input[type="button"]').forEach(function (el) {
      if (isOwnUI(el) || !isVisible(el) || isForbiddenControl(el)) return;
      const r = rectOf(el);
      const dx = Math.max(0, r.left - ir.right, ir.left - r.right);
      const dy = Math.max(0, r.top - ir.bottom, ir.top - r.bottom);
      const dist = Math.hypot(dx, dy);
      const shared = sharedAncestorDepth(inputEl, el);
      if (dist > 260 && !shared) return;                                      // quá xa ô AI: không phải nút gửi của AI
      const form = el.closest('form');
      if (form && !form.contains(inputEl)) return;                            // thuộc form khác (form bài học): không đụng tới
      const label = controlLabel(el).replace(/^[^\p{L}\p{N}]+/u, '');
      if (INTENT_LABEL_RE.test(label)) return;                                // [v0.0.5] mục menu tác vụ (Hỏi kiến thức, Gợi ý...) không phải nút gửi
      const labelMatch = label.length <= 24 && SEND_LABEL_RE.test(label);
      const iconOnly = !label && !!el.querySelector('svg, img, i');
      if (!labelMatch && !(iconOnly && dist <= 120 && r.left >= ir.left)) return;
      let score = labelMatch ? 30 : 18;
      score += dist <= 100 ? 25 : dist <= 250 ? 10 : 0;
      if (shared) score += 15;
      if (r.left >= ir.right - 40) score += 5;
      if (isRightSide(r)) score += 5;
      if ((el.getAttribute('type') || '').toLowerCase() === 'submit') score += 3;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') score -= 5;
      scored.push({ el: el, score: score, label: label });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    if (state.settings.debug) scored.slice(0, 3).forEach(function (c, i) { dlog('Ứng viên nút gửi #' + (i + 1) + ' điểm=' + Math.round(c.score) + ' nhãn="' + truncate(c.label, 20) + '" ' + describeEl(c.el)); });
    if (!scored.length || scored[0].score < 40) return { el: null, error: 'Không tìm thấy nút gửi của khung chat' + frameHint() };
    return { el: scored[0].el, source: 'heuristic', score: scored[0].score };
  }


  // Nút gửi câu trả lời của khung chat. Thứ tự: selector do bạn đặt (findAISendButton lo) ->
  // nút có nhãn "Nộp câu trả lời" nằm trong khung chat -> nút gửi dò tự động (nhãn Gửi/Send sát ô chat).
  // Mọi ứng viên đều đi qua isForbiddenControl nên không bao giờ bấm nhầm Nộp bài/Hoàn thành/Tiếp theo.
  // [v0.0.5] Xác định phần tử thật sự bấm được từ phần tử mang nhãn: (1) nhãn nằm TRONG một nút -> nút đó; (2) phần tử là khung bao
  // chứa đúng một nút -> nút đó; (3) leo tối đa 3 cấp: cấp nào chứa ĐÚNG MỘT nút thì lấy nút đó (nhãn nằm cạnh nút, vd. mục menu tròn);
  // cấp nào chứa nhiều nút thì dừng (không đoán). Không có nút rõ ràng thì mới bấm chính phần tử có nhãn.
  function resolveSubmitClickable(el) {
    const BTN = 'button, [role="button"], [role="menuitem"], a';
    let clickable = el.closest(BTN);
    if (!clickable) { const inner = el.querySelectorAll(BTN); if (inner.length === 1) clickable = inner[0]; }
    if (!clickable) {
      let up = el.parentElement;
      for (let d = 0; d < 3 && up && up !== el.ownerDocument.body && !clickable; d++, up = up.parentElement) {
        const sibs = up.querySelectorAll(BTN);
        if (sibs.length === 1) clickable = sibs[0];
        else if (sibs.length > 1) break;
      }
    }
    return clickable || el;
  }
  // Nút gửi câu trả lời của khung chat. Thứ tự: selector do bạn đặt (findAISendButton lo) ->
  // phần tử có nhãn "Nộp câu trả lời" trong khung chat -> (v0.0.5) cùng nhãn ở NGOÀI khung chat nhưng sát ô chat (menu dựng ở body) ->
  // nút gửi dò tự động (nhãn Gửi/Send sát ô chat). Mọi ứng viên đều qua isForbiddenControl nên không bao giờ bấm nhầm Nộp bài/Hoàn thành/Tiếp theo.
  function findSubmitControl(inputEl) {
    if (state.settings.aiSendSelector) return findAISendButton(inputEl);
    if (!inputEl || !inputEl.isConnected) return { el: null, error: 'Mất ô chat trước khi tìm nút gửi.' };
    const panel = findAIPanel(inputEl) || inputEl.ownerDocument.body;
    const els = panel.querySelectorAll('button, [role="button"], [role="menuitem"], a, span, div, label, p');
    for (let i = 0; i < els.length && i < 1500; i++) {
      const el = els[i];
      if (isOwnUI(el) || el.childElementCount > 3) continue;              // bỏ khung bao lớn (textContent đắt và sai đối tượng)
      const raw = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
      if (raw.length > 40 || !SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(raw)))) continue;
      if (!isVisible(el)) continue;
      const clickable = resolveSubmitClickable(el);
      if (isOwnUI(clickable) || isForbiddenControl(clickable)) continue;
      dlog('Nút "Nộp câu trả lời": ' + describeEl(clickable));
      return { el: clickable, source: 'nhãn Nộp câu trả lời' };
    }
    const out = findSubmitLabelOutside(inputEl, panel);
    if (out) return out;
    return findAISendButton(inputEl);
  }
  // [v0.0.5] Menu tác vụ có thể được dựng ở cuối <body> (portal), nằm ngoài khung chat. Chỉ nhận phần tử hiển thị, nhãn đúng
  // "Nộp câu trả lời", và nằm sát ô chat (<= 400px) để không bấm nhầm chữ cùng tên ở nơi khác.
  function findSubmitLabelOutside(inputEl, panel) {
    try {
      const ir = rectOf(inputEl);
      const doc = inputEl.ownerDocument;
      const holders = [];
      const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      let n = 0;
      while (w.nextNode() && n++ < MAX_TEXT_NODES) {
        const d = w.currentNode.data;
        if (d && d.length >= 8 && d.length <= 40 && SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(d))) && w.currentNode.parentElement) holders.push(w.currentNode.parentElement);
      }
      doc.querySelectorAll('[aria-label], [title]').forEach(function (el) {
        const raw = el.getAttribute('aria-label') || el.getAttribute('title') || '';
        if (raw.length <= 40 && SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(raw)))) holders.push(el);
      });
      for (let i = holders.length - 1; i >= 0; i--) {            // từ cuối trang lên: menu dựng sau cùng
        const el = holders[i];
        if (isOwnUI(el) || (panel && panel !== doc.body && panel.contains(el)) || !isVisible(el)) continue;
        const clickable = resolveSubmitClickable(el);
        if (isOwnUI(clickable) || isForbiddenControl(clickable) || !isVisible(clickable)) continue;
        const r = rectOf(clickable);
        const dx = Math.max(0, r.left - ir.right, ir.left - r.right), dy = Math.max(0, r.top - ir.bottom, ir.top - r.bottom);
        if (Math.hypot(dx, dy) > 400) continue;
        dlog('Nút "Nộp câu trả lời" (ngoài khung chat): ' + describeEl(clickable));
        return { el: clickable, source: 'nhãn Nộp câu trả lời (ngoài khung chat)' };
      }
    } catch (e) { dlog('Dò nhãn Nộp câu trả lời ngoài khung chat lỗi: ' + ((e && e.message) || e)); }
    return null;
  }
  // [v0.0.5] Menu tác vụ đang mở? (thấy chữ Yêu cầu khác / Hỏi kiến thức / Gợi ý / Giải thích kỹ / Nói dễ hiểu sát ô chat)
  function radialMenuOpen(inputEl) {
    try {
      const ir = rectOf(inputEl);
      const doc = inputEl.ownerDocument;
      const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      let n = 0, hits = 0;
      while (w.nextNode() && n++ < MAX_TEXT_NODES) {
        const d = w.currentNode.data;
        if (!d || d.length < 5 || d.length > 30 || !INTENT_EXACT_RE.test(collapseWs(nfc(d)))) continue;
        const p = w.currentNode.parentElement;
        if (!p || isOwnUI(p) || !isVisible(p)) continue;
        const r = rectOf(p);
        const dx = Math.max(0, r.left - ir.right, ir.left - r.right), dy = Math.max(0, r.top - ir.bottom, ir.top - r.bottom);
        if (Math.hypot(dx, dy) <= 400 && ++hits >= 2) return true;
      }
    } catch (_) { /* coi như đóng */ }
    return false;
  }
  // [v0.0.5] Nút tròn (icon, không chữ) nằm góc dưới-phải ô chat: nút mở menu tác vụ. Không bao giờ trả về nút có nhãn mục menu
  // hoặc nhãn nộp bài/tiếp theo. Trả về { el, expanded } hoặc { el: null }.
  function findMenuTrigger(inputEl) {
    const panel = findAIPanel(inputEl) || inputEl.ownerDocument.body;
    const ir = rectOf(inputEl);
    const list = panel.querySelectorAll('button, [role="button"], [aria-haspopup], [aria-expanded], [tabindex], div, span');
    let best = null;
    for (let i = 0; i < list.length && i < 1500; i++) {
      const el = list[i];
      if (isOwnUI(el) || el === inputEl || el.contains(inputEl) || !isVisible(el) || isForbiddenControl(el)) continue;
      if (el.matches(EDITABLE_SELECTOR) || el.querySelector(EDITABLE_SELECTOR)) continue;
      const r = rectOf(el);
      if (r.width < 24 || r.height < 24 || r.width > 80 || r.height > 80) continue;
      const ratio = r.width / r.height;
      if (ratio < 0.75 || ratio > 1.33) continue;
      if (collapseWs(nfc(el.textContent || '')).length > 2) continue;       // nút có chữ (Text/Math, nhãn mục menu...) không phải nút tròn
      const lab = controlLabel(el);
      if (INTENT_LABEL_RE.test(lab) || SUBMIT_ANSWER_ONLY_RE.test(lab)) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < ir.left + ir.width * 0.55 || cy < ir.top + ir.height * 0.45) continue;      // chỉ góc dưới-phải của ô chat
      const dx = Math.max(0, r.left - ir.right, ir.left - r.right), dy = Math.max(0, r.top - ir.bottom, ir.top - r.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist > 160) continue;
      let score = 0;
      if (el.matches('button, [role="button"]')) score += 10;
      if (el.hasAttribute('aria-haspopup') || el.hasAttribute('aria-expanded')) score += 25;
      if (/fab|speed|dial|send|submit|action/i.test(String(el.className && el.className.baseVal === undefined ? el.className : ''))) score += 10;
      if (el.querySelector('svg, img, i')) score += 5;
      try { if (styleOf(el).cursor === 'pointer') score += 5; } catch (_) { /* bỏ qua */ }
      score -= Math.hypot(ir.right - (r.left + r.width), ir.bottom - (r.top + r.height)) / 25;
      if (!best || score > best.score) best = { el: el, score: score };
    }
    if (!best || best.score < 5) return { el: null };
    return { el: best.el, expanded: best.el.getAttribute('aria-expanded') === 'true' };
  }
  function hoverEl(el) {
    ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove'].forEach(function (type) {
      try {
        const bubbles = type !== 'mouseenter' && type !== 'pointerenter';
        const Ev = (type.indexOf('pointer') === 0 && typeof PointerEvent === 'function') ? PointerEvent : MouseEvent;
        el.dispatchEvent(new Ev(type, { bubbles: bubbles, cancelable: true, view: window }));
      } catch (_) { /* bỏ qua */ }
    });
  }
  // [v0.0.5] Mục "Nộp câu trả lời" nằm trong menu tác vụ hình tròn, bị ẩn tới khi menu mở: rê chuột vào nút tròn, nếu chưa mở thì bấm nút đó một lần.
  // Chờ mục "Nộp câu trả lời" hiện ra rồi trả về { el, source }. Nếu bấm nút tròn mà tin nhắn đi luôn (ô chat trống) -> { sent: true }.
  async function openSubmitMenu(inputEl) {
    const before = normalizeText(getFieldValue(inputEl));
    const trig = findMenuTrigger(inputEl);
    if (!trig.el) return { el: null, error: 'Không thấy nút tròn mở menu tác vụ cạnh ô chat' };
    // [v0.0.6] Nút tròn đang quay / bị khoá = chatbot đang xử lý: không rê chuột, không bấm (bấm lúc này vô ích và có thể là nút Dừng).
    if (state.settings.waitWhenBusy && (isDisabledEl(trig.el) || looksBusyButton(trig.el))) return { el: null, error: 'nút tròn đang quay hoặc bị khoá (chatbot đang xử lý)' };
    const probe = async function (ms) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (!inputEl.isConnected || normalizeText(getFieldValue(inputEl)) !== before) return { sent: true };
        const c = findSubmitControl(inputEl);
        if (c.el && c.source !== 'heuristic') return c;
        await sleep(100);
      }
      return null;
    };
    log('Mở menu tác vụ để bấm "Nộp câu trả lời": ' + describeEl(trig.el));
    if (!trig.expanded) {
      hoverEl(trig.el);
      let r = await probe(900);
      if (r) return r;
    }
    try { trig.el.click(); } catch (e) { return { el: null, error: 'Không bấm được nút mở menu tác vụ: ' + ((e && e.message) || e) }; }
    const r2 = await probe(1800);
    return r2 || { el: null, error: 'Đã bấm nút mở menu nhưng không thấy mục "Nộp câu trả lời"' };
  }
  // Kiểm tra nút bấm an toàn (không phải nút nộp bài, hoàn thành, chuyển câu, hay mục menu gợi ý/giải thích khác).
  function isSafeSubmitEl(el) {
    if (!el || isOwnUI(el)) return false;
    const all = [el.getAttribute('aria-label'), el.getAttribute('title'), el.tagName === 'INPUT' ? el.value : '', el.textContent].join(' ');
    const cleaned = collapseWs(nfc(all)).replace(SUBMIT_ANSWER_PHRASE_RE, ' ');
    return !FORBIDDEN_CLICK_RE.test(cleaned) && !INTENT_LABEL_RE.test(cleaned);
  }
  // Tìm nút "Nộp câu trả lời" / "Submit answer" rõ ràng (kể cả trên khay dock/portal ngoài khung chat).
  function findExplicitSubmitAnswerBtn(inputEl) {
    if (!inputEl || !inputEl.isConnected) return null;
    const ir = rectOf(inputEl);
    const doc = inputEl.ownerDocument;
    const candidates = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n++ < MAX_TEXT_NODES) {
      const d = walker.currentNode.data;
      if (d && d.length >= 6 && d.length <= 40 && SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(d)))) {
        if (walker.currentNode.parentElement) candidates.push(walker.currentNode.parentElement);
      }
    }
    doc.querySelectorAll('button, [role="button"], [role="menuitem"], [aria-label], [title]').forEach(function (el) {
      if (isOwnUI(el)) return;
      const raw = el.getAttribute('aria-label') || el.getAttribute('title') || (el.childElementCount <= 3 ? el.textContent : '') || '';
      if (raw && raw.length <= 45 && SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(raw)))) {
        candidates.push(el);
      }
    });
    for (let i = candidates.length - 1; i >= 0; i--) {
      const holder = candidates[i];
      if (!isVisible(holder)) continue;
      const clickable = resolveSubmitClickable(holder);
      if (!isVisible(clickable) || !isSafeSubmitEl(clickable)) continue;
      const r = rectOf(clickable);
      const dx = Math.max(0, r.left - ir.right, ir.left - r.right);
      const dy = Math.max(0, r.top - ir.bottom, ir.top - r.bottom);
      if (Math.hypot(dx, dy) <= 550) {
        return { el: clickable, labelEl: holder, source: 'nhãn Submit answer / Nộp câu trả lời' };
      }
    }
    const dockBtns = Array.prototype.filter.call(
      doc.querySelectorAll('button, [role="button"], [role="menuitem"]'),
      function (b) {
        if (isOwnUI(b) || !isVisible(b) || b.classList.contains('w-send-btn')) return false;
        const txt = collapseWs(nfc(b.textContent || ''));
        if (/^(?:text|math|\+\s*mới|new|sẵn\s*sàng|feedback|thử\s*lại)$/iu.test(txt)) return false;
        const r = rectOf(b);
        if (r.width < 24 || r.width > 120 || r.height < 24 || r.height > 120) return false;
        return r.left >= ir.right - 20 && r.left <= ir.right + 450 && r.bottom >= ir.top - 40 && r.top <= ir.bottom + 40;
      }
    );
    if (dockBtns.length >= 3) {
      const safeDock = dockBtns.filter(isSafeSubmitEl);
      if (safeDock.length) {
        safeDock.sort(function (a, b) { return rectOf(a).left - rectOf(b).left; });
        return { el: safeDock[0], labelEl: null, source: 'nút Submit answer đầu khay tác vụ' };
      }
    }
    return null;
  }

  // [v0.0.5] Chẩn đoán khi không gửi được: ghi vào Nhật ký các nút quanh ô chat để biết trang dựng nút gửi thế nào (dùng "Chép log" để báo lỗi).
  function logSubmitSurroundings() {
    try {
      const f = findAIInput({ quiet: true });
      if (!f.el) return;
      const doc = f.el.ownerDocument;
      const panel = findAIPanel(f.el) || doc.body;
      const out = [];
      panel.querySelectorAll('button, [role="button"], [role="menuitem"], [aria-haspopup], [aria-expanded]').forEach(function (el) {
        if (out.length >= 8 || isOwnUI(el) || !isVisible(el)) return;
        const lab = controlLabel(el);
        out.push('"' + truncate(lab || '(không nhãn)', 20) + '" ' + describeEl(el) + (el.hasAttribute('aria-expanded') ? ' expanded=' + el.getAttribute('aria-expanded') : ''));
      });
      let total = 0, shown = 0;
      doc.querySelectorAll('[aria-label], [title], button, [role="menuitem"]').forEach(function (el) {
        if (isOwnUI(el)) return;
        const raw = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
        if (raw.length <= 40 && SUBMIT_ANSWER_ONLY_RE.test(collapseWs(nfc(raw)))) { total++; if (isVisible(el)) shown++; }
      });
      log('Chẩn đoán nút gửi: menu tác vụ ' + (radialMenuOpen(f.el) ? 'đang mở' : 'đang đóng') + '; phần tử nhãn "Nộp câu trả lời": ' + total + ' (hiển thị ' + shown + '). Nút gần ô chat: ' + (out.length ? out.join(' | ') : '(không thấy)'), 'warn');
    } catch (_) { /* chẩn đoán không được làm hỏng luồng chính */ }
  }

  // ===========================================================================
  // §10  TRÍCH ĐÁP ÁN (thận trọng: không sửa toán, không đổi dấu thập phân, không làm tròn)
  // ===========================================================================
  // Ưu tiên nhãn rõ ràng ("Đáp án:", "Trả lời:", "Answer:"); nhãn cuối cùng thắng. Nếu không có, chỉ nhận
  // dòng cuối NGẮN trông như đáp án; còn lại giữ nguyên văn bản và bắt người dùng xem lại.
  const LABELED_RE = /^[\s>*#_\-–•]*(?:đáp án(?: cuối cùng)?|trả lời|kết quả(?: cuối cùng)?|final answer|answer)\s*(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(.*)$/iu;
  function stripEmphasis(v) {
    // Chỉ bỏ ký hiệu định dạng markdown ở hai đầu (**, __, `), không đụng nội dung như dấu trừ hay dấu phẩy.
    return v.replace(/^(?:\*\*|__|`)+/, '').replace(/(?:\*\*|__|`)+$/, '').trim();
  }
  function isAnswerLike(s, allowWord) {
    const t = s.trim();
    if (!t || t.length > 40) return false;
    if (/^[-−+]?\s?\d[\d\s.,]*\s?%?$/.test(t)) return true;                                    // số nguyên/thập phân/phần trăm
    if (/^(?:[A-Za-z][.)]?|\d[.)])$/.test(t)) return true;                                      // A, B., 2)
    if (/^[\p{L}\p{N}\s+\-−×÷*/^=().,:%²³√π°₀-₉]+$/u.test(t) && /[\d=+\-−×÷*/^%]/.test(t)) return true;   // biểu thức ngắn
    return !!allowWord && t.length <= 30 && t.split(/\s+/).length <= 4 && /^[\p{L}\s'-]+$/u.test(t);
  }
  function extractAnswer(response, questionText) {
    const text = normalizeText(response);
    if (!text) return { answer: '', source: 'empty', uncertain: true };
    const lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    let hit = -1, value = '';
    for (let i = 0; i < lines.length; i++) {
      const m = LABELED_RE.exec(lines[i]);
      if (m) { hit = i; value = m[1]; }
    }
    if (hit >= 0) {
      if (!value.trim() && lines[hit + 1]) value = lines[hit + 1];         // "Đáp án:" rồi giá trị ở dòng sau
      const answer = stripEmphasis(value);
      if (answer) return { answer: answer, source: 'labeled', uncertain: answer.length > 200 };
    }
    const wantsWord = /(?:một từ|điền từ|từ nào|word|tên (?:của )?)/iu.test(questionText || '');
    if (lines.length === 1 && lines[0].length <= 80) {
      return { answer: stripEmphasis(lines[0]), source: 'short', uncertain: !isAnswerLike(lines[0], wantsWord) };
    }
    const last = lines[lines.length - 1];
    if (isAnswerLike(last, wantsWord)) return { answer: stripEmphasis(last), source: 'last-line', uncertain: true };
    return { answer: text, source: 'fallback', uncertain: true };          // giữ nguyên, không bịa giá trị
  }
  const SOURCE_LABELS = {
    labeled: 'có nhãn rõ ràng (Đáp án/Answer)', short: 'phản hồi ngắn', 'last-line': 'heuristic: dòng cuối',
    fallback: 'khối văn bản lớn, không rõ đáp án', empty: 'trống'
  };

  // ===========================================================================
  // §11  GHI VÀO Ô NHẬP & MÔ PHỎNG SỰ KIỆN (tương thích React/Vue/Angular)
  // ===========================================================================
  // React theo dõi giá trị ô nhập bằng thuộc tính riêng trên phần tử; gán el.value = x trực tiếp bị React
  // coi là "không đổi". Cách đúng: gọi setter GỐC của prototype (HTMLInputElement/HTMLTextAreaElement)
  // rồi phát sự kiện input. Ta lấy setter bằng cách đi ngược chuỗi prototype của chính phần tử, nên không
  // phụ thuộc hàm tạo toàn cục (an toàn với sandbox của Tampermonkey/Firefox). Không đụng nội bộ framework.
  function nativeValueSetter(el) {
    let proto = Object.getPrototypeOf(el);
    while (proto) {
      const d = Object.getOwnPropertyDescriptor(proto, 'value');
      if (d && d.set) return d.set;
      proto = Object.getPrototypeOf(proto);
    }
    return null;
  }
  // input rồi change, cả hai bubbles=true. InputEvent nếu có (mang inputType), rơi về Event thường.
  function fireInputEvents(el, text, skipInput) {
    if (!skipInput) {
      let ev;
      try { ev = new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text }); }
      catch (_) { ev = new Event('input', { bubbles: true }); }
      el.dispatchEvent(ev);
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // contenteditable: ưu tiên execCommand('insertText') vì các trình soạn thảo (Slate/Lexical/ProseMirror) chỉ
  // cập nhật trạng thái nội bộ khi nhận sự kiện nhập thật; execCommand tự phát beforeinput/input.
  // Không được thì gán textContent (đủ cho contenteditable thuần).
  function setEditableText(el, text) {
    try {
      el.focus();
      const doc = el.ownerDocument;
      const sel = doc.defaultView.getSelection();
      const range = doc.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      if (doc.execCommand('insertText', false, text) && normalizeText(getFieldValue(el)) === normalizeText(text)) return 'exec';
    } catch (_) { /* rơi xuống textContent */ }
    el.textContent = text;
    return 'textContent';
  }
  // Ghi text vào ô nhập và kiểm tra lại. Trả về true nếu giá trị thực sự đã đổi.
  function setFieldValue(el, text) {
    try {
      const kind = el && el.isConnected ? classifyEditable(el) : null;
      if (!kind) return false;
      try { el.focus(); } catch (_) { /* vẫn thử ghi */ }
      if (kind === 'textarea' || kind === 'input') {
        const setter = nativeValueSetter(el);
        if (setter) setter.call(el, text); else el.value = text;
        fireInputEvents(el, text, false);
        // input[type=number] tự xoá giá trị không phải số -> kiểm tra để biết có ghi được không.
        return getFieldValue(el) === text;
      }
      const how = setEditableText(el, text);
      fireInputEvents(el, text, how === 'exec');
      return normalizeText(getFieldValue(el)) === normalizeText(text);
    } catch (e) { logError('Ghi vào ô nhập', e); return false; }
  }
  // Mô phỏng phím Enter trong ô chat để gửi tin nhắn. Chỉ dùng cho ô chat của chatbot, không bao giờ cho ô khác.
  // types cho phép gửi từng đợt (keydown trước, keypress/keyup sau) để tránh gửi trùng khi trang đã xử lý ở keydown.
  function dispatchEnter(el, types) {
    try { el.focus(); } catch (_) { /* tiếp tục */ }
    (types || ['keydown', 'keypress', 'keyup']).forEach(function (type) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    });
  }
  function dispatchEnterCombo(el, mod) {
    try { el.focus(); } catch (_) {}
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      el.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
        ctrlKey: !!(mod && mod.ctrl), metaKey: !!(mod && mod.meta), shiftKey: !!(mod && mod.shift),
        bubbles: true, cancelable: true
      }));
    });
  }

  // ===========================================================================
  // §12  CLIPBOARD (luôn do thao tác nhìn thấy của người dùng khởi tạo)
  // ===========================================================================
  async function copyText(text) {
    if (!text) return false;
    try {
      if (typeof GM_setClipboard === 'function') { GM_setClipboard(text, 'text'); return true; }
      dlog('GM_setClipboard không khả dụng, dùng Clipboard API của trình duyệt.');
    } catch (e) { dlog('GM_setClipboard lỗi: ' + e.message); }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { dlog('navigator.clipboard lỗi: ' + e.message); }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { dlog('execCommand(copy) lỗi: ' + e.message); }
    return false;
  }
  const COPY_FAIL = 'Không thể sao chép tự động. Hãy bôi đen văn bản trong ô xem trước rồi nhấn Ctrl+C.';

  // ===========================================================================
  // §12b  GEMINI API (gọi thẳng; tự thử lại khi quá tải 503/429)
  // ===========================================================================
  // Key lưu riêng bằng GM_setValue (KHÔNG nằm trong state.settings) nên không lọt vào log hay cài đặt.
  // Chỉ gọi tới generativelanguage.googleapis.com, khi bạn bấm "Kiểm tra key" hoặc khi AFK đang chạy.
  const GEMINI_KEY_STORE = 'ndgEdunextScanner.geminiKey.v1';
  const GEMINI_KEY_LEGACY = 'pelicanAiBridge.geminiKey.v1';   // bản cũ (Pelican AI Bridge): vẫn đọc được nếu script được sửa tại chỗ
  const GEMINI_KEYRING_STORE = 'ndgEdunextScanner.geminiKeyring.v1';
  const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/';
  const GEMINI_KEY_COOLDOWN_MS = 15 * 60 * 1000;
  const GEMINI_RPM_COOLDOWN_MS = 30 * 1000;
  const geminiKeyCooldowns = new Map();
  let geminiKeyCursor = 0;

  function getGeminiKeys() {
    let records = [];
    try {
      if (typeof GM_getValue !== 'function') return records;
      const raw = GM_getValue(GEMINI_KEYRING_STORE, '');
      const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
      if (Array.isArray(parsed)) records = parsed;
      const seen = new Set();
      records = records.map(function (x) {
        const key = String(x && (x.key || x.value) || '').trim();
        if (!key || /\s/.test(key) || key.length < 20) return null;
        const id = hashText(key);
        if (seen.has(id)) return null;
        seen.add(id);
        return { id: id, key: key, on: !x || x.on !== false };
      }).filter(Boolean).slice(0, 12);
      if (!records.length) {
        const old = String(GM_getValue(GEMINI_KEY_STORE, '') || GM_getValue(GEMINI_KEY_LEGACY, '') || '').trim();
        if (old) {
          records = [{ id: hashText(old), key: old, on: true }];
          GM_setValue(GEMINI_KEYRING_STORE, JSON.stringify(records));
        }
      }
    } catch (_) { return []; }
    return records;
  }
  function saveGeminiKeys(records) {
    if (typeof GM_setValue !== 'function') throw new Error('GM_setValue không khả dụng');
    const clean = records.slice(0, 12);
    GM_setValue(GEMINI_KEYRING_STORE, JSON.stringify(clean));
    GM_setValue(GEMINI_KEY_STORE, clean.length ? clean[0].key : '');
    GM_setValue(GEMINI_KEY_LEGACY, '');
  }
  function getGeminiKey() {
    const keys = getGeminiKeys().filter(function (x) { return x.on; });
    return keys.length ? keys[geminiKeyCursor++ % keys.length].key : '';
  }
  function geminiKeyStatus(rec) {
    const until = geminiKeyCooldowns.get(rec.id) || 0;
    return until > Date.now() ? 'tạm nghỉ ' + Math.ceil((until - Date.now()) / 1000) + 's' : 'sẵn sàng';
  }
  function addGeminiKeyValue(value) {
    const key = String(value || '').trim();
    if (!key || /\s/.test(key) || key.length < 20 || key.length > 400) throw new Error('Key không hợp lệ: cần ít nhất 20 ký tự, không có khoảng trắng.');
    const keys = getGeminiKeys();
    const id = hashText(key);
    if (keys.some(function (x) { return x.id === id; })) throw new Error('Key này đã có trong danh sách.');
    if (keys.length >= 12) throw new Error('Đã đạt giới hạn 12 key.');
    keys.push({ id: id, key: key, on: true });
    saveGeminiKeys(keys);
    return { id: id, key: key, on: true };
  }
  function maskKey(k) { return k.length > 10 ? k.slice(0, 4) + '…' + k.slice(-4) : (k ? '••••' : ''); }
  function geminiModel() {
    const m = String(state.settings.geminiModel || '').trim().replace(/^models\//, '');
    return /^[A-Za-z0-9._-]{3,80}$/.test(m) ? m : DEFAULTS.geminiModel;
  }
  function geminiFallback() {
    const m = String(state.settings.geminiFallbackModel || '').trim().replace(/^models\//, '');
    return /^[A-Za-z0-9._-]{3,80}$/.test(m) ? m : '';
  }

  // Một yêu cầu HTTP qua GM_xmlhttpRequest (không bị CORS/CSP của trang chặn).
  // Nếu truyền token: tự huỷ khi state.waitToken đổi (Dừng chờ AI, câu hỏi mới, Dừng theo dõi...).
  function geminiRequest(method, path, key, body, token) {
    return new Promise(function (resolve, reject) {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest không khả dụng: kiểm tra @grant GM_xmlhttpRequest và @connect trong header.'));
        return;
      }
      let req = null, watcher = null, done = false;
      const end = function (fn, val) { if (done) return; done = true; clearInterval(watcher); fn(val); };
      const cancelled = function () { const e = new Error('đã huỷ'); e.cancelled = true; return e; };
      const details = {
        method: method,
        url: GEMINI_BASE + path,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },   // key ở header, không nằm trong URL
        timeout: state.settings.geminiTimeoutSec * 1000,
        onload: function (res) {
          let json = null;
          try { json = JSON.parse(res.responseText); } catch (_) { /* không phải JSON */ }
          end(resolve, { status: res.status, json: json, raw: res.responseText || '' });
        },
        onerror: function () { end(reject, new Error('Lỗi mạng khi gọi Gemini (kiểm tra kết nối, hoặc Tampermonkey đã chặn @connect?).')); },
        ontimeout: function () { end(reject, new Error('Gemini không trả lời trong ' + state.settings.geminiTimeoutSec + ' giây.')); },
        onabort: function () { end(reject, cancelled()); }
      };
      if (body) details.data = JSON.stringify(body);
      try { req = GM_xmlhttpRequest(details); } catch (e) { end(reject, e); return; }
      watcher = setInterval(function () {
        if (token !== undefined && token !== state.waitToken) {
          try { req.abort(); } catch (_) { /* bỏ qua */ }
          end(reject, cancelled());
        }
      }, 300);
    });
  }

  function geminiHttpError(status, json, raw, model) {
    const apiMsg = (json && json.error && json.error.message) || '';
    if (status === 400 && /api key/i.test(apiMsg)) return 'API key không hợp lệ (400).';
    if (status === 401 || status === 403) return 'Key bị từ chối (' + status + '): ' + truncate(apiMsg, 160);
    if (status === 404) return 'Không tìm thấy model "' + (model || geminiModel()) + '" (404). Bấm "Kiểm tra key" để xem tên model khả dụng.';
    if (status === 429) return 'Hết hạn mức hoặc gửi quá nhanh (429). Đợi một lúc rồi thử lại.';
    if (status === 503) return 'Gemini đang quá tải (503): ' + truncate(apiMsg, 120);
    return 'Gemini báo lỗi ' + status + ': ' + truncate(apiMsg || raw, 200);
  }
  function parseGeminiText(data) {
    if (data && data.promptFeedback && data.promptFeedback.blockReason) {
      throw new Error('Gemini chặn prompt này (' + data.promptFeedback.blockReason + ').');
    }
    const cand = data && data.candidates && data.candidates[0];
    const parts = cand && cand.content && cand.content.parts;
    const text = Array.isArray(parts)
      ? parts.filter(function (p) { return p && typeof p.text === 'string' && !p.thought; }).map(function (p) { return p.text; }).join('')
      : '';
    if (!text.trim()) throw new Error('Gemini không trả về nội dung' + (cand && cand.finishReason ? ' (finishReason: ' + cand.finishReason + ')' : '') + '.');
    return text;
  }
  // [v0.0.3 / v2.x] search = true: bật Google Search grounding; ảnh Canvas hiện tại được đính kèm qua state.canvasData.
  async function callGemini(prompt, key, token, model, search) {
    const prevTimeout = state.settings.geminiTimeoutSec;
    if (prevTimeout > 25) state.settings.geminiTimeoutSec = 25;
    try {
      const m = model || geminiModel();
      const parts = [{ text: prompt }];
      const imageData = state.canvasData;
      if (imageData) {
        const match = imageData.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,(.+)$/);
        if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
      }
      const body = { contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.2 } };
      if (search) body.tools = [{ google_search: {} }];
      const res = await geminiRequest('POST', 'models/' + encodeURIComponent(m) + ':generateContent', key, body, token);
      if (res.status < 200 || res.status >= 300) {
        const err = new Error(geminiHttpError(res.status, res.json, res.raw, m));
        err.status = res.status;                   // để vòng thử lại biết lỗi nào là tạm thời
        throw err;
      }
      return parseGeminiText(res.json);
    } finally {
      state.settings.geminiTimeoutSec = prevTimeout;
    }
  }
  // Ngủ nhưng thoát sớm khi token đổi (bấm Dừng / câu hỏi mới): tránh vòng chờ "ma" sau khi người dùng đã dừng.
  async function sleepToken(ms, token) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (token !== state.waitToken) return false;
      await sleep(Math.min(250, Math.max(0, end - Date.now())));
    }
    return token === state.waitToken;
  }
  // Gọi Gemini có thử lại. Lỗi tạm thời (429/500/502/503/504, mạng, hết giờ) được thử lại, xen kẽ model chính và
  // model dự phòng; lỗi key (400/401/403) dừng ngay vì thử lại cũng vô ích. Bị huỷ thì ném lỗi có cờ cancelled.
  // [v0.0.3] opts.search: dùng Google Search grounding; nếu Gemini trả 400 (model không hỗ trợ công cụ) thì tự tắt và thử lại.
  const GEMINI_BACKOFF_MS = [2000, 4000, 8000, 15000, 20000, 30000];
  async function callGeminiResilient(prompt, key, token, opts) {
    opts = opts || {};
    const models = [geminiModel()];
    const fb = geminiFallback();
    if (fb && fb !== models[0]) models.push(fb);
    let keys = getGeminiKeys().filter(function (x) { return x.on; });
    if (!keys.length && key) keys = [{ id: hashText(key), key: key, on: true }];
    if (!keys.length) throw new Error('Chưa có Gemini API key đang bật.');
    const pairCount = keys.length * models.length;
    const attempts = Math.max(1, Math.min(24, pairCount * (state.settings.geminiRetries + 1)));
    let search = !!opts.search;
    let lastErr = null;
    const authFailed = new Set();
    const badPairs = new Set();
    let cursor = geminiKeyCursor % pairCount;
    for (let i = 0; i < attempts; i++) {
      if (token !== state.waitToken) { const c = new Error('đã huỷ'); c.cancelled = true; throw c; }
      let slot = null;
      for (let off = 0; off < pairCount; off++) {
        const idx = (cursor + off) % pairCount;
        const ki = idx % keys.length, mi = Math.floor(idx / keys.length);
        const candidate = keys[ki], candidateModel = models[mi];
        if (authFailed.has(candidate.id) || (geminiKeyCooldowns.get(candidate.id) || 0) > Date.now()) continue;
        if (badPairs.has(candidate.id + '|' + candidateModel)) continue;
        slot = { key: candidate, model: candidateModel, idx: idx };
        break;
      }
      if (!slot) {
        const allAuth = keys.every(function (x) { return authFailed.has(x.id) || (geminiKeyCooldowns.get(x.id) || 0) > Date.now(); });
        if (allAuth) lastErr = lastErr || new Error('Mọi key đều bị từ chối hoặc đang tạm nghỉ. Kiểm tra danh sách key trong Gemini API.');
        break;
      }
      cursor = (slot.idx + 1) % pairCount;
      const model = slot.model;
      try {
        const result = await callGemini(prompt, slot.key.key, token, model, search);
        geminiKeyCursor = (keys.findIndex(function (x) { return x.id === slot.key.id; }) + 1) % keys.length;
        log('Gemini dùng key ' + maskKey(slot.key.key) + ' · ' + (opts.step || 'Answer') + ' · model ' + model + '.');
        return result;
      } catch (e) {
        if (e && e.cancelled) throw e;
        lastErr = e;
        const st = e && e.status;
        if (st === 400 && search) {            // có thể do công cụ tra Google không được hỗ trợ: thử lại không dùng nó
          search = false;
          log('Gemini (' + model + ') từ chối công cụ tra Google (400): thử lại không dùng Search.', 'warn');
          i--;
          cursor = slot.idx;
          continue;
        }
        if (st === 401 || st === 403) {
          authFailed.add(slot.key.id);
          geminiKeyCooldowns.set(slot.key.id, Date.now() + GEMINI_KEY_COOLDOWN_MS);
          log('Key ' + maskKey(slot.key.key) + ' bị từ chối (' + st + '); thử key khác.', 'warn');
          if (keys.every(function (x) { return authFailed.has(x.id); })) break;
          continue;
        }
        if (st === 429) {
          geminiKeyCooldowns.set(slot.key.id, Date.now() + GEMINI_RPM_COOLDOWN_MS);
          log('Key ' + maskKey(slot.key.key) + ' gặp 429; tạm nghỉ 30 giây và thử key khác.', 'warn');
          continue;
        }
        if (st === 404) badPairs.add(slot.key.id + '|' + model);
        if (st === 400 || i === attempts - 1) break;
        const wait = GEMINI_BACKOFF_MS[Math.min(i, GEMINI_BACKOFF_MS.length - 1)];
        log('Gemini ' + (opts.step || 'Answer') + ' (' + maskKey(slot.key.key) + ' / ' + model + ') lỗi' + (st ? ' ' + st : '') + ': ' + truncate((e && e.message) || e, 90) + ' - thử lại sau ' + Math.round(wait / 1000) + 's (lần ' + (i + 2) + '/' + attempts + ').', 'warn');
        if (!(await sleepToken(wait, token))) { const c = new Error('đã huỷ'); c.cancelled = true; throw c; }
      }
    }
    throw lastErr || new Error('Gemini không phản hồi.');
  }

  // ---- Quản lý key & giao diện ----------------------------------------------------
  function renderGeminiBox() {
    if (!ui.geminiInfo) return;
    const keys = getGeminiKeys();
    ui.geminiInfo.textContent = keys.length
      ? keys.filter(function (x) { return x.on; }).length + '/' + keys.length + ' key đang bật · model: ' + geminiModel() + (geminiFallback() ? ' (dự phòng: ' + geminiFallback() + ')' : '')
      : 'Chưa có key. Tạo key tại Google AI Studio rồi dán vào ô trên.';
    if (!ui.geminiKeyList) return;
    while (ui.geminiKeyList.firstChild) ui.geminiKeyList.removeChild(ui.geminiKeyList.firstChild);
    keys.forEach(function (rec) {
      const label = h('span', { class: 'pab-meta', text: maskKey(rec.key) + ' · ' + geminiKeyStatus(rec) });
      const toggle = h('input', { type: 'checkbox', checked: rec.on, 'aria-label': 'Bật key ' + maskKey(rec.key), onchange: function (e) {
        const all = getGeminiKeys();
        const target = all.filter(function (x) { return x.id === rec.id; })[0];
        if (target) { target.on = !!e.target.checked; saveGeminiKeys(all); renderGeminiBox(); }
      } });
      const remove = h('button', { type: 'button', class: 'pab-btn pab-small', title: 'Xoá key ' + maskKey(rec.key), onclick: function () { removeGeminiKey(rec.id); } }, 'Xoá');
      ui.geminiKeyList.appendChild(h('div', { class: 'pab-key-row' }, toggle, label, remove));
    });
  }
  function showGeminiBox() {
    if (!MODALS.gem) return;
    renderGeminiBox();
    openModal('gem', ui.geminiKeyInput);
  }
  function saveGeminiKey() {
    const k = ui.geminiKeyInput.value.trim();
    if (!k) { setStatus('Ô key đang trống.'); return; }
    let rec;
    try { rec = addGeminiKeyValue(k); } catch (e) { setStatus(e.message || String(e)); return; }
    ui.geminiKeyInput.value = '';                // xoá khỏi ô nhập sau khi lưu
    renderGeminiBox();
    setStatus('Đã thêm key ' + maskKey(rec.key) + '. Bấm "Kiểm tra key" để kiểm tra key và model.');
    log('Đã thêm một Gemini API key vào pool.');
  }
  function removeGeminiKey(id) {
    const keys = getGeminiKeys().filter(function (x) { return x.id !== id; });
    try { saveGeminiKeys(keys); geminiKeyCooldowns.delete(id); }
    catch (e) { setStatus('Không xoá được key: ' + ((e && e.message) || e)); return; }
    renderGeminiBox();
    setStatus('Đã xoá key khỏi pool.');
    log('Đã xoá một Gemini API key khỏi pool.');
  }
  function clearGeminiKey() {
    try { if (typeof GM_setValue === 'function') { GM_setValue(GEMINI_KEYRING_STORE, '[]'); GM_setValue(GEMINI_KEY_STORE, ''); GM_setValue(GEMINI_KEY_LEGACY, ''); } } catch (_) { /* bỏ qua */ }
    ui.geminiKeyInput.value = '';
    renderGeminiBox();
    setStatus('Đã xoá toàn bộ Gemini API key.');
    log('Đã xoá toàn bộ Gemini API key.');
  }
  // Kiểm tra key bằng cách liệt kê model (không gọi generateContent).
  async function testGeminiKey() {
    const typed = ui.geminiKeyInput.value.trim();
    const keys = typed ? [{ id: hashText(typed), key: typed, on: true }] : getGeminiKeys().filter(function (x) { return x.on; });
    if (!keys.length) { setStatus('Chưa có key đang bật để kiểm tra.'); return; }
    let ok = 0;
    setStatus('Đang kiểm tra ' + keys.length + ' key (liệt kê model, không tạo nội dung)...');
    for (let i = 0; i < keys.length; i++) {
      const rec = keys[i];
      try {
        const res = await geminiRequest('GET', 'models?pageSize=200', rec.key, null);
        if (res.status < 200 || res.status >= 300) {
          if (res.status === 401 || res.status === 403) geminiKeyCooldowns.set(rec.id, Date.now() + GEMINI_KEY_COOLDOWN_MS);
          log('Kiểm tra key ' + maskKey(rec.key) + ' thất bại: ' + geminiHttpError(res.status, res.json, res.raw), 'warn');
          continue;
        }
        geminiKeyCooldowns.delete(rec.id);
        ok++;
        const names = ((res.json && res.json.models) || [])
          .filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') !== -1; })
          .map(function (m) { return String(m.name || '').replace(/^models\//, ''); })
          .filter(function (n) { return /^gemini-/.test(n); });
        const has = names.indexOf(geminiModel()) !== -1;
        log('Key ' + maskKey(rec.key) + ' hợp lệ; model chính ' + geminiModel() + (has ? ' có sẵn.' : ' không có trong danh sách.') + ' Model: ' + (names.slice(0, 20).join(', ') || '(trống)'));
      } catch (e) { log('Kiểm tra key ' + maskKey(rec.key) + ' lỗi: ' + ((e && e.message) || e), 'warn'); }
    }
    renderGeminiBox();
    setStatus('Kiểm tra xong: ' + ok + '/' + keys.length + ' key hợp lệ. Chi tiết ở Nhật ký.');
  }
  function buildGeminiBox() {
    ui.geminiKeyInput = h('input', {
      class: 'pab-in', type: 'password', autocomplete: 'new-password', spellcheck: 'false',
      placeholder: 'Dán Gemini API key', 'aria-label': 'Gemini API key'
    });
    ui.geminiInfo = h('div', { class: 'pab-meta' });
    ui.geminiKeyList = h('div', { class: 'pab-key-list', 'aria-label': 'Danh sách Gemini API key' });
    const body = h('div', { class: 'pab-dialog-body' },
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Gemini API key pool (tối đa 12)' })),
        ui.geminiKeyInput,
        ui.geminiInfo,
        ui.geminiKeyList),
      h('div', { class: 'pab-grid' },
        button('gemSave', 'Lưu key', 'Lưu Gemini API key', safe('Lưu key', saveGeminiKey), 'pab-primary'),
        button('gemTest', 'Kiểm tra key', 'Kiểm tra key và liệt kê model', safe('Kiểm tra key', testGeminiKey)),
        button('gemClear', 'Xoá key', 'Xoá key đã lưu', safe('Xoá key', clearGeminiKey))),
      h('p', { class: 'pab-help', text: 'Key được lưu trong Tampermonkey trên máy này; nhật ký chỉ hiện key đã che. Khi key gặp 401/403 hoặc 429, request thử key khác đang bật. Key cũ được tự chuyển vào pool lần đầu.' }));
    return makeModal('gem', 'Gemini API', body, { cls: 'pab-dialog-sm', opener: 'gemini' });
  }

  // ---- Debug dashboard: lệnh allowlist, không eval/không gửi câu trả lời vào EduNext ----
  function debugLatestCanvas() {
    const rows = queryChatRows(currentPanel());
    for (let r = rows.length - 1; r >= 0; r--) {
      if (!rows[r].classList.contains('assistant-row')) continue;
      const list = rows[r].querySelectorAll('canvas');
      for (let i = list.length - 1; i >= 0; i--) {
        const cv = list[i];
        if (!isOwnUI(cv) && isVisible(cv) && cv.width >= 40 && cv.height >= 20) return cv;
      }
    }
    return null;
  }
  function debugCanvasUrl(canvas) {
    const raw = canvas && (canvas.getAttribute('data-ndg-img-url') || '') || '';
    try { const u = new URL(raw, location.href); return u.host + u.pathname.slice(0, 100); } catch (_) { return raw ? truncate(raw.split('?')[0], 100) : '(không thấy URL nguồn)'; }
  }
  function debugCanvasProbe(canvas) {
    if (!canvas) return { found: false, reason: 'Không thấy canvas chat mới nhất.' };
    let exportResult = 'chưa thử';
    try { const data = canvas.toDataURL('image/png'); exportResult = 'đọc được (' + data.length + ' ký tự)'; }
    catch (e) { exportResult = 'bị chặn: ' + ((e && e.name) || 'Error') + ' — ' + truncate((e && e.message) || String(e), 120); }
    return {
      found: true,
      selector: suggestSelector(canvas),
      size: canvas.width + '×' + canvas.height,
      export: exportResult,
      dataUrlChars: (canvas.getAttribute('data-ndg-dataurl') || '').length,
      source: debugCanvasUrl(canvas),
      reactTextChars: (canvas.getAttribute('data-ndg-text') || '').length,
      hook: (typeof unsafeWindow !== 'undefined' && unsafeWindow.__ndgBridgeV7) ? 'main-world bridge active' : 'main-world bridge flag not found'
    };
  }
  function debugLatestFound() {
    const previousCanvasData = state.canvasData;
    try { return detectQuestion() || {}; }
    catch (e) { return { error: (e && e.message) || String(e) }; }
    finally { state.canvasData = previousCanvasData; }
  }
  function debugLatestAssistantRow() {
    const rows = queryChatRows(currentPanel());
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].classList.contains('assistant-row')) return rows[i];
    }
    return null;
  }
  function debugKatexScan() {
    const row = debugLatestAssistantRow();
    if (!row) return { found: false, reason: 'Không thấy assistant-row mới nhất.' };
    const nodes = row.querySelectorAll('.katex');
    const formulas = [];
    for (let i = 0; i < nodes.length && i < 20; i++) {
      const tex = extractKatexText(nodes[i]);
      const annotation = nodes[i].querySelector('annotation[encoding="application/x-tex"]');
      formulas.push({ index: i + 1, source: annotation ? 'TeX annotation' : 'MathML/DOM fallback', text: truncate(tex, 500) });
    }
    return { found: true, row: suggestSelector(row), katexCount: nodes.length, formulas: formulas,
      extractedRowText: truncate(extractRowCombinedText(row), 6000) };
  }
  function debugReadyDetect() {
    const row = debugLatestAssistantRow();
    if (!row) return { found: false, reason: 'Không thấy assistant-row mới nhất.' };
    const button = findReadyActionButton(row);
    const markers = scanMarkers({});
    return { found: true, row: suggestSelector(row), buttonFound: !!button,
      buttonLabel: button ? truncate(controlLabel(button), 120) : '',
      readyMarkerFound: !!(markers && markers.readyAny), autoReadyEnabled: !!state.settings.autoReady,
      configuredReply: state.settings.readyReply };
  }
  function debugCommandHelp() {
    return [
      'help                         — Liệt kê cú pháp',
      'status                       — Trạng thái scanner/model/key count (không lộ key)',
      'scan                         — Chạy detectQuestion, không hỏi Gemini/không gửi',
      'scan.text                    — Chạy riêng bộ quét chữ/KaTeX',
      'katex.inspect                — Kiểm tra TeX/MathML và text trích từ assistant-row mới nhất',
      'canvas.probe                 — Kiểm tra canvas, dataURL, URL nguồn, hook và toDataURL',
      'canvas.main                  — Gọi đường lấy canvas chính, chỉ cập nhật state.canvasData',
      'keys.list                    — Liệt kê key đã che và trạng thái cooldown',
      'keys.test                    — Kiểm tra key đang bật bằng danh sách model',
      'ready.detect                 — Kiểm tra nút/chữ Sẵn sàng, không bấm hoặc gửi',
      'rebuttal.detect              — Kiểm tra pattern Canvas + aside sau đáp án đã gửi',
      'verify.preview               — Xem prompt verify, không gọi API',
      'verify.run                   — Chạy verify nếu pattern khớp; không gửi đáp án'
    ].join('\n');
  }
  function debugKeyList() {
    return getGeminiKeys().map(function (x, i) {
      return (i + 1) + '. ' + maskKey(x.key) + ' · ' + (x.on ? 'bật' : 'tắt') + ' · ' + geminiKeyStatus(x);
    }).join('\n') || '(chưa có key)';
  }
  async function executeDebugCommand(raw) {
    const cmd = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!cmd || cmd === 'help') return debugCommandHelp();
    if (!state.settings.debugMode) return 'Debug mode đang tắt. Mở Cài đặt > Debug mode, bật chế độ rồi bấm Lưu.';
    if (cmd === 'status') {
      const keys = getGeminiKeys();
      return JSON.stringify({ version: VERSION, phase: state.phase, running: state.running, afkAnswers: state.afk ? state.afk.count : 0,
        questionHash: state.scannedHash || '', model: geminiModel(), fallbackModel: geminiFallback(), keyCount: keys.filter(function (x) { return x.on; }).length,
        verifyOnRebuttal: state.settings.verifyOnRebuttal }, null, 2);
    }
    if (cmd === 'keys.list') return debugKeyList();
    if (cmd === 'canvas.probe') return JSON.stringify(debugCanvasProbe(debugLatestCanvas()), null, 2);
    if (state.running) return 'Đang chạy AFK. Dừng scanner trước khi chạy lệnh có thể gọi API hoặc thay đổi state.';
    if (cmd === 'katex.inspect') return JSON.stringify(debugKatexScan(), null, 2);
    if (cmd === 'ready.detect') return JSON.stringify(debugReadyDetect(), null, 2);
    if (cmd === 'scan') {
      const f = debugLatestFound();
      return JSON.stringify({ found: !!f.text, error: f.error || '', source: f.source || '', text: truncate(f.text || '', 5000),
        hasCanvas: !!f.canvasEl, canvasSelector: f.canvasEl ? suggestSelector(f.canvasEl) : '', hasAsideHint: !!f.hasAsideHint }, null, 2);
    }
    if (cmd === 'scan.text') {
      const f = detectQuestionByText();
      return JSON.stringify({ found: !!(f && f.text), error: f && f.error || '', source: f && f.source || '',
        text: truncate(f && f.text || '', 5000), selector: f && f.el ? suggestSelector(f.el) : '' }, null, 2);
    }
    if (cmd === 'canvas.main') {
      const cv = debugLatestCanvas();
      if (!cv) return 'Không thấy canvas chat mới nhất.';
      state.canvasData = await ensureCanvasBase64(cv);
      return JSON.stringify({ found: !!state.canvasData, chars: state.canvasData.length, probe: debugCanvasProbe(cv) }, null, 2);
    }
    if (cmd === 'keys.test') {
      const typedKey = ui.geminiKeyInput.value;
      ui.geminiKeyInput.value = '';
      try { await testGeminiKey(); return state.statusMsg; }
      finally { ui.geminiKeyInput.value = typedKey; }
    }
    if (cmd === 'rebuttal.detect' || cmd === 'verify.preview' || cmd === 'verify.run') {
      const found = debugLatestFound(), last = state.afk && state.afk.lastSent;
      const info = canvasHintRebuttalInfo(found, last);
      if (cmd === 'rebuttal.detect') return JSON.stringify({ matched: info.matched, reason: info.reason, hintLines: info.lines, hint: info.hint,
        previousAnswer: last ? truncate(last.answer, 300) : '(không có đáp án gửi gần nhất trong lượt AFK này)' }, null, 2);
      if (!last) return 'Không có đáp án đã gửi trong lượt AFK hiện tại để dựng verify.';
      const ctx = buildContext(last.rootQuestion || last.question, { deep: true });
      const prompt = buildRebuttalVerifyPrompt(last.rootQuestion || last.question, last.answer, info.hint || (found.text || ''), ctx);
      if (cmd === 'verify.preview') return prompt;
      if (!info.matched) return 'Chưa chạy verify: pattern không khớp (' + info.reason + ').';
      const cv = found.canvasEl || debugLatestCanvas();
      if (cv) state.canvasData = await ensureCanvasBase64(cv);
      const tok = ++state.waitToken;
      const result = await verifyRejectedAnswer(last, info.hint || found.text || '', ctx, tok);
      return JSON.stringify({ ok: result.ok, reason: result.reason || '', answer: result.answer || '', raw: result.raw || '' }, null, 2);
    }
    return 'Lệnh không hợp lệ: ' + cmd + '\nGõ help để xem danh sách lệnh.';
  }
  async function runDebugCommand() {
    if (!ui.debugCommand || !ui.debugOutput) return;
    const raw = ui.debugCommand.value;
    const cmd = raw.trim();
    ui.debugOutput.value = '[' + new Date().toLocaleTimeString() + '] ' + cmd + '\nĐang chạy...';
    try { ui.debugOutput.value = '[' + new Date().toLocaleTimeString() + '] ' + cmd + '\n' + await executeDebugCommand(cmd); }
    catch (e) { ui.debugOutput.value = '[' + new Date().toLocaleTimeString() + '] ' + cmd + '\nLỗi: ' + ((e && e.message) || String(e)); }
  }
  function showDebugBox() {
    if (!MODALS.debug) return;
    if (!state.settings.debugMode) { setStatus('Bật Debug mode trong Cài đặt rồi bấm Lưu để mở Dashboard.'); openSettings(); return; }
    if (ui.debugOutput && !ui.debugOutput.value) ui.debugOutput.value = debugCommandHelp();
    openModal('debug', ui.debugCommand);
  }
  function buildDebugBox() {
    ui.debugCommand = h('input', { class: 'pab-in', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: 'Nhập lệnh, ví dụ: canvas.probe', 'aria-label': 'Lệnh debug', onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); safe('Debug command', runDebugCommand)(); } } });
    ui.debugOutput = h('textarea', { class: 'pab-ta pab-debug-output', rows: 15, readonly: true, spellcheck: 'false', 'aria-label': 'Kết quả debug' });
    const controls = h('div', { class: 'pab-grid' },
      button('debugRun', 'Chạy lệnh', 'Chạy một lệnh debug allowlist; không gửi đáp án vào EduNext', safe('Debug command', runDebugCommand), 'pab-primary'),
      button('debugClear', 'Xoá kết quả', 'Xoá kết quả debug hiện tại', function () { ui.debugOutput.value = ''; }),
      button('debugHelp', 'Danh sách lệnh', 'Hiện cú pháp và danh sách lệnh', function () { ui.debugOutput.value = debugCommandHelp(); }));
    const body = h('div', { class: 'pab-dialog-body' },
      h('p', { class: 'pab-help', text: 'Lệnh được giới hạn trong danh sách allowlist; không chạy JavaScript tùy ý. Lệnh verify có thể gọi Gemini nhưng không gửi câu trả lời vào chat. Dừng AFK trước khi chạy lệnh kiểm tra.' }),
      ui.debugCommand, controls, ui.debugOutput);
    return makeModal('debug', 'Debug Dashboard', body, { cls: 'pab-dialog-debug', opener: 'debug' });
  }

  // ===========================================================================
  // §12c  NGỮ CẢNH BÀI HỌC (context module)  [MỚI v0.0.3 - issue #3]
  // ===========================================================================
  // Có câu hỏi chỉ trả lời được khi biết bối cảnh, vd. "Trong bài thực hành, nhiệt lượng làm cho các viên nước đá ... lấy từ nguồn nào?".
  // Gemini không biết "bài thực hành" là bài nào nên trước đây trả lời mò. Module này ghép thêm ngữ cảnh vào prompt từ 4 nguồn,
  // theo thứ tự ưu tiên khi hết chỗ (tổng giới hạn: contextMaxChars):
  //   1) "manual":  ô Ngữ cảnh trong popup - bạn dán mô tả bài thực hành/tài liệu; lưu riêng cho từng trang (URL).
  //   2) "page":    mô tả bài học trên trang (phần ngoài khung chat, vd. cột bên trái) + tiêu đề trang.
  //   3) "qa":      các câu đã trả lời trước đó trong lần chạy này (câu hỏi -> đáp án đã gửi).
  //   4) "history": đoạn chat nằm TRƯỚC câu hỏi hiện tại (chatbot đã giảng/hỏi/nhận xét gì), lấy phần gần nhất.
  // Tuỳ chọn contextSearch: với câu hỏi nhắc tới bài thực hành/video/tài liệu, cho Gemini tra Google (Search grounding).
  function pageKey() { return location.origin + location.pathname + location.search; }
  function loadContextMap() {
    try {
      if (typeof GM_getValue !== 'function') return {};
      const raw = GM_getValue(CONTEXT_STORE_KEY, '');
      const m = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
      return (m && typeof m === 'object') ? m : {};
    } catch (_) { return {}; }
  }
  function saveContextFor(key, text) {
    try {
      if (typeof GM_setValue !== 'function') return false;
      const m = loadContextMap();
      delete m[key];                                   // xoá rồi thêm lại để trang mới dùng nằm cuối (bỏ trang cũ nhất khi đầy)
      if (text) m[key] = String(text).slice(0, 20000);
      const keys = Object.keys(m);
      while (keys.length > MAX_CONTEXT_PAGES) delete m[keys.shift()];
      GM_setValue(CONTEXT_STORE_KEY, JSON.stringify(m));
      return true;
    } catch (e) { logError('Lưu ngữ cảnh', e); return false; }
  }
  // Ô Ngữ cảnh luôn thuộc về ctxPageKey (trang đã nạp vào ô). Lưu theo khoá này, không theo URL hiện tại, để khi trang đổi
  // (SPA) mà bạn vừa sửa dở thì chữ không bị lưu nhầm sang bài mới.
  let ctxPageKey = '';
  function syncContextBox() {
    if (!ui.context) return;
    const k = pageKey();
    if (k === ctxPageKey) return;
    ctxPageKey = k;
    ui.context.value = loadContextMap()[k] || '';
    renderContextMeta();
  }
  function onContextChange() {
    if (!ui.context) return;
    saveContextFor(ctxPageKey || pageKey(), ui.context.value.trim());
    renderContextMeta();
  }
  function renderContextMeta() {
    if (!ui.ctxMeta || !ui.context) return;
    const n = ui.context.value.trim().length;
    setIfChanged(ui.ctxMeta, 'textContent', n
      ? n + ' ký tự ngữ cảnh tự dán (lưu riêng cho trang này).'
      : 'Chưa có ngữ cảnh tự dán cho trang này. Script vẫn tự lấy mô tả bài + đoạn chat nếu bật trong Cài đặt.');
  }

  // Khung chat hiện tại (null nếu chưa dò ra).
  function currentPanel() {
    try { const f = findAIInput({ quiet: true }); if (f.el) return findAIPanel(f.el); } catch (_) { /* dùng khung đã nhớ */ }
    return (state.aiPanelEl && state.aiPanelEl.isConnected) ? state.aiPanelEl : null;
  }
  // Bỏ dòng rỗng, chữ giao diện (File/Link/Question), mã tin nhắn, đồng hồ, dòng hướng dẫn định dạng và dòng lặp liên tiếp.
  function cleanContextLines(text) {
    const re = labelRegexes();
    const nre = nextLessonRegex();                     // nút "Bài tiếp theo" là chữ giao diện, không phải nội dung bài
    const out = [];
    let prev = '';
    String(text || '').split('\n').forEach(function (l) {
      const t = l.trim();
      if (!t || ID_LINE_RE.test(t) || VOLATILE_LINE_RE.test(t) || FORMAT_HINT_RE.test(t) || isUiWordLine(t, re)) return;
      if (nre && t.length <= 60 && nre.test(t)) return;
      if (t === prev) return;
      prev = t;
      out.push(t);
    });
    return out.join('\n');
  }
  // Mô tả bài học = chữ hiển thị ngoài khung chat (bỏ thanh điều hướng/đầu trang/chân trang) + tiêu đề trang.
  function collectPageContext(panel) {
    const root = document.querySelector('main, [role="main"]') || document.body;
    const skip = function (el) {
      if (panel && el === panel) return true;
      return !!(el.matches && el.matches('nav, header, footer, [role="navigation"], [role="banner"], [role="contentinfo"]'));
    };
    let text = '';
    try { text = cleanContextLines(extractText(root, skip)); } catch (e) { dlog('Lấy mô tả bài lỗi: ' + ((e && e.message) || e)); }
    const h1 = document.querySelector('h1');
    const title = collapseWs((h1 && h1.textContent) || '') || collapseWs(document.title || '');
    return { title: truncate(title, 120), text: text };
  }
  // Đoạn chat nằm trước câu hỏi hiện tại: ưu tiên đọc từng hàng .user-row/.assistant-row (kèm văn bản Canvas/KaTeX),
  // kết hợp chữ của cả khung chat cắt tại lần xuất hiện CUỐI của dòng đầu câu hỏi.
  function collectChatHistory(panel, question) {
    const rows = queryChatRows(panel);
    let combinedHist = '';
    if (rows.length) {
      const historyLines = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const isUser = r.classList.contains('user-row');
        const content = extractRowCombinedText(r);
        if (!content) continue;
        if (!isUser && i === rows.length - 1 && question && content === question) continue;
        historyLines.push((isUser ? 'Học sinh: ' : 'Chatbot: ') + content);
      }
      combinedHist = historyLines.join('\n\n').trim();
    }
    let origHist = '';
    if (panel) {
      try {
        let text = extractText(panel);
        const lines = String(question || '').split('\n');
        let first = '';
        for (let i = 0; i < lines.length && !first; i++) first = collapseWs(lines[i]).slice(0, 60);
        const idx = first ? text.lastIndexOf(first) : -1;
        if (idx >= 0) text = text.slice(0, idx);
        origHist = cleanScannedText(cleanContextLines(text));
      } catch (_) { origHist = ''; }
    }
    if (combinedHist && origHist && combinedHist.indexOf(origHist.slice(-80)) === -1) {
      return combinedHist + '\n\n' + origHist;
    }
    return combinedHist || origHist;
  }
  function trimTo(text, max, fromEnd) {
    if (text.length <= max) return text;
    return fromEnd ? '…' + text.slice(text.length - max) : text.slice(0, max) + '…';
  }
  function needsContext(question) { return NEEDS_CONTEXT_RE.test(nfc(question || '')); }
  const CONTEXT_PART_NAMES = { manual: 'tự dán', page: 'mô tả bài', qa: 'câu đã trả lời', history: 'đoạn chat' };

  // Ghép ngữ cảnh. Trả về { text, total, info, sizes }. text rỗng = không có gì để gửi kèm.
  // [v1.1.0] opts.deep = quét sâu khi làm lại sau khi bị chatbot phản bác: luôn lấy mô tả bài + đoạn chat (kể cả khi bạn tắt trong Cài đặt),
  // ngân sách x1,5 (tối đa 30000). Đoạn chat luôn giữ phần GẦN NHẤT nên lời nhận xét/gợi ý của chatbot ngay trước câu hỏi được giữ lại.
  function buildContext(question, opts) {
    const s = state.settings;
    const deep = !!(opts && opts.deep);
    const res = { text: '', total: 0, info: '', sizes: {} };
    if (!s.contextEnabled && !deep) return res;
    const budget = deep ? Math.min(RANGES.contextMaxChars[1], Math.round(s.contextMaxChars * 1.5)) : s.contextMaxChars;
    let left = budget;
    const blocks = [];
    const add = function (id, title, text, capFrac, fromEnd) {
      text = String(text || '').trim();
      if (!text || left < 120) return;
      const cap = capFrac ? Math.min(left, Math.max(200, Math.floor(budget * capFrac))) : left;
      const t = trimTo(text, cap, fromEnd);
      left -= t.length;
      blocks.push('### ' + title + '\n' + t);
      res.sizes[id] = t.length;
    };
    add('manual', 'Ghi chú/ngữ cảnh do học sinh cung cấp', ui.context ? ui.context.value : '', 0.5, false);
    const panel = currentPanel();
    if (s.contextUsePage || deep) {
      const pc = collectPageContext(panel);
      add('page', 'Mô tả bài học trên trang' + (pc.title ? ' (' + pc.title + ')' : ''), pc.text, 0.2, false);
    }
    const qa = state.afk && state.afk.qa;
    if (qa && qa.length) {
      add('qa', 'Các câu đã trả lời trước đó trong buổi này (câu hỏi -> đáp án đã gửi)',
        qa.slice(-6).map(function (x) { return '- ' + x.q.replace(/\s+/g, ' ') + ' -> ' + x.a; }).join('\n'), 0.1, true);
    }
    if (s.contextUseHistory || deep) {
      add('history', 'Đoạn chat nằm trước câu hỏi hiện tại (chatbot đã nói gì)', collectChatHistory(panel, question), 0, true);   // nhận phần còn lại, giữ đoạn GẦN NHẤT
    }
    if (!blocks.length) return res;
    res.text = blocks.join('\n\n');
    res.total = budget - left;
    res.info = (deep ? 'quét sâu: ' : '') + Object.keys(res.sizes).map(function (k) { return CONTEXT_PART_NAMES[k] + ' ' + res.sizes[k]; }).join(', ');
    return res;
  }

  // ===========================================================================
  // §12d  MÔN HỌC / CHỦ ĐỀ ĐANG HỌC (subject scan)  [MỚI v0.0.6]
  // ===========================================================================
  // Trang EduNext có một dòng "đường dẫn" kiểu  FHL3_12HHOC / 12A2 / Hóa học 12 - KNTT / Bài 8 - Amine  (mã môn / lớp / môn học / bài).
  // Dòng này nằm TRONG khung chat nên phần "mô tả bài" (chỉ lấy chữ ngoài khung chat) và "đoạn chat trước câu hỏi" đều không lấy được,
  // vì vậy trước đây Gemini không biết bạn đang học môn gì. Phần này đọc dòng đó (hoặc breadcrumb/tiêu đề h1), tách ra môn + bài + mã,
  // cộng với chủ đề bạn tự nhập (studySubject), rồi subjectPrompt() ghép thành một khối đưa vào prompt.
  const CODE_SEG_RE = /^(?=[A-Z0-9_.-]*[A-Z])[A-Z0-9][A-Z0-9_.-]{2,}$/;   // FHL3_12HHOC, PHY101, MAS291: mã môn/lớp (phải có chữ cái, nên "2026" không phải mã)
  const CLASS_SEG_RE = /^(?:\d{1,3}|\d{1,2}[A-Za-z]{1,2}\d{0,2})$/;        // 12, 12A2, 10C1: khối/lớp
  const STRONG_CLASS_RE = /^\d{1,2}[A-Za-z]{1,2}\d{0,2}$/;                  // 12A2, 10C1: đủ chắc để làm bằng chứng (số trần như "2" thì không)
  const LESSON_SEG_RE = /^(?:bài|chương|chủ\s*đề|tiết|buổi|tuần|phần|unit|lesson|chapter|module|session|week|topic|part)\s*\.?\s*\d+/iu;
  const CRUMB_SEP_RE = /\s[\/›»→>|]\s|[›»→]/g;
  function crumbSplit(t) {
    return collapseWs(nfc(t)).split(/\s+[\/›»→>|]\s+|\s*[›»→]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  // Tìm dòng đường dẫn tốt nhất trong trang. Trả về { segs, raw } hoặc null.
  function findCrumb() {
    const panel = state.aiPanelEl && state.aiPanelEl.isConnected ? state.aiPanelEl : null;
    const cands = [];
    const consider = function (el, text, fromContainer) {
      if (!el || isOwnUI(el) || !isVisible(el)) return;
      const segs = crumbSplit(text);
      if (segs.length < 2 || segs.length > 8) return;
      if (segs.some(function (x) { return x.length > 90 || /https?:\/\//i.test(x); })) return;
      const hasLesson = segs.some(function (x) { return LESSON_SEG_RE.test(x); });
      const hasCode = segs.some(function (x) { return CODE_SEG_RE.test(x) || STRONG_CLASS_RE.test(x); });
      // Chỉ tin dòng có "Bài N"/mã môn-lớp, hoặc nằm trong khối breadcrumb: tránh nhầm công thức kiểu "a > b > c".
      if (!hasLesson && !hasCode && !fromContainer) return;
      let score = Math.min(segs.length, 5) * 4 + (hasLesson ? 30 : 0) + (hasCode ? 8 : 0) + (fromContainer ? 6 : 0);
      if (panel && panel.contains(el)) score += 8;
      cands.push({ segs: segs, score: score, raw: segs.join(' / ') });
    };
    // 1) dòng chữ có ít nhất 2 dấu phân cách
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n++ < MAX_TEXT_NODES) {
      const d = walker.currentNode.data;
      if (!d || d.length < 7 || d.length > 240) continue;
      const t = nfc(d);
      const m = t.match(CRUMB_SEP_RE);
      if (!m || m.length < 2) continue;
      const parent = walker.currentNode.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName.toUpperCase())) continue;
      consider(parent, t, false);
    }
    // 2) khối breadcrumb mà các mục là phần tử riêng (dấu phân cách vẽ bằng CSS nên không có trong chữ)
    let boxes = [];
    try { boxes = Array.prototype.slice.call(document.querySelectorAll('nav[aria-label*="bread" i], [class*="breadcrumb" i], [class*="crumb" i]'), 0, 20); } catch (_) { /* bỏ qua */ }
    boxes.forEach(function (el) {
      if (isOwnUI(el) || (el.textContent || '').length > 400) return;
      let text = collapseWs(nfc(el.textContent || ''));
      if (!(text.match(CRUMB_SEP_RE) || []).length) {
        const seen = {};
        const leaves = Array.prototype.slice.call(el.querySelectorAll('a, li, span, button, div'))
          .filter(function (l) { return !l.children.length; })
          .map(function (l) { return collapseWs(nfc(l.textContent || '')); })
          .filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
        text = leaves.join(' / ');
      }
      consider(el, text, true);
    });
    if (!cands.length) return null;
    cands.sort(function (a, b) { return b.score - a.score; });
    return cands[0];
  }
  // Tách các mục thành { subject, lesson, codes }.
  function parseCrumb(segs) {
    const codes = [], names = [];
    let lessonIdx = -1;
    segs.forEach(function (s, i) {
      if (CODE_SEG_RE.test(s) || CLASS_SEG_RE.test(s)) codes.push(s); else names.push({ s: s, i: i });
      if (LESSON_SEG_RE.test(s)) lessonIdx = i;
    });
    let subject = '', lesson = '';
    if (lessonIdx >= 0) {
      lesson = segs[lessonIdx];
      for (let k = names.length - 1; k >= 0; k--) if (names[k].i < lessonIdx) { subject = names[k].s; break; }
    } else if (names.length >= 2) {
      subject = names[names.length - 2].s; lesson = names[names.length - 1].s;
    } else if (names.length === 1) {
      subject = names[0].s;
    }
    return { subject: subject, lesson: lesson, codes: codes };
  }
  // Một lượt quét: { manual, subject, lesson, codes, path, source }.
  function scanSubject() {
    const s = state.settings;
    const out = { manual: s.studySubject ? truncate(collapseWs(s.studySubject), 160) : '', subject: '', lesson: '', codes: [], path: '', source: '' };
    if (!s.subjectAutoScan) return out;
    let crumb = null;
    try { crumb = findCrumb(); } catch (e) { dlog('Quét đường dẫn môn học lỗi: ' + ((e && e.message) || e)); }
    if (crumb) {
      const p = parseCrumb(crumb.segs);
      out.subject = truncate(p.subject, 120); out.lesson = truncate(p.lesson, 120); out.codes = p.codes.slice(0, 4).map(function (c) { return truncate(c, 40); });
      out.path = truncate(crumb.raw, 260); out.source = 'đường dẫn trên trang';
    } else {
      const h1 = document.querySelector('h1');
      const t = h1 && !isOwnUI(h1) && isVisible(h1) ? collapseWs(nfc(h1.textContent || '')) : '';
      if (t) { out.lesson = truncate(t, 120); out.source = 'tiêu đề trang'; }
    }
    return out;
  }
  function describeSubject(sc) {
    const parts = [];
    if (sc.manual) parts.push('bạn chọn "' + sc.manual + '"');
    if (sc.subject) parts.push('môn "' + sc.subject + '"');
    if (sc.lesson) parts.push('bài "' + sc.lesson + '"');
    return parts.join(', ') + (sc.source && (sc.subject || sc.lesson) ? ' (từ ' + sc.source + ')' : '');
  }
  function hasSubject(sc) { return !!(sc && (sc.manual || sc.subject || sc.lesson || sc.path)); }
  // Quét lại và nhớ kết quả (state.subject). Chỉ ghi log khi kết quả đổi. Trang chưa dựng xong lần này thì giữ kết quả cũ của CÙNG trang.
  function refreshSubject() {
    let sc;
    try { sc = scanSubject(); } catch (e) { logError('Quét môn học', e); return state.subject; }
    const prev = state.subject;
    sc.page = pageKey();
    if (!sc.subject && !sc.lesson && !sc.path && prev && prev.page === sc.page && (prev.subject || prev.lesson || prev.path) && state.settings.subjectAutoScan) {
      sc.subject = prev.subject; sc.lesson = prev.lesson; sc.codes = prev.codes; sc.path = prev.path; sc.source = prev.source;
    }
    sc.sig = [sc.manual, sc.subject, sc.lesson, sc.path].join('|');
    if (!prev || prev.sig !== sc.sig) {
      if (hasSubject(sc)) log('Môn học/chủ đề: ' + describeSubject(sc) + '.');
      else if (state.settings.subjectAutoScan) dlog('Chưa quét được môn học/bài từ trang (chưa thấy dòng đường dẫn kiểu "mã / lớp / môn / Bài N").');
    }
    state.subject = sc;
    queueRender();
    return sc;
  }
  // Khối chữ đưa vào prompt ('' nếu không có gì để gửi).
  function subjectPrompt() {
    const sc = refreshSubject();
    if (!hasSubject(sc)) return '';
    const lines = [];
    if (sc.manual) lines.push('- Môn/chủ đề do học sinh chọn hôm nay: ' + sc.manual);
    if (sc.subject) lines.push('- Môn học (theo trang): ' + sc.subject);
    if (sc.lesson) lines.push('- Bài/phần đang học: ' + sc.lesson);
    if (sc.codes && sc.codes.length) lines.push('- Mã môn/lớp: ' + sc.codes.join(', '));
    if (sc.path) lines.push('- Đường dẫn bài học trên trang: ' + sc.path);
    return 'MÔN HỌC / CHỦ ĐỀ ĐANG HỌC (mọi câu hỏi bên dưới thuộc môn/chủ đề này: hãy hiểu thuật ngữ, ký hiệu, đơn vị theo đúng môn, lớp và chương trình đó' +
      (sc.manual ? '; nếu khác với môn theo trang thì ưu tiên môn/chủ đề do học sinh chọn' : '') + '):\n' + lines.join('\n') + '\n\nHẾT MÔN HỌC.';
  }
  function subjectMetaText() {
    const sc = state.subject;
    if (!sc) return state.settings.subjectAutoScan
      ? 'Chưa quét. Bấm "Quét môn" hoặc Bắt đầu: script tự đọc môn/bài từ đường dẫn trên trang rồi gửi kèm Gemini.'
      : 'Tự quét đang tắt (Cài đặt). Chỉ gửi chủ đề bạn nhập ở ô trên.';
    if (!hasSubject(sc)) return state.settings.subjectAutoScan
      ? 'Chưa thấy dòng đường dẫn môn/bài trên trang. Có thể nhập tay môn/chủ đề ở ô trên.'
      : 'Tự quét đang tắt và chưa nhập chủ đề: không gửi môn học kèm Gemini.';
    return 'Gửi kèm Gemini: ' + describeSubject(sc) + '.';
  }
  function onSubjectChange() {
    const v = collapseWs(ui.subject.value).slice(0, 200);
    state.settings.studySubject = v;
    if (ui.fields.studySubject) ui.fields.studySubject.value = v;
    persistSettings();
    refreshSubject();
    setStatus(v ? 'Đã lưu môn/chủ đề: ' + v + ' (gửi kèm mọi câu hỏi).' : 'Đã xoá môn/chủ đề tự nhập.');
  }
  function clearSubjectInput() { ui.subject.value = ''; onSubjectChange(); }
  function scanSubjectNow() {
    const sc = refreshSubject();
    setStatus(hasSubject(sc) ? 'Môn học/chủ đề gửi kèm Gemini: ' + describeSubject(sc) + '.' : 'Không quét được môn học từ trang. Hãy nhập tay môn/chủ đề ở ô Môn học / chủ đề.');
  }

  // Nút Lưu / Xem trước / Xoá của khung Ngữ cảnh.
  function saveContextNow() { onContextChange(); setStatus('Đã lưu ngữ cảnh cho trang này.'); }
  function clearContext() {
    ui.context.value = '';
    onContextChange();
    setStatus('Đã xoá ngữ cảnh tự dán của trang này.');
  }
  function previewContext() {
    const ctx = buildContext(normalizeText(ui.question.value));
    const sp = subjectPrompt();
    ui.ctxView.value = (sp ? sp + '\n\n' : '') + (ctx.text || '(Không có ngữ cảnh nào sẽ được gửi kèm.)');
    const d = ui.ctxView.closest('details');
    if (d) d.open = true;
    setStatus(!ctx.text && sp ? 'Sẽ gửi kèm Gemini: môn học/chủ đề (' + describeSubject(state.subject) + '). Chưa có ngữ cảnh bài học khác.' : ctx.text
      ? 'Ngữ cảnh sẽ gửi kèm Gemini: ' + ctx.total + '/' + state.settings.contextMaxChars + ' ký tự (' + ctx.info + ').'
      : 'Không có ngữ cảnh nào sẽ được gửi kèm (đang tắt, hoặc trang chưa có gì để lấy).');
  }

  // ===========================================================================
  // §13  GIAO DIỆN POPUP
  // ===========================================================================
  function setPhase(phase, msg) { state.phase = phase; if (msg !== undefined) state.statusMsg = msg; queueRender(); }
  function setStatus(msg) { state.statusMsg = msg; queueRender(); }
  function restingPhase() {
    if (state.scannedHash) return 'ready';
    if (state.running) return 'running';
    return state.everStopped ? 'stopped' : 'idle';
  }
  // Vẽ lại theo lô (một lần mỗi frame) và chỉ cập nhật phần nào thật sự đổi.
  function queueRender() {
    if (state.renderQueued || !ui.root) return;
    state.renderQueued = true;
    requestAnimationFrame(function () { state.renderQueued = false; renderAll(); });
  }
  function setIfChanged(node, prop, value) { if (node[prop] !== value) node[prop] = value; }

  function renderAll() {
    if (!ui.root) return;
    setIfChanged(ui.status, 'textContent', state.statusMsg);
    Object.keys(MODALS).forEach(function (id) { setIfChanged(MODALS[id].status, 'textContent', state.statusMsg); });   // mọi hộp thoại đều thấy trạng thái
    ui.root.setAttribute('data-phase', state.phase);
    setIfChanged(ui.phase, 'textContent', PHASE_LABELS[state.phase] || state.phase);
    setIfChanged(ui.flags, 'textContent',
      'Theo dõi: ' + (state.running ? 'BẬT' : 'TẮT') + '  |  AFK: ' + (state.settings.autoAnswer ? 'BẬT' : 'TẮT') +
      '  |  Tự gửi: ' + (state.settings.autoSubmit ? 'BẬT' : 'TẮT') +
      (state.afk ? '  |  Đã trả lời: ' + state.afk.count : '') +
      (state.settings.autoNextLesson ? '  |  Bài: ' + (state.running ? Math.min(state.lessons.done + 1, state.settings.maxLessons) : state.lessons.done) + '/' + state.settings.maxLessons : '') +
      (state.settings.debugMode ? '  |  Debug mode' + (state.settings.debug ? ' · log chi tiết' : '') : ''));
    const q = ui.question.value;
    let qMeta = q.length + ' ký tự' + (state.questionInfo ? ' - ' + state.questionInfo : '');
    if (state.settings.debug && state.scannedHash) qMeta += ' - hash ' + state.scannedHash;
    setIfChanged(ui.qMeta, 'textContent', qMeta);
    let aMeta = 'Chưa có đáp án.';
    if (ui.answer.value || state.fullResponse) {
      aMeta = 'Nguồn: ' + (SOURCE_LABELS[state.answerSource] || 'nhập tay');
      if (state.answerEdited) aMeta += ' - đã chỉnh tay';
      if (state.answerUncertain && !state.answerEdited) aMeta += ' - CẦN XEM LẠI TRƯỚC KHI ĐIỀN';
    }
    setIfChanged(ui.aMeta, 'textContent', aMeta);
    ui.aMeta.classList.toggle('pab-warn', state.answerUncertain && !state.answerEdited);
    renderContextMeta();
    if (ui.subject) {
      if (document.activeElement !== ui.subject) setIfChanged(ui.subject, 'value', state.settings.studySubject || '');
      setIfChanged(ui.subjMeta, 'textContent', subjectMetaText());
    }
    setIfChanged(ui.response, 'value', state.fullResponse);
    ui.buttons.start.classList.toggle('pab-active', state.running);
    if (ui.buttons.debug) setIfChanged(ui.buttons.debug, 'hidden', !state.settings.debugMode);
    const text = state.logs.slice(-40).join('\n');
    if (ui.log.textContent !== text) { ui.log.textContent = text; ui.log.scrollTop = ui.log.scrollHeight; }
  }
  function updateButtons() { queueRender(); }

  // Trình dựng DOM nhỏ. Dùng createElement/textContent (không innerHTML) để chạy được cả trên trang bật Trusted Types.
  function h(tag, props) {
    const el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      const v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    Array.prototype.slice.call(arguments, 2).forEach(function (kid) {
      [].concat(kid).forEach(function (k) { if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k))); });
    });
    return el;
  }
  function button(key, label, title, handler, cls) {
    const b = h('button', { type: 'button', class: 'pab-btn ' + (cls || ''), title: title, 'aria-label': title, onclick: handler }, label);
    ui.buttons[key] = b;
    return b;
  }
  function safe(name, fn) {
    return function () {
      Promise.resolve().then(fn).catch(function (e) { logError(name, e); setStatus('Lỗi ở "' + name + '": ' + ((e && e.message) || e)); });
    };
  }

  const CSS = (function () {
    const R = '#' + ROOT_ID;
    return [
      R + '{all:initial;--pab-bg-rgb:20,24,33;--pab-head-rgb:28,36,55;--pab-head-text-rgb:230,234,242;--pab-input-rgb:13,16,23;--pab-text-rgb:230,234,242;--pab-muted-rgb:143,155,181;--pab-btn-rgb:38,49,75;--pab-btn-text-rgb:230,234,242;--pab-primary-rgb:45,91,209;--pab-primary-text-rgb:255,255,255;--pab-border-rgb:58,70,102;--pab-confirm-bg:#241f10;--pab-confirm-text:#f3e8c5;--pab-confirm-border:#ffc857;--pab-shadow:0 10px 32px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.07);--pab-bg-img:none;--pab-bg-blur:0px;--pab-bg-opacity:0.45;--pab-surface-alpha:1;--pab-btn-alpha:1;position:fixed;right:16px;bottom:16px;z-index:2147483646;display:block;width:400px;max-width:calc(100vw - 16px);color:rgb(var(--pab-text-rgb));font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;background:rgb(var(--pab-bg-rgb));border:1px solid rgb(var(--pab-border-rgb));border-radius:8px;box-shadow:var(--pab-shadow);overflow:hidden}',
      R + '[data-has-bg="1"]::before,' + R + '[data-has-bg="1"] .pab-dialog::before{content:"";position:absolute;inset:-24px;z-index:0;pointer-events:none;background-image:var(--pab-bg-img);background-size:cover;background-position:center center;background-repeat:no-repeat;filter:blur(var(--pab-bg-blur));opacity:var(--pab-bg-opacity);transform:translateZ(0)}',
      R + '>.pab-head,' + R + '>.pab-body,' + R + ' .pab-dialog>*{position:relative;z-index:1}',
      R + '>.pab-modal{z-index:10}',
      R + ' *{box-sizing:border-box;font-family:inherit;letter-spacing:normal}',
      R + ' [hidden]{display:none!important}',
      R + ' button,' + R + ' textarea,' + R + ' input,' + R + ' select{all:revert}',
      R + ' .pab-head{display:flex;align-items:center;gap:8px;padding:8px 10px;background:rgba(var(--pab-head-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-head-text-rgb));border-bottom:1px solid rgba(var(--pab-border-rgb),.75);cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none}',
      R + ' .pab-dot{width:9px;height:9px;border-radius:50%;background:#7c879e;flex:none}',
      R + '[data-phase="running"] .pab-dot,' + R + '[data-phase="ready"] .pab-dot{background:#5cc8ff}',
      R + '[data-phase="scanning"] .pab-dot,' + R + '[data-phase="submitting"] .pab-dot,' + R + '[data-phase="filling"] .pab-dot,' + R + '[data-phase="waiting"] .pab-dot{background:#ffc857}',
      R + '[data-phase="captured"] .pab-dot,' + R + '[data-phase="done"] .pab-dot{background:#4fdc9a}',
      R + '[data-phase="paused"] .pab-dot{background:#ff9f43}',
      R + '[data-phase="stopped"] .pab-dot{background:#ff7a7a}',
      R + ' .pab-title{font-weight:600;font-size:13px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:rgb(var(--pab-head-text-rgb))}',
      R + ' .pab-phase{font-size:12px;color:rgba(var(--pab-head-text-rgb),.78)}',
      R + ' .pab-body{max-height:min(620px,calc(100vh - 120px));overflow:auto;padding:8px 10px 10px;display:flex;flex-direction:column;gap:8px}',
      R + ' .pab-info{display:flex;flex-direction:column;gap:2px}',
      R + ' .pab-status{color:rgb(var(--pab-text-rgb));font-size:12.5px;word-break:break-word}',
      R + ' .pab-flags{color:rgb(var(--pab-muted-rgb));font-size:11.5px}',
      R + ' .pab-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}',
      R + ' .pab-btn{all:unset;box-sizing:border-box;text-align:center;padding:6px 8px;border-radius:6px;background:rgba(var(--pab-btn-rgb),var(--pab-btn-alpha));color:rgb(var(--pab-btn-text-rgb));border:1px solid rgba(var(--pab-border-rgb),.9);cursor:pointer;font-size:12px;line-height:1.3;transition:filter .12s ease,background-color .12s ease}',
      R + ' .pab-btn:hover:not(:disabled){filter:brightness(1.12)}',
      R + '[data-theme="light"] .pab-btn:hover:not(:disabled){filter:brightness(.94)}',
      R + '[data-theme="light"] .pab-btn.pab-primary:hover:not(:disabled){filter:brightness(1.1)}',
      R + ' .pab-btn:focus-visible{outline:2px solid #5cc8ff;outline-offset:1px}',
      R + ' .pab-btn:disabled{opacity:.45;cursor:not-allowed}',
      R + ' .pab-btn.pab-active{background:#1f6f52;border-color:#4fdc9a;color:#ffffff}',
      R + ' .pab-btn.pab-primary{background:rgba(var(--pab-primary-rgb),var(--pab-btn-alpha));border-color:rgba(var(--pab-primary-rgb),.95);color:rgb(var(--pab-primary-text-rgb))}',
      R + ' .pab-btn.pab-primary:hover:not(:disabled){filter:brightness(1.1)}',
      R + ' .pab-btn.pab-small{padding:3px 8px;font-size:11.5px}',
      R + ' .pab-sec{display:flex;flex-direction:column;gap:4px}',
      R + ' .pab-sec-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:600;font-size:12.5px;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-sec-head .pab-tools{display:flex;gap:4px}',
      R + ' .pab-meta{font-size:11.5px;color:rgb(var(--pab-muted-rgb))}',
      R + ' .pab-meta.pab-warn{color:#ffc857}',
      R + ' textarea.pab-ta,' + R + ' input.pab-in{display:block;box-sizing:border-box;width:100%;background:rgba(var(--pab-input-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-text-rgb));border:1px solid rgba(var(--pab-border-rgb),.85);border-radius:6px;padding:6px 8px;font-size:12.5px;line-height:1.4;resize:vertical}',
      R + ' textarea.pab-ta:focus,' + R + ' input.pab-in:focus{outline:2px solid #5cc8ff;outline-offset:0;border-color:#5cc8ff}',
      R + ' .pab-q{border-left:3px solid #5cc8ff}',
      R + ' .pab-a{border-left:3px solid #4fdc9a}',
      R + ' .pab-c{border-left:3px solid #ffc857}',
      R + ' .pab-confirm{border:1px solid var(--pab-confirm-border);border-radius:6px;background:var(--pab-confirm-bg);color:var(--pab-confirm-text);padding:8px;display:flex;flex-direction:column;gap:6px}',
      R + ' .pab-confirm pre{margin:0;white-space:pre-wrap;word-break:break-word;max-height:110px;overflow:auto;font:12px/1.4 ui-monospace,Consolas,monospace;color:var(--pab-confirm-text)}',
      R + ' .pab-confirm-actions{display:flex;gap:6px}',
      R + ' .pab-log{margin:0;background:rgba(var(--pab-input-rgb),var(--pab-surface-alpha));border:1px solid rgba(var(--pab-border-rgb),.75);border-radius:6px;padding:6px 8px;height:88px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:11px/1.4 ui-monospace,Consolas,monospace;color:rgb(var(--pab-muted-rgb))}',
      R + ' details{font-size:12px;color:rgb(var(--pab-muted-rgb))}',
      R + ' summary{cursor:pointer;padding:2px 0;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-help{margin:4px 0 0;color:rgb(var(--pab-muted-rgb));font-size:12px;line-height:1.5}',
      R + ' .pab-form{display:flex;flex-direction:column;gap:8px}',
      R + ' .pab-field{display:flex;flex-direction:column;gap:2px}',
      R + ' .pab-field label{font-size:12px;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-field small{color:rgb(var(--pab-muted-rgb));font-size:11px}',
      R + ' .pab-check{display:flex;align-items:flex-start;gap:6px;font-size:12px;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-check input{margin:2px 0 0;flex:none}',
      R + ' .pab-actions{display:flex;gap:6px;flex-wrap:wrap}',
      R + ' .pab-dialog.pab-dialog-sm{width:min(440px,100%)}',
      R + ' .pab-dialog.pab-dialog-debug{width:min(780px,100%)}',
      R + ' textarea.pab-debug-output{min-height:240px;resize:vertical;font:11px/1.45 ui-monospace,Consolas,monospace;white-space:pre;tab-size:2}',
      R + ' .pab-key-list{display:flex;flex-direction:column;gap:5px;max-height:190px;overflow:auto}',
      R + ' .pab-key-row{display:grid;grid-template-columns:auto 1fr auto auto;align-items:center;gap:6px;padding:5px 7px;border:1px solid rgba(var(--pab-border-rgb),.75);border-radius:6px}',
      R + ' .pab-key-row .pab-meta{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      R + ' .pab-modal{position:fixed;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(6,9,15,.62)}',
      R + ' .pab-dialog{position:relative;display:flex;flex-direction:column;width:min(560px,100%);max-height:100%;background:rgb(var(--pab-bg-rgb));color:rgb(var(--pab-text-rgb));border:1px solid rgb(var(--pab-border-rgb));border-radius:8px;box-shadow:var(--pab-shadow);overflow:hidden}',
      R + ' .pab-dialog-head,' + R + ' .pab-dialog-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:rgba(var(--pab-head-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-head-text-rgb));flex:none}',
      R + ' .pab-dialog-head{border-bottom:1px solid rgba(var(--pab-border-rgb),.75)}',
      R + ' .pab-dialog-foot{border-top:1px solid rgba(var(--pab-border-rgb),.75)}',
      R + ' .pab-dialog-foot .pab-meta{color:rgba(var(--pab-head-text-rgb),.78)}',
      R + ' .pab-dialog-title{font-weight:600;font-size:13px;color:rgb(var(--pab-head-text-rgb))}',
      R + ' .pab-dialog-body{flex:1 1 auto;min-height:0;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:10px}',
      R + ' .pab-modal-status{flex:1;min-width:0;word-break:break-word}',
      R + ' .pab-adv{border:1px solid rgba(var(--pab-border-rgb),.75);border-radius:6px;padding:4px 8px}',
      R + ' .pab-adv summary{font-weight:600;font-size:12.5px;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-adv-body{display:flex;flex-direction:column;gap:8px;padding:6px 0 4px}',
      // ---- Tuỳ biến giao diện (Theme Editor trong Cài đặt) ----
      R + ' .pab-theme-box{border:1px solid rgba(var(--pab-border-rgb),.85);border-radius:8px;padding:8px 10px;background:rgba(var(--pab-input-rgb),.38);display:flex;flex-direction:column;gap:8px}',
      R + ' .pab-theme-title{font-weight:600;font-size:12.5px;color:rgb(var(--pab-text-rgb));display:flex;align-items:center;justify-content:space-between;gap:6px}',
      R + ' .pab-theme-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}',
      R + ' .pab-theme-seg .pab-btn.pab-seg-on{background:rgb(var(--pab-primary-rgb));color:rgb(var(--pab-primary-text-rgb));border-color:rgb(var(--pab-primary-rgb));font-weight:600}',
      R + ' .pab-custom-wrap{display:flex;flex-direction:column;gap:8px;padding-top:6px;border-top:1px dashed rgba(var(--pab-border-rgb),.65)}',
      R + ' .pab-rgb-sliders{display:flex;flex-direction:column;gap:4px;padding:6px 8px;border-radius:6px;background:rgba(var(--pab-input-rgb),.55);border:1px solid rgba(var(--pab-border-rgb),.65)}',
      R + ' .pab-rgb-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:rgb(var(--pab-text-rgb));font-weight:600}',
      R + ' .pab-rgb-bar{display:grid;grid-template-columns:16px 1fr 34px;align-items:center;gap:6px;font-size:11px;color:rgb(var(--pab-muted-rgb))}',
      R + ' .pab-rgb-bar input[type="range"]{width:100%;margin:0;cursor:pointer}',
      R + ' .pab-rgb-list{display:flex;flex-direction:column;gap:4px}',
      R + ' .pab-rgb-row{display:grid;grid-template-columns:24px 1fr auto;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;border:1px solid transparent;cursor:pointer}',
      R + ' .pab-rgb-row:hover{background:rgba(var(--pab-btn-rgb),.28)}',
      R + ' .pab-rgb-row.pab-rgb-sel{border-color:rgb(var(--pab-primary-rgb));background:rgba(var(--pab-primary-rgb),.14)}',
      R + ' .pab-rgb-row .pab-color-pick{width:22px;height:22px;padding:0;border:1px solid rgba(var(--pab-border-rgb),.9);border-radius:4px;background:none;cursor:pointer}',
      R + ' .pab-rgb-row .pab-rgb-lbl{font-size:11.5px;color:rgb(var(--pab-text-rgb));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      R + ' .pab-rgb-nums{display:flex;align-items:center;gap:3px}',
      R + ' .pab-rgb-nums span{font-size:10px;color:rgb(var(--pab-muted-rgb))}',
      R + ' .pab-rgb-nums input.pab-rgb-n{width:42px;padding:2px 4px;font-size:11px;text-align:center;background:rgba(var(--pab-input-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-text-rgb));border:1px solid rgba(var(--pab-border-rgb),.8);border-radius:4px}',
      R + ' .pab-bg-box{display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed rgba(var(--pab-border-rgb),.65)}',
      R + ' .pab-bg-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      R + ' .pab-bg-preview{position:relative;height:68px;border-radius:6px;border:1px solid rgba(var(--pab-border-rgb),.8);background:rgb(var(--pab-bg-rgb));overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11.5px;color:rgb(var(--pab-muted-rgb))}',
      R + ' .pab-bg-preview-img{position:absolute;inset:-12px;background-size:cover;background-position:center center;background-repeat:no-repeat;pointer-events:none}',
      R + ' .pab-bg-preview span{position:relative;z-index:1;padding:2px 8px;border-radius:4px;background:rgba(var(--pab-head-rgb),.78);color:rgb(var(--pab-head-text-rgb));font-size:11px}',
      R + ' .pab-slider-row{display:grid;grid-template-columns:150px 1fr 42px;align-items:center;gap:6px;font-size:11.5px;color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-slider-row input[type="range"]{width:100%;margin:0;cursor:pointer}',
      R + ' .pab-slider-val{text-align:right;font-variant-numeric:tabular-nums;color:rgb(var(--pab-muted-rgb));font-size:11px}',
      R + ' .pab-prof-box{display:flex;flex-direction:column;gap:6px;padding:7px 8px;border-radius:6px;background:rgba(var(--pab-input-rgb),.45);border:1px solid rgba(var(--pab-border-rgb),.7)}',
      R + ' .pab-prof-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      R + ' select.pab-select{flex:1;min-width:150px;box-sizing:border-box;background:rgba(var(--pab-input-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-text-rgb));border:1px solid rgba(var(--pab-border-rgb),.85);border-radius:6px;padding:5px 8px;font-size:12px;line-height:1.35;cursor:pointer}',
      R + ' select.pab-select:focus{outline:2px solid #5cc8ff;outline-offset:0;border-color:#5cc8ff}',
      R + ' select.pab-select option{background:rgb(var(--pab-bg-rgb));color:rgb(var(--pab-text-rgb))}',
      R + ' .pab-prof-name{flex:1;min-width:130px}',
      R + ' .pab-theme-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding-bottom:6px;border-bottom:1px solid rgba(var(--pab-border-rgb),.65)}',
      R + ' .pab-theme-tabs .pab-btn.pab-seg-on{background:rgb(var(--pab-primary-rgb));color:rgb(var(--pab-primary-text-rgb));border-color:rgb(var(--pab-primary-rgb));font-weight:600}',
      R + ' .pab-pg-pane{display:flex;flex-direction:column;gap:8px}',
      R + ' .pab-pg-group{border:1px solid rgba(var(--pab-border-rgb),.7);border-radius:6px;padding:4px 8px;background:rgba(var(--pab-input-rgb),.3)}',
      R + ' .pab-pg-group summary{font-weight:600;font-size:12px;color:rgb(var(--pab-text-rgb));display:flex;align-items:center;justify-content:space-between;gap:6px;cursor:pointer;padding:2px 0}',
      R + ' .pab-pg-fields{display:flex;flex-direction:column;gap:5px;padding:6px 0 4px}',
      R + ' .pab-pg-row{display:grid;grid-template-columns:24px 1fr 78px;align-items:center;gap:6px}',
      R + ' .pab-pg-row .pab-color-pick{width:22px;height:22px;padding:0;border:1px solid rgba(var(--pab-border-rgb),.9);border-radius:4px;background:none;cursor:pointer}',
      R + ' .pab-pg-row .pab-rgb-lbl{font-size:11.5px;color:rgb(var(--pab-text-rgb));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      R + ' .pab-pg-hex{width:78px;padding:2px 6px;font:11px/1.3 ui-monospace,Consolas,monospace;text-transform:uppercase;background:rgba(var(--pab-input-rgb),var(--pab-surface-alpha));color:rgb(var(--pab-text-rgb));border:1px solid rgba(var(--pab-border-rgb),.8);border-radius:4px}',
      R + ' .pab-pg-opts{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
      '@media (max-height:560px){' + R + ' .pab-body{max-height:calc(100vh - 90px)}}'
    ].join('\n');
  })();

  function ensureStyle() {
    if (document.getElementById(ROOT_ID + '-style')) return;
    // GM_addStyle đi qua Tampermonkey nên không bị CSP "style-src" của trang chặn; có <style> thường làm dự phòng.
    try { if (typeof GM_addStyle === 'function') { GM_addStyle(CSS); return; } } catch (_) { /* dùng dự phòng */ }
    const st = h('style', { id: ROOT_ID + '-style' });
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function buildUI() {
    ui.status = h('div', { class: 'pab-status', role: 'status', 'aria-live': 'polite' });
    ui.phase = h('span', { class: 'pab-phase' });
    ui.flags = h('div', { class: 'pab-flags' });
    ui.dot = h('span', { class: 'pab-dot' });

    ui.subject = h('input', {
      class: 'pab-in', type: 'text', spellcheck: 'false', autocomplete: 'off', maxlength: '200',
      placeholder: 'Tuỳ chọn: môn/chủ đề hôm nay (vd. Vật lý lượng tử). Để trống = chỉ dùng phần tự quét từ trang.',
      'aria-label': 'Môn học / chủ đề (Subject)',
      onchange: function () { safe('Lưu môn học', onSubjectChange)(); }
    });
    ui.subjMeta = h('div', { class: 'pab-meta' });
    ui.question = h('textarea', {
      class: 'pab-ta pab-q', rows: 4, spellcheck: 'false', placeholder: 'Câu hỏi của chatbot sẽ hiện ở đây sau khi quét. Bạn có thể sửa hoặc dán câu hỏi tay.',
      'aria-label': 'Câu hỏi (Question)',
      oninput: function () { state.questionInfo = 'đã chỉnh tay'; queueRender(); }
    });
    ui.qMeta = h('div', { class: 'pab-meta' });
    ui.answer = h('textarea', {
      class: 'pab-ta pab-a', rows: 3, spellcheck: 'false', placeholder: 'Đáp án được trích từ phản hồi Gemini. Kiểm tra và sửa trước khi điền.',
      'aria-label': 'Đáp án (Answer)',
      oninput: function () { state.answerEdited = true; queueRender(); }
    });
    ui.aMeta = h('div', { class: 'pab-meta' });
    ui.context = h('textarea', {
      class: 'pab-ta pab-c', rows: 4, spellcheck: 'false',
      placeholder: 'Tuỳ chọn: dán nội dung bài thực hành / tài liệu / mô tả mà câu hỏi nhắc tới (vd. "Trong bài thực hành, ..."). Lưu riêng cho trang này và gửi kèm Gemini.',
      'aria-label': 'Ngữ cảnh (Context)',
      oninput: renderContextMeta,
      onchange: onContextChange
    });
    ui.ctxMeta = h('div', { class: 'pab-meta' });
    ui.ctxView = h('textarea', { class: 'pab-ta', rows: 6, readonly: true, spellcheck: 'false', 'aria-label': 'Ngữ cảnh sẽ gửi kèm Gemini' });
    ui.response = h('textarea', { class: 'pab-ta', rows: 5, readonly: true, spellcheck: 'false', 'aria-label': 'Phản hồi đầy đủ của Gemini' });
    ui.log = h('pre', { class: 'pab-log', 'aria-label': 'Nhật ký' });

    // Khung xác nhận nằm ngay trong popup (không dùng alert/confirm của trình duyệt vì hay bị chặn).
    ui.confirmTitle = h('strong', { text: '' });
    ui.confirmBody = h('pre', { text: '' });
    ui.confirmOk = h('button', { type: 'button', class: 'pab-btn pab-primary', onclick: function () { settleConfirm('ok'); } }, 'Xác nhận');
    ui.confirmCancel = h('button', { type: 'button', class: 'pab-btn', onclick: function () { settleConfirm('cancel'); } }, 'Hủy');
    ui.confirmBox = h('div', { class: 'pab-confirm', role: 'alertdialog', 'aria-label': 'Xác nhận', hidden: true },
      ui.confirmTitle, ui.confirmBody, h('div', { class: 'pab-confirm-actions' }, ui.confirmOk, ui.confirmCancel));

    const controls = h('div', { class: 'pab-grid' },
      button('start', 'Bắt đầu', 'Start: chạy AFK (quét, hỏi Gemini, điền, gửi) cho tới khi buổi học kết thúc', safe('Bắt đầu', startWatching), 'pab-primary'),
      button('stop', 'Dừng', 'Stop: dừng AFK và huỷ yêu cầu Gemini đang chờ', safe('Dừng', stopWatching)),
      button('scan', 'Quét', 'Scan: quét lại câu hỏi ngay', safe('Quét', function () { return scanQuestion(); })),
      button('gemini', 'Gemini API', 'Gemini API: nhập / quản lý key', function () { showGeminiBox(); }),
      button('debug', 'Debug', 'Debug Dashboard: kiểm tra scan, canvas, key và verify', function () { showDebugBox(); }),
      button('settings', 'Cài đặt', 'Settings: mở cài đặt', function () { openSettings(); }),
      button('promptEditor', 'Prompt Editor', 'Prompt Editor: soạn Môn học, Câu hỏi, Đáp án, Ngữ cảnh và cài đặt prompt nâng cao', function () { openPromptEditor(); }));

    // Ba hộp thoại cùng kiểu (makeModal): Cài đặt, Gemini API, Prompt Editor. Chỉ được hiện khi bạn mở; đăng ký trong MODALS.
    buildSettings();
    buildGeminiBox();
    buildPromptEditor();
    buildDebugBox();

    const help = h('details', {},
      h('summary', { text: 'Hướng dẫn nhanh' }),
      h('p', { class: 'pab-help', text: 'Màn hình chính chỉ giữ các nút điều khiển và nhật ký. Prompt Editor (Môn học / chủ đề, Câu hỏi, Đáp án, Ngữ cảnh, cài đặt prompt nâng cao), Cài đặt và Gemini API đều mở thành hộp thoại riêng: nhấn Esc hoặc bấm ra ngoài để đóng.' }),
      h('p', { class: 'pab-help', text: 'AFK: bấm Bắt đầu. Script quét thẻ "Câu hỏi" mới nhất, đợi chatbot viết xong, hỏi Gemini, điền "Trả lời: ..." vào ô chat, gửi, rồi đợi câu tiếp theo. Bấm Dừng bất cứ lúc nào.' }),
      h('p', { class: 'pab-help', text: 'Câu hỏi kiểu "Trong bài thực hành, ..." cần ngữ cảnh: dán nội dung bài thực hành vào ô Ngữ cảnh (lưu riêng cho từng trang). Script còn tự lấy mô tả bài học và đoạn chat trước câu hỏi; bấm "Xem trước" để xem chính xác phần nào được gửi kèm. Nếu Gemini nói thiếu ngữ cảnh, AFK tạm dừng để bạn dán thêm.' }),
      h('p', { class: 'pab-help', text: 'Môn học / chủ đề: script tự đọc môn và bài đang học từ đường dẫn trên trang (vd. "FHL3_12HHOC / 12A2 / Hóa học 12 - KNTT / Bài 8 - Amine") rồi gửi kèm Gemini ở mọi câu hỏi. Muốn chỉ định môn/chủ đề hôm nay (vd. "Vật lý lượng tử"): nhập vào ô Môn học / chủ đề; ô này được ưu tiên hơn phần tự quét và được nhớ cho tới khi bạn xoá. Bấm "Quét môn" để xem script đọc được gì, "Xem trước" để xem toàn bộ phần gửi kèm.' }),
      h('p', { class: 'pab-help', text: 'Tự dừng khi thấy lời nhắn kết thúc buổi học, khi chatbot không ra câu mới trong thời gian chờ, khi Gemini lỗi liên tục, khi một câu bị hỏi lại quá số lần cho phép, hoặc khi đạt giới hạn số câu.' }),
      h('p', { class: 'pab-help', text: 'Tự chuyển bài (tuỳ chọn trong Cài đặt): hết buổi học thì bấm "Bài tiếp theo", tối đa N bài mỗi lần chạy. Nếu không thấy nút, đặt Next Lesson Selector trong Cài đặt (lấy selector bằng DevTools).' }),
      h('p', { class: 'pab-help', text: 'Script chỉ gửi tin nhắn trả lời trong khung chat. Nó không bao giờ bấm Nộp bài, Hoàn thành, Kết thúc hay Câu tiếp theo. Muốn tự bấm gửi: tắt "Tự gửi" trong Cài đặt, script sẽ chỉ điền.' }),
      h('p', { class: 'pab-help', text: 'Muốn dùng công cụ chẩn đoán: mở Cài đặt > Debug mode, bật chế độ rồi bấm Lưu. Nút Debug sẽ hiện trên màn chính. Bật thêm "Debug: ghi chi tiết cách dò phần tử vào log" nếu cần nhật ký selector chi tiết.' }));

    // [giao diện gọn] Màn hình chính: trạng thái, 6 nút cơ bản, nút Debug tuỳ chọn, nhật ký.
    ui.body = h('div', { class: 'pab-body' },
      h('div', { class: 'pab-info' }, ui.status, ui.flags),
      ui.confirmBox, controls,
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Nhật ký' }),
          h('span', { class: 'pab-tools' },
            button('copyLog', 'Chép log', 'Sao chép nhật ký để báo lỗi', safe('Chép log', copyLog), 'pab-small'),
            button('reset', 'Đặt lại trạng thái', 'Reset state: xoá câu hỏi/đáp án hiện tại', safe('Đặt lại', resetState), 'pab-small'))),
        ui.log),
      help);

    const minBtn = h('button', { type: 'button', class: 'pab-btn pab-small', title: 'Thu gọn/mở rộng', 'aria-label': 'Thu gọn hoặc mở rộng', onclick: function () { ui.body.hidden = !ui.body.hidden; } }, '−');
    ui.head = h('div', { class: 'pab-head' }, ui.dot, h('span', { class: 'pab-title', text: APP + ' v' + VERSION }), ui.phase, minBtn);
    ui.root = h('div', { id: ROOT_ID, role: 'region', 'aria-label': APP }, ui.head, ui.body, MODALS.pe.overlay, MODALS.set.overlay, MODALS.gem.overlay, MODALS.debug.overlay);
    document.body.appendChild(ui.root);
    applyTheme();
    initDrag(ui.head, ui.root);
    syncContextBox();
    renderAll();
  }

  // ---- Tuỳ biến giao diện (Sáng / Tối / Custom RGB + Hình nền) trong Cài đặt ----
  function compressBgImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
      reader.onload = function () {
        const rawUrl = String(reader.result || '');
        if (!rawUrl.startsWith('data:image/')) { reject(new Error('Tệp không phải hình ảnh hợp lệ.')); return; }
        // Ảnh nhỏ dưới 450KB giữ nguyên gốc; ảnh lớn hơn tự nén tối đa 1280px để lưu mượt trong Tampermonkey
        if (rawUrl.length <= 600000) { resolve(rawUrl); return; }
        const img = new Image();
        img.onerror = function () { resolve(rawUrl.slice(0, 2500000)); };
        img.onload = function () {
          try {
            const maxDim = 1280;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const cw = Math.max(1, Math.round((img.width || 800) * scale));
            const ch = Math.max(1, Math.round((img.height || 600) * scale));
            const cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            const ctx = cv.getContext('2d');
            ctx.drawImage(img, 0, 0, cw, ch);
            let out = '';
            try { out = cv.toDataURL('image/webp', 0.82); } catch (_) { /* fallback */ }
            if (!out || out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', 0.82);
            resolve(out && out.length < rawUrl.length ? out : rawUrl);
          } catch (_) { resolve(rawUrl); }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function compressPageBgImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
      reader.onload = function () {
        const rawUrl = String(reader.result || '');
        if (!/^data:image\//i.test(rawUrl)) { reject(new Error('Tệp không phải hình ảnh hợp lệ.')); return; }
        if (estimateDataUrlBytes(rawUrl) <= PAGE_BG_MAX_BYTES) {
          resolve({ dataUrl: rawUrl, bytes: estimateDataUrlBytes(rawUrl), compressed: false });
          return;
        }
        const img = new Image();
        img.onerror = function () { reject(new Error('Không thể giải mã hình ảnh để nén.')); };
        img.onload = function () {
          try {
            const tries = [
              { maxDim: 1600, q: 0.78 },
              { maxDim: 1400, q: 0.72 },
              { maxDim: 1280, q: 0.65 },
              { maxDim: 1024, q: 0.58 }
            ];
            let best = '';
            let bestBytes = Infinity;
            for (let i = 0; i < tries.length; i++) {
              const t = tries[i];
              const scale = Math.min(1, t.maxDim / Math.max(img.width || 1, img.height || 1));
              const cw = Math.max(1, Math.round((img.width || 1280) * scale));
              const ch = Math.max(1, Math.round((img.height || 720) * scale));
              const cv = document.createElement('canvas');
              cv.width = cw; cv.height = ch;
              const ctx = cv.getContext('2d');
              ctx.drawImage(img, 0, 0, cw, ch);
              let out = '';
              try { out = cv.toDataURL('image/webp', t.q); } catch (_) { /* fallback */ }
              if (!out || out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', t.q);
              const bytes = estimateDataUrlBytes(out);
              if (bytes < bestBytes) { best = out; bestBytes = bytes; }
              if (bytes <= PAGE_BG_MAX_BYTES) {
                resolve({ dataUrl: out, bytes: bytes, compressed: true });
                return;
              }
            }
            reject(new Error('Ảnh sau khi nén vẫn lớn (' + Math.round(bestBytes / 1024) + ' KB > giới hạn ' + Math.round(PAGE_BG_MAX_BYTES / 1024) + ' KB). Hãy chọn ảnh nhẹ hơn.'));
          } catch (e) { reject(new Error('Lỗi nén ảnh nền: ' + ((e && e.message) || e))); }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildThemeSection() {
    const tu = { modeBtns: {}, rows: {}, activeKey: 'bg', activeTab: 'page', tabBtns: {}, pgModeBtns: {}, pgInputs: {}, pgSliders: {} };
    ui.theme = tu;

    const commitTheme = function () {
      applyTheme();
      persistTheme();
      syncThemeUI();
    };
    const commitPageTheme = function (triggerBgFetch) {
      applyPageTheme(triggerBgFetch !== false);
      persistTheme();
      syncThemeUI();
    };
    const setMode = function (mode) {
      if (!state.theme) state.theme = sanitizeTheme({});
      state.theme.mode = mode;
      commitTheme();
    };
    const setPageMode = function (mode) {
      if (!state.theme) state.theme = sanitizeTheme({});
      if (!state.theme.page) state.theme.page = sanitizePageTheme({});
      state.theme.page.mode = mode;
      commitPageTheme(mode !== 'off');
    };
    const setActiveTab = function (tab) {
      tu.activeTab = tab === 'popup' ? 'popup' : 'page';
      syncThemeUI();
    };

    const seg = h('div', { class: 'pab-theme-seg' },
      tu.modeBtns.dark = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setMode('dark'); } }, 'Tối (Mặc định)'),
      tu.modeBtns.light = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setMode('light'); } }, 'Sáng'),
      tu.modeBtns.custom = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setMode('custom'); } }, 'Tự custom')
    );

    // Thanh kéo RGB trực quan cho phần tử đang chọn
    tu.rgbTitle = h('span', { text: '' });
    tu.rgbCode = h('span', { class: 'pab-meta', text: '' });
    tu.sliders = [];
    const sliderBars = ['R', 'G', 'B'].map(function (ch, idx) {
      const valLbl = h('span', { class: 'pab-slider-val', text: '0' });
      const rng = h('input', {
        type: 'range', min: '0', max: '255', step: '1', 'aria-label': 'Kênh màu ' + ch,
        oninput: function () {
          if (!state.theme) state.theme = sanitizeTheme({});
          const k = tu.activeKey;
          state.theme.colors[k][idx] = clampNum(rng.value, 0, 255, 0);
          state.theme.mode = 'custom';
          commitTheme();
        }
      });
      tu.sliders.push({ range: rng, val: valLbl });
      return h('div', { class: 'pab-rgb-bar' }, h('span', { text: ch }), rng, valLbl);
    });
    const rgbPanel = h('div', { class: 'pab-rgb-sliders' },
      h('div', { class: 'pab-rgb-head' }, tu.rgbTitle, tu.rgbCode),
      sliderBars
    );

    // Danh sách 11 phần tử màu (Color picker + 3 ô nhập R/G/B)
    const rgbList = h('div', { class: 'pab-rgb-list' });
    THEME_COLOR_FIELDS.forEach(function (f) {
      const picker = h('input', {
        type: 'color', class: 'pab-color-pick', title: 'Chọn màu cho ' + f.label, 'aria-label': f.label,
        oninput: function () {
          const rgb = hexToRgb(picker.value);
          if (!rgb) return;
          tu.activeKey = f.key;
          state.theme.colors[f.key] = rgb;
          state.theme.mode = 'custom';
          commitTheme();
        }
      });
      const nums = ['R', 'G', 'B'].map(function (ch, idx) {
        const inp = h('input', {
          type: 'number', min: '0', max: '255', class: 'pab-rgb-n', 'aria-label': f.label + ' ' + ch,
          onfocus: function () { tu.activeKey = f.key; syncThemeUI(); },
          oninput: function () {
            tu.activeKey = f.key;
            state.theme.colors[f.key][idx] = clampNum(inp.value, 0, 255, 0);
            state.theme.mode = 'custom';
            applyTheme();
            persistTheme();
            syncThemeUI(inp);
          }
        });
        return { label: h('span', { text: ch }), input: inp };
      });
      const numsWrap = h('div', { class: 'pab-rgb-nums' });
      nums.forEach(function (n) { numsWrap.append(n.label, n.input); });
      const row = h('div', {
        class: 'pab-rgb-row',
        onclick: function (e) {
          if (e.target && e.target.tagName === 'INPUT') return;
          tu.activeKey = f.key;
          syncThemeUI();
        }
      }, picker, h('span', { class: 'pab-rgb-lbl', text: f.label, title: f.label }), numsWrap);
      tu.rows[f.key] = { row: row, picker: picker, inputs: nums.map(function (n) { return n.input; }) };
      rgbList.appendChild(row);
    });

    // Nút lấy nhanh bảng màu gốc Tối / Sáng làm nền để custom tiếp
    const presetBtns = h('div', { class: 'pab-actions' },
      h('button', {
        type: 'button', class: 'pab-btn pab-small',
        onclick: function () { state.theme.colors = cloneRgbPalette(THEME_PRESETS.dark); state.theme.mode = 'custom'; commitTheme(); }
      }, 'Nạp bảng màu Tối'),
      h('button', {
        type: 'button', class: 'pab-btn pab-small',
        onclick: function () { state.theme.colors = cloneRgbPalette(THEME_PRESETS.light); state.theme.mode = 'custom'; commitTheme(); }
      }, 'Nạp bảng màu Sáng')
    );

    // Hình nền ghép ảnh (luôn fill / cover) + thanh chỉnh độ mờ
    tu.bgFile = h('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: function () {
        const file = tu.bgFile.files && tu.bgFile.files[0];
        if (!file) return;
        setStatus('Đang xử lý ảnh nền...');
        compressBgImageFile(file).then(function (dataUrl) {
          state.theme.bgImage = dataUrl;
          state.theme.mode = 'custom';
          commitTheme();
          setStatus('Đã áp dụng ảnh nền mới (tự fill kín khung).');
        }).catch(function (e) {
          setStatus('Lỗi ảnh nền: ' + ((e && e.message) || e));
        });
        tu.bgFile.value = '';
      }
    });
    tu.bgUrl = h('input', {
      type: 'text', class: 'pab-in', spellcheck: 'false', autocomplete: 'off',
      placeholder: 'Hoặc dán link ảnh nền (https://...) rồi nhấn Enter',
      'aria-label': 'Link ảnh nền',
      onchange: function () {
        const v = tu.bgUrl.value.trim();
        if (!v) { state.theme.bgImage = ''; commitTheme(); return; }
        if (!/^https?:\/\//i.test(v)) { setStatus('Link ảnh nền phải bắt đầu bằng http:// hoặc https://'); return; }
        state.theme.bgImage = v;
        state.theme.mode = 'custom';
        commitTheme();
        setStatus('Đã áp dụng ảnh nền từ liên kết.');
      }
    });
    tu.bgPreviewImg = h('div', { class: 'pab-bg-preview-img' });
    tu.bgPreviewLbl = h('span', { text: 'Chưa chọn ảnh nền' });
    const bgPreview = h('div', { class: 'pab-bg-preview' }, tu.bgPreviewImg, tu.bgPreviewLbl);

    const makeSlider = function (label, min, max, unit, prop) {
      const valEl = h('span', { class: 'pab-slider-val', text: '' });
      const rng = h('input', {
        type: 'range', min: String(min), max: String(max), step: '1', 'aria-label': label,
        oninput: function () {
          state.theme[prop] = clampNum(rng.value, min, max, 0);
          state.theme.mode = 'custom';
          commitTheme();
        }
      });
      return { row: h('div', { class: 'pab-slider-row' }, h('span', { text: label }), rng, valEl), range: rng, val: valEl, unit: unit };
    };
    tu.bgBlur = makeSlider('Độ mờ nhòe ảnh nền (Blur)', 0, 24, 'px', 'bgBlur');
    tu.bgOpacity = makeSlider('Độ hiện rõ ảnh nền', 0, 100, '%', 'bgOpacity');
    tu.panelAlpha = makeSlider('Độ đục ô chữ & nút', 30, 100, '%', 'panelAlpha');

    const bgBox = h('div', { class: 'pab-bg-box' },
      h('div', { class: 'pab-theme-title' }, h('span', { text: 'Hình nền ghép ảnh (luôn fill kín khung)' })),
      h('div', { class: 'pab-bg-row' },
        tu.bgFile,
        h('button', { type: 'button', class: 'pab-btn pab-small pab-primary', onclick: function () { tu.bgFile.click(); } }, 'Chọn ảnh từ máy'),
        h('button', { type: 'button', class: 'pab-btn pab-small', onclick: function () { state.theme.bgImage = ''; tu.bgUrl.value = ''; commitTheme(); setStatus('Đã xóa ảnh nền.'); } }, 'Xóa ảnh nền')
      ),
      tu.bgUrl,
      bgPreview,
      tu.bgBlur.row,
      tu.bgOpacity.row,
      tu.panelAlpha.row
    );

    tu.customWrap = h('div', { class: 'pab-custom-wrap', hidden: true },
      presetBtns,
      rgbPanel,
      rgbList,
      bgBox
    );

    // ---- Quản lý Hồ sơ giao diện (Lưu nhiều cấu hình custom, chuyển đổi nhanh, Import/Export file .json) ----
    tu.profSelect = h('select', {
      class: 'pab-select',
      'aria-label': 'Chọn hồ sơ giao diện đã lưu',
      onchange: function () {
        const pid = tu.profSelect.value;
        if (!pid) {
          state.theme.activeProfileId = '';
          persistTheme();
          syncThemeUI();
          return;
        }
        const prof = findThemeProfile(pid);
        if (!prof) return;
        const missingImage = applyThemeProfile(prof);
        if (tu.profName) tu.profName.value = prof.name;
        syncThemeUI();
        setStatus('Đã áp dụng hồ sơ: "' + prof.name + '".' + (missingImage ? ' Hồ sơ thiếu ảnh local; đã bỏ ảnh nền trang.' : ''));
      }
    });

    tu.profName = h('input', {
      type: 'text', class: 'pab-in pab-prof-name', maxlength: '60', spellcheck: 'false', autocomplete: 'off',
      placeholder: 'Tên hồ sơ (vd. Neon, Pastel...)', 'aria-label': 'Tên hồ sơ giao diện'
    });

    const buildPageProfilePayload = function () {
      const sp = sanitizePageTheme(state.theme && state.theme.page);
      let bgData = '';
      if (sp.bg.type === 'local' && state.pageBgData && estimateDataUrlBytes(state.pageBgData) <= PAGE_BG_PROFILE_MAX_BYTES) {
        bgData = state.pageBgData;
      }
      return { mode: sp.mode, colors: sp.colors, bg: sp.bg, bgData: bgData };
    };
    const buildPopupProfilePayload = function () {
      const palette = activeThemePalette(state.theme);
      return {
        mode: state.theme.mode,
        colors: cloneRgbPalette(palette),
        bgImage: state.theme.bgImage || '',
        bgBlur: state.theme.bgBlur,
        bgOpacity: state.theme.bgOpacity,
        panelAlpha: state.theme.panelAlpha
      };
    };
    const askIncludeOtherPart = async function (primaryPart, operation, hasPrimary) {
      const otherPart = primaryPart === 'popup' ? 'trang EduNext' : 'popup Scanner';
      const oldOk = ui.confirmOk.textContent;
      const oldCancel = ui.confirmCancel.textContent;
      ui.confirmOk.textContent = 'Có, thêm ' + otherPart;
      ui.confirmCancel.textContent = operation === 'import' && !hasPrimary
        ? 'Hủy nhập'
        : 'Chỉ ' + (primaryPart === 'popup' ? 'popup' : 'trang EduNext');
      try {
        const result = await askConfirm(
          operation === 'export' ? 'Xuất thêm phần giao diện?' : 'Nhập thêm phần giao diện?',
          operation === 'export'
            ? 'Bạn đang xuất ' + (primaryPart === 'popup' ? 'popup Scanner' : 'trang EduNext') + '. Có muốn đưa cấu hình ' + otherPart + ' hiện tại vào cùng tệp JSON không?'
            : (hasPrimary
              ? 'Tệp JSON có cấu hình cho cả hai phần. Có muốn nhập thêm ' + otherPart + ' vào hồ sơ không?'
              : 'Tab hiện tại không có dữ liệu trong tệp. Tệp có cấu hình ' + otherPart + '. Bạn có muốn nhập phần đó không?'),
          ui.confirmOk.textContent
        );
        return result === 'ok';
      } finally {
        ui.confirmOk.textContent = oldOk || 'Xác nhận';
        ui.confirmCancel.textContent = oldCancel || 'Hủy';
      }
    };
    const profileParts = function (profile) {
      return profile && profile.parts && typeof profile.parts.popup === 'boolean'
        ? profile.parts
        : { popup: true, page: !!(profile && profile.page) };
    };
    const exportProfilePart = function (profile, includePopup, includePage) {
      const out = {
        id: profile.id,
        name: profile.name,
        updatedAt: profile.updatedAt,
        parts: { popup: !!includePopup, page: !!includePage }
      };
      if (includePopup) {
        out.popup = {
          mode: profile.mode || 'custom',
          colors: cloneRgbPalette(profile.colors),
          bgImage: profile.bgImage || '',
          bgBlur: profile.bgBlur,
          bgOpacity: profile.bgOpacity,
          panelAlpha: profile.panelAlpha
        };
      }
      if (includePage && profile.page) out.page = profile.page;
      return out;
    };

    const saveNewProfile = function () {
      if (!state.theme) state.theme = sanitizeTheme({});
      if (state.themeProfiles.length >= MAX_THEME_PROFILES) {
        setStatus('Đã đạt tối đa ' + MAX_THEME_PROFILES + ' hồ sơ giao diện. Hãy xóa bớt hồ sơ cũ.');
        return;
      }
      const typed = collapseWs(tu.profName.value || '');
      const baseName = typed || ('Hồ sơ ' + (state.themeProfiles.length + 1));
      const finalName = uniqueProfileName(baseName, '');
      const srcPal = activeThemePalette(state.theme);
      const prof = sanitizeThemeProfile({
        name: finalName,
        colors: cloneRgbPalette(srcPal),
        parts: { popup: true, page: true },
        bgImage: state.theme.bgImage || '',
        bgBlur: state.theme.bgBlur,
        bgOpacity: state.theme.bgOpacity,
        panelAlpha: state.theme.panelAlpha,
        page: buildPageProfilePayload(),
        updatedAt: Date.now()
      }, state.themeProfiles.length);
      state.themeProfiles.push(prof);
      persistThemeProfiles();
      state.theme.activeProfileId = prof.id;
      persistTheme();
      tu.profName.value = prof.name;
      syncThemeUI();
      setStatus('Đã lưu hồ sơ giao diện mới: "' + prof.name + '".');
    };

    const updateSelectedProfile = function () {
      const prof = findThemeProfile(state.theme && state.theme.activeProfileId);
      if (!prof) { setStatus('Hãy chọn một hồ sơ đã lưu hoặc bấm "Lưu mới".'); return; }
      const typed = collapseWs(tu.profName.value || '');
      if (typed && typed.toLowerCase() !== prof.name.toLowerCase()) {
        prof.name = uniqueProfileName(typed, prof.id);
      }
      const srcPal = activeThemePalette(state.theme);
      prof.colors = cloneRgbPalette(srcPal);
      prof.parts = { popup: true, page: true };
      prof.bgImage = state.theme.bgImage || '';
      prof.bgBlur = state.theme.bgBlur;
      prof.bgOpacity = state.theme.bgOpacity;
      prof.panelAlpha = state.theme.panelAlpha;
      prof.page = buildPageProfilePayload();
      prof.updatedAt = Date.now();
      state.theme.mode = 'custom';
      persistThemeProfiles();
      persistTheme();
      tu.profName.value = prof.name;
      syncThemeUI();
      setStatus('Đã cập nhật hồ sơ "' + prof.name + '".');
    };

    const deleteSelectedProfile = function () {
      const pid = state.theme && state.theme.activeProfileId;
      const idx = (state.themeProfiles || []).findIndex(function (p) { return p.id === pid; });
      if (idx === -1) { setStatus('Chưa chọn hồ sơ nào để xóa.'); return; }
      const removed = state.themeProfiles.splice(idx, 1)[0];
      state.theme.activeProfileId = '';
      persistThemeProfiles();
      persistTheme();
      tu.profName.value = '';
      syncThemeUI();
      setStatus('Đã xóa hồ sơ "' + removed.name + '".');
    };

    const exportCurrentProfile = async function () {
      if (!state.theme) state.theme = sanitizeTheme({});
      const activeProf = findThemeProfile(state.theme.activeProfileId);
      const exportName = collapseWs(tu.profName.value || (activeProf && activeProf.name) || '') || 'Custom Theme';
      const primaryPart = tu.activeTab === 'page' ? 'page' : 'popup';
      const includePopup = primaryPart === 'popup' || await askIncludeOtherPart(primaryPart, 'export');
      const includePage = primaryPart === 'page' || await askIncludeOtherPart(primaryPart, 'export');
      const profile = {
        id: activeProf ? activeProf.id : undefined,
        name: exportName,
        updatedAt: Date.now(),
        parts: { popup: includePopup, page: includePage }
      };
      if (includePopup) profile.popup = buildPopupProfilePayload();
      if (includePage) profile.page = buildPageProfilePayload();
      const payload = {
        format: 'pelicanscanner-theme-profile',
        version: 2,
        exportedAt: new Date().toISOString(),
        profile: profile
      };
      const file = 'pelicanscanner-theme-' + slugifyFileName(exportName) + '.json';
      downloadJsonFile(file, payload);
      setStatus('Đã xuất hồ sơ ' + (includePopup && includePage ? 'Popup + EduNext' : (includePopup ? 'Popup' : 'EduNext')) + ' ra tệp ' + file + '.');
    };

    const exportAllProfiles = async function () {
      if (!state.themeProfiles || !state.themeProfiles.length) {
        setStatus('Chưa có hồ sơ nào đã lưu để xuất tất cả.');
        return;
      }
      const primaryPart = tu.activeTab === 'page' ? 'page' : 'popup';
      const includePopup = primaryPart === 'popup' || await askIncludeOtherPart(primaryPart, 'export');
      const includePage = primaryPart === 'page' || await askIncludeOtherPart(primaryPart, 'export');
      const payload = {
        format: 'pelicanscanner-theme-bundle',
        version: 2,
        exportedAt: new Date().toISOString(),
        profiles: state.themeProfiles.map(function (profile) {
          const parts = profileParts(profile);
          return exportProfilePart(profile, includePopup && parts.popup, includePage && parts.page);
        }).filter(function (profile) { return profile.parts.popup || profile.parts.page; })
      };
      if (!payload.profiles.length) {
        setStatus('Không có hồ sơ nào chứa phần giao diện đã chọn để xuất.');
        return;
      }
      const file = 'pelicanscanner-themes-all.json';
      downloadJsonFile(file, payload);
      setStatus('Đã xuất ' + state.themeProfiles.length + ' hồ sơ (' + (includePopup && includePage ? 'Popup + EduNext' : (includePopup ? 'Popup' : 'EduNext')) + ') ra tệp ' + file + '.');
    };

    tu.profImportFile = h('input', {
      type: 'file', accept: '.json,application/json', hidden: true,
      onchange: async function () {
        const file = tu.profImportFile.files && tu.profImportFile.files[0];
        tu.profImportFile.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onerror = function () { setStatus('Không đọc được tệp hồ sơ giao diện.'); };
        reader.onload = async function () {
          try {
            const fallbackName = String(file.name || '').replace(/\.json$/i, '').replace(/^pelicanscanner-theme-/i, '');
            const imported = parseImportedThemeProfiles(reader.result, fallbackName);
            const primaryPart = tu.activeTab === 'page' ? 'page' : 'popup';
            const otherPart = primaryPart === 'popup' ? 'page' : 'popup';
            const hasPrimary = imported.some(function (item) { return profileParts(item)[primaryPart]; });
            const hasOther = imported.some(function (item) { return profileParts(item)[otherPart]; });
            let includeOther = false;
            if (hasOther) includeOther = await askIncludeOtherPart(primaryPart, 'import', hasPrimary);
            imported.forEach(function (item) {
              const parts = profileParts(item);
              if (hasOther && !includeOther) {
                if (hasPrimary) parts[otherPart] = false;
                else { parts.popup = false; parts.page = false; }
              }
              item.parts = parts;
            });
            const importable = imported.filter(function (item) {
              const parts = profileParts(item);
              return parts.popup || parts.page;
            });
            if (!importable.length) {
              setStatus('Đã hủy nhập hồ sơ.');
              return;
            }
            const added = [];
            importable.forEach(function (item) {
              if (state.themeProfiles.length >= MAX_THEME_PROFILES) return;
              const dupId = findThemeProfile(item.id);
              if (dupId) item.id = 'tp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
              item.name = uniqueProfileName(item.name, '');
              state.themeProfiles.push(item);
              added.push(item);
            });
            if (!added.length) {
              setStatus('Không thể nhập thêm vì đã đạt giới hạn ' + MAX_THEME_PROFILES + ' hồ sơ.');
              return;
            }
            persistThemeProfiles();
            const missingImage = applyThemeProfile(added[0]);
            tu.profName.value = added[0].name;
            syncThemeUI();
            setStatus('Đã nhập ' + added.length + ' hồ sơ và áp dụng "' + added[0].name + '".' + (missingImage ? ' Hồ sơ thiếu ảnh local; đã bỏ ảnh nền trang.' : ''));
          } catch (e) {
            setStatus('Lỗi nhập hồ sơ: ' + ((e && e.message) || e));
          }
        };
        reader.readAsText(file, 'utf-8');
      }
    });

    tu.profSaveNewBtn = h('button', { type: 'button', class: 'pab-btn pab-small pab-primary', onclick: saveNewProfile }, 'Lưu mới');
    tu.profUpdateBtn = h('button', { type: 'button', class: 'pab-btn pab-small', onclick: updateSelectedProfile }, 'Cập nhật');
    tu.profDeleteBtn = h('button', { type: 'button', class: 'pab-btn pab-small', onclick: deleteSelectedProfile }, 'Xóa');
    tu.profExportBtn = h('button', { type: 'button', class: 'pab-btn pab-small', onclick: exportCurrentProfile }, 'Xuất hồ sơ (.json)');
    tu.profExportAllBtn = h('button', { type: 'button', class: 'pab-btn pab-small', onclick: exportAllProfiles }, 'Xuất tất cả');
    tu.profImportBtn = h('button', { type: 'button', class: 'pab-btn pab-small', onclick: function () { tu.profImportFile.click(); } }, 'Nhập file (.json)');
    tu.profCountMeta = h('span', { class: 'pab-meta', text: '' });

    const profBox = h('div', { class: 'pab-prof-box' },
      h('div', { class: 'pab-theme-title' }, h('span', { text: 'Hồ sơ giao diện (Profiles)' }), tu.profCountMeta),
      h('div', { class: 'pab-prof-row' }, tu.profSelect),
      h('div', { class: 'pab-prof-row' }, tu.profName, tu.profSaveNewBtn, tu.profUpdateBtn, tu.profDeleteBtn),
      h('div', { class: 'pab-prof-row' }, tu.profImportFile, tu.profExportBtn, tu.profExportAllBtn, tu.profImportBtn)
    );

    const popupPane = h('div', { class: 'pab-pg-pane', hidden: true },
      seg,
      h('small', { class: 'pab-meta', text: 'Theme riêng cho khung nổi PelicanScanner (không ảnh hưởng màu trang EduNext).' }),
      tu.customWrap
    );

    // ---- Tab riêng cho TRANG EDUNEXT (Mặc định / Dark Mode xám tối + accent xanh / Custom + Ảnh nền) ----
    const pgSeg = h('div', { class: 'pab-theme-seg' },
      tu.pgModeBtns.off = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setPageMode('off'); } }, 'Mặc định (Gốc)'),
      tu.pgModeBtns.dark = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setPageMode('dark'); } }, 'Dark Mode'),
      tu.pgModeBtns.custom = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setPageMode('custom'); } }, 'Custom')
    );

    const pgGroupsWrap = h('div', { class: 'pab-pg-pane' });
    PAGE_THEME_GROUPS.forEach(function (grp) {
      const fieldsWrap = h('div', { class: 'pab-pg-fields' });
      grp.fields.forEach(function (f) {
        const picker = h('input', {
          type: 'color', class: 'pab-color-pick', title: 'Chọn màu: ' + f.label, 'aria-label': f.label,
          oninput: function () {
            state.theme.page.colors[f.key] = safePageHex(picker.value, PAGE_THEME_PRESETS.darkGray[f.key]);
            state.theme.page.mode = 'custom';
            applyPageTheme(false);
            persistTheme();
            syncThemeUI(picker);
          }
        });
        const hexIn = h('input', {
          type: 'text', class: 'pab-pg-hex', maxlength: '7', spellcheck: 'false', 'aria-label': f.label + ' hex',
          oninput: function () {
            const v = hexIn.value.trim();
            if (/^#[0-9a-f]{6}$/i.test(v)) {
              state.theme.page.colors[f.key] = v.toLowerCase();
              state.theme.page.mode = 'custom';
              applyPageTheme(false);
              persistTheme();
              syncThemeUI(hexIn);
            }
          },
          onchange: function () { syncThemeUI(); }
        });
        tu.pgInputs[f.key] = { picker: picker, hex: hexIn };
        fieldsWrap.appendChild(h('div', { class: 'pab-pg-row' },
          picker,
          h('span', { class: 'pab-rgb-lbl', text: f.label, title: f.label }),
          hexIn
        ));
      });
      const resetGrpBtn = h('button', {
        type: 'button', class: 'pab-btn pab-small',
        title: 'Khôi phục nhóm "' + grp.title + '" về preset Dark Mode',
        onclick: function (e) {
          e.preventDefault();
          e.stopPropagation();
          grp.fields.forEach(function (f) {
            state.theme.page.colors[f.key] = PAGE_THEME_PRESETS.darkGray[f.key];
          });
          commitPageTheme(false);
          setStatus('Đã khôi phục màu nhóm: ' + grp.title);
        }
      }, 'Khôi phục nhóm');
      pgGroupsWrap.appendChild(h('details', { class: 'pab-pg-group' },
        h('summary', {}, h('span', { text: grp.title }), resetGrpBtn),
        fieldsWrap
      ));
    });

    const resetAllPageBtn = h('button', {
      type: 'button', class: 'pab-btn pab-small',
      onclick: function () {
        state.theme.page.colors = clonePageColors(PAGE_THEME_PRESETS.darkGray);
        state.theme.page.mode = 'dark';
        state.theme.page.bg = sanitizePageBg({});
        state.pageBgData = '';
        state.pageBgStatus = '';
        persistPageBgData('');
        commitPageTheme(false);
        setStatus('Đã khôi phục bảng màu & ảnh nền trang về preset Dark Mode mặc định.');
      }
    }, 'Khôi phục toàn bộ màu & nền trang');

    const loadDarkPresetBtn = h('button', {
      type: 'button', class: 'pab-btn pab-small',
      onclick: function () {
        state.theme.page.colors = clonePageColors(PAGE_THEME_PRESETS.darkGray);
        state.theme.page.mode = 'custom';
        commitPageTheme(false);
        setStatus('Đã nạp preset Dark Mode (xám tối + xanh) làm nền để chỉnh tiếp.');
      }
    }, 'Nạp preset Dark Mode');

    // Ảnh nền TRANG EDUNEXT
    tu.pgBgFile = h('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: function () {
        const file = tu.pgBgFile.files && tu.pgBgFile.files[0];
        tu.pgBgFile.value = '';
        if (!file) return;
        setStatus('Đang nén ảnh nền trang...');
        compressPageBgImageFile(file).then(function (res) {
          state.pageBgData = res.dataUrl;
          persistPageBgData(res.dataUrl);
          state.theme.page.bg.type = 'local';
          state.theme.page.bg.source = '';
          if (state.theme.page.mode === 'off') state.theme.page.mode = 'custom';
          const kb = Math.round(res.bytes / 1024);
          state.pageBgStatus = 'Ảnh local: ' + kb + ' KB' + (res.compressed ? ' (đã nén)' : '') +
            (res.bytes <= PAGE_BG_PROFILE_MAX_BYTES ? ' · Đủ nhỏ để lưu kèm JSON profile.' : ' · >300 KB nên chỉ lưu cục bộ.');
          commitPageTheme(false);
          setStatus('Đã áp dụng ảnh nền trang (' + kb + ' KB).');
        }).catch(function (e) {
          state.pageBgStatus = 'Lỗi ảnh: ' + ((e && e.message) || e);
          syncThemeUI();
          setStatus(state.pageBgStatus);
        });
      }
    });
    tu.pgBgUrl = h('input', {
      type: 'text', class: 'pab-in', spellcheck: 'false', autocomplete: 'off',
      placeholder: 'Link ảnh nền trang (chỉ nhận https://...) rồi Enter',
      'aria-label': 'Link ảnh nền trang EduNext',
      onchange: function () {
        const v = tu.pgBgUrl.value.trim();
        if (!v) {
          state.theme.page.bg.type = 'none';
          state.theme.page.bg.source = '';
          state.pageBgData = '';
          state.pageBgStatus = '';
          persistPageBgData('');
          commitPageTheme(false);
          return;
        }
        if (!/^https:\/\//i.test(v)) {
          state.pageBgStatus = 'Link ảnh nền trang bắt buộc dùng https://';
          syncThemeUI();
          setStatus(state.pageBgStatus);
          return;
        }
        state.theme.page.bg.type = 'url';
        state.theme.page.bg.source = v;
        state.pageBgData = '';
        persistPageBgData('');
        if (state.theme.page.mode === 'off') state.theme.page.mode = 'custom';
        commitPageTheme(true);
      }
    });
    tu.pgBgClearBtn = h('button', {
      type: 'button', class: 'pab-btn pab-small',
      onclick: function () {
        state.theme.page.bg.type = 'none';
        state.theme.page.bg.source = '';
        state.pageBgData = '';
        state.pageBgStatus = '';
        if (tu.pgBgUrl) tu.pgBgUrl.value = '';
        persistPageBgData('');
        commitPageTheme(false);
        setStatus('Đã xóa ảnh nền trang EduNext.');
      }
    }, 'Xóa ảnh nền');
    tu.pgBgPreviewImg = h('div', { class: 'pab-bg-preview-img' });
    tu.pgBgPreviewLbl = h('span', { text: 'Chưa chọn ảnh nền trang' });
    tu.pgBgStatusEl = h('small', { class: 'pab-meta', text: '' });

    const pgOverlayColor = h('input', {
      type: 'color', class: 'pab-color-pick', title: 'Màu lớp phủ mờ lên ảnh nền', 'aria-label': 'Màu lớp phủ ảnh nền',
      oninput: function () {
        state.theme.page.colors.overlayColor = safePageHex(pgOverlayColor.value, '#121212');
        state.theme.page.mode = 'custom';
        applyPageTheme(false);
        persistTheme();
        syncThemeUI(pgOverlayColor);
      }
    });
    tu.pgOverlayColor = pgOverlayColor;

    const makePgSlider = function (label, min, max, unit, prop) {
      const valEl = h('span', { class: 'pab-slider-val', text: '' });
      const rng = h('input', {
        type: 'range', min: String(min), max: String(max), step: '1', 'aria-label': label,
        oninput: function () {
          state.theme.page.bg[prop] = clampNum(rng.value, min, max, PAGE_BG_DEFAULTS[prop]);
          if (state.theme.page.mode === 'off') state.theme.page.mode = 'custom';
          applyPageTheme(false);
          persistTheme();
          syncThemeUI(rng);
        }
      });
      return { row: h('div', { class: 'pab-slider-row' }, h('span', { text: label }), rng, valEl), range: rng, val: valEl, unit: unit };
    };
    tu.pgSliders.overlayOpacity = makePgSlider('Lớp phủ mờ trên ảnh', 0, 95, '%', 'overlayOpacity');
    tu.pgSliders.surfaceOpacity = makePgSlider('Độ đục card & panel', 35, 100, '%', 'surfaceOpacity');
    tu.pgSliders.blur = makePgSlider('Độ mờ ảnh nền (Blur)', 0, 24, 'px', 'blur');

    tu.pgBgSize = h('select', {
      class: 'pab-select', 'aria-label': 'Kiểu hiển thị ảnh nền',
      onchange: function () { state.theme.page.bg.size = tu.pgBgSize.value === 'contain' ? 'contain' : 'cover'; commitPageTheme(false); }
    }, h('option', { value: 'cover', text: 'Fill kín (cover)' }), h('option', { value: 'contain', text: 'Vừa khung (contain)' }));

    tu.pgBgPos = h('select', {
      class: 'pab-select', 'aria-label': 'Vị trí ảnh nền',
      onchange: function () { state.theme.page.bg.position = tu.pgBgPos.value; commitPageTheme(false); }
    }, PAGE_BG_POSITIONS.map(function (p) { return h('option', { value: p.value, text: p.label }); }));

    tu.pgBgAttach = h('select', {
      class: 'pab-select', 'aria-label': 'Cuộn ảnh nền',
      onchange: function () { state.theme.page.bg.attachment = tu.pgBgAttach.value === 'scroll' ? 'scroll' : 'fixed'; commitPageTheme(false); }
    }, h('option', { value: 'fixed', text: 'Cố định (fixed)' }), h('option', { value: 'scroll', text: 'Cuộn theo trang (scroll)' }));

    const pgBgBox = h('div', { class: 'pab-bg-box' },
      h('div', { class: 'pab-theme-title' }, h('span', { text: 'Ảnh nền trang EduNext' }), h('span', { class: 'pab-meta', text: 'Tối đa 700 KB (local)' })),
      h('div', { class: 'pab-bg-row' },
        tu.pgBgFile,
        h('button', { type: 'button', class: 'pab-btn pab-small pab-primary', onclick: function () { tu.pgBgFile.click(); } }, 'Chọn ảnh từ máy'),
        tu.pgBgClearBtn,
        h('span', { class: 'pab-meta', text: 'Màu phủ:' }),
        pgOverlayColor
      ),
      tu.pgBgUrl,
      tu.pgBgStatusEl,
      h('div', { class: 'pab-bg-preview' }, tu.pgBgPreviewImg, tu.pgBgPreviewLbl),
      tu.pgSliders.overlayOpacity.row,
      tu.pgSliders.surfaceOpacity.row,
      tu.pgSliders.blur.row,
      h('div', { class: 'pab-pg-opts' }, tu.pgBgSize, tu.pgBgPos),
      tu.pgBgAttach
    );

    tu.pgCustomWrap = h('div', { class: 'pab-custom-wrap', hidden: true },
      h('div', { class: 'pab-actions' }, loadDarkPresetBtn, resetAllPageBtn),
      pgGroupsWrap,
      pgBgBox
    );

    const pagePane = h('div', { class: 'pab-pg-pane' },
      pgSeg,
      h('small', { class: 'pab-meta', text: 'Dark Mode dùng xám tối trung tính (#121212–#2a2a2a) + nhấn xanh dịu (#3b82f6). Luôn bảo vệ <canvas>, <img>, <video> (không dùng filter invert).' }),
      tu.pgCustomWrap
    );

    tu.tabBtns.page = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setActiveTab('page'); } }, 'Trang EduNext');
    tu.tabBtns.popup = h('button', { type: 'button', class: 'pab-btn', onclick: function () { setActiveTab('popup'); } }, 'Popup Scanner');
    tu.pagePane = pagePane;
    tu.popupPane = popupPane;

    tu.box = h('div', { class: 'pab-theme-box' },
      h('div', { class: 'pab-theme-title' },
        h('span', { text: 'Tùy chỉnh giao diện (Theme Editor)' }),
        h('span', { class: 'pab-meta', text: 'Lưu & áp dụng tức thì' })
      ),
      h('div', { class: 'pab-theme-tabs' }, tu.tabBtns.page, tu.tabBtns.popup),
      profBox,
      pagePane,
      popupPane
    );
    syncThemeUI();
    return tu.box;
  }

  function syncThemeUI(skipInputEl) {
    const tu = ui.theme;
    if (!tu) return;
    const t = state.theme || sanitizeTheme({});
    const p = t.page || sanitizePageTheme({});
    if (tu.tabBtns) {
      if (tu.tabBtns.page) tu.tabBtns.page.classList.toggle('pab-seg-on', tu.activeTab === 'page');
      if (tu.tabBtns.popup) tu.tabBtns.popup.classList.toggle('pab-seg-on', tu.activeTab === 'popup');
    }
    if (tu.pagePane) tu.pagePane.hidden = tu.activeTab !== 'page';
    if (tu.popupPane) tu.popupPane.hidden = tu.activeTab !== 'popup';

    ['dark', 'light', 'custom'].forEach(function (m) {
      if (tu.modeBtns[m]) tu.modeBtns[m].classList.toggle('pab-seg-on', t.mode === m);
    });
    if (tu.customWrap) tu.customWrap.hidden = t.mode !== 'custom';

    // Đồng bộ tab Trang EduNext
    ['off', 'dark', 'custom'].forEach(function (m) {
      if (tu.pgModeBtns && tu.pgModeBtns[m]) tu.pgModeBtns[m].classList.toggle('pab-seg-on', p.mode === m);
    });
    if (tu.pgCustomWrap) tu.pgCustomWrap.hidden = p.mode !== 'custom';
    if (tu.pgInputs) {
      Object.keys(tu.pgInputs).forEach(function (k) {
        const pair = tu.pgInputs[k];
        const hex = safePageHex(p.colors && p.colors[k], PAGE_THEME_PRESETS.darkGray[k]);
        if (pair.picker !== skipInputEl) pair.picker.value = hex;
        if (pair.hex !== skipInputEl && document.activeElement !== pair.hex) pair.hex.value = hex.toUpperCase();
      });
    }
    if (tu.pgOverlayColor && tu.pgOverlayColor !== skipInputEl) {
      tu.pgOverlayColor.value = safePageHex(p.colors && p.colors.overlayColor, '#121212');
    }
    if (tu.pgBgUrl && document.activeElement !== tu.pgBgUrl) {
      tu.pgBgUrl.value = p.bg.type === 'url' ? (p.bg.source || '') : '';
    }
    if (tu.pgBgPreviewImg) {
      const safePgBg = resolvePageBgSource(p, false);
      tu.pgBgPreviewImg.style.backgroundImage = safePgBg ? 'url("' + safePgBg + '")' : 'none';
      tu.pgBgPreviewImg.style.backgroundSize = p.bg.size === 'contain' ? 'contain' : 'cover';
      tu.pgBgPreviewImg.style.backgroundPosition = p.bg.position || 'center center';
      tu.pgBgPreviewImg.style.filter = 'blur(' + (p.bg.blur || 0) + 'px)';
      tu.pgBgPreviewImg.style.opacity = String(1 - (p.bg.overlayOpacity == null ? 55 : p.bg.overlayOpacity) / 100);
      if (tu.pgBgPreviewLbl) {
        tu.pgBgPreviewLbl.textContent = safePgBg
          ? (p.bg.type === 'local' ? 'Ảnh nền local đang áp dụng' : 'Ảnh nền HTTPS đang áp dụng')
          : 'Chưa chọn ảnh nền trang';
      }
    }
    if (tu.pgBgStatusEl) tu.pgBgStatusEl.textContent = state.pageBgStatus || '';
    if (tu.pgSliders) {
      ['overlayOpacity', 'surfaceOpacity', 'blur'].forEach(function (k) {
        const s = tu.pgSliders[k];
        if (!s) return;
        const val = p.bg[k] == null ? PAGE_BG_DEFAULTS[k] : p.bg[k];
        if (s.range !== skipInputEl) s.range.value = String(val);
        s.val.textContent = val + s.unit;
      });
    }
    if (tu.pgBgSize) tu.pgBgSize.value = p.bg.size === 'contain' ? 'contain' : 'cover';
    if (tu.pgBgPos) tu.pgBgPos.value = p.bg.position || 'center center';
    if (tu.pgBgAttach) tu.pgBgAttach.value = p.bg.attachment === 'scroll' ? 'scroll' : 'fixed';

    // Đồng bộ danh sách Hồ sơ giao diện
    if (tu.profSelect) {
      const profiles = state.themeProfiles || [];
      const activeProf = findThemeProfile(t.activeProfileId);
      if (t.activeProfileId && !activeProf) t.activeProfileId = '';
      tu.profSelect.textContent = '';
      tu.profSelect.appendChild(h('option', { value: '', text: profiles.length ? '-- Chọn hồ sơ đã lưu (' + profiles.length + ') --' : '-- Chưa có hồ sơ nào được lưu --' }));
      profiles.forEach(function (p) {
        tu.profSelect.appendChild(h('option', { value: p.id, text: p.name + (p.bgImage ? ' 🖼' : '') }));
      });
      tu.profSelect.value = (t.mode === 'custom' && activeProf) ? activeProf.id : '';
      if (tu.profName && document.activeElement !== tu.profName) {
        if (t.mode === 'custom' && activeProf && !tu.profName.value) tu.profName.value = activeProf.name;
      }
      if (tu.profUpdateBtn) tu.profUpdateBtn.disabled = !(t.mode === 'custom' && activeProf);
      if (tu.profDeleteBtn) tu.profDeleteBtn.disabled = !(t.mode === 'custom' && activeProf);
      if (tu.profExportAllBtn) tu.profExportAllBtn.disabled = !profiles.length;
      if (tu.profCountMeta) tu.profCountMeta.textContent = profiles.length + '/' + MAX_THEME_PROFILES + ' hồ sơ';
    }

    const activeField = THEME_COLOR_FIELDS.find(function (f) { return f.key === tu.activeKey; }) || THEME_COLOR_FIELDS[0];
    const activeRgb = t.colors[activeField.key] || THEME_PRESETS.dark[activeField.key];
    tu.rgbTitle.textContent = 'Đang chỉnh: ' + activeField.label;
    tu.rgbCode.textContent = 'rgb(' + activeRgb.join(', ') + ') · ' + rgbToHex(activeRgb).toUpperCase();
    tu.sliders.forEach(function (s, idx) {
      s.range.value = String(activeRgb[idx]);
      s.val.textContent = String(activeRgb[idx]);
    });

    THEME_COLOR_FIELDS.forEach(function (f) {
      const r = tu.rows[f.key];
      const rgb = t.colors[f.key] || THEME_PRESETS.dark[f.key];
      r.row.classList.toggle('pab-rgb-sel', f.key === activeField.key);
      r.picker.value = rgbToHex(rgb);
      r.inputs.forEach(function (inp, idx) {
        if (inp !== skipInputEl) inp.value = String(rgb[idx]);
      });
    });

    const safeBg = safeCssBgUrl(t.bgImage);
    if (tu.bgUrl && document.activeElement !== tu.bgUrl) {
      tu.bgUrl.value = /^https?:\/\//i.test(t.bgImage || '') ? t.bgImage : '';
    }
    tu.bgPreviewImg.style.backgroundImage = safeBg ? 'url("' + safeBg + '")' : 'none';
    tu.bgPreviewImg.style.filter = 'blur(' + (t.bgBlur || 0) + 'px)';
    tu.bgPreviewImg.style.opacity = String((t.bgOpacity == null ? 45 : t.bgOpacity) / 100);
    tu.bgPreviewLbl.textContent = safeBg
      ? (/^data:image\//i.test(t.bgImage) ? 'Ảnh từ máy (đang fill kín khung)' : 'Ảnh từ liên kết (đang fill kín khung)')
      : 'Chưa chọn ảnh nền';

    tu.bgBlur.range.value = String(t.bgBlur || 0);
    tu.bgBlur.val.textContent = (t.bgBlur || 0) + 'px';
    tu.bgOpacity.range.value = String(t.bgOpacity == null ? 45 : t.bgOpacity);
    tu.bgOpacity.val.textContent = (t.bgOpacity == null ? 45 : t.bgOpacity) + '%';
    tu.panelAlpha.range.value = String(t.panelAlpha == null ? 80 : t.panelAlpha);
    tu.panelAlpha.val.textContent = (t.panelAlpha == null ? 80 : t.panelAlpha) + '%';
  }

  // Dựng một ô cài đặt từ SETTINGS_SCHEMA (dùng cho cả mục Cài đặt lẫn "Cài đặt prompt nâng cao" trong Prompt Editor).
  function buildField(f) {
    const id = ROOT_ID + '-' + f.key;
    let input, node;
    if (f.type === 'bool') {
      input = h('input', { type: 'checkbox', id: id });
      node = h('div', { class: 'pab-check' }, input, h('label', { for: id, text: f.label }));
    } else {
      input = f.type === 'textarea'
        ? h('textarea', { class: 'pab-ta', id: id, rows: 4, spellcheck: 'false' })
        : h('input', { class: 'pab-in', id: id, type: f.type === 'number' ? 'number' : 'text', spellcheck: 'false', autocomplete: 'off' });
      node = h('div', { class: 'pab-field' }, h('label', { for: id, text: f.label }), input, h('small', { text: f.help }));
    }
    ui.fields[f.key] = input;
    return node;
  }
  // Cài đặt: hộp thoại giống Prompt Editor. Nút Lưu / Khôi phục nằm ở chân hộp thoại để luôn thấy dù danh sách dài.
  function buildSettings() {
    const themeSection = buildThemeSection();
    const form = h('div', { class: 'pab-form' });
    SETTINGS_SCHEMA.forEach(function (f) {
      if (!isPromptKey(f.key) && f.key !== 'debugMode' && f.key !== 'debug') form.appendChild(buildField(f));
    });
    const debugModeSchema = SETTINGS_SCHEMA.filter(function (f) { return f.key === 'debugMode'; })[0];
    const debugLogSchema = SETTINGS_SCHEMA.filter(function (f) { return f.key === 'debug'; })[0];
    const debugModeField = buildField(debugModeSchema);
    const debugLogField = buildField(debugLogSchema);
    const debugSection = h('details', { class: 'pab-adv pab-debug-settings' },
      h('summary', { text: 'Debug mode' }),
      h('div', { class: 'pab-adv-body' }, debugModeField, debugLogField));
    ui.fields.debugMode.addEventListener('change', syncDebugSettingsForm);
    syncDebugSettingsForm();
    const body = h('div', { class: 'pab-dialog-body' },
      themeSection,
      form,
      debugSection,
      h('p', { class: 'pab-help', text: 'Đổi selector xong hãy bấm Lưu rồi bấm Quét để thử. Để trống một selector để quay lại tự dò. Selector phải là CSS hợp lệ (querySelector). Các cài đặt về prompt/ngữ cảnh nằm trong Prompt Editor.' }));
    return makeModal('set', 'Cài đặt (Settings)', body, {
      opener: 'settings',
      actions: [
        button('resetSettings', 'Khôi phục mặc định', 'Reset settings: về cài đặt mặc định', safe('Khôi phục', resetSettings)),
        button('saveSettings', 'Lưu', 'Lưu cài đặt', safe('Lưu cài đặt', function () { return saveSettingsFromForm(MAIN_KEYS); }), 'pab-primary')
      ]
    });
  }

  // ---- Prompt Editor: hộp thoại chứa Môn học, Câu hỏi, Đáp án, Ngữ cảnh và cài đặt prompt nâng cao ----
  // Các ô (ui.subject / ui.question / ui.answer / ui.context / ui.response / ui.ctxView) được tạo một lần ở buildUI và sống
  // cả khi hộp thoại đóng (chỉ bị ẩn), nên mọi chỗ khác đọc/ghi ui.question.value... vẫn hoạt động như trước.
  function buildPromptEditor() {
    const advBody = h('div', { class: 'pab-adv-body' });
    SETTINGS_SCHEMA.forEach(function (f) { if (isPromptKey(f.key)) advBody.appendChild(buildField(f)); });
    advBody.appendChild(h('div', { class: 'pab-actions' },
      button('promptSave', 'Lưu cài đặt prompt', 'Lưu các cài đặt prompt nâng cao', safe('Lưu cài đặt prompt', function () { return saveSettingsFromForm(PROMPT_KEYS); }), 'pab-primary')));
    advBody.appendChild(h('p', { class: 'pab-help', text: 'Môn học và Ngữ cảnh tự lưu khi bạn rời khỏi ô. Phần cài đặt nâng cao này cần bấm \"Lưu cài đặt prompt\".' }));

    const body = h('div', { class: 'pab-dialog-body' },
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Môn học / chủ đề (Subject)' }),
          h('span', { class: 'pab-tools' },
            button('subjScan', 'Quét môn', 'Quét môn học và bài đang học từ đường dẫn trên trang', safe('Quét môn', scanSubjectNow), 'pab-small'),
            button('subjClear', 'Xoá', 'Xoá môn/chủ đề đã nhập tay', safe('Xoá môn học', clearSubjectInput), 'pab-small'))),
        ui.subject, ui.subjMeta),
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Câu hỏi (Question prompt)' }),
          h('span', { class: 'pab-tools' },
            button('copyPrompt', 'Chép prompt', 'Sao chép prompt đầy đủ gửi AI (gồm cả ngữ cảnh)', safe('Chép prompt', copyPrompt), 'pab-small'))),
        ui.question, ui.qMeta),
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Đáp án (Answer prompt)' }),
          h('span', { class: 'pab-tools' },
            button('copyA', 'Chép đáp án', 'Copy answer: sao chép đáp án', safe('Chép đáp án', copyAnswer), 'pab-small'))),
        ui.answer, ui.aMeta,
        h('details', {}, h('summary', { text: 'Phản hồi đầy đủ của AI' }), ui.response)),
      h('div', { class: 'pab-sec' },
        h('div', { class: 'pab-sec-head' }, h('span', { text: 'Ngữ cảnh (Context)' }),
          h('span', { class: 'pab-tools' },
            button('ctxSave', 'Lưu', 'Lưu ngữ cảnh cho trang này', safe('Lưu ngữ cảnh', saveContextNow), 'pab-small'),
            button('ctxPreview', 'Xem trước', 'Xem ngữ cảnh sẽ được gửi kèm Gemini cho câu hỏi hiện tại', safe('Xem trước ngữ cảnh', previewContext), 'pab-small'),
            button('ctxClear', 'Xoá', 'Xoá ngữ cảnh tự dán của trang này', safe('Xoá ngữ cảnh', clearContext), 'pab-small'))),
        ui.context, ui.ctxMeta,
        h('details', {}, h('summary', { text: 'Ngữ cảnh sẽ gửi kèm Gemini' }), ui.ctxView)),
      h('details', { class: 'pab-adv' },
        h('summary', { text: 'Cài đặt prompt nâng cao (Advanced prompt settings)' }),
        advBody));

    return makeModal('pe', 'Prompt Editor', body, { opener: 'promptEditor' });
  }
  function openPromptEditor(focusKey) {
    renderSettingsForm(PROMPT_KEYS);
    openModal('pe', focusKey === 'context' ? ui.context : ui.subject);
    if (focusKey === 'context') { try { ui.context.scrollIntoView({ block: 'nearest' }); } catch (_) { /* không quan trọng */ } }
  }
  function openSettings() {
    renderSettingsForm(MAIN_KEYS);
    syncThemeUI();
    const tBtn = ui.theme && ui.theme.modeBtns && state.theme && ui.theme.modeBtns[state.theme.mode];
    openModal('set', tBtn || ui.fields[MAIN_KEYS[0]]);
  }

  // ---- Hộp thoại dùng chung (Prompt Editor, Cài đặt, Gemini API) ----
  // Mỗi hộp thoại = lớp phủ + khung: đầu (tiêu đề + nút đóng), thân (body do nơi gọi dựng), chân (trạng thái + nút hành động + Đóng).
  // Chỉ một hộp thoại mở một lúc. Esc, bấm ra ngoài hoặc nút Đóng sẽ đóng; Tab xoay vòng trong hộp thoại.
  // Các ô nhập sống cả khi hộp thoại đóng (chỉ bị ẩn), nên mọi chỗ khác đọc/ghi ui.question.value... vẫn hoạt động như trước.
  const MODALS = {};
  function makeModal(id, title, body, opts) {
    opts = opts || {};
    const titleId = ROOT_ID + '-' + id + '-title';
    const status = h('div', { class: 'pab-meta pab-modal-status', role: 'status', 'aria-live': 'polite' });
    const dialog = h('div', { class: 'pab-dialog' + (opts.cls ? ' ' + opts.cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('div', { class: 'pab-dialog-head' },
        h('span', { class: 'pab-dialog-title', id: titleId, text: title }),
        button(id + 'Close', '✕', 'Đóng ' + title + ' (Esc)', function () { closeModal(id); }, 'pab-small')),
      body,
      h('div', { class: 'pab-dialog-foot' },
        status,
        opts.actions || [],
        button(id + 'Done', 'Đóng', 'Đóng ' + title + ' (Esc)', function () { closeModal(id); }, opts.actions ? '' : 'pab-primary')));
    const overlay = h('div', { class: 'pab-modal', hidden: true }, dialog);
    // mousedown (không phải click): kéo bôi đen chữ từ trong ô ra ngoài rồi thả chuột sẽ không làm đóng hộp thoại.
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeModal(id); });
    overlay.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(id); }
      else if (e.key === 'Tab') trapTab(e, dialog);
    });
    MODALS[id] = { id: id, overlay: overlay, dialog: dialog, status: status, opener: opts.opener || '' };
    return MODALS[id];
  }
  function openModal(id, focusEl) {
    const m = MODALS[id];
    if (!m) return;
    closeAllModals({ restoreFocus: false });
    showPanel();
    renderAll();
    m.overlay.hidden = false;
    try { if (focusEl) focusEl.focus({ preventScroll: true }); } catch (_) { /* không quan trọng */ }
  }
  function closeModal(id, opts) {
    const m = MODALS[id];
    if (!m || m.overlay.hidden) return;
    const a = document.activeElement;
    if (a && m.overlay.contains(a) && typeof a.blur === 'function') a.blur();   // blur kích hoạt "change" nên chữ đang sửa dở vẫn được lưu
    m.overlay.hidden = true;
    if (!opts || opts.restoreFocus !== false) { try { ui.buttons[m.opener].focus({ preventScroll: true }); } catch (_) { /* không quan trọng */ } }
  }
  function closeAllModals(opts) {
    Object.keys(MODALS).forEach(function (id) { closeModal(id, opts); });
  }
  // Giữ phím Tab xoay vòng trong hộp thoại (không nhảy ra trang phía sau lớp phủ).
  function trapTab(e, dialog) {
    const list = Array.prototype.filter.call(dialog.querySelectorAll('button, input, textarea, select, summary'),
      function (el) { return !el.disabled && el.getClientRects().length > 0; });
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1], cur = document.activeElement;
    if (e.shiftKey && (cur === first || !dialog.contains(cur))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (cur === last || !dialog.contains(cur))) { e.preventDefault(); first.focus(); }
  }

  // keys: mảng khoá cần hiển thị lại / đọc; bỏ trống = tất cả.
  function renderSettingsForm(keys) {
    SETTINGS_SCHEMA.forEach(function (f) {
      if (keys && keys.indexOf(f.key) === -1) return;
      const el = ui.fields[f.key];
      if (!el) return;
      if (f.type === 'bool') el.checked = !!state.settings[f.key];
      else el.value = String(state.settings[f.key]);
    });
    syncDebugSettingsForm();
  }
  function syncDebugSettingsForm() {
    const row = ui.fields.debug && ui.fields.debug.closest('.pab-check');
    const enabled = !!(ui.fields.debugMode && ui.fields.debugMode.checked);
    if (row) row.hidden = !enabled;
  }
  function saveSettingsFromForm(keys) {
    const only = Array.isArray(keys) ? keys : null;
    const raw = Object.assign({}, state.settings);     // phần ngoài nhóm đang lưu (mục Cài đặt / Prompt Editor) giữ nguyên
    const errors = [];
    SETTINGS_SCHEMA.forEach(function (f) {
      if (only && only.indexOf(f.key) === -1) return;
      const el = ui.fields[f.key];
      raw[f.key] = f.type === 'bool' ? el.checked : (f.type === 'number' ? Number(el.value) : el.value);
      if (f.type === 'selector' && String(raw[f.key]).trim()) {
        const bad = validateSelector(String(raw[f.key]).trim());
        if (bad) errors.push(f.label + ': ' + bad);
      }
    });
    if (errors.length) { setStatus('Chưa lưu. ' + errors[0]); log(errors.join(' | '), 'warn'); return false; }
    state.settings = sanitizeSettings(raw);
    labelCache = { key: '', val: null };
    renderSettingsForm(only);                   // hiển thị lại giá trị đã được chuẩn hoá/kẹp khoảng
    const ok = persistSettings();
    setStatus(ok ? 'Đã lưu cài đặt.' : 'Không lưu được (GM_setValue không khả dụng): cài đặt chỉ áp dụng trong phiên này.');
    log('Đã áp dụng cài đặt' + (state.settings.debug ? ' (debug bật, ' + location.hostname + ')' : '') + '.');
    return ok;
  }
  async function resetSettings() {
    const res = await askConfirm('Khôi phục cài đặt mặc định?', 'Mọi selector, tuỳ chọn và giao diện (popup & trang EduNext) sẽ về mặc định. Preset Dark Mode vẫn được giữ nguyên.', 'Khôi phục');
    if (res !== 'ok') { setStatus('Đã hủy khôi phục cài đặt.'); openSettings(); return; }
    state.settings = sanitizeSettings({});
    state.theme = sanitizeTheme({});
    state.pageBgData = '';
    state.pageBgStatus = '';
    labelCache = { key: '', val: null };
    persistSettings();
    persistTheme();
    persistPageBgData('');
    applyTheme();
    applyPageTheme(false);
    renderSettingsForm();
    syncThemeUI();
    setStatus('Đã khôi phục cài đặt và giao diện mặc định.');
    openSettings();                              // hộp Cài đặt đã đóng để lộ khung xác nhận: mở lại với giá trị mặc định
  }

  // ---- Xác nhận -------------------------------------------------------------
  // Trả về 'ok' | 'cancel' | 'stale' (câu hỏi đổi khi đang chờ) | 'replaced'.
  function askConfirm(title, body, okText) {
    settleConfirm('replaced');
    return new Promise(function (resolve) {
      state.pendingConfirm = { resolve: resolve };
      ui.confirmTitle.textContent = title;
      ui.confirmBody.textContent = truncate(body, 600);
      ui.confirmOk.textContent = okText || 'Xác nhận';
      closeAllModals({ restoreFocus: false });   // khung xác nhận nằm ở màn hình chính, không để lớp phủ che
      ui.confirmBox.hidden = false;
      ui.root.hidden = false;
      ui.body.hidden = false;
      try { ui.confirmBox.scrollIntoView({ block: 'nearest' }); ui.confirmOk.focus({ preventScroll: true }); } catch (_) { /* không quan trọng */ }
    });
  }
  function settleConfirm(result) {
    const p = state.pendingConfirm;
    if (!p) return;
    state.pendingConfirm = null;
    ui.confirmBox.hidden = true;
    p.resolve(result);
  }

  // ---- Kéo thả bằng pointer events (chỉ gắn vào header, không gắn lên document) --------
  function placePanel(panel, left, top) {
    const maxL = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxT = Math.max(0, window.innerHeight - panel.offsetHeight);
    panel.style.left = Math.min(Math.max(0, left), maxL) + 'px';
    panel.style.top = Math.min(Math.max(0, top), maxT) + 'px';
  }
  function initDrag(handle, panel) {
    let drag = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button, input, textarea, select, a')) return;
      const r = panel.getBoundingClientRect();
      // Lần kéo đầu: chuyển từ neo bottom/right sang left/top.
      panel.style.left = r.left + 'px'; panel.style.top = r.top + 'px';
      panel.style.right = 'auto'; panel.style.bottom = 'auto';
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { handle.setPointerCapture(e.pointerId); } catch (_) { /* vẫn kéo được */ }
      e.preventDefault();          // tránh bắt đầu bôi đen chữ
    });
    handle.addEventListener('pointermove', function (e) {
      if (drag && e.pointerId === drag.id) placePanel(panel, e.clientX - drag.dx, e.clientY - drag.dy);
    });
    const end = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      try { handle.releasePointerCapture(e.pointerId); } catch (_) { /* đã nhả */ }
      drag = null;
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('lostpointercapture', function () { drag = null; });
  }
  function onResize() {
    if (ui.root && ui.root.style.left) placePanel(ui.root, parseFloat(ui.root.style.left) || 0, parseFloat(ui.root.style.top) || 0);
  }
  function showPanel() { if (ui.root) { ui.root.hidden = false; ui.body.hidden = false; } }
  function togglePanel() { if (ui.root) ui.root.hidden = !ui.root.hidden; }


  // ===========================================================================
  // §14  VÒNG AFK & LUỒNG CÔNG VIỆC
  // ===========================================================================
  // Dữ liệu của MỘT lần chạy AFK (tạo mới mỗi lần bấm Bắt đầu, và mỗi khi sang bài mới).
  function newAfkRun() {
    return {
      count: 0,                      // số câu đã trả lời trong lần chạy này
      cur: null,                     // câu đang theo dõi: { hash, el, ts (lần đổi chữ cuối), answered, answeredTs }
      tries: new Map(),              // hash -> số lần đã trả lời câu này
      given: new Map(),              // hash -> các đáp án đã gửi (nếu chatbot hỏi lại thì coi là chưa đúng)
      redo: new Map(),               // [v1.1.0] hash -> số lần đã tự làm lại sau khi bị phản bác (quá maxSameQuestionTries)
      lastSent: null,                // câu + đáp án cuối đã gửi thành công; dùng cho verify khi Edunext phản bác
      qa: [],                        // [v0.0.3] các cặp { q, a } đã trả lời trong bài này (đưa vào ngữ cảnh)
      lastStatus: '',
      readyDone: state.readyDone,    // các lời hỏi "sẵn sàng" đã trả lời (theo nút chữ trong trang; dùng chung giữa các lần chạy)
      readyWatch: null,              // { node, text, ts }: lời hỏi đang đợi chữ đứng yên
      readyTs: state.readyTsLast,    // lần trả lời "sẵn sàng" gần nhất
      readyCount: 0,
      ignored: new Set(),            // hash các vùng Gemini báo "thiếu câu hỏi": không hỏi lại, không gửi vào chat
      staleTs: 0,                    // [v0.0.6] lúc bắt đầu đợi vì thẻ câu hỏi mới nhất đã được trả lời / chatbot đang bận (0 = không đợi)
      noQTs: 0,                      // [v0.0.7] lúc bắt đầu không thấy câu hỏi (để ghi chẩn đoán)
      diagKey: '', diagTs: 0,        // [v0.0.7] chẩn đoán gần nhất (không ghi lặp)
      fromNav: false,                // [v0.0.3] bài này được mở bằng chuyển bài tự động (hoặc sau khi trang tải lại lúc chuyển bài)
      lessonStartTs: Date.now(),     // lúc bắt đầu theo dõi bài này
      nav: null                      // { fromUrl, ts, endNode, changedTs }: đã bấm "Bài tiếp theo", đang đợi trang đổi
    };
  }
  function setAfkStatus(msg) {
    const a = state.afk;
    if (!a || a.lastStatus === msg) return;      // không ghi đè/ghi lặp cùng một dòng trạng thái mỗi nhịp
    a.lastStatus = msg;
    setStatus(msg);
  }

  // ---- Câu hỏi mới: xoá toàn bộ trạng thái của câu cũ ---------------------------
  function handleNewQuestion(found, hash) {
    settleConfirm('stale');                       // không giữ hộp xác nhận cũ sang câu mới
    state.waitToken++;                            // huỷ yêu cầu Gemini của câu cũ
    state.scannedHash = hash;
    state.questionEl = found.el;
    state.fullResponse = '';
    state.answerSource = '';
    state.answerUncertain = false;
    state.answerEdited = false;
    state.questionInfo = found.source === 'selector' ? 'từ selector' : (found.source === 'loose' ? 'quét dự phòng' : 'tự dò');
    ui.question.value = found.text;
    ui.answer.value = '';
    refreshSubject();                             // [v0.0.6] cập nhật môn/bài mỗi khi có câu hỏi mới (bài có thể đã đổi)
    dlog('Câu hỏi mới: ' + found.text.length + ' ký tự, hash ' + hash + ', ' + found.source + ', điểm ' + Math.round(found.score) + (found.el ? ', ' + describeEl(found.el) : ''));
    setPhase('ready', 'Đã quét câu hỏi.');
    notify('scan', 'Đã quét câu hỏi mới.');
  }

  // scanQuestion (nút Quét, hoặc chế độ chỉ-quét) trả về văn bản câu hỏi hiện phát hiện được ('' nếu không có).
  function scanQuestion(opts) {
    const auto = !!(opts && opts.auto);
    if (state.busy.scan) return ui.question.value;
    state.busy.scan = true;
    const prev = state.phase;
    try {
      if (!auto) setPhase('scanning', 'Đang quét câu hỏi...');
      const found = detectQuestion();
      if (found.error) {
        dlog('Quét thất bại: ' + found.error);
        // Quét tự động thất bại không được xoá câu đang có (trang có thể đang chuyển).
        if (!auto) setPhase(prev === 'scanning' ? restingPhase() : prev, found.error);
        else if (!state.scannedHash) setStatus(found.error);
        if (!auto) notify('noq', 'Không thấy câu hỏi.');
        return '';
      }
      const hash = hashQuestion(found.text);
      if (hash === state.scannedHash) {
        state.questionEl = found.el;              // giữ tham chiếu mới (phần tử có thể được dựng lại)
        if (!auto) setPhase(prev === 'scanning' ? restingPhase() : prev, 'Câu hỏi không thay đổi.');
        return found.text;
      }
      handleNewQuestion(found, hash);
      return found.text;
    } catch (e) {
      logError('Quét câu hỏi', e);
      setStatus('Lỗi khi quét câu hỏi. Xem nhật ký.');
      return '';
    } finally {
      state.busy.scan = false;
    }
  }

  // ---- Sao chép ---------------------------------------------------------------
  // prior: các đáp án đã gửi cho chính câu này mà chatbot vẫn hỏi lại -> báo cho Gemini để đổi hướng.
  // [v0.0.3] ctx (tuỳ chọn): kết quả buildContext đã tính sẵn; không truyền thì tự tính. Ngữ cảnh đứng giữa prefix và câu hỏi.
  // [v1.1.0] redo = true: chatbot đã phản bác nhiều lần, nhắc Gemini đọc kỹ lời nhận xét trong ngữ cảnh và chọn đáp án KHÁC.
  function buildPrompt(question, prior, ctx, redo) {
    const hasImg = !!state.canvasData;
    const rules =
      'HƯỚNG DẪN XỬ LÝ TIN NHẮN CỦA CHATBOT:\n' +
      (hasImg
        ? '- Hãy quan sát thật kỹ HÌNH ẢNH đính kèm (kết hợp với phần [Gợi ý / Nhận xét] nếu có) và phân loại đúng 1 trong 4 trường hợp:\n'
        : '- Hãy đọc kỹ nội dung tin nhắn bên dưới (kết hợp với NGỮ CẢNH BÀI HỌC nếu có) và phân loại đúng 1 trong 4 trường hợp:\n') +
      '  (A) CÓ CÂU HỎI BÀI TẬP (ví dụ có khung "Câu hỏi", câu hỏi trắc nghiệm/tự luận, hoặc yêu cầu trả lời theo mẫu "Trả lời: [đáp án của bạn]"): Giải chính xác và ghi kết quả cuối cùng ở DÒNG CUỐI CÙNG theo định dạng: "Đáp án: <kết quả cuối cùng>".\n' +
      '  (B) CHỈ LÀ TÓM TẮT LÝ THUYẾT CHUYỂN PHẦN (KHÔNG có câu hỏi bài tập, cuối ảnh hỏi "Bạn đã sẵn sàng chuyển sang phần tiếp theo chưa?"): Chỉ trả về đúng 1 dòng: "Đáp án: __READY__".\n' +
      '  (C) CHỈ LÀ BẢNG TỔNG KẾT KẾT THÚC BUỔI HỌC (KHÔNG có câu hỏi bài tập, có "Chúc mừng em hoàn thành buổi học", "Điểm buổi học", "Gợi ý ôn tập & lời nhắn", "Hẹn gặp em ở buổi học tiếp theo"): Chỉ trả về đúng 1 dòng: "Đáp án: __END_LESSON__".\n' +
      '  (D) THÔNG BÁO LỖI HỆ THỐNG ("Xin lỗi, hệ thống chưa xử lý được câu hỏi này"): Chỉ trả về đúng 1 dòng: "Đáp án: __CHATBOT_ERROR__".\n' +
      '- LƯU Ý: Khi giải câu hỏi ở trường hợp (A), tuyệt đối KHÔNG nhắc tới các mã __END_LESSON__, __READY__, __CHATBOT_ERROR__ trong phần suy luận.\n\n';
    const qBody = rules + question;
    const prefix = state.settings.promptPrefix.trim();
    const c = ctx || buildContext(question);
    let p = prefix ? prefix + '\n\n' : '';
    const subj = subjectPrompt();                                 // [v0.0.6] môn học/chủ đề đang học
    if (subj) p += subj + '\n\n';
    if (c.text) {
      p += 'NGỮ CẢNH BÀI HỌC (chỉ dùng để hiểu câu hỏi; có thể lẫn chữ giao diện thừa):\n' + c.text + '\n\nHẾT NGỮ CẢNH.\n\n' +
        'Nếu câu hỏi nhắc tới "bài thực hành", video, tài liệu hay hình ảnh cụ thể, hãy dựa vào NGỮ CẢNH ở trên. ' +
        'Nếu ngữ cảnh không đủ, hãy suy luận hợp lý nhất theo kiến thức chuẩn của môn học và VẪN đưa ra một đáp án cụ thể (không từ chối, không hỏi lại).\n\n' +
        'CÂU HỎI:\n' + qBody;
    } else if (needsContext(question)) {
      p += 'Lưu ý: câu hỏi nhắc tới một bài thực hành/tài liệu cụ thể nhưng không có thêm ngữ cảnh. ' +
        'Hãy suy luận hợp lý nhất theo kiến thức chuẩn của môn học (thí nghiệm/bài học kinh điển tương ứng) và VẪN đưa ra một đáp án cụ thể (không từ chối, không hỏi lại).\n\n' +
        'CÂU HỎI:\n' + qBody;
    } else {
      p += (subj ? 'CÂU HỎI:\n' : '') + qBody;
    }
    if (prior && prior.length) {
      p += '\n\nLưu ý: các đáp án sau có thể CHƯA ĐÚNG vì chatbot hỏi lại câu này: ' +
        prior.map(function (a) { return '"' + truncate(a, 80) + '"'; }).join('; ') + '. Hãy xem lại và đưa ra đáp án chính xác hơn.';
      if (redo) {
        p += ' Chatbot đã phản bác nhiều lần: hãy đọc kỹ lời nhận xét/gợi ý của chatbot nằm ngay trước câu hỏi trong NGỮ CẢNH (nếu có), ' +
          'kiểm tra lại từng dữ kiện và từng phương án của đề, rồi đưa ra đáp án KHÁC các đáp án sai ở trên. ' +
          'Vẫn chỉ trả về đúng MỘT dòng theo dạng "Đáp án: ...".';
      }
    }
    return p;
  }
  async function copyPrompt() {
    const q = normalizeText(ui.question.value);
    if (!q) { setStatus('Chưa có câu hỏi để tạo prompt.'); return false; }
    const ok = await copyText(buildPrompt(q));
    setStatus(ok ? 'Đã sao chép prompt đầy đủ.' : COPY_FAIL);
    return ok;
  }
  async function copyAnswer() {
    const a = ui.answer.value.trim();
    if (!a) { setStatus('Chưa có đáp án để sao chép.'); return false; }
    const ok = await copyText(a);
    setStatus(ok ? 'Đã sao chép đáp án.' : COPY_FAIL);
    if (ok) notify('copya', 'Đã sao chép đáp án.');
    return ok;
  }
  async function copyLog() {
    const ok = await copyText(APP + ' ' + VERSION + ' @ ' + location.hostname + '\n' + state.logs.join('\n'));
    setStatus(ok ? 'Đã sao chép nhật ký.' : COPY_FAIL);
  }

  // ---- Nhận đáp án từ Gemini ----------------------------------------------------
  // Trích đáp án, hiện lên popup. Trả về kết quả trích (hoặc null nếu trống). Không tự điền: việc điền do fillAnswer đảm nhiệm.
  function applyCapture(text, meta) {
    const ex = extractAnswer(text, ui.question.value);
    if (!ex.answer) { setPhase(restingPhase(), 'Phản hồi Gemini trống, không có gì để điền.'); return null; }
    state.fullResponse = text;
    state.answerSource = ex.source;
    state.answerUncertain = ex.uncertain;
    state.answerEdited = false;
    ui.answer.value = ex.answer;
    dlog('Đã nhận phản hồi: ' + text.length + ' ký tự; đáp án ' + ex.answer.length + ' ký tự; nguồn ' + ex.source + (meta && meta.auto ? ' (AFK)' : ''));
    let msg = ex.uncertain ? 'Đã có đáp án từ Gemini. CẦN XEM LẠI trước khi điền.' : 'Đã có đáp án từ Gemini.';
    if (ex.source === 'fallback' && ex.answer.length > 200) msg += ' Đáp án là một khối văn bản lớn.';
    setPhase('captured', msg);
    notify('captured', 'Đã nhận đáp án từ Gemini.');
    return ex;
  }

  // ---- Điền vào ô chat ---------------------------------------------------------------
  // Câu trả lời gửi vào chat = tiền tố + đáp án, ví dụ "Trả lời: Glucose và fructose" (đúng định dạng chatbot yêu cầu).
  function composeReply(answer) {
    const prefix = state.settings.answerPrefix.trim();
    return prefix ? prefix + ' ' + answer : answer;
  }
  async function manualFallback(text, reason) {
    const copied = await copyText(text);
    setPhase(state.fullResponse ? 'captured' : restingPhase(),
      reason + '. ' + (copied ? 'Câu trả lời đã được sao chép: hãy dán tay vào ô chat.' : COPY_FAIL));
    notify('nofield', 'Không thể điền vào ô chat tự động.', true);
  }
  // Điền (KHÔNG gửi) câu trả lời vào ô chat. opts.auto = do vòng AFK gọi: không hỏi xác nhận, ghi đè thẳng.
  async function fillAnswer(opts) {
    const auto = !!(opts && opts.auto);
    if (state.busy.fill) return false;
    const custom = opts && typeof opts.text === 'string' ? opts.text.trim() : null;   // văn bản cố định (vd. "Sẵn sàng"): bỏ qua ô Đáp án và tiền tố
    const answer = custom !== null ? custom : ui.answer.value.replace(/^\s+|\s+$/g, '');
    if (!answer) { setStatus('Chưa có đáp án để điền.'); return false; }
    const text = custom !== null ? custom : composeReply(answer);
    state.busy.fill = true;
    updateButtons();
    const after = function () { return state.fullResponse ? 'captured' : restingPhase(); };
    try {
      const hashAtStart = state.scannedHash;
      setPhase('filling', 'Đang tìm ô chat...');
      let field = findAIInput();
      if (!field.el) { await manualFallback(text, field.error || 'Không tìm thấy ô chat'); return false; }

      const current = normalizeText(getFieldValue(field.el));
      if (current === normalizeText(text)) { setPhase(after(), 'Ô chat đã có đúng nội dung.'); return true; }
      // Thủ công: ô chat đang có chữ thì hỏi trước khi ghi đè. AFK: ghi đè thẳng (không có ai để hỏi).
      if (!auto && current) {
        const res = await askConfirm('Ô chat đang có chữ. Ghi đè?', 'Hiện có: ' + truncate(current, 120) + '\n\nSẽ điền: ' + text, 'Ghi đè');
        if (res !== 'ok') { setPhase(after(), res === 'cancel' ? 'Đã hủy điền. Ô chat giữ nguyên.' : 'Câu hỏi đã đổi nên hủy điền.'); return false; }
      }
      if (state.scannedHash !== hashAtStart) { setPhase(after(), 'Câu hỏi đã đổi nên hủy điền.'); return false; }

      // Luôn dò lại ô chat sau khi xác nhận (trang có thể đã thay ô bằng phần tử mới), rồi ghi và kiểm tra.
      for (let attempt = 0; attempt < 2; attempt++) {
        field = findAIInput({ quiet: true });
        if (!field.el) { await manualFallback(text, field.error || 'Ô chat biến mất'); return false; }
        if (setFieldValue(field.el, text)) {
          await sleep(120);                        // chờ framework render lại và xoá giá trị không
          if (field.el.isConnected && normalizeText(getFieldValue(field.el)) === normalizeText(text)) {
            setPhase(after(), auto ? 'Đã điền câu trả lời vào ô chat.' : 'Đã điền vào ô chat. Hãy kiểm tra rồi tự bấm gửi (Enter).');
            notify('filled', 'Đã điền câu trả lời vào ô chat.');
            return true;
          }
        }
        await sleep(150);
      }
      await manualFallback(text, 'Trang không nhận giá trị điền vào');
      return false;
    } catch (e) {
      logError('Điền đáp án', e);
      setPhase(after(), 'Lỗi khi điền đáp án. Xem nhật ký.');
      return false;
    } finally {
      state.busy.fill = false;
      updateButtons();
    }
  }

  // ---- Gửi tin nhắn trong ô chat (chỉ dùng trong chế độ AFK) ------------------------
  // "Đã gửi" = ô chat được làm trống/đổi nội dung, hoặc bị dựng lại. Kiểm tra sau mỗi bước để không gửi trùng.
  async function waitSent(el, before, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (!el.isConnected) return true;
      if (normalizeText(getFieldValue(el)) !== before) return true;
      await sleep(120);
    }
    return false;
  }
  // [v0.0.6] Nút gửi đang ở trạng thái "bận" (vòng quay tải, aria-busy, hoặc nhãn Dừng/Hủy).
  const BUSY_CLASS_RE = /(?:^|[\s_-])(?:spin|spinner|spinning|loading|loader|busy|pending|stop|stopping|cancel)(?:$|[\s_-])/i;
  function looksBusyButton(el) {
    try {
      if (el.getAttribute('aria-busy') === 'true') return true;
      if (/^[^\p{L}\p{N}]*(?:dừng|ngừng|stop|hủy|huỷ|cancel)(?![\p{L}\p{N}])/iu.test(controlLabel(el))) return true;
      const cls = function (n) { const c = n.getAttribute && n.getAttribute('class'); return typeof c === 'string' ? c : ''; };
      if (BUSY_CLASS_RE.test(cls(el))) return true;
      const kids = el.querySelectorAll('*');
      for (let i = 0; i < kids.length && i < 12; i++) if (BUSY_CLASS_RE.test(cls(kids[i]))) return true;
    } catch (_) { /* không chắc: coi như không bận */ }
    return false;
  }
  function fieldEmpty() {
    const f = findAIInput({ quiet: true });
    return !!(f.el && !normalizeText(getFieldValue(f.el)));
  }
  // Xoá đúng đoạn chữ script vừa điền (nếu ô chat vẫn còn nguyên đoạn đó) để không lỡ gửi đáp án cũ cho câu mới.
  function clearOwnText(text) {
    if (!text) return;
    try {
      const f = findAIInput({ quiet: true });
      if (f.el && normalizeText(getFieldValue(f.el)) === normalizeText(text)) setFieldValue(f.el, '');
    } catch (_) { /* không quan trọng */ }
  }
  async function submitChat() {
    const s = state.settings;
    const input = findAIInput({ quiet: true });
    if (!input.el) return { ok: false, error: input.error || 'không thấy ô chat' };
    const el = input.el;
    const before = normalizeText(getFieldValue(el));
    if (!before) return { ok: false, error: 'ô chat đang trống' };
    setPhase('submitting', 'Đang gửi câu trả lời...');

    const isReadyMsg = /^sẵn\s*sàng$/iu.test(before.trim());
    if (s.submitWithEnter && isReadyMsg) {
      dispatchEnterCombo(el, {});
      if (await waitSent(el, before, 800)) return { ok: true, how: 'phím Enter' };
    }

    let customBtn = s.aiSendSelector ? findAISendButton(el) : findExplicitSubmitAnswerBtn(el);
    if (!customBtn && !s.aiSendSelector) {
      if (!radialMenuOpen(el)) {
        const o = await openSubmitMenu(el);
        if (o && o.sent) return { ok: true, how: 'nút mở menu' };
        customBtn = findExplicitSubmitAnswerBtn(el) || (o && o.el ? { el: o.el, source: o.source } : null);
      }
    }

    if (customBtn && customBtn.el && isSafeSubmitEl(customBtn.el)) {
      for (let i = 0; i < 8 && isDisabledEl(customBtn.el); i++) await sleep(120);
      if (isDisabledEl(customBtn.el)) return { ok: false, error: 'nút gửi đang bị khoá' };
      if (state.settings.waitWhenBusy && looksBusyButton(customBtn.el)) {
        return { ok: false, error: 'nút gửi đang quay hoặc chatbot đang bận' };
      }
      log('Gửi qua ' + (customBtn.source || 'nút gửi') + ': ' + describeEl(customBtn.el));
      try { customBtn.el.click(); } catch (_) {}
      if (await waitSent(el, before, 1500)) return { ok: true, how: customBtn.source || 'nút gửi' };

      if (customBtn.labelEl && customBtn.labelEl !== customBtn.el) {
        try { customBtn.labelEl.click(); } catch (_) {}
        if (await waitSent(el, before, 1500)) return { ok: true, how: customBtn.source || 'nút gửi' };
      }
      return { ok: false, error: 'đã bấm Submit answer nhưng ô chat vẫn còn chữ' };
    }

    if (s.submitWithEnter) {
      const hintEl = document.querySelector('.w-chat-input__hint, .w-chat-input');
      const enterIsNewline = hintEl && /enter\s+starts\s+a\s+new\s+line|enter\s+for\s+a\s+new\s+line|xuống\s+dòng/iu.test(nfc(hintEl.textContent || ''));
      if (!enterIsNewline) {
        dispatchEnterCombo(el, {});
        if (await waitSent(el, before, 700)) return { ok: true, how: 'phím Enter' };
      }
      dispatchEnterCombo(el, { ctrl: true });
      if (await waitSent(el, before, 600)) return { ok: true, how: 'tổ hợp Ctrl+Enter' };
      if (el.isConnected && getFieldValue(el) !== before && normalizeText(getFieldValue(el)) === before) {
        setFieldValue(el, before);
      }
    }

    const directSend = document.querySelector('#chat-popup button.w-send-btn, .w-chat-input button.w-send-btn, button[aria-label="Gửi tin nhắn"]');
    if (directSend && isVisible(directSend) && !isDisabledEl(directSend) && isSafeSubmitEl(directSend)) {
      try { directSend.click(); } catch (_) {}
      if (await waitSent(el, before, 1500)) return { ok: true, how: 'nút .w-send-btn' };
    }

    return { ok: false, error: 'không tìm thấy nút Submit answer / Nộp câu trả lời' };
  }
  // Gửi có kiên nhẫn. Khi chatbot còn đang viết, nút gửi có thể biến mất (thành nút dừng) hoặc Enter bị bỏ qua, và một số
  // giao diện chỉ xoá ô chat sau khi máy chủ phản hồi. Thay vì tạm dừng ngay, đợi rồi thử lại tới maxMs.
  // Ô chat đã TRỐNG sau một lần thất bại = tin nhắn đã được gửi (chậm): coi là xong, không gửi lại.
  // [v0.0.6] guard() (tuỳ chọn) trả về { kind, why } trước MỖI lần thử:
  //   'busy'     -> chatbot đang xử lý: KHÔNG gửi, KHÔNG bấm nút, chỉ đợi (nút quay lúc này có thể là nút Dừng).
  //   'stale'    -> chatbot đã ra câu khác: huỷ, xoá đáp án cũ khỏi ô chat, trả về { ok: false, stale: true }.
  //   'answered' -> câu này đã có tin nhắn trả lời: nếu chính script đã thử gửi thì coi là gửi chậm (ok), nếu chưa thì huỷ như 'stale'.
  // ownText = đoạn chữ script đã điền (để xoá khi huỷ).
  async function submitChatPatient(token, maxMs, guard, ownText) {
    let end = Date.now() + maxMs;
    let attempted = false;
    for (;;) {
      if (token !== state.afkToken) return { ok: false, error: 'đã dừng' };
      const g = guard ? guard() : { kind: '', why: '' };
      if (g.kind === 'stale' || (g.kind === 'answered' && !attempted)) {
        clearOwnText(ownText);
        return { ok: false, stale: true, kind: g.kind, error: g.why };
      }
      if (g.kind === 'answered') { clearOwnText(ownText); return { ok: true, how: 'tin nhắn đã hiện trong chat (gửi chậm)' }; }
      if (g.kind === 'busy') {
        if (attempted && fieldEmpty()) return { ok: true, how: 'ô chat đã trống (gửi chậm)' };
        end = Date.now() + maxMs;           // [v0.0.7] chatbot đang bận: đợi bao lâu cũng được (không tạm dừng); thời hạn thử gửi chỉ tính từ lúc hết bận
        setStatus('AFK: ' + g.why + '. Đợi chatbot xử lý xong rồi mới gửi...');
        await sleep(1000);
        continue;
      }
      const r = await submitChat();
      attempted = true;
      if (r.ok) return r;
      if (Date.now() > end) { logSubmitSurroundings(); return r; }
      dlog('Chưa gửi được (' + r.error + '), đợi 2,5 giây rồi thử lại.');
      setStatus('AFK: chatbot có vẻ đang bận (' + r.error + '). Đợi rồi gửi lại...');
      await sleep(2500);
      if (token !== state.afkToken) return { ok: false, error: 'đã dừng' };
      if (fieldEmpty()) return { ok: true, how: 'ô chat đã trống (gửi chậm)' };
    }
  }
  async function waitForChatInput(token, maxMs) {
    const end = Date.now() + maxMs;
    for (;;) {
      if (findAIInput({ quiet: true }).el) return true;      // chatbot có thể khoá ô nhập trong lúc đang trả lời
      if (Date.now() > end || token !== state.afkToken) return false;
      await sleep(500);
    }
  }

  // ---- Dấu hiệu trong trang: dòng hướng dẫn định dạng & lời nhắn kết thúc -----------
  let endCache = { key: '', re: null };
  function endMarkerRegex() {
    const key = state.settings.endMarkers;
    if (endCache.key === key && endCache.re) return endCache.re;
    const parts = key.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
    const re = parts.length
      ? new RegExp(parts.map(function (p) { return escapeRegExp(nfc(p)).replace(/\s+/g, '\\s+'); }).join('|'), 'iu')
      : null;
    endCache = { key: key, re: re };
    return re;
  }
  let readyCache = { key: '', re: null };
  function readyMarkerRegex() {
    const key = state.settings.readyMarkers;
    if (readyCache.key === key && readyCache.re) return readyCache.re;
    const parts = key.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
    const re = parts.length
      ? new RegExp(parts.map(function (p) { return escapeRegExp(nfc(p)).replace(/\s+/g, '\\s+'); }).join('|'), 'iu')
      : null;
    readyCache = { key: key, re: re };
    return re;
  }
  // [v0.0.6] Chữ báo chatbot đang bận ("Đang phân tích...", "Đang chờ phản hồi...") và tin nhắn "Trả lời: ..." của học sinh.
  let busyCache = { key: '', re: null };
  function busyMarkerRegex() {
    const key = state.settings.busyMarkers;
    if (busyCache.key === key && busyCache.re) return busyCache.re;
    const parts = String(key || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean);
    const re = parts.length
      ? new RegExp('^[^\\p{L}\\p{N}]*(?:' + parts.map(function (p) { return escapeRegExp(nfc(p)).replace(/\s+/g, '\\s+'); }).join('|') + ')', 'iu')
      : null;
    busyCache = { key: key, re: re };
    return re;
  }
  let replyCache = { key: '', re: null };
  function studentReplyRegex() {
    const key = state.settings.answerPrefix.trim() || 'Trả lời:';
    if (replyCache.key === key && replyCache.re) return replyCache.re;
    const re = new RegExp('^[^\\p{L}\\p{N}]*' + escapeRegExp(nfc(key)).replace(/\s+/g, '\\s+') + '\\s*\\S', 'iu');
    replyCache = { key: key, re: re };
    return re;
  }
  const CLICKABLE_ANCESTOR = 'button, a, [role="button"], [role="menuitem"], [role="option"], [role="tab"]';
  const READY_BUTTON_LABEL_RE = /^(?:sẵn\s*sàng|ready)$/iu;
  function findReadyActionButton(row) {
    if (!row || !row.querySelectorAll) return null;
    const chatRoot = row.closest('.chat-messages');
    const scopes = [row];
    if (chatRoot) {
      const feedback = chatRoot.querySelectorAll('.feedback-container');
      for (let i = feedback.length - 1; i >= 0; i--) {
        if (isVisible(feedback[i]) && isAfter(row, feedback[i])) {
          scopes.unshift(feedback[i]);
          break;
        }
      }
    }
    for (let s = 0; s < scopes.length; s++) {
      const buttons = scopes[s].querySelectorAll('button, [role="button"]');
      for (let i = buttons.length - 1; i >= 0; i--) {
        const button = buttons[i];
        if (!isVisible(button) || button.disabled || button.getAttribute('aria-disabled') === 'true' ||
            button.closest('.message-meta-row, #' + ROOT_ID)) continue;
        const labels = [button.getAttribute('aria-label'), button.getAttribute('title'), button.innerText, button.textContent];
        if (labels.some(function (label) { return READY_BUTTON_LABEL_RE.test(collapseWs(nfc(label || ''))); })) return button;
      }
    }
    return null;
  }
  function markerText(node) {
    if (!node) return '';
    return collapseWs(nfc(node.nodeType === 3 ? node.data : (node.textContent || '')));
  }
  // Một lượt duyệt text node, trả về nút chữ CUỐI CÙNG (theo thứ tự DOM) của mỗi loại dấu hiệu:
  //  hint = "Hãy trả lời theo định dạng sau nhé / [đáp án của bạn]" (chatbot đã viết xong câu hỏi)
  //  end  = lời nhắn kết thúc buổi học ("Gợi ý ôn tập & lời nhắn", "Hẹn gặp em ở buổi học tiếp theo")
  //  ready = lời hỏi "Bạn đã sẵn sàng chuyển sang phần tiếp theo chưa?" (trả lời cố định, không cần Gemini); chỉ có khi bật autoReady
  //  readyAny = như ready nhưng luôn dò (kể cả khi tắt autoReady): dùng để biết câu hỏi phía trước đã được trả lời rồi   [v0.0.6]
  //  busy = "Đang phân tích... / Đang chờ phản hồi..." trong khung chat (chatbot đang xử lý)                              [v0.0.6]
  //  reply = tin nhắn "Trả lời: ..." của học sinh trong khung chat (không tính chip/nút bấm)                               [v0.0.6]
  function scanMarkers(opts) {
    const endRe = endMarkerRegex();
    const readyRe = readyMarkerRegex();
    const watch = !!state.settings.waitWhenBusy || !!(opts && opts.watch);   // [v0.0.7] quét dự phòng luôn cần dấu mốc "Trả lời:"/"Đang phân tích"
    const busyRe = watch ? busyMarkerRegex() : null;
    const replyRe = watch ? studentReplyRegex() : null;
    const panel = state.aiPanelEl && state.aiPanelEl.isConnected ? state.aiPanelEl : null;
    const out = { hint: null, end: null, ready: null, readyAny: null, busy: null, reply: null };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n++ < MAX_TEXT_NODES) {
      const node = walker.currentNode;
      if (!node.data || node.data.length < 8) continue;
      const t = nfc(node.data);
      const isEnd = !!endRe && endRe.test(t);
      const isHint = !isEnd && FORMAT_HINT_RE.test(t);
      const isReady = !isEnd && !isHint && !!readyRe && readyRe.test(t);
      const free = !isEnd && !isHint && !isReady;
      const isBusy = free && !!busyRe && t.length <= 60 && busyRe.test(t);
      const isReply = free && !isBusy && !!replyRe && replyRe.test(t);
      if (!isEnd && !isHint && !isReady && !isBusy && !isReply) continue;
      const parent = node.parentElement;
      if (!parent || isOwnUI(parent) || SKIP_TAGS.has(parent.tagName.toUpperCase()) || !isVisible(parent)) continue;
      if ((isBusy || isReply) && panel && !panel.contains(parent)) continue;                  // chỉ xét trong khung chat
      if (isReply && parent.closest(CLICKABLE_ANCESTOR)) continue;                             // chip / nút bấm không phải tin nhắn của học sinh
      if (isEnd) out.end = node;
      else if (isHint) out.hint = node;
      else if (isReady) { out.readyAny = node; if (state.settings.autoReady) out.ready = node; }
      else if (isBusy) out.busy = node;
      else out.reply = node;
    }

    // Bảo vệ chống đoán kết thúc giả & sẵn sàng giả trên giao diện tin nhắn .user-row/.assistant-row
    const rows = queryChatRows(panel);
    const lastRow = rows.length ? rows[rows.length - 1] : null;
    if (out.ready) {
      const rEl = out.ready.nodeType === 1 ? out.ready : out.ready.parentElement;
      if (!lastRow || lastRow.classList.contains('user-row') || !rEl || !lastRow.contains(rEl)) out.ready = null;
    }
    if (out.end) {
      const eEl = out.end.nodeType === 1 ? out.end : out.end.parentElement;
      if (!lastRow || lastRow.classList.contains('user-row') || !eEl || !lastRow.contains(eEl)) out.end = null;
    }
    if (lastRow && lastRow.classList.contains('assistant-row')) {
      const badge = lastRow.querySelector('.message-intent-badge');
      const bTitle = badge ? (badge.getAttribute('title') || badge.textContent || '') : '';
      const cv = lastRow.querySelector('canvas');
      const combinedRowText = extractRowCombinedText(lastRow);
      const loadingAside = lastRow.querySelector('.qd-aside--loading');
      if (loadingAside && isVisible(loadingAside)) out.busy = loadingAside;

      const hasQBox = HAS_QUESTION_BOX_RE.test(combinedRowText) || !!lastRow.querySelector('.exercise-question-block');
      const hasClarifyBox = !!document.querySelector('.chat-messages > .intent-clarification, .intent-clarification');
      // A ready phrase embedded in an actual exercise card is question content, not a transition request.
      if (hasQBox) { out.ready = null; out.readyAny = null; }
      if (out.end && hasQBox) out.end = null;

      if (!hasQBox && !hasClarifyBox && combinedRowText && ((endRe && endRe.test(combinedRowText)) || END_LESSON_SIGNAL_RE.test(combinedRowText))) {
        out.end = badge || cv || lastRow;
        out.ready = null;
        return out;
      }
      if (!out.ready && state.settings.autoReady && !hasQBox && !hasClarifyBox) {
        const isSes = /^(?:START_SESSION|INT:\s*SES|SES)$/i.test(bTitle.trim()) || /START_SESSION/i.test(bTitle);
        const asksNextSectionText = !cv && combinedRowText && ((readyRe && readyRe.test(combinedRowText)) || NEXT_SECTION_PROMPT_RE.test(combinedRowText));
        if (isSes || asksNextSectionText) {
          const markerNode = badge || cv || lastRow;
          if (markerNode && !state.readyDone.has(markerNode)) out.ready = markerNode;
        }
        // Some Edunext replies expose only an exact "Sẵn sàng" / "Ready" action button,
        // without the usual text prompt. Keep it scoped to the newest assistant row and
        // refuse it when that row looks like a normal question.
        if (!out.ready) {
          const hasQuestionSignal = LOOSE_ASK_RE.test(combinedRowText) || LOOSE_IMPERATIVE_RE.test(combinedRowText);
          const readyButton = findReadyActionButton(lastRow);
          if (readyButton && !hasQuestionSignal && !state.readyDone.has(readyButton)) {
            out.ready = readyButton;
            out.readyAny = readyButton;
          }
        }
      }
    }
    return out;
  }
  // node nằm SAU ref trong thứ tự DOM (kể cả khi nằm bên trong ref).
  function isAfter(ref, node) {
    return !!(ref && node && ref.isConnected && (ref.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
  }
  // Như isAfter nhưng KHÔNG tính khi ref chứa node: dùng cho lời nhắn kết thúc, để một khối lớn chứa cả lời nhắn cũ
  // không bị coi là "câu hỏi nằm trước lời nhắn".
  function isStrictlyAfter(ref, node) {
    if (!ref || !node || !ref.isConnected) return false;
    const pos = ref.compareDocumentPosition(node);
    return !!(pos & Node.DOCUMENT_POSITION_FOLLOWING) && !(pos & Node.DOCUMENT_POSITION_CONTAINED_BY);
  }
  // Dòng hướng dẫn định dạng phải THUỘC VỀ thẻ câu hỏi: nằm sau thẻ trong DOM, đồng thời ngay bên dưới và cùng cột.
  // Chỉ dùng isAfter thì mọi vùng đứng trước khung chat (vd. cột mô tả hoạt động bên trái) đều bị coi là "có hint phía sau".
  function hintBelongsTo(qEl, hintNode) {
    if (!qEl || !hintNode || !isAfter(qEl, hintNode)) return false;
    if (qEl.contains(hintNode)) return true;            // hint nằm trong cùng thẻ
    const h = hintNode.parentElement;
    if (!h || !isVisible(h)) return false;
    const q = rectOf(qEl), r = rectOf(h);
    const gap = r.top - q.bottom;
    const overlapX = Math.min(q.right, r.right) - Math.max(q.left, r.left);
    return gap >= -20 && gap <= 300 && overlapX > 0;    // ngay dưới thẻ, cùng cột
  }
  // Cùng nội dung nhưng là một thẻ MỚI nằm sau thẻ cũ (thẻ cũ vẫn còn trong trang) = chatbot hỏi lại câu đó.
  // Thẻ bị dựng lại (thẻ cũ đã gỡ khỏi trang) thì KHÔNG tính là câu mới.
  function isNewerCard(el, oldEl) {
    if (!el || !oldEl || el === oldEl || !oldEl.isConnected) return false;
    if (el.contains(oldEl) || oldEl.contains(el)) return false;
    return !!(oldEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  // [v0.0.6] Thẻ câu hỏi này còn thật sự chờ trả lời không? Trả về { kind, why }:
  //   kind 'done' = đã được trả lời rồi (có tin nhắn "Trả lời:" của học sinh, hoặc chatbot đã hỏi "sẵn sàng", hoặc đã nhớ là script đã trả lời) -> nhớ vĩnh viễn
  //   kind 'busy' = sau thẻ có chữ "Đang phân tích..."/"Đang chờ phản hồi...": chatbot đang xử lý, tạm thời chưa trả lời/gửi
  //   kind ''     = còn chờ trả lời
  // Vị trí thẻ = found.anchor (nhãn "Câu hỏi" của thẻ), KHÔNG dùng found.el vì el có thể là khối bao cả cuộc chat.
  // Dấu hiệu phải nằm SAU nhãn (không tính chữ nằm trong chính nó), nên câu hỏi mới ra bên dưới luôn được coi là chưa trả lời.
  function questionAnchor(found) { return (found && (found.anchor || found.el)) || null; }
  function cardState(anchor, marks) {
    if (!state.settings.waitWhenBusy || !anchor || !anchor.isConnected) return { kind: '', why: '' };
    if (state.handledEls.has(anchor)) return { kind: 'done', why: 'script đã trả lời câu này rồi' };
    if (marks.readyAny && isStrictlyAfter(anchor, marks.readyAny)) return { kind: 'done', why: 'chatbot đã hỏi "sẵn sàng" sau câu này' };
    if (marks.reply && isStrictlyAfter(anchor, marks.reply)) return { kind: 'done', why: 'đã có tin nhắn "Trả lời:" của học sinh sau câu này' };
    if (marks.busy && isStrictlyAfter(anchor, marks.busy)) return { kind: 'busy', why: 'chatbot đang xử lý ("' + truncate(collapseWs(marks.busy.data), 28) + '")' };
    return { kind: '', why: '' };
  }
  // [v0.0.6] Kiểm tra lại ngay trước khi điền/gửi (Gemini và việc đợi nút gửi có thể mất nhiều giây).
  // kind: 'stale' = chatbot đã ra câu khác | 'answered' = câu này đã có người trả lời | 'busy' = chatbot đang xử lý | '' = ổn.
  function chatGuard(found, hash) {
    if (!state.settings.waitWhenBusy) return { kind: '', why: '' };
    let f, m;
    try { f = detectQuestion(); m = scanMarkers(); } catch (_) { return { kind: '', why: '' }; }
    let anchor = questionAnchor(found);
    if (!f.error) {
      const fa = questionAnchor(f);
      if (hashQuestion(f.text) !== hash) return { kind: 'stale', why: 'chatbot đã ra câu hỏi khác' };
      if (fa && anchor && fa !== anchor && isNewerCard(fa, anchor)) return { kind: 'stale', why: 'chatbot hỏi lại câu này ở thẻ mới' };
      if (fa) anchor = fa;
    }
    const cs = cardState(anchor, m);
    if (cs.kind === 'done') return { kind: 'answered', why: cs.why };
    if (cs.kind === 'busy') return { kind: 'busy', why: cs.why };
    return { kind: '', why: '' };
  }

  // ---- Hỗ trợ chạy nền (Silent Audio + chống đóng băng rAF/visibility khi ẩn tab) ----
  let silentAudioCtx = null;
  let silentOsc = null;
  function startSilentAudio() {
    try {
      if (silentAudioCtx && silentAudioCtx.state === 'running') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!silentAudioCtx) {
        silentAudioCtx = new AC();
        silentOsc = silentAudioCtx.createOscillator();
        const gain = silentAudioCtx.createGain();
        gain.gain.value = 0.00001; // Hoàn toàn câm, chỉ giữ tab khỏi bị bóp CPU
        silentOsc.connect(gain);
        gain.connect(silentAudioCtx.destination);
        silentOsc.start();
      }
      if (silentAudioCtx.state === 'suspended') silentAudioCtx.resume();
    } catch (_) { /* bỏ qua */ }
  }
  function stopSilentAudio() {
    try {
      if (silentAudioCtx && silentAudioCtx.state === 'running') silentAudioCtx.suspend();
    } catch (_) { /* bỏ qua */ }
  }
  function installTabVisibilityGuard() {
    try {
      const win = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
      if (win.__ndgTabGuardInstalled) return;
      win.__ndgTabGuardInstalled = true;
      const origRAF = win.requestAnimationFrame.bind(win);
      win.requestAnimationFrame = function (callback) {
        if (document.hidden || document.visibilityState === 'hidden') {
          return fastTimeout(function () { callback(performance.now()); }, 16);
        }
        return origRAF(callback);
      };
      Object.defineProperty(Document.prototype, 'hidden', { get: function () { return false; }, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: function () { return 'visible'; }, configurable: true });
      win.addEventListener('visibilitychange', function (e) { e.stopImmediatePropagation(); }, true);
    } catch (_) { /* bỏ qua */ }
  }

  function hasRetryErrorButton() {
    const btns = document.querySelectorAll('.chat-messages button, .assistant-row button');
    for (let i = 0; i < btns.length; i++) {
      if (isVisible(btns[i]) && /^[^\p{L}\p{N}]*(?:thử\s*lại|retry|try\s*again)[^\p{L}\p{N}]*$/iu.test(collapseWs(nfc(btns[i].textContent || '')))) {
        return true;
      }
    }
    return false;
  }

  function countConsecutiveStudentReady() {
    const userRows = document.querySelectorAll('.chat-messages > .user-row');
    let count = 0;
    for (let i = userRows.length - 1; i >= 0; i--) {
      const p = userRows[i].querySelector('.message-user p') || userRows[i].querySelector('.message-user') || userRows[i];
      const firstLine = collapseWs(nfc((p.textContent || '').split('\n')[0] || ''));
      if (/^(?:sẵn\s*sàng|ready)$/iu.test(firstLine)) count++;
      else break;
    }
    return count;
  }

  async function handleClarifyIntentWidget() {
    const widgets = document.querySelectorAll('.chat-messages > .intent-clarification, .intent-clarification');
    if (!widgets.length) return false;
    const box = widgets[widgets.length - 1];
    if (!isVisible(box) || state.clarifyHandled.has(box) || box.getAttribute('aria-busy') === 'true') return false;

    const lastChild = box.parentElement ? box.parentElement.lastElementChild : null;
    if (lastChild && isStrictlyAfter(box, lastChild) && (lastChild.classList.contains('user-row') || lastChild.classList.contains('assistant-row'))) {
      return false;
    }

    const radio = box.querySelector('input[type="radio"][value="NEXT_SECTION"], .intent-clarification__option input[type="radio"]');
    const label = (radio && radio.closest('.intent-clarification__option')) || box.querySelector('label.intent-clarification__option');
    const confirmBtn = box.querySelector('button.intent-clarification__confirm');
    if (!label || !confirmBtn) return false;

    state.clarifyHandled.add(box);
    log('Phát hiện bảng "LÀM RÕ Ý ĐỊNH" -> Tự động tích chọn "01 Tiếp tục sang phần sau" và bấm "Xác nhận lựa chọn".');
    setPhase('submitting', 'AFK: đang chọn "01 Tiếp tục sang phần sau"...');

    try {
      label.click();
      if (radio && !radio.checked) radio.click();
    } catch (_) {}

    const waitEnd = Date.now() + 1500;
    while (Date.now() < waitEnd && confirmBtn.disabled) {
      await sleep(100);
      if (confirmBtn.disabled && radio) {
        try { radio.click(); } catch (_) {}
      }
    }

    await sleep(150);
    try {
      confirmBtn.removeAttribute('disabled');
      confirmBtn.click();
      log('Đã bấm nút "Xác nhận lựa chọn" để sang phần tiếp theo.');
    } catch (_) {}

    if (state.afk) {
      state.afk.readyTs = Date.now();
      state.readyTsLast = Date.now();
      if (state.afk.cur) state.afk.cur.answeredTs = Date.now();
    }
    setPhase('running', 'AFK: đã xác nhận chuyển sang phần sau. Đang chờ câu hỏi mới...');
    return true;
  }

  function checkTwentyMinReminder() {
    const a = state.afk;
    if (!a || !a.lessonStartTs || a.warned20Min) return;
    const elapsed = Date.now() - a.lessonStartTs;
    if (elapsed >= TWENTY_MINUTES_MS) {
      a.warned20Min = true;
      const mins = Math.round(elapsed / 60000);
      const msg = 'Nhắc nhở: Tổng thời gian trả lời bài học này đã vượt quá ' + mins + ' phút (script vẫn đang tiếp tục trả lời bình thường).';
      log(msg, 'warn');
      notify('warn20m', msg, true);
    }
  }

  // Pattern Edunext đã xác nhận với người dùng: sau một đáp án gửi thành công, lượt phản hồi mới có Canvas và aside gợi ý chữ bên dưới.
  // Dựa trên cấu trúc DOM của cùng assistant-row, không gọi Gemini/regex ngôn ngữ để phân loại lượt phản bác.
  function canvasHintRebuttalInfo(found, lastSent) {
    const out = { matched: false, hint: '', lines: 0, reason: 'không có canvas' };
    const canvas = found && found.canvasEl;
    if (!canvas) return out;
    out.reason = 'không có đáp án đã gửi trước đó';
    if (!lastSent || !lastSent.answer || !lastSent.question) return out;
    const row = canvas.closest && canvas.closest('.assistant-row');
    if (!row) { out.reason = 'canvas không nằm trong .assistant-row'; return out; }
    if (lastSent.userRow && !isStrictlyAfter(lastSent.userRow, row)) { out.reason = 'assistant-row không nằm sau câu trả lời đã gửi'; return out; }
    const asides = row.querySelectorAll('.qd-aside, [data-testid="question-decomposition"]');
    let aside = null;
    for (let i = 0; i < asides.length; i++) {
      if (isVisible(asides[i]) && isStrictlyAfter(canvas, asides[i])) { aside = asides[i]; break; }
    }
    if (!aside) { out.reason = 'không thấy aside gợi ý nằm sau canvas'; return out; }
    const text = cleanScannedText(extractText(aside));
    const lines = text.split(/\n+/).map(function (x) { return collapseWs(x); }).filter(function (x) { return x.length >= 3; });
    out.hint = text.slice(0, 1200);
    out.lines = lines.length;
    if (text.length < 8) { out.reason = 'aside gợi ý rỗng/quá ngắn'; return out; }
    // Số dòng chỉ là chẩn đoán: DOM có thể gộp/ngắt khác nhau theo phiên bản trang và độ rộng cửa sổ.
    if (text.length > 1600) { out.reason = 'aside vượt ngưỡng văn bản gợi ý'; return out; }
    out.matched = true;
    out.reason = 'canvas + aside gợi ý chữ (' + (lines.length || 1) + ' dòng DOM) sau đáp án đã gửi';
    return out;
  }

  function buildRebuttalVerifyPrompt(question, candidate, feedback, ctx) {
    const subj = subjectPrompt();
    let p = 'Bạn là giáo viên đang xem lại một đáp án vừa bị hệ thống bài tập phản bác. Hãy tự giải lại câu hỏi từ đầu, dùng gợi ý/nhận xét mới làm dữ kiện, rồi đối chiếu với đáp án cũ. Không mặc định chatbot hay đáp án cũ đúng.\n\n';
    if (subj) p += subj + '\n\n';
    if (ctx && ctx.text) p += 'NGỮ CẢNH BÀI HỌC:\n' + ctx.text + '\n\n';
    p += 'CÂU HỎI GỐC:\n' + question + '\n\nĐÁP ÁN ĐÃ BỊ PHẢN BÁC:\n' + candidate + '\n\n' +
      'PHẢN HỒI/GỢI Ý MỚI CỦA EDUNEXT:\n' + (feedback || '(không trích được chữ; xem ảnh Canvas đính kèm)') + '\n\n' +
      'Trả về đúng hai dòng:\nKết luận: SAI hoặc ĐÚNG\nĐáp án: <đáp án cuối cùng sau khi tự giải lại, ngắn gọn, một dòng>. Nếu đề là trắc nghiệm, ghi đúng chữ cái và nội dung phương án.';
    return p;
  }

  async function verifyRejectedAnswer(lastSent, feedback, ctx, token) {
    const question = lastSent.rootQuestion || lastSent.question;
    const prompt = buildRebuttalVerifyPrompt(question, lastSent.answer, feedback, ctx);
    const raw = await callGeminiResilient(prompt, getGeminiKey(), token, { step: 'Verify sau phản bác', search: false });
    const ex = extractAnswer(raw, question);
    const rejected = /kết\s*luận\s*[:：]\s*\**\s*(?:sai|incorrect|wrong)/iu.test(raw);
    const finalAnswer = (ex && ex.answer || '').trim();
    const same = collapseWs(finalAnswer).toLowerCase() === collapseWs(lastSent.answer).toLowerCase();
    if (!rejected || !finalAnswer || same || NO_CONTEXT_REPLY_RE.test(finalAnswer)) {
      return { ok: false, raw: raw, reason: !rejected ? 'Gemini không kết luận đáp án cũ sai' : (!finalAnswer ? 'không trích được đáp án sửa' : (same ? 'đáp án sửa trùng đáp án cũ' : 'câu trả lời thiếu ngữ cảnh')) };
    }
    return { ok: true, raw: raw, answer: finalAnswer };
  }

  function collectRejectedAnswers(found, hash, a) {
    const rejected = [];
    const addAns = function (ans) {
      const clean = String(ans || '').replace(/^\s*(?:trả\s*lời|answer)\s*[:：]\s*/iu, '').trim();
      if (!clean || /^sẵn\s*sàng$/iu.test(clean) || /^tiếp\s*tục/iu.test(clean) || /^xin\s*chào$/iu.test(clean)) return;
      const lower = clean.toLowerCase();
      if (!rejected.some(function (x) { return x.toLowerCase() === lower; })) rejected.push(clean);
    };
    const byHash = a.given.get(hash) || [];
    byHash.forEach(addAns);

    const isActuallyRebuttedTurn = !!found.hasAsideHint || REBUTTAL_CUE_RE.test(found.text);
    if (!isActuallyRebuttedTurn) return rejected;

    const rows = queryChatRows(currentPanel());
    let startIdx = 0;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].classList.contains('assistant-row')) {
        const b = rows[i].querySelector('.message-intent-badge');
        const bt = b ? (b.getAttribute('title') || b.textContent || '') : '';
        if (/START_SESSION|NEXT_SECTION|CLARIFY_INTENT/i.test(bt)) { startIdx = i; break; }
      }
    }
    for (let j = startIdx; j < rows.length; j++) {
      if (rows[j].classList.contains('user-row')) {
        const p = rows[j].querySelector('.message-user p');
        if (p && p.textContent) addAns(p.textContent);
      }
    }
    return rejected;
  }

  // ---- Vòng AFK ----------------------------------------------------------------------
  function stopLoop() {
    if (state.loopTimer) { clearFastTimeout(state.loopTimer); state.loopTimer = null; }
    state.afkToken++;                             // huỷ vòng đang chạy (kể cả bước đang await)
    state.waitToken++;                            // huỷ yêu cầu Gemini đang chờ
    state.running = false;
    state.afkActive = false;
    stopSilentAudio();
  }
  // Kết thúc AFK: kind = 'done' (hết buổi học) | 'paused' (dừng vì lý do cần bạn xem).
  // Lưu ý: KHÔNG xoá handoff trong stopLoop vì stopLoop cũng chạy khi trang đang tải lại lúc chuyển bài (pagehide).
  function endAfk(kind, msg) {
    stopLoop();
    clearHandoff();
    state.everStopped = true;
    setPhase(kind, msg);
    log(msg, kind === 'paused' ? 'warn' : undefined);
    notify('afkend', msg, true);
  }
  // Sau khi đã gửi: đợi chatbot ra câu mới / lời nhắn kết thúc (không giới hạn thời gian từ v0.0.7; không gửi thêm gì).
  function checkStall(now) {
    const s = state.settings, a = state.afk;
    if (!a.cur || !a.cur.answered) return;
    if (!s.autoSubmit) { setAfkStatus('AFK: đã điền câu ' + a.count + '. Hãy bấm gửi, script sẽ tiếp tục khi có câu mới.'); return; }
    // [v0.0.7] Không còn giới hạn thời gian chờ: đợi mãi cho tới khi chatbot ra câu mới / lời nhắn kết thúc (bấm Dừng để thoát).
    setAfkStatus('AFK: đã trả lời ' + a.count + ' câu. Đang chờ câu tiếp theo...');
    scanDiagnostics(a.cur.answeredTs, now);
  }

  // Một nhịp AFK: nhắc 20 phút -> bảng làm rõ ý định -> kiểm tra kết thúc -> theo dõi câu hỏi -> đợi chữ đứng yên -> trả lời.
  async function afkStep(token) {
    checkTwentyMinReminder();
    if (await handleClarifyIntentWidget()) return;
    const s = state.settings, a = state.afk, now = Date.now();
    if (state.busy.fill || state.busy.send) return;            // đang điền/gửi dở: nhường nhịp này
    syncContextBox();                                          // trang đổi (SPA) -> nạp ngữ cảnh tự dán của trang mới
    if (a.nav) { await afkAwaitNavigation(); return; }         // đã bấm "Bài tiếp theo": đợi trang đổi bài
    const found = detectQuestion();
    const marks = scanMarkers();
    const rd = marks.ready;      // lời hỏi "sẵn sàng" mới nhất trong trang (null nếu tắt hoặc không thấy)
    // Lời hỏi "sẵn sàng" nằm SAU lời nhắn kết thúc = buổi học vẫn tiếp tục, lời nhắn kết thúc đó đã cũ.
    const endStale = !!(rd && marks.end && isStrictlyAfter(marks.end, rd));
    // Bài vừa mở bằng chuyển bài: vài giây đầu có thể còn sót lời nhắn kết thúc của bài trước -> chưa tin.
    const loading = a.fromNav && !a.cur && !a.count && !a.readyCount && now - a.lessonStartTs < 8000;

    // 1) Buổi học đã kết thúc? Lời nhắn kết thúc nằm SAU thẻ câu hỏi cuối (hoặc trang chưa có câu hỏi nào).
    //    Lời nhắn của buổi cũ nằm TRƯỚC câu hỏi mới nên không làm dừng nhầm.
    if (marks.end && !endStale && !loading && (found.error || isStrictlyAfter(found.el, marks.end))) {
      await afkLessonEnded(token, marks.end);
      return;
    }
    // 1b) Chatbot hỏi "Bạn đã sẵn sàng chuyển sang phần tiếp theo chưa?" -> trả lời cố định, không cần Gemini.
    //     Chỉ khi lời hỏi nằm SAU thẻ câu hỏi cuối, chưa trả lời, và chữ đã đứng yên.
    if (rd && !a.readyDone.has(rd) && now - a.readyTs > 10000 && (found.error || isAfter(found.el, rd))) {
      if (s.waitWhenBusy && marks.busy && isStrictlyAfter(rd, marks.busy)) {   // [v0.0.6] đã có ai đó trả lời lời hỏi này, chatbot đang xử lý: đừng gửi trùng
        setAfkStatus('AFK: chatbot đang xử lý sau lời hỏi "sẵn sàng", đợi xong rồi mới quyết định...');
        return;
      }
      const w = a.readyWatch;
      const readyText = markerText(rd);
      if (!w || w.node !== rd || w.text !== readyText) {
        a.readyWatch = { node: rd, text: readyText, ts: now };
        setAfkStatus('AFK: thấy lời hỏi "sẵn sàng", đợi chatbot viết xong...');
        return;
      }
      if (now - w.ts < s.questionSettleMs) return;
      await afkReady(rd, token);
      return;
    }
    if (found.error) {
      dlog('AFK chưa thấy câu hỏi: ' + found.error);
      if (!a.noQTs) a.noQTs = now;
      if (a.cur && a.cur.answered) checkStall(now);
      else {
        // [v0.0.7] Không còn tạm dừng vì "bài mới không thấy chatbot": cứ đợi cho tới khi có câu hỏi (bấm Dừng để thoát).
        setAfkStatus('AFK: ' + (s.questionSelector ? found.error : 'đang chờ chatbot ra câu hỏi...'));
        scanDiagnostics(a.noQTs, now);
      }
      return;
    }
    a.noQTs = 0;

    // 2) Đây có phải câu mới không? Chữ đổi (chatbot đang viết) => hash đổi => đếm lại thời gian đứng yên.
    const hash = hashQuestion(found.text);
    if (a.ignored.has(hash)) { setAfkStatus('AFK: vùng vừa quét không phải câu hỏi, đang đợi câu hỏi thật...'); return; }

    // [v0.0.6] 2a) Thẻ câu hỏi mới nhất có thật sự còn chờ trả lời không? Nếu phía sau nó đã có tin nhắn trả lời của học sinh,
    //      lời hỏi "sẵn sàng", hoặc chữ "Đang phân tích..." thì đó là câu CŨ (vd. vừa bấm Bắt đầu lúc chatbot đang xử lý "Sẵn sàng"):
    //      không hỏi Gemini, không điền, không gửi; đợi chatbot ra câu mới bên dưới.
    {
      const anchor = questionAnchor(found);
      const cs = cardState(anchor, marks);
      const justAnswered = !!(a.cur && a.cur.answered && a.cur.hash === hash && !(a.cur.anchor && anchor && isNewerCard(anchor, a.cur.anchor)) && !isNewerCard(found.el, a.cur.el));
      if (cs.kind && !justAnswered) {
        if (cs.kind === 'done') {
          state.handledEls.add(anchor);
          if (a.cur && !a.cur.answered) a.cur = null;
        }
        if (!a.staleTs) a.staleTs = now;
        scanDiagnostics(a.staleTs, now);          // [v0.0.7] không còn tạm dừng khi đợi lâu; chỉ ghi chẩn đoán nếu chatbot im quá 30 giây
        setAfkStatus(cs.kind === 'busy'
          ? 'AFK: ' + cs.why + ', đợi chatbot xử lý xong rồi mới trả lời...'
          : 'AFK: câu hỏi gần nhất đã được trả lời (' + cs.why + '), đang đợi chatbot ra câu mới...');
        return;
      }
      a.staleTs = 0;
    }
    const cur = a.cur;
    let isNew = !cur || cur.hash !== hash;
    if (!isNew && cur.answered && (isNewerCard(found.el, cur.el) || (cur.anchor && found.anchor && isNewerCard(found.anchor, cur.anchor)))) isNew = true;   // hỏi lại đúng câu đó ở thẻ mới
    if (isNew) {
      a.cur = { hash: hash, el: found.el, anchor: found.anchor || null, ts: now, answered: false, answeredTs: 0 };
      handleNewQuestion(found, hash);            // popup hiện câu hỏi ngay (kể cả khi chatbot còn đang viết dở)
      a.lastStatus = '';
      setAfkStatus('AFK: thấy câu hỏi, đợi chatbot viết xong...');
      return;
    }
    cur.el = found.el;
    if (cur.answered) { checkStall(now); return; }

    // 3) Chatbot đã viết xong chưa? Chữ phải đứng yên đủ lâu; ngắn hơn nếu đã thấy dòng hướng dẫn
    //    "Hãy trả lời theo định dạng sau nhé: Trả lời: [đáp án của bạn]" nằm sau câu hỏi.
    const isLoose = found.source === 'loose';
    const hasHint = isLoose ? !!found.hasHint : hintBelongsTo(found.el, marks.hint);
    let need = hasHint ? Math.round(s.questionSettleMs * 0.6) : s.questionSettleMs;
    if (!hasHint) {
      // [v0.0.7] Chatbot lỗi định dạng có thể không kèm dòng hướng dẫn: không chờ vô hạn nữa, đợi chữ đứng yên hintGraceSec giây rồi trả lời.
      // Câu dự phòng 'weak' (chỉ đoán theo dấu "?"/câu yêu cầu) đợi thêm 2 giây cho chắc.
      need = Math.max(need, s.hintGraceSec * 1000);
      if (isLoose && found.strength === 'weak') need = Math.max(need, s.hintGraceSec * 1000 + 2000);
    }
    if (now - cur.ts < need) {
      setAfkStatus(hasHint ? 'AFK: đợi chatbot viết xong câu hỏi...' : 'AFK: chưa thấy dòng "Hãy trả lời theo định dạng sau nhé", đợi chữ đứng yên ' + Math.round(need / 1000) + ' giây rồi vẫn trả lời...');
      return;
    }
    if (isLoose && !cur.looseLogged) {
      cur.looseLogged = true;
      log('Quét dự phòng (chatbot không có thẻ "Câu hỏi"/dòng hướng dẫn, mức ' + (found.strength === 'strong' ? 'chắc' : 'đoán') + '): ' + truncate(found.text, 90), 'warn');
    }

    await afkAnswer(found, hash, token);
  }

  // Trả lời một câu: kiểm tra lỗi hệ thống -> trích ảnh Canvas nếu có -> ghép ngữ cảnh -> hỏi Gemini -> điền -> gửi.
  async function afkAnswer(found, hash, token) {
    const s = state.settings, a = state.afk;
    checkTwentyMinReminder();
    if (await handleClarifyIntentWidget()) return;

    if (REAL_CHATBOT_ERR_TEXT_RE.test(found.text) && hasRetryErrorButton()) {
      state.handledEls.add(questionAnchor(found));
      showPanel();
      endAfk('paused', 'CẢNH BÁO: Chatbot EduNext đang báo lỗi ("Xin lỗi, hệ thống chưa xử lý được câu hỏi này..."). Đã dừng scanner để bạn kiểm tra và bấm "Thử lại"!');
      return;
    }

    if (found.canvasEl) {
      const b64 = await ensureCanvasBase64(found.canvasEl);
      if (b64) {
        state.canvasData = b64;
      } else if (!found.hasTextContent) {
        const retries = (state.canvasImgRetries.get(found.canvasEl) || 0) + 1;
        state.canvasImgRetries.set(found.canvasEl, retries);
        if (retries <= 3) {
          log('Đang đợi trích xuất ảnh Canvas (lần ' + retries + '/3)...', 'warn');
          a.cur = null;
          await sleep(1000);
          return;
        }
        endAfk('paused', 'Không trích xuất được ảnh từ Canvas hiện tại (thử tải lại trang F5 rồi bấm Bắt đầu).');
        return;
      }
    }

    const tries = a.tries.get(hash) || 0;
    let redoRound = 0;                         // [v1.1.0] > 0: số lần tự làm lại sau khi bị chatbot phản bác quá maxSameQuestionTries
    if (a.count >= s.maxAutoAnswers) { endAfk('paused', 'Đã đạt giới hạn ' + s.maxAutoAnswers + ' câu tự trả lời. Đã tạm dừng (chỉnh giới hạn trong Cài đặt nếu cần).'); return; }
    if (tries >= s.maxSameQuestionTries) {
      const redoneBefore = a.redo.get(hash) || 0;
      if (!s.autoRedoWrong) { endAfk('paused', 'Chatbot hỏi lại cùng một câu ' + tries + ' lần dù đã trả lời. Đã tạm dừng để bạn tự xem.'); return; }
      if (redoneBefore >= s.maxRedoRounds) {
        endAfk('paused', 'Chatbot vẫn phản bác sau ' + tries + ' lần trả lời (đã tự quét lại ngữ cảnh và làm lại ' + redoneBefore + ' lần). Đã tạm dừng để bạn tự xem.');
        return;
      }
      redoRound = redoneBefore + 1;
    }
    const key = getGeminiKey();
    if (!key) { showGeminiBox(); endAfk('paused', 'Chưa có Gemini API key. Dán key vào khung Gemini API, bấm Lưu key rồi bấm Bắt đầu lại.'); return; }

    if (state.scannedHash !== hash) handleNewQuestion(found, hash);
    const prior = collectRejectedAnswers(found, hash, a);
    const rebuttalPattern = canvasHintRebuttalInfo(found, a.lastSent);
    const verifyPattern = !!(s.verifyOnRebuttal && rebuttalPattern.matched && a.lastSent);
    let rebuttalRootHash = '', rebuttalRootQuestion = '', structuralRedoRound = 0;
    if (verifyPattern) {
      rebuttalRootHash = a.lastSent.rootHash || a.lastSent.hash;
      rebuttalRootQuestion = a.lastSent.rootQuestion || a.lastSent.question;
      structuralRedoRound = (a.redo.get(rebuttalRootHash) || 0) + 1;
      if (structuralRedoRound > s.maxRedoRounds) {
        endAfk('paused', 'Edunext tiếp tục phản bác sau ' + s.maxRedoRounds + ' lần verify/sửa. Đã tạm dừng để bạn kiểm tra.');
        return;
      }
      log('Nhận diện pattern phản bác: ' + rebuttalPattern.reason + '. Sẽ verify đáp án vừa gửi; chưa gửi câu trả lời mới.');
    } else if (state.settings.debug && found.canvasEl) {
      dlog('Pattern phản bác: không khớp (' + rebuttalPattern.reason + ').');
    }
    const isRebutted = !!redoRound || verifyPattern || prior.length > 0 || !!found.hasAsideHint || REBUTTAL_CUE_RE.test(found.text);
    if (isRebutted) {
      log('Phát hiện câu hỏi đang làm lại (đáp án cũ bị báo sai: ' + (prior.join('; ') || 'chưa rõ') + ') -> Ghép Gợi ý + Ngữ cảnh sâu để sửa sai.', 'warn');
    }

    const needs = needsContext(found.text);
    const search = (needs || isRebutted) && s.contextSearch;
    const ctx = buildContext(found.text, { deep: isRebutted });
    if (ctx.text) (needs || isRebutted ? log : dlog)('Ngữ cảnh kèm theo (' + ctx.total + ' ký tự): ' + ctx.info + '.');
    if (needs && ctx.total < 200 && !state.canvasData) {
      log('Câu hỏi nhắc tới bài thực hành/tài liệu cụ thể nhưng ngữ cảnh gần như trống. Nên dán nội dung vào ô Ngữ cảnh (hoặc bật tra Google trong Cài đặt).', 'warn');
    }

    const hasDomQuestionBox = !found.canvasEl && HAS_QUESTION_BOX_RE.test(found.text);
    let ex = null, text = '', hint = '', ctxRefused = 0;
    if (verifyPattern) {
      const vtok = ++state.waitToken;
      setPhase('waiting', 'AFK: Edunext có Canvas + gợi ý; đang kiểm tra đáp án cũ...');
      try {
        const vr = await verifyRejectedAnswer(a.lastSent, rebuttalPattern.hint || found.text, ctx, vtok);
        if (token !== state.afkToken || vtok !== state.waitToken) return;
        if (vr.ok) {
          ex = { answer: vr.answer, source: 'labeled', uncertain: false };
          text = vr.raw;
          log('Verify xác nhận đáp án cũ sai; lấy đáp án sửa: ' + truncate(vr.answer, 100), 'warn');
        } else {
          hint = 'Đáp án trước đã bị Edunext phản bác. Hãy giải lại câu hỏi từ đầu, dùng gợi ý mới; không lặp lại đáp án cũ nếu chưa có căn cứ.';
          log('Verify chưa đưa được đáp án sửa (' + vr.reason + '); chuyển sang luồng trả lời/làm lại hiện có.', 'warn');
        }
      } catch (e) {
        if (e && e.cancelled) return;
        hint = 'Đáp án trước đã bị Edunext phản bác. Hãy giải lại câu hỏi từ đầu và dùng gợi ý mới.';
        log('Verify sau phản bác lỗi: ' + ((e && e.message) || e) + '; tiếp tục luồng làm lại hiện có.', 'warn');
      }
    }
    for (let attempt = 0; attempt < 3 && !ex; attempt++) {
      const tok = ++state.waitToken;
      setPhase('waiting', 'AFK: đang hỏi Gemini' + (state.canvasData ? ' (kèm ảnh Canvas)' : '') + (isRebutted ? ' [sửa sai]' : '') + (attempt ? ' (lần ' + (attempt + 1) + ')' : '') + (search ? ' + tra Google' : '') + '...');
      const qForPrompt = (!found.canvasEl && found.source === 'loose' && found.text.indexOf('\n') >= 0)
        ? 'Tin nhắn mới nhất của chatbot (có thể có lời nhận xét ở đầu; hãy trả lời CÂU HỎI nằm trong đó):\n' + found.text
        : found.text;
      let prompt = buildPrompt(qForPrompt, prior, ctx, isRebutted);
      if (hint) prompt += '\n\n' + hint;
      try { text = await callGeminiResilient(prompt, key, tok, { search: search }); }
      catch (e) {
        if (e && e.cancelled) return;
        endAfk('paused', 'Gemini lỗi: ' + ((e && e.message) || e) + ' Đã tạm dừng: bấm Bắt đầu để thử lại.');
        return;
      }
      if (token !== state.afkToken || tok !== state.waitToken) return;

      const cand = extractAnswer(text, found.text);
      const ansTrim = (cand && cand.answer ? cand.answer : '').trim();

      if (NO_QUESTION_REPLY_RE.test(ansTrim)) {
        ex = cand;
        break;
      }

      if (/^_*END(?:_LESSON)?_*$/i.test(ansTrim) || (ansTrim.length < 90 && END_LESSON_SIGNAL_RE.test(ansTrim))) {
        if (hasDomQuestionBox || found.hasAsideHint) {
          hint = 'Buổi học CHƯA kết thúc, vẫn đang có CÂU HỎI BÀI TẬP. Hãy giải câu hỏi đó và trả về "Đáp án: ...".';
          continue;
        }
        ex = { answer: '__END_LESSON__', source: 'labeled', uncertain: false };
        break;
      }
      if (/^(?:_*READY_*|sẵn\s*sàng)$/iu.test(ansTrim)) {
        if (hasDomQuestionBox || found.hasAsideHint) {
          hint = 'Đây là một CÂU HỎI BÀI TẬP (không phải lời hỏi Sẵn sàng). Hãy giải câu hỏi và đưa ra đáp án theo dạng "Đáp án: ...".';
          continue;
        }
        ex = { answer: '__READY__', source: 'labeled', uncertain: false };
        break;
      }
      if (CHATBOT_ERROR_SIGNAL_RE.test(ansTrim)) {
        if (!hasRetryErrorButton()) {
          hint = 'Đây là một CÂU HỎI BÀI TẬP hợp lệ (KHÔNG phải lỗi hệ thống). Hãy giải câu hỏi và trả về đáp án theo dạng "Đáp án: ...".';
          continue;
        }
        ex = { answer: '__CHATBOT_ERROR__', source: 'labeled', uncertain: false };
        break;
      }
      if (!cand.answer || (cand.source === 'fallback' && cand.answer.length > 200)) {
        hint = 'Chỉ trả về đúng MỘT dòng cuối cùng theo dạng "Đáp án: ..." (ngắn gọn, không giải thích).';
        continue;
      }
      if (!state.canvasData && NO_CONTEXT_REPLY_RE.test(cand.answer) && (needs || cand.answer.length > 30)) {
        ctxRefused++;
        hint = 'Đừng từ chối vì thiếu thông tin: hãy chọn đáp án khả dĩ nhất theo kiến thức chuẩn của môn học và trả về đúng MỘT dòng theo dạng "Đáp án: ...".';
        continue;
      }
      const candNorm = collapseWs(cand.answer).toLowerCase();
      const isRepeatedWrong = prior.some(function (oldAns) { return collapseWs(oldAns).toLowerCase() === candNorm; });
      if (isRepeatedWrong && attempt < 2) {
        log('Gemini vẫn đưa ra đáp án cũ đã bị bác bỏ ("' + truncate(cand.answer, 50) + '") -> Ép Gemini đổi đáp án khác.', 'warn');
        hint = 'CẢNH BÁO QUAN TRỌNG: Các đáp án sau ĐÃ BỊ CHẤM LÀ SAI: [' + prior.join(', ') + ']. ' +
          'Bạn TUYỆT ĐỐI KHÔNG ĐƯỢC trả lời lại "' + cand.answer + '"! Hãy đọc kỹ phần [Gợi ý / Nhận xét] và bắt buộc đưa ra một đáp án KHÁC theo dạng "Đáp án: ...".';
        continue;
      }
      ex = cand;
    }

    if (!ex) {
      if (ctxRefused) {
        showPanel();
        openPromptEditor('context');
        endAfk('paused', 'Gemini nói thiếu ngữ cảnh để trả lời câu này nên không gửi gì vào chat. Hãy dán nội dung liên quan vào ô "Ngữ cảnh" trong Prompt Editor rồi bấm Bắt đầu lại.');
      } else {
        endAfk('paused', 'Gemini không trả về đáp án ngắn gọn dùng được. Đã tạm dừng để bạn tự xem.');
      }
      return;
    }
    if (/^__END_LESSON__$/i.test(ex.answer.trim())) {
      log('Gemini xác nhận buổi học đã kết thúc -> Ngừng trả lời.');
      state.handledEls.add(questionAnchor(found));
      await afkLessonEnded(token, questionAnchor(found));
      return;
    }
    if (/^__READY__$/i.test(ex.answer.trim())) {
      if (countConsecutiveStudentReady() >= 2) {
        state.handledEls.add(questionAnchor(found));
        endAfk('paused', 'Đã gửi "Sẵn sàng" 2 lần liên tiếp nhưng chatbot vẫn chưa ra câu hỏi mới. Đã tạm dừng để bạn kiểm tra.');
        return;
      }
      log('Gemini xác nhận câu hỏi chuyển phần -> Tự động trả lời "' + s.readyReply + '".');
      state.handledEls.add(questionAnchor(found));
      await afkReady(questionAnchor(found), token);
      return;
    }
    if (CHATBOT_ERROR_SIGNAL_RE.test(ex.answer.trim()) && hasRetryErrorButton()) {
      state.handledEls.add(questionAnchor(found));
      showPanel();
      endAfk('paused', 'CẢNH BÁO: Chatbot EduNext đang báo lỗi ("Xin lỗi, hệ thống chưa xử lý được câu hỏi này..."). Đã dừng scanner để bạn kiểm tra và bấm "Thử lại"!');
      return;
    }
    if (NO_QUESTION_REPLY_RE.test(ex.answer)) {
      a.ignored.add(hash);
      log('Gemini báo thiếu câu hỏi, bỏ qua vùng này và không gửi gì vào chat: ' + truncate(found.text, 80), 'warn');
      if (a.ignored.size >= 5) {
        endAfk('paused', 'Đã 5 lần quét nhầm vùng không phải câu hỏi (Gemini đều báo thiếu câu hỏi). Đã tạm dừng: hãy đặt Question Selector hoặc thêm chữ giao diện vào "Chữ giao diện cần bỏ qua" trong Cài đặt.');
        return;
      }
      setPhase('running', 'AFK: vùng vừa quét không phải câu hỏi, đã bỏ qua. Đang đợi câu hỏi thật...');
      a.lastStatus = state.statusMsg;
      return;
    }

    const g0 = chatGuard(found, hash);
    if (g0.kind === 'stale') { log('Bỏ qua đáp án vừa nhận từ Gemini vì ' + g0.why + '. Sẽ đọc lại câu mới.', 'warn'); a.cur = null; return; }
    if (g0.kind === 'answered') { log('Bỏ qua đáp án vừa nhận từ Gemini vì ' + g0.why + '.', 'warn'); state.handledEls.add(questionAnchor(found)); a.cur = null; return; }
    applyCapture(text, { auto: true });

    if (!(await waitForChatInput(token, 10000))) {
      if (token !== state.afkToken) return;
      if (await handleClarifyIntentWidget()) return;
      endAfk('paused', 'Không tìm thấy ô chat dùng được (có thể đang bị khoá hoặc chưa dò ra). Hãy đặt Chat Input Selector trong Cài đặt.');
      return;
    }
    const filled = await fillAnswer({ auto: true });
    if (token !== state.afkToken) return;
    if (!filled) { endAfk('paused', 'Không điền được vào ô chat. ' + state.statusMsg); return; }

    const given = ui.answer.value.trim();
    if (s.autoSubmit) {
      const r = await submitChatPatient(token, SUBMIT_PATIENCE_MS, function () { return chatGuard(found, hash); }, composeReply(given));
      if (token !== state.afkToken) return;
      if (r.stale) {
        log('Không gửi đáp án vì ' + r.error + ' (đã xoá chữ vừa điền khỏi ô chat).', 'warn');
        if (r.kind === 'answered') state.handledEls.add(questionAnchor(found));
        a.cur = null;
        return;
      }
      if (!r.ok) { endAfk('paused', 'Đã điền nhưng chưa gửi được (' + r.error + '). Hãy bấm gửi tay rồi bấm Bắt đầu lại.'); return; }
      log('Đã gửi câu trả lời bằng ' + r.how + ': ' + truncate(given, 60));
    }
    let sentUserRow = null;
    if (s.autoSubmit) {
      const afterRows = queryChatRows(currentPanel());
      for (let i = afterRows.length - 1; i >= 0; i--) {
        if (afterRows[i].classList.contains('user-row')) { sentUserRow = afterRows[i]; break; }
      }
      if (rebuttalRootHash) a.redo.set(rebuttalRootHash, structuralRedoRound);
      a.lastSent = {
        hash: hash,
        question: found.text,
        rootHash: rebuttalRootHash || hash,
        rootQuestion: rebuttalRootQuestion || found.text,
        answer: given,
        sentAt: Date.now(),
        userRow: sentUserRow
      };
    } else a.lastSent = null;
    state.handledEls.add(questionAnchor(found));
    a.count++;
    a.tries.set(hash, tries + 1);
    a.given.set(hash, prior.concat([given]));
    if (redoRound) a.redo.set(hash, redoRound);
    a.qa.push({ q: truncate(found.text, 240), a: truncate(given, 120) });
    if (a.qa.length > 15) a.qa.shift();
    a.cur.answered = true;
    a.cur.answeredTs = Date.now();
    setPhase('running', s.autoSubmit
      ? 'AFK: đã trả lời câu ' + a.count + ' ("' + truncate(given, 40) + '"). Đang chờ câu tiếp theo...'
      : 'AFK: đã điền câu ' + a.count + '. Hãy bấm gửi, script sẽ tiếp tục khi có câu mới.');
    a.lastStatus = state.statusMsg;
  }

  // Trả lời cố định cho lời hỏi "sẵn sàng": điền + gửi, không gọi Gemini, không tính vào số câu hỏi đã trả lời.
  async function afkReady(node, token) {
    const s = state.settings, a = state.afk;
    const reply = s.readyReply;
    if (a.readyCount >= s.maxAutoAnswers) {
      endAfk('paused', 'Đã trả lời "' + reply + '" quá ' + s.maxAutoAnswers + ' lần. Đã tạm dừng (chỉnh giới hạn trong Cài đặt nếu cần).');
      return;
    }
    setPhase('running', 'AFK: chatbot hỏi "sẵn sàng chưa?", đang trả lời "' + reply + '"...');
    if (!(await waitForChatInput(token, 10000))) {
      if (token !== state.afkToken) return;
      endAfk('paused', 'Không tìm thấy ô chat dùng được để trả lời "' + reply + '". Hãy đặt Chat Input Selector trong Cài đặt.');
      return;
    }
    const filled = await fillAnswer({ auto: true, text: reply });
    if (token !== state.afkToken) return;
    if (!filled) { endAfk('paused', 'Không điền được "' + reply + '" vào ô chat. ' + state.statusMsg); return; }
    if (s.autoSubmit) {
      const readyGuard = function () {
        if (!s.waitWhenBusy) return { kind: '', why: '' };
        let m, f; try { m = scanMarkers(); f = detectQuestion(); } catch (_) { return { kind: '', why: '' }; }
        // Chatbot đã ra câu hỏi MỚI nằm sau lời hỏi "sẵn sàng" (vd. bạn đã tự bấm Sẵn sàng): lời hỏi đã cũ, đừng gửi trùng.
        if (!f.error && f.el && isStrictlyAfter(node, f.el)) return { kind: 'stale', why: 'chatbot đã ra câu hỏi mới sau lời hỏi "sẵn sàng"' };
        if (m.busy && isStrictlyAfter(node, m.busy)) return { kind: 'busy', why: 'chatbot đang xử lý ("' + truncate(collapseWs(m.busy.data), 28) + '")' };
        return { kind: '', why: '' };
      };
      const r = await submitChatPatient(token, SUBMIT_PATIENCE_MS, readyGuard, reply);
      if (token !== state.afkToken) return;
      if (r.stale) { a.readyDone.add(node); a.readyWatch = null; log('Không gửi "' + reply + '" vì ' + r.error + ' (đã xoá chữ vừa điền khỏi ô chat).', 'warn'); return; }
      if (!r.ok) { endAfk('paused', 'Đã điền "' + reply + '" nhưng chưa gửi được (' + r.error + '). Hãy bấm gửi tay rồi bấm Bắt đầu lại.'); return; }
      log('Đã gửi "' + reply + '" bằng ' + r.how + ' (trả lời lời hỏi sẵn sàng).');
    }
    a.readyDone.add(node);
    a.readyWatch = null;
    a.readyTs = Date.now();
    state.readyTsLast = a.readyTs;
    a.readyCount++;
    if (a.cur && a.cur.answered) a.cur.answeredTs = Date.now();   // reset đồng hồ "chờ câu mới" để không báo treo nhầm
    setPhase('running', 'AFK: đã trả lời "' + reply + '". Đang chờ phần tiếp theo...');
    a.lastStatus = state.statusMsg;
  }

  // ===========================================================================
  // §14b  TỰ CHUYỂN SANG BÀI TIẾP THEO  [MỚI v0.0.3 - issue #1]
  // ===========================================================================
  // Khi thấy lời nhắn kết thúc buổi học và bật "Tự chuyển bài": đếm bài, kiểm tra giới hạn maxLessons, tìm nút
  // "Bài tiếp theo" (selector do bạn đặt, hoặc theo nhãn), bấm, rồi chạy tiếp AFK ở bài mới. Hai trường hợp:
  //  (a) trang là SPA, không tải lại: script vẫn chạy; đợi URL/nội dung chat đổi rồi bắt đầu một lần chạy mới (beginNewLesson).
  //  (b) trang tải lại hẳn: script chạy lại từ đầu, nên trước khi bấm ta ghi một "handoff" vào sessionStorage (riêng từng tab,
  //      sống qua lần tải lại) - boot() đọc nó và tự chạy tiếp (resumeAfterReload), giữ nguyên số bài đã xong.
  // AN TOÀN: chỉ bấm khi (1) bật autoNextLesson, (2) vừa thấy lời nhắn kết thúc, (3) chưa đạt maxLessons, (4) nhãn nút khớp danh sách nhãn
  // và không chứa Nộp/Hoàn thành/Kết thúc/Chấm điểm... (isDangerousNav). Bài không có chatbot -> tạm dừng, không tự bỏ qua.
  function saveHandoff(obj) { try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(obj)); return true; } catch (_) { return false; } }
  function loadHandoff() { try { const raw = sessionStorage.getItem(HANDOFF_KEY); return raw ? JSON.parse(raw) : null; } catch (_) { return null; } }
  function clearHandoff() { try { sessionStorage.removeItem(HANDOFF_KEY); } catch (_) { /* bỏ qua */ } }

  let nextCache = { key: null, re: null };
  function nextLessonRegex() {
    const key = state.settings.nextLessonLabels;
    if (nextCache.key === key) return nextCache.re;
    const parts = String(key || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean);
    // So khớp PHẦN ĐẦU nhãn (sau khi bỏ ký hiệu đầu dòng như "› "): "Bài tiếp theo", "Bài tiếp theo →", "Bài tiếp theo: Bài 5".
    const re = parts.length
      ? new RegExp('^(?:' + parts.map(function (p) { return escapeRegExp(nfc(p)).replace(/\s+/g, '\\s+'); }).join('|') + ')(?![\\p{L}\\p{N}])', 'iu')
      : null;
    nextCache = { key: key, re: re };
    return re;
  }
  // Nút chuyển bài có nhãn nộp/hoàn thành/kết thúc/chấm điểm/làm lại... bị loại hoàn toàn (kể cả khi bạn đặt selector).
  function isDangerousNav(el) {
    const full = el.textContent || '';
    const all = [el.getAttribute('aria-label'), el.getAttribute('title'), el.tagName === 'INPUT' ? el.value : '', full.length <= 80 ? full : ''].join(' ');
    return FORBIDDEN_NAV_RE.test(collapseWs(nfc(all)));
  }
  function isDisabledEl(el) {
    return !!(el.disabled || el.getAttribute('aria-disabled') === 'true' || (typeof el.className === 'string' && /(?:^|\s)disabled(?:\s|$)/.test(el.className)));
  }
  // [v0.0.4] Các loại phần tử có thể là nút chuyển bài.
  const NEXT_CLICKABLE_SELECTOR = 'a, button, [role="button"], [role="link"], [role="menuitem"], input[type="button"], input[type="submit"], [tabindex]:not([tabindex="-1"]), [onclick]';
  // [v0.0.4] Dự phòng khi chip không phải button/a: duyệt text node khớp nhãn, rồi leo lên tổ tiên "bấm được"
  // (thẻ/role tương tác, hoặc con trỏ kiểu pointer). Chỉ trả về phần tử thật sự bấm được - không bao giờ trả về đoạn văn thường.
  function clickablesByText(re) {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n = 0;
    while (walker.nextNode() && n++ < MAX_TEXT_NODES && out.length < 8) {
      const node = walker.currentNode;
      const raw = node.data;
      if (!raw || raw.length < 4 || raw.length > 90) continue;
      const t = collapseWs(nfc(raw)).replace(/^[^\p{L}\p{N}]+/u, '');
      if (!t || t.length > 60 || !re.test(t)) continue;
      let el = node.parentElement;
      if (!el || isOwnUI(el) || SKIP_TAGS.has(el.tagName.toUpperCase())) continue;
      let found = null;
      let cur = el;
      for (let d = 0; d < 4 && cur && cur !== document.body; d++, cur = cur.parentElement) {
        const semantic = cur.matches && cur.matches(NEXT_CLICKABLE_SELECTOR);
        let pointer = false;
        try { pointer = styleOf(cur).cursor === 'pointer'; } catch (_) { /* bỏ qua */ }
        if (semantic || pointer) {
          found = cur;
          if (semantic) break;           // thẻ tương tác thật: dừng ngay
          // chỉ cursor:pointer: tiếp tục leo nếu tổ tiên cũng pointer và vẫn là một chip nhỏ có cùng nhãn
          const up = cur.parentElement;
          let upPointer = false;
          try { upPointer = !!up && up !== document.body && styleOf(up).cursor === 'pointer' && collapseWs(nfc(up.textContent || '')).length <= 60; } catch (_) { /* bỏ qua */ }
          if (!upPointer) break;
        } else if (found) break;
      }
      if (found && out.indexOf(found) < 0) out.push(found);
    }
    return out;
  }
  // Tìm nút "Bài tiếp theo". Trả về { el, source, count } hoặc { el: null, error }.
  function findNextLessonControl() {
    const s = state.settings;
    if (s.nextLessonSelector) {
      const m = resolveManual(s.nextLessonSelector, 'Next lesson');
      if (m.error) return { el: null, error: m.error };
      if (isDangerousNav(m.el)) return { el: null, error: 'Next lesson: nút này có nhãn giống nộp bài/hoàn thành/kết thúc nên bị từ chối vì an toàn.' };
      if (isDisabledEl(m.el)) return { el: null, error: 'Next lesson: nút đang bị khoá (disabled), có thể bài này chưa được tính hoàn thành.' };
      return { el: m.el, source: 'selector', count: 1 };
    }
    const re = nextLessonRegex();
    if (!re) return { el: null, error: 'Chưa đặt nhãn nút bài tiếp theo trong Cài đặt.' };
    const panel = currentPanel();
    const hits = [];
    const seen = new Set();
    let disabledHit = null;
    // [v0.0.4] Không còn loại nút nằm trong khung chat: chip "Học bài tiếp theo" hiện ngay dưới lời nhắn kết thúc, BÊN TRONG khung chat.
    // An toàn vẫn giữ nguyên vì nhãn phải khớp danh sách nhãn và qua isDangerousNav (Nộp bài/Hoàn thành/Học lại... bị chặn).
    const consider = function (el) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      if (isOwnUI(el) || !isVisible(el)) return;
      const label = controlLabel(el).replace(/^[^\p{L}\p{N}]+/u, '');
      if (!label || label.length > 60 || !re.test(label)) return;
      if (isDangerousNav(el)) return;
      if (isDisabledEl(el)) { disabledHit = disabledHit || el; return; }
      hits.push({ el: el, label: label, inPanel: !!(panel && panel.contains(el)) });
    };
    queryAll(NEXT_CLICKABLE_SELECTOR).forEach(consider);
    if (!hits.length && !disabledHit) clickablesByText(re).forEach(consider);   // chip dựng bằng div/span (không phải button/a)
    if (hits.length) {
      // Chip trong khung chat gắn với lời nhắn kết thúc MỚI NHẤT -> lấy cái cuối cùng theo thứ tự DOM; sau đó mới tới nút ngoài khung chat.
      const inChat = hits.filter(function (h) { return h.inPanel; }).reverse();
      const outside = hits.filter(function (h) { return !h.inPanel; });
      const ordered = inChat.concat(outside);
      ordered.slice(0, 3).forEach(function (c, i) { dlog('Ứng viên nút bài tiếp #' + (i + 1) + ' "' + truncate(c.label, 30) + '" ' + (c.inPanel ? '[trong khung chat] ' : '') + describeEl(c.el)); });
      return { el: ordered[0].el, source: 'nhãn "' + truncate(ordered[0].label, 30) + '"' + (ordered[0].inPanel ? ' trong khung chat' : ''), count: ordered.length };
    }
    return { el: null, error: disabledHit
      ? 'Nút bài tiếp theo đang bị khoá (disabled): có thể bài này chưa được tính hoàn thành.'
      : 'Không thấy nút khớp nhãn "' + truncate(s.nextLessonLabels, 60) + '" trên trang (kể cả trong khung chat).' };
  }
  // Ngủ nhưng thoát sớm khi vòng AFK bị huỷ (bấm Dừng).
  async function sleepAfk(ms, token) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (token !== state.afkToken) return false;
      await sleep(Math.min(250, Math.max(0, end - Date.now())));
    }
    return token === state.afkToken;
  }

  // Đã thấy lời nhắn kết thúc buổi học (afkStep gọi).
  async function afkLessonEnded(token, endNode) {
    const s = state.settings, a = state.afk, L = state.lessons;
    L.done++;
    if (!s.autoNextLesson) {
      endAfk('done', 'Buổi học đã kết thúc (thấy lời nhắn kết thúc). Đã tự dừng sau ' + a.count + ' câu trả lời.');
      return;
    }
    if (L.done >= s.maxLessons) {
      endAfk('done', 'Đã xong ' + L.done + ' bài (đạt giới hạn ' + s.maxLessons + ' bài). Đã tự dừng; bài cuối có ' + a.count + ' câu trả lời.');
      return;
    }
    log('Hết bài ' + L.done + '/' + s.maxLessons + ' (' + a.count + ' câu trả lời). Chuẩn bị sang bài tiếp theo...');
    setPhase('running', 'AFK: hết bài ' + L.done + '/' + s.maxLessons + ', đợi ' + s.nextLessonDelaySec + ' giây rồi sang bài tiếp theo...');
    if (!(await sleepAfk(s.nextLessonDelaySec * 1000, token))) return;
    const nxt = findNextLessonControl();
    if (!nxt.el) {
      endAfk('paused', 'Hết bài ' + L.done + '/' + s.maxLessons + ' nhưng không bấm được sang bài tiếp: ' + nxt.error + ' Hãy đặt Next Lesson Selector trong Cài đặt, hoặc chuyển bài tay rồi bấm Bắt đầu lại.');
      return;
    }
    if (isDangerousNav(nxt.el)) { endAfk('paused', 'Nút bài tiếp theo bị từ chối vì nhãn giống nộp bài/hoàn thành. Hãy chuyển bài tay.'); return; }   // lớp chặn cuối
    const label = truncate(controlLabel(nxt.el), 40);
    const fromUrl = location.href;
    a.nav = { fromUrl: fromUrl, ts: Date.now(), endNode: endNode, changedTs: 0 };
    saveHandoff({ done: L.done, ts: Date.now(), fromUrl: fromUrl });      // phòng trường hợp trang tải lại hẳn
    log('Sang bài tiếp theo: bấm "' + label + '" (' + nxt.source + ', ' + describeEl(nxt.el) + ').');
    setAfkStatus('AFK: đã bấm "' + label + '", đang đợi trang đổi bài...');
    try { nxt.el.click(); }
    catch (e) {
      a.nav = null;
      endAfk('paused', 'Không bấm được nút bài tiếp theo: ' + ((e && e.message) || e));
    }
  }
  // Đã bấm "Bài tiếp theo": đợi URL hoặc nội dung chat đổi (trang SPA), rồi bắt đầu lượt chạy mới.
  async function afkAwaitNavigation() {
    const s = state.settings, a = state.afk, nav = a.nav, now = Date.now();
    const endRe = endMarkerRegex();
    const endGone = !nav.endNode || !nav.endNode.isConnected || !(endRe && endRe.test(nfc(nav.endNode.data || '')));
    const urlChanged = location.href !== nav.fromUrl;
    // [v0.0.4] Chip nằm trong khung chat: bài mới có thể được nối tiếp NGAY TRONG cuộc chat cũ (lời nhắn kết thúc vẫn còn,
    // câu hỏi mới hiện ra bên dưới). Thấy dòng hướng dẫn định dạng nằm SAU lời nhắn kết thúc cũ = bài mới đã bắt đầu.
    let appended = false;
    if (!urlChanged && !endGone && nav.endNode && nav.endNode.isConnected) {
      try { const mk = scanMarkers(); appended = !!(mk.hint && isStrictlyAfter(nav.endNode, mk.hint)); } catch (_) { /* bỏ qua */ }
    }
    if (urlChanged || endGone || appended) {
      if (!nav.changedTs) { nav.changedTs = now; setAfkStatus('AFK: đã chuyển bài, đợi trang tải xong...'); return; }
      if (now - nav.changedTs >= 2500) beginNewLesson(urlChanged ? 'URL đổi' : (endGone ? 'nội dung chat đổi' : 'chatbot ra câu mới ngay trong khung chat'));
      return;
    }
    if (now - nav.ts > s.nextLessonWaitSec * 1000) {
      endAfk('paused', 'Đã bấm nút bài tiếp theo nhưng sau ' + s.nextLessonWaitSec + ' giây trang vẫn không đổi. Đã tạm dừng: hãy kiểm tra nút / đặt Next Lesson Selector trong Cài đặt, hoặc chuyển bài tay rồi bấm Bắt đầu lại.');
      return;
    }
    setAfkStatus('AFK: đã bấm nút bài tiếp theo, đang đợi trang đổi bài...');
  }
  // Làm sạch popup (không đụng vào việc AFK có đang chạy hay không).
  function clearPopup() {
    state.scannedHash = ''; state.questionEl = null; state.fullResponse = '';
    state.answerSource = ''; state.answerUncertain = false; state.answerEdited = false;
    state.questionInfo = ''; state.canvasData = '';
    ui.question.value = ''; ui.answer.value = '';
  }
  // Sang bài mới (SPA): lượt chạy mới, số bài đã xong (state.lessons) được giữ nguyên.
  function beginNewLesson(why) {
    clearHandoff();
    settleConfirm('stale');
    state.waitToken++;
    clearPopup();
    const run = newAfkRun();
    run.fromNav = true;
    run.lessonStartTs = Date.now();
    state.afk = run;
    syncContextBox();
    refreshSubject();
    log('Bài mới ' + (state.lessons.done + 1) + '/' + state.settings.maxLessons + ' (' + why + '): ' + location.pathname);
    setPhase('running', 'AFK: đã sang bài ' + (state.lessons.done + 1) + '/' + state.settings.maxLessons + '. Đang đợi chatbot...');
  }
  // Trang tải lại hẳn sau khi bấm "Bài tiếp theo": đọc handoff (một lần) và chạy tiếp AFK.
  function resumeAfterReload() {
    const hand = loadHandoff();
    if (!hand) return;
    clearHandoff();                                   // dùng một lần
    const s = state.settings;
    if (!s.autoNextLesson || !s.autoAnswer) return;
    if (!hand.ts || Date.now() - hand.ts > RESUME_WINDOW_MS) { log('Bỏ qua phiên chuyển bài cũ (quá ' + Math.round(RESUME_WINDOW_MS / 1000) + ' giây).', 'warn'); return; }
    if (!getGeminiKey()) return;
    state.lessons = { done: Math.max(0, Number(hand.done) || 0) };
    log('Trang đã tải lại sau khi chuyển bài: tiếp tục AFK ở bài ' + (state.lessons.done + 1) + '/' + s.maxLessons + '.');
    setTimeout(function () { if (!state.running) startWatching({ resume: true }); }, 1500);   // chờ trang dựng xong
  }

  // Vòng lặp nối tiếp dùng fastTimeout (Web Worker) + Silent Audio để không bị bóp tốc độ khi ẩn tab.
  function startLoop() {
    startSilentAudio();
    const token = ++state.afkToken;
    const tick = async function () {
      state.loopTimer = null;
      if (token !== state.afkToken || !state.running) return;
      try {
        if (state.settings.autoAnswer) await afkStep(token);
        else scanQuestion({ auto: true });                     // chế độ chỉ-quét: cập nhật popup khi câu hỏi đổi
      } catch (e) { if (!(e && e.cancelled)) logError('Vòng AFK', e); }
      if (token !== state.afkToken || !state.running) return;
      state.loopTimer = fastTimeout(tick, state.settings.pollIntervalMs);
    };
    state.loopTimer = fastTimeout(tick, 150);
  }
  function startWatching(opts) {
    const resume = !!(opts && opts.resume);
    if (state.running) { setStatus('Đang chạy rồi.'); return; }
    const s = state.settings;
    if (s.autoAnswer && !getGeminiKey()) {
      showGeminiBox();
      setPhase(restingPhase(), 'Chưa có Gemini API key. Dán key vào khung Gemini API, bấm Lưu key rồi bấm Bắt đầu lại.');
      return;
    }
    state.afk = newAfkRun();
    if (resume) { state.afk.fromNav = true; state.afk.lessonStartTs = Date.now(); }
    else { state.lessons = { done: 0 }; clearHandoff(); }
    state.running = true;
    state.afkActive = !!s.autoAnswer;
    state.everStopped = false;
    setPhase(state.scannedHash ? 'ready' : 'running', s.autoAnswer
      ? 'AFK đã bật. Đang theo dõi chatbot...'
      : 'Đã bắt đầu theo dõi trang (chỉ quét, không tự trả lời).');
    refreshSubject();
    log('Bắt đầu ' + (s.autoAnswer ? 'AFK' : 'theo dõi') + ' (' + location.hostname + ')' +
      (s.autoAnswer && s.autoNextLesson ? ', tự chuyển bài: tối đa ' + s.maxLessons + ' bài' : '') + (resume ? ' [tiếp tục sau khi tải lại]' : '') + '.');
    startLoop();
  }
  function stopWatching() {
    const was = state.running;
    stopLoop();
    clearHandoff();
    state.everStopped = true;
    setPhase('stopped', was ? 'Đã dừng.' : 'Chưa bắt đầu.');
    log('Đã dừng.');
  }

  function resetState() {
    settleConfirm('stale');
    state.waitToken++;
    clearPopup();
    state.busy = { scan: false, send: false, fill: false };
    // Không xoá trí nhớ của lần chạy AFK (state.afk.cur): reset chỉ làm sạch popup, không được khiến AFK trả lời lại câu cũ.
    setPhase(restingPhase(), 'Đã đặt lại trạng thái.');
  }

  // ---- Menu Tampermonkey -----------------------------------------------------------
  // Menu gọi đúng các hàm mà nút popup gọi, nên không trùng logic.
  function registerMenus() {
    if (state.menusRegistered || typeof GM_registerMenuCommand !== 'function') return;
    state.menusRegistered = true;
    const reg = function (name, fn, reveal) {
      try {
        GM_registerMenuCommand(name, function () {
          if (reveal) showPanel();
          safe(name, fn)();
        });
      } catch (e) { dlog('Đăng ký menu lỗi: ' + e.message); }
    };
    reg('NDG Scanner: Toggle panel', togglePanel, false);
    reg('NDG Scanner: Toggle EduNext Dark Mode', function () {
      if (!state.theme) state.theme = sanitizeTheme({});
      state.theme.page.mode = state.theme.page.mode === 'dark' ? 'off' : 'dark';
      applyPageTheme(true);
      persistTheme();
      syncThemeUI();
      log('EduNext Dark Mode: ' + (state.theme.page.mode === 'dark' ? 'BẬT' : 'TẮT') + '.');
    }, false);
    reg('NDG Scanner: Start (AFK)', startWatching, true);
    reg('NDG Scanner: Stop', stopWatching, true);
    reg('NDG Scanner: Scan question', function () { return scanQuestion(); }, true);
  }

  // ---- Khởi động / dọn dẹp -------------------------------------------------------
  function cleanup() {
    stopLoop();
    window.removeEventListener('resize', onResize);
  }
  function boot() {
    if (state.booted) return;                                  // DOMContentLoaded và đường chạy ngay có thể đua nhau
    if (!document.body) { setTimeout(boot, 200); return; }
    state.booted = true;
    try {
      loadSettings();
      loadTheme();
      loadThemeProfiles();
      ensureStyle();
      buildUI();
      applyPageTheme(true);
      registerMenus();
      installTabVisibilityGuard();
      window.addEventListener('pagehide', cleanup);            // pagehide (không dùng beforeunload để khỏi hiện hộp thoại)
      window.addEventListener('resize', onResize);
      log(APP + ' v' + VERSION + ' sẵn sàng trên ' + location.hostname + '. Bấm Bắt đầu để chạy AFK.');
      resumeAfterReload();                                     // vừa tải lại sau khi chuyển bài? chạy tiếp
      setTimeout(function () { try { refreshSubject(); } catch (_) { /* không quan trọng */ } }, 3000);   // [v0.0.6] quét môn học khi trang đã dựng xong
    } catch (e) {
      state.booted = false;
      try { console.error('[' + APP + '] khởi động lỗi:', e); } catch (_) { /* bỏ qua */ }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

})();
