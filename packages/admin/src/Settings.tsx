/** What an owner decides for the whole website. */
import { Bell, CircleCheck, Coins, CreditCard } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Checkbox, Label, Radio, RadioGroup } from 'react-aria-components';
import { checkStorage, saveProject, type Project } from './media.ts';
import { useSetup } from './setup.ts';
import { Explain, Go, Loading, Title } from './ui.tsx';

const LINKS = {
  prices: 'https://firebase.google.com/pricing',
  budget: 'https://firebase.google.com/docs/projects/billing/budget-alerts',
  console: 'https://console.firebase.google.com/',
};

export function Settings({ project }: { project: Project | undefined }) {
  const { db, storage, t: { settings: t } } = useSetup();
  const [state, setState] = useState<'busy' | 'saved' | 'failed' | 'noStorage'>();
  const change = async (next: Project) => {
    setState('busy');
    try {
      // Better to hear it now than when an editor is waiting for a photo.
      if (next.uploads && !(storage && (await checkStorage(storage).then(() => true, () => false)))) {
        return setState('noStorage');
      }
      await saveProject(db, next);
      setState('saved');
    } catch {
      setState('failed');
    }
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
          <p className="err" role="alert">
            {state === 'failed' ? t.failed : state === 'noStorage' ? (storage ? t.noStorage : t.noBucket) : ''}
          </p>
        </div>
      )}
    </>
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
