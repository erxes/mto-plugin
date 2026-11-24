const offset = 8 * 60 * 60 * 1000;

const localDate = (date: Date) => new Date(date.getTime() + offset);
const endOfYear = (year: number) => new Date(Date.UTC(year + 1, 0, 1) - offset - 1);

export const joiningAmount = (amount: number, yearlyProration: boolean, date: Date) => {
  if (!yearlyProration) return amount;

  const remainingQuarters = 4 - Math.floor(localDate(date).getUTCMonth() / 3);

  return Math.ceil((amount * remainingQuarters) / 4);
};

export const validThroughJoiningYear = (date: Date) => endOfYear(localDate(date).getUTCFullYear());

export const renewalIsDue = (expiresAt: Date, now: Date) => {
  const localNow = localDate(now);
  const previousYear = localNow.getUTCMonth() === 11 ? 0 : 1;

  return expiresAt <= endOfYear(localNow.getUTCFullYear() - previousYear);
};

export const validThroughRenewalYear = (previousExpiry: Date, date: Date) =>
  endOfYear(
    Math.max(localDate(previousExpiry).getUTCFullYear() + 1, localDate(date).getUTCFullYear()),
  );
