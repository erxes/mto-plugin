import { Badge, RecordTableInlineCell, useFormat } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApplicationRow } from './types.ts';

const mongoliaOffsetMs = 8 * 60 * 60 * 1000;

export const RegistrationValidUntilCell = ({
  value,
}: {
  value: ApplicationRow['membershipValidUntil'];
}) => {
  const { t } = useTranslation('mto');
  const [now] = useState(Date.now);

  return (
    <RecordTableInlineCell>
      {value && (
        <div className="flex items-center gap-2">
          <time dateTime={value.toISOString()}>
            {new Date(value.getTime() + mongoliaOffsetMs).toISOString().slice(0, 10)}
          </time>
          {value.getTime() < now && (
            <Badge variant="warning">{t('application.expired', 'Expired')}</Badge>
          )}
        </div>
      )}
    </RecordTableInlineCell>
  );
};

export const RegistrationDateCell = ({ value }: { value: Date | null }) => {
  const { dateTime, relative } = useFormat();

  return (
    <RecordTableInlineCell variant="muted">
      {value && (
        <time dateTime={value.toISOString()} title={dateTime(value)}>
          {relative(value)}
        </time>
      )}
    </RecordTableInlineCell>
  );
};
