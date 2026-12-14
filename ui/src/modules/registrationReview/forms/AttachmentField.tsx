import { IconFile, IconTrash, IconUpload } from '@tabler/icons-react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { Button, Input, useItemKeys } from 'erxes-ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import type { ControlMedia } from './media.ts';
import { answerRows, answerText, type Field } from '@mto/api/forms/model.ts';
import { profileCopy } from '@mto/api/forms/sections.ts';

const imageFields = new Set([
  'profileIcon',
  'profileCoverImages',
  'profilePicture',
  'photo',
  'docPhoto',
]);

const fileIdOf = (value: unknown) => {
  if (value && typeof value === 'object' && 'fileId' in value) return answerText(value.fileId);

  const key = value && typeof value === 'object' && 'url' in value ? value.url : value;
  const path = URL.parse(answerText(key), 'https://mto.invalid')?.pathname ?? '';

  return /^\/core\/v1\/files\/([\w-]+)\/download$/.exec(path)?.[1] ?? '';
};

const fileTitleOf = (value: unknown) => {
  if (value && typeof value === 'object' && 'name' in value) return answerText(value.name);

  return answerText(value).split('/').at(-1) ?? '';
};

const AttachmentValue = ({
  value,
  image,
  media,
}: {
  value: unknown;
  image: boolean;
  media?: ControlMedia;
}) => {
  const { t } = useTranslation('mto');
  const [requested, setRequested] = useState(false);
  const fileId = fileIdOf(value);
  const cached = media?.previews.get(answerText(value));

  const download = useQuery(
    orpc.registrations.attachment.queryOptions({
      input:
        !cached && media?.id && fileId && (image || requested)
          ? { id: media.id, fileId }
          : skipToken,
    }),
  );

  const url = cached ?? download.data?.url;
  const name = download.data?.name ?? (fileId ? '' : fileTitleOf(value));

  if (image && url)
    return <img src={url} alt={name} className="h-24 max-w-full rounded border object-contain" />;

  if (url)
    return (
      <a href={url} target="_blank" rel="noreferrer" className="text-xs underline">
        {name || t('application.attachment', 'Attachment')}
      </a>
    );

  if (!fileId || !media?.id)
    return <span className="text-xs">{name || t('application.attachment', 'Attachment')}</span>;

  return (
    <Button
      type="button"
      disabled={download.isFetching}
      onClick={() => {
        if (requested || image) void download.refetch();
        else setRequested(true);
      }}
      variant="outline"
      size="sm"
    >
      <IconFile />
      {download.error
        ? t('application.retry-attachment', 'Retry attachment')
        : t('application.load-attachment', 'Load attachment')}
    </Button>
  );
};

const UploadAttachment = ({
  id,
  image,
  disabled,
  label,
  descriptionId,
  invalid,
  upload,
  onSaved,
}: {
  id: string;
  image: boolean;
  disabled: boolean;
  label: string;
  descriptionId?: string;
  invalid?: boolean;
  upload: (file: File, image: boolean) => Promise<string | undefined>;
  onSaved: (key: string) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const images = 'image/jpeg,image/png,image/gif,image/webp';

  return (
    <>
      <Input
        ref={input}
        type="file"
        hidden
        accept={image ? images : `application/pdf,${images}`}
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.item(0);
          currentTarget.value = '';

          if (file) void upload(file, image).then((key) => (key ? onSaved(key) : undefined));
        }}
      />
      <Button
        id={id}
        type="button"
        variant="outline"
        size="sm"
        aria-label={label}
        aria-describedby={descriptionId}
        aria-invalid={invalid}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <IconUpload />
        {label}
      </Button>
    </>
  );
};

export const AttachmentField = ({
  field,
  id,
  value,
  media,
  onChange,
  descriptionId,
  invalid,
}: {
  field: Field;
  id: string;
  value: unknown;
  media?: ControlMedia;
  onChange?: (value: unknown) => void;
  descriptionId?: string;
  invalid?: boolean;
}) => {
  const { t, i18n } = useTranslation('mto');
  const multiple = field.kind === 'file_list';

  const image = imageFields.has(field.key);

  const files = multiple ? answerRows(value) : value ? [value] : [];
  const keys = useItemKeys(files.length);
  const upload = media?.upload;
  const copy = profileCopy(i18n.language);

  const label =
    field.key === 'profileCoverImages'
      ? copy.addCover
      : field.key === 'profileIcon'
        ? files.length
          ? copy.replaceLogo
          : copy.uploadLogo
        : files.length && !multiple
          ? t('application.replace-attachment', 'Replace file')
          : t('application.upload-attachment', 'Upload file');

  return (
    <div className="space-y-2">
      {files.length === 0 && !onChange && (
        <span className="text-muted-foreground">
          {t('application.no-attachment', 'No attachment')}
        </span>
      )}
      {files.map((file, index) => (
        <div key={keys.keyAt(index)} className="flex items-start gap-2">
          <AttachmentValue value={file} image={image} media={media} />
          {onChange && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={media?.pending}
              aria-label={t('application.remove-attachment', 'Remove attachment')}
              onClick={() => {
                keys.removed(index);
                onChange(multiple ? files.filter((_, position) => position !== index) : '');
              }}
            >
              <IconTrash />
            </Button>
          )}
        </div>
      ))}
      {onChange && upload && (
        <UploadAttachment
          id={id}
          descriptionId={descriptionId}
          invalid={invalid}
          image={image}
          disabled={media.pending}
          label={label}
          upload={upload}
          onSaved={(key) => {
            if (multiple || files.length === 0) keys.added();

            onChange(multiple ? [...files, key] : key);
          }}
        />
      )}
    </div>
  );
};
