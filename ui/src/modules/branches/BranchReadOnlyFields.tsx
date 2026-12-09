import {
  IconCalendar,
  IconCategory,
  IconFileText,
  IconId,
  IconLetterCase,
  IconLink,
  IconPhoto,
  IconShieldCheck,
} from '@tabler/icons-react';
import { PanelField, PanelSection, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { branchMembershipTypes } from './BranchAccessFields.tsx';
import { socialLabels } from './BranchWebsiteFields.tsx';
import { type DocumentGroup, documentGroups, socialSites } from './branchWebsiteProfile.ts';
import { type Branch, useBranchLabels } from './useBranches.ts';

const Url = ({ href, children }: { href?: string | null; children?: string }) =>
  href ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="truncate text-primary-text hover:underline"
    >
      {children ?? href}
    </a>
  ) : null;

/** The branch's name, category and rights, for those who may only read it. */
export const BranchKindView = ({ branch }: { branch: Branch }) => {
  const { t } = useTranslation('mto');
  const labels = useBranchLabels();

  return (
    <>
      <PanelField label={t('name', 'Name')} icon={IconLetterCase}>
        {branch.name}
      </PanelField>
      <PanelField label={t('category', 'Category')} icon={IconCategory}>
        {labels.category[branch.category]}
      </PanelField>
      <PanelField label={t('rights', 'Rights')} icon={IconShieldCheck}>
        {labels.rights[branch.rights]}
      </PanelField>
    </>
  );
};

/** Which membership types may join the branch, for those who may only read it. */
export const BranchEligibilityField = ({ branch }: { branch: Branch }) => {
  const { t } = useTranslation('mto');
  const typeLabels = useRegistrationTypeLabels();
  const eligible = branchMembershipTypes(branch.allowedMembershipTypeIds);

  return (
    <PanelField
      label={t('branch-eligible-membership-types', 'Eligible membership types')}
      icon={IconId}
    >
      {eligible
        ? eligible.map((type) => typeLabels[type]).join(', ') ||
          t('no-membership-types', 'No membership types')
        : t('all-membership-types', 'All membership types')}
    </PanelField>
  );
};

/** The branch's website profile, for those who may only read it: the branch managers. */
const BranchWebsiteProfileView = ({ branch }: { branch: Branch }) => {
  const { t } = useTranslation('mto');
  const format = useFormat();
  const profile = branch.websiteProfile;

  const documentLabels = {
    introductions: t('branch-introductions', 'Introductions'),
    reports: t('branch-reports', 'Reports'),
    plans: t('branch-plans', 'Plans'),
    awards: t('branch-awards', 'Awards'),
    exhibitions: t('branch-exhibitions', 'Exhibitions'),
  } satisfies Record<DocumentGroup, string>;

  return (
    <PanelSection title={t('branch-website-profile', 'Website profile')}>
      <PanelField label={t('branch-logo-url', 'Logo URL')} icon={IconPhoto}>
        <Url href={profile?.logo} />
      </PanelField>
      <PanelField label={t('branch-cover-url', 'Cover image URL')} icon={IconPhoto}>
        <Url href={profile?.cover} />
      </PanelField>
      <PanelField label={t('branch-founded-date', 'Date founded')} icon={IconCalendar}>
        {profile?.foundDate ? format.date(new Date(profile.foundDate)) : null}
      </PanelField>
      {socialSites.map((site) => (
        <PanelField key={site} label={socialLabels[site]} icon={IconLink}>
          <Url href={profile?.socialLinks?.[site]} />
        </PanelField>
      ))}
      {documentGroups.map((group) => (
        <PanelField key={group} label={documentLabels[group]} icon={IconFileText}>
          {profile?.[group]?.length ? (
            <span className="flex min-w-0 flex-col">
              {profile[group].map((document) => (
                <Url key={`${document.title}:${document.file}`} href={document.file}>
                  {document.title}
                </Url>
              ))}
            </span>
          ) : null}
        </PanelField>
      ))}
    </PanelSection>
  );
};

/** A branch's panel for those who may only read it: the branch managers. */
export const BranchReadOnly = ({ branch, contacts }: { branch: Branch; contacts: ReactNode }) => {
  const { t } = useTranslation('mto');

  return (
    <>
      <PanelSection title={t('branch', 'Branch')}>
        <BranchKindView branch={branch} />
        {contacts}
        <BranchEligibilityField branch={branch} />
      </PanelSection>
      <BranchWebsiteProfileView branch={branch} />
    </>
  );
};
