import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  CursorPaginationProps,
  DataTablePaginationConfig,
  OffsetPaginationProps,
} from './types';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export function DataTablePagination(props: DataTablePaginationConfig) {
  return props.mode === 'offset' ? (
    <OffsetPagination {...props} />
  ) : (
    <CursorPagination {...props} />
  );
}

function PageSizeSelect({
  limit,
  onLimitChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
}: {
  limit: number;
  onLimitChange: (limit: number) => void;
  pageSizeOptions?: number[];
}) {
  return (
    <div className="flex items-center gap-2">
      <span>Filas</span>
      <Select
        value={String(limit)}
        onValueChange={(v) => onLimitChange(Number(v))}
      >
        <SelectTrigger size="sm" className="w-20">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {pageSizeOptions.map((s) => (
            <SelectItem key={s} value={String(s)}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function OffsetPagination({
  pagination,
  onPageChange,
  onLimitChange,
  pageSizeOptions,
}: OffsetPaginationProps) {
  const { page, limit, total, totalPages } = pagination;

  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-sm">
      <span>
        {total} resultado{total !== 1 ? 's' : ''}
      </span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {onLimitChange && (
          <PageSizeSelect
            limit={limit}
            onLimitChange={onLimitChange}
            pageSizeOptions={pageSizeOptions}
          />
        )}
        <span>
          Página {page} de {totalPages}
        </span>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Primera página"
            className="hidden sm:inline-flex bg-card size-11 rounded-[10px] md:size-9"
            onClick={() => onPageChange(1)}
            disabled={page <= 1}
          >
            <ChevronsLeft size={14} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Página anterior"
            className="bg-card size-11 rounded-[10px] md:size-9"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeft size={14} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Página siguiente"
            className="bg-card size-11 rounded-[10px] md:size-9"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
          >
            <ChevronRight size={14} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Última página"
            className="hidden sm:inline-flex bg-card size-11 rounded-[10px] md:size-9"
            onClick={() => onPageChange(totalPages)}
            disabled={page >= totalPages}
          >
            <ChevronsRight size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
}

function CursorPagination({
  limit,
  hasMore,
  hasPrevious,
  onNext,
  onPrevious,
  onLimitChange,
  pageSizeOptions,
}: CursorPaginationProps) {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-end gap-4 text-sm">
      {onLimitChange && (
        <PageSizeSelect
          limit={limit}
          onLimitChange={onLimitChange}
          pageSizeOptions={pageSizeOptions}
        />
      )}
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon"
          aria-label="Página anterior"
          className="bg-card size-11 rounded-[10px] md:size-9"
          onClick={onPrevious}
          disabled={!hasPrevious}
        >
          <ChevronLeft size={14} />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Página siguiente"
          className="bg-card size-11 rounded-[10px] md:size-9"
          onClick={onNext}
          disabled={!hasMore}
        >
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}
