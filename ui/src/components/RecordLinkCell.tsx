import { RecordTableInlineCell, useOpenRecord } from 'erxes-ui';
import type { ReactNode } from 'react';

export const RecordLinkCell = ({
  contentType,
  id,
  children,
}: {
  contentType: string;
  id: string;
  children: ReactNode;
}) => {
  const { open } = useOpenRecord();
  const openRecord = () => open({ contentType, contentId: id });

  return (
    <RecordTableInlineCell>
      <RecordTableInlineCell.Anchor>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left"
          onClick={openRecord}
        >
          {children}
        </button>
      </RecordTableInlineCell.Anchor>
    </RecordTableInlineCell>
  );
};
