// Public-page wording. Kiswahili is a first draft for MRI to review and approve before launch.
export type Lang = 'en' | 'sw';

const en = {
  tagline: 'Restoring Mpingo, growing value',
  nav: { how: 'How it works', progress: 'Progress', library: 'Library', request: 'Request seed', join: 'Join', signIn: 'Sign in', menu: 'Main', language: 'Language' },
  hero: {
    title: 'Follow every Mpingo from seed to living tree.',
    body: 'A shared record for the people restoring African blackwood in Kenya: where seed comes from, how nurseries grow it, where it is planted, and whether it survives.',
    join: 'Join the network', request: 'Request seed or seedlings',
    logoAlt: 'Mpingo Restoration Initiative logo: a mpingo tree beside a block of blackwood, a piano and a guitar.',
  },
  who: {
    title: 'Who are you?',
    items: [
      ['Seed collector', 'Register mother trees and the seed you collect.', '/join'],
      ['Nursery', 'Record batches and seedling stock.', '/join'],
      ['Grower or planter', 'Request seedlings and record where they are planted.', '/seed-requests/new'],
      ['Sponsor', 'Follow a grove and its verified survival.', '/#sponsor'],
    ],
  },
  numbers: {
    title: 'Verified so far',
    awaiting: 'Awaiting verification',
    note: 'Only figures that a second person has reviewed are shown.',
    items: ['Mother trees registered', 'Seedlings distributed', 'Trees planted', 'Survival of trees checked'],
  },
  journey: {
    title: 'One connected journey',
    steps: [
      ['Seed', 'Mother trees are registered and every seed lot records which trees it came from.'],
      ['Nursery', 'Batches are sown, counted and tracked, so stock is never a guess.'],
      ['Distribution', 'Seedlings leave a nursery only through an approved, recorded transfer.'],
      ['Planting', 'Growers record where and when trees go in the ground.'],
      ['Survival', 'Field checks are reviewed by a second person before any result is published.'],
    ],
    read: 'Read the guides',
  },
  trust: {
    title: 'Results you can check',
    items: [
      ['Verified, not claimed', 'A survival figure is published only after a second person has reviewed the field check.'],
      ['Locations stay protected', 'Exact positions of mother trees and planting sites are private. Public pages show an approved summary only.'],
    ],
    link: 'How verification works',
  },
  library: { title: 'Learn how to collect, grow and plant Mpingo', body: 'Guides published by the network team, in English and Kiswahili.', cta: 'Open the library' },
  about: {
    title: 'About the Mpingo Restoration Initiative',
    body: 'The Mpingo Restoration Initiative works to restore African blackwood (Dalbergia melanoxylon) in Kenya. Mpingo is prized for musical instruments such as clarinets, oboes, guitars and pianos, and for carving. This network keeps one honest record of the work, from the first mother tree to a tree that is still alive years later.',
  },
  sponsor: {
    title: 'Sponsor a grove',
    body: 'Fund the planting of a grove of mpingo and follow it from planting to verified survival. Message us on WhatsApp to talk it through.',
    cta: 'Talk to us', fallback: 'Join the network',
  },
  faq: {
    title: 'Common questions',
    items: [
      ['Who can join?', 'Growers, nurseries, researchers, conservation organisations, students and volunteers. A coordinator reviews every application.'],
      ['What happens to a seed or seedling request?', 'It is checked against available, verified supply. A request is not a confirmed allocation. A coordinator contacts you with the next steps.'],
      ['Can anyone see where the trees are?', 'No. Exact positions of mother trees and planting sites are private. Public pages show an approved summary only.'],
    ],
  },
  footer: { rights: 'Mpingo Restoration Initiative', location: 'Exact tree locations are never published.', privacy: 'Your details are used only to review your application or request.', email: 'Email', whatsapp: 'WhatsApp us' },
  bar: { whatsapp: 'WhatsApp' },
  verification: {
    title: 'How verification works',
    intro: 'Every survival figure on this site has been checked by two different people.',
    steps: [
      ['A field check is recorded', 'A grower or field officer counts the trees at a planting site and records how many are alive, dead, could not be confirmed, or were not inspected.'],
      ['A second person reviews it', 'A verifier who did not submit the check reviews it. Nobody can review their own submission, and the counts must add up to the number planted.'],
      ['Only then is it published', 'Once verified, a check cannot be changed. Public pages show the verified result and the date of the field check.'],
    ],
    back: 'Back to home',
  },
  progress: {
    meta: 'Our progress',
    title: 'Our progress, as the records show it',
    intro: 'These figures come straight from the records kept by Mpingo Restoration Initiative and its partners. What was recorded is kept separate from what has been checked in the field.',
    updated: 'Updated',
    notYet: 'Not yet recorded',
    recorded: { title: 'Recorded: from seed to seedling', note: 'Entered by our team, nurseries and growers. Not independently checked in the field.' },
    figs: {
      sourceTrees: ['Source trees', 'Mother trees registered and verified by our team.'],
      seedLots: ['Seed lots', 'Batches of seed received and registered.'],
      nurseries: ['Nurseries', 'Approved nurseries growing seedlings.'],
      seedlingsGrown: ['Seedlings grown', 'Seedlings produced in approved nurseries.'],
      seedlingsReceived: ['Seedlings delivered', 'Seedlings confirmed as received by growers. Delivered is not the same as planted.'],
      reportedPlanted: ['Trees reported planted', 'Planting reported by growers. Not every planting has been checked in the field yet.'],
    },
    where: { title: 'Where trees are going into the ground', counties: 'Counties', species: 'Species', none: 'No planting places have been published yet.' },
    verified: {
      title: 'Verified: how many are surviving',
      note: 'A field check counted the trees, and a second person reviewed it before it was published.',
      headline: 'Alive among trees classified',
      awaitingTitle: 'Awaiting verification',
      awaitingBody: 'No field check has passed review yet. We show nothing here rather than an estimate.',
      coverage: 'Trees assessed',
      coverageNote: 'of the trees in the checked plantings',
      breakdown: '{alive} alive, {dead} dead, {unresolved} could not be confirmed, {uninspected} not inspected.',
      checks: '{n} verified field checks. Latest: {date}.',
    },
    groves: { title: 'Groves you can follow', empty: 'No groves have been published yet.', view: 'View grove', supportedBy: 'Supported by' },
    how: { title: 'How we count', link: 'How verification works' },
    band: { title: 'Progress so far', link: 'See all progress' },
  },
  portal: {
    label: 'Partner portal', overview: 'Overview', requests: 'My requests', deliveries: 'Deliveries', reports: 'Survival reports', messages: 'Messages', signOut: 'Sign out', language: 'Language',
  },
};

const sw: typeof en = {
  tagline: 'Kurejesha Mpingo, kukuza thamani',
  nav: { how: 'Jinsi inavyofanya kazi', progress: 'Maendeleo', library: 'Maktaba', request: 'Omba mbegu', join: 'Jiunge', signIn: 'Ingia', menu: 'Kuu', language: 'Lugha' },
  hero: {
    title: 'Fuatilia kila Mpingo kutoka mbegu hadi mti hai.',
    body: 'Kumbukumbu ya pamoja kwa watu wanaorejesha mpingo (African blackwood) nchini Kenya: mbegu zinatoka wapi, vitalu huzikuza vipi, hupandwa wapi, na kama zinaendelea kuishi.',
    join: 'Jiunge na mtandao', request: 'Omba mbegu au miche',
    logoAlt: 'Nembo ya Mpingo Restoration Initiative: mti wa mpingo kando ya gogo la mpingo, piano na gitaa.',
  },
  who: {
    title: 'Wewe ni nani?',
    items: [
      ['Mkusanyaji wa mbegu', 'Sajili miti mama na mbegu unazokusanya.', '/join'],
      ['Kitalu', 'Rekodi makundi ya miche na hesabu ya miche.', '/join'],
      ['Mkulima au mpandaji', 'Omba miche na rekodi mahali ilipopandwa.', '/seed-requests/new'],
      ['Mfadhili', 'Fuatilia shamba la miti na uhai wake uliothibitishwa.', '/#sponsor'],
    ],
  },
  numbers: {
    title: 'Vilivyothibitishwa hadi sasa',
    awaiting: 'Inasubiri uthibitisho',
    note: 'Takwimu zilizopitiwa na mtu wa pili pekee ndizo zinaonyeshwa.',
    items: ['Miti mama iliyosajiliwa', 'Miche iliyosambazwa', 'Miti iliyopandwa', 'Uhai wa miti iliyokaguliwa'],
  },
  journey: {
    title: 'Safari moja iliyounganishwa',
    steps: [
      ['Mbegu', 'Miti mama husajiliwa na kila kundi la mbegu hurekodi lilitoka kwenye miti ipi.'],
      ['Kitalu', 'Makundi hupandwa, huhesabiwa na kufuatiliwa, hivyo hesabu ya miche si ya kukisia.'],
      ['Usambazaji', 'Miche hutoka kitaluni kupitia uhamisho ulioidhinishwa na kurekodiwa tu.'],
      ['Upandaji', 'Wakulima hurekodi mahali na wakati miti inapopandwa.'],
      ['Uhai', 'Ukaguzi wa shambani hupitiwa na mtu wa pili kabla ya matokeo yoyote kuchapishwa.'],
    ],
    read: 'Soma miongozo',
  },
  trust: {
    title: 'Matokeo unayoweza kuyahakiki',
    items: [
      ['Yamethibitishwa, si madai', 'Takwimu ya uhai huchapishwa tu baada ya mtu wa pili kupitia ukaguzi wa shambani.'],
      ['Maeneo yanalindwa', 'Mahali kamili pa miti mama na mashamba ya kupanda ni siri. Kurasa za umma zinaonyesha muhtasari ulioidhinishwa tu.'],
    ],
    link: 'Uthibitisho unavyofanya kazi',
  },
  library: { title: 'Jifunze jinsi ya kukusanya, kukuza na kupanda Mpingo', body: 'Miongozo iliyochapishwa na timu ya mtandao, kwa Kiingereza na Kiswahili.', cta: 'Fungua maktaba' },
  about: {
    title: 'Kuhusu Mpingo Restoration Initiative',
    body: 'Mpingo Restoration Initiative inafanya kazi ya kurejesha mpingo (African blackwood, Dalbergia melanoxylon) nchini Kenya. Mpingo unathaminiwa kwa kutengeneza ala za muziki kama vile klarineti, obo, gitaa na piano, na kwa uchongaji. Mtandao huu unatunza kumbukumbu moja ya kweli ya kazi hii, kuanzia mti mama wa kwanza hadi mti ambao bado uko hai miaka mingi baadaye.',
  },
  sponsor: {
    title: 'Fadhili shamba la miti',
    body: 'Fadhili upandaji wa shamba la miti ya mpingo na ufuatilie kuanzia kupanda hadi uhai uliothibitishwa. Tuandikie kwenye WhatsApp tuzungumze.',
    cta: 'Zungumza nasi', fallback: 'Jiunge na mtandao',
  },
  faq: {
    title: 'Maswali ya kawaida',
    items: [
      ['Nani anaweza kujiunga?', 'Wakulima, vitalu, watafiti, mashirika ya uhifadhi, wanafunzi na wajitolea. Mratibu hupitia kila maombi.'],
      ['Ombi la mbegu au miche hufanywaje?', 'Hulinganishwa na akiba iliyopo na iliyothibitishwa. Ombi si ahadi ya kupewa. Mratibu atawasiliana nawe kwa hatua zinazofuata.'],
      ['Je, mtu yeyote anaweza kuona miti ilipo?', 'Hapana. Mahali kamili pa miti mama na mashamba ya kupanda ni siri. Kurasa za umma zinaonyesha muhtasari ulioidhinishwa tu.'],
    ],
  },
  footer: { rights: 'Mpingo Restoration Initiative', location: 'Mahali kamili pa miti hapachapishwi kamwe.', privacy: 'Taarifa zako hutumika tu kupitia maombi yako.', email: 'Barua pepe', whatsapp: 'Tuandikie WhatsApp' },
  bar: { whatsapp: 'WhatsApp' },
  verification: {
    title: 'Uthibitisho unavyofanya kazi',
    intro: 'Kila takwimu ya uhai kwenye tovuti hii imekaguliwa na watu wawili tofauti.',
    steps: [
      ['Ukaguzi wa shambani unarekodiwa', 'Mkulima au afisa wa shambani anahesabu miti kwenye shamba la kupanda na kurekodi ngapi ziko hai, zimekufa, hazikuweza kuthibitishwa, au hazikukaguliwa.'],
      ['Mtu wa pili anaupitia', 'Mthibitishaji ambaye hakuwasilisha ukaguzi huo anaupitia. Hakuna anayeweza kupitia aliyowasilisha mwenyewe, na jumla lazima ilingane na idadi iliyopandwa.'],
      ['Ndipo unachapishwa', 'Ukishathibitishwa, ukaguzi hauwezi kubadilishwa. Kurasa za umma zinaonyesha matokeo yaliyothibitishwa na tarehe ya ukaguzi.'],
    ],
    back: 'Rudi mwanzo',
  },
  progress: {
    meta: 'Maendeleo yetu',
    title: 'Maendeleo yetu, kama kumbukumbu zinavyoonyesha',
    intro: 'Takwimu hizi zinatoka moja kwa moja kwenye kumbukumbu za Mpingo Restoration Initiative na washirika wake. Kilichorekodiwa kimetenganishwa na kilichokaguliwa shambani.',
    updated: 'Imesasishwa',
    notYet: 'Bado haijarekodiwa',
    recorded: { title: 'Zilizorekodiwa: kutoka mbegu hadi mche', note: 'Zimeingizwa na timu yetu, vitalu na wakulima. Hazijakaguliwa shambani na mtu huru.' },
    figs: {
      sourceTrees: ['Miti chanzo', 'Miti mama iliyosajiliwa na kuthibitishwa na timu yetu.'],
      seedLots: ['Makundi ya mbegu', 'Makundi ya mbegu yaliyopokelewa na kusajiliwa.'],
      nurseries: ['Vitalu', 'Vitalu vilivyoidhinishwa vinavyokuza miche.'],
      seedlingsGrown: ['Miche iliyokuzwa', 'Miche iliyozalishwa kwenye vitalu vilivyoidhinishwa.'],
      seedlingsReceived: ['Miche iliyofikishwa', 'Miche iliyothibitishwa kupokelewa na wakulima. Kufikishwa si sawa na kupandwa.'],
      reportedPlanted: ['Miti iliyoripotiwa kupandwa', 'Upandaji ulioripotiwa na wakulima. Si kila upandaji umekaguliwa shambani bado.'],
    },
    where: { title: 'Miti inapopandwa', counties: 'Kaunti', species: 'Aina za miti', none: 'Bado hakuna maeneo ya kupanda yaliyochapishwa.' },
    verified: {
      title: 'Zilizothibitishwa: ngapi zinaendelea kuishi',
      note: 'Ukaguzi wa shambani ulihesabu miti, na mtu wa pili aliupitia kabla haujachapishwa.',
      headline: 'Zilizo hai kati ya miti iliyoainishwa',
      awaitingTitle: 'Inasubiri uthibitisho',
      awaitingBody: 'Bado hakuna ukaguzi wa shambani uliopitishwa. Hatuonyeshi chochote hapa badala ya makadirio.',
      coverage: 'Miti iliyokaguliwa',
      coverageNote: 'ya miti iliyo kwenye mashamba yaliyokaguliwa',
      breakdown: '{alive} hai, {dead} imekufa, {unresolved} haikuweza kuthibitishwa, {uninspected} haikukaguliwa.',
      checks: 'Ukaguzi {n} wa shambani uliothibitishwa. Wa mwisho: {date}.',
    },
    groves: { title: 'Mashamba ya miti unayoweza kufuatilia', empty: 'Bado hakuna shamba la miti lililochapishwa.', view: 'Tazama shamba', supportedBy: 'Linaungwa mkono na' },
    how: { title: 'Tunavyohesabu', link: 'Uthibitisho unavyofanya kazi' },
    band: { title: 'Maendeleo hadi sasa', link: 'Tazama maendeleo yote' },
  },
  portal: {
    label: 'Lango la washirika', overview: 'Muhtasari', requests: 'Maombi yangu', deliveries: 'Uwasilishaji', reports: 'Ripoti za kuishi', messages: 'Ujumbe', signOut: 'Toka', language: 'Lugha',
  },
};

export const copy: Record<Lang, typeof en> = { en, sw };
