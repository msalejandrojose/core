import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import { useTrashWedding } from './api';
import { LegalDialog } from './dialogs';

/** Retira la boda a la papelera, desde su ficha. */
export function TrashButton({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const trash = useTrashWedding();
  const navigate = useNavigate();
  return (
    <>
      <Button
        variant="ghost"
        className="text-muted-foreground h-10 rounded-[10px]"
        onClick={() => setOpen(true)}
      >
        <Trash2 /> Retirar boda
      </Button>
      {open && (
        <LegalDialog
          title={`¿Retirar ${title}?`}
          description="Deja de verse para todos, también para la pareja y la finca, y la fecha queda libre. La puedes restaurar desde Legal, en la papelera."
          onClose={() => setOpen(false)}
        >
          <Field label="Motivo (opcional)">
            <Input
              className={fieldClass}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={trash.isPending}
              onClick={() =>
                trash.mutate(
                  { id, reason },
                  { onSuccess: () => navigate('/bodas', { replace: true }) },
                )
              }
            >
              Retirar boda
            </Button>
          </DialogFooter>
        </LegalDialog>
      )}
    </>
  );
}
