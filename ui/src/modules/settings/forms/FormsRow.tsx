import { cn, RecordTable } from 'erxes-ui';
import { useSetAtom } from 'jotai';
import type { ComponentProps } from 'react';
import { activeFormFieldState } from './states.ts';

const isEditable = (original: unknown) =>
  typeof original === 'object' &&
  original !== null &&
  'editable' in original &&
  original.editable === true;

export const FormsRow = ({
  className,
  original,
  rowId,
  ...props
}: ComponentProps<typeof RecordTable.Row>) => {
  const setActive = useSetAtom(activeFormFieldState);
  const editable = isEditable(original);

  return (
    <RecordTable.Row
      {...props}
      original={original}
      rowId={rowId}
      className={cn(editable && 'cursor-pointer', className)}
      onClick={() => {
        if (editable && rowId) setActive(rowId);
      }}
    />
  );
};
