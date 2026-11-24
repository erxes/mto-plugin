import { IconUsers, IconWorld } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { ARRIVAL_TYPE, COUNTRIES_PATH, COUNTRY_TYPE, COUNTS_PATH } from './records.ts';

const countryPanel = () => import('./countryPanel.tsx');
const arrivalPanel = () => import('./arrivalPanel.tsx');

export const touristCountryPanelConfig = {
  contentType: COUNTRY_TYPE,
  title: 'Country',
  icon: IconWorld,
  detailPath: (id) => `${COUNTRIES_PATH}/${encodeURIComponent(id)}`,
  Title: lazy(async () => ({ default: (await countryPanel()).TouristCountryTitle })),
  Detail: lazy(async () => ({ default: (await countryPanel()).TouristCountryDetail })),
  New: lazy(async () => ({ default: (await countryPanel()).TouristCountryNew })),
  activity: 'mto.tourist_country',
} satisfies TPanelRecordType;

export const touristArrivalPanelConfig = {
  contentType: ARRIVAL_TYPE,
  title: 'Tourist count',
  icon: IconUsers,
  detailPath: (id) => `${COUNTS_PATH}/${encodeURIComponent(id)}`,
  Title: lazy(async () => ({ default: (await arrivalPanel()).TouristArrivalTitle })),
  Detail: lazy(async () => ({ default: (await arrivalPanel()).TouristArrivalDetail })),
  New: lazy(async () => ({ default: (await arrivalPanel()).TouristArrivalNew })),
  activity: 'mto.tourist_arrival',
} satisfies TPanelRecordType;
