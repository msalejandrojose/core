import { X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRoles } from '@/features/roles/hooks/use-roles';
import { useAssignRole } from '../hooks/use-assign-role';
import { useUnassignRole } from '../hooks/use-unassign-role';
import { useUserRoles } from '../hooks/use-user-roles';

/**
 * Los roles de un usuario, en la cabecera: de ellos hereda los permisos. Darlos
 * y quitarlos se guarda al momento. Se piden hasta 100 roles; si crecen habrá
 * que buscarlos.
 */
export function UserRoles({ userId }: { userId: string }) {
  const { data: assigned, isLoading } = useUserRoles(userId);
  const { data: allRoles } = useRoles({ page: 1, limit: 100 });
  const assign = useAssignRole(userId);
  const unassign = useUnassignRole(userId);

  if (isLoading) return <Skeleton className="h-11 w-48 rounded-full" />;

  const ids = new Set((assigned ?? []).map((r) => r.id));
  const assignable = (allRoles?.data ?? []).filter((r) => !ids.has(r.id));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {(assigned ?? []).map((r) => (
        <span
          key={r.id}
          className="bg-card inline-flex items-center rounded-full border pl-4 text-[15px] font-bold"
        >
          {r.name}
          <button
            type="button"
            aria-label={`Quitar el rol ${r.name}`}
            disabled={unassign.isPending}
            onClick={() => unassign.mutate(r.id)}
            className="text-muted-foreground hover:text-foreground flex size-11 cursor-pointer items-center justify-center rounded-full"
          >
            <X className="size-4" />
          </button>
        </span>
      ))}
      {assignable.length > 0 && (
        <select
          aria-label="Añadir un rol"
          value=""
          disabled={assign.isPending}
          onChange={(e) => e.target.value && assign.mutate(e.target.value)}
          className="min-h-11 max-w-60 rounded-full border border-dashed border-[#a79d95] bg-transparent px-3.5 text-[15px] font-semibold"
        >
          <option value="">Añadir un rol</option>
          {assignable.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
