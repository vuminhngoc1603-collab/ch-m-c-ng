// Giờ mở web (giờ VN). Ngoài các khung này web đóng, không truy vấn database,
// để database (Neon Free, tính theo giờ compute) được ngủ.
// Mặc định: trước/sau 5 phút quanh các khung cho ăn sáng và chiều, trưa mở trong khung đóng cửa 11h30–12h15,
// buổi tối 17h–22h30 (đóng cửa chiều, ca tối 19h, đóng cửa 22h15–22h30 và trộm xu).
// Đổi bằng biến môi trường OPEN_HOURS, vd "07:20-09:30,19:00-24:00"; "off" = luôn mở.
// Lưu ý: không đọc ca từ database (middleware không được gọi DB), admin sửa giờ ca thì sửa cả OPEN_HOURS.

export const DEFAULT_OPEN_HOURS = "07:45-08:05,08:25-09:05,11:30-12:15,13:25-14:05,17:00-22:30";

export type Window = { start: number; end: number };

function toMin(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** null = luôn mở. */
export function parseOpenHours(spec: string | undefined = DEFAULT_OPEN_HOURS): Window[] | null {
  const raw = (spec ?? "").trim();
  if (!raw || raw.toLowerCase() === "off") return null;
  const list = raw
    .split(",")
    .map((p) => p.split("-"))
    .map(([a, b]) => ({ start: toMin(a ?? ""), end: toMin(b ?? "") }))
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start)
    .sort((x, y) => x.start - y.start);
  return list.length ? list : null;
}

export function vnMinutes(now: Date): number {
  const d = new Date(now.getTime() + 7 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function isOpen(now: Date, windows: Window[] | null): boolean {
  if (!windows) return true;
  const m = vnMinutes(now);
  return windows.some((w) => m >= w.start && m < w.end);
}

/** Khung mở tiếp theo (phút trong ngày), dùng để hiện "mở lại lúc ...". */
export function nextOpen(now: Date, windows: Window[] | null): number | null {
  if (!windows?.length) return null;
  const m = vnMinutes(now);
  return (windows.find((w) => w.start > m) ?? windows[0]).start;
}

export function fmtHm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}h${String(min % 60).padStart(2, "0")}`;
}

/** Đường dẫn luôn mở: admin, đăng nhập, job quét, trang "đang đóng". */
export function alwaysOpenPath(path: string): boolean {
  return (
    path === "/closed" ||
    path === "/login" ||
    path.startsWith("/admin") ||
    path.startsWith("/api/auth") ||
    path === "/api/cron" ||
    path === "/api/report" ||
    path === "/api/roster"
  );
}
