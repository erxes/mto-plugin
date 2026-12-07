import {
  IconCalendar,
  IconFileText,
  IconLink,
  IconPhoto,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { Button, Input, PanelFormRow, PanelSection, useItemKeys } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  documentGroups,
  type DocumentGroup,
  socialSites,
  type SocialSite,
  type WebsiteDocument,
  type WebsiteProfile,
} from './branchWebsiteProfile.ts';

export const socialLabels = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  twitter: 'X (Twitter)',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
} satisfies Record<SocialSite, string>;

const DocumentRows = ({
  group,
  label,
  documents,
}: {
  group: DocumentGroup;
  label: string;
  documents?: WebsiteDocument[] | null;
}) => {
  const { t } = useTranslation('mto');
  const [items, setItems] = useState(() => documents ?? []);
  const keys = useItemKeys(items.length);
  const name = `profile.${group}`;

  const add = () => {
    keys.added();
    setItems((current) => [...current, { title: '', file: '' }]);
  };

  const remove = (index: number) => {
    keys.removed(index);
    setItems((current) => current.filter((_, position) => position !== index));
  };

  return (
    <PanelFormRow label={label} icon={IconFileText}>
      <div className="space-y-2">
        <input name={name} type="hidden" />
        {items.map((item, index) => (
          <div key={keys.keyAt(index)} className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-2">
              <Input
                name={`${name}.title`}
                defaultValue={item.title}
                aria-label={t('branch-document-title', 'Document title')}
                placeholder={t('branch-document-title', 'Document title')}
                maxLength={500}
                variant="bordered"
                required
              />
              <Input
                name={`${name}.file`}
                defaultValue={item.file}
                type="url"
                aria-label={t('branch-document-url', 'Document URL')}
                placeholder={t('branch-document-url', 'Document URL')}
                maxLength={4096}
                variant="bordered"
                required
              />
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t('branch-remove-document', 'Remove document')}
              onClick={() => remove(index)}
            >
              <IconTrash />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={items.length >= 100}
          onClick={add}
        >
          <IconPlus />
          {t('branch-add-document', 'Add document')}
        </Button>
      </div>
    </PanelFormRow>
  );
};

export const BranchWebsiteFields = ({ profile }: { profile?: WebsiteProfile | null }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  const media = [
    { name: 'logo', label: t('branch-logo-url', 'Logo URL') },
    { name: 'cover', label: t('branch-cover-url', 'Cover image URL') },
  ] as const;

  const labels = {
    introductions: t('branch-introductions', 'Introductions'),
    reports: t('branch-reports', 'Reports'),
    plans: t('branch-plans', 'Plans'),
    awards: t('branch-awards', 'Awards'),
    exhibitions: t('branch-exhibitions', 'Exhibitions'),
  } satisfies Record<DocumentGroup, string>;

  return (
    <PanelSection title={t('branch-website-profile', 'Website profile')}>
      {media.map(({ name, label }) => (
        <PanelFormRow key={name} label={label} icon={IconPhoto} htmlFor={`${id}-${name}`}>
          <Input
            id={`${id}-${name}`}
            name={`profile.${name}`}
            type="url"
            variant="bordered"
            maxLength={4096}
            defaultValue={profile?.[name] ?? ''}
          />
        </PanelFormRow>
      ))}
      <PanelFormRow
        label={t('branch-founded-date', 'Date founded')}
        icon={IconCalendar}
        htmlFor={`${id}-founded`}
      >
        <Input
          id={`${id}-founded`}
          name="profile.foundDate"
          type="date"
          variant="bordered"
          defaultValue={profile?.foundDate?.slice(0, 10)}
        />
      </PanelFormRow>
      {socialSites.map((site) => (
        <PanelFormRow
          key={site}
          label={socialLabels[site]}
          icon={IconLink}
          htmlFor={`${id}-${site}`}
        >
          <Input
            id={`${id}-${site}`}
            name={`profile.${site}`}
            type="url"
            variant="bordered"
            maxLength={4096}
            defaultValue={profile?.socialLinks?.[site] ?? ''}
          />
        </PanelFormRow>
      ))}
      {documentGroups.map((group) => (
        <DocumentRows
          key={group}
          group={group}
          label={labels[group]}
          documents={profile?.[group]}
        />
      ))}
    </PanelSection>
  );
};
