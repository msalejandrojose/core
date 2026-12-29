import type { ColumnDef } from '@tanstack/react-table';
import { Link } from 'react-router-dom';
import { RowActions } from '@/components/data-table/RowActions';
import { Badge } from '@/components/ui/badge';
import type { WorkflowDefinitionRow } from './types';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { dateStyle: 'medium' });

export const columns: ColumnDef<WorkflowDefinitionRow>[] = [
  {
    accessorKey: 'name',
    header: 'Workflow',
    cell: ({ row }) => (
      <Link
        to={`/workflows/${encodeURIComponent(row.original.key)}`}
        className="font-medium hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: 'key',
    header: 'Código',
    cell: ({ row }) => (
      <code className="text-muted-foreground text-xs">{row.original.key}</code>
    ),
  },
  {
    accessorKey: 'version',
    header: 'Versión',
    cell: ({ row }) => (
      <span className="tabular-nums">v{row.original.version}</span>
    ),
  },
  {
    accessorKey: 'isActive',
    header: 'Estado',
    cell: ({ row }) =>
      row.original.isActive ? (
        <Badge variant="success">Activo</Badge>
      ) : (
        <Badge variant="secondary">Inactivo</Badge>
      ),
  },
  {
    accessorKey: 'triggerCount',
    header: 'Disparadores',
    cell: ({ row }) => (
      <span className="text-muted-foreground tabular-nums">
        {row.original.triggerCount}
      </span>
    ),
  },
  {
    accessorKey: 'stepCount',
    header: 'Pasos',
    cell: ({ row }) => (
      <span className="text-muted-foreground tabular-nums">
        {row.original.stepCount}
      </span>
    ),
  },
  {
    accessorKey: 'createdAt',
    header: 'Creado',
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {formatDate(row.original.createdAt)}
      </span>
    ),
  },
  {
    id: 'actions',
    enableSorting: false,
    cell: ({ row }) => {
      const key = encodeURIComponent(row.original.key);
      return (
        <RowActions viewHref={`/workflows/${key}`} editHref={`/workflows/${key}/editar`} />
      );
    },
  },
];
