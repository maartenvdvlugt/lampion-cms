/** The icons of the website. The same ones as the admin: Lucide, at 18 pixels. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowLeft, ArrowRight, Ban, CircleAlert, ExternalLink, FileText, Info, Lightbulb, Link, Menu, Pencil, Search, TriangleAlert } from 'lucide-react';

const icons = {
  back: ArrowLeft,
  next: ArrowRight,
  never: Ban,
  important: CircleAlert,
  outside: ExternalLink,
  text: FileText,
  info: Info,
  tip: Lightbulb,
  link: Link,
  menu: Menu,
  edit: Pencil,
  search: Search,
  warning: TriangleAlert,
};
export type IconName = keyof typeof icons;

export const icon = (name: IconName) => renderToStaticMarkup(createElement(icons[name], { size: 18, 'aria-hidden': true }));
