import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, InfoCard, useItemKeys } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AnswerField } from './AnswerField.tsx';
import {
  answerRecord,
  answerRows,
  previousRow,
  type Answers,
  type EditAnswers,
  type Field,
  type Section,
} from '@mto/api/forms/model.ts';
import type { ControlMedia } from './media.ts';

const twoColumnGrid = 'grid gap-x-4 gap-y-5 @lg:grid-cols-2';

const fullWidthKinds = new Set([
  'textarea',
  'file',
  'file_list',
  'multiselect',
  'checkbox_group',
  'boolean',
]);

const isWideField = (field: Field) =>
  fullWidthKinds.has(field.kind) || field.label.length > 48 || field.key === 'profileCertificateNo';

type SectionProps = {
  section: Section;
  answers: Answers;
  previous?: Answers;
  validate: boolean;
  onChange?: EditAnswers;
  media?: ControlMedia;
  profile?: boolean;
  columns?: boolean;
  children?: ReactNode;
};

const RepeatedSection = ({
  section,
  answers,
  previous,
  validate,
  onChange,
  media,
}: SectionProps) => {
  const { t } = useTranslation('mto');
  const rows = answerRows(answers[section.key]);
  const previousRows = answerRows(previous?.[section.key]);
  const keys = useItemKeys(rows.length);

  const save = (update: (items: unknown[]) => unknown[]) =>
    onChange?.((current) => ({
      ...current,
      [section.key]: update(answerRows(current[section.key])),
    }));

  return (
    <>
      {rows.map((row, index) => (
        <div key={keys.keyAt(index)} className="space-y-3 border-b pb-3">
          <div className={twoColumnGrid}>
            {section.fields.map((field) => (
              <AnswerField
                key={field.key}
                field={field}
                wide={isWideField(field)}
                answers={answerRecord(row)}
                previous={previousRow(previousRows, index)}
                validate={validate}
                media={media}
                onChange={
                  onChange
                    ? (next) =>
                        save((items) =>
                          items.map((item, at) => (at === index ? next(answerRecord(item)) : item)),
                        )
                    : undefined
                }
              />
            ))}
          </div>
          {onChange && (
            <Button
              type="button"
              disabled={media?.pending}
              variant="ghost"
              size="sm"
              onClick={() => {
                keys.removed(index);
                save((items) => items.filter((_, at) => at !== index));
              }}
            >
              <IconTrash />
              {t('application.remove-entry', 'Remove entry')}
            </Button>
          )}
        </div>
      ))}
      {onChange && (
        <Button
          type="button"
          disabled={media?.pending}
          variant="outline"
          size="sm"
          onClick={() => {
            keys.added();
            save((items) => [...items, {}]);
          }}
        >
          <IconPlus />
          {t('application.add-entry', 'Add entry')}
        </Button>
      )}
    </>
  );
};

export const AnswerSection = ({
  section,
  answers,
  previous,
  validate,
  onChange,
  media,
  profile,
  columns,
  children,
}: SectionProps) => (
  <InfoCard title={section.title} className="h-full min-w-0">
    <InfoCard.Content className="min-w-0">
      {section.repeat ? (
        <RepeatedSection
          section={section}
          answers={answers}
          previous={previous}
          validate={validate}
          media={media}
          onChange={onChange}
        />
      ) : (
        <div className={!profile || columns ? twoColumnGrid : 'space-y-3'}>
          {section.fields.map((field) => (
            <AnswerField
              key={field.key}
              field={field}
              answers={answers}
              previous={previous}
              validate={validate}
              media={media}
              onChange={onChange}
              wide={isWideField(field)}
              subduedLabel={profile && section.key !== 'website'}
            />
          ))}
        </div>
      )}
      {children}
    </InfoCard.Content>
  </InfoCard>
);
