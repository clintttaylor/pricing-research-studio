export async function healthResponse(ping: () => Promise<unknown>): Promise<Response> {
  try {
    await ping();
    return Response.json(
      { ok: true, db: "ok" },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { ok: false, db: "error" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
