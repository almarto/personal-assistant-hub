import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Boxes,
  Calendar,
  Car,
  Hammer,
  Landmark,
  ReceiptEuro,
  Salad,
  Users,
} from "lucide-react";

import type { HubCardId } from "@/lib/hub/cards";

/** Where each card leads. Its texts are in the "Launcher" messages. */
export const CARD_DETAILS: Record<
  HubCardId,
  { href: string; Icon: LucideIcon }
> = {
  babyTracker: { href: "/baby", Icon: Activity },
  schedule: { href: "/schedule", Icon: Calendar },
  inventory: { href: "/inventory", Icon: Boxes },
  renovations: { href: "/renovations", Icon: Hammer },
  commute: { href: "/commute", Icon: Car },
  wellness: { href: "/wellness", Icon: Salad },
  purchases: { href: "/purchases", Icon: ReceiptEuro },
  tripPlanner: { href: "/trip-planner", Icon: Users },
  finances: { href: "/finances", Icon: Landmark },
};
