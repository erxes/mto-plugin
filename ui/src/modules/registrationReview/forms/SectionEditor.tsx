import { InfoCard, PanelLabel, Sidebar, Tabs, TextOverflowTooltip, Tooltip } from 'erxes-ui';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AnswerSection } from './Fields.tsx';
import { answerText, sectionShown, type Answers, type EditAnswers } from '@mto/api/forms/model.ts';
import type { ControlMedia } from './media.ts';
import type { RegistrationSection } from '@mto/api/forms/sections.ts';

export type RegistrationMode = 'view' | 'answers' | 'profile';

export const canEditSection = (mode: RegistrationMode, section: string) =>
  mode === 'answers' || (mode === 'profile' && section === 'profile');

const useSectionRail = () => {
  const container = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const element = container.current;

    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWide(entry.contentRect.width >= 768);
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return { container, wide };
};

const SectionRail = ({
  sections,
  current,
  errors,
  wide,
}: {
  sections: RegistrationSection[];
  current: string;
  errors: string[];
  wide: boolean;
}) => {
  const { t } = useTranslation('mto');
  const label = t('application.sections', 'Sections');
  const captionId = useId();
  const errorId = useId();
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rail.current
      ?.querySelector(`[data-section="${CSS.escape(current)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: wide ? 'nearest' : 'center' });
  }, [current, wide]);

  return (
    <div
      ref={rail}
      className={
        wide ? 'w-64 shrink-0 overflow-y-auto border-r bg-muted/30 p-4' : 'min-w-0 border-b'
      }
    >
      {wide && (
        <Sidebar.GroupLabel id={captionId} className="mb-2">
          {label}
        </Sidebar.GroupLabel>
      )}
      <span id={errorId} hidden>
        {t('application.section-has-errors', 'Has errors')}
      </span>
      <Tooltip.Provider delay={100}>
        <Tabs.List
          variant={wide ? 'vertical' : 'flush'}
          aria-label={wide ? undefined : label}
          aria-labelledby={wide ? captionId : undefined}
          className={wide ? undefined : 'mx-3 min-w-0 overflow-x-auto'}
        >
          {sections.map(({ key, title }, index) => (
            <SectionTab
              key={key}
              value={key}
              title={title}
              index={index}
              wide={wide}
              errorId={errors.includes(key) ? errorId : undefined}
            />
          ))}
        </Tabs.List>
      </Tooltip.Provider>
    </div>
  );
};

const SectionTab = ({
  value,
  title,
  index,
  wide,
  errorId,
}: {
  value: string;
  title: string;
  index: number;
  wide: boolean;
  errorId?: string;
}) => (
  <Tabs.Trigger
    value={value}
    data-section={value}
    type="button"
    size="sm"
    aria-describedby={errorId}
    className={wide ? 'h-auto min-h-9 items-start' : 'min-h-9 shrink-0'}
  >
    {wide ? (
      <>
        <span
          aria-hidden="true"
          className="mt-1 w-4 shrink-0 text-right text-muted-foreground tabular-nums"
        >
          {index > 0 && `${index}.`}
        </span>
        <PanelLabel className="min-w-0 flex-1 text-left whitespace-normal">{title}</PanelLabel>
      </>
    ) : (
      <TextOverflowTooltip value={title} className="max-w-56" />
    )}
    {errorId && (
      <span
        aria-hidden="true"
        className="size-2 shrink-0 self-center rounded-full bg-destructive"
      />
    )}
  </Tabs.Trigger>
);

export const SectionEditor = ({
  sections,
  current,
  onSection,
  errors,
  children,
}: {
  sections: RegistrationSection[];
  current: string;
  onSection: (section: string) => void;
  errors: string[];
  children: (section: RegistrationSection) => ReactNode;
}) => {
  const { container, wide } = useSectionRail();

  return (
    <div ref={container} className="h-full min-h-0">
      <Tabs
        orientation={wide ? 'vertical' : 'horizontal'}
        value={current}
        onValueChange={onSection}
        className={wide ? 'flex h-full min-h-0' : 'flex h-full min-h-0 min-w-0 flex-col'}
      >
        <SectionRail sections={sections} current={current} errors={errors} wide={wide} />
        {sections.map((section) => (
          <Tabs.Content
            key={section.key}
            value={section.key}
            variant="aside"
            className="@container min-h-0 min-w-0 flex-1 overflow-y-auto"
          >
            {current === section.key && (
              <div className="space-y-4 px-3 py-4 @xl:p-6">
                {section.key !== 'general' && (
                  <h2 className="text-sm font-semibold">{section.title}</h2>
                )}
                {children(section)}
              </div>
            )}
          </Tabs.Content>
        ))}
      </Tabs>
    </div>
  );
};

const ProfileDetails = ({ answers }: { answers: Answers }) => {
  const { t } = useTranslation('mto');

  const bundle =
    answerText(answers.profileBundleTitle).trim() ||
    answerText(answers.profileBundleName).trim() ||
    answerText(answers.profileBundleId).trim();

  const bundleType = answerText(answers.profileBundleType).trim();
  const domain = answerText(answers.profileDomain).trim();

  if (!bundle && !domain) return null;

  return (
    <div className="@lg:col-span-2">
      <InfoCard title={t('application.profile-details', 'Bundle and domain')}>
        <InfoCard.Content>
          <dl className="grid gap-3 @lg:grid-cols-2">
            {bundle && (
              <div className="min-w-0 space-y-1.5">
                <dt className="text-sm font-medium">
                  {t('application.columns.bundle-name', 'Bundle Name')}
                </dt>
                <dd className="wrap-break-word text-sm text-muted-foreground">
                  {bundle}
                  {bundleType && ` (${bundleType})`}
                </dd>
              </div>
            )}
            {domain && (
              <div className="min-w-0 space-y-1.5">
                <dt className="text-sm font-medium">{t('application.profile-domain', 'Domain')}</dt>
                <dd className="wrap-break-word text-sm text-muted-foreground">{domain}</dd>
              </div>
            )}
          </dl>
        </InfoCard.Content>
      </InfoCard>
    </div>
  );
};

export const SectionAnswers = ({
  section,
  answers,
  previous,
  mode,
  validate,
  onChange,
  media,
  branchPicker,
}: {
  section: RegistrationSection;
  answers: Answers;
  previous?: Answers;
  mode: RegistrationMode;
  validate: boolean;
  onChange: EditAnswers;
  media?: ControlMedia;
  branchPicker?: ReactNode;
}) => {
  const editable = canEditSection(mode, section.key);

  return (
    <div className={section.key === 'profile' ? 'grid gap-4 @lg:grid-cols-2' : 'space-y-4'}>
      {section.key === 'profile' && <ProfileDetails answers={answers} />}
      {section.groups.map(
        (group, index) =>
          sectionShown(group, answers) && (
            <div
              key={group.key}
              className={section.key === 'profile' && index >= 2 ? '@lg:col-span-2' : undefined}
            >
              <AnswerSection
                section={group}
                answers={answers}
                previous={previous}
                validate={validate}
                onChange={editable ? onChange : undefined}
                media={media}
                profile={section.key === 'profile'}
                columns={section.key === 'profile' && index >= 2}
              >
                {group.key === 'branchAssociationAnswer' && branchPicker}
              </AnswerSection>
            </div>
          ),
      )}
    </div>
  );
};
