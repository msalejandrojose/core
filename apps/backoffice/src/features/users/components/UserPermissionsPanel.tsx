import {
  useCatalog,
  useRoleChains,
  useSavePermissions,
  useUserGrants,
} from '@/features/permissions/api';
import {
  PermissionsEditor,
  PermissionsError,
  PermissionsSkeleton,
} from '@/features/permissions/PermissionsEditor';
import { useUserRoles } from '../hooks/use-user-roles';

export function UserPermissionsPanel({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const catalog = useCatalog();
  const grants = useUserGrants(userId);
  const roles = useUserRoles(userId);
  const chains = useRoleChains((roles.data ?? []).map((r) => r.id));
  const save = useSavePermissions('user', userId);

  if (catalog.isError || grants.isError || roles.isError || chains.isError)
    return (
      <PermissionsError
        onRetry={() => {
          void catalog.refetch();
          void grants.refetch();
          void roles.refetch();
          chains.refetch();
        }}
      />
    );
  if (!catalog.data || !grants.data || !roles.data || !chains.data)
    return <PermissionsSkeleton />;

  return (
    <PermissionsEditor
      catalog={catalog.data}
      subject={{ kind: 'user', roles: chains.data }}
      saved={grants.data}
      who={name}
      saving={save.isPending}
      onSave={(changes, done) => save.mutate(changes, { onSuccess: done })}
    />
  );
}
