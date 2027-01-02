/** Who can use the admin, and who can see what is for members. Only owners see this. */
import { CircleCheck, Copy, Mail, Send, Share2, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, Label, Radio, RadioGroup, TextField } from 'react-aria-components';
import { sendEmail, watchEmailSettings } from './emails.ts';
import { inviteLink } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { changeMember, inTeamOrder, invite, watchTeam, withdraw, type Invite, type Member, type Role } from './team.ts';
import { dayOf } from './texts.ts';
import { Action, Ask, Explain, Loading, Title } from './ui.tsx';
import { Visitors } from './Visitors.tsx';
import type { Visitor } from './visitors-data.ts';

const nameOf = ({ name, email }: Member) => name || email;

export function People({ uid, waiting }: { uid: string; waiting: readonly Visitor[] }) {
  const { config, db, t } = useSetup();
  const [team, setTeam] = useState<Member[]>();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviting, setInviting] = useState(false);
  const [made, setMade] = useState<Invite>();
  const [asking, setAsking] = useState<{ member: Member; role: Role | null }>();
  const [told, tell] = useState<{ text: string; failed: boolean }>();
  const message = useRef<HTMLParagraphElement>(null);
  const button = useRef<HTMLDivElement>(null);
  useEffect(() => watchTeam(db, setTeam, setInvites), [db]);

  const roleOf = (role: string) => (role === 'owner' || role === 'editor' ? t.people.role[role] : role);
  const change = async ({ member, role }: { member: Member; role: Role | null }) => {
    setAsking(undefined);
    try {
      await changeMember(db, uid, member, role);
      const name = nameOf(member);
      tell({ text: role === null ? t.people.removed(name) : t.people.changed(name, roleOf(role)), failed: false });
    } catch {
      tell({ text: t.people.failed, failed: true });
    }
    // The button that was pressed may be gone.
    setTimeout(() => message.current?.focus(), 0);
  };
  const close = () => {
    setInviting(false);
    setTimeout(() => button.current?.querySelector('button')?.focus(), 0);
  };

  return (
    <>
      <div className="head" ref={button}>
        <Title>{t.people.title}</Title>
        {!inviting && (
          <Action
            kind="go"
            icon={UserPlus}
            onPress={() => {
              setMade(undefined);
              setInviting(true);
            }}
          >
            {t.people.invite}
          </Action>
        )}
      </div>
      {inviting && (
        <NewInvite
          team={team ?? []}
          onClose={close}
          onMade={(one) => {
            setMade(one);
            setInviting(false);
          }}
        />
      )}
      {made && <Made key={made.code} invite={made} />}
      <p ref={message} tabIndex={-1} role="status" className={told?.failed ? 'told err' : 'told'}>
        {told?.text}
      </p>
      {!team ? (
        <Loading />
      ) : (
        <ul className="sheet who" aria-label={t.people.team}>
          {inTeamOrder(team, t.locale).map((member) => (
            <li key={member.uid}>
              <div>
                <h2>{nameOf(member)}</h2>
                {member.name && <p>{member.email}</p>}
              </div>
              <span>{roleOf(member.role)}</span>
              {member.uid === uid ? (
                <span className="lab">
                  {t.people.you}
                  <Explain about={t.people.you}>{t.people.youWhy}</Explain>
                </span>
              ) : (
                <span className="tools">
                  <Action
                    kind="text"
                    about={nameOf(member)}
                    onPress={() => setAsking({ member, role: member.role === 'owner' ? 'editor' : 'owner' })}
                  >
                    {member.role === 'owner' ? t.people.makeEditor : t.people.makeOwner}
                  </Action>
                  <Button className="i" aria-label={t.people.removeWho(nameOf(member))} onPress={() => setAsking({ member, role: null })}>
                    <Trash2 className="ic" aria-hidden />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {invites.length > 0 && (
        <>
          <h2 className="sub">{t.people.invited}</h2>
          <ul className="sheet who" aria-label={t.people.invited}>
            {invites.toSorted((a, b) => a.email.localeCompare(b.email)).map((one) => (
              <li key={one.code}>
                <div>
                  <h3>{one.email}</h3>
                  <p>{one.expiresAt.getTime() > Date.now() ? t.people.until(dayOf(t, one.expiresAt)) : t.people.expired}</p>
                </div>
                <span>{roleOf(one.role)}</span>
                <span className="tools">
                  {one.expiresAt.getTime() > Date.now() && <CopyLink invite={one} kind="text" />}
                  <Button
                    className="i"
                    aria-label={t.people.withdraw(one.email)}
                    onPress={() => {
                      if (made?.code === one.code) setMade(undefined);
                      withdraw(db, one.code).then(
                        () => tell({ text: t.people.withdrawn(one.email), failed: false }),
                        () => tell({ text: t.people.failed, failed: true }),
                      ).finally(() => message.current?.focus());
                    }}
                  >
                    <Trash2 className="ic" aria-hidden />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {config.visitors && <Visitors waiting={waiting} />}
      <Ask
        title={!asking ? '' : asking.role === null ? t.people.removeAsk(nameOf(asking.member)) : t.people.changeAsk(nameOf(asking.member), asking.role)}
        yes={asking?.role === null ? t.people.remove : asking?.role === 'owner' ? t.people.makeOwner : t.people.makeEditor}
        isOpen={asking !== undefined}
        onYes={() => asking && void change(asking)}
        onClose={() => setAsking(undefined)}
      >
        {!asking ? '' : asking.role === null ? t.people.removeWhat : t.people.can[asking.role]}
      </Ask>
    </>
  );
}

function NewInvite({ team, onMade, onClose }: { team: Member[]; onMade: (invite: Invite) => void; onClose: () => void }) {
  const { db, t } = useSetup();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const member = team.find((one) => one.email === email.trim().toLowerCase());
    if (member) return setProblem(t.people.isMember(nameOf(member)));
    setBusy(true);
    setProblem('');
    try {
      onMade(await invite(db, email, role));
    } catch {
      setProblem(t.people.failed);
      setBusy(false);
    }
  };
  return (
    <form className="fix form" onSubmit={submit}>
      <TextField type="email" name="email" autoComplete="off" value={email} onChange={setEmail} isRequired autoFocus>
        <Label>{t.logIn.email}</Label>
        <Input className="in" />
      </TextField>
      <RadioGroup value={role} onChange={(value) => setRole(value as Role)}>
        <Label>{t.people.may}</Label>
        {(['editor', 'owner'] as const).map((one) => (
          <Radio key={one} value={one} className="pick">
            <span className="round" aria-hidden="true" />
            <span>
              <b>{t.people.role[one]}</b>
              <span className="soft">{t.people.can[one]}</span>
            </span>
          </Radio>
        ))}
      </RadioGroup>
      <p className="err" role="alert">
        {problem}
      </p>
      <div className="acts">
        <Action kind="go" type="submit" isPending={busy}>
          {t.people.make}
        </Action>
        <Action onPress={onClose}>{t.cancel}</Action>
      </div>
    </form>
  );
}

/** The owner sends the link. With the plug-in for emails, the website can also do it. */
function Made({ invite: made }: { invite: Invite }) {
  const { config, db, language, t } = useSetup();
  const { uid, blaze } = useMe();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const canSend = blaze && config.plugins?.email !== undefined;
  const [own, setOwn] = useState(false);
  useEffect(() => (canSend ? watchEmailSettings(db, (found) => setOwn(found.own)) : undefined), [db, canSend]);
  const [state, setState] = useState<'busy' | 'sent' | 'failed'>();
  const send = () => {
    setState('busy');
    sendEmail(db, { kind: 'invite', uid, language, code: made.code }).then((problem) => setState(problem ? 'failed' : 'sent'), () => setState('failed'));
  };
  const link = inviteLink(location.href, made);
  const message = t.people.message(config.site.name, link, dayOf(t, made.expiresAt));
  const subject = t.people.subject(config.site.name);
  return (
    <section className="fix">
      <h2 ref={heading} tabIndex={-1}>
        <CircleCheck className="ic good" aria-hidden />
        {t.people.sendLink(made.email)}
      </h2>
      <p>{t.people.works(dayOf(t, made.expiresAt))}</p>
      <div className="acts">
        {/* On a phone: WhatsApp, a text message, email and so on. */}
        {typeof navigator.share === 'function' && (
          // Fails when someone closes the window of the phone. That is fine.
          <Action kind="go" icon={Share2} onPress={() => void navigator.share({ title: subject, text: message }).catch(() => {})}>
            {t.people.share}
          </Action>
        )}
        {own && (
          <Action kind="go" icon={Send} isPending={state === 'busy'} isDisabled={state === 'sent'} onPress={send}>
            {t.people.send}
          </Action>
        )}
        <a
          className="btn"
          href={`mailto:${encodeURIComponent(made.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`}
        >
          <Mail className="ic" aria-hidden />
          {t.people.email}
        </a>
        <CopyLink invite={made} kind="plain" />
      </div>
      <p role="status">{state === 'sent' ? t.people.sent(made.email) : ''}</p>
      <p className="err" role="alert">{state === 'failed' ? t.people.notSent : ''}</p>
    </section>
  );
}

function CopyLink({ invite: one, kind }: { invite: Invite; kind: 'text' | 'plain' }) {
  const { t } = useSetup();
  const [done, setDone] = useState<boolean>();
  const link = inviteLink(location.href, one);
  const copy = () => navigator.clipboard.writeText(link).then(() => setDone(true), () => setDone(false));
  return (
    <>
      <Action kind={kind} icon={done ? CircleCheck : Copy} about={one.email} onPress={() => void copy()}>
        {done ? t.people.copied : t.people.copy}
      </Action>
      <span className="hide" role="status">
        {done && t.people.copied}
      </span>
      {/* A browser can refuse to copy. Then someone can do it by hand. */}
      {done === false && <input className="in" readOnly value={link} aria-label={t.people.link} onFocus={(event) => event.target.select()} />}
    </>
  );
}
