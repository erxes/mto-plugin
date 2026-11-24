import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS, type websiteRegistrations } from '#/db/schema.ts';
import { mtoSettings } from './schema.ts';

const { company, customer } = REGISTRATION_MEMBERSHIP_TYPE_IDS;
const guideExam = 'tour_guide_license_exam';
const FeeKey = z.enum([...company, guideExam, ...customer]);
const Amount = z.int().positive();

export const RegistrationFeeChange = z.object({ feeKey: FeeKey, amount: Amount });

const MembershipType = z.enum([...company, ...customer]);

export const RegistrationFee = RegistrationFeeChange.extend({
  membershipTypeId: MembershipType,
  proratedByQuarter: z.boolean(),
  group: z.enum(['company', 'customer']),
  oneTime: z.boolean(),
  answerKey: z.literal('guideRegistrationOption').optional(),
  answerValue: z.literal('Мэргэжлийн үнэмлэхний шалгалт').optional(),
});

const quarterlyFees = new Set<z.infer<typeof FeeKey>>([
  'tour_operator',
  'tourist_camp',
  'hotel',
  'travel_agent',
  'tourism_service_org',
]);

const companyTypes = new Set<z.infer<typeof MembershipType>>(company);

export const listRegistrationFees = (
  overrides: Record<string, number>,
): z.infer<typeof RegistrationFee>[] =>
  FeeKey.options.map((feeKey) => {
    const oneTime = feeKey === guideExam;
    const membershipTypeId = oneTime ? 'tour_guide' : feeKey;
    const proratedByQuarter = quarterlyFees.has(feeKey);
    const defaultAmount = oneTime ? 150_000 : proratedByQuarter ? 1_200_000 : 300_000;
    const configuredAmount = Amount.safeParse(overrides[feeKey]);

    return {
      feeKey,
      membershipTypeId,
      group: companyTypes.has(membershipTypeId) ? 'company' : 'customer',
      amount: configuredAmount.success ? configuredAmount.data : defaultAmount,
      proratedByQuarter,
      oneTime,
      ...(oneTime && {
        answerKey: 'guideRegistrationOption',
        answerValue: 'Мэргэжлийн үнэмлэхний шалгалт',
      }),
    };
  });

export const registrationFeeFor = async (
  tx: Tx,
  application: Pick<typeof websiteRegistrations.$inferSelect, 'membershipTypeId' | 'answers'>,
) => {
  const [settings] = await tx
    .select({ registrationFees: mtoSettings.registrationFees })
    .from(mtoSettings)
    .limit(1);

  const fees = listRegistrationFees(settings?.registrationFees ?? {}).filter(
    (fee) => fee.membershipTypeId === application.membershipTypeId,
  );

  const fee =
    fees.find(
      ({ answerKey, answerValue }) =>
        answerKey !== undefined && application.answers?.[answerKey] === answerValue,
    ) ?? fees.find(({ oneTime }) => !oneTime);

  if (!fee) throw new ORPCError('BAD_REQUEST', { message: 'Registration fee is unavailable' });

  return fee;
};
