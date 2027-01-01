import { useRef, useState } from 'react';
import {
  IonButton,
  IonCheckbox,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
} from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { useForm, useSave } from './form';
import { apiMessage } from './format';
import { FormModal } from './FormModal';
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
  type SheetGroup,
} from './guest-sheet';
import { Muted } from './ui';
import { useMyWedding } from './use-my-wedding';

const ACCEPT =
  '.xlsx,.xlsm,.csv,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface Props {
  weddingId: string;
  onAdded: () => void;
}

/** Subir los invitados desde un Excel: se revisa antes de guardar. */
export function GuestSheetModal({
  isOpen,
  onClose,
  ...props
}: Props & { isOpen: boolean; onClose: () => void }) {
  return (
    <FormModal isOpen={isOpen} title="Subir un Excel" onClose={onClose}>
      <Upload {...props} />
    </FormModal>
  );
}

function Upload({ weddingId, onAdded }: Props) {
  const { close, dirty } = useForm();
  const { saving, problem, setProblem, run } = useSave();
  const [reading, setReading] = useState(false);
  const [file, setFile] = useState('');
  const [sheet, setSheet] = useState<GuestSheet | null>(null);
  const [choices, setChoices] = useState<SheetChoices>(noChoices);
  const picker = useRef<HTMLInputElement>(null);

  async function read(picked: File) {
    const form = new FormData();
    form.append('file', picked);
    setReading(true);
    setProblem('');
    try {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/guest-groups/read-file',
        {
          params: { path: { id: weddingId } },
          body: {} as never,
          bodySerializer: () => form,
        },
      );
      if (error || !data) {
        setProblem(apiMessage(error, 'No se pudo leer el archivo'));
        return;
      }
      dirty();
      setFile(picked.name);
      setChoices(noChoices);
      setSheet(data);
    } catch {
      setProblem('Sin conexión: no se ha leído. Probad otra vez.');
    } finally {
      setReading(false);
    }
  }

  const groups = sheet ? chosenGroups(sheet, choices) : [];
  const people = countPeople(groups);
  const save = () =>
    void run(
      () =>
        apiClient.POST('/weddings/{id}/guest-groups/import', {
          params: { path: { id: weddingId } },
          body: { groups },
        }),
      `${many(people, 'invitado añadido', 'invitados añadidos')}`,
      () => {
        close();
        onAdded();
      },
    );

  const pick = (
    <IonButton
      expand="block"
      fill={sheet ? 'clear' : 'solid'}
      disabled={reading || saving}
      onClick={() => picker.current?.click()}
    >
      {reading ? (
        <>
          <IonSpinner name="crescent" />
          <span className="sr-only">Leyendo</span>
        </>
      ) : sheet ? (
        'Elegir otro archivo'
      ) : (
        'Elegir archivo'
      )}
    </IonButton>
  );

  return (
    <div className="bodas-form bodas-money-form">
      <input
        ref={picker}
        type="file"
        accept={ACCEPT}
        hidden
        aria-label="Archivo de invitados"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          // Que se pueda volver a elegir el mismo, ya corregido.
          e.target.value = '';
          if (picked) void read(picked);
        }}
      />
      {sheet ? (
        <>
          <Review
            file={file}
            sheet={sheet}
            choices={choices}
            onChange={setChoices}
          />
          <div role="alert" className="bodas-problem">
            {problem}
          </div>
          <div className="bodas-sheet-end">
            <IonButton
              expand="block"
              disabled={!people || saving || reading}
              onClick={save}
            >
              {saving ? (
                <IonSpinner name="crescent" />
              ) : (
                `Añadir ${many(people, 'invitado')}`
              )}
            </IonButton>
            {pick}
          </div>
        </>
      ) : (
        <>
          <p style={{ margin: 0 }}>
            Sirve el que ya tengáis, sin cambiarlo. Antes de guardar veréis lo
            que se ha leído.
          </p>
          <div role="alert" className="bodas-problem">
            {problem}
          </div>
          {pick}
          <Muted>
            Excel (.xlsx) o CSV. Desde Google Sheets: Compartir y exportar,
            Enviar una copia, Excel. Cada columna, con su título encima: Nombre,
            Apellidos, Familia, Móvil, Email, Acompañante, Edad, Confirmado,
            Alergias o Notas. Solo hace falta el nombre.
          </Muted>
          <Muted>Incluid alergias solo de quien os haya dado permiso.</Muted>
        </>
      )}
    </div>
  );
}

function Review({
  file,
  sheet,
  choices,
  onChange,
}: {
  file: string;
  sheet: GuestSheet;
  choices: SheetChoices;
  onChange: (c: SheetChoices) => void;
}) {
  const my = useMyWedding();
  const [a, b] =
    my.status === 'ok'
      ? [my.wedding.partnerAName, my.wedding.partnerBName]
      : ['', ''];
  const groups = chosenGroups(sheet, choices);
  const missing = gaps(groups);
  const big = sheet.groups.flatMap((g, i) =>
    g.split && !choices.removed.has(i) ? [{ g, i }] : [],
  );
  return (
    <>
      <div>
        <div className="bodas-big" aria-live="polite">
          {many(countPeople(groups), 'persona')}{' '}
          <Muted>en {many(groups.length, 'invitación', 'invitaciones')}</Muted>
        </div>
        <Muted>
          {file}. Todavía no se ha guardado nada.
          {missing.length > 0 &&
            ` Hay ${missing.join(' y ')}: podéis completarlo después.`}
        </Muted>
      </div>

      <Chips
        legend="De parte de quién son"
        value={choices.side}
        options={[
          ['BOTH', 'Los dos'],
          ['PARTNER_A', a],
          ['PARTNER_B', b],
        ]}
        onChange={(side) => onChange({ ...choices, side })}
      />

      {sheet.existing.length > 0 && (
        <section>
          <h2 className="bodas-sheet-title">
            {many(sheet.existing.length, 'persona')} con el nombre de alguien
            que ya está
          </h2>
          <Muted>
            No se añaden, para no repetir. Marcad a quien sea otra persona.
          </Muted>
          {sheet.existing.map((g, i) => (
            <IonCheckbox
              key={i}
              className="bodas-sheet-check"
              labelPlacement="end"
              justify="start"
              checked={choices.again.has(i)}
              onIonChange={() =>
                onChange({ ...choices, again: toggled(choices.again, i) })
              }
            >
              Añadir a {g.name}
            </IonCheckbox>
          ))}
        </section>
      )}

      {big.map(({ g, i }) => {
        const n = g.guests?.length ?? 0;
        return n > GROUP_MAX ? (
          <Muted key={i}>
            {g.name} son {n}: tendrán una invitación cada uno.
          </Muted>
        ) : (
          <Chips
            key={i}
            legend={`${g.name} son ${n}. ¿Cuántas invitaciones?`}
            value={choices.whole.has(i) ? 'one' : 'each'}
            options={[
              ['each', 'Una cada uno'],
              ['one', 'Una para todos'],
            ]}
            onChange={(v) => {
              if ((v === 'one') !== choices.whole.has(i))
                onChange({ ...choices, whole: toggled(choices.whole, i) });
            }}
          />
        );
      })}

      {sheet.warnings.length > 0 && (
        <section>
          <h2 className="bodas-sheet-title">Conviene mirar</h2>
          <ul className="bodas-sheet-notes">
            {sheet.warnings.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {sheet.ignored.length > 0 && (
        <section>
          <h2 className="bodas-sheet-title">Columnas que no se han usado</h2>
          <Muted>{sheet.ignored.join(', ')}</Muted>
        </section>
      )}
      {sheet.missing.length > 0 && (
        <section>
          <h2 className="bodas-sheet-title">
            {many(sheet.missing.length, 'invitado')} que ya{' '}
            {sheet.missing.length === 1
              ? 'teníais no sale'
              : 'teníais no salen'}{' '}
            en el archivo
          </h2>
          <Muted>No se borra a nadie: {sheet.missing.join(', ')}.</Muted>
        </section>
      )}

      {sheet.groups.length > 0 && (
        <section>
          <h2 className="bodas-sheet-title">Lo que se ha leído</h2>
          <IonList lines="full">
            {sheet.groups.map((g, i) => {
              const off = choices.removed.has(i);
              return (
                <IonItem key={i} className="bodas-sheet-row">
                  <IonLabel
                    className="ion-text-wrap"
                    style={off ? { opacity: 0.5 } : undefined}
                  >
                    <strong
                      style={off ? { textDecoration: 'line-through' } : {}}
                    >
                      {g.name}
                    </strong>
                    <p>{describe(g)}</p>
                  </IonLabel>
                  <IonButton
                    slot="end"
                    fill="clear"
                    size="default"
                    aria-label={`${off ? 'Volver a añadir' : 'No añadir'} ${g.name}`}
                    onClick={() =>
                      onChange({
                        ...choices,
                        removed: toggled(choices.removed, i),
                      })
                    }
                  >
                    {off ? (
                      'Deshacer'
                    ) : (
                      <IonIcon slot="icon-only" icon={closeOutline} />
                    )}
                  </IonButton>
                </IonItem>
              );
            })}
          </IonList>
        </section>
      )}
    </>
  );
}

const AGE = { ADULT: '', CHILD: ' (niño/a)', BABY: ' (bebé)' };

const describe = (g: SheetGroup) =>
  [
    g.guests
      ?.map(
        (x) =>
          [x.firstName, x.lastName].filter(Boolean).join(' ') +
          AGE[x.ageGroup ?? 'ADULT'] +
          (x.rsvpStatus === 'DECLINED' ? ' (no viene)' : '') +
          (needsOf(x) ? ` [${needsOf(x)}]` : ''),
      )
      .join(', '),
    g.contactPhone,
    g.contactEmail,
    g.allowedPlusOnes && `+${g.allowedPlusOnes}`,
  ]
    .filter(Boolean)
    .join(' · ');

function Chips<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="bodas-chips">
      <legend>{legend}</legend>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </fieldset>
  );
}
