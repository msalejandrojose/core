import { type ReactNode, useState } from 'react';
import { CreateDialog } from '@/components/dialogs/CreateDialog';
import { Label } from '@/components/ui/label';
import { useConvertLead } from '../hooks/use-lead-mutations';
import { UserSelect } from './UserSelect';

interface Props {
  leadId: string;
  trigger: ReactNode;
}

export function ConvertLeadDialog({ leadId, trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState('');
  const convert = useConvertLead(leadId);

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) setUserId('');
  };

  const submit = () => {
    if (!userId) return;
    convert.mutate({ userId }, { onSuccess: () => close(false) });
  };

  return (
    <CreateDialog
      trigger={trigger}
      title="Pasar a cliente"
      description="Lo marca como ganado y lo une a su cuenta de usuario, que ya tiene que existir."
      open={open}
      onOpenChange={close}
      onSubmit={submit}
      isPending={convert.isPending}
      submitLabel="Pasar a cliente"
    >
      <div className="space-y-1.5">
        <Label>Usuario vinculado</Label>
        <UserSelect
          value={userId}
          onChange={setUserId}
          placeholder="Selecciona el usuario creado"
        />
      </div>
    </CreateDialog>
  );
}
