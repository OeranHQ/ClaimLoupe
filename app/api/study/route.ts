import { env } from "cloudflare:workers";
import { demoCases } from "../../../study/demo-cases";
import { studyHandler } from "../../../server/study";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  if (!env.DB) return Response.json({ error: "Study storage is unavailable." }, { status: 503 });
  return studyHandler(request, { db: env.DB, split: env.STUDY_SPLIT, cases: demoCases });
}
export const POST = GET;
