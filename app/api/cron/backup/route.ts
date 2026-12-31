import { NextRequest, NextResponse } from "next/server";
import { createBackup } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily scheduled backup (see vercel.json cron).
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET
 * is set. Manual calls may send the same header or `x-cron-secret`.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const provided =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-cron-secret") ||
    "";
  if (secret && provided !== secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const backup = await createBackup("auto", "Scheduled daily backup");
    return NextResponse.json({ ok: true, backup });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Scheduled backup failed." },
      { status: 503 }
    );
  }
}
