import { cookies } from 'next/headers';
import { ResourceList } from '@/components/modules/ResourceList';
import { PublicShell, PublicHero } from '@/components/layout/PublicChrome';
import { copy, type Lang } from '@/lib/i18n';

export const instant = false;
export const metadata = { title: 'Library' };

export default async function PublicResourcesPage({ searchParams }: { searchParams: Promise<{ q?: string; lang?: string }> }) {
  const { q, lang } = await searchParams;
  const ui: Lang = (await cookies()).get('lang')?.value === 'sw' ? 'sw' : 'en';
  return (
    <PublicShell lang={ui} overlay>
      <PublicHero title={copy[ui].nav.library} intro={`${copy[ui].library.title}. ${copy[ui].library.body}`} />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <ResourceList q={q} lang={lang} />
      </main>
    </PublicShell>
  );
}
