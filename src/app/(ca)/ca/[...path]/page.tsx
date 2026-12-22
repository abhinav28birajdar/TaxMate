import { ModulePage } from "@/components/shared/ModulePage";

export default async function CAModulePage(props: { params: Promise<{ path: string[] }> }) {
  const params = await props.params;
  return <ModulePage portal="CA" path={params.path} />;
}
