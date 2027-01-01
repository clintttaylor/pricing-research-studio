import { buildLlmsText } from "@/lib/public-copy";
import { publicSiteOrigin } from "@/lib/site";

export async function GET() {
  return new Response(buildLlmsText(publicSiteOrigin()), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
}
