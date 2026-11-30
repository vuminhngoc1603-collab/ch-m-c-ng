import { fmtHm, nextOpen, parseOpenHours } from "@/lib/open-hours";

// Trang tĩnh, không gọi database.
export const dynamic = "force-dynamic";

export default function ClosedPage() {
  const windows = parseOpenHours(process.env.OPEN_HOURS ?? undefined) ?? [];
  const next = nextOpen(new Date(), windows);
  return (
    <main className="login">
      <div className="card">
        <div style={{ fontSize: 48 }}>🌙</div>
        <h1>Sân đang đóng cửa</h1>
        <p className="muted">Các con giáp đang ngủ. Web chỉ mở quanh giờ chấm công và buổi tối để trộm xu.</p>
        {next != null && <p><b>Mở lại lúc {fmtHm(next)}</b> (giờ Việt Nam).</p>}
        <p className="muted small">Giờ mở: {windows.map((w) => `${fmtHm(w.start)}–${fmtHm(w.end)}`).join(" · ")}</p>
        <p className="small" style={{ marginTop: 16 }}><a href="/admin">Admin vào trang quản trị</a></p>
      </div>
    </main>
  );
}
