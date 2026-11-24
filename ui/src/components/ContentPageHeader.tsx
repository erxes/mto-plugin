import { IconPlus, IconSitemap } from '@tabler/icons-react';
import { Button, Kbd, PageHeader, usePageHotkey } from 'erxes-ui';
import type { ComponentProps } from 'react';
import { AppBreadcrumb } from './AppBreadcrumb.tsx';

interface AddAction {
  label: string;
  onClick: () => void;
}

const AddRecordButton = ({ label, onClick }: AddAction) => {
  usePageHotkey('c', onClick);

  return (
    <Button onClick={onClick}>
      <IconPlus />
      {label}
      <Kbd>C</Kbd>
    </Button>
  );
};

export const ContentPageHeader = ({
  items,
  add,
}: {
  items: ComponentProps<typeof AppBreadcrumb>['items'];
  add?: AddAction;
}) => (
  <PageHeader>
    <PageHeader.Start variant="flush">
      <AppBreadcrumb items={[{ label: 'MTO', to: '/mto', icon: IconSitemap }, ...items]} />
    </PageHeader.Start>
    <PageHeader.End>{add && <AddRecordButton {...add} />}</PageHeader.End>
  </PageHeader>
);
