"use client";
import { useState } from 'react';
import { Field, inputClass } from '@/components/forms/Field';

/** Account type, name, organisation and phone: shared by sign-up and the second setup step. */
export function AccountFields({ errors, defaults }: { errors: Record<string, string>; defaults?: { name?: string; type?: 'organisation' | 'individual' } }) {
  const [type, setType] = useState<'organisation' | 'individual'>(defaults?.type ?? 'individual');
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">I am signing up as</legend>
        <div className="grid grid-cols-2 gap-3">
          {([['individual', 'An individual', 'A farmer, landowner or volunteer'], ['organisation', 'An organisation', 'A school, group, cooperative, NGO or agency']] as const).map(([v, t, d]) => (
            <label key={v} className={`cursor-pointer rounded-xl border p-3 text-sm ${type === v ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'bg-surface hover:bg-accent'}`}>
              <input type="radio" name="account_type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              <span className="block font-semibold">{t}</span><span className="mt-0.5 block text-xs text-muted-foreground">{d}</span>
            </label>
          ))}
        </div>
        {errors.account_type && <p role="alert" className="text-xs text-error">{errors.account_type}</p>}
      </fieldset>
      <Field label="Your name" name="full_name" error={errors.full_name}><input id="full_name" name="full_name" required defaultValue={defaults?.name} autoComplete="name" className={inputClass} aria-invalid={!!errors.full_name} /></Field>
      {type === 'organisation' && <Field label="Organisation name" name="organisation_name" error={errors.organisation_name}><input id="organisation_name" name="organisation_name" required autoComplete="organization" className={inputClass} aria-invalid={!!errors.organisation_name} /></Field>}
      <Field label="Phone number" name="phone" error={errors.phone} hint="Kenyan number. The team uses it to arrange deliveries.">
        <input id="phone" name="phone" type="tel" placeholder="07XXXXXXXX" autoComplete="tel" className={inputClass} aria-invalid={!!errors.phone} />
      </Field>
    </>
  );
}
