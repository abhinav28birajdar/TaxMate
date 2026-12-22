import { ModulePage } from "@/components/shared/ModulePage";

export default async function AdminModulePage(props: { params: Promise<{ path: string[] }> }) {
  const params = await props.params;
  return <ModulePage portal="Admin" path={params.path} />;
}
