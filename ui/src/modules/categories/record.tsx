import { IconCategory } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { CATEGORY_TYPE } from './useCategories.ts';

const panel = () => import('./CategoryPanel.tsx');

export { CATEGORY_TYPE };

export const categoryRecord: TPanelRecordType = {
  contentType: CATEGORY_TYPE,
  title: 'Category',
  icon: IconCategory,
  detailPath: (id) => `/mto/categories/${encodeURIComponent(id)}`,
  Title: lazy(async () => ({ default: (await panel()).CategoryTitle })),
  Actions: lazy(async () => ({ default: (await panel()).CategoryActions })),
  Detail: lazy(async () => ({ default: (await panel()).CategoryDetail })),
  New: lazy(async () => ({ default: (await panel()).CategoryNew })),
  activity: 'mto.category',
};
