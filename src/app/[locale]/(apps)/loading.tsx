import { PageSkeleton } from "@/systemUI/components/PageSkeleton/PageSkeleton";

/** Covers the access checks in each app's layout, which its own loading screen cannot. */
export default function AppLoading() {
  return <PageSkeleton />;
}
