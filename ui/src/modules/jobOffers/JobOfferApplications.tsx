import { IconFile, IconInbox, IconMail, IconMessage, IconPhone } from '@tabler/icons-react';
import {
  Button,
  Empty,
  PanelField,
  PanelSection,
  Spinner,
  toast,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { useJobOfferApplications } from './useJobOffers.ts';

const ApplicationFiles = ({
  id,
  applicationId,
  fileIds,
}: {
  id: string;
  applicationId: string;
  fileIds: string[];
}) => {
  const { t } = useTranslation('mto');

  const open = async (fileId: string) => {
    const tab = window.open('', '_blank');

    try {
      const { url } = await orpc.jobOffers.applicationAttachment.call({
        id,
        applicationId,
        fileId,
      });

      if (!tab) return void window.open(url, '_blank', 'noopener,noreferrer');

      tab.opener = null;
      tab.location.href = url;
    } catch (error) {
      tab?.close();
      toast({
        title: t('job-application-file-failed', 'Could not open the file'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="flex flex-wrap gap-1">
      {fileIds.map((fileId, index) => (
        <Button
          key={fileId}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void open(fileId)}
        >
          <IconFile />
          {t('job-application-file', 'File {{number}}', { number: index + 1 })}
        </Button>
      ))}
    </div>
  );
};

export const JobOfferApplications = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const { date } = useFormat();
  const applications = useJobOfferApplications(contentId);

  if (applications.isPending) return <Spinner area="lg" />;

  if (applications.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {applications.error.message}
      </p>
    );

  if (!applications.data.length)
    return (
      <Empty>
        <Empty.Header>
          <Empty.Media variant="icon">
            <IconInbox />
          </Empty.Media>
          <Empty.Title>{t('job-no-applications', 'No applications yet')}</Empty.Title>
        </Empty.Header>
      </Empty>
    );

  return (
    <>
      <p className="px-3 pt-3 text-xs text-muted-foreground">
        {t('job-applications-received', 'Applications received: {{count}}', {
          count: applications.data.length,
        })}
      </p>
      {applications.data.map((application) => (
        <PanelSection
          key={application.id}
          title={`${application.name} · ${date(application.createdAt)}`}
        >
          <PanelField label={t('email', 'Email')} icon={IconMail}>
            {application.email && <a href={`mailto:${application.email}`}>{application.email}</a>}
          </PanelField>
          <PanelField label={t('phone', 'Phone')} icon={IconPhone}>
            {application.phone && <a href={`tel:${application.phone}`}>{application.phone}</a>}
          </PanelField>
          <PanelField label={t('job-application-message', 'Message')} icon={IconMessage}>
            {application.message && (
              <span className="whitespace-pre-wrap">{application.message}</span>
            )}
          </PanelField>
          {application.fileIds.length > 0 && (
            <PanelField label={t('job-application-files', 'Files')} icon={IconFile}>
              <ApplicationFiles
                id={contentId}
                applicationId={application.id}
                fileIds={application.fileIds}
              />
            </PanelField>
          )}
        </PanelSection>
      ))}
    </>
  );
};
