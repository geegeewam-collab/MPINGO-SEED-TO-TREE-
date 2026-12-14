import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRight } from 'lucide-react';
import { PublicShell } from '@/components/layout/PublicChrome';
import { brand, whatsappLink } from '@/lib/brand';
import { copy, type Lang } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/server';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';

export const instant = false;

/**
 * Public front door, written as a community journal: a companion to MRI's own site and to
 * The Blackwood Chronicle, not a second brochure. Editorial pieces below are English-only and
 * are paraphrased from The Blackwood Chronicle, Vol. 1 Issue 1. Figures, journey, join, sponsor
 * and FAQ blocks use the bilingual copy in i18n.
 * Working title: change JOURNAL here once MRI chooses a name.
 */
const JOURNAL = { first: 'Mpingo.', second: 'Journal' };

const btn = 'inline-flex items-center justify-center border px-5 py-3 text-sm font-medium tracking-wide transition-colors';
const solid = `${btn} border-primary-deep bg-primary-deep text-white hover:bg-primary`;
const kicker = 'text-[11px] font-medium uppercase tracking-[0.18em] text-primary';
const kickerDark = 'text-[11px] font-medium uppercase tracking-[0.18em] text-[#A6DC5A]';
const solidLight = `${btn} border-white bg-white text-primary-deep hover:bg-white/90`;
const ghostLight = `${btn} border-white/40 text-white hover:border-white`;
const lead = 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-6xl first-letter:leading-[0.8] first-letter:text-foreground';

const STORIES = [
  { id: 'story', n: '01', section: 'Our story', title: 'Everyone agreed Mpingo was disappearing. Almost no one was growing it.' },
  { id: 'nurseries', n: '02', section: 'Nurseries', title: 'About twenty nurseries, each close to where the trees will go' },
  { id: 'seed', n: '03', section: 'Seed', title: 'Everything starts with seed' },
  { id: 'why', n: '04', section: 'Why Mpingo', title: 'A tree worth a clarinet' },
  { id: 'partners', n: '05', section: 'Partners', title: 'Nobody restores a species alone' },
] as const;

const AT_A_GLANCE = [
  ['20+', 'Nurseries growing Mpingo'],
  ['10 kg+', 'Certified seed distributed'],
  ['15', 'Nursery operators directly supported'],
  ['3', 'KEFRI stations raising seedlings'],
] as const;

const FAST_FACTS = [
  ['Scientific name', 'Dalbergia melanoxylon'],
  ['Also known as', 'African Blackwood'],
  ['Family', 'Fabaceae (legumes)'],
  ['Range', 'Eastern and Southern Africa'],
  ['Habit', 'Slow-growing, long-lived, fixes nitrogen'],
] as const;

async function load() {
  try {
    const sb = await createClient();
    const [guides, progress] = await Promise.all([
      sb.from('resources').select('id', { count: 'exact', head: true }).eq('approval_status', 'approved'),
      sb.rpc('public_progress'),
    ]);
    const p = progress.data as { recorded: { seedlings_grown: number | null; trees_reported_planted: number | null }; verified: { alive: number; dead: number } | null } | null;
    const survival = p?.verified && p.verified.alive + p.verified.dead > 0 ? Math.round((100 * p.verified.alive) / (p.verified.alive + p.verified.dead)) : null;
    return { guides: guides.count ?? 0, grown: p?.recorded.seedlings_grown ?? null, planted: p?.recorded.trees_reported_planted ?? null, survival, hasProgress: !!p };
  } catch {
    return { guides: 0, grown: null, planted: null, survival: null, hasProgress: false };
  }
}


export default async function Home() {
  const lang: Lang = (await cookies()).get('lang')?.value === 'sw' ? 'sw' : 'en';
  const t = copy[lang];
  const { guides, grown, planted, survival, hasProgress } = await load();
  const talk = whatsappLink('Hello, I would like to talk about sponsoring a grove.') || (brand.email ? `mailto:${brand.email}` : '');
  const num = (n: number) => n.toLocaleString(lang === 'sw' ? 'sw-KE' : 'en-GB');
  const [cover, ...rest] = STORIES;
  const showNumbers = hasProgress && (grown != null || planted != null || survival != null);

  return (
    <PublicShell lang={lang} overlay>
      <main className="bg-[#EEF5EA]">
        {/* Masthead + cover: deep green */}
        <section className="text-white" style={{ background: JOURNAL_HERO_BG }}>
          <div className="mx-auto max-w-6xl px-4 pt-24 sm:px-5 sm:pt-28">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-white/20 pb-3">
              <p className={kickerDark}>Founding issue</p>
              <p className={`${kickerDark} max-sm:hidden`}>{t.tagline}</p>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">A companion to The Blackwood Chronicle</p>
            </div>
            {/* The title always spans the full width: two stacked lines on phones, one line from sm up. */}
            <div className="[container-type:inline-size] py-5 sm:py-8">
              <h1 className="masthead flex flex-col font-light uppercase tracking-tight sm:flex-row sm:justify-between">
                <span>{JOURNAL.first}</span>
                <span className="text-[#A6DC5A]">{JOURNAL.second}</span>
              </h1>
            </div>
          </div>

          <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-5">
            <div aria-label="Cover stories" className="grid gap-8 border-t border-white/20 pt-8 lg:grid-cols-[1fr_1.7fr_1fr]">
              <div className="order-2 grid grid-cols-1 content-start gap-6 sm:grid-cols-2 lg:order-1 lg:grid-cols-1">
                {rest.slice(0, 2).map((s) => <StoryCard key={s.id} s={s} />)}
              </div>
              <article className="order-1 lg:order-2">
                <a href={`#${cover.id}`} className="group block">
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/20">
                    <Image src="/launcher-bg.jpg" alt="A young seedling with dew on its leaves, growing from dark soil" width={1672} height={941} priority sizes="(min-width: 1024px) 560px, 100vw" className="h-full w-full object-cover object-[72%_50%] transition-transform duration-700 group-hover:scale-[1.03]" />
                  </div>
                  <p className="mt-2 text-[11px] text-white/55">Illustrative image</p>
                  <div className="mx-auto mt-5 max-w-lg text-center">
                    <p className={kickerDark}>{cover.n} &mdash; {cover.section}</p>
                    <h2 className="mt-3 font-serif text-[1.65rem] leading-tight tracking-tight sm:text-4xl">{cover.title}</h2>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#A6DC5A]">Read the story <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></p>
                  </div>
                </a>
              </article>
              <div className="order-3 grid grid-cols-1 content-start gap-6 sm:grid-cols-2 lg:grid-cols-1">
                {rest.slice(2).map((s) => <StoryCard key={s.id} s={s} />)}
                <div className="border-t border-white/20 pt-4 sm:col-span-2 lg:col-span-1">
                  <p className={kickerDark}>Join us</p>
                  <p className="mt-2 font-serif text-xl leading-snug">{t.hero.title}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/join" className={solidLight}>{t.hero.join}</Link>
                    <Link href="/seed-requests/new" className={ghostLight}>{t.hero.request}</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* At a glance: mint */}
        <section aria-labelledby="glance" className="bg-[#CFE3C8]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5">
            <h2 id="glance" className={kicker}>At a glance &middot; 2025&ndash;2026 &middot; reported by MRI</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 border-t border-primary-deep/25 pt-6 md:grid-cols-4">
              {AT_A_GLANCE.map(([v, l]) => (
                <div key={l} className="md:border-l md:border-primary-deep/25 md:pl-5 md:first:border-l-0 md:first:pl-0">
                  <dd className="text-4xl font-light tracking-tight text-primary-deep sm:text-5xl">{v}</dd>
                  <dt className="mt-2 max-w-[14rem] text-sm text-primary-deep/75">{l}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-6 max-w-2xl text-xs text-primary-deep/70">Source: The Blackwood Chronicle, Vol. 1 Issue 1. These are figures MRI reports; they are not field-verified here. The seed figure is certified seed distributed to nurseries, not trees planted.</p>
          </div>
        </section>

        {/* Articles + sidebar */}
        <div lang="en" className="mx-auto grid max-w-6xl gap-14 px-4 py-16 sm:px-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-20">
            <Article s={STORIES[0]}>
              <p className={lead}>The Mpingo Restoration Initiative began with a question, not a budget. Researchers had documented the tree&rsquo;s decline and agencies were promoting indigenous planting, yet Mpingo was almost missing from nurseries. The gap was practical: little reliable seed, little propagation know-how, and no network to support the people who wanted to try.</p>
              <p>So foresters, researchers, nursery operators, seed specialists, students and musicians started talking. In September 2025 the idea went to the Forestry Society of Kenya&rsquo;s annual conference in Kisumu, and a simple online registration form followed. People signed up straight away, from government agencies, universities, private nurseries, community groups and individual growers.</p>
              <p>MRI is deliberately not a conventional organisation. It is a voluntary partnership with no membership fees, held together by an interim coordinating team and a shared habit of working across sectors.</p>
            </Article>

            <Article s={STORIES[1]}>
              <p className={lead}>Rather than build one large central nursery, MRI chose to back local nursery operators across Kenya. Seedlings travel shorter distances, local entrepreneurs earn a living from conservation, and ownership of the work stays close to the land.</p>
              <p>Certified seed collected by KEFRI went to selected operators, with planting tubes and technical guidance where resources allowed. About twenty nurseries are now raising Mpingo seedlings, and more operators ask to join each year.</p>
            </Article>

            <Article s={STORIES[2]}>
              <p className={lead}>No restoration succeeds without reliable seed, and Mpingo seed loses viability quickly under ordinary storage. That means collection has to continue year after year, not once.</p>
              <p>KEFRI&rsquo;s Tree Seed Centre, field researchers and collectors work on finding healthy seed trees, widening collection across ecological regions, and improving how seed is processed and stored. More than 10 kg of certified seed has been distributed so far, and each kilogram of good seed stands for thousands of future trees.</p>
              <p>This is the first link in the chain that this network records: every mother tree and seed lot is kept in one register, so a seedling can be traced back to where its seed came from.</p>
            </Article>

            <Article s={STORIES[3]}>
              <p className={lead}>Mpingo, <em>Dalbergia melanoxylon</em>, is known worldwide as African Blackwood. Its dense, fine-grained heartwood is prized for clarinets, oboes and other woodwind instruments, and for fine carving and furniture. Many musicians play it every day without knowing it grew in the dry woodlands of East Africa.</p>
              <p>It is also a working tree. As a legume it fixes nitrogen, its deep roots hold soil and help water soak in, and it keeps growing where few other species will. In many communities it carries cultural weight too, from carved household and ceremonial objects to the staffs Maasai warriors favour.</p>
              <p>The pressures are familiar: over-harvesting, charcoal, clearing for farms, and very little deliberate planting. Because Mpingo grows slowly, natural regrowth cannot keep up with the trees being removed.</p>
            </Article>

            <Article s={STORIES[4]}>
              <p className={lead}>KEFRI leads on seed science and propagation research, and its stations at Marigat, Lodwar and Lamu have begun raising seedlings in very different conditions. The Kenya Forest Service contributes forest management and outreach, and the Forestry Society of Kenya gave the idea its first stage.</p>
              <p>Universities and students bring research and communication, and private nursery operators are described by MRI as its greatest strength. Musicians and artists add something rarer: a direct line between the forest and the people who value its wood.</p>
            </Article>
          </div>

          <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="In this issue" className="border border-primary-deep/15 bg-white p-5">
              <p className={kicker}>In this issue</p>
              <ol className="mt-3 divide-y divide-foreground/10 text-sm">
                {STORIES.map((s) => (
                  <li key={s.id}><a href={`#${s.id}`} className="flex gap-3 py-2 hover:underline underline-offset-4"><span className="tabular-nums text-[#46574B]">{s.n}</span>{s.section}</a></li>
                ))}
                {showNumbers && <li><a href="#numbers" className="flex gap-3 py-2 hover:underline underline-offset-4"><span className="tabular-nums text-[#46574B]">06</span>{t.progress.band.title}</a></li>}
                <li><a href="#journey" className="flex gap-3 py-2 hover:underline underline-offset-4"><span className="tabular-nums text-[#46574B]">07</span>{t.journey.title}</a></li>
              </ol>
            </nav>

            <div className="border border-primary-deep/15 bg-white p-5">
              <p className={kicker}>Fast facts</p>
              <dl className="mt-3 space-y-3 text-sm">
                {FAST_FACTS.map(([k, v]) => (
                  <div key={k}><dt className="text-xs text-[#46574B]">{k}</dt><dd className="mt-0.5">{v}</dd></div>
                ))}
              </dl>
            </div>

            <div className="bg-primary-deep p-6 text-white">
              <p className={kickerDark}>The network</p>
              <p className="mt-3 font-serif text-2xl leading-snug">{t.who.title}</p>
              <div className="mt-5 flex flex-col gap-2">
                <Link href="/join" className={`${btn} border-white bg-white text-primary-deep hover:bg-white/90`}>{t.hero.join}</Link>
                <Link href="/seed-requests/new" className={`${btn} border-white/40 text-white hover:border-white`}>{t.hero.request}</Link>
              </div>
            </div>
          </aside>
        </div>

        {/* The numbers, honestly */}
        {showNumbers && (
          <section id="numbers" aria-labelledby="numbers-title" className="scroll-mt-24 bg-primary-deep text-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-5">
            <p className={kickerDark}>06 &mdash; {t.progress.band.title}</p>
            <h2 id="numbers-title" className="sr-only">{t.progress.band.title}</h2>
            <dl className="mt-4 grid gap-8 border-t border-white/20 pt-8 sm:grid-cols-3">
              <div><dt className="text-sm text-white/70">{t.progress.figs.seedlingsGrown[0]}</dt><dd className="mt-2 text-5xl font-light tracking-tight text-white">{grown != null ? num(grown) : t.progress.notYet}</dd></div>
              <div><dt className="text-sm text-white/70">{t.progress.figs.reportedPlanted[0]}</dt><dd className="mt-2 text-5xl font-light tracking-tight text-white">{planted != null ? num(planted) : t.progress.notYet}</dd></div>
              <div><dt className="text-sm text-white/70">{t.progress.verified.headline}</dt><dd className="mt-2 text-5xl font-light tracking-tight text-white">{survival != null ? `${survival}%` : t.progress.verified.awaitingTitle}</dd></div>
            </dl>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-[#A6DC5A]">
              <Link href="/progress" className="inline-flex items-center gap-1 hover:underline underline-offset-4">{t.progress.band.link}<ArrowRight size={15} aria-hidden="true" /></Link>
              <Link href="/verification" className="inline-flex items-center gap-1 hover:underline underline-offset-4">{t.trust.link}<ArrowRight size={15} aria-hidden="true" /></Link>
            </p>
          </div>
          </section>
        )}

        {/* How a seed becomes a tree */}
        <section id="journey" aria-labelledby="journey-title" className="border-y border-primary-deep/15 bg-[#DDEBD6]">
          <div className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-5">
            <p className={kicker}>07 &mdash; {t.journey.title}</p>
            <h2 id="journey-title" className="sr-only">{t.journey.title}</h2>
            <ol className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-5">
              {t.journey.steps.map(([title, body], i) => (
                <li key={title} className="border-t-2 border-primary pt-4">
                  <span className="text-xs tabular-nums text-[#46574B]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="mt-2 font-serif text-xl">{title}</h3>
                  <p className="mt-2 text-sm text-[#46574B]">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 text-sm font-medium"><Link href="/resources" className="inline-flex items-center gap-1 hover:underline underline-offset-4">{t.journey.read}<ArrowRight size={15} aria-hidden="true" /></Link></p>
          </div>
        </section>

        {/* Who it is for / join */}
        <div className="bg-white">
        <section aria-labelledby="who" className="mx-auto max-w-6xl px-4 py-16 sm:px-5">
          <p className={kicker}>{t.nav.join}</p>
          <h2 id="who" className="mt-3 max-w-2xl font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{t.who.title}</h2>
          <ul className="mt-8 divide-y divide-foreground/15 border-y border-foreground/15">
            {t.who.items.map(([title, body, href]) => (
              <li key={title}>
                <Link href={href} className="group grid items-baseline gap-2 py-5 sm:grid-cols-[1fr_2fr_auto] sm:gap-8">
                  <span className="font-serif text-xl">{title}</span>
                  <span className="text-sm text-[#46574B]">{body}</span>
                  <ArrowRight size={18} aria-hidden="true" className="hidden transition-transform group-hover:translate-x-1 sm:block" />
                </Link>
              </li>
            ))}
          </ul>
          {guides > 0 && <p className="mt-4 text-sm text-[#46574B]"><Link href="/resources" className="font-medium text-primary underline underline-offset-4">{t.library.title}</Link> &middot; {guides} {lang === 'sw' ? 'miongozo' : guides === 1 ? 'guide' : 'guides'} &middot; EN / SW</p>}
        </section>
        </div>

        <section id="about" aria-labelledby="about-title" className="scroll-mt-24 border-t border-foreground/15">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-14 md:grid-cols-[1fr_2fr]">
            <h2 id="about-title" className="font-serif text-2xl sm:text-3xl">{t.about.title}</h2>
            <p className="max-w-2xl font-serif text-lg leading-relaxed">{t.about.body}</p>
          </div>
        </section>

        <section id="sponsor" aria-labelledby="sponsor-title" className="scroll-mt-24 border-t border-foreground/15">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-14 md:grid-cols-[2fr_1fr] md:items-center">
            <div>
              <h2 id="sponsor-title" className="font-serif text-2xl sm:text-3xl">{t.sponsor.title}</h2>
              <p className="mt-3 max-w-2xl text-[#46574B]">{t.sponsor.body}</p>
            </div>
            <div className="md:justify-self-end">
              {talk
                ? <a href={talk} target={talk.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={solid}>{t.sponsor.cta}</a>
                : <Link href="/join" className={solid}>{t.sponsor.fallback}</Link>}
            </div>
          </div>
        </section>

        <section aria-labelledby="faq" className="mx-auto max-w-3xl px-5 pb-20 pt-4">
          <h2 id="faq" className="font-serif text-2xl sm:text-3xl">{t.faq.title}</h2>
          <div className="mt-6 divide-y divide-foreground/15 border-y border-foreground/15">
            {t.faq.items.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="cursor-pointer list-none font-medium marker:content-none">{q}</summary>
                <p className="mt-2 text-[#46574B]">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </PublicShell>
  );
}

function StoryCard({ s }: { s: (typeof STORIES)[number] }) {
  return (
    <a href={`#${s.id}`} className="group block border-t border-white/20 pt-4">
      <p className={kickerDark}>{s.n} &mdash; {s.section}</p>
      <p className="mt-2 font-serif text-xl leading-snug group-hover:underline underline-offset-4">{s.title}</p>
    </a>
  );
}

function Article({ s, children }: { s: (typeof STORIES)[number]; children: React.ReactNode }) {
  return (
    <article id={s.id} className="scroll-mt-24 border-t border-foreground pt-6">
      <p className={kicker}>{s.n} &mdash; {s.section}</p>
      <h2 className="mt-3 max-w-2xl font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{s.title}</h2>
      <div className="mt-6 max-w-[62ch] space-y-5 font-serif text-[18px] leading-8 text-foreground/90">{children}</div>
    </article>
  );
}
