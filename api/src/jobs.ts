import type { PluginJobDelivery } from '@erxes/core-contract';
import { seedBranches } from '#/modules/branches/seed.ts';
import {
  provisionJobName,
  provisionLink,
  ProvisionPayload,
} from '#/modules/workspaces/provision.ts';
import { runRegistrationUploadCleanup } from '#/modules/registrationReview/uploads.ts';
import {
  openRegistrationInvoiceJob,
  queueRegistrationRenewals,
  registrationInvoiceJobName,
  registrationRenewalJobName,
} from '#/modules/registrationReview/invoiceJobs.ts';

interface Job {
  /** A cron schedule in UTC: core runs the job for each organisation that has the plugin. */
  cron?: string;
  onInstall?: boolean;
  retry?: { attempts: number; delay: number; maxDelay: number };
  /** Throws to retry. A job can run more than once, so make it safe to repeat. */
  run: (job: PluginJobDelivery) => Promise<void>;
}

/**
 * The plugin's jobs, by name. Core POSTs each to `/api/jobs/<name>` and
 * retries until it answers 2xx. Queue one in a procedure's transaction:
 * `await enqueueJob(context.tx, { orgId, name: 'branches.seed', payload: {} })`.
 */
const JOBS: Record<string, Job> = {
  'branches.seed': { cron: '*/10 * * * *', onInstall: true, run: seedBranches },
  [registrationInvoiceJobName]: { run: openRegistrationInvoiceJob },
  [registrationRenewalJobName]: { cron: '0 1 * * *', run: queueRegistrationRenewals },
  'registrations.upload-cleanup': { cron: '20 * * * *', run: runRegistrationUploadCleanup },
  [provisionJobName]: {
    retry: { attempts: 25, delay: 60, maxDelay: 4800 },
    run: (job) => provisionLink(job.orgId, ProvisionPayload.parse(job.payload).linkId),
  },
};

/** The manifest's `jobs`. */
export const manifestJobs = Object.entries(JOBS).map(([name, { cron, onInstall, retry }]) => ({
  name,
  cron,
  onInstall,
  retry,
}));

export const runJob = async (job: PluginJobDelivery) => {
  const found = JOBS[job.name];

  if (!found) throw new Error(`No job ${job.name}`);

  await found.run(job);
};
