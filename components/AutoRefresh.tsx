"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Refreshes a server-rendered page on an interval.
 *
 * The demo has pharmacies answering from a different browser tab, so the
 * patient's offers screen has to pick those up without a manual reload. Real
 * deployments would use a subscription; polling is honest and reliable in a
 * three-minute demo.
 */
export function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);

  return null;
}
