/** Small pieces that every screen uses. */
import { Info, type LucideIcon } from 'lucide-react';
import { useId, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay, Popover, type ButtonProps } from 'react-aria-components';
import { isFixed } from './content.ts';
import type { Page } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';

type Kind = 'plain' | 'go' | 'web' | 'text';
const look = (kind: Kind, extra = '') => `${kind === 'text' ? 'text' : `btn ${kind}`} ${extra}`.trim();

interface ActionProps extends Omit<ButtonProps, 'children' | 'className'> {
  kind?: Kind;
  icon?: LucideIcon;
  /** More words for a screen reader, when the button alone isn't clear: "Undo changes to Heading". */
  about?: string;
  /** The same, when the words are already on the screen: the id of the label of a field. */
  aboutId?: string;
  className?: string;
  children: string;
}
export function Action({ kind = 'plain', icon: Icon, about, aboutId, className, children, ...rest }: ActionProps) {
  const id = useId();
  return (
    <Button {...rest} {...(aboutId && { 'aria-labelledby': `${id} ${aboutId}` })} className={look(kind, className)}>
      {Icon && <Icon className="ic" aria-hidden />}
      {aboutId ? <span id={id}>{children}</span> : children}
      {about && <span className="hide"> {about}</span>}
    </Button>
  );
}

interface GoProps {
  href: string;
  kind?: Kind;
  icon?: LucideIcon;
  about?: string;
  className?: string;
  /** Opens in a new tab. */
  outside?: boolean;
  children: string;
}
/** A link that looks like a button. It goes somewhere, an `Action` does something. */
export function Go({ href, kind = 'plain', icon: Icon, about, className, outside, children }: GoProps) {
  const { t } = useSetup();
  return (
    <a href={href} className={look(kind, className)} {...(outside ? { target: '_blank', rel: 'noopener' } : {})}>
      {Icon && <Icon className="ic" aria-hidden />}
      {children}
      {about && <span className="hide"> {about}</span>}
      {outside && <span className="hide"> {t.newTab}</span>}
    </a>
  );
}

/** Explanation that stays closed until someone asks. Works with mouse, touch and keyboard. */
export function Explain({ about, children }: { about: string; children: string }) {
  const { t } = useSetup();
  return (
    <DialogTrigger>
      <Button className="i" aria-label={t.explain(about)}>
        <Info className="ic" aria-hidden />
      </Button>
      <Popover className="pop" placement="bottom start">
        <Dialog aria-label={about}>{children}</Dialog>
      </Popover>
    </DialogTrigger>
  );
}

export function Brand() {
  const { config } = useSetup();
  return (
    <span className="brand">
      <svg width="24" height="24" viewBox="0 0 96 96" aria-hidden="true">
        <path
          fill="#e3a03a"
          d="M35.06 4H60.94A3.88 3.88 0 0 1 64.82 7.88V13.38H31.18V7.88A3.88 3.88 0 0 1 35.06 4ZM23.07 77.51H38.67C33.06 74.62 28.58 67.76 28.7 60.7C28.83 53.04 35.57 46.5 39.82 42.02C43.7 37.92 45.25 30.47 42.83 26.27C47.83 27.39 54.04 34.38 54.26 41.57C54.36 44.87 51.95 50.31 52.13 52.5C52.3 54.59 53.9 55.89 55.55 55.9C59.91 55.93 60.86 50.89 60.44 46.27C63.89 48.57 66.99 54.61 67.2 60.92C67.43 67.71 62.45 75.22 57.2 77.51H72.93A38.63 38.63 0 0 0 72.93 18.49H23.07A38.63 38.63 0 0 0 23.07 77.51ZM31.18 82.62H64.82V88.12A3.88 3.88 0 0 1 60.94 92H35.06A3.88 3.88 0 0 1 31.18 88.12Z"
        />
      </svg>
      {config.site.name}
    </span>
  );
}

export function useTitle(title: string): void {
  const { config } = useSetup();
  useEffect(() => {
    document.title = `${title} | ${config.site.name}`;
  }, [title, config]);
}

/** The heading of a screen. A screen reader starts reading here when the screen opens. */
export function Title({ children }: { children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle(children);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  );
}

export const Soft = ({ children }: { children: ReactNode }) => <span className="soft">{children}</span>;

export const usePage = (page: Page) => useSyncExternalStore(page.subscribe, page.getState);

/** After a while, says what is probably wrong. */
export function Loading() {
  const { t } = useSetup();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p className="loading" role="status">
      {slow ? t.slow : t.loading}
    </p>
  );
}

/** Waits until a page is known, so "empty" is never shown by mistake. */
export function WhenLoaded({ page, children }: { page: Page; children: () => ReactNode }) {
  const { config, t } = useSetup();
  const { loaded, saving } = usePage(page);
  if (saving === 'deleted') {
    return (
      <>
        <div className="head">
          <Title>{t.edit.deleted}</Title>
        </div>
        <p role="status">{t.edit.deletedMeans}</p>
        <Go href={to.overview(page)}>{isFixed(page) ? t.pages.all : (config.types[page.type]?.label ?? page.type)}</Go>
      </>
    );
  }
  return loaded ? <>{children()}</> : <Loading />;
}

/** Removing a row or block, with a way to put it back in the same place. */
export function useBin<T extends { id: string }>(value: T[], onChange: (value: T[]) => void) {
  const [all, setAll] = useState<{ item: T; at: number }[]>([]);
  return {
    /** Without what came back another way, such as an undo. */
    removed: all.filter(({ item }) => !value.some(({ id }) => id === item.id)),
    remove(item: T) {
      setAll([...all.filter((other) => other.item.id !== item.id), { item, at: value.indexOf(item) }]);
      onChange(value.filter((other) => other !== item));
    },
    putBack(gone: { item: T; at: number }) {
      setAll(all.filter((other) => other !== gone));
      onChange(value.toSpliced(gone.at, 0, gone.item));
    },
  };
}

/** What a page or item is called on the screens. */
export function useName(page: Page): string {
  const { config, t } = useSetup();
  const { values } = usePage(page);
  const type = config.types[page.type];
  if (isFixed(page)) return type?.label ?? page.type;
  return String(values.title).trim() || t.lists.untitled(type?.itemLabel);
}

interface AskProps {
  title: string;
  children: string;
  /** What happens, on the button. */
  yes: string;
  isOpen: boolean;
  onYes: () => void;
  onClose: () => void;
}
/** A question before something that visitors notice, or that replaces work. */
export function Ask({ title, children, yes, isOpen, onYes, onClose }: AskProps) {
  const { t } = useSetup();
  return (
    <ModalOverlay className="over" isOpen={isOpen} onOpenChange={onClose} isDismissable>
      <Modal className="modal">
        <Dialog role="alertdialog">
          <Heading slot="title">{title}</Heading>
          <p>{children}</p>
          <div className="acts">
            <Action kind="go" onPress={onYes}>
              {yes}
            </Action>
            <Action onPress={onClose}>{t.cancel}</Action>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** What not everyone needs, closed until someone asks. */
export const More = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <details className="more">
    <summary>
      {icon}
      {title}
    </summary>
    <div>{children}</div>
  </details>
);
