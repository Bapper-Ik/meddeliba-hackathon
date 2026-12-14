import { redirect } from "next/navigation";
import { ForbiddenError } from "@/lib/errors";
import { getSession } from "./session";
import type { Role, SessionActor } from "./token";

/**
 * Server-side authorization.
 *
 * These helpers are called at the top of every protected page and inside every
 * server action. The UI also hides what a role cannot do, but hiding is not
 * security: the check that matters happens here, next to the data.
 */

/** Only same-origin absolute paths are accepted as a post-sign-in destination. */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.startsWith("/sign-in")) return fallback;
  return value;
}

export async function requireActor(roles?: readonly Role[], nextPath = "/"): Promise<SessionActor> {
  const actor = await getSession();

  if (!actor) {
    redirect(`/sign-in?next=${encodeURIComponent(safeNextPath(nextPath))}`);
  }

  if (roles && !roles.includes(actor.role)) {
    redirect("/forbidden");
  }

  return actor;
}

export async function requirePatient(nextPath = "/orders"): Promise<SessionActor> {
  return requireActor(["patient"], nextPath);
}

export async function requirePharmacy(nextPath = "/pharmacy"): Promise<SessionActor> {
  return requireActor(["pharmacy", "admin"], nextPath);
}

export async function requireRider(nextPath = "/courier"): Promise<SessionActor> {
  return requireActor(["rider"], nextPath);
}

export function isAdmin(actor: SessionActor): boolean {
  return actor.role === "admin";
}

export function isPatient(actor: SessionActor): boolean {
  return actor.role === "patient";
}

export function isPharmacy(actor: SessionActor): boolean {
  return actor.role === "pharmacy";
}

export function isRider(actor: SessionActor): boolean {
  return actor.role === "rider";
}

/** The patient who uploaded a prescription, or an administrator. */
export function assertPatientOwns(actor: SessionActor, patientId: string): void {
  if (isAdmin(actor)) return;
  if (!isPatient(actor) || actor.sub !== patientId) {
    throw new ForbiddenError("This prescription belongs to another patient.");
  }
}

/** The pharmacy the order or request was sent to. */
export function assertPharmacyOwns(actor: SessionActor, merchantId: string): void {
  if (isAdmin(actor)) return;
  if (!isPharmacy(actor) || actor.merchantId !== merchantId) {
    throw new ForbiddenError("This belongs to another pharmacy.");
  }
}

/** The rider who claimed the delivery. */
export function assertRiderOwns(actor: SessionActor, courierId: string | null): void {
  if (isAdmin(actor)) return;
  if (!isRider(actor) || !courierId || actor.courierId !== courierId) {
    throw new ForbiddenError("This delivery belongs to another rider.");
  }
}

/** Where a signed-in actor should land by default. */
export function landingPath(actor: SessionActor): string {
  switch (actor.role) {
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
