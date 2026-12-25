// Crea una boda de prueba nueva con sus invitados y usuarios. Se puede lanzar
// las veces que haga falta: cada una es independiente de las anteriores.
//
//   API_URL=http://localhost:3200 node datos-prueba.mjs

const API = process.env.API_URL ?? 'http://localhost:3200';
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) {
  console.error('Solo se crean datos de prueba en local.');
  process.exit(1);
}

const PASSWORD = 'unaly-demo-2026';
const stamp = Date.now().toString(36);
const mail = (who) => `${who}-${stamp}@unaly.test`;

async function call(token, method, path, body) {
  const res = await fetch(`${API}/v1${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const { accessToken: admin } = await call(null, 'POST', '/auth/login', {
  email: process.env.SEED_ADMIN_EMAIL ?? 'admin@core.dev',
  password: process.env.SEED_ADMIN_PASSWORD ?? 'admin-change-me',
});

const user = (who, firstName, lastName, userType) =>
  call(admin, 'POST', '/users', {
    email: mail(who),
    password: PASSWORD,
    firstName,
    lastName,
    userType,
  });
await user('novios', 'Lucía', 'Herrera', 'APP');
await user('finca', 'Gema', 'Olmo', 'BACKOFFICE');

const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const venue = await call(admin, 'POST', '/wedding-venues', {
  name: `Finca El Olivar ${stamp}`,
  email: mail('finca'),
  city: 'Toledo',
  maxCapacity: 220,
  commissionBps: 800,
});
await call(admin, 'POST', `/wedding-venues/${venue.id}/members`, {
  email: mail('finca'),
  firstName: 'Gema',
  lastName: 'Olmo',
  role: 'MANAGER',
});

const wedding = await call(admin, 'POST', '/weddings', {
  partnerAName: 'Lucía',
  partnerBName: 'Marcos',
  contactEmail: mail('novios'),
  date: day(170),
  estimatedGuests: 120,
  venueId: venue.id,
  inviteCouple: true,
  requestVenueHold: true,
});
await call(admin, 'PATCH', `/weddings/${wedding.id}`, {
  status: 'BOOKED',
  rsvpDeadline: day(120),
});
await call(admin, 'POST', `/weddings/${wedding.id}/tasks/default-plan`);

const guest = (firstName, lastName, extra) => ({ firstName, lastName, ...extra });
const groups = [
  {
    name: 'Familia García',
    side: 'PARTNER_A',
    contactName: 'Ana García',
    contactEmail: mail('ana'),
    contactPhone: '+34600000001',
    guests: [
      guest('Ana', 'García'),
      guest('Leo', 'García', { ageGroup: 'CHILD' }),
    ],
  },
  {
    name: 'Javier y Marta',
    side: 'PARTNER_B',
    contactName: 'Javier Soto',
    contactPhone: '+34600000002',
    allowedPlusOnes: 1,
    guests: [guest('Javier', 'Soto'), guest('Marta', 'Ruiz')],
  },
  {
    name: 'Tíos de Valencia (solo email)',
    side: 'PARTNER_B',
    contactName: 'Pilar Ferrer',
    contactEmail: mail('pilar'),
    guests: [guest('Pilar', 'Ferrer'), guest('Vicente', 'Ferrer')],
  },
  {
    name: 'Compañeros de trabajo (sin contacto)',
    side: 'PARTNER_A',
    guests: [guest('Rubén', 'Gil')],
  },
];
for (const g of groups)
  await call(admin, 'POST', `/weddings/${wedding.id}/guest-groups`, g);

const { groups: saved } = await call(
  admin,
  'GET',
  `/weddings/${wedding.id}/guests`,
);

console.log(
  JSON.stringify(
    {
      boda: wedding.id,
      finca: venue.name,
      contraseña: PASSWORD,
      organización: 'admin@core.dev / admin-change-me',
      novios: mail('novios'),
      gerenteFinca: mail('finca'),
      confirmaciones: Object.fromEntries(saved.map((g) => [g.name, g.rsvpUrl])),
    },
    null,
    2,
  ),
);
