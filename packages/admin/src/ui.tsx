/** Small pieces that every screen uses. */
import { Info, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay, Popover, type ButtonProps } from 'react-aria-components';
import { isFixed } from './content.ts';
import type { Page } from './editing.ts';
import { useSetup } from './setup.ts';

type Kind = 'plain' | 'go' | 'web' | 'text';
const look = (kind: Kind, extra = '') => `${kind === 'text' ? 'text' : `btn ${kind}`} ${extra}`.trim();

interface ActionProps extends Omit<ButtonProps, 'children' | 'className'> {
  kind?: Kind;
  icon?: LucideIcon;
  /** More words for a screen reader, when the button alone isn't clear: "Undo changes to Heading". */
  about?: string;
  className?: string;
  children: string;
}
export const Action = ({ kind = 'plain', icon: Icon, about, className, children, ...rest }: ActionProps) => (
  <Button {...rest} className={look(kind, className)}>
    {Icon && <Icon className="ic" aria-hidden />}
    {children}
    {about && <span className="hide"> {about}</span>}
  </Button>
);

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
          d="M35 4H61A3 3 0 0 1 64 7V13H32V7A3 3 0 0 1 35 4ZM28.1 18H67.9A36 36 0 0 1 81.57 35H14.43A36 36 0 0 1 28.1 18ZM12.9 40H83.1A36 36 0 0 1 83.1 56H12.9A36 36 0 0 1 12.9 40ZM14.43 61H81.57A36 36 0 0 1 67.9 78H28.1A36 36 0 0 1 14.43 61ZM32 83H64V89A3 3 0 0 1 61 92H35A3 3 0 0 1 32 89V83Z"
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
export const WhenLoaded = ({ page, children }: { page: Page; children: () => ReactNode }) =>
  usePage(page).loaded ? <>{children()}</> : <Loading />;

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
