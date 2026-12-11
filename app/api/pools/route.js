import { botPools } from "../../../lib/pools.js";
export const maxDuration = 60;
export async function GET() {
  const r = await botPools(20);
  return Response.json(r, { status: r.error ? 502 : 200, headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
}
