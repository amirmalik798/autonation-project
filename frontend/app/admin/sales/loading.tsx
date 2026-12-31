import { PageSkeleton } from "../../components/async-states";

export default function Loading() {
  return <PageSkeleton title="Loading sales ledger" description="Preparing saved sales and agreements…" variant="records" />;
}