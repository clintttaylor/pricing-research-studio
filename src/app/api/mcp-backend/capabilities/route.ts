import { handleMcpCapabilities } from "@/lib/mcp/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleMcpCapabilities(request);
}
