"use client";

import { useEffect } from "react";

import { useRouter } from "@/i18n/routing";
import { isInstalledApp, takeTripToResume } from "@/lib/last-page";

interface ResumeGuestTripProps {
  tripIds: string[];
}

/** Returns a guest without an account to their trip when the app starts. */
export function ResumeGuestTrip({ tripIds }: ResumeGuestTripProps) {
  const router = useRouter();

  useEffect(() => {
    const path = takeTripToResume(tripIds, isInstalledApp(), Date.now());
    if (path) router.replace(path);
  }, [tripIds, router]);

  return null;
}
