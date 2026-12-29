import type { ColumnDef } from '@tanstack/react-table';
import { Link } from 'react-router-dom';
import { DataTableColumnHeader } from '@/components/data-table/DataTableColumnHeader';
import { RowActions } from '@/components/data-table/RowActions';
import { Badge } from '@/components/ui/badge';
import { useDeleteRole } from './hooks/use-delete-role';
import type { RoleRow, RoleScope } from './types';

const SCOPE_LABEL: Record<RoleScope, string> = {
  BACKOFFICE: 'Backoffice',
  APP: 'App de los novios',
  SHARED: 'Los dos',
};

export const columns: ColumnDef<RoleRow>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Nombre" />
    ),
    cell: ({ row }) => (
      <Link
        to={`/roles/${row.original.id}`}
        className="font-medium hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: 'code',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Código" />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-sm">{row.original.code}</span>
    ),
  },
  {
    accessorKey: 'scope',
    header: 'Para',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant="secondary">
        {SCOPE_LABEL[row.original.scope] ?? row.original.scope}
      </Badge>
    ),
  },
  {
    accessorKey: 'description',
    header: 'Descripción',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-muted-foreground block max-w-md whitespace-normal">
        {row.original.description ?? '—'}
      </span>
    ),
  },
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => <RoleRowActions id={row.original.id} />,
  },
];

function RoleRowActions({ id }: { id: string }) {
  const { mutate: deleteRole, isPending } = useDeleteRole();

  return (
    <RowActions
      viewHref={`/roles/${id}`}
      onDelete={() => deleteRole(id)}
      deleteTitle="¿Eliminar rol?"
      deleteDescription="Los usuarios con este rol perderán sus permisos asociados."
      isDeleting={isPending}
    />
  );
}
