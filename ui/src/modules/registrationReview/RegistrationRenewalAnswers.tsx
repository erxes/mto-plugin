import { useFormat } from 'erxes-ui';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AnswerSection } from './forms/Fields.tsx';
import type { ControlMedia } from './forms/media.ts';
import type { Section } from '@mto/api/forms/model.ts';
import renewal from '@mto/api/forms/renewal.json' with { type: 'json' };
import type { Application } from './types.ts';

const renewalForms: { membershipTypeId: string; sections: Section[] }[] = renewal.forms;

export const RegistrationRenewalAnswers = ({ application }: { application: Application }) => {
  const { t } = useTranslation('mto');
  const { date } = useFormat();

  const media = useMemo<ControlMedia>(
    () => ({ id: application.id, previews: new Map(), pending: false }),
    [application.id],
  );

  const sections = renewalForms.find(
    ({ membershipTypeId }) => membershipTypeId === application.membershipTypeId,
  )?.sections;

  const answers = application.renewalAnswers;

  if (!sections || !answers) return null;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold">
        {t('application.renewal-form', 'Renewal form')}
        {application.renewalSubmittedAt &&
          ` · ${date(application.renewalSubmittedAt, 'yyyy-MM-dd HH:mm')}`}
      </h3>
      {sections.map((section) => (
        <AnswerSection
          key={section.key}
          section={section}
          answers={answers}
          validate={false}
          media={media}
        />
      ))}
    </div>
  );
};
