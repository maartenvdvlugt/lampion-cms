'use client';
/** A form that visitors fill in, such as a contact form. The messages arrive in the admin. */
import { groupsOf, TRAP, typedIn, type FormInLanguage, type FormInput } from '@lampion-cms/core';
import { sendMessage, type MessageTarget } from '@lampion-cms/website';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

export interface FormProps {
  /** From `lampion.form('contact', language)`. */
  form: FormInLanguage;
  target: MessageTarget;
  className?: string;
}

/**
 * The browser checks the fields, and explains a mistake in the visitor's own language. Style it with
 * `className`: each field is a `<p>` with a `<label>`, maybe a `<small>`, and the
 * field itself. A question with several answers is a `<fieldset>` with the question as `<legend>`, and
 * so is a heading with its fields.
 */
export function Form({ form, target, className }: FormProps) {
  const [state, setState] = useState<'loading' | 'ready' | 'busy' | 'sent' | 'failed'>('loading');
  const sent = useRef<HTMLParagraphElement>(null);
  const id = useId();
  // Without JavaScript, a form would put what someone typed in the address of the page. So the
  // button only works once this runs.
  useEffect(() => setState('ready'), []);
  useEffect(() => {
    if (state === 'sent') sent.current?.focus();
  }, [state]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'busy') return;
    const place = event.currentTarget;
    trimAll(place);
    if (!place.reportValidity()) return;
    const typed = new FormData(place);
    setState('busy');
    setState((await sendMessage(target, form, typedIn(typed))) ? 'sent' : 'failed');
  };

  if (state === 'sent') {
    return (
      <p ref={sent} tabIndex={-1} role="status" className={className}>
        {form.sent}
      </p>
    );
  }
  return (
    <form className={className} onSubmit={(event) => void submit(event)} aria-busy={state === 'busy'}>
      {groupsOf(form).map(({ heading, inputs }) => {
        const fields = inputs.map((input) => input.type === 'checkboxes' ? <Several key={input.name} input={input} id={`${id}${input.name}`} /> : (
          <p key={input.name}>
            <Field input={input} id={`${id}${input.name}`} />
          </p>
        ));
        return heading === null ? fields : <fieldset key={heading}><legend>{heading}</legend>{fields}</fieldset>;
      })}
      <input name={TRAP} type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <button type="submit" disabled={state === 'loading'} aria-disabled={state === 'busy'}>
        {form.button}
      </button>
      <p role="alert">{state === 'failed' && form.failed}</p>
      <noscript>{form.failed}</noscript>
    </form>
  );
}

/** Only spaces isn't an answer, but a browser thinks it is. */
function trimAll(form: HTMLFormElement): void {
  for (const element of form.elements) {
    if (element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && element.type === 'text')) {
      element.value = element.value.trim();
    }
  }
}

/** The browser can't ask for at least one of a group. So each of them is required until one is chosen. */
function Several({ input: { name, label, hint, required, options }, id }: { input: FormInput; id: string }) {
  const [count, setCount] = useState(0);
  return (
    <fieldset {...(hint !== null && { 'aria-describedby': `${id}-hint` })}>
      <legend>{label}</legend>
      {hint !== null && <small id={`${id}-hint`}>{hint}</small>}
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="checkbox"
            name={name}
            value={option.value}
            required={required && count === 0}
            onChange={(event) => setCount(count + (event.target.checked ? 1 : -1))}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

function Field({ input, id }: { input: FormInput; id: string }) {
  const { name, label, hint, example, required, type, autocomplete, maxLength, pattern, min, max, options } = input;
  const more = {
    id,
    name,
    required,
    ...(hint !== null && { 'aria-describedby': `${id}-hint` }),
    ...(autocomplete !== null && { autoComplete: autocomplete }),
    ...(maxLength !== null && { maxLength }),
    ...(example !== null && { placeholder: example }),
  };
  const words = (
    <>
      <label htmlFor={id}>{label}</label>
      {hint !== null && <small id={`${id}-hint`}>{hint}</small>}
    </>
  );
  if (type === 'textarea') return <>{words}<textarea {...more} rows={6} /></>;
  if (type === 'select') {
    return (
      <>
        {words}
        <select {...more} defaultValue="">
          <option value="" />
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </>
    );
  }
  const field = (
    <input
      {...more}
      type={type}
      {...(pattern !== null && { pattern })}
      {...(type === 'number' && { step: 'any', ...(min !== null && { min }), ...(max !== null && { max }) })}
    />
  );
  return type === 'checkbox' ? <>{field}{words}</> : <>{words}{field}</>;
}
