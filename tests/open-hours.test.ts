import { describe, expect, it } from "vitest";
import { alwaysOpenPath, isOpen, nextOpen, parseOpenHours } from "@/lib/open-hours";

const at = (hhmm: string) => new Date(`2026-12-01T${hhmm}:00+07:00`);

describe("giờ mở web", () => {
  const w = parseOpenHours();
  it("mở quanh giờ chấm công và buổi tối", () => {
    for (const t of ["07:45", "07:55", "08:25", "09:04", "11:30", "12:14", "13:25", "14:04", "17:00", "19:10", "22:29"]) expect(isOpen(at(t), w), t).toBe(true);
  });
  it("đóng ngoài giờ", () => {
    for (const t of ["00:00", "07:44", "08:05", "08:24", "09:05", "10:00", "11:29", "12:15", "13:24", "14:05", "16:59", "22:30", "23:59"]) expect(isOpen(at(t), w), t).toBe(false);
  });
  it("mở lại lúc", () => {
    expect(nextOpen(at("10:00"), w)).toBe(11 * 60 + 30);
    expect(nextOpen(at("02:00"), w)).toBe(7 * 60 + 45);
    expect(nextOpen(at("23:00"), w)).toBe(7 * 60 + 45);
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
