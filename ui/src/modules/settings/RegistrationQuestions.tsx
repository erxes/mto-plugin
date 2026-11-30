import { messageOf } from '@erxes/core-contract/client';
import { useMutation } from '@tanstack/react-query';
import { Button, toast } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { addRegistrationQuestions } from './addRegistrationQuestions.ts';

export const RegistrationQuestions = () => {
  const { t } = useTranslation('mto');

  const add = useMutation({
    mutationFn: addRegistrationQuestions,
    onSuccess: ({ added, moved, kept }) =>
      toast({
        title: t('settings.questions.added', 'Added {{added}} questions, moved {{moved}} answers', {
          added,
          moved,
        }),
        ...(kept > 0 && {
          description: t('settings.questions.kept', '{{kept}} answers could not be moved', {
            kept,
          }),
        }),
      }),
    onError: (error) =>
      toast({
        variant: 'destructive',
        title: t('settings.questions.failed', 'Could not add the questions'),
        description: messageOf(error),
      }),
  });

  return (
    <section className="grid gap-2 rounded-lg border p-4">
      <h2 className="font-semibold">{t('settings.questions.title', 'Registration questions')}</h2>
      <p className="text-sm text-muted-foreground">
        {t(
          'settings.questions.description',
          "Each membership type's questions are in Data model. Add the default questions there, then applicants' earlier answers move to them. Questions already there are kept.",
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={add.isPending} onClick={() => add.mutate()}>
          {add.isPending
            ? t('settings.questions.adding', 'Adding')
            : t('settings.questions.add', 'Add default questions')}
        </Button>
        <Link to="/settings/data-model" className="text-sm font-medium underline">
          {t('settings.questions.open', 'Open Data model')}
        </Link>
      </div>
    </section>
  );
};
