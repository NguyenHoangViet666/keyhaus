/**
 * Addresses of uploaded images. Names are made by the server: 24 random
 * letters and digits, always WebP, no folders. Nothing else is ever read
 * from or written to the upload folder, so there is no path to escape.
 */
const FILE_NAME = /^[a-z0-9]{24}\.webp$/;
const URL_PREFIX = "/api/uploads/";

export const isUploadName = (name: string): boolean => FILE_NAME.test(name);

export const uploadUrl = (name: string): string => `${URL_PREFIX}${name}`;

/** File name behind an address of ours, or null. */
export function uploadNameOf(url: string): string | null {
  if (!url.startsWith(URL_PREFIX)) return null;
  const name = url.slice(URL_PREFIX.length);
  return isUploadName(name) ? name : null;
}
