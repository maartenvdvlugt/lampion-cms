/** What an owner decides for the whole website. */
import { Bell, CircleCheck, Coins, CreditCard } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Checkbox, Label, Radio, RadioGroup } from 'react-aria-components';
import { KEEP, keepsShorter, saveFormSettings, type FormSettings } from './messages.ts';
import { checkStorage, saveProject, type Project } from './media.ts';
import { saveEmailSettings } from './emails.ts';
import { Emails, Rebuild } from './Plugins.tsx';
import { useSetup } from './setup.ts';
import { Ask, Explain, Go, Loading, Title } from './ui.tsx';
import { saveSignUp, SIGN_UPS, watchSignUp, type SignUp } from './visitors.ts';

const LINKS = {
  prices: 'https://firebase.google.com/pricing',
  budget: 'https://firebase.google.com/docs/projects/billing/budget-alerts',
  console: 'https://console.firebase.google.com/',
};

export function Settings({ project, forms }: { project: Project | undefined; forms: FormSettings | undefined }) {
  const { config, db, storage, t: { settings: t } } = useSetup();
  const [state, setState] = useState<'busy' | 'saved' | 'failed' | 'noStorage'>();
  const changeSignUp = (next: SignUp) => {
    setState('busy');
    saveSignUp(db, next).then(() => setState('saved'), () => setState('failed'));
  };
  const change = async (next: Project) => {
    setState('busy');
    try {
      // Better to hear it now than when an editor is waiting for a photo.
      if (next.uploads && !(storage && (await checkStorage(storage).then(() => true, () => false)))) {
        return setState('noStorage');
      }
      // Without server functions nobody would get our own emails. So first back to Firebase's.
      if (next.plan === 'spark' && config.plugins?.email) await saveEmailSettings(db, { own: false });
      await saveProject(db, next);
      setState('saved');
    } catch {
      setState('failed');
    }
  };
  const [shorter, setShorter] = useState<FormSettings>();
  const changeForms = (next: FormSettings) => {
    setShorter(undefined);
    setState('busy');
    saveFormSettings(db, next).then(() => setState('saved'), () => setState('failed'));
  };
  return (
    <>
      <div className="head">
        <Title>{t.title}</Title>
        <p role="status" className="soft">
          {state === 'busy' ? t.saving : state === 'saved' ? (
            <>
              <CircleCheck className="ic good" aria-hidden /> {t.saved}
            </>
          ) : ''}
        </p>
      </div>
      {!project ? (
        <Loading />
      ) : (
        <div className="set">
          {forms && Object.keys(config.forms ?? {}).length > 0 && (
            <section>
              <h2>{t.forms}</h2>
              <Checkbox className="open" isSelected={forms.open} isDisabled={state === 'busy'} onChange={(open) => changeForms({ ...forms, open })}>
                <span className="box" aria-hidden="true" />
                {t.formsOpen}
              </Checkbox>
              <div className="lab">
                <label htmlFor="keep">{t.keep}</label>
                <Explain about={t.keep}>{t.keepWhy}</Explain>
                <select
                  id="keep"
                  value={String(forms.keepDays)}
                  disabled={state === 'busy'}
                  onChange={(event) => {
                    const next = { ...forms, keepDays: KEEP.find((days) => String(days) === event.target.value) ?? null };
                    if (keepsShorter(forms.keepDays, next.keepDays)) setShorter(next);
                    else changeForms(next);
                  }}
                >
                  {KEEP.map((days) => (
                    <option key={days} value={String(days)}>
                      {days === null ? t.always : t.days(days)}
                    </option>
                  ))}
                </select>
              </div>
              <Ask
                title={t.shorterAsk}
                yes={t.shorterYes}
                isOpen={shorter !== undefined}
                onYes={() => shorter && changeForms(shorter)}
                onClose={() => setShorter(undefined)}
              >
                {shorter?.keepDays ? t.shorterWhat(shorter.keepDays) : ''}
              </Ask>
            </section>
          )}
          <section>
            <RadioGroup value={project.plan} isDisabled={state === 'busy'} onChange={(plan) => void change(plan === 'blaze' ? { plan, uploads: false } : { plan: 'spark', uploads: false })}>
              <div className="lab">
                <Label>{t.plan}</Label>
                <Explain about={t.plan}>{t.planWhy}</Explain>
              </div>
              {(['spark', 'blaze'] as const).map((plan) => (
                <Radio key={plan} value={plan} className="pick">
                  <span className="round" aria-hidden="true" />
                  <span>
                    <b>{t.plans[plan].name}</b>
                    <span className="soft">{t.plans[plan].about}</span>
                  </span>
                </Radio>
              ))}
            </RadioGroup>
          </section>
          {project.plan === 'blaze' && (
            <section>
              <h2>{t.extras}</h2>
              <Checkbox className="open" isSelected={project.uploads} isDisabled={state === 'busy'} onChange={(uploads) => void change({ plan: 'blaze', uploads })}>
                <span className="box" aria-hidden="true" />
                {t.uploads}
              </Checkbox>
              <p className="soft">{t.uploadsCost}</p>
              <More icon={<Coins className="ic" aria-hidden />} title={t.costs}>
                <p>{t.costsWhat}</p>
                <p>{t.costsFree}</p>
                <Go href={LINKS.prices} kind="text" outside>
                  {t.prices}
                </Go>
              </More>
              <More icon={<Bell className="ic" aria-hidden />} title={t.budget}>
                <ol>
                  {t.budgetSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p>
                  <b>{t.noCap}</b>
                </p>
                <Go href={LINKS.console} kind="text" outside>
                  {t.console}
                </Go>{' '}
                <Go href={LINKS.budget} kind="text" outside>
                  {t.googleHelp}
                </Go>
              </More>
            </section>
          )}
          {project.plan === 'spark' && (
            <section>
              <More icon={<CreditCard className="ic" aria-hidden />} title={t.toBlaze}>
                <ol>
                  {t.toBlazeSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <Go href={LINKS.console} kind="text" outside>
                  {t.console}
                </Go>
              </More>
            </section>
          )}
          {config.visitors && <WhoCanJoin isDisabled={state === 'busy'} onChange={changeSignUp} />}
          {project.plan === 'blaze' && <Emails />}
          {project.plan === 'blaze' && <Rebuild />}
          <p className="err" role="alert">
            {state === 'failed' ? t.failed : state === 'noStorage' ? (storage ? t.noStorage : t.noBucket) : ''}
          </p>
        </div>
      )}
    </>
  );
}

function WhoCanJoin({ isDisabled, onChange }: { isDisabled: boolean; onChange: (signUp: SignUp) => void }) {
  const { db, t: { settings: t } } = useSetup();
  const [signUp, setSignUp] = useState<SignUp>();
  useEffect(() => watchSignUp(db, setSignUp), [db]);
  if (!signUp) return null;
  return (
    <section>
      <RadioGroup value={signUp} isDisabled={isDisabled} onChange={(next) => onChange(next as SignUp)}>
        <div className="lab">
          <Label>{t.signUp}</Label>
          <Explain about={t.signUp}>{t.signUpWhy}</Explain>
        </div>
        {SIGN_UPS.map((one) => (
          <Radio key={one} value={one} className="pick">
            <span className="round" aria-hidden="true" />
            <span>
              <b>{t.signUps[one].name}</b>
              <span className="soft">{t.signUps[one].about}</span>
            </span>
          </Radio>
        ))}
      </RadioGroup>
    </section>
  );
}

const More = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <details className="more">
    <summary>
      {icon}
      {title}
    </summary>
    <div>{children}</div>
  </details>
);
