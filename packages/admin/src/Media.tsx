/** All uploaded photos and files, and the photos that come with the website. */
import type { Config, Image } from '@lampion-cms/core';
import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Dialog, Heading, Input, Label, Modal, ModalOverlay, TextField } from 'react-aria-components';
import { deleteUpload, describeUpload, imageFrom, pathOfUpload, StillUsed, usesOf, type Upload } from './media-data.ts';
import { AltFields, Describe, FileLink, PhotoView, Tile, UploadButtons, UploadsOff, useUploads } from './Photos.tsx';
import { useMe, useSetup } from './setup.ts';
import { Action, Ask, Loading, Title } from './ui.tsx';

export function Media() {
  const { config, t } = useSetup();
  const { uploads: mayUpload } = useMe();
  const { uploads, more } = useUploads();
  const [files, setFiles] = useState<File[]>([]);
  const [open, setOpen] = useState<Upload>();
  const [large, setLarge] = useState<Image>();
  const [told, tell] = useState('');
  const message = useRef<HTMLParagraphElement>(null);
  const say = (text: string) => {
    tell(text);
    setTimeout(() => message.current?.focus(), 0);
  };
  const photos = config.photos ?? [];
  return (
    <>
      <div className="head">
        <Title>{t.media.title}</Title>
        {mayUpload && files.length === 0 && (
          <UploadButtons
            want="any"
            multiple
            onFiles={(chosen) => {
              tell('');
              setFiles(chosen);
            }}
          />
        )}
      </div>
      {files[0] && (
        <Describe
          key={files.length}
          file={files[0]}
          // Media is for the whole website. Someone who adds a photo inside a page for members gets one for members.
          audience="public"
          onCancel={() => setFiles(files.slice(1))}
          onAdded={(one) => {
            if (files.length === 1) say(one.kind === 'pdf' ? t.media.fileAdded : t.media.photoAdded);
            setFiles(files.slice(1));
          }}
        />
      )}
      <p ref={message} tabIndex={-1} role="status" className="told">
        {told}
      </p>
      {!uploads ? (
        mayUpload && <Loading />
      ) : uploads.length > 0 && (
        <ul className="grid" aria-label={t.media.uploaded}>
          {uploads.map((one) => (
            <li key={one.id}>
              <Button className="tile" onPress={() => setOpen(one)}>
                <Tile one={one} photo={one.kind === 'pdf' ? null : imageFrom(one)} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {uploads?.length === 0 && mayUpload && files.length === 0 && <p className="soft">{t.media.empty}</p>}
      {more && <Action onPress={more}>{t.media.more}</Action>}
      {photos.length > 0 && (
        <>
          <h2 className="sub">{t.media.ofWebsite}</h2>
          <p className="soft">{t.media.ofWebsiteMeans}</p>
          <ul className="grid">
            {photos.map(imageFrom).map((photo, i) => (
              <li key={i}>
                <Button className="tile" onPress={() => setLarge(photo)}>
                  <Tile photo={photo} />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <UploadsOff />
      <ModalOverlay className="over" isOpen={large !== undefined} onOpenChange={() => setLarge(undefined)} isDismissable>
        <Modal className="modal large">
          <Dialog>{large && <Large photo={large} onClose={() => setLarge(undefined)} />}</Dialog>
        </Modal>
      </ModalOverlay>
      <ModalOverlay className="over" isOpen={open !== undefined} onOpenChange={() => setOpen(undefined)} isDismissable>
        <Modal className="modal">
          <Dialog>
            {open && (
              <Details
                key={open.id}
                one={open}
                onClose={() => setOpen(undefined)}
                onDone={(text) => {
                  setOpen(undefined);
                  say(text);
                }}
              />
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}

/** A photo that comes with the website. Only the developer can change it. */
function Large({ photo, onClose }: { photo: Image; onClose: () => void }) {
  const { t } = useSetup();
  return (
    <>
      <div className="head">
        <Heading slot="title">{t.media.photo}</Heading>
        <Button className="i" aria-label={t.close} onPress={onClose}>
          <X className="ic" aria-hidden />
        </Button>
      </div>
      <figure className="photo">
        <PhotoView image={photo} />
        <figcaption>{photo.alt}</figcaption>
      </figure>
      <p className="soft">{t.media.ofMaker}</p>
    </>
  );
}

const pageName = (config: Config, { title, type }: { title: string; type: string }) =>
  config.types[type]?.amount === 'one' ? (config.types[type]?.label ?? type) : title || (config.types[type]?.label ?? type);

function Details({ one, onClose, onDone }: { one: Upload; onClose: () => void; onDone: (told: string) => void }) {
  const { config, db, storage, t } = useSetup();
  const { isOwner } = useMe();
  const isPdf = one.kind === 'pdf';
  const [words, setWords] = useState({ name: one.name, alt: one.alt, decorative: one.decorative });
  const [uses, setUses] = useState<string[]>();
  const [problem, setProblem] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let isGone = false;
    usesOf(db, config, pathOfUpload(one)).then(
      (found) => !isGone && setUses(found.map((item) => pageName(config, item))),
      () => {},
    );
    return () => {
      isGone = true;
    };
  }, [db, config, one]);

  const act = async (what: () => Promise<void>, told: string) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
      onDone(told);
    } catch (error) {
      setProblem(error instanceof StillUsed ? t.media.problem.used : t.media.problem.failed);
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (isPdf ? words.name.trim() === '' : !words.decorative && words.alt.trim() === '') {
      return setProblem(isPdf ? t.media.problem.noName : t.media.problem.noAlt);
    }
    void act(
      () => describeUpload(db, one.id, isPdf ? { name: words.name.trim() } : { alt: words.decorative ? '' : words.alt.trim(), decorative: words.decorative }),
      t.media.saved,
    );
  };
  return (
    <>
      <div className="head">
        <Heading slot="title">{isPdf ? t.media.file : t.media.photo}</Heading>
        <Button className="i" aria-label={t.close} onPress={onClose}>
          <X className="ic" aria-hidden />
        </Button>
      </div>
      <form className="form" onSubmit={save} noValidate>
        {isPdf ? (
          <>
            <FileLink file={{ source: 'upload', path: pathOfUpload(one), label: one.name }}>{one.name}</FileLink>
            <TextField value={words.name} onChange={(name) => setWords({ ...words, name })} maxLength={200}>
              <Label>{t.media.name}</Label>
              <Input className="in" dir="auto" />
            </TextField>
          </>
        ) : (
          <>
            <PhotoView image={imageFrom(one)} alt="" />
            <div>
              <AltFields alt={words.alt} decorative={words.decorative} onChange={(next) => setWords({ ...words, ...next })} />
              <p className="soft">{t.media.keepsOwn}</p>
            </div>
          </>
        )}
        {uses && <p>{uses.length > 0 ? t.media.usedOn(new Intl.ListFormat(t.locale).format(uses)) : t.media.notUsed}</p>}
        <p className="err" role="alert">
          {problem}
        </p>
        <div className="acts">
          <Action kind="go" type="submit" isPending={busy}>
            {t.media.save}
          </Action>
          {isOwner && uses?.length === 0 && storage && (
            <Action icon={Trash2} onPress={() => setAsking(true)}>
              {t.lists.delete}
            </Action>
          )}
        </div>
      </form>
      {storage && (
        <Ask
          title={t.media.deleteAsk}
          yes={t.lists.purge}
          isOpen={asking}
          onClose={() => setAsking(false)}
          onYes={() => {
            setAsking(false);
            void act(() => deleteUpload(storage, db, config, one), t.media.deleted);
          }}
        >
          {t.media.deleteWhat}
        </Ask>
      )}
    </>
  );
}
