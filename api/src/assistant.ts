import type { PluginAssistantSkill } from '@erxes/core-contract';
import type { z } from 'zod';

type Skill = z.input<typeof PluginAssistantSkill>;

export const ASSISTANT_SKILLS = [
  {
    name: 'review-registration',
    description:
      'Find a membership registration, approve or reject it, and settle its joining fee or renewal',
    instructions: `1. \`mto:registrations.list\` with \`search\` (name, email or registration number), or \`staffStatus: 'pending'\` for those not active yet. Read it with \`mto:registrations.get\` before you decide.
2. Approval takes two steps. The first \`mto:registrations.approve\` is the admin's: it sets the joining fee and queues its invoice. The second, the final one, only an executive director listed in \`mto:settings.get\` (\`ceoUserIds\`) may give. Tell the member which step this is and wait for their OK.
3. \`mto:registrations.reject\` needs a \`reason\`, which the applicant sees. \`mto:registrations.reopen\` brings a rejected one back.
4. A fee paid outside erxes: \`mto:registrations.verifyManualPayment\` (joining fee) or \`mto:registrations.verifyManualRenewal\`, with the bank or receipt \`reference\` the member gives. Never make one up.
5. An invoice that failed or expired: \`mto:registrations.issueInvoice\` with \`kind\` \`joining\` or \`renewal\`.`,
  },
  {
    name: 'publish-event',
    description:
      'Create an event in the right categories and branch, then send it for review or publish it',
    instructions: `1. Pick categories from \`mto:categories.options\`; an event needs at least one. Create a category only when the member asks.
2. Send \`startDate\` and \`endDate\` as ISO date-times with the member's UTC offset (\`2026-07-11T10:00:00+08:00\`).
3. \`mto:events.create\` saves a draft. \`visibility\` is \`public\`, \`all_members\` or \`branch_members\`; the last needs \`branchAssociationId\` from \`mto:branches.list\`. A branch manager may only use their own branch.
4. \`mto:events.submit\` sends the draft for review. A reviewer publishes it with \`mto:events.approve\`, or refuses it with \`mto:events.reject\` and a reason. Publish only when the member says so.`,
  },
  {
    name: 'record-arrivals',
    description: 'Record how many tourists arrived from a country on a day',
    instructions: `1. Find the country in \`mto:touristStatistics.countryOptions\`. Add it with \`mto:touristStatistics.createCountry\` only when the member confirms it is missing.
2. \`mto:touristStatistics.listArrivals\` with the country's name as \`search\` first: a day already recorded for that country is changed with \`mto:touristStatistics.updateArrival\`, not added twice.
3. \`mto:touristStatistics.createArrival\` with \`date\` (\`YYYY-MM-DD\`), \`countryId\` and \`count\` (people).
4. Totals for a month, by country, against the previous year: \`mto:touristStatistics.summary\` with \`year\` and \`month\`.`,
  },
] satisfies Skill[];
