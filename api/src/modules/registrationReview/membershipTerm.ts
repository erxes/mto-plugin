const offset = 8 * 60 * 60 * 1000;

const localDate = (date: Date) => new Date(date.getTime() + offset);
const endOfYear = (year: number) => new Date(Date.UTC(year + 1, 0, 1) - offset - 1);

export const joiningAmount = (amount: number, yearlyProration: boolean, date: Date) => {
  if (!yearlyProration) return amount;

  const remainingQuarters = 4 - Math.floor(localDate(date).getUTCMonth() / 3);

  return Math.ceil((amount * remainingQuarters) / 4);
};

export const validThroughJoiningYear = (date: Date) => endOfYear(localDate(date).getUTCFullYear());

/** Terms ending by this moment are due for renewal now; December opens next year's renewals. */
export const renewalDueBy = (now: Date) => {
  const localNow = localDate(now);
  const previousYear = localNow.getUTCMonth() === 11 ? 0 : 1;

  return endOfYear(localNow.getUTCFullYear() - previousYear);
};

export const renewalIsDue = (expiresAt: Date, now: Date) => expiresAt <= renewalDueBy(now);

export const validThroughRenewalYear = (previousExpiry: Date, date: Date) =>
  endOfYear(
    Math.max(localDate(previousExpiry).getUTCFullYear() + 1, localDate(date).getUTCFullYear()),
  );
