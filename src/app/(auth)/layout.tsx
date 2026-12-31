import { Brand } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Portrait } from '@/components/landing/Portraits';

export default function AuthLayout({children}: {children:React.ReactNode}) {
  return <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-12">
    <aside className="hidden flex-col justify-between gap-10 bg-[var(--mint)] p-12 lg:col-span-5 lg:flex">
      <Brand/>
      <div className="mx-auto max-w-md">
        <div className="mb-9 flex items-center">
          <div className="w-32 -rotate-6"><Portrait/></div>
          <div className="-ml-3 w-32 rotate-6"><Portrait client/></div>
        </div>
        <h2 className="text-5xl font-bold leading-[1.07] tracking-[-0.055em]">Tax work, <br/>sorted <span className="text-[var(--green)]">together.</span></h2>
        <p className="mt-5 text-lg text-muted-foreground">Share documents, ask your CA a question and check the progress of your return.</p>
      </div>
      <span className="text-sm text-muted-foreground">© {new Date().getFullYear()} TaxMate</span>
    </aside>
    <main className="flex min-h-screen flex-col px-5 pb-10 lg:col-span-7">
      <div className="flex items-center justify-between py-5 lg:justify-end">
        <div className="lg:hidden"><Brand/></div>
        <ThemeToggle/>
      </div>
      <div className="mx-auto my-auto w-full max-w-md">{children}</div>
    </main>
  </div>;
}
