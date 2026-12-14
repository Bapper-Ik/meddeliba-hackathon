import seedNetwork from "@/data/seed-network.json";
import type { Role } from "./token";

/**
 * The demo identity directory.
 *
 * A real deployment federates pharmacy staff and riders through Cognito, and the
 * session below is already the only thing the rest of the app trusts. Until that
 * federation is wired, reviewers pick a seeded identity plus the access code, so
 * every screen is still exercised under a real role rather than a hidden default.
 */

export interface DemoIdentity {
  id: string;
  role: Role;
  name: string;
  detail: string;
  merchantId?: string;
  merchantSlug?: string;
  courierId?: string;
  courierSlug?: string;
}

const network = seedNetwork as {
  merchants: Array<{ slug: string; name: string; area: string }>;
  couriers: Array<{ slug: string; name: string; vehicle: string }>;
};

let cached: DemoIdentity[] | null = null;

export function demoIdentities(): DemoIdentity[] {
  if (cached) return cached;

  const patient: DemoIdentity = {
    id: "patient-demo",
    role: "patient",
    name: "Ada Obi",
    detail: "Patient · Lekki, Lagos",
  };

  const staff = network.merchants.map(
    (merchant, index): DemoIdentity => ({
      id: `staff-${merchant.slug}`,
      role: "pharmacy",
      name: merchant.name,
      detail: `Pharmacy staff · ${merchant.area}`,
      merchantId: `mrc_${index + 1}`,
      merchantSlug: merchant.slug,
    }),
  );

  const riders = network.couriers.map(
    (courier, index): DemoIdentity => ({
      id: `rider-${courier.slug}`,
      role: "rider",
      name: courier.name,
      detail: `Rider · ${courier.vehicle}`,
      courierId: `cur_${index + 1}`,
      courierSlug: courier.slug,
    }),
  );

  const ops: DemoIdentity = {
    id: "ops-admin",
    role: "admin",
    name: "Operations",
    detail: "medDeliba operations · read-only oversight",
  };

  cached = [patient, ...staff, ...riders, ops];
  return cached;
}

export function demoIdentityById(id: string): DemoIdentity | null {
  return demoIdentities().find((identity) => identity.id === id) ?? null;
}

/** The signed-in shape for an identity: identity id becomes the subject. */
export function actorFromIdentity(identity: DemoIdentity) {
  return {
    sub: identity.id,
    role: identity.role,
    name: identity.name,
    merchantId: identity.merchantId,
    merchantSlug: identity.merchantSlug,
    courierId: identity.courierId,
    courierSlug: identity.courierSlug,
  };
}
