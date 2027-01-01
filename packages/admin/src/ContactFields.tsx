/** Inputs for an email address, phone number, address, and a date with a time. */
import { countries, type Address } from '@lampion-cms/core';
import { useMemo, useState } from 'react';
import { Input, Label, TextArea, TextField } from 'react-aria-components';
import { useSetup } from './setup.ts';

interface Props<V> {
  id: string;
  labelledBy: string;
  describedBy: string;
  invalid: boolean;
  value: V;
  onChange: (value: V) => void;
}

/** With the keyboard on a phone that fits. Always from left to right, also in Arabic. */
export function ContactInput({ kind, labelledBy, describedBy, invalid, ...props }: Props<string> & { kind: 'email' | 'phone' }) {
  return (
    <TextField {...props} aria-labelledby={labelledBy} aria-describedby={describedBy} isInvalid={invalid} inputMode={kind === 'phone' ? 'tel' : 'email'}>
      <Input className="in" dir="ltr" enterKeyHint="done" autoCapitalize="none" spellCheck={false} />
    </TextField>
  );
}

const NOTHING: Address = { street: '', postalCode: '', city: '', region: '', country: '' };

export function AddressInput({ id, labelledBy, describedBy, invalid, value, onChange }: Props<Address | null>) {
  const { t } = useSetup();
  // Only a country isn't an address, so it isn't stored yet. It must stay on the screen, though.
  const [country, setCountry] = useState(value?.country ?? '');
  const all = useMemo(() => countries(t.locale), [t]);
  const address = value ?? { ...NOTHING, country };
  const set = (name: keyof Address, text: string) => {
    const next = { ...address, [name]: text };
    if (name === 'country') setCountry(text);
    onChange([next.street, next.postalCode, next.city, next.region].every((part) => part === '') ? null : next);
  };
  const noCity = invalid && value !== null && value.city.trim() === '';
  return (
    <div className="address" id={id} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {(['street', 'postalCode', 'city', 'region'] as const).map((name) => (
        <TextField
          key={name}
          id={`${id}-${name}`}
          className={name}
          value={address[name]}
          onChange={(text) => set(name, text)}
          isInvalid={name === 'city' ? noCity : invalid && value === null}
        >
          <Label>{t.field.address[name]}</Label>
          {name === 'street' ? (
            <TextArea className="in" dir="auto" rows={1} />
          ) : (
            <Input className="in" dir="auto" enterKeyHint="done" />
          )}
        </TextField>
      ))}
      <div className="country">
        <label htmlFor={`${id}-country`}>{t.field.address.country}</label>
        <select id={`${id}-country`} value={address.country} onChange={(event) => set('country', event.target.value)}>
          <option value="">{t.field.address.sameCountry}</option>
          {all.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** The browser's own input: it works with a keyboard and a screen reader, and every phone has a good one. */
export function DateTimeInput({ id, labelledBy, describedBy, invalid, value, onChange }: Props<string | null>) {
  return (
    <input
      type="datetime-local"
      id={id}
      className="in when"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
    />
  );
}
