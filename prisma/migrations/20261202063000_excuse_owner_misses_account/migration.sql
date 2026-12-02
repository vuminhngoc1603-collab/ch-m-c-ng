-- Bản trước nhắm nhầm tài khoản: sân cần sửa là tài khoản Google đang dùng trên web. Cùng nội dung, đổi tài khoản.
-- rồi tính lại bộ đếm bỏ bữa. Tài khoản được nhận diện bằng md5 của email (không ghi email vào mã nguồn). Chạy 1 lần.

CREATE TEMP TABLE owner2_target AS
SELECT "id" AS "userId" FROM "User" WHERE md5(lower("email")) = '99eec291bcccd826f393771743104357';

UPDATE "Attendance" a SET "feedStatus" = 'EXCUSED'
FROM "Shift" sh
WHERE sh."id" = a."shiftId"
  AND a."userId" IN (SELECT "userId" FROM owner2_target)
  AND a."feedStatus" = 'MISSED'
  AND ((a."day" = '2026-11-27' AND sh."feedEnd" >= 720) OR (a."day" = '2026-12-02' AND sh."feedEnd" < 720));

CREATE TEMP TABLE owner2_slots AS
SELECT a."userId", a."feedStatus", a."day",
       (a."day"::date + sh."feedEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') AS t
FROM "Attendance" a JOIN "Shift" sh ON sh."id" = a."shiftId"
WHERE a."userId" IN (SELECT "userId" FROM owner2_target) AND a."feedStatus" IN ('FED', 'MISSED');

CREATE TEMP TABLE owner2_anchors AS
SELECT u."userId",
  GREATEST(
    COALESCE((SELECT max(t) FROM owner2_slots st WHERE st."userId" = u."userId" AND st."feedStatus" = 'FED'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(p."diedAt") FROM "Pet" p WHERE p."userId" = u."userId" AND p."status" = 'DEAD'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(pe."createdAt") FROM "Penalty" pe WHERE pe."userId" = u."userId"), TIMESTAMP '1970-01-01')
  ) AS streak_from,
  GREATEST(
    COALESCE((SELECT max(p."diedAt") FROM "Pet" p WHERE p."userId" = u."userId" AND p."status" = 'DEAD'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(pe."createdAt") FROM "Penalty" pe WHERE pe."userId" = u."userId"), TIMESTAMP '1970-01-01')
  ) AS month_from
FROM owner2_target u;

WITH cur AS (SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS period)
UPDATE "User" usr
SET "missStreak" = (
      SELECT count(*)::int FROM owner2_slots st
      WHERE st."userId" = usr."id" AND st."feedStatus" = 'MISSED' AND st.t > an.streak_from
    ),
    "monthMissPeriod" = cur.period,
    "monthMisses" = (
      SELECT count(*)::int FROM owner2_slots st
      WHERE st."userId" = usr."id" AND st."feedStatus" = 'MISSED' AND st."day" LIKE cur.period || '-%' AND st.t > an.month_from
    )
FROM owner2_anchors an, cur
WHERE an."userId" = usr."id";

INSERT INTO "ActivityLog" ("id", "userId", "action", "createdAt")
SELECT 'owner-excuse2-' || "userId", "userId", 'admin.excuseMisses', now() FROM owner2_target;
