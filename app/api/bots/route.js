import { topBots } from "../../../lib/kv.js";
export const dynamic = "force-dynamic";
export async function GET() {
  const bots = await topBots(10).catch(() => null);
  return Response.json({ bots }, { headers: { "cache-control": "public, s-maxage=300" } });
}
