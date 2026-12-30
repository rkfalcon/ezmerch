import { timingSafeEqual } from "node:crypto";
import { deliverQueuedEmail } from "@/lib/email/delivery";

export const maxDuration = 120;
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  let sent = 0;
  for (let i = 0; i < 5; i++) {
    const result = await deliverQueuedEmail("order");
    if (!result.sent) break;
    sent++;
  }
  return Response.json({ sent });
}
