/** Showing, choosing and uploading photos and files. Used by the Media screen and by the fields of a page. */
import type { Download, Image } from '@lampion-cms/core';
import { uploadAddress } from '@lampion-cms/core';
import { getDownloadURL, ref } from 'firebase/storage';
import { Camera, FileText, ImageUp, Upload as UploadIcon, X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Checkbox, Dialog, FileTrigger, Heading, Input, Label, Modal, ModalOverlay, TextArea, TextField } from 'react-aria-components';
import { BadFile, imageFrom, makeReady, pathOfUpload, upload, visibleIn, watchUploads, type Ready, type Upload, type Words } from './media-data.ts';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { Action, Explain, Go, Loading } from './ui.tsx';

/** Who can see the page that someone is working on. A new photo gets the same audience. */
const Audience = createContext('public');
export const AudienceProvider = Audience.Provider;

// ---------- Showing ----------

/** Undefined while it isn't known yet, and null when it can't be shown. */
function useAddress(file: Image | Download): string | null | undefined {
  const { storage, storageServer, website } = useSetup();
  const path = file.source === 'upload' ? file.path : null;
  const isPublic = path?.startsWith('media/public/') ?? false;
  const [secret, setSecret] = useState<string | null>();
  useEffect(() => {
    setSecret(undefined);
    if (path === null || isPublic || !storage) return;
    let isGone = false;
    // This address works for everyone who has it. So it is only used on this screen, and never stored.
    getDownloadURL(ref(storage, path)).catch(() => null).then((address) => {
      if (!isGone) setSecret(address);
    });
    return () => {
      isGone = true;
    };
  }, [storage, path, isPublic]);
  if (file.source === 'address') return new URL(file.address, website).href;
  if (!storage) return null;
  return isPublic ? uploadAddress(storage.app.options.storageBucket ?? '', file.path, storageServer) : secret;
}

export function PhotoView({ image, alt }: { image: Image; alt?: string }) {
  const { t } = useSetup();
  const address = useAddress(image);
  const [isWhole, setWhole] = useState(false);
  const words = alt ?? (image.alt || (image.decorative ? t.media.decorative : t.field.photoUnknown));
  if (!address) return <p className="soft">{words}</p>;
  // A tile shows the middle of a photo. Of a wide logo that would only be a few letters.
  const look = ({ naturalWidth, naturalHeight }: HTMLImageElement) => setWhole(naturalWidth > 2.2 * naturalHeight || naturalHeight > 2 * naturalWidth);
  return <img {...(isWhole && { className: 'whole' })} src={address} alt={words} loading="lazy" onLoad={(event) => look(event.currentTarget)} />;
}

export function FileLink({ file, children }: { file: Download; children: string }) {
  const address = useAddress(file);
  if (!address) return <span className="soft">{children}</span>;
  return (
    <Go href={address} kind="text" icon={FileText} outside>
      {children}
    </Go>
  );
}

const fileFrom = (one: Upload): Download => ({ source: 'upload', path: pathOfUpload(one), label: one.name });

export function useUploads(): { uploads: Upload[] | undefined; more: (() => void) | undefined } {
  const { db } = useSetup();
  const [count, setCount] = useState(48);
  const [found, setFound] = useState<{ uploads: Upload[]; hasMore: boolean }>();
  useEffect(() => watchUploads(db, count, (uploads, hasMore) => setFound({ uploads, hasMore })), [db, count]);
  return { uploads: found?.uploads, more: found?.hasMore ? () => setCount(count + 48) : undefined };
}

// ---------- Uploading ----------

type Want = 'photo' | 'file' | 'any';
const ACCEPT: Record<Want, string[]> = { photo: ['image/*'], file: ['application/pdf'], any: ['image/*', 'application/pdf'] };

export function UploadButtons({ want, multiple = false, onFiles }: { want: Want; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const { t } = useSetup();
  const select = (files: FileList | null) => {
    if (files?.length) onFiles([...files]);
  };
  return (
    <div className="ups">
      {want !== 'file' && (
        <FileTrigger acceptedFileTypes={ACCEPT.photo} defaultCamera="environment" onSelect={select}>
          {/* Only on a phone or tablet. */}
          <Action className="cam" icon={Camera}>
            {t.media.take}
          </Action>
        </FileTrigger>
      )}
      <FileTrigger acceptedFileTypes={ACCEPT[want]} allowsMultiple={multiple} onSelect={select}>
        <Action kind="go" icon={want === 'photo' ? ImageUp : UploadIcon}>
          {t.media.upload}
        </Action>
      </FileTrigger>
    </div>
  );
}

/** Why there is no upload button. */
export function UploadsOff() {
  const { t } = useSetup();
  const { isOwner, uploads } = useMe();
  if (uploads) return null;
  return (
    <p className="soft">
      {isOwner ? t.media.off : t.media.offAskOwner}{' '}
      {isOwner && (
        <Go kind="text" href={to.settings}>
          {t.settings.title}
        </Go>
      )}
    </p>
  );
}

interface DescribeProps {
  file: File;
  audience: string;
  onAdded: (one: Upload) => void;
  onCancel: () => void;
}
/** Asks what is in a photo before it is stored. That is the moment when someone knows it best. */
export function Describe({ file, audience, onAdded, onCancel }: DescribeProps) {
  const { db, storage, t } = useSetup();
  const { uid } = useMe();
  const [ready, setReady] = useState<Ready>();
  const [preview, setPreview] = useState('');
  const [words, setWords] = useState<Words>({ name: file.name.replace(/\.[^.]*$/, ''), alt: '', decorative: false });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const isPdf = file.type === 'application/pdf';
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let address = '';
    let isGone = false;
    makeReady(file).then(
      (made) => {
        if (isGone) return;
        setReady(made);
        if (made.kind !== 'pdf') setPreview((address = URL.createObjectURL(made.blob)));
      },
      (error: unknown) => {
        if (!isGone) setProblem(t.media.problem[error instanceof BadFile ? error.reason : 'kind']);
      },
    );
    return () => {
      isGone = true;
      if (address) URL.revokeObjectURL(address);
    };
  }, [file]);
  useEffect(() => field.current?.querySelector<HTMLElement>('input, textarea')?.focus(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPdf ? words.name.trim() === '' : !words.decorative && words.alt.trim() === '') {
      setProblem(isPdf ? t.media.problem.noName : t.media.problem.noAlt);
      field.current?.querySelector<HTMLElement>('input, textarea')?.focus();
      return;
    }
    if (!storage || !ready) return;
    setBusy(true);
    setProblem('');
    try {
      onAdded(await upload(storage, db, uid, audience, ready, words));
    } catch {
      setProblem(t.media.problem.failed);
      setBusy(false);
    }
  };
  const isBad = problem !== '' && !ready;
  return (
    <form className="fix form" onSubmit={submit} noValidate>
      {isPdf ? (
        <p>
          <FileText className="ic" aria-hidden /> {file.name}
        </p>
      ) : (
        preview && <img className="new" src={preview} alt="" />
      )}
      {!isBad && (
        <div ref={field}>
          {isPdf ? (
            <TextField value={words.name} onChange={(name) => setWords({ ...words, name })} maxLength={200}>
              <Label>{t.media.name}</Label>
              <Input className="in" dir="auto" />
            </TextField>
          ) : (
            <AltFields alt={words.alt} decorative={words.decorative} onChange={(next) => setWords({ ...words, ...next })} />
          )}
        </div>
      )}
      <p className="err" role="alert">
        {problem}
      </p>
      <div className="acts">
        {!isBad && (
          <Action kind="go" type="submit" isPending={busy || !ready}>
            {isPdf ? t.media.addFile : t.media.addPhoto}
          </Action>
        )}
        <Action onPress={onCancel}>{t.cancel}</Action>
      </div>
    </form>
  );
}

interface AltProps {
  /** The label belongs to this id, so the field can be found from elsewhere. */
  id?: string;
  describedBy?: string;
  invalid?: boolean;
  alt: string;
  decorative: boolean;
  onChange: (words: { alt: string; decorative: boolean }) => void;
}
export function AltFields({ id, describedBy, invalid = false, alt, decorative, onChange }: AltProps) {
  const { t } = useSetup();
  return (
    <>
      <TextField
        {...(id && { id })}
        {...(describedBy && { 'aria-describedby': describedBy })}
        isInvalid={invalid}
        isDisabled={decorative}
        value={decorative ? '' : alt}
        maxLength={1000}
        onChange={(next) => onChange({ alt: next, decorative })}
      >
        <div className="lab">
          <Label>{t.field.photo}</Label>
          <Explain about={t.field.photo}>{t.field.photoHint}</Explain>
        </div>
        <TextArea className="in" dir="auto" rows={2} />
      </TextField>
      <Checkbox className="open" isSelected={decorative} onChange={(next) => onChange({ alt, decorative: next })}>
        <span className="box" aria-hidden="true" />
        {t.media.decorative}
      </Checkbox>
    </>
  );
}

// ---------- Choosing ----------

/** What is on the button of a photo or file, and what it is called for a screen reader. */
export function Tile({ one, photo }: { one?: Upload; photo: Image | null }) {
  const { t } = useSetup();
  return (
    <>
      {photo ? <PhotoView image={photo} alt="" /> : <span className="doc"><FileText className="ic" aria-hidden />{one?.kind.toUpperCase()}</span>}
      <span className="name">{photo ? photo.alt || (photo.decorative ? t.media.decorative : t.field.photoUnknown) : one?.name}</span>
    </>
  );
}

interface ChooseProps<T> {
  isOpen: boolean;
  onClose: () => void;
  onChoose: (chosen: T) => void;
}
export const ChoosePhoto = ({ onChoose, ...rest }: ChooseProps<Image>) => (
  <Choose {...rest} want="photo" onUpload={(one) => onChoose(imageFrom(one))} onPhoto={onChoose} />
);
export const ChooseFile = ({ onChoose, ...rest }: ChooseProps<Download>) => (
  <Choose {...rest} want="file" onUpload={(one) => onChoose(fileFrom(one))} />
);

interface AnyChooseProps {
  isOpen: boolean;
  onClose: () => void;
  want: 'photo' | 'file';
  onUpload: (one: Upload) => void;
  /** A photo that comes with the website. */
  onPhoto?: (image: Image) => void;
}
function Choose(props: AnyChooseProps) {
  return (
    <ModalOverlay className="over" isOpen={props.isOpen} onOpenChange={(open) => !open && props.onClose()} isDismissable>
      <Modal className="modal large">
        <Dialog>
          <Choices {...props} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Choices({ onClose, want, onUpload, onPhoto }: AnyChooseProps) {
  const { config, t } = useSetup();
  const { uploads: mayUpload } = useMe();
  const audience = useContext(Audience);
  const [file, setFile] = useState<File>();
  const { uploads, more } = useUploads();
  const shown = uploads?.filter((one) => (one.kind === 'pdf') === (want === 'file')).filter(visibleIn(audience));
  const photos = onPhoto ? (config.photos ?? []) : [];
  const pick = (act: () => void) => () => {
    act();
    onClose();
  };
  return (
    <>
      <div className="head">
        <Heading slot="title">{want === 'photo' ? t.media.choosePhoto : t.media.chooseFile}</Heading>
        <Button className="i" aria-label={t.cancel} onPress={onClose}>
          <X className="ic" aria-hidden />
        </Button>
      </div>
      {file ? (
        <Describe file={file} audience={audience} onCancel={() => setFile(undefined)} onAdded={(one) => pick(() => onUpload(one))()} />
      ) : (
        <>
          {mayUpload && <UploadButtons want={want} onFiles={([first]) => setFile(first)} />}
          {!shown && mayUpload && <Loading />}
          <ul className="grid">
            {shown?.map((one) => (
              <li key={one.id}>
                <Button className="tile" onPress={pick(() => onUpload(one))}>
                  <Tile one={one} photo={want === 'photo' ? imageFrom(one) : null} />
                </Button>
              </li>
            ))}
            {photos.map((photo) => (
              <li key={photo.address}>
                <Button className="tile" onPress={pick(() => onPhoto?.(imageFrom(photo)))}>
                  <Tile photo={imageFrom(photo)} />
                </Button>
              </li>
            ))}
          </ul>
          {shown?.length === 0 && photos.length === 0 && <p className="soft">{want === 'photo' ? t.media.noPhotos : t.media.noFiles}</p>}
          {more && <Action onPress={more}>{t.media.more}</Action>}
          <UploadsOff />
        </>
      )}
    </>
  );
}
