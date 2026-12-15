'use client';
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { unreadMessageCount } from '@/app/actions/messages';

/** Header icon for the inbox, with a count of unread messages. `href` lets the portal point at its own page. */
export default function InboxLink({ href = '/inbox' }: { href?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const load = () => { unreadMessageCount().then(setCount).catch(() => {}); };
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <Link href={href} className="relative flex h-10 w-10 items-center justify-center rounded-full text-white drop-shadow transition-colors hover:bg-white/15"
      aria-label={count > 0 ? `${count} unread messages` : 'Messages'}>
      <MessageCircle size={22} strokeWidth={1.75} />
      {count > 0 && <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
