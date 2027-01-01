// Alergias y dietas de la invitación, dichas igual en todas sus pantallas.
import type { Diet, RsvpView } from './rsvp';

export const list = (names: string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(names);

/** Los alérgenos llevan su nombre legal; aquí, como los llama la gente. */
const ALLERGEN_LABEL: Record<string, string> = {
  gluten: 'Gluten (celíacos)',
  'frutos-cascara': 'Frutos secos (nueces, almendras…)',
};
export const allergenName = (a: RsvpView['allergens'][number]) =>
  ALLERGEN_LABEL[a.code] ?? a.name;

export const DIETS: { value: Diet | null; label: string }[] = [
  { value: null, label: 'Como de todo' },
  { value: 'VEGETARIAN', label: 'Vegetariana' },
  { value: 'VEGAN', label: 'Vegana' },
  { value: 'PESCATARIAN', label: 'Pescetariana' },
];

/** Lo que la cocina tiene que saber de una persona, en líneas. */
export const dietLines = (
  view: RsvpView,
  g: RsvpView['guests'][number],
): string[] =>
  [
    g.allergenIds.length > 0 &&
      `Alergias: ${list(
        view.allergens
          .filter((a) => g.allergenIds.includes(a.id))
          .map((a) => allergenName(a).toLowerCase()),
      )}`,
    g.severeAllergy && 'La alergia es grave',
    g.diet &&
      `Dieta ${DIETS.find((d) => d.value === g.diet)!.label.toLowerCase()}`,
    g.isPregnant && 'Embarazo',
    g.dietaryNotes && `Indicaciones: ${g.dietaryNotes}`,
  ].filter((x): x is string => !!x);

/** ¿Falta que confirmen algo que apuntó otra persona? */
export const pendingDiets = (view: RsvpView) =>
  !view.isOver && view.guests.some((g) => g.healthPending);
