import { Input } from '@/components/ui/input';
import { Field } from '../pages/NewWeddingPage';
import { fieldClass } from './kit';
import { PERSON, type PersonKey } from './person';

/** Todos los datos de una de las dos personas que se casan. */
export function PersonFields({
  n,
  values,
  errors = {},
  onChange,
  autoFocus,
}: {
  n: 1 | 2;
  values: Record<PersonKey, string>;
  errors?: Partial<Record<PersonKey, string>>;
  onChange: (key: PersonKey, value: string) => void;
  autoFocus?: boolean;
}) {
  const k = PERSON[n];
  const input = (key: PersonKey) => ({
    name: key,
    value: values[key],
    'aria-invalid': Boolean(errors[key]),
    onChange: (e: { target: { value: string } }) =>
      onChange(key, e.target.value),
    className: fieldClass,
  });
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 rounded-xl border p-4">
      <legend className="px-1.5 text-sm font-extrabold">Persona {n}</legend>
      <Field label="Nombre" error={errors[k.name]}>
        <Input
          {...input(k.name)}
          autoFocus={autoFocus}
          maxLength={120}
          required
          placeholder={n === 1 ? 'Por ejemplo, Irene' : 'Por ejemplo, Raúl'}
        />
      </Field>
      <Field label="Apellidos">
        <Input {...input(k.lastName)} maxLength={120} />
      </Field>
      <Field label="Email" error={errors[k.email]}>
        <Input
          {...input(k.email)}
          type="email"
          pattern="\S+@\S+\.\S+"
          title="Escribe el email completo, por ejemplo nombre@email.com"
          placeholder="nombre@email.com"
        />
      </Field>
      <Field label="Móvil" error={errors[k.phone]}>
        <Input
          {...input(k.phone)}
          type="tel"
          maxLength={30}
          placeholder="600 000 000"
        />
      </Field>
    </fieldset>
  );
}
