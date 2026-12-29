import { Badge } from '@/components/ui/badge';
import { DELIVERY_STATUS_LABELS, type DeliveryStatus } from '../types';

const VARIANT: Record<
  DeliveryStatus,
  'success' | 'info' | 'warning' | 'secondary' | 'destructive'
> = {
  pending: 'secondary',
  sent: 'info',
  deferred: 'warning',
  delivered: 'success',
  opened: 'success',
  clicked: 'success',
  unsubscribed: 'secondary',
  spam: 'destructive',
  dropped: 'destructive',
  bounced: 'destructive',
  failed: 'destructive',
};

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  return <Badge variant={VARIANT[status]}>{DELIVERY_STATUS_LABELS[status]}</Badge>;
}
