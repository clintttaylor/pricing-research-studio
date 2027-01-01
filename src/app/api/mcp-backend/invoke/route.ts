import { handleMcpInvoke } from "@/lib/mcp/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleMcpInvoke(request);
}
