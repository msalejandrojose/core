/** Dónde se guarda cada dato de cada uno. */
export const PERSON = {
  1: {
    name: 'partnerAName',
    lastName: 'partnerALastName',
    email: 'contactEmail',
    phone: 'contactPhone',
  },
  2: {
    name: 'partnerBName',
    lastName: 'partnerBLastName',
    email: 'partnerBEmail',
    phone: 'partnerBPhone',
  },
} as const;
export type PersonKey = (typeof PERSON)[1 | 2][keyof (typeof PERSON)[1 | 2]];
