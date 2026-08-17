import { PosWorkspace } from "@/components/pos/pos-workspace";
import { getPosInitialData } from "@/services/pos/queries";

interface PosPageProps {
  searchParams: Promise<{ customerId?: string }>;
}

export default async function PosPage({ searchParams }: PosPageProps) {
  const params = await searchParams;
  const data = await getPosInitialData(params.customerId);
  return <PosWorkspace data={data} />;
}
