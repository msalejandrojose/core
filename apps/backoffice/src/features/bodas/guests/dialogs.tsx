import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import {
  useAddGuest,
  useAllergens,
  useCreateGroup,
  useImportGroups,
  useUpdateGroup,
  useUpdateGuest,
  type Guest,
  type GuestGroup,
  type GuestList,
} from './api';
import { parseGuestList } from './model';

const selectClass =
  'border-input bg-card h-11 w-full rounded-[10px] border px-3 text-[15px]';

/** Vacío se leería como que no hay: hay que decir que no se puede ver. */
function Hidden({ children }: { children: string }) {
  return (
    <p className="bg-muted text-body m-0 rounded-[10px] px-3.5 py-3 text-sm sm:col-span-2">
      {children} están ocultos para tu rol. Al guardar no se cambian.
    </p>
  );
}

// ── Grupo ────────────────────────────────────────────────────────────────

export function GroupDialog({
  weddingId,
  w,
  group,
  canSeeContacts,
  onClose,
}: {
  weddingId: string;
  w: WeddingDetail;
  group: GuestGroup | null;
  canSeeContacts: boolean;
  onClose: () => void;
}) {
  const create = useCreateGroup(weddingId);
  const hideContacts = !!group && !canSeeContacts;
  const update = useUpdateGroup(weddingId);
  const [f, setF] = useState({
    name: group?.name ?? '',
    side: group?.side ?? 'BOTH',
    contactName: group?.contactName ?? '',
    contactPhone: group?.contactPhone ?? '',
    contactEmail: group?.contactEmail ?? '',
    allowedPlusOnes: String(group?.allowedPlusOnes ?? 0),
    people: '',
  });
  const pending = create.isPending || update.isPending;

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim(),
      side: f.side,
      contactName: f.contactName.trim() || null,
      // Al editar sin poder verlos llegan vacíos: no se mandan.
      ...(hideContacts
        ? {}
        : {
            contactPhone: f.contactPhone.trim() || null,
            contactEmail: f.contactEmail.trim() || null,
          }),
      allowedPlusOnes: Number(f.allowedPlusOnes) || 0,
    };
    if (group) {
      update.mutate({ id: group.id, body }, { onSuccess: onClose });
      return;
    }
    const parsed = parseGuestList(
      `${body.name}: ${f.people.split(/\r?\n/).filter(Boolean).join(', ')}`,
    );
    const guests = f.people.trim() ? (parsed[0]?.group?.guests ?? []) : [];
    create.mutate({ ...body, guests }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {group ? `Editar ${group.name}` : 'Nuevo grupo'}
          </DialogTitle>
          <DialogDescription>
            Una familia o grupo de amigos que recibe una sola invitación y
            confirma con su enlace.
          </DialogDescription>
        </DialogHeader>
        <form
          id="group-form"
          onSubmit={submit}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Field label="Nombre del grupo">
              <Input
                required
                autoFocus
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="Familia Ortega"
                className={fieldClass}
              />
            </Field>
          </div>
          <Field label="De parte de">
            <select
              value={f.side}
              onChange={(e) =>
                setF({ ...f, side: e.target.value as typeof f.side })
              }
              className={selectClass}
            >
              <option value="PARTNER_A">{w.partnerAName}</option>
              <option value="PARTNER_B">{w.partnerBName}</option>
              <option value="BOTH">Los dos</option>
            </select>
          </Field>
          <Field label="Acompañantes que pueden traer">
            <Input
              type="number"
              min={0}
              max={10}
              value={f.allowedPlusOnes}
              onChange={(e) => setF({ ...f, allowedPlusOnes: e.target.value })}
              className={fieldClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Persona de contacto">
              <Input
                value={f.contactName}
                onChange={(e) => setF({ ...f, contactName: e.target.value })}
                className={fieldClass}
              />
            </Field>
          </div>
          {hideContacts ? (
            <Hidden>El móvil y el email del grupo</Hidden>
          ) : (
            <>
              <Field label="Móvil (para WhatsApp)">
                <Input
                  type="tel"
                  value={f.contactPhone}
                  onChange={(e) => setF({ ...f, contactPhone: e.target.value })}
                  placeholder="600 111 222"
                  className={fieldClass}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={f.contactEmail}
                  onChange={(e) => setF({ ...f, contactEmail: e.target.value })}
                  className={fieldClass}
                />
              </Field>
            </>
          )}
          {!group && (
            <div className="sm:col-span-2">
              <Field label="Personas (una por línea)">
                <Textarea
                  rows={4}
                  value={f.people}
                  onChange={(e) => setF({ ...f, people: e.target.value })}
                  placeholder={'Isabel Ortega\nLucas Ortega (niño)'}
                  className="rounded-[10px] text-[15px]"
                />
              </Field>
            </div>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="group-form"
            disabled={pending || !f.name.trim()}
          >
            {pending ? 'Guardando…' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Invitado ─────────────────────────────────────────────────────────────

export function GuestDialog({
  weddingId,
  group,
  guest,
  sees,
  onClose,
}: {
  weddingId: string;
  group: GuestGroup;
  guest: Guest | null;
  sees: Pick<GuestList, 'canSeeContacts' | 'canSeeDiets'>;
  onClose: () => void;
}) {
  const add = useAddGuest(weddingId);
  const hideContacts = !!guest && !sees.canSeeContacts;
  const hideDiets = !!guest && !sees.canSeeDiets;
  const update = useUpdateGuest(weddingId);
  const { data: allergens } = useAllergens();
  const [f, setF] = useState({
    firstName: guest?.firstName ?? '',
    lastName: guest?.lastName ?? '',
    ageGroup: guest?.ageGroup ?? 'ADULT',
    rsvpStatus: guest?.rsvpStatus ?? 'PENDING',
    allergenIds: guest?.allergens.map((a) => a.id) ?? [],
    dietaryNotes: guest?.dietaryNotes ?? '',
    diet: (guest?.diet ?? '') as NonNullable<Guest['diet']> | '',
    isPregnant: guest?.isPregnant ?? false,
    severeAllergy: guest?.severeAllergy ?? false,
    needsBus: guest?.needsBus ?? false,
    email: guest?.email ?? '',
    phone: guest?.phone ?? '',
    notes: guest?.notes ?? '',
  });
  const pending = add.isPending || update.isPending;

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim() || null,
      ageGroup: f.ageGroup,
      rsvpStatus: f.rsvpStatus,
      // Lo que no puede ver llega vacío: no se manda.
      ...(hideDiets
        ? {}
        : {
            allergenIds: f.allergenIds,
            dietaryNotes: f.dietaryNotes.trim() || null,
            diet: f.diet || null,
            isPregnant: f.isPregnant,
            severeAllergy: f.severeAllergy,
          }),
      needsBus: f.needsBus,
      ...(hideContacts
        ? {}
        : { email: f.email.trim() || null, phone: f.phone.trim() || null }),
      notes: f.notes.trim() || null,
    };
    if (guest) update.mutate({ id: guest.id, body }, { onSuccess: onClose });
    else add.mutate({ groupId: group.id, body }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {guest ? 'Ficha del invitado' : `Añadir a ${group.name}`}
          </DialogTitle>
          <DialogDescription>
            Puedes apuntar aquí la respuesta si te la dan por teléfono.
          </DialogDescription>
        </DialogHeader>
        <form
          id="guest-form"
          onSubmit={submit}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Nombre">
            <Input
              required
              autoFocus
              value={f.firstName}
              onChange={(e) => setF({ ...f, firstName: e.target.value })}
              className={fieldClass}
            />
          </Field>
          <Field label="Apellidos">
            <Input
              value={f.lastName}
              onChange={(e) => setF({ ...f, lastName: e.target.value })}
              className={fieldClass}
            />
          </Field>
          <Field label="Edad">
            <select
              value={f.ageGroup}
              onChange={(e) =>
                setF({ ...f, ageGroup: e.target.value as typeof f.ageGroup })
              }
              className={selectClass}
            >
              <option value="ADULT">Adulto</option>
              <option value="CHILD">Niño/a (menú infantil)</option>
              <option value="BABY">Bebé (sin cubierto)</option>
            </select>
          </Field>
          <Field label="Respuesta">
            <select
              value={f.rsvpStatus}
              onChange={(e) =>
                setF({
                  ...f,
                  rsvpStatus: e.target.value as typeof f.rsvpStatus,
                })
              }
              className={selectClass}
            >
              <option value="PENDING">Sin respuesta</option>
              <option value="ATTENDING">Asiste</option>
              <option value="DECLINED">No asiste</option>
            </select>
          </Field>
          {hideDiets && <Hidden>Sus alergias y su dieta</Hidden>}
          {!hideDiets && (
            <>
              {allergens && allergens.length > 0 && (
                <fieldset className="sm:col-span-2">
                  <legend className="mb-2 text-sm font-semibold">
                    Alergias
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {allergens.map((a) => {
                      const on = f.allergenIds.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setF({
                              ...f,
                              allergenIds: on
                                ? f.allergenIds.filter((x) => x !== a.id)
                                : [...f.allergenIds, a.id],
                            })
                          }
                          className={cn(
                            'min-h-9 rounded-full border px-3 text-[13px] font-semibold',
                            on
                              ? 'bg-foreground text-background border-foreground'
                              : 'bg-card text-body',
                          )}
                        >
                          {a.name}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-muted-foreground mt-2 mb-0 text-[13px]">
                    Apunta alergias solo si la persona ha dado permiso. Podrá
                    confirmarlas desde su invitación.
                  </p>
                </fieldset>
              )}
              <Field label="Dieta">
                <select
                  value={f.diet}
                  onChange={(e) =>
                    setF({ ...f, diet: e.target.value as typeof f.diet })
                  }
                  className={selectClass}
                >
                  <option value="">Come de todo</option>
                  <option value="VEGETARIAN">Vegetariana</option>
                  <option value="VEGAN">Vegana</option>
                  <option value="PESCATARIAN">Pescetariana</option>
                </select>
              </Field>
              <div className="flex flex-col justify-end gap-1 text-sm font-semibold">
                <label className="flex min-h-9 items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-primary size-5"
                    checked={f.severeAllergy}
                    onChange={(e) =>
                      setF({ ...f, severeAllergy: e.target.checked })
                    }
                  />
                  Su alergia es grave
                </label>
                <label className="flex min-h-9 items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-primary size-5"
                    checked={f.isPregnant}
                    onChange={(e) =>
                      setF({ ...f, isPregnant: e.target.checked })
                    }
                  />
                  Embarazo
                </label>
              </div>
              <div className="sm:col-span-2">
                <Field label="Otras intolerancias o indicaciones">
                  <Input
                    value={f.dietaryNotes}
                    onChange={(e) =>
                      setF({ ...f, dietaryNotes: e.target.value })
                    }
                    placeholder="Servir aparte, nada crudo…"
                    className={fieldClass}
                  />
                </Field>
              </div>
            </>
          )}
          {hideContacts ? (
            <Hidden>Su email y su teléfono</Hidden>
          ) : (
            <>
              <Field label="Email">
                <Input
                  type="email"
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Teléfono">
                <Input
                  type="tel"
                  value={f.phone}
                  onChange={(e) => setF({ ...f, phone: e.target.value })}
                  className={fieldClass}
                />
              </Field>
            </>
          )}
          <label className="flex items-center gap-2.5 text-sm font-medium sm:col-span-2">
            <input
              type="checkbox"
              checked={f.needsBus}
              onChange={(e) => setF({ ...f, needsBus: e.target.checked })}
              className="accent-primary size-4"
            />
            Usa el autobús
          </label>
          <div className="sm:col-span-2">
            <Field label="Notas internas">
              <Textarea
                rows={2}
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })}
                className="rounded-[10px] text-[15px]"
              />
            </Field>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="guest-form"
            disabled={pending || !f.firstName.trim()}
          >
            {pending ? 'Guardando…' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Importar ─────────────────────────────────────────────────────────────

export function ImportDialog({
  weddingId,
  onClose,
}: {
  weddingId: string;
  onClose: () => void;
}) {
  const importGroups = useImportGroups(weddingId);
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseGuestList(text), [text]);
  const ok = parsed.filter((p) => p.group);
  const errors = parsed.filter((p) => p.error);
  const people = ok.reduce((n, p) => n + (p.group?.guests?.length ?? 0), 0);

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pegar una lista de invitados</DialogTitle>
          <DialogDescription>
            Una línea por familia o grupo. Puedes copiarla de una hoja de
            cálculo o de una nota.
          </DialogDescription>
        </DialogHeader>
        <div className="bg-background text-body rounded-[10px] px-3.5 py-3 text-[13px] leading-relaxed">
          Familia Ortega: Isabel Ortega, Lucas Ortega (niño) | 612 448 901
          <br />
          Pedro Navarro | pedro.n@correo.es
          <br />
          Julia Serrano y Hugo Prieto | 699 120 455
        </div>
        <Textarea
          rows={9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pega aquí la lista"
          aria-label="Lista de invitados"
          className="rounded-[10px] text-[15px]"
        />
        {parsed.length > 0 && (
          <div className="text-sm">
            <p className="m-0 font-semibold">
              {ok.length} grupos y {people} personas listos para añadir.
            </p>
            {errors.length > 0 && (
              <ul className="text-primary mt-1 mb-0 list-disc pl-5">
                {errors.slice(0, 5).map((e) => (
                  <li key={e.line}>
                    Línea {e.line}: {e.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!ok.length || errors.length > 0 || importGroups.isPending}
            onClick={() =>
              importGroups.mutate(
                ok.map((p) => p.group!),
                { onSuccess: onClose },
              )
            }
          >
            {importGroups.isPending
              ? 'Añadiendo…'
              : `Añadir ${people} invitados`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
