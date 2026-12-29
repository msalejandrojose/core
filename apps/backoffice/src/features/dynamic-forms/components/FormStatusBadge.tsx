import { Badge } from '@/components/ui/badge';
import { FORM_STATUS_LABELS, type FormStatus } from '../types';

const VARIANT: Record<FormStatus, 'success' | 'secondary' | 'warning'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'secondary',
};

export function FormStatusBadge({ status }: { status: FormStatus }) {
  return <Badge variant={VARIANT[status]}>{FORM_STATUS_LABELS[status]}</Badge>;
}
