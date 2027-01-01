import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { selectClass } from '../catering/dialogs';
import { fieldClass, Panel } from '../components/kit';
import { formatDay } from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  useErasableVenues,
  useErasePerson,
  useEraseVenue,
  useFindPerson,
} from './api';

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Lo que no va con una boda y nadie borra solo: emails, cuentas y fincas. */
export function ErasurePanel() {
  return (
    <Panel title="Borrar a una persona o una finca">
      <p className="text-muted-foreground -mt-2 text-[13px]">
        Los emails que dejan en la web, las cuentas sin boda y las fincas no se
        borran solos. No se puede deshacer.
      </p>
      <PersonForm />
      <VenueForm />
    </Panel>
  );
}

function PersonForm() {
  const [email, setEmail] = useState('');
  const find = useFindPerson();
  const erase = useErasePerson();
  const found = find.data;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (email.trim()) find.mutate(email.trim());
  }

  const account = found?.account;
  const items = found
    ? [
        found.leads.length > 0 &&
          `${count(found.leads.length, 'contacto', 'contactos')} de la web, desde el ${formatDay(found.leads[0].createdAt)}`,
        found.visits > 0 &&
          `Su email en ${count(found.visits, 'visita pedida', 'visitas pedidas')} a fincas`,
        account &&
          !account.blocked &&
          `Su cuenta${account.name ? ` (${account.name})` : ''}, creada el ${formatDay(account.createdAt)}`,
      ].filter((x): x is string => !!x)
    : [];

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-[1_1_220px]">
          <Field label="Email de la persona">
            <Input
              type="email"
              required
              className={fieldClass}
              value={email}
              maxLength={255}
              onChange={(e) => {
                setEmail(e.target.value);
                find.reset();
              }}
            />
          </Field>
        </div>
        <Button type="submit" variant="outline" disabled={find.isPending}>
          Buscar
        </Button>
      </form>
      {found && (
        <div role="status" className="flex flex-col gap-2 text-sm">
          {items.length > 0 ? (
            <ul className="list-disc pl-5">
              {items.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          ) : (
            !account?.blocked && <p>No hay nada que borrar de ese email.</p>
          )}
          {account?.blocked && <p>{account.blocked}</p>}
          {found.offers > 0 && (
            <p className="text-muted-foreground text-[13px]">
              Tiene {count(found.offers, 'presupuesto', 'presupuestos')} de
              fincas. Son de la finca: los borra ella o su plazo.
            </p>
          )}
          {items.length > 0 && (
            <ConfirmDialog
              trigger={
                <Button
                  variant="destructive"
                  className="self-start"
                  disabled={erase.isPending}
                >
                  Borrar
                </Button>
              }
              title={`¿Borrar los datos de ${found.email}?`}
              description={`Se borra: ${items.join('; ')}. No se puede deshacer y no se le avisa: contéstale tú si lo ha pedido.`}
              destructiveLabel="Borrar"
              isPending={erase.isPending}
              onConfirm={() =>
                erase.mutate(found.email, {
                  onSuccess() {
                    setEmail('');
                    find.reset();
                  },
                })
              }
            />
          )}
        </div>
      )}
    </div>
  );
}

function VenueForm() {
  const { data } = useErasableVenues();
  const erase = useEraseVenue();
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const venue = data?.find((v) => v.id === id);
  const matches = !!venue && name.trim() === venue.name.trim();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (venue && matches)
      erase.mutate(venue.id, {
        onSuccess() {
          setId('');
          setName('');
        },
      });
  }

  if (!data?.length) return null;
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t pt-4">
      <Field label="Finca">
        <select
          className={cn(selectClass, 'w-full')}
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setName('');
          }}
        >
          <option value="">Elige una finca</option>
          {data.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
              {v.isActive ? '' : ' (desactivada)'}
            </option>
          ))}
        </select>
      </Field>
      {venue &&
        (venue.weddings > 0 ? (
          <p className="text-sm">
            Tiene {count(venue.weddings, 'boda', 'bodas')} con datos. Retíralas
            y elimínalas antes, o espera a que pase su plazo.
          </p>
        ) : (
          <>
            <p className="text-sm leading-relaxed">
              Se borran la finca, sus menús, presupuestos, reseñas, turnos y
              acuerdo firmado
              {venue.members > 0 &&
                `, y ${venue.members === 1 ? 'la cuenta de su equipo' : `las ${venue.members} cuentas de su equipo`} si no tienen otro acceso`}
              . Las facturas se guardan. Descarga antes lo que tengas que
              conservar. Escribe <strong>{venue.name}</strong> para confirmarlo.
            </p>
            <Input
              aria-label="Nombre de la finca"
              className={fieldClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              type="submit"
              variant="destructive"
              className="self-start"
              disabled={!matches || erase.isPending}
            >
              {erase.isPending ? 'Borrando…' : 'Borrar la finca'}
            </Button>
          </>
        ))}
    </form>
  );
}
