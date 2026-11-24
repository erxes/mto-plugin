import type { Icon } from '@tabler/icons-react';
import { Button, Input, PanelFormRow, readImage, Spinner, useUpload } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const useLogoUpload = (initial = '') => {
  const [value, setValue] = useState(initial);
  const { upload, isLoading } = useUpload();

  return {
    value,
    uploading: isLoading,
    reset: () => setValue(initial),
    clear: () => setValue(''),
    select: (files: FileList | null) =>
      upload({ files, afterUpload: ({ response }) => setValue(response) }),
  };
};

export const LogoField = ({
  label,
  icon,
  image,
}: {
  label: string;
  icon?: Icon;
  image: ReturnType<typeof useLogoUpload>;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <PanelFormRow label={label} icon={icon} htmlFor={id}>
      <div className="flex flex-wrap items-center gap-2">
        {image.value && (
          <img
            src={readImage(image.value)}
            alt=""
            className="size-10 rounded border object-contain"
          />
        )}
        <Input
          id={id}
          type="file"
          accept="image/*"
          disabled={image.uploading}
          onChange={(event) => {
            image.select(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        {image.uploading && <Spinner />}
        {image.value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={image.uploading}
            onClick={image.clear}
          >
            {t('remove', 'Remove')}
          </Button>
        )}
      </div>
    </PanelFormRow>
  );
};
