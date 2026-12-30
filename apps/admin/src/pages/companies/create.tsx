import { PageHeader } from '@/components/page-header';

import { CompanyForm } from './company-form';

export function CompanyCreate() {
  return (
    <>
      <PageHeader title="Agregar empresa" />
      <CompanyForm action="create" />
    </>
  );
}
