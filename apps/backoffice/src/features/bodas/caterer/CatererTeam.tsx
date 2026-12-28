import { Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { fieldClass } from '../components/kit';
import { formatDateTime, personName } from '../format';
import {
  useCatererMembers,
  useInviteCatererMember,
  useRemoveCatererMember,
} from './api';

/**
 * Quién entra por un catering. Va dentro del formulario del proveedor, así que
 * no es otro formulario: Intro en el email invita, no guarda la ficha.
 */
export function CatererTeam({
  supplierId,
  name,
  email: contact,
  canInvite,
}: {
  supplierId: string;
  name: string;
  email: string | null;
  /** Si no, solo se puede quitar a quien tenía acceso de antes. */
  canInvite: boolean;
}) {
  const { data: members, isLoading } = useCatererMembers(supplierId);
  const invite = useInviteCatererMember(supplierId);
  const remove = useRemoveCatererMember(supplierId);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const send = () => {
    if (!email.trim() || invite.isPending) return;
    invite.mutate(
      { email: email.trim(), firstName: firstName.trim() || null },
      {
        onSuccess: () => {
          setEmail('');
          setFirstName('');
        },
      },
    );
  };
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    send();
  };

  if (!canInvite && !members?.length) return null;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-bold">
          {canInvite ? 'Personas con acceso' : 'Personas que tenían acceso'}
        </h3>
        <p className="text-muted-foreground text-sm">
          {canInvite
            ? `Ven los menús, alergias, mesas y horarios de las bodas que lleva ${name}, sin presupuestos ni contactos de los invitados. El catering de cada boda se elige en «Editar datos» de la boda.`
            : 'El catering ya no entra con su cuenta: los menús y las alergias los lleva la finca. Estas personas tenían acceso y ahora no pueden entrar.'}
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-12" />
      ) : (
        members &&
        members.length > 0 && (
          <ul className="flex flex-col divide-y rounded-xl border text-sm">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {personName(m)}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {m.email} ·{' '}
                    {m.lastLoginAt
                      ? `entró ${formatDateTime(m.lastLoginAt)}`
                      : 'aún no ha entrado'}
                  </span>
                </span>
                {canInvite && !m.lastLoginAt && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={invite.isPending}
                    onClick={() => invite.mutate({ email: m.email })}
                  >
                    Reenviar
                  </Button>
                )}
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar acceso a ${personName(m)}`}
                    >
                      <Trash2 />
                    </Button>
                  }
                  title="¿Quitar el acceso?"
                  description={`${personName(m)} dejará de ver las bodas de ${name}.`}
                  destructiveLabel="Quitar acceso"
                  isPending={remove.isPending}
                  onConfirm={() => remove.mutate(m.userId)}
                />
              </li>
            ))}
          </ul>
        )
      )}
      {canInvite && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="email"
            aria-label="Email de la persona del catering"
            placeholder={contact ?? 'cocina@catering.es'}
            className={fieldClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={onEnter}
          />
          <Input
            aria-label="Nombre de la persona del catering"
            placeholder="Nombre"
            className={`${fieldClass} sm:w-44`}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            onKeyDown={onEnter}
          />
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={!email.trim() || invite.isPending}
            onClick={send}
          >
            <UserPlus /> {invite.isPending ? 'Enviando…' : 'Dar acceso'}
          </Button>
        </div>
      )}
    </div>
  );
}
