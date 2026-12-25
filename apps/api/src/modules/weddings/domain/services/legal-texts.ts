// Borradores de los textos legales. Son el punto de partida: se editan y se
// publican desde la pantalla Legal, y antes de publicarlos los tiene que
// revisar un abogado. Los huecos ({{titular}}…) se rellenan con los datos del
// titular (ver `legal.ts`).
//
// Dicen solo lo que la aplicación hace de verdad: si cambia qué se guarda, con
// quién se comparte o cuándo se borra, hay que cambiarlos también.

import type { LegalKind } from './legal';

export const DEFAULT_LEGAL_TEXTS: Record<LegalKind, string> = {
  TERMS: `Estas condiciones regulan el uso de Unaly, la herramienta con la que parejas, organizadores, fincas y caterings preparan una boda. Al aceptarlas, te comprometes a cumplirlas.

## Quién presta el servicio
Unaly es un servicio de {{titular}}, con NIF {{nif}} y domicilio en {{domicilio}}. Puedes escribirnos a {{email}}.

## Qué ofrece Unaly
Unaly permite organizar la lista de invitados, las invitaciones y confirmaciones, los menús, las mesas, las tareas, el cronograma, los presupuestos, los pagos, los documentos y los mensajes de una boda. No somos parte de los contratos que la pareja firme con la finca o con otros proveedores.

## Tu cuenta
- La cuenta es personal. Entras con un enlace que enviamos a tu email o con los medios de acceso que tengas activados: no los compartas.
- Los datos que nos das tienen que ser ciertos y estar al día.
- Si crees que alguien ha entrado en tu cuenta, avísanos cuanto antes.
- Para tener cuenta hay que ser mayor de edad.

## Datos de otras personas
Si añades datos de invitados, proveedores o personal, tienes que poder hacerlo y haberles informado. No añadas datos que no hagan falta para la boda. Apunta alergias u otras necesidades de salud solo si la persona está de acuerdo.

## Uso correcto
- No uses Unaly para nada ilegal ni para enviar mensajes no deseados.
- No intentes entrar en bodas, fincas o cuentas que no son tuyas.
- No subas archivos con virus o que no tengas derecho a compartir.
Podemos suspender una cuenta que incumpla estas condiciones, avisando antes siempre que sea posible.

## Contenido que subes
Lo que subes sigue siendo tuyo. Nos das permiso para guardarlo y mostrarlo a las personas de tu boda, solo para prestar el servicio.

## Asistente con inteligencia artificial
Si usas el asistente, ten en cuenta que puede equivocarse. Revisa lo que propone antes de darlo por bueno: no envía mensajes ni crea recordatorios sin tu confirmación. No sustituye la comprobación de las alergias con la finca y el catering.

## Alergias y menús
Unaly ayuda a reunir y comunicar las alergias, pero la elaboración segura de la comida corresponde a la finca y al catering. Confirma siempre con ellos los casos graves.

## Precio
Si un servicio tiene coste, verás el precio y lo que incluye antes de contratarlo.

## Disponibilidad y responsabilidad
Trabajamos para que Unaly funcione siempre, pero puede haber interrupciones por mantenimiento o por causas ajenas. Guarda una copia de lo imprescindible para el día de la boda. Nada de lo que dicen estas condiciones limita los derechos que la ley te reconoce como consumidor.

## Baja y borrado
Puedes dejar de usar Unaly y pedir la baja cuando quieras en {{email}}. Los datos de cada boda se borran {{conservacion}} después de celebrarse, como explica el texto de conservación y borrado.

## Cambios
Si cambiamos estas condiciones, te pediremos que aceptes la versión nueva la próxima vez que entres.

## Ley y tribunales
Se aplica la ley española. Los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}, o en los de tu domicilio si eres consumidor.
`,

  PRIVACY: `Aquí te contamos qué datos tratamos en Unaly, para qué, con quién los compartimos y cómo puedes decidir sobre ellos.

## Responsable
{{titular}}, NIF {{nif}}, {{domicilio}}. Para cualquier asunto de privacidad: {{email}}.

## Qué datos tratamos
- De las parejas: nombre, email, teléfono, fecha y lugar de la boda, tareas, presupuesto, pagos, documentos y mensajes.
- De los invitados: nombre, grupo, contacto, si asisten, si usan el autobús, menú, mesa y, si las indican, alergias, dieta, embarazo y otras necesidades de alimentación. Si crean una cuenta en la web de la boda, también su email y la contraseña, cifrada.
- Del álbum de fotos de la boda: el nombre que escribe quien sube fotos y las propias fotos, sin la ubicación.
- De las encuestas tras la boda: las notas y, si se escriben, los comentarios y el mensaje para la pareja. No guardamos la dirección IP ni el navegador.
- De fincas, proveedores y equipo: nombre, contacto profesional, turnos y mensajes.
- De uso: fecha de acceso, y dirección IP y navegador cuando se acepta un texto legal o se firma un documento.
Los datos de los invitados nos los da la pareja o el propio invitado al confirmar su asistencia.

## Para qué y con qué base legal
- Prestar el servicio y gestionar la boda: el contrato con la pareja, la finca o el organizador.
- Gestionar invitados y proveedores: el interés legítimo en organizar la celebración a la que están invitados o en la que trabajan.
- Álbum de fotos: el interés legítimo en compartir los recuerdos de la celebración. Quien salga en una foto puede pedir que se quite, y se oculta al momento.
- Encuestas y reseñas tras la boda: el interés legítimo en mejorar el servicio. Son voluntarias, y la pareja puede quitar su reseña cuando quiera.
- Alergias, embarazo y otras necesidades de salud: el consentimiento explícito de la persona. Es voluntario y se puede retirar en cualquier momento.
- Facturar y cumplir la ley: la obligación legal.
- Seguridad y prueba de las aceptaciones y firmas: el interés legítimo.
No vendemos datos, no hacemos publicidad con ellos y no tomamos decisiones automatizadas que te afecten.

## Quién los ve
- La pareja y el equipo organizador de la boda.
- La finca y el catering: solo lo que necesitan, como asistencia, menús, mesas y alergias. No ven el presupuesto de la pareja.
- Las fotos del álbum las ven la pareja y quien tenga su enlace. El equipo organizador, solo si la pareja quiere; la finca y el catering, no.
- La finca y el equipo organizador ven las notas de los invitados sin su nombre, y solo si han contestado al menos cinco. El mensaje para la pareja lo lee solo la pareja. Las reseñas de las fincas las publica la pareja y las ve cualquiera.
- Los proveedores que reciben un enlace del día de la boda ven el horario que les toca.
- Empresas que nos prestan servicios técnicos de alojamiento, almacenamiento y envío de email, con contrato y solo para eso.
- Si usas el asistente, la empresa que presta el modelo de inteligencia artificial recibe tu pregunta y los datos de la boda necesarios para contestarla.
- Si nos escribes por Instagram, puede contestarte un asistente con inteligencia artificial. La empresa que presta el modelo recibe lo que escribes en esa conversación. Puedes pedir que te conteste una persona.
- Administraciones y tribunales, cuando la ley obliga.

## Dónde se guardan
{{alojamiento}}
Si algún proveedor trata datos fuera del Espacio Económico Europeo, lo hace con las garantías que exige el Reglamento General de Protección de Datos, como las cláusulas contractuales tipo.

## Cuánto tiempo
Los invitados, mensajes, adjuntos y el resto del contenido de cada boda se borran {{conservacion}} después de celebrarse. El álbum de fotos dura seis meses. Las facturas se guardan el tiempo que pide la ley. Tienes el detalle en el texto de conservación y borrado.

## Tus derechos
Puedes pedir acceso a tus datos, corregirlos, borrarlos, limitar u oponerte a su uso y llevártelos, y retirar tu consentimiento. Los invitados pueden hacerlo desde el enlace de su invitación, y cualquiera puede escribir a {{email}}. Contestamos en un mes como máximo.
Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).

## Menores
Las cuentas son para mayores de edad. Los datos de niños invitados los da la persona adulta responsable de ellos.

## Almacenamiento en tu dispositivo
Unaly guarda en tu dispositivo solo lo necesario para mantener la sesión y funcionar. No usamos cookies de publicidad.

## Cambios
Si cambiamos esta política, te pediremos que aceptes la versión nueva al entrar.
`,

  NOTICE: `Información general de este sitio, conforme a la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico.

## Titular
- Titular: {{titular}}
- NIF: {{nif}}
- Domicilio: {{domicilio}}
- Email: {{email}}

## Uso del sitio
Puedes visitar este sitio libremente. Tienes que usarlo de acuerdo con la ley y sin dañar su funcionamiento.

## Propiedad intelectual
La marca Unaly, el diseño, los textos y el código son del titular o se usan con permiso. No se pueden copiar ni reutilizar sin autorización.

## Enlaces
Si enlazamos a otros sitios, no respondemos de su contenido.

## Ley y tribunales
Se aplica la ley española. Los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}, o en los de tu domicilio si eres consumidor.
`,

  DPA: `Este acuerdo regula cómo la finca o el catering que lo firma (en adelante, el encargado) trata datos personales por cuenta de {{titular}} (en adelante, el responsable), conforme al artículo 28 del Reglamento General de Protección de Datos.

## Partes
- Responsable: {{titular}}, NIF {{nif}}, {{domicilio}}.
- Encargado: la finca o el catering que firma, con los datos que figuran junto a su firma.

## Objeto y duración
El encargado accede a los datos de las bodas que se celebran en sus instalaciones para preparar y servir el evento. El acuerdo dura mientras el encargado use Unaly.

## Datos y personas
- Personas: parejas, invitados y proveedores de cada boda.
- Datos: nombre, asistencia, grupo de edad, menú, mesa, y alergias, dieta, embarazo y otras necesidades de alimentación, que son datos de salud.

## Obligaciones del encargado
- Tratar los datos solo para preparar la boda y siguiendo las instrucciones del responsable.
- Dar acceso solo a las personas que lo necesiten, que tienen que guardar confidencialidad.
- Proteger los datos con medidas adecuadas: cuentas personales, dispositivos con contraseña y copias en papel bajo control.
- No usarlos para otros fines ni comunicarlos a terceros, salvo al catering que sirve la boda.
- Ayudar al responsable a atender las peticiones de las personas y a cumplir sus obligaciones de seguridad.
- Avisar al responsable de cualquier brecha de seguridad sin demora y, como máximo, en 24 horas, en {{email}}.
- Poner a disposición del responsable la información necesaria para demostrar que cumple, y permitir auditorías.

## Catering y otros subencargados
Si el encargado es la finca, puede compartir con el catering de la boda los datos de menús y alergias que necesite. Tiene que haberle impuesto por escrito las mismas obligaciones, y responde de que las cumpla. Para cualquier otro subencargado hace falta autorización previa y por escrito del responsable.

## Al terminar
Pasados {{conservacion}} desde cada boda, el encargado destruye las copias que tenga, en papel o en archivos, salvo lo que la ley obligue a conservar.

## Ley y tribunales
Se aplica la ley española. Los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}.
`,

  RETENTION: `Guardamos los datos de cada boda solo el tiempo necesario. Este es el detalle.

## Datos de la boda
{{conservacion}} después de la boda borramos los invitados y sus alergias, las invitaciones, las mesas, los menús de la boda, las tareas, el cronograma, el presupuesto y los pagos, los documentos, los mensajes y sus adjuntos, y la web de la boda con sus fotos y las cuentas de los invitados, y las encuestas. También se borran las cuentas de la pareja, si no tienen otra boda.
De la boda queda una ficha con el nombre de la pareja, la fecha y la finca, para nuestro historial.

## Álbum de fotos
El álbum que llenan los invitados se borra seis meses después de la boda, con las fotos y los nombres de quien las subió. Avisamos a la pareja un mes y una semana antes. Hasta entonces se conservan también las cuentas de la pareja, para que pueda verlo y descargarlo.

## Reseñas de las fincas
La reseña que publica una pareja se queda en la página de la finca hasta que la pareja la quita o nos pide quitarla.

## Bodas retiradas
Una boda retirada deja de verse para todos. Se puede recuperar durante {{conservacion}}; después se elimina entera, también su álbum.

## Conversaciones con el asistente
Se borran cuando pasan {{conservacion}} sin usarse.

## Mensajes de Instagram
Lo que nos escribes por privado o en un comentario se borra de Unaly a los seis meses del último mensaje, o antes si nos lo pides. En Instagram se queda según sus normas.

## Lo que se guarda más tiempo
- Facturas: el tiempo que exige la ley, con los datos fiscales de quien las recibe.
- Prueba de haber aceptado las condiciones y registro de las peticiones de datos: mientras se nos pueda pedir cuentas por ello.

## Copias de seguridad
Lo borrado puede seguir un tiempo limitado en las copias de seguridad, que se sobrescriben solas y solo se usan para recuperar el servicio.

## Antes del plazo
Cualquier persona puede pedir que borremos sus datos antes, desde el enlace de su invitación o en {{email}}.
`,
};
