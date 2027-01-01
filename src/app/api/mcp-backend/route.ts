import { handleMcpCapabilities, handleMcpInvoke } from "@/lib/mcp/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleMcpCapabilities(request);
}

export async function POST(request: Request) {
  return handleMcpInvoke(request);
}
