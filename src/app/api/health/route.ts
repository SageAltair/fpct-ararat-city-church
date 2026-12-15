import { NextResponse } from "next/server";
import { databasePool } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    await databasePool.query("SELECT 1");
    return NextResponse.json({
      status: "ok",
      application: "fpct-ararat-city-church",
      database: "connected",
    });
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        application: "fpct-ararat-city-church",
        database: "unavailable",
      },
      { status: 503 },
    );
  }
}
