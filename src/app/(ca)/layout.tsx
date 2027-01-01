import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export default function CALayout({children}:{children:React.ReactNode}) {
  return <WorkspaceShell practice={true}>{children}</WorkspaceShell>;
}
