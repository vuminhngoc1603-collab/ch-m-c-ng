import { NextResponse, type NextRequest } from "next/server";
import { alwaysOpenPath, isOpen, parseOpenHours } from "@/lib/open-hours";

// Ngoài giờ mở web: chuyển sang trang "đang đóng" (trang tĩnh, không gọi database).
export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (alwaysOpenPath(path)) return NextResponse.next();
  if (isOpen(new Date(), parseOpenHours(process.env.OPEN_HOURS ?? undefined))) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/closed";
  url.search = "";
  return NextResponse.rewrite(url);
}

export const config = {
  // Bỏ qua file tĩnh (ảnh con giáp, css, js).
  matcher: ["/((?!_next/|favicon|zodiac/|rig/|garden/|.*\\.(?:png|jpg|jpeg|webp|svg|ico|css|js|json|mp4)$).*)"],
};
