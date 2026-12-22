import { ModulePage } from "@/components/shared/ModulePage";

export default async function AuthModulePage(props: { params: Promise<{ path: string[] }> }) {
  const params = await props.params;
  return <ModulePage portal="Account" path={params.path} />;
}
