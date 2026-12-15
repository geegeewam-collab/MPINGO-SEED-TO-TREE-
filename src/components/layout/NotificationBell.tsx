'use client';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getUnreadCount } from '@/app/actions/notifications';

export default function NotificationBell() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    getUnreadCount().then(setCount).catch(() => {});
    // Poll every 30 seconds for new notifications
    const interval = setInterval(() => {
      getUnreadCount().then(setCount).catch(() => {});
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Link
      href="/notifications"
      className="relative rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label={count > 0 ? `${count} unread notifications` : 'Notifications'}
    >
      <Bell size={22} strokeWidth={1.75} />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
