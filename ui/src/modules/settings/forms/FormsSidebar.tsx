import { Sidebar, TextOverflowTooltip } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  REGISTRATION_TYPE_ICONS,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { formsPath } from './constants.ts';

export const FormsSidebar = () => {
  const { t } = useTranslation('mto');
  const { type } = useParams<{ type: string }>();
  const labels = useRegistrationTypeLabels();

  const groups = [
    {
      key: 'company',
      label: t('settings.forms.organizations', 'Organizations'),
      types: REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
    },
    {
      key: 'customer',
      label: t('settings.forms.individuals', 'Individuals'),
      types: REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
    },
  ];

  return (
    <Sidebar.Panel className="flex-none" label={t('settings.forms.title', 'Registration forms')}>
      {groups.map(({ key, label, types }) => (
        <Sidebar.Group key={key}>
          <Sidebar.GroupLabel>{label}</Sidebar.GroupLabel>
          <Sidebar.GroupContent>
            <Sidebar.Menu>
              {types.map((id) => {
                const Icon = REGISTRATION_TYPE_ICONS[id];

                return (
                  <Sidebar.MenuItem key={id}>
                    <Sidebar.MenuButton isActive={id === type} render={<Link to={formsPath(id)} />}>
                      <Icon />
                      <span className="min-w-0 flex-1">
                        <TextOverflowTooltip value={labels[id]} />
                      </span>
                    </Sidebar.MenuButton>
                  </Sidebar.MenuItem>
                );
              })}
            </Sidebar.Menu>
          </Sidebar.GroupContent>
        </Sidebar.Group>
      ))}
    </Sidebar.Panel>
  );
};
