import {
  useCatalog,
  useRoleChains,
  useSavePermissions,
} from '@/features/permissions/api';
import {
  PermissionsEditor,
  PermissionsError,
  PermissionsSkeleton,
} from '@/features/permissions/PermissionsEditor';

import { exactly } from '@/features/permissions/model';

export function RolePermissionsPanel({
  roleId,
  name,
}: {
  roleId: string;
  name: string;
}) {
  const catalog = useCatalog();
  const chain = useRoleChains([roleId]);
  const save = useSavePermissions('role', roleId);

  if (catalog.isError || chain.isError)
    return (
      <PermissionsError
        onRetry={() => {
          void catalog.refetch();
          chain.refetch();
        }}
      />
    );
  if (!catalog.data || !chain.data) return <PermissionsSkeleton />;

  const [self, ...parents] = chain.data[0];
  return (
    <PermissionsEditor
      catalog={catalog.data}
      subject={{ kind: 'role', parents }}
      saved={Object.fromEntries(
        Object.entries(self.grants).map(([id, level]) => [id, exactly(level)]),
      )}
      who={name}
      saving={save.isPending}
      onSave={(changes, done) => save.mutate(changes, { onSuccess: done })}
    />
  );
}
