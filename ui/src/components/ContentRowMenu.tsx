import { DropdownMenu, RecordTable } from 'erxes-ui';
import type { ReactNode } from 'react';

export const ContentRowMenu = ({ label, children }: { label: string; children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenu.Trigger render={<RecordTable.MoreButton aria-label={label} />} />
    <DropdownMenu.Content align="start">{children}</DropdownMenu.Content>
  </DropdownMenu>
);
