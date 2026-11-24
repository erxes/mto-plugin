import { toast } from 'erxes-ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContactType } from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';

type CreateTarget = { purpose: 'create'; contactType: ContactType; contactId: string };

export type UploadTarget = CreateTarget | { purpose: 'answers' | 'profile'; id: string };

export type ControlMedia = {
  id?: string;
  previews: ReadonlyMap<string, string>;
  upload?: (file: File, imageOnly: boolean) => Promise<string | undefined>;
  pending: boolean;
};

const discard = (fileId: string) =>
  orpc.registrations.discardUpload.call({ fileId }).catch(() => undefined);

export const useRegistrationMedia = (target?: UploadTarget, id?: string): ControlMedia => {
  const { t } = useTranslation('mto');
  const [previews, setPreviews] = useState(() => new Map<string, string>());
  const [pending, setPending] = useState(0);
  const files = useRef(new Set<string>());
  const active = useRef(false);

  useEffect(() => {
    const staged = files.current;
    active.current = true;

    return () => {
      active.current = false;

      for (const fileId of staged) void discard(fileId);
      staged.clear();
    };
  }, []);

  const upload = async (file: File, imageOnly: boolean) => {
    if (!target) return undefined;

    setPending((count) => count + 1);

    try {
      const saved = await orpc.registrations.uploadAttachment.call({ target, file, imageOnly });

      if (!active.current) {
        void discard(saved.fileId);

        return undefined;
      }

      files.current.add(saved.fileId);
      const preview = saved.previewUrl;

      if (preview) setPreviews((current) => new Map(current).set(saved.key, preview));

      return saved.key;
    } catch (error) {
      toast({
        title: t('application.upload-failed', 'Could not upload attachment'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });

      return undefined;
    } finally {
      if (active.current) setPending((count) => count - 1);
    }
  };

  return { id, previews, upload: target ? upload : undefined, pending: pending > 0 };
};
