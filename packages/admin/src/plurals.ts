/** "1 change", "2 changes". Languages have up to six forms. `other` is always needed. */
export function plural(locale: string) {
  const rules = new Intl.PluralRules(locale);
  const number = new Intl.NumberFormat(locale);
  return (count: number, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }): string =>
    `${number.format(count)} ${forms[rules.select(count)] ?? forms.other}`;
}
