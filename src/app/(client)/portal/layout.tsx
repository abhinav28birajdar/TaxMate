'use client';
import { usePathname } from 'next/navigation';
import ClientLayout from '../client/layout';
export default function PortalLayout({children}: {children: React.ReactNode}) {
  return usePathname() === '/portal/login' ? <>{children}</> : <ClientLayout>{children}</ClientLayout>;
}
