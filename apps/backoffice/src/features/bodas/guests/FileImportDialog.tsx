import { FileSpreadsheet, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { Segmented } from '../components/kit';
import { useImportGroups, useReadGuestFile } from './api';
import {
  chosenGroups,
  countPeople,
  gaps,
  GROUP_MAX,
  many,
  needsOf,
  noChoices,
  toggled,
  type GuestSheet,
  type SheetChoices,
} from './guest-sheet';
import { AGE_LABEL, guestName } from './model';

const ACCEPT =
  '.xlsx,.xlsm,.csv,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Subir la lista de invitados desde un Excel: se revisa antes de guardar. */
export function FileImportDialog({
  w,
  onClose,
}: {
  w: WeddingDetail;
  onClose: () => void;
}) {
  const read = useReadGuestFile(w.id);
  const importGroups = useImportGroups(w.id);
  const [choices, setChoices] = useState<SheetChoices>(noChoices);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const sheet = read.data;
  const groups = sheet ? chosenGroups(sheet, choices) : [];
  const people = countPeople(groups);

  function open(file: File | undefined) {
    if (!file) return;
    setChoices(noChoices);
    read.mutate(file);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[90svh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {sheet
              ? 'Revisa la lista antes de añadirla'
              : 'Subir un Excel de invitados'}
          </DialogTitle>
          <DialogDescription>
            {sheet
              ? `${read.variables?.name}. Todavía no se ha guardado nada.`
              : 'Sirve el que ya tengáis, sin cambiarlo. Antes de guardar se ve lo que se ha leído.'}
          </DialogDescription>
        </DialogHeader>
        <input
          ref={picker}
          type="file"
          accept={ACCEPT}
          hidden
          aria-label="Archivo de invitados"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Que se pueda volver a elegir el mismo, ya corregido.
            e.target.value = '';
            open(file);
          }}
        />
        {sheet ? (
          <Review w={w} sheet={sheet} choices={choices} onChange={setChoices} />
        ) : (
          <>
            <button
              type="button"
              disabled={read.isPending}
              onClick={() => picker.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                open(e.dataTransfer.files[0]);
              }}
              className={cn(
                'text-body flex min-h-40 flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed px-6 py-8 text-center text-sm',
                over ? 'border-primary bg-primary-soft' : 'hover:bg-secondary',
              )}
            >
              <FileSpreadsheet className="text-primary size-8" />
              <span className="text-foreground text-base font-bold">
                {read.isPending ? 'Leyendo…' : 'Elegir archivo'}
              </span>
              O arrástralo aquí. Excel (.xlsx) o CSV, también de Google Sheets.
            </button>
            {read.isError && (
              <p
                role="alert"
                className="text-primary m-0 text-sm font-semibold"
              >
                {read.error.message}
              </p>
            )}
            <p className="text-body m-0 text-[13px] leading-relaxed">
              Cada columna, con su título encima. Se reconocen: Nombre,
              Apellidos, Familia o Grupo, Móvil, Email, Acompañante, Edad,
              Confirmado, Alergias y Notas. Solo hace falta el nombre. Incluye
              alergias solo de quien haya dado permiso.
            </p>
          </>
        )}
        <DialogFooter>
          {sheet && (
            <Button
              variant="ghost"
              className="sm:mr-auto"
              onClick={() => picker.current?.click()}
            >
              Elegir otro archivo
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {sheet && (
            <Button
              disabled={!people || importGroups.isPending}
              onClick={() =>
                importGroups.mutate(groups, { onSuccess: onClose })
              }
            >
              {importGroups.isPending
                ? 'Añadiendo…'
                : `Añadir ${many(people, 'invitado')}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Review({
  w,
  sheet,
  choices,
  onChange,
}: {
  w: WeddingDetail;
  sheet: GuestSheet;
  choices: SheetChoices;
  onChange: (c: SheetChoices) => void;
}) {
  const groups = chosenGroups(sheet, choices);
  const big = sheet.groups.flatMap((g, i) =>
    g.split && !choices.removed.has(i) ? [{ g, i }] : [],
  );
  const missing = gaps(groups);
  return (
    <div className="-mx-1 grid min-h-0 content-start gap-5 overflow-y-auto px-1 text-sm">
      <div>
        <p className="m-0 text-lg font-bold" aria-live="polite">
          {many(countPeople(groups), 'persona')} en{' '}
          {many(groups.length, 'invitación', 'invitaciones')}
        </p>
        {missing.length > 0 && (
          <p className="text-body m-0">
            {missing.join(' y ')}. Se puede completar después.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-semibold">De parte de</span>
        <Segmented
          label="De parte de quién son"
          value={choices.side}
          onChange={(side) => onChange({ ...choices, side })}
          options={[
            { value: 'BOTH', label: 'Los dos' },
            { value: 'PARTNER_A', label: w.partnerAName },
            { value: 'PARTNER_B', label: w.partnerBName },
          ]}
        />
      </div>

      {sheet.existing.length > 0 && (
        <Block
          title={`${many(sheet.existing.length, 'persona')} con el nombre de alguien que ya está`}
        >
          <p className="text-body m-0">
            No se añaden, para no repetir. Marca a quien sea otra persona.
          </p>
          <ul className="m-0 mt-1 list-none p-0">
            {sheet.existing.map((g, i) => (
              <li key={i}>
                <label className="flex min-h-11 items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="accent-primary size-5"
                    checked={choices.again.has(i)}
                    onChange={() =>
                      onChange({ ...choices, again: toggled(choices.again, i) })
                    }
                  />
                  <span>
                    Añadir a <b>{g.name}</b>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {big.length > 0 && (
        <Block title="Grupos grandes">
          <p className="text-body m-0">
            Cada invitación tiene un solo enlace para contestar por todos.
          </p>
          {big.map(({ g, i }) => (
            <div
              key={i}
              className="mt-2 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                <b>{g.name}</b> · {many(g.guests?.length ?? 0, 'persona')}
              </span>
              {(g.guests?.length ?? 0) > GROUP_MAX ? (
                <span className="text-body">Una invitación cada uno</span>
              ) : (
                <Segmented
                  label={`Invitaciones de ${g.name}`}
                  value={choices.whole.has(i) ? 'one' : 'each'}
                  onChange={(v) => {
                    if ((v === 'one') !== choices.whole.has(i))
                      onChange({
                        ...choices,
                        whole: toggled(choices.whole, i),
                      });
                  }}
                  options={[
                    { value: 'each', label: 'Una cada uno' },
                    { value: 'one', label: 'Una para todos' },
                  ]}
                />
              )}
            </div>
          ))}
        </Block>
      )}

      {sheet.warnings.length > 0 && (
        <Block title="Conviene mirar">
          <ul className="text-body m-0 list-disc space-y-1 pl-5">
            {sheet.warnings.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </Block>
      )}
      {sheet.ignored.length > 0 && (
        <Block title="Columnas que no se han usado">
          <p className="text-body m-0">{sheet.ignored.join(', ')}</p>
        </Block>
      )}
      {sheet.missing.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2.5 font-bold">
            {many(sheet.missing.length, 'invitado')} de la boda no{' '}
            {sheet.missing.length === 1 ? 'sale' : 'salen'} en este archivo
          </summary>
          <p className="text-body m-0">
            No se borra a nadie: {sheet.missing.join(', ')}.
          </p>
        </details>
      )}

      {sheet.groups.length > 0 && (
        <Block title="Lo que se ha leído">
          <ul className="m-0 list-none p-0">
            {sheet.groups.map((g, i) => {
              const off = choices.removed.has(i);
              return (
                <li key={i} className="flex items-center gap-2 border-t py-1.5">
                  <span className={cn('min-w-0 flex-1', off && 'opacity-50')}>
                    <b className={cn(off && 'line-through')}>{g.name}</b>
                    <span className="text-body block text-[13px]">
                      {[
                        g.guests
                          ?.map((x) =>
                            [
                              guestName({
                                firstName: x.firstName,
                                lastName: x.lastName ?? null,
                              }),
                              x.ageGroup &&
                                x.ageGroup !== 'ADULT' &&
                                `(${AGE_LABEL[x.ageGroup].toLowerCase()})`,
                              x.rsvpStatus === 'DECLINED' && '(no viene)',
                              needsOf(x) && `[${needsOf(x)}]`,
                            ]
                              .filter(Boolean)
                              .join(' '),
                          )
                          .join(', '),
                        g.contactPhone,
                        g.contactEmail,
                        g.allowedPlusOnes && `+${g.allowedPlusOnes}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size={off ? 'sm' : 'icon'}
                    className="min-h-11 min-w-11"
                    aria-label={`${off ? 'Volver a añadir' : 'No añadir'} ${g.name}`}
                    onClick={() =>
                      onChange({
                        ...choices,
                        removed: toggled(choices.removed, i),
                      })
                    }
                  >
                    {off ? 'Deshacer' : <X />}
                  </Button>
                </li>
              );
            })}
          </ul>
        </Block>
      )}
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="m-0 mb-1 text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}
