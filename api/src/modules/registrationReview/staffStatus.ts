import type { z } from 'zod';
import type { RegistrationStaffStatus } from './listFields.ts';
import type { registrationReviews } from './schema.ts';

type Review = typeof registrationReviews.$inferSelect;

type StaffStatus = z.infer<typeof RegistrationStaffStatus>;

export const clearedRejection = { rejectedAt: null, rejectedBy: null, rejectionReason: null };

export const resetDecisions = {
  ...clearedRejection,
  adminApprovedAt: null,
  adminApprovedBy: null,
  ceoApprovedAt: null,
  ceoApprovedBy: null,
  holdStatus: null,
  manualStatus: null,
};

export const staffStatusPatch = (review: Review, status: StaffStatus): Partial<Review> | null => {
  if (status === 'materials_ended' || status === 'suspended')
    return review.holdStatus === status ? null : { holdStatus: status };

  const patch: Partial<Review> =
    status === 'pending'
      ? resetDecisions
      : { ...clearedRejection, holdStatus: null, manualStatus: status };

  const current: Record<string, unknown> = review;

  return Object.entries<unknown>(patch).some(([name, next]) => current[name] !== next)
    ? patch
    : null;
};
