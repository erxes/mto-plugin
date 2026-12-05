import { IconDownload } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Button, toast, useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import {
  contactProcedures,
  type ContactType,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';
import type { useRegistrationQueueFilters } from './queueLinks.ts';
import { usePaymentStatusLabels, useStaffStatusLabels, useStatusLabels } from './types.ts';

export type CsvValue = string | number | Date | null;

const localDateTime = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');

const csvField = (value: CsvValue) => {
  const text = value instanceof Date ? localDateTime(value) : String(value ?? '');
  const safe = /^\s*[=+\-@]/.test(text) ? "'" + text : text;

  return '"' + safe.replaceAll('"', '""') + '"';
};

const download = (filename: string, rows: CsvValue[][]) => {
  const content = rows.map((row) => row.map(csvField).join(',')).join('\r\n');

  const url = URL.createObjectURL(
    new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }),
  );

  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const collectRows = async <T,>(
  fetchPage: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor: string | null }>,
  toRow: (item: T) => CsvValue[] | null,
) => {
  const rows: CsvValue[][] = [];
  let cursor: string | undefined;

  do {
    const page = await fetchPage(cursor);

    for (const item of page.items) {
      const row = toRow(item);

      if (row) rows.push(row);
    }

    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  return rows;
};

export const CsvExportButton = ({
  filename,
  label,
  headings,
  loadRows,
}: {
  filename?: string;
  label: string;
  headings: string[];
  loadRows: () => Promise<CsvValue[][]>;
}) => {
  const { t } = useTranslation('mto');

  const exportRecords = useMutation({
    mutationFn: async () =>
      download(filename ?? `registrations-${new Date().toISOString().slice(0, 10)}.csv`, [
        headings,
        ...(await loadRows()),
      ]),
    onError: (error) =>
      toast({
        title: t('application.export-failed', 'Export failed'),
        description: error.message,
        variant: 'destructive',
      }),
  });

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={exportRecords.isPending}
      onClick={() => exportRecords.mutate()}
    >
      <IconDownload />
      {label}
    </Button>
  );
};

export const RegistrationExport = ({
  archived,
  filters,
}: {
  archived: boolean;
  filters: ReturnType<typeof useRegistrationQueueFilters>;
}) => {
  const { t } = useTranslation('mto');
  const labels = new Map(Object.entries(useRegistrationTypeLabels()));
  const statuses = useStatusLabels();
  const staffStatuses = useStaffStatusLabels();
  const payments = usePaymentStatusLabels();

  return (
    <CsvExportButton
      label={t('application.download-csv', 'Download CSV')}
      headings={[
        t('name', 'Name'),
        t('registration-type', 'Registration type'),
        t('status', 'Status'),
        t('application.payment-status', 'Payment status'),
        t('application.valid-through', 'Valid through'),
        t('created-at', 'Created at'),
        t('application.paid-at', 'Paid on'),
        t('application.profile-bundle', 'Bundle'),
        t('application.profile-domain', 'Domain'),
        t('application.registration-number', 'Registration number'),
        t('email', 'Email'),
        t('phone', 'Phone'),
        t('application.joining-fee', 'Joining fee'),
      ]}
      loadRows={() =>
        collectRows(
          (cursor) => orpc.registrations.list.call({ cursor, archived, limit: 100, ...filters }),
          (record) => [
            record.displayName,
            labels.get(record.membershipTypeId) ?? record.membershipTypeId,
            record.staffStatus ? staffStatuses[record.staffStatus] : statuses[record.status],
            payments[record.paymentStatus],
            record.membershipValidUntil,
            record.createdAt,
            record.paidAt,
            record.profileBundleTitle,
            record.profileDomain,
            record.registrationNumber,
            record.email,
            record.phone,
            record.joiningFee,
          ],
        )
      }
    />
  );
};

export const ContactRegistrationExport = ({
  contactType,
  membershipTypeId,
}: {
  contactType: ContactType;
  membershipTypeId?: RegistrationMembershipTypeId;
}) => {
  const { t } = useTranslation('mto');
  const filters = useListFilterParams();
  const list = contactProcedures(contactType).list;
  const labels = useRegistrationTypeLabels();
  const statuses = useStatusLabels();
  const staffStatuses = useStaffStatusLabels();
  const payments = usePaymentStatusLabels();

  return (
    <CsvExportButton
      filename={`mto-${membershipTypeId ?? contactType}-registrations.csv`}
      label={t('application.export', 'Export CSV')}
      headings={[
        t('name', 'Name'),
        t('registration-type', 'Registration type'),
        t('application.registration-status', 'Registration status'),
        t('application.payment-status', 'Payment status'),
        t('application.valid-through', 'Valid through'),
        t('application.profile-bundle', 'Bundle'),
        t('application.profile-domain', 'Domain'),
        t('email', 'Email'),
        t('phone', 'Phone'),
        t('branch', 'Branch'),
        t('added', 'Added'),
      ]}
      loadRows={() =>
        collectRows(
          (cursor) => list.call({ cursor, membershipTypeId, limit: 100, ...filters }),
          (contact) => {
            if (!contact.applicationId) return null;

            return [
              contact.applicationDisplayName ?? contact.name,
              labels[contact.membershipTypeId],
              contact.applicationStaffStatus
                ? staffStatuses[contact.applicationStaffStatus]
                : contact.applicationStatus && statuses[contact.applicationStatus],
              contact.paymentStatus && payments[contact.paymentStatus],
              contact.membershipValidUntil,
              contact.profileBundleTitle,
              contact.profileDomain,
              contact.applicationEmail ?? contact.email,
              contact.applicationPhone ?? contact.phone,
              contact.branchName,
              contact.createdAt,
            ];
          },
        )
      }
    />
  );
};
