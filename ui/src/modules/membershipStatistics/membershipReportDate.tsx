import { IconCalendar } from '@tabler/icons-react';
import {
  Combobox,
  DatePicker,
  Filter,
  Popover,
  toIsoDay,
  useFilterContext,
  useFormat,
} from 'erxes-ui';
import { createParser, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATISTIC_DAY } from './membershipRegistrationsSheet.tsx';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const parseAsDay = createParser({
  parse: (value) => (ISO_DAY.test(value) ? value : null),
  serialize: (value: string) => value,
});

/** The report's first and last day in the address, `yyyy-MM-dd`; none counts the year. */
export const reportDays = { reportFrom: parseAsDay, reportTo: parseAsDay };

const localDay = (day: string) => {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);

  return new Date(year, month - 1, date);
};

const isRange = (value: unknown): value is { from?: Date; to?: Date } =>
  typeof value === 'object' && value !== null && !(value instanceof Date) && !Array.isArray(value);

export const usePeriodField = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });

  return { key: 'reportPeriod', label: t('filters.period', 'Period'), icon: IconCalendar };
};

const PeriodCalendar = ({ onPicked }: { onPicked: () => void }) => {
  const [days, setDays] = useQueryStates(reportDays);
  const [start, setStart] = useState<Date | null>(null);

  return (
    <DatePicker
      inline
      mode="range"
      aria-label={usePeriodField().label}
      value={start ? { from: start } : { from: days.reportFrom, to: days.reportTo }}
      onChange={(selected) => {
        if (!isRange(selected) || !selected.from) return;

        if (!start) {
          setStart(selected.from);

          return;
        }

        void setDays({
          reportFrom: toIsoDay(selected.from),
          reportTo: toIsoDay(selected.to ?? selected.from),
        });
        setStart(null);
        onPicked();
      }}
    />
  );
};

export const PeriodFilterView = () => {
  const { resetFilterState } = useFilterContext();

  return (
    <Filter.View filterKey="reportPeriod">
      <PeriodCalendar onPicked={resetFilterState} />
    </Filter.View>
  );
};

export const PeriodFilterChip = () => {
  const [days, setDays] = useQueryStates(reportDays);
  const [open, setOpen] = useState(false);
  const format = useFormat();
  const field = usePeriodField();
  const { reportFrom, reportTo } = days;

  if (!reportFrom && !reportTo) return null;

  const dayText = (day: string | null) => (day ? format.date(localDay(day), STATISTIC_DAY) : '…');

  return (
    <div className="flex h-7 items-stretch gap-px rounded bg-muted text-sm font-medium shadow-xs">
      <Filter.BarName>
        <IconCalendar />
        {field.label}
      </Filter.BarName>
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger render={<Filter.BarButton />}>
          {`${dayText(reportFrom)} – ${dayText(reportTo)}`}
        </Popover.Trigger>
        <Combobox.Content className="w-auto">
          <PeriodCalendar onPicked={() => setOpen(false)} />
        </Combobox.Content>
      </Popover>
      <Filter.BarClose onClick={() => void setDays({ reportFrom: null, reportTo: null })} />
    </div>
  );
};

/** The first and last day the report counts, as it takes them. */
export const reportPeriodOf = (days: { reportFrom: string | null; reportTo: string | null }) => ({
  from: days.reportFrom ?? undefined,
  to: days.reportTo ?? undefined,
});
