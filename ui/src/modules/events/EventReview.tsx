import { IconCheck, IconSend, IconX } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, PanelSection, Popover, Textarea, toast, useConfirm } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import type { Event } from './useEvents.ts';

const useReviewMutationOptions = () => {
  const { t } = useTranslation('mto');
  const client = useQueryClient();

  return {
    onSuccess: (event: Event) => {
      client.setQueryData(orpc.events.get.queryKey({ input: { id: event.id } }), event);

      return client.invalidateQueries({ queryKey: orpc.events.key() });
    },
    onError: (error: Error) =>
      toast({
        title: t('event-change-failed', 'Could not update the event'),
        description: error.message,
        variant: 'destructive',
      }),
  };
};

const RejectEvent = ({ id }: { id: string }) => {
  const { t } = useTranslation('mto');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const options = useReviewMutationOptions();

  const reject = useMutation(
    orpc.events.reject.mutationOptions({
      ...options,
      onSuccess: async (event) => {
        setOpen(false);
        setReason('');
        await options.onSuccess(event);
      },
    }),
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button type="button" variant="outline" size="sm">
            <IconX />
            {t('reject-event', 'Reject')}
          </Button>
        }
      />
      <Popover.Content align="start">
        <form
          className="flex flex-col gap-2"
          onSubmit={(submission) => {
            submission.preventDefault();

            if (reason.trim() && !reject.isPending) reject.mutate({ id, reason });
          }}
        >
          <Textarea
            aria-label={t('rejection-reason', 'Rejection reason')}
            placeholder={t('rejection-reason', 'Rejection reason')}
            value={reason}
            onChange={(change) => setReason(change.target.value)}
            required
            maxLength={1000}
          />
          <Button
            type="submit"
            variant="destructive"
            disabled={!reason.trim() || reject.isPending}
            size="sm"
          >
            {t('reject-event', 'Reject')}
          </Button>
        </form>
      </Popover.Content>
    </Popover>
  );
};

export const EventReview = ({
  event,
  canManage,
  canReview,
}: {
  event: Event;
  canManage: boolean;
  canReview: boolean;
}) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const options = useReviewMutationOptions();
  const submit = useMutation(orpc.events.submit.mutationOptions(options));
  const approve = useMutation(orpc.events.approve.mutationOptions(options));
  const showSubmit = canManage && (event.status === 'draft' || event.status === 'rejected');
  const showApprove = canReview && event.status !== 'published';
  const showReject = canReview && event.status === 'pending';

  if (!showSubmit && !showApprove && !showReject && !event.rejectionReason) return null;

  return (
    <PanelSection title={t('event-review', 'Review')}>
      {event.rejectionReason && (
        <p className="px-3 text-sm text-muted-foreground">{event.rejectionReason}</p>
      )}
      <div className="flex flex-wrap gap-2 px-3 py-2">
        {showSubmit && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submit.isPending}
            onClick={() => submit.mutate({ id: event.id })}
          >
            <IconSend />
            {t('submit-for-review', 'Submit for review')}
          </Button>
        )}
        {showApprove && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={approve.isPending}
            onClick={() =>
              void confirm({ message: t('publish-event-confirm', 'Publish this event?') }).then(
                () => approve.mutate({ id: event.id }),
              )
            }
          >
            <IconCheck />
            {t('publish-event', 'Publish')}
          </Button>
        )}
        {showReject && <RejectEvent id={event.id} />}
      </div>
    </PanelSection>
  );
};
