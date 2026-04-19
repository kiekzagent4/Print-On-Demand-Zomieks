/**
 * OG image helper (plan #8).
 *
 * `generateOgImage` in @zomieks/design-tool takes a URL string and loads it
 * via <img crossOrigin="anonymous">. During publish the mockup is still an
 * unuploaded Blob — rather than wait for the R2 PUT to finish just to read
 * its URL back, we make a local `blob:` URL, pass that through, and revoke
 * it once the OG image is rendered. Same visual result, no network round
 * trip, no CORS complications.
 *
 * Returns null on any failure so publish never fails wholesale because the
 * branded share card couldn't be generated.
 */

import { generateOgImage } from "@zomieks/design-tool";

export async function generateProductOgImage(
  frontMockup: Blob,
  productName: string,
): Promise<Blob | null> {
  const objectUrl = URL.createObjectURL(frontMockup);
  try {
    return await generateOgImage(objectUrl, productName);
  } catch (err) {
    console.warn("[ogImage] generateOgImage failed:", err);
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
