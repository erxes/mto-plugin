import { PageContainer } from 'erxes-ui';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { FORM_TYPES, formsPath } from './constants.ts';
import { FormFieldFieldsGroupSettings } from './FormFieldFieldsGroupSettings.tsx';
import { FormsHeader } from './FormsHeader.tsx';
import { FormsLayout } from './FormsLayout.tsx';

const FormsIndex = () => {
  const [first] = FORM_TYPES;

  return first ? <Navigate to={formsPath(first)} replace /> : null;
};

const FormsTypeRoutes = () => {
  const { type } = useParams<{ type: string }>();
  const id = FORM_TYPES.find((item) => item === type);

  if (!id) return <FormsIndex />;

  return (
    <PageContainer>
      <FormsLayout header={<FormsHeader key={id} type={id} />}>
        <FormFieldFieldsGroupSettings key={id} type={id} />
      </FormsLayout>
    </PageContainer>
  );
};

export const FormsSettingsRoutes = () => (
  <Routes>
    <Route index element={<FormsIndex />} />
    <Route path=":type" element={<FormsTypeRoutes />} />
    <Route path="*" element={<FormsIndex />} />
  </Routes>
);
