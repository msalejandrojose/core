import { Badge } from '@/components/ui/badge';
import { LEAD_STATUS_LABELS, type LeadStatus } from '../types';

const VARIANT: Record<
  LeadStatus,
  'info' | 'warning' | 'success' | 'secondary' | 'destructive'
> = {
  NEW: 'info',
  CONTACTED: 'warning',
  QUALIFIED: 'warning',
  PROPOSAL: 'warning',
  WON: 'success',
  LOST: 'destructive',
  UNQUALIFIED: 'secondary',
};

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <Badge variant={VARIANT[status]}>{LEAD_STATUS_LABELS[status]}</Badge>;
}
