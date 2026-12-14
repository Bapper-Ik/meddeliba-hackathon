"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { demoIdentityById } from "@/lib/auth/directory";
import { accessCodeMatches, createSession, destroySession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/guard";
import { actorFromIdentity } from "@/lib/auth/directory";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import type { Role } from "@/lib/auth/token";

const SIGN_IN_WINDOW_MS = 5 * 60_000;
const SIGN_IN_LIMIT = 10;

function homeFor(role: Role): string {
  switch (role) {
    case "patient":
      return "/orders";
    case "pharmacy":
      return "/pharmacy";
    case "rider":
      return "/courier";
    case "admin":
      return "/ops";
  }
}

function signInError(message: string, next: string): never {
  const nextParam = next ? `&next=${encodeURIComponent(next)}` : "";
  redirect(`/sign-in?error=${encodeURIComponent(message)}${nextParam}`);
}

/**
 * Demo sign-in.
 *
 * The identity directory stands in for Cognito federation: a real deployment
 * replaces this action with an OIDC callback and keeps everything downstream
 * (the signed session, the guards, the audit events) unchanged.
 */
export async function signInAction(formData: FormData): Promise<void> {
  const identityId = String(formData.get("identity") ?? "");
  const code = String(formData.get("code") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""), "");

  const limit = rateLimit(`sign-in:${identityId || "unknown"}`, SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS);
  if (!limit.ok) {
    logger.warn("auth.rate_limited", { outcome: "sign_in" });
    signInError("Too many attempts. Wait a few minutes and try again.", next);
  }

  const identity = demoIdentityById(identityId);
  if (!identity) {
    signInError("Choose an identity to continue.", next);
  }

  if (!accessCodeMatches(code)) {
    logger.warn("auth.bad_access_code", { actorId: identity.id, role: identity.role });
    signInError("That access code is not correct.", next);
  }

  await createSession(actorFromIdentity(identity));

  logger.info("auth.sign_in", {
    actorId: identity.id,
    role: identity.role,
    merchantId: identity.merchantId,
    courierId: identity.courierId,
  });

  // The session cookie changes what every layout renders.
  revalidatePath("/", "layout");
  redirect(next || homeFor(identity.role));
}

export async function signOutAction(): Promise<void> {
  await destroySession();
  revalidatePath("/", "layout");
  redirect("/");
}
