import { PageSkeleton } from "../../components/async-states";

export default function Loading() {
  return <PageSkeleton title="Loading vehicle details" description="Preparing vehicle photographs and specifications…" variant="detail" />;
}