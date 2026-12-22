import "server-only";

import { getCurrentUser } from "@/lib/auth/dal";

import { isWishlisted } from "./wishlist";

/** What the product page needs to know about the person looking at it. */
export type ProductViewer = {
  signedIn: boolean;
  email: string;
  wishlisted: boolean;
};

export async function getProductViewer(
  productId: number,
): Promise<ProductViewer> {
  const user = await getCurrentUser();
  if (!user) return { signedIn: false, email: "", wishlisted: false };
  return {
    signedIn: true,
    email: user.email,
    wishlisted: await isWishlisted(user.id, productId),
  };
}
