/** Who can see a page or item on the website. Only on a website where visitors can log in. */
import { Globe, Lock, TriangleAlert } from 'lucide-react';
import { Radio, RadioGroup } from 'react-aria-components';
import { useSetup } from './setup.ts';

interface AudiencesProps {
  id: string;
  labelledBy: string;
  describedBy: string;
  value: string;
  onChange: (value: string) => void;
}
export function Audiences({ id, labelledBy, describedBy, value, onChange }: AudiencesProps) {
  const { t } = useSetup();
  return (
    <RadioGroup id={id} className="picks" aria-labelledby={labelledBy} aria-describedby={describedBy} value={value} onChange={onChange}>
      {(['public', 'members'] as const).map((one) => {
        const Icon = one === 'public' ? Globe : Lock;
        return (
          <Radio key={one} value={one} className="pick">
            <span className="round" aria-hidden="true" />
            <Icon className="ic" aria-hidden />
            {t.edit.audiences[one]}
          </Radio>
        );
      })}
    </RadioGroup>
  );
}

/** A file stays open for everyone when its page becomes members-only. */
export function OpenFiles() {
  const { t } = useSetup();
  return (
    <p className="fix">
      <TriangleAlert className="ic" aria-hidden />
      {t.edit.openFiles}
    </p>
  );
}
