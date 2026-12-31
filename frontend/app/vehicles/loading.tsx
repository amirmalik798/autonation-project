import { PageSkeleton } from "../components/async-states";

export default function Loading() {
  return <PageSkeleton title="Loading vehicle collection" description="Finding the latest available vehicles…" variant="public" />;
}