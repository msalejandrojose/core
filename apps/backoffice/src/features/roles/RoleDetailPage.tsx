import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { DangerZone } from '@/components/DangerZone';
import { DetailHeader } from '@/components/DetailHeader';
import { DetailTabs } from '@/components/DetailTabs';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DeleteRoleDialog } from './components/DeleteRoleDialog';
import { EditRoleForm } from './components/EditRoleForm';
import { RolePermissionsPanel } from './components/RolePermissionsPanel';
import { useRole } from './hooks/use-role';

type Tab = 'permissions' | 'data';

export function RoleDetailPage() {
  const { id = '' } = useParams();
  const { data: role, isLoading } = useRole(id);
  const [tab, setTab] = useState<Tab>('permissions');

  if (isLoading || !role)
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-96 w-full rounded-[20px]" />
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      <DetailHeader
        back="/roles"
        title={role.name}
        subtitle={role.description}
      />
      <DetailTabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'permissions', label: 'Permisos' },
          { value: 'data', label: 'Datos' },
        ]}
      />
      {/* Solo se esconde: cambiar de pestaña no pierde lo que hay sin guardar. */}
      <div hidden={tab !== 'permissions'}>
        <RolePermissionsPanel key={role.id} roleId={role.id} name={role.name} />
      </div>
      {tab === 'data' && (
        <div className="flex max-w-2xl flex-col gap-5">
          <Card>
            <CardContent>
              <EditRoleForm key={role.id} role={role} />
            </CardContent>
          </Card>
          <DangerZone
            title="Eliminar el rol"
            description="Quita sus permisos a quien lo tenga. No se puede deshacer."
            action={<DeleteRoleDialog id={role.id} />}
          />
        </div>
      )}
    </div>
  );
}
