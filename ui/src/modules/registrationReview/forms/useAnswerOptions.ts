import { skipToken, useQuery } from '@tanstack/react-query';
import { useFormat } from 'erxes-ui';
import { orpc } from '~/orpc.ts';
import { fieldOptions, type Answers, type Field } from '@mto/api/forms/model.ts';

export const useAnswerOptions = (field: Field, answers: Answers) => {
  const format = useFormat();
  const options = fieldOptions(field, answers);
  const hasFees = options.some(({ fee }) => fee);

  const { data } = useQuery(
    orpc.registrations.access.queryOptions({ input: hasFees ? {} : skipToken }),
  );

  if (!hasFees) return options;

  return options.map((option) => {
    const { fee } = option;

    if (!fee) return option;

    const amount = data?.registrationFees?.find(({ feeKey }) => feeKey === fee.key)?.amount;

    return {
      ...option,
      label: option.label.replace('{fee}', format.number(amount ?? fee.defaultAmount)),
    };
  });
};
