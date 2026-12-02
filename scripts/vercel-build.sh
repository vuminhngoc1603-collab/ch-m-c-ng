#!/bin/sh
# Build trên Vercel: tạo bảng, nạp dữ liệu mặc định, rồi build Next.js.
# Hỗ trợ cả Neon (có DATABASE_URL_UNPOOLED) lẫn Prisma Postgres (chỉ có DATABASE_URL).
# Nếu dự án có database Neon gắn với tiền tố NEON (NEON_DATABASE_URL): dùng Neon,
# và lần build production đầu tiên chép dữ liệu từ database cũ (DATABASE_URL) sang Neon.
set -e
export DATABASE_URL_UNPOOLED="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"
npx prisma generate
if [ -n "$NEON_DATABASE_URL" ]; then
  OLD_DATABASE_URL="$DATABASE_URL"
  OLD_DATABASE_URL_UNPOOLED="$DATABASE_URL_UNPOOLED"
  export DATABASE_URL="$NEON_DATABASE_URL"
  export DATABASE_URL_UNPOOLED="${NEON_DATABASE_URL_UNPOOLED:-$NEON_DATABASE_URL}"
  npx prisma migrate deploy
  if [ "$VERCEL_ENV" = "production" ]; then
    OLD_DATABASE_URL="$OLD_DATABASE_URL" OLD_DATABASE_URL_UNPOOLED="$OLD_DATABASE_URL_UNPOOLED" npx tsx scripts/copy-db.ts
  fi
else
  npx prisma migrate deploy
fi
npx tsx prisma/seed.ts
npx next build
