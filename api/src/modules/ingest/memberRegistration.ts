import { asc } from 'drizzle-orm';
import { withOrg } from '#/db/client.ts';
import { branchAcceptsMembership, branches } from '#/modules/branches/schema.ts';
import { BANK_TRANSFER } from '#/modules/registration/bankTransfer.ts';
import { getCustomerReview } from '#/modules/registration/customerReview.ts';
import { registrationFileNames } from '#/modules/registration/files.ts';
import { getRegistration } from '#/modules/registration/registrations.ts';
import { joiningAmount } from '#/modules/registrationReview/membershipTerm.ts';
import { registrationFeeFor } from '#/modules/settings/fees.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import type { Caller } from './calls.ts';
import { applicantForm, applicantRenewalForm, locations } from './memberForm.ts';
import type { Language } from './memberProtocol.ts';
import { linkedApplicant, NoRegistration, startLinkedRegistration } from './membership.ts';

export const memberRegistration = async (caller: Caller, language: Language) => {
  const applicant = await linkedApplicant(caller);

  const [{ registration }, { review }] = await Promise.all([
    getRegistration(applicant),
    getCustomerReview(applicant),
  ]);

  if (!registration) throw new NoRegistration();

  const type = registration.membershipTypeId;

  const { settings, choices, fee } = await withOrg(caller.orgId, async (tx) => {
    const [row] = await tx
      .select({
        registrationForms: mtoSettings.registrationForms,
        registrationFees: mtoSettings.registrationFees,
      })
      .from(mtoSettings)
      .limit(1);

    return {
      settings: row ?? null,
      choices: await tx
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(branchAcceptsMembership(type))
        .orderBy(asc(branches.name)),
      fee: await registrationFeeFor(tx, registration).catch(() => null),
    };
  });

  return {
    registration: {
      ...registration,
      fileNames: await registrationFileNames(caller.orgId, registration.fileIds),
    },
    review,
    form: applicantForm(type, language, settings),
    renewalForm: review?.renewalForm === 'due' ? applicantRenewalForm(type, settings) : null,
    branches: choices,
    locations,
    fee: fee && {
      joining: review?.joiningFee ?? joiningAmount(fee.amount, fee.proratedByQuarter, new Date()),
      annual: fee.amount,
      oneTime: fee.oneTime,
    },
    bank: BANK_TRANSFER,
  };
};

/** Starts the connected company's registration when it has none, and answers its page. */
export const startMemberRegistration = async (caller: Caller, language: Language) => {
  await startLinkedRegistration(caller);

  return memberRegistration(caller, language);
};
