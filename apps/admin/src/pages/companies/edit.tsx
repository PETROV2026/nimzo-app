import Button from '@mui/material/Button';
import type { Company } from '@nimzo/shared';
import { useOne } from '@refinedev/core';
import { Link, useParams } from 'react-router';

import { LogoBox } from '@/components/logo-box';
import { PageHeader } from '@/components/page-header';
import { SubscriptionBox } from '@/components/subscription/subscription-box';

import { CompanyForm } from './company-form';
import { TechniciansBox } from './technicians-box';

export function CompanyEdit() {
  const { id = '' } = useParams();
  const { result: company } = useOne<Company>({ resource: 'companies', id });

  return (
    <>
      <PageHeader
        title="Editar empresa"
        action={
          <Button component={Link} to="/companies/create" variant="outlined" size="small">
            Agregar empresa
          </Button>
        }
      />
      <CompanyForm action="edit" id={id}>
        <TechniciansBox companyId={id} companyName={company?.name ?? ''} />
        {company && (
          <SubscriptionBox company={{ id: company.id, name: company.name }} editablePrice />
        )}
        {company && <LogoBox companyId={company.id} path={company.logo_path} />}
      </CompanyForm>
    </>
  );
}
