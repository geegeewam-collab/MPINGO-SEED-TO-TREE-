'use server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import type { FormState } from './public';

const fail = (message: string): FormState => ({ status: 'error', message });

function friendly(e: { code?: string; message: string }): string {
  if (e.code === 'P0001') return e.message;
  console.error('public delivery confirmation error', e.code);
  return 'Something went wrong. Please try again.';
}

/**
 * Public delivery confirmation — no login required.
 * The confirm_token serves as proof of authority; the recipient
 * receives the link by SMS or WhatsApp from staff.
 */
export async function publicConfirmDelivery(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = z.string().uuid().safeParse(formData.get('token'));
  const qty = z.coerce
    .number()
    .int()
    .min(0, 'Enter how many seedlings arrived')
    .safeParse(formData.get('quantity_received'));

  if (!token.success) return fail('Invalid confirmation link.');
  if (!qty.success)
    return fail(qty.error.issues[0]?.message ?? 'Enter a whole number of seedlings.');

  const note = String(formData.get('note') ?? '').trim().slice(0, 500);

  const sb = await createClient();
  const { error } = await sb.rpc('public_confirm_delivery', {
    p_token: token.data,
    p_quantity_received: qty.data,
    p_note: note || null,
  });

  if (error) return fail(friendly(error));
  return { status: 'success', message: 'Delivery confirmed — thank you.' };
}
