import { databaseConfigured, sql } from "@/lib/db";
import { healthResponse } from "@/lib/health";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  if (!databaseConfigured()) {
    return Response.json(
      { ok: true, db: "unconfigured" },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }
  return healthResponse(() => sql("select 1 as ok"));
}
