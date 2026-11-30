import { describe, expect, it } from "vitest";
import { alwaysOpenPath, isOpen, nextOpen, parseOpenHours } from "@/lib/open-hours";

const at = (hhmm: string) => new Date(`2026-12-01T${hhmm}:00+07:00`);

describe("giờ mở web", () => {
  const w = parseOpenHours();
  it("mở quanh giờ chấm công và buổi tối", () => {
    for (const t of ["07:20", "08:45", "11:35", "12:10", "13:50", "17:40", "19:00", "22:20", "23:59"]) expect(isOpen(at(t), w), t).toBe(true);
  });
  it("đóng ngoài giờ", () => {
    for (const t of ["00:00", "03:00", "07:19", "10:00", "12:45", "15:00", "18:30", "18:59"]) expect(isOpen(at(t), w), t).toBe(false);
  });
  it("mở lại lúc", () => {
    expect(nextOpen(at("10:00"), w)).toBe(11 * 60);
    expect(nextOpen(at("02:00"), w)).toBe(7 * 60 + 20);
  });
  it("off = luôn mở", () => {
    expect(parseOpenHours("off")).toBeNull();
    expect(isOpen(at("03:00"), parseOpenHours("off"))).toBe(true);
  });
  it("admin và đăng nhập luôn mở", () => {
    expect(alwaysOpenPath("/admin/settings")).toBe(true);
    expect(alwaysOpenPath("/api/auth/callback/google")).toBe(true);
    expect(alwaysOpenPath("/")).toBe(false);
    expect(alwaysOpenPath("/schedule")).toBe(false);
  });
});
