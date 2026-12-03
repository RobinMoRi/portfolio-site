import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { PRISMIC_CACHE_TAG } from "@/prismicio";

/**
 * Called by a Prismic webhook when content is published. Clears the cached
 * Prismic responses so the next visitor sees the new content.
 *
 * If PRISMIC_WEBHOOK_SECRET is set, the request must carry the same secret
 * (Prismic sends it in the JSON body), so strangers can't flush the cache.
 */
export async function POST(request: Request) {
  const expectedSecret = process.env.PRISMIC_WEBHOOK_SECRET;

  if (expectedSecret) {
    const body = (await request.json().catch(() => null)) as {
      secret?: string;
    } | null;

    if (body?.secret !== expectedSecret) {
      return NextResponse.json({ error: "Invalid secret" }, { status: 401 });
    }
  }

  revalidateTag(PRISMIC_CACHE_TAG, { expire: 0 });

  return NextResponse.json({ revalidated: true, now: Date.now() });
}
