import { env } from "cloudflare:workers";
import { researchHandler } from "../../../server/study";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  if (!env.DB) return Response.json({ error: "Study storage is unavailable." }, { status: 503 });
  return researchHandler(request, { db: env.DB, split: env.STUDY_SPLIT, cases: [], researchKey: env.RESEARCH_KEY });
}
export const POST = GET;
