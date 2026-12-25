import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { DangerZone } from '@/components/DangerZone';
import { DetailHeader } from '@/components/DetailHeader';
import { DetailTabs } from '@/components/DetailTabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { RacingProfileCard } from '@/features/racing/user-profile/RacingProfileCard';
import { DeactivateUserDialog } from './components/DeactivateUserDialog';
import { EditUserForm } from './components/EditUserForm';
import { ReactivateUserButton } from './components/ReactivateUserButton';
import { UserPermissionsPanel } from './components/UserPermissionsPanel';
import { UserRoles } from './components/UserRoles';
import { useUser } from './hooks/use-user';

type Tab = 'permissions' | 'data';

export function UserDetailPage() {
  const { id = '' } = useParams();
  const { data: user, isLoading } = useUser(id);
  const [tab, setTab] = useState<Tab>('permissions');

  if (isLoading || !user)
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-96 w-full rounded-[20px]" />
      </div>
    );

  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
  const since = new Date(user.createdAt).toLocaleDateString('es-ES', {
    dateStyle: 'medium',
  });

  return (
    <div className="flex flex-col gap-5">
      <DetailHeader
        title={
          <>
            {name || user.email}{' '}
            {!user.isActive && (
              <Badge variant="secondary" className="align-middle">
                Desactivado
              </Badge>
            )}
          </>
        }
        subtitle={name ? user.email : undefined}
      >
        <UserRoles userId={user.id} />
      </DetailHeader>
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
        <UserPermissionsPanel
          key={user.id}
          userId={user.id}
          name={user.firstName || user.email}
        />
      </div>
      {tab === 'data' && (
        <div className="flex max-w-2xl flex-col gap-5">
          <Card>
            <CardContent className="flex flex-col gap-5">
              <p className="text-muted-foreground m-0 text-sm">
                {user.userType === 'APP'
                  ? 'Cuenta de la app'
                  : 'Cuenta del backoffice'}{' '}
                · Desde el {since}
              </p>
              <EditUserForm key={user.id} user={user} />
            </CardContent>
          </Card>
          {user.userType === 'APP' && (
            <Card>
              <CardHeader>
                <CardTitle>Racing</CardTitle>
              </CardHeader>
              <CardContent>
                <RacingProfileCard userId={user.id} />
              </CardContent>
            </Card>
          )}
          {user.isActive ? (
            <DangerZone
              title="Desactivar la cuenta"
              description="No podrá iniciar sesión. Se puede reactivar después."
              action={<DeactivateUserDialog id={user.id} />}
            />
          ) : (
            <DangerZone
              title="Reactivar la cuenta"
              description="Está desactivada y no puede iniciar sesión."
              action={<ReactivateUserButton id={user.id} />}
            />
          )}
        </div>
      )}
    </div>
  );
}
