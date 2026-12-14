"use client";
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { RegisterWorker } from './RegisterWorker';
import { LauncherShell } from './LauncherShell';
import { INTERIOR_BACKDROP } from '@/lib/atmosphere';

export function AppShell({ name, role, userId, children }: { name: string; role: string; userId: string; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  if (path === '/dashboard') {
    return (
      <>
        <RegisterWorker />
        <LauncherShell name={name} role={role} userId={userId}>{children}</LauncherShell>
      </>
    );
  }
  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] sm:h-[340px]" style={{ background: INTERIOR_BACKDROP }} aria-hidden="true" />
      <RegisterWorker />
      <Sidebar
        role={role}
        collapsed={collapsed}
        open={open}
        onClose={() => setOpen(false)}
      />
      <div className={cn(
        'relative flex min-h-screen flex-col transition-[padding] duration-200',
        collapsed ? 'lg:pl-[72px]' : 'lg:pl-[264px]'
      )}>
        <Header
          name={name}
          role={role}
          userId={userId}
          onMenu={() => setOpen(true)}
          onCollapse={() => setCollapsed((c) => !c)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
