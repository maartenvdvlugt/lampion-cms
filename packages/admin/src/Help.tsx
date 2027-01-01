/** Short answers for someone who doesn't make websites, and who to call. */
import { FilePen, History, Image, Languages, Lock, Mail, MessageSquareReply, Phone, Plus, Send, Smartphone, UserPlus, type LucideIcon } from 'lucide-react';
import { languagesOf, phoneLink } from '@lampion-cms/core';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { Go, More, Title } from './ui.tsx';

interface Topic {
  icon: LucideIcon;
  title: string;
  steps: readonly string[];
  /** The screen where it starts. */
  at?: { href: string; name: string };
}

/** Only what this website has, and what this person can do. */
export function Help({ hasMessages }: { hasMessages: boolean }) {
  const { config, help, t: all } = useSetup();
  const { isOwner } = useMe();
  const t = all.help;
  const [list, type] = Object.entries(config.types).find(([, { amount }]) => amount === 'many') ?? [];
  const pages = { href: to.pages, name: all.menu.pages };
  const topics: (Topic | false | undefined)[] = [
    { icon: FilePen, title: t.change, steps: t.changeSteps, at: pages },
    { icon: Send, title: t.publish, steps: t.publishSteps },
    { icon: History, title: t.back, steps: t.backSteps },
    list !== undefined && type && {
      icon: Plus,
      title: t.list(type.label),
      steps: t.listSteps(`“${type.label}”`, `“${all.lists.add(type.itemLabel)}”`),
      at: { href: to.list(list), name: type.label },
    },
    { icon: Image, title: t.photo, steps: t.photoSteps },
    languagesOf(config).length > 1 && { icon: Languages, title: t.translate, steps: t.translateSteps },
    config.visitors && { icon: Lock, title: t.members, steps: t.membersSteps },
    hasMessages && { icon: MessageSquareReply, title: t.answer, steps: t.answerSteps, at: { href: to.messages, name: all.messages.title } },
    isOwner && { icon: UserPlus, title: t.invite, steps: t.inviteSteps, at: { href: to.people, name: all.people.title } },
    { icon: Smartphone, title: t.phone, steps: t.phoneSteps },
  ];
  return (
    <>
      <div className="head">
        <Title>{t.title}</Title>
      </div>
      <div className="topics">
        {topics.map((topic) => topic && (
          <More key={topic.title} icon={<topic.icon className="ic" aria-hidden />} title={topic.title}>
            <ol>
              {topic.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {topic.at && (
              <Go href={topic.at.href} kind="text">
                {topic.at.name}
              </Go>
            )}
          </More>
        ))}
      </div>
      {help && (
        <section className="maker">
          <h2>{t.madeBy(help.name)}</h2>
          {(help.phone || help.email) && (
            <div className="acts">
              {help.phone && (
                <Go href={phoneLink(help.phone)} icon={Phone}>
                  {help.phone}
                </Go>
              )}
              {help.email && (
                <Go href={`mailto:${help.email}`} icon={Mail}>
                  {help.email}
                </Go>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
