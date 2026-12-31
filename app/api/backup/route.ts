import { NextRequest, NextResponse } from "next/server";
import { createBackup, listBackups } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const backups = await listBackups();
    return NextResponse.json({ backups });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Backup list failed." },
      { status: 503 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const backup = await createBackup("manual", String(body?.note ?? "Manual backup"));
    return NextResponse.json({ backup }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Backup failed." },
      { status: 503 }
    );
  }
}
