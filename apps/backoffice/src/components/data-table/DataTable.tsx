import {
  type Cell,
  type ColumnDef,
  type Header,
  type OnChangeFn,
  type SortingState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { AlertTriangle, Search } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DataTableEmptyState } from './DataTableEmptyState';
import { DataTablePagination } from './DataTablePagination';
import { DataTableSkeleton } from './DataTableSkeleton';
import type { DataTablePaginationConfig } from './types';

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  pagination: DataTablePaginationConfig;
  onSearch?: (value: string) => void;
  searchPlaceholder?: string;
  emptyMessage?: string;
  emptyCta?: ReactNode;
  toolbar?: ReactNode;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
}

export function DataTable<T>({
  data,
  columns,
  isLoading,
  isError,
  onRetry,
  pagination,
  onSearch,
  searchPlaceholder = 'Buscar…',
  emptyMessage = 'Sin resultados',
  emptyCta,
  toolbar,
  sorting,
  onSortingChange,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => onSearch?.(search), 300);
    return () => clearTimeout(t);
  }, [search, onSearch]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    state: { sorting: sorting ?? [] },
    onSortingChange,
    rowCount: pagination.mode === 'offset' ? pagination.pagination.total : undefined,
  });

  return (
    <div className="space-y-4">
      {(onSearch || toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onSearch ? (
            <div className="relative w-full sm:w-80">
              <Search
                size={14}
                className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2"
              />
              <Input
                className="bg-card h-11 rounded-[10px] pl-9"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          ) : (
            <div />
          )}
          {toolbar && (
            <div className="[&_[data-slot=select-trigger]]:bg-card [&_input]:bg-card flex flex-wrap items-center gap-2 [&_[data-slot=select-trigger]]:h-11 [&_[data-slot=select-trigger]]:w-auto [&_[data-slot=select-trigger]]:rounded-[10px] [&_input]:h-11 [&_input]:rounded-[10px]">
              {toolbar}
            </div>
          )}
        </div>
      )}

      {/* En el móvil, una ficha por fila: la tabla no cabe. */}
      <div className="flex flex-col gap-3 md:hidden">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-[18px]" />
          ))
        ) : isError ? (
          <LoadError onRetry={onRetry} />
        ) : table.getRowModel().rows.length === 0 ? (
          <div className="bg-card text-muted-foreground flex flex-col items-center gap-3 rounded-[18px] border px-6 py-12 text-center text-[15px]">
            {emptyMessage}
            {emptyCta}
          </div>
        ) : (
          table
            .getRowModel()
            .rows.map((row) => (
              <MobileRow
                key={row.id}
                cells={row.getVisibleCells()}
                headers={table.getFlatHeaders()}
              />
            ))
        )}
      </div>

      <div className="bg-card hidden overflow-hidden rounded-[18px] border md:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id}>
                    {h.isPlaceholder
                      ? null
                      : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <DataTableSkeleton columns={columns.length} rows={10} />
            ) : isError ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="h-48 text-center">
                  <LoadError onRetry={onRetry} />
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <DataTableEmptyState
                colSpan={columns.length}
                message={emptyMessage}
                cta={emptyCta}
              />
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination {...pagination} />
    </div>
  );
}

function LoadError({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="text-muted-foreground flex flex-col items-center gap-3 py-8">
      <AlertTriangle size={28} className="text-destructive/60" />
      <span className="text-[15px]">No hemos podido cargar los datos.</span>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

/** Una fila en el móvil: la primera columna de título y las demás debajo. */
function MobileRow<T>({
  cells,
  headers,
}: {
  cells: Cell<T, unknown>[];
  headers: Header<T, unknown>[];
}) {
  const actions = cells.find((c) => c.column.id === 'actions');
  const [first, ...rest] = cells.filter((c) => c !== actions);
  const render = (c: Cell<T, unknown>) =>
    flexRender(c.column.columnDef.cell, c.getContext());
  return (
    <div className="bg-card flex flex-col gap-2 rounded-[18px] border p-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-base font-bold break-words">
          {first && render(first)}
        </div>
        {actions && <div className="flex-none">{render(actions)}</div>}
      </div>
      <dl className="flex flex-col gap-1.5 text-[15px]">
        {rest.map((c) => {
          const header = headers.find((h) => h.column.id === c.column.id);
          return (
            <div key={c.id} className="flex justify-between gap-4">
              <dt className="text-muted-foreground flex-none">
                {header &&
                  flexRender(header.column.columnDef.header, header.getContext())}
              </dt>
              <dd className="min-w-0 text-right break-words">{render(c)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
