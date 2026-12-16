"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";
import type { ComponentProps } from "react";

import { withoutQuery } from "@/lib/utils/without-query";

type BeforeSend = NonNullable<
  ComponentProps<typeof SpeedInsights>["beforeSend"]
>;

const dropQuery: BeforeSend = (event) => ({
  ...event,
  url: withoutQuery(event.url),
});

/** Speed Insights that never reports what was searched, only the page. */
export function PrivateSpeedInsights() {
  return <SpeedInsights beforeSend={dropQuery} />;
}
