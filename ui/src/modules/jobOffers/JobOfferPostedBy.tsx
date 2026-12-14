import { IconSitemap } from '@tabler/icons-react';
import { PanelField, PanelFormRow, Select } from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { type JobOffer, type JobOfferAccess, NO_BRANCH } from './useJobOffers.ts';

export const useJobOfferPostedBy = () => {
  const { t } = useTranslation('mto');

  return (offer: JobOffer) => {
    if (offer.companyId)
      return offer.companyName
        ? t('job-posted-by-company-name', 'Member company: {{name}}', { name: offer.companyName })
        : t('job-posted-by-company', 'Member company');

    if (!offer.branchId) return t('job-posted-by-mto', 'MTO');

    return offer.branchName ?? t('branch-association', 'Branch association');
  };
};

export const JobOfferPostedByField = ({
  offer,
  access,
  readOnly,
}: {
  offer?: JobOffer;
  access?: JobOfferAccess;
  readOnly?: boolean;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();
  const postedBy = useJobOfferPostedBy();
  const label = t('job-posted-by', 'Posted by');

  if (readOnly || offer?.companyId || !access?.branches.length)
    return offer ? (
      <PanelField label={label} icon={IconSitemap}>
        {postedBy(offer)}
      </PanelField>
    ) : null;

  const { branches, canManageAll } = access;

  const current =
    offer?.branchId && !branches.some(({ id: branchId }) => branchId === offer.branchId)
      ? [{ id: offer.branchId, name: postedBy(offer) }]
      : [];

  return (
    <PanelFormRow
      label={t('branch-association', 'Branch association')}
      icon={IconSitemap}
      htmlFor={id}
      required={!canManageAll}
    >
      <Select
        name="branchId"
        defaultValue={
          offer?.branchId ??
          (canManageAll ? NO_BRANCH : branches.length === 1 ? branches[0]?.id : '')
        }
        required={!canManageAll}
      >
        <Select.Trigger id={id} variant="bordered">
          <Select.Value placeholder={t('job-choose-branch', 'Choose a branch association')} />
        </Select.Trigger>
        <Select.Content>
          {canManageAll && (
            <Select.Item value={NO_BRANCH}>{t('job-posted-by-mto', 'MTO')}</Select.Item>
          )}
          {[...current, ...branches].map((branch) => (
            <Select.Item key={branch.id} value={branch.id}>
              {branch.name}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
    </PanelFormRow>
  );
};
