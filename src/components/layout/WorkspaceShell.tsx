import { CASidebar } from './CASidebar';
import { ClientSidebar } from './ClientSidebar';
import { TopBar } from './topbar';

export function WorkspaceShell({practice,children}:{practice:boolean;children:React.ReactNode}) {
  return <div className="workspace">
    <a className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card" href="#workspace-main">Skip to content</a>
    <div className="hidden lg:block">{practice?<CASidebar/>:<ClientSidebar/>}</div>
    <div className="ws-body">
      <TopBar/>
      <main id="workspace-main" tabIndex={-1}><div className="ws-content">{children}</div></main>
    </div>
  </div>;
}
