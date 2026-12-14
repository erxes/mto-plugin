import { Button } from 'erxes-ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
} from '@/contacts/useContacts.ts';
import { ApplicationBranchPicker } from '@/registrationReview/ApplicationPickers.tsx';
import { useRegistrationMedia, type UploadTarget } from './media.ts';
import { useRegistrationDismiss } from './registrationDismiss.tsx';
import {
  answerList,
  formForMembership,
  sectionInvalid,
  type Answers,
  type EditAnswers,
} from '@mto/api/forms/model.ts';
import {
  canEditSection,
  SectionAnswers,
  SectionEditor,
  type RegistrationMode,
} from './SectionEditor.tsx';
import {
  registrationSections,
  updateProfileAnswers,
  type RegistrationSection,
} from '@mto/api/forms/sections.ts';
import { useRegistrationForms } from './useRegistrationForms.ts';

const membershipTypes = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();

const choseBranch = ({ branchAssociationJoin }: Answers, value: 'Yes' | 'No') =>
  branchAssociationJoin === value || answerList(branchAssociationJoin).includes(value);

const useApplicationDraft = (initial: Answers, branches: string[]) => {
  const [baseline, setBaseline] = useState(() => ({ answers: initial, branchIds: branches }));
  const [draft, setDraft] = useState(baseline);

  if (draft === baseline && (baseline.answers !== initial || baseline.branchIds !== branches)) {
    const fresh = { answers: initial, branchIds: branches };

    setBaseline(fresh);
    setDraft(fresh);
  }

  const onAnswers: EditAnswers = (update) => {
    setDraft((previous) => {
      const answers = update(previous.answers);

      return { answers, branchIds: choseBranch(answers, 'No') ? [] : previous.branchIds };
    });
  };

  const onBranches = (branchIds: string[]) => setDraft((current) => ({ ...current, branchIds }));

  return { ...draft, onAnswers, onBranches, dirty: draft !== baseline };
};

const ApplicationSections = ({
  mode,
  answers,
  previous,
  onAnswers,
  media,
  sections,
  section,
  onSection,
  errors,
  joining,
  general,
  membershipType,
  initialBranches,
  branchIds,
  onBranches,
}: {
  mode: RegistrationMode;
  answers: Answers;
  previous?: Answers;
  onAnswers: EditAnswers;
  media: ReturnType<typeof useRegistrationMedia>;
  sections: RegistrationSection[];
  section: string;
  onSection: (value: string) => void;
  errors: string[];
  joining: boolean;
  general?: ReactNode;
  membershipType: RegistrationMembershipTypeId;
  initialBranches: string[];
  branchIds: string[];
  onBranches: (ids: string[]) => void;
}) => (
  <div className="min-h-0 flex-1 overflow-hidden">
    <SectionEditor sections={sections} current={section} onSection={onSection} errors={errors}>
      {(item) => (
        <>
          {item.key === 'general' && general}
          <SectionAnswers
            section={item}
            answers={answers}
            previous={previous}
            mode={mode}
            validate={errors.length > 0}
            onChange={onAnswers}
            media={media}
            branchPicker={
              item.key === 'general' &&
              ((mode === 'answers' && joining) || initialBranches.length > 0) && (
                <ApplicationBranchPicker
                  membershipTypeId={membershipType}
                  initial={initialBranches}
                  value={mode === 'answers' ? branchIds : initialBranches}
                  onChange={mode === 'answers' ? onBranches : undefined}
                />
              )
            }
          />
        </>
      )}
    </SectionEditor>
  </div>
);

type FormProps = {
  membershipTypeId: string;
  initial: Answers;
  initialBranches: string[];
  existing?: boolean;
  id?: string;
  uploadTarget?: UploadTarget;
  section: string;
  onSection: (section: string) => void;
  mode: RegistrationMode;
  onSubmit?: (answers: Answers, branchIds?: string[]) => void;
  onClose: () => void;
  saveLabel?: string;
  error?: Error | null;
  saving?: boolean;
  general?: ReactNode;
  footerStart?: ReactNode;
};

const submitAnswers = (
  props: FormProps,
  answers: Answers,
  sections: RegistrationSection[],
  branchIds: string[],
) => {
  if (props.mode === 'profile') {
    props.onSubmit?.(updateProfileAnswers(props.initial, answers, sections));

    return;
  }

  const selected = choseBranch(answers, 'No') ? [] : branchIds;
  const previous = props.initialBranches;

  const changed =
    selected.length !== previous.length || selected.some((id, index) => previous[index] !== id);

  props.onSubmit?.(answers, changed ? selected : undefined);
};

const invalidSections = (
  sections: RegistrationSection[],
  mode: RegistrationMode,
  answers: Answers,
  previous?: Answers,
) =>
  sections
    .filter(
      ({ key, groups }) => canEditSection(mode, key) && sectionInvalid(groups, answers, previous),
    )
    .map(({ key }) => key);

export const ApplicationForm = (props: FormProps) => {
  const { t, i18n } = useTranslation('mto');
  const { initial, initialBranches, membershipTypeId, section, onSection, mode } = props;
  const draft = useApplicationDraft(initial, initialBranches);
  const [validate, setValidate] = useState(false);
  const media = useRegistrationMedia(props.uploadTarget, props.id);
  const forms = useRegistrationForms();
  const definition = formForMembership(membershipTypeId);
  const membershipType = membershipTypes.find((type) => type === membershipTypeId);

  if (!definition || !membershipType)
    return (
      <p role="alert">{t('application.unknown-form', 'This registration type has no form.')}</p>
    );

  const answers = mode === 'view' ? initial : draft.answers;
  const previous = props.existing ? initial : undefined;

  const sections = registrationSections(
    membershipType,
    definition.sections,
    i18n.language,
    t('application.general', 'General'),
    forms.data?.registrationForms[membershipType],
  );

  const errors = invalidSections(sections, mode, answers, previous);

  const busy = (props.saving ?? false) || media.pending;

  const submit = () => {
    if (busy || mode === 'view') return;

    const [firstError] = errors;

    if (firstError) {
      setValidate(true);
      onSection(firstError);

      return;
    }

    submitAnswers(props, answers, sections, draft.branchIds);
  };

  return (
    <form
      className="@container flex min-h-0 flex-1 flex-col"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ApplicationSections
        mode={mode}
        answers={answers}
        previous={previous}
        onAnswers={draft.onAnswers}
        media={media}
        sections={sections}
        section={section}
        onSection={onSection}
        errors={validate ? errors : []}
        joining={choseBranch(answers, 'Yes')}
        general={props.general}
        membershipType={membershipType}
        initialBranches={initialBranches}
        branchIds={draft.branchIds}
        onBranches={draft.onBranches}
      />
      <ApplicationFooter
        sectioned
        busy={busy}
        saveLabel={mode === 'view' ? undefined : props.saveLabel}
        onClose={props.onClose}
        error={props.error}
        start={props.footerStart}
        dirty={mode !== 'view' && draft.dirty}
        validation={
          validate && errors.length
            ? t('application.missing-answers', 'Check the highlighted answers.')
            : undefined
        }
      />
    </form>
  );
};

export const ApplicationFooter = ({
  busy,
  sectioned,
  saveLabel,
  onClose,
  error,
  start,
  dirty,
  validation,
}: {
  busy: boolean;
  sectioned?: boolean;
  saveLabel?: string;
  onClose: () => void;
  error?: Error | null;
  start?: ReactNode;
  dirty?: boolean;
  validation?: string;
}) => {
  const { t } = useTranslation('mto');
  const { request, dialog } = useRegistrationDismiss(dirty ?? false, busy);

  return (
    <div className="sticky bottom-0 z-10 flex shrink-0 bg-background" data-save-bar>
      {dialog}
      {sectioned && (
        <div aria-hidden="true" className="hidden w-64 shrink-0 border-r bg-muted/30 @3xl:block" />
      )}
      <div className="min-w-0 flex-1 space-y-2 border-t px-3 py-2 @3xl:px-6">
        {(error ?? validation) && (
          <p role="alert" className="text-xs text-destructive">
            {error?.message ?? validation}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {start && <fieldset disabled={busy}>{start}</fieldset>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => request(onClose)}
            >
              {t('application.close', 'Close')}
            </Button>
            {saveLabel && (
              <Button type="submit" size="sm" disabled={busy}>
                {saveLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
