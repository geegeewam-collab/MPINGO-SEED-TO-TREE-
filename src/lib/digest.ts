// The daily email summary: one short email per person, built from what is already waiting for them in the app.
export interface DigestNotice { title: string; priority: 'action' | 'info'; created_at: string }

export const MAX_LISTED = 8;

/** Null when there is nothing worth emailing. */
export function buildDigest(name: string, notices: DigestNotice[], siteUrl: string): { subject: string; text: string } | null {
  const action = notices.filter((n) => n.priority === 'action');
  const info = notices.filter((n) => n.priority !== 'action');
  if (action.length === 0 && info.length === 0) return null;
  const line = (n: DigestNotice) => `  - ${n.title}`;
  const section = (head: string, list: DigestNotice[]) =>
    list.length === 0 ? '' : `${head}\n${list.slice(0, MAX_LISTED).map(line).join('\n')}${list.length > MAX_LISTED ? `\n  …and ${list.length - MAX_LISTED} more` : ''}\n\n`;
  const subject = action.length > 0
    ? `${action.length} ${action.length === 1 ? 'thing needs' : 'things need'} you on Mpingo OS`
    : `${info.length} ${info.length === 1 ? 'update' : 'updates'} on Mpingo OS`;
  const first = name.trim().split(/\s+/)[0] || 'there';
  const base = siteUrl.replace(/\/+$/, '');
  const text = `Hello ${first},\n\n${section('Waiting for you:', action)}${section('Since yesterday:', info)}Open Mpingo OS: ${base}/notifications\n\nYou can switch this daily email off any time on the Notifications page.\n`;
  return { subject, text };
}
