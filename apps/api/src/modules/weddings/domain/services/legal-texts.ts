// Borradores de los textos legales. Son el punto de partida: se editan y se
// publican desde la pantalla Legal, y antes de publicarlos los tiene que
// revisar un abogado. Los huecos ({{titular}}…) se rellenan con los datos del
// titular (ver `legal.ts`).
//
// Dicen solo lo que la aplicación hace de verdad: si cambia qué se guarda, con
// quién se comparte o cuándo se borra, hay que cambiarlos también.

import type { LegalKind } from './legal';

/**
 * Empresas que alojan los datos en producción (infra/terraform/envs/unaly-pro).
 * Se usa mientras no se escriba otra cosa en «Datos del titular».
 */
export const DEFAULT_HOSTING = `- Google Cloud: los servidores de la aplicación, en Bélgica.
- TiDB Cloud (PingCAP): la base de datos, en Fráncfort (Alemania).
- Cloudflare: las páginas web y los archivos, que se guardan en Europa occidental.
- Resend: el envío de emails, desde Estados Unidos.`;

export const DEFAULT_LEGAL_TEXTS: Record<LegalKind, string> = {
  TERMS: `Estas condiciones regulan el uso de Unaly, la herramienta con la que parejas y fincas preparan una boda. Al aceptarlas, te comprometes a cumplirlas.

## Quién presta el servicio
Unaly es un servicio de {{titular}}, con NIF {{nif}} y domicilio en {{domicilio}}. Para cualquier cosa, también si eres una autoridad, escríbenos a {{email}}, en español o en inglés.

## Qué ofrece Unaly
Unaly permite organizar la lista de invitados, las invitaciones y confirmaciones, los menús, las mesas, las tareas, el cronograma, los gastos y presupuestos, los acuerdos con proveedores, los pagos, los documentos y los mensajes de una boda. También la web de la boda, el álbum de fotos, la lista de regalos, las canciones y las encuestas.
No somos parte de los contratos que la pareja firme con la finca, el catering u otros proveedores, aunque los preparen o los firmen con Unaly.

## Tu cuenta
- La cuenta es personal. No compartas tus enlaces de acceso ni tu contraseña.
- Los datos que nos das tienen que ser ciertos y estar al día.
- Si crees que alguien ha entrado en tu cuenta, avísanos cuanto antes.
- Para tener cuenta hay que ser mayor de edad. Si la usas en nombre de una empresa, tienes que poder representarla.

## Datos de otras personas
Si añades datos de invitados, proveedores o personal, tienes que poder hacerlo y haberles informado. No añadas datos que no hagan falta para la boda. Apunta alergias u otras necesidades de salud solo si la persona te ha dado permiso, y pídele que las confirme desde su invitación. Si es menor de 14 años, el permiso lo da quien tiene su patria potestad o su tutela.
Esto vale también para las listas que subas desde un Excel. Revisa lo que se ha leído antes de guardarlo.
Tú decides qué mensajes se envían a tus invitados y respondes de lo que escribes en ellos.

## Fincas
Si usas Unaly para tu negocio, usa los datos de parejas e invitados solo para preparar y servir su boda. Se aplica además el acuerdo de encargo de tratamiento.
Los presupuestos, precios y condiciones que envías a las parejas son tuyos, y respondes de ellos.

## Uso correcto
- No uses Unaly para nada ilegal ni para enviar mensajes no deseados.
- No intentes entrar en bodas, fincas o cuentas que no son tuyas.
- No subas archivos con virus ni contenido que no tengas derecho a compartir, que insulte a alguien o que muestre a personas que no quieren salir.

## Contenido que subes
Lo que subes sigue siendo tuyo. Nos das permiso para guardarlo y mostrarlo a las personas que tú elijas o que forman parte de tu boda, solo para prestar el servicio y mientras esté en Unaly.

## Avisar de un contenido y retirarlo
Si ves en Unaly algo ilegal o que incumple estas condiciones, escríbenos a {{email}}. Dinos la dirección exacta donde está, por qué crees que no debería estar, tu nombre y tu email, y que lo que cuentas es cierto según lo que sabes. Si se trata de abusos a menores, no hace falta que digas quién eres.
Te confirmamos que lo hemos recibido. Una persona lo revisa y te contamos qué hemos decidido y qué puedes hacer si no estás de acuerdo.
Podemos retirar el contenido o suspender la cuenta. Si tenemos el contacto de quien lo subió, le explicamos el motivo a más tardar cuando lo hacemos. Puede pedir que lo revisemos en el mismo email o acudir a los tribunales.
En el álbum de fotos, cuando alguien pide quitar una foto, se oculta al momento y sin revisión previa. Después la pareja decide si la borra o la vuelve a mostrar. Si no estás de acuerdo, escríbenos.
Si vemos indicios de un delito que ponga en peligro a alguien, avisamos a las autoridades.

## Reseñas
Solo puede publicar la reseña de una finca la pareja que tiene en Unaly una boda en esa finca, desde el día siguiente a la boda y durante 30 días. Comprobamos que la escribe desde su cuenta, que la boda estaba asignada a esa finca, que la fecha ha pasado y que no consta cancelada. Publicamos las buenas y las malas. No pagamos por ellas ni damos nada a cambio.
La finca puede responder, pero no quitarla. Solo la retiramos si lo pide la pareja, si contiene insultos o datos de otras personas, o si alguien nos demuestra que la boda no se celebró allí o que la reseña es engañosa.

## Regalos
El dinero de los regalos va directamente de la cuenta de quien regala a la de la pareja. Unaly no lo recibe, no lo guarda y no cobra comisión: solo lleva la cuenta de lo que cada uno apunta. Comprueba siempre los datos antes de hacer un envío. Si hay un error, tendrás que resolverlo con tu banco y con la otra persona; te ayudaremos con lo que conste en Unaly.

## Firmas
Los documentos y presupuestos que se firman en Unaly usan una firma electrónica simple. Guardamos quién firma, cuándo, desde qué dirección IP y navegador, y una huella del documento. En los presupuestos guardamos también el DNI, el NIE o el pasaporte y el email, que comprobamos con un código. El contrato es entre la pareja y la finca.
Si un trámite exige otro tipo de firma, tendrás que hacerlo fuera de Unaly.

## Aceptar presupuestos y acuerdos
Aceptar un presupuesto en la app, sin firmarlo, avisa a la finca de que queréis seguir adelante. No es una firma ni reserva la fecha: la finca os dirá cómo hacerlo.
Los acuerdos con la finca y los proveedores dejan por escrito lo hablado. Guardamos qué se acordó, quién contestó y cuándo. No son una firma electrónica ni sustituyen al contrato, pero pueden servir como prueba de lo que dijo cada uno.

## Asistente con inteligencia artificial
El asistente, cuando está disponible, es un programa de inteligencia artificial, no una persona, y puede equivocarse. También puede contestarte una inteligencia artificial en la página de inicio y en Instagram, donde puedes pedir que te atienda una persona. Revisa lo que propone antes de darlo por bueno: no envía mensajes ni crea recordatorios sin tu confirmación. No sustituye la comprobación de las alergias con la finca y el catering.
También puede leer los presupuestos en PDF o foto que sube la pareja, si ella quiere. Puede leer algo mal: por eso enseña de dónde sale cada dato y la pareja lo revisa antes de guardarlo.

## Alergias y menús
Unaly ayuda a reunir y comunicar las alergias, pero la elaboración segura de la comida corresponde a la finca y al catering. Confirma siempre con ellos los casos graves.

## Precio
Hoy Unaly es gratis, y no pagas con tus datos: los usamos como explica la política de privacidad.
Si un servicio tiene coste, verás el precio con impuestos y lo que incluye antes de contratarlo. Nunca empezaremos a cobrarte algo que era gratis sin que lo aceptes antes.
Si contratas un servicio de pago como consumidor, tienes 14 días para desistir, con las condiciones y excepciones que marca la ley.

## Disponibilidad y responsabilidad
Trabajamos para que Unaly funcione siempre, pero puede haber interrupciones por mantenimiento o por causas ajenas. Guarda una copia de lo imprescindible para el día de la boda.
Respondemos de los daños que causemos por incumplir estas condiciones o la ley, también si Unaly pierde, cambia o muestra mal un dato por un fallo nuestro. La finca, los proveedores y los demás usuarios responden de lo que hacen y de los datos que escriben.
Si eres consumidor y Unaly no funciona como debe, puedes pedir que lo arreglemos y usar los demás derechos que te da la ley.
Nada de lo que dicen estas condiciones limita los derechos que la ley te reconoce como consumidor.

## Suspensión de la cuenta
Podemos suspender una cuenta si incumple estas condiciones de forma grave o repetida. Avisamos antes, explicamos el motivo y damos un plazo para corregirlo, salvo que haya que actuar con urgencia para proteger a otras personas. Puedes pedir que lo revisemos y una copia de tus datos.

## Baja y borrado
Puedes dejar de usar Unaly y pedir la baja cuando quieras en {{email}}. Los datos de cada boda se borran {{conservacion}} después de celebrarse, como explica el texto de conservación y borrado. Si dejáramos de ofrecer Unaly, te avisaríamos con tiempo para que guardes una copia.

## Cambios
Solo cambiaremos estas condiciones por un motivo justificado: un cambio en la ley, en la seguridad o en lo que ofrece Unaly. Te avisaremos por email al menos 30 días antes, con lo que cambia y desde cuándo, salvo que la ley o una urgencia de seguridad nos obligue a hacerlo antes.
Cuando empiece la versión nueva, te pediremos que la aceptes al entrar. Si no estás de acuerdo, puedes darte de baja sin coste y pedirnos una copia de tus datos en {{email}}.

## Ley y tribunales
Se aplica la ley española. Si eres consumidor, puedes acudir a los juzgados de tu domicilio. En los demás casos, los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}.
`,

  PRIVACY: `Aquí te contamos qué datos tratamos en Unaly, para qué, con quién los compartimos y cómo puedes decidir sobre ellos.

## Responsable
{{titular}}, NIF {{nif}}, {{domicilio}}. Para cualquier asunto de privacidad: {{email}}.
Las fincas son responsables de los datos que usan para dar su propio servicio, como sus presupuestos, su personal o la comida que preparan. En lo que guardan en Unaly para su negocio, nosotros actuamos por encargo suyo.

## Qué datos tratamos
- De quien nos deja su email en la web: el email, si es pareja o finca, lo que nos cuente y desde qué campaña ha llegado. Si pide una visita a una finca, también la fecha y la hora.
- De quien nos escribe por Instagram: su nombre de usuario y lo que nos escribe por privado o en un comentario.
- De quien habla con el asistente de la página de inicio: lo que escribe.
- De las parejas: nombre, apellidos, email y teléfono de cada uno, fecha y lugar de la boda, tareas, gastos, presupuestos, pagos, documentos y mensajes. A veces uno nos da los datos del otro. Si abren la lista de regalos, el titular y el número de cuenta, o el teléfono para Bizum.
- De los invitados: nombre, grupo, contacto, si son adultos o niños, si asisten, si usan el autobús, menú, mesa, el mensaje de su respuesta, las canciones que piden y los regalos que apuntan. Si las indican, también alergias, dieta, embarazo y otras necesidades de alimentación. Si crean una cuenta en la web de la boda, su email y la contraseña, cifrada.
- Del álbum de fotos de la boda: el nombre que escribe quien sube fotos y las propias fotos, sin la ubicación.
- De las encuestas tras la boda: las notas y, si se escriben, los comentarios y el mensaje para la pareja. En ellas no guardamos la dirección IP ni el navegador.
- De fincas, proveedores y equipo: nombre, contacto profesional, turnos, mensajes y datos de facturación.
- De los acuerdos con proveedores: lo acordado, el nombre de quien contesta, la fecha y sus comentarios.
- De otras personas que salen en presupuestos, documentos o mensajes: lo que ponga en ellos, como su nombre, contacto, NIF o cuenta bancaria.
- De quien firma un documento o un presupuesto: nombre, email, DNI si se pide, fecha, dirección IP y navegador.
- De uso: fecha de acceso, cambios que haces en una boda, registros técnicos de seguridad, y dirección IP y navegador cuando se acepta un texto legal.

## De dónde salen
Nos los das tú, o los apunta la pareja o quien organiza la boda. Los datos de un invitado los da la pareja, a mano o desde un Excel, él mismo al contestar la invitación u otra persona de su grupo.
Si entras con Google, Apple o Facebook, ellos nos dan tu nombre y tu email.

## Para qué y con qué base legal
- Prestar el servicio y gestionar la boda: el contrato con la pareja, la finca o el organizador.
- Gestionar invitados y proveedores, incluidas la web de la boda, los regalos y las canciones: el interés legítimo de la pareja y nuestro en organizar la celebración a la que están invitados o en la que trabajan.
- Alergias, dieta, embarazo y otras necesidades de salud: el consentimiento explícito de la persona. Es voluntario y se puede retirar en cualquier momento. Si las apunta la pareja, antes tiene que haberle pedido permiso, y la persona puede confirmarlas desde su invitación.
- Álbum de fotos: el interés legítimo en compartir los recuerdos de la celebración. Quien salga en una foto puede pedir que se quite, y se oculta al momento.
- Encuestas y reseñas tras la boda: el interés legítimo en mejorar el servicio y en que otras parejas puedan elegir. Son voluntarias, y la pareja puede quitar su reseña cuando quiera.
- Escribirte si nos dejas tu email en la web: tu consentimiento. Lo puedes retirar cuando quieras.
- Contestarte si nos escribes por Instagram: el interés legítimo en atender lo que nos preguntas.
- Facturar y cumplir la ley: la obligación legal.
- Seguridad y prueba de las aceptaciones y firmas: el interés legítimo en proteger el servicio y poder demostrar lo acordado.
Sin los datos marcados como obligatorios no podemos darte el servicio. No vendemos datos, no hacemos publicidad con ellos y no tomamos decisiones automatizadas que te afecten.

## Quién los ve
- La pareja y las personas de Unaly que administran el servicio (el equipo organizador).
- La finca: de la pareja, su nombre, su contacto y las notas de la boda. De los invitados, su nombre, su grupo, si asisten, si usan el autobús, su menú, su mesa, sus alergias y otras necesidades de alimentación, y el mensaje de su respuesta. No ve su email ni su teléfono, ni los gastos de la pareja.
- El catering: lo que la finca o la pareja le pasan para preparar la comida. No entra en Unaly.
- Cada proveedor: el acuerdo que le manda la pareja. Lo que contesta lo ve solo la pareja.
- Las fotos del álbum las ven la pareja y, si ella quiere, quien tenga su enlace. El equipo organizador, solo si la pareja le da permiso; la finca, no.
- La lista de regalos y la cuenta donde se reciben las ven la pareja y los invitados que entran con su cuenta. Lo que regala cada uno, solo la pareja.
- La finca y el equipo organizador ven las notas de los invitados sin su nombre, y solo si han contestado al menos cinco. El mensaje para la pareja lo lee solo la pareja. Las reseñas de las fincas las publica la pareja y las ve cualquiera.
- Los proveedores que reciben un enlace del día de la boda ven el horario que les toca, y el de la música, las canciones.
- Las empresas que nos prestan servicios técnicos, con contrato y solo para eso. Están en el apartado siguiente.
- Si usas el asistente, OpenAI, que presta el modelo de inteligencia artificial, recibe tu nombre de pila, la conversación y los datos de la boda que hagan falta para contestarte. Pueden incluir nombres, pagos, mensajes y cuántas personas tienen cada alergia. No escribas en el asistente datos de salud de una persona concreta.
- Si subes un presupuesto para que lo leamos, OpenAI recibe ese archivo entero, con los datos que lleve dentro.
- Si nos escribes por Instagram, puede contestarte un asistente con inteligencia artificial. OpenAI recibe lo que escribes en esa conversación, igual que cuando hablas con el asistente de la página de inicio. Puedes pedir que te conteste una persona. Instagram, que es de Meta, trata tus mensajes según sus propias normas.
- Administraciones y tribunales, cuando la ley obliga.

## Dónde se guardan
{{alojamiento}}
Algunas de estas empresas, y OpenAI, son de Estados Unidos o pueden tratar datos allí. En ese caso lo hacen con las garantías que exige el Reglamento General de Protección de Datos: el Marco de Privacidad de Datos entre la Unión Europea y Estados Unidos o las cláusulas contractuales tipo de la Comisión Europea. Puedes pedirnos más información en {{email}}.

## Cuánto tiempo
- Los invitados, mensajes, adjuntos y el resto del contenido de cada boda se borran {{conservacion}} después de celebrarse.
- El álbum de fotos dura seis meses desde la boda.
- El email que nos dejas en la web, mientras haga falta para atenderte o hasta que nos pidas borrarlo.
- Las facturas, el tiempo que pide la ley.
Tienes el detalle en el texto de conservación y borrado.

## Tus derechos
Puedes pedir acceso a tus datos, corregirlos, borrarlos, limitar u oponerte a su uso y llevártelos. También puedes retirar tu consentimiento, sin que afecte a lo que se hizo antes. Los invitados pueden hacerlo desde el enlace de su invitación, y cualquiera puede escribir a {{email}}. Es gratis y contestamos en un mes como máximo.
Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).

## Menores
Las cuentas son para mayores de edad. Los datos de niños invitados los da su madre, su padre o su tutor, o la pareja. El permiso para guardar alergias de un menor de 14 años lo da quien tiene su patria potestad o su tutela.

## Almacenamiento en tu dispositivo
No usamos cookies de publicidad ni de análisis. Unaly guarda en tu dispositivo solo lo necesario para funcionar, y por eso no te pedimos permiso:
- La sesión, para no tener que entrar cada vez.
- El enlace y la clave con los que te reconocen la invitación y el álbum.
- Lo que estás escribiendo, para que no se pierda, y la conversación con el asistente mientras tengas la página abierta.
- Una copia de tu invitación, sin las alergias, o del programa del día, para verlos sin cobertura.
- Las fotos que están pendientes de subir y los cambios hechos sin conexión.
- Archivos de la propia página y preferencias, como el modo oscuro.
Puedes borrarlo desde los ajustes de tu navegador o desinstalando la app.

## Cambios
Si cambiamos esta política, te avisaremos por email al menos 30 días antes, salvo que la ley o una urgencia de seguridad nos obligue a hacerlo antes. Cuando empiece a valer, te la enseñaremos al entrar.
`,

  NOTICE: `Información general de este sitio, conforme a la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico.

## Titular
- Titular: {{titular}}
- NIF: {{nif}}
- Domicilio: {{domicilio}}
- Email: {{email}}

## Uso del sitio
Puedes visitar este sitio libremente. Tienes que usarlo de acuerdo con la ley y sin dañar su funcionamiento. Para usar Unaly con una cuenta se aplican además las condiciones de uso.

## Propiedad intelectual
La marca Unaly, el diseño, los textos y el código son del titular o se usan con permiso. No se pueden copiar ni reutilizar sin autorización. Las fotos y los textos de cada boda son de quien los sube.

## Imágenes
Las fotos de bodas, personas y fincas de la página de inicio están creadas con inteligencia artificial. No muestran personas ni bodas reales.

## Contenido de los usuarios
Si ves en este sitio un contenido ilegal o que afecta a tus derechos, escríbenos a {{email}} y lo revisaremos. Las condiciones de uso explican cómo.

## Enlaces
Si enlazamos a otros sitios, no controlamos su contenido. Si nos avisas de que uno es ilegal, quitamos el enlace.

## Datos personales
La política de privacidad explica qué datos tratamos y qué se guarda en tu dispositivo.

## Ley y tribunales
Se aplica la ley española. Si eres consumidor, puedes acudir a los juzgados de tu domicilio. En los demás casos, los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}.
`,

  DPA: `Este acuerdo regula los datos personales que la finca que lo firma (en adelante, el cliente) guarda o recibe en Unaly, conforme al Reglamento General de Protección de Datos (en adelante, el Reglamento).

## Partes
- Unaly: {{titular}}, NIF {{nif}}, {{domicilio}}.
- Cliente: la finca que firma, con los datos que figuran junto a su firma.

## Quién responde de qué
- El cliente es responsable de los datos que usa para su propio negocio: sus presupuestos y contratos, su personal, sus menús y la preparación de cada boda. Cuando los guarda en Unaly, Unaly los trata por cuenta suya, como encargado. A esto se refiere la primera parte.
- Unaly es responsable de los datos que recoge de parejas e invitados para organizar la boda. Cuando los comparte con el cliente, este los recibe para dar su servicio y responde de lo que hace con ellos. A esto se refiere la segunda parte.

## Primera parte: Unaly como encargado
- Objeto y finalidad: alojar los datos del cliente para que gestione su negocio de celebraciones, y darle las funciones de Unaly para guardarlos, consultarlos, enviarlos y borrarlos.
- Duración: mientras el cliente use Unaly.
- Personas: parejas que piden presupuesto o contratan, y personal y contactos del cliente.
- Datos: nombre, contacto, DNI, dirección IP y navegador de quien firma, fecha y detalles de la boda, presupuestos, turnos y mensajes. La lista de invitados y sus alergias van en la segunda parte.

## Obligaciones de Unaly
- Tratar los datos solo para prestar el servicio y siguiendo las instrucciones documentadas del cliente, también si salen del Espacio Económico Europeo. Las instrucciones son este acuerdo y lo que haga en la aplicación. Si una ley nos obliga a otra cosa, le avisamos antes, salvo que esa ley lo prohíba. Si una instrucción nos parece contraria a la ley, le avisamos de inmediato.
- Dar acceso solo a las personas que lo necesiten, que están obligadas a guardar confidencialidad.
- Proteger los datos con las medidas de seguridad de este acuerdo.
- Ayudar al cliente a atender las peticiones de las personas sobre sus datos. Si nos llega una que le corresponde, se la pasamos sin demora.
- Avisar al cliente de una brecha de seguridad que afecte a sus datos sin demora y, como máximo, en 48 horas desde que la conozcamos, con la información que tengamos.
- Ayudarle a cumplir sus obligaciones de seguridad, de aviso de brechas, de evaluación de impacto y de consulta previa a la autoridad.
- Darle la información necesaria para demostrar que cumplimos, y permitir auditorías e inspecciones, suyas o de un auditor que elija, avisadas con tiempo razonable.

## Medidas de seguridad
- Conexiones cifradas y contraseñas guardadas de forma que no se pueden leer.
- Cuentas personales, con permisos según el papel de cada uno.
- Enlaces de los archivos privados que caducan.
- Registro de los cambios importantes de cada boda.

## Subencargados
El cliente autoriza a Unaly a trabajar con las empresas que alojan y envían los datos:
{{alojamiento}}
Si el cliente o la pareja usan el asistente o la lectura de presupuestos, también OpenAI, que presta el modelo de inteligencia artificial.
Tienen con Unaly contratos con las mismas obligaciones de protección de datos que este, y Unaly responde ante el cliente de lo que hagan. Si alguna trata datos fuera del Espacio Económico Europeo, lo hace con las garantías que exige el Reglamento. 
Si Unaly quiere añadir o cambiar una de estas empresas, avisará al cliente por email 30 días antes. Si el cambio lo hace una de ellas con las suyas, le avisará en cuanto lo sepa. El cliente puede oponerse. Si no hay otra solución, puede dejar el servicio sin coste y recuperar sus datos.

## Al terminar
Cuando el cliente deje Unaly, elige si le devolvemos sus datos o los borramos. Tiene 30 días para pedir una copia. Después los borramos en otros 30 días, salvo lo que la ley obligue a conservar. Las copias de seguridad se sobrescriben solas más tarde.
El cliente nos da la instrucción de borrar lo que guarda de cada boda {{conservacion}} después de celebrarse, también los presupuestos firmados. Debe descargar antes lo que tenga que conservar.

## Segunda parte: datos que el cliente recibe de Unaly
Para preparar cada boda, el cliente recibe el nombre y el contacto de la pareja y las notas de la boda. De los invitados recibe el nombre, el grupo, si asisten, si son adultos o niños, si usan el autobús, el mensaje de su respuesta, su menú, su mesa y sus alergias, dieta, embarazo u otras necesidades de alimentación. El cliente se compromete a:
- Usarlos solo para preparar y servir esa boda.
- Dar acceso solo a quien lo necesite. Si pasa datos al catering de esa boda, acordar antes con él por escrito que los use solo para ella, los proteja y los borre después.
- Protegerlos con cuentas personales, dispositivos con contraseña y copias en papel bajo control.
- Avisar a Unaly en {{email}} de cualquier pérdida o acceso indebido, sin demora y como máximo en 24 horas.
- Pasar a Unaly las peticiones de los invitados sobre sus datos, y aplicar las correcciones y los borrados que le comunique.
- Destruir las copias que haya hecho, en papel o en archivos, pasados {{conservacion}} desde la boda, salvo lo que la ley obligue a conservar.

## Obligaciones del cliente
El cliente se asegura de que puede tratar los datos que guarda en Unaly y de haber informado a las personas. Cada parte responde de lo que incumpla.

## Ley y tribunales
Se aplica la ley española. Los conflictos se resuelven en los juzgados y tribunales de {{tribunales}}.
`,

  RETENTION: `Guardamos los datos de cada boda solo el tiempo necesario. Este es el detalle.

## Datos de la boda
{{conservacion}} después de la boda borramos los invitados y sus alergias, las invitaciones, las mesas, los menús de la boda, las tareas, el cronograma, los gastos, las versiones del presupuesto y los pagos, los acuerdos con proveedores, los documentos, los mensajes y sus adjuntos, la web de la boda con sus fotos y las cuentas de los invitados, los regalos, las canciones, las encuestas y los presupuestos de la finca. También se borran las cuentas de la pareja, si no tienen otra boda.
De la boda queda una ficha con el nombre de la pareja, la fecha, la finca y algunos datos generales, como el número previsto de invitados y el presupuesto total, para nuestro historial.
Una boda sin fecha, o una cuenta que no llega a tener boda, se queda hasta que nos pidas borrarla.

## Álbum de fotos
El álbum que llenan los invitados se borra seis meses después de la boda, con las fotos y los nombres de quien las subió. Avisamos a la pareja un mes y una semana antes. Hasta entonces se conservan también las cuentas de la pareja, para que pueda verlo y descargarlo.

## Reseñas de las fincas
La reseña que publica una pareja se queda en la página de la finca hasta que la pareja la quita o nos pide quitarla.

## Bodas retiradas
Una boda retirada deja de verse para todos. Se puede recuperar durante {{conservacion}}; después se elimina entera, también su álbum.

## Conversaciones con el asistente
Se borran cuando pasan {{conservacion}} sin usarse. Las de la página de inicio, sin cuenta, a los 30 días.

## Mensajes de Instagram
Lo que nos escribes por privado o en un comentario se borra de Unaly a los seis meses del último mensaje, o antes si nos lo pides. En Instagram se queda según sus normas.

## Contactos de la web
Si nos dejas tu email en la web, lo guardamos mientras haga falta para atenderte. Si pides una visita a una finca sin tener cuenta, quitamos tu contacto de la cita 30 días después de la visita. Puedes pedir que borremos todo cuando quieras.

## Presupuestos que no acaban en boda
Los que no se firman se borran tres meses después de caducar. Los firmados que no llegan a ser una boda en Unaly, {{conservacion}} después de la fecha prevista o de anularse. La finca puede borrar antes los que no están firmados.

## Presupuestos que subes para leer
Si quitas uno, se borra a los pocos días. Si lo guardas o no lo revisas, dura lo mismo que los datos de la boda.

## Lo que se guarda más tiempo
- Facturas: el tiempo que exige la ley, con los datos fiscales de quien las recibe.
- Registros técnicos: mientras hagan falta para encontrar y arreglar fallos.
- Prueba de haber aceptado las condiciones y registro de las peticiones de datos: mientras se nos pueda pedir cuentas por ello.

## Copias de seguridad
Lo borrado puede seguir un tiempo limitado en las copias de seguridad, que se sobrescriben solas y solo se usan para recuperar el servicio.

## Antes del plazo
Cualquier persona puede pedir que borremos sus datos antes, desde el enlace de su invitación o en {{email}}. Revisamos también a mano los mensajes, documentos y fotos donde pueda aparecer.
`,
};
