/** A form without a framework. Lampion says which fields there are, and sends what someone typed. */
import { formIn, groupsOf, languageOfPath, TRAP, type FormInput } from '@lampion-cms/core';
import { sendMessage } from '@lampion-cms/website';
import config from '../bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from '../local.ts';

// `server` is only for trying Lampion on your own computer.
const target = { projectId: DEMO.projectId, server: `http://${LOCAL.host}:${LOCAL.firestorePort}` };

export function showForm(place: Element, name: string): void {
  const form = formIn(config, name, languageOfPath(config, decodeURI(location.pathname)).language);
  const element = Object.assign(document.createElement('form'), { className: 'form' });

  for (const { heading, inputs } of groupsOf(form)) {
    const group = heading === null ? element : document.createElement('fieldset');
    if (heading !== null) group.append(Object.assign(document.createElement('legend'), { textContent: heading }));
    for (const input of inputs) group.append(rowOf(input));
    if (group !== element) element.append(group);
  }

  // People don't see this one. Robots fill it in, and then nothing is sent.
  const trap = Object.assign(document.createElement('input'), { name: TRAP, hidden: true, tabIndex: -1, autocomplete: 'off' });
  const button = Object.assign(document.createElement('button'), { textContent: form.button });
  const problem = document.createElement('p');
  problem.role = 'alert';
  element.append(trap, button, problem);

  let busy = false;
  element.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem.textContent = '';
    const typed = new FormData(element);
    if (await sendMessage(target, form, (field) => typed.get(field))) {
      const sent = Object.assign(document.createElement('p'), { textContent: form.sent, tabIndex: -1, role: 'status' });
      element.replaceWith(sent);
      sent.focus();
    } else {
      problem.textContent = form.failed;
    }
    busy = false;
  });
  place.append(element);
}

/** One question: its label, maybe a hint, and the field. */
function rowOf(input: FormInput): HTMLElement {
  const row = document.createElement('p');
  const label = Object.assign(document.createElement('label'), { textContent: input.label, htmlFor: `form-${input.name}` });
  const isInput = input.type !== 'textarea' && input.type !== 'select';
  const field = document.createElement(isInput ? 'input' : (input.type as 'textarea' | 'select'));
  field.id = label.htmlFor;
  field.name = input.name;
  field.required = input.required;
  if (input.example !== null && !(field instanceof HTMLSelectElement)) field.placeholder = input.example;
  if (input.autocomplete) field.autocomplete = input.autocomplete as AutoFill;
  if (input.maxLength !== null && !(field instanceof HTMLSelectElement)) field.maxLength = input.maxLength;
  if (field instanceof HTMLInputElement) {
    field.type = input.type;
    if (input.pattern) field.pattern = input.pattern;
    if (input.min !== null) field.min = String(input.min);
    if (input.max !== null) field.max = String(input.max);
    if (input.type === 'number') field.step = 'any';
  }
  if (field instanceof HTMLSelectElement) {
    field.add(new Option('', ''));
    for (const { value, label: words } of input.options) field.add(new Option(words, value));
  }
  row.append(label);
  if (input.hint) {
    const hint = Object.assign(document.createElement('small'), { textContent: input.hint, id: `${field.id}-hint` });
    field.setAttribute('aria-describedby', hint.id);
    row.append(hint);
  }
  if (input.type === 'checkbox') row.prepend(field);
  else row.append(field);
  return row;
}
