import { PageSkeleton } from "../../components/async-states";

export default function Loading() {
  return <PageSkeleton title="Loading installment tracking" description="Preparing repayment schedules and payment history…" variant="records" />;
}