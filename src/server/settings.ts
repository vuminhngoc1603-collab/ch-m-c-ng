import { cache } from "react";
import { prisma, type Tx } from "@/lib/db";
import { mergeRules, type Rules } from "@/lib/rules";

async function loadRules(tx: Tx): Promise<Rules> {
  const row = await tx.setting.findUnique({ where: { key: "rules" } });
  return mergeRules(row?.value);
}

/** Đọc luật 1 lần cho mỗi lượt tải trang (giảm số truy vấn DB, gói Prisma Postgres Free giới hạn 100K lượt/tháng). */
const cachedRules = cache(() => loadRules(prisma));

export async function getRules(tx: Tx = prisma): Promise<Rules> {
  // Trong transaction phải đọc qua tx để thấy dữ liệu mới nhất.
  return tx === prisma ? cachedRules() : loadRules(tx);
}

export async function saveRules(rules: Rules) {
  await prisma.setting.upsert({
    where: { key: "rules" },
    create: { key: "rules", value: rules },
    update: { value: rules },
  });
}
