/**
 * Chép toàn bộ dữ liệu từ database cũ (OLD_DATABASE_URL) sang database mới (DATABASE_URL), dùng khi chuyển sang Neon.
 * Chạy trong lúc build production (scripts/vercel-build.sh), sau khi đã tạo bảng trên database mới.
 *  - Database mới đã có người dùng -> coi như đã chép rồi, bỏ qua (chạy lại không sao).
 *  - Trước khi chép: chạy migration trên database cũ (vd bản sửa dữ liệu lúc web sập) để dữ liệu chép sang là bản mới nhất.
 *  - Database mới chưa có người dùng -> xoá dữ liệu mặc định (ca, cấu hình do seed tạo) rồi chép nguyên id từ database cũ.
 * Không in ra chuỗi kết nối.
 */
import { execSync } from "node:child_process";
import { Prisma, PrismaClient } from "@prisma/client";

// Theo thứ tự khoá ngoại: bảng cha trước.
const MODELS = [
  "User", "Account", "Session", "VerificationToken", "Shift", "ShiftRegistration", "Holiday", "HolidaySkip",
  "LeaveRequest", "Attendance", "CoinLedger", "Theft", "PointLedger", "MonthlySettlement", "Pet", "Penalty",
  "SkillUse", "AllowedNetwork", "Setting", "ActivityLog",
] as const;

const delegate = (c: PrismaClient, m: string) =>
  (c as unknown as Record<string, { findMany: (a: object) => Promise<Record<string, unknown>[]>; createMany: (a: object) => Promise<{ count: number }>; count: () => Promise<number> }>)[
    m[0].toLowerCase() + m.slice(1)
  ];

async function main() {
  const oldUrl = process.env.OLD_DATABASE_URL;
  const newUrl = process.env.DATABASE_URL;
  if (!oldUrl || !newUrl || oldUrl === newUrl) {
    console.log("[copy-db] Không có database cũ để chép, bỏ qua.");
    return;
  }
  const dst = new PrismaClient({ datasourceUrl: newUrl });
  if ((await dst.user.count()) > 0) {
    console.log("[copy-db] Database mới đã có dữ liệu, bỏ qua.");
    await dst.$disconnect();
    return;
  }

  console.log("[copy-db] Chạy migration trên database cũ trước khi chép...");
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: oldUrl, DATABASE_URL_UNPOOLED: process.env.OLD_DATABASE_URL_UNPOOLED || oldUrl },
  });

  const src = new PrismaClient({ datasourceUrl: oldUrl });
  const jsonFields = new Map(
    Prisma.dmmf.datamodel.models.map((m) => [m.name, m.fields.filter((f) => f.type === "Json").map((f) => f.name)]),
  );

  const tables = MODELS.map((m) => `"${m}"`).join(", ");
  await dst.$executeRawUnsafe(`TRUNCATE ${tables} CASCADE`);

  for (const m of MODELS) {
    const rows = await delegate(src, m).findMany({});
    const jf = jsonFields.get(m) ?? [];
    const data = rows.map((r) => {
      const o = { ...r };
      for (const f of jf) if (o[f] === null) o[f] = Prisma.DbNull;
      return o;
    });
    for (let i = 0; i < data.length; i += 1000) {
      await delegate(dst, m).createMany({ data: data.slice(i, i + 1000) });
    }
    const n = await delegate(dst, m).count();
    if (n !== rows.length) throw new Error(`[copy-db] ${m}: chép ${n}/${rows.length} dòng`);
    console.log(`[copy-db] ${m}: ${n} dòng`);
  }
  await src.$disconnect();
  await dst.$disconnect();
  console.log("[copy-db] Xong.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
