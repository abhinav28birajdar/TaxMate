import { ModulePage } from "@/components/shared/ModulePage";

export default async function CustomerModulePage(props: { params: Promise<{ path: string[] }> }) {
  const params = await props.params;
  return <ModulePage portal="Customer" path={params.path} />;
}
