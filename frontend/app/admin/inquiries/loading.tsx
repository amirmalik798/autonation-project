import { PageSkeleton } from "../../components/async-states";

export default function Loading() {
  return <PageSkeleton title="Loading customer enquiries" description="Preparing your customer inbox…" variant="records" />;
}