// Catálogo centralizado de códigos de error de la API.
//
// Cada código tiene asociado un `httpStatus`, un `level` (severidad) y un
// `defaultMessage` en español. El `level` decide cómo se trata el error en
// los logs de Docker, en la tabla `ErrorLog` y en el frontend (ver
// `AppExceptionFilter` y el README de `apps/api`).
//
// Para añadir un código nuevo: agrega una entrada aquí con el formato
// `DOMINIO_SUBDOMINIO_CAUSA` y úsalo desde `AppException` o desde una
// subclase de `DomainError`. No hace falta tocar nada más — el filtro
// global resuelve `httpStatus`/`level`/`message` automáticamente a partir
// de esta tabla.

export type ErrorLevel = 'info' | 'warn' | 'error' | 'critical';

export interface ErrorCatalogEntry {
  readonly httpStatus: number;
  readonly level: ErrorLevel;
  readonly defaultMessage: string;
  readonly i18nKey?: string;
}

export const ERROR_CATALOG = {
  // Genéricos / fallback del filtro global
  INTERNAL_UNEXPECTED: {
    httpStatus: 500,
    level: 'critical',
    defaultMessage: 'Ha ocurrido un error inesperado.',
  },
  VALIDATION_FAILED: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'Los datos enviados no son válidos.',
  },

  // Auth / IAM
  INVALID_CREDENTIALS: {
    httpStatus: 401,
    level: 'warn',
    defaultMessage: 'Credenciales inválidas.',
  },
  SESSION_EXPIRED: {
    httpStatus: 401,
    level: 'info',
    defaultMessage: 'La sesión ha caducado. Vuelve a iniciar sesión.',
  },
  INVALID_TOKEN: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'El token es inválido o ha expirado.',
  },
  EMAIL_NOT_VERIFIED: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'El email no ha sido verificado aún.',
  },
  FORBIDDEN: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'No tienes permisos para realizar esta acción.',
  },
  SOCIAL_AUTH_FAILED: {
    httpStatus: 401,
    level: 'warn',
    defaultMessage: 'No se pudo verificar el inicio de sesión social.',
  },
  GOOGLE_AUTH_SESSION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Sesión de login con Google no encontrada.',
  },
  USER_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un usuario con ese email.',
  },
  USER_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Usuario no encontrado.',
  },
  ROLE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Rol no encontrado.',
  },
  ROLE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un rol con ese código.',
  },
  ROLE_IN_USE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'El rol está en uso y no se puede eliminar.',
  },
  ROLE_SCOPE_MISMATCH: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'El ámbito del rol no coincide con el del usuario.',
  },
  API_SECTION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Sección de la API no encontrada.',
  },
  API_SECTION_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe una sección con ese código.',
  },
  API_SECTION_IN_USE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'La sección está en uso y no se puede eliminar.',
  },
  INVALID_HIERARCHY: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La jerarquía especificada no es válida.',
  },

  // Instagram
  INSTAGRAM_CONVERSATION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'No existe esa conversación.',
  },
  INSTAGRAM_NOT_CONNECTED: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Instagram no está conectado.',
  },
  INSTAGRAM_WINDOW_CLOSED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'Instagram ya no deja contestar desde aquí.',
  },
  INSTAGRAM_TOO_LONG: {
    httpStatus: 400,
    level: 'info',
    defaultMessage: 'El mensaje es demasiado largo.',
  },
  INSTAGRAM_REJECTED: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'Instagram no lo acepta.',
  },

  // Paginación
  INVALID_CURSOR: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'El cursor de paginación es inválido o ha sido modificado.',
  },

  // Blog
  POST_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Post no encontrado.',
  },
  SLUG_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un elemento con ese slug.',
  },
  CATEGORY_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Categoría no encontrada.',
  },
  TAG_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Etiqueta no encontrada.',
  },
  INVALID_POST_TRANSITION: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La transición de estado del post no está permitida.',
  },

  // Workflows
  WORKFLOW_DSL_INVALID: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La definición del workflow (DSL) no es válida.',
  },
  WORKFLOW_DEFINITION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Definición de workflow no encontrada.',
  },
  WORKFLOW_VERSION_CONFLICT: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe esa versión del workflow.',
  },
  WORKFLOW_RUN_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Run de workflow no encontrado.',
  },
  WORKFLOW_RUN_NOT_RETRYABLE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Solo se puede reintentar un run fallido.',
  },
  ACTION_HANDLER_NOT_FOUND: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'No hay handler registrado para esa acción.',
  },
  TARGET_RESOLVER_NOT_FOUND: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'No hay resolver registrado para ese tipo de target.',
  },

  // Mailer
  MAIL_PROVIDER_UNAVAILABLE: {
    httpStatus: 502,
    level: 'error',
    defaultMessage: 'No se pudo enviar el correo. Inténtalo más tarde.',
  },

  // Dynamic forms
  FORM_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Formulario no encontrado.',
  },
  FORM_MANAGED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'Este formulario se cambia en otra pantalla.',
  },
  FORM_INSTANCE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Instancia de formulario no encontrada.',
  },
  FORM_RESPONSE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Respuesta no encontrada.',
  },
  FORM_SCHEMA_INVALID: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'El schema del formulario no es válido.',
  },
  FORM_RESPONSE_INVALID: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'Las respuestas del formulario no son válidas.',
  },
  FIELD_OPTIONS_ENTITY_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'No existe un repositorio de opciones para esa entidad.',
  },
  FIELD_OPTION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Opción no encontrada.',
  },
  ASYNC_VALIDATOR_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'No existe ese validador asíncrono.',
  },
  FORM_INSTANCE_CLOSED: {
    httpStatus: 410,
    level: 'warn',
    defaultMessage: 'Este formulario ya no está disponible.',
  },
  FORM_RESPONSE_DUPLICATE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya has enviado una respuesta a este formulario.',
  },
  FORM_RESPONSE_LIMIT_REACHED: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage:
      'Este formulario ha alcanzado el número máximo de respuestas.',
  },

  // Racing
  RACING_TRACK_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Circuito no encontrado.',
  },
  // 422 y no 400: el payload está bien formado, lo que no cuadra es que la
  // vuelta pueda haber ocurrido. `warn` y no `error` porque un rechazo aislado
  // es ruido esperado — lo interesante es si se repite mucho con un mismo
  // motivo, que apuntaría a un agujero del juego o a un límite mal calibrado.
  RACING_IMPLAUSIBLE_LAP_TIME: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La vuelta no se ha podido validar.',
  },
  RACING_TRACK_SLUG_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un circuito con ese slug.',
  },
  RACING_LAP_TIME_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Tiempo de vuelta no encontrado.',
  },
  RACING_INVALID_TRACK_PATH: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'El trazado del circuito no es válido.',
  },
  RACING_CAR_ARCHETYPE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Arquetipo de coche no encontrado.',
  },
  RACING_CAR_ARCHETYPE_CODE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un arquetipo con ese código.',
  },
  RACING_CAR_ARCHETYPE_NOT_OWNED: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'El jugador no tiene desbloqueado ese arquetipo.',
  },
  RACING_CAR_PART_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Pieza de coche no encontrada.',
  },
  RACING_CAR_PART_NOT_OWNED: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'El jugador no tiene desbloqueada esa pieza.',
  },
  RACING_INSUFFICIENT_COINS: {
    httpStatus: 402,
    level: 'warn',
    defaultMessage: 'No tienes suficientes monedas.',
  },
  RACING_CAR_ITEM_ALREADY_OWNED: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya tienes esto — no hay nada que comprar.',
  },
  RACING_CAR_ITEM_NOT_FOR_SALE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Esto no está a la venta.',
  },
  RACING_CAR_PART_CODE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe una pieza con ese código.',
  },
  RACING_INVALID_CAR_LOADOUT: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'La configuración de coche no es válida.',
  },
  RACING_CAR_SKIN_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Skin de coche no encontrado.',
  },
  RACING_CAR_SKIN_CODE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un skin con ese código.',
  },
  RACING_CAR_SKIN_NOT_OWNED: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'El jugador no tiene desbloqueado ese skin.',
  },
  RACING_TERRAIN_EFFECT_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Efecto de terreno no encontrado.',
  },
  RACING_COIN_REWARD_CONFIG_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Importe de bono no encontrado.',
  },
  RACING_MATCHMAKING_CONFIG_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Parámetro de matchmaking no encontrado.',
  },
  RACING_GRAND_PRIX_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Grand Prix no encontrado.',
  },
  RACING_GRAND_PRIX_SLUG_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un Grand Prix con ese slug.',
  },
  RACING_INVALID_GRAND_PRIX_STAGES: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'Los circuitos del Grand Prix no son válidos.',
  },
  RACING_GRAND_PRIX_ATTEMPT_STAGE_MISMATCH: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ese circuito no es la siguiente manga pendiente.',
  },
  RACING_GRAND_PRIX_ATTEMPT_NOT_IN_PROGRESS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'No hay un intento en curso de ese Grand Prix.',
  },
  RACING_INVALID_ONLINE_RACE_PARTICIPANTS: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'Los corredores de la carrera online no son válidos.',
  },
  RACING_FRIEND_CODE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Ningún jugador tiene ese código.',
  },
  RACING_INVALID_FRIENDSHIP_REQUEST: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'La solicitud de amistad no es válida.',
  },
  RACING_FRIENDSHIP_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Solicitud de amistad no encontrada.',
  },
  RACING_FRIENDSHIP_NOT_RESPONDABLE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'No se puede responder a esa solicitud.',
  },
  RACING_ONLINE_RACE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Carrera online no encontrada.',
  },
  RACING_SEASON_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Temporada no encontrada.',
  },

  // Leads
  LEAD_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Lead no encontrado.',
  },
  LEAD_TAG_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Etiqueta de lead no encontrada.',
  },
  INVALID_LEAD_TRANSITION: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La transición de estado del lead no está permitida.',
  },

  // Sections (UI navigation tree)
  SECTION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Sección no encontrada.',
  },
  SECTION_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe una sección con ese código en ese scope.',
  },
  SECTION_CYCLE: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La jerarquía crearía un ciclo.',
  },
  SECTION_SCOPE_MISMATCH: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'El scope del hijo no es compatible con el del padre.',
  },
  SECTION_IN_USE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'La sección tiene subsecciones activas.',
  },

  // Notifications (cuentas de envío + tipos de mensaje)
  SENDING_ACCOUNT_TYPE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Tipo de cuenta de envío no encontrado.',
  },
  SENDING_ACCOUNT_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Cuenta de envío no encontrada.',
  },
  MESSAGE_TYPE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Tipo de mensaje no encontrado.',
  },
  DELIVERY_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Envío no encontrado.',
  },
  WEBHOOK_EVENT_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Evento de webhook no encontrado.',
  },
  WEBHOOK_EVENT_NOT_REPROCESSABLE: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Este evento ya se ha procesado correctamente.',
  },

  // Localización / Geografía (módulo `geo`)
  COUNTRY_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'País no encontrado.',
  },
  COUNTRY_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un país con ese código ISO.',
  },
  REGION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Comunidad autónoma no encontrada.',
  },
  REGION_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage:
      'Ya existe una comunidad autónoma con ese código en el país.',
  },
  PROVINCE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Provincia no encontrada.',
  },
  PROVINCE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe una provincia con ese código en el país.',
  },
  MUNICIPALITY_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Municipio no encontrado.',
  },
  MUNICIPALITY_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe un municipio con ese código en la provincia.',
  },
  POSTAL_CODE_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Código postal no encontrado.',
  },
  POSTAL_CODE_ALREADY_EXISTS: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya existe ese código postal en el municipio.',
  },

  INVALID_ACCOUNT_CONFIG: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'La configuración de la cuenta de envío no es válida.',
  },
  INVALID_MESSAGE_CONTENT: {
    httpStatus: 422,
    level: 'warn',
    defaultMessage: 'El contenido del tipo de mensaje no es válido.',
  },
  CHANNEL_NOT_SUPPORTED: {
    httpStatus: 422,
    level: 'error',
    defaultMessage: 'No hay dispatcher para el canal de la cuenta.',
  },
  NOTIFICATION_DELIVERY_FAILED: {
    httpStatus: 502,
    level: 'error',
    defaultMessage: 'No se pudo entregar la notificación.',
  },
  NOTIFICATION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Notificación no encontrada.',
  },

  // WhatsApp (bandeja de conversaciones)
  WHATSAPP_CONVERSATION_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Conversación de WhatsApp no encontrada.',
  },
  WHATSAPP_ACCOUNT_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Cuenta de WhatsApp no encontrada o sin configurar.',
  },
  WHATSAPP_SEND_FAILED: {
    httpStatus: 502,
    level: 'error',
    defaultMessage: 'No se pudo enviar el mensaje de WhatsApp.',
  },
  // Actualizaciones en caliente (OTA) de las apps móviles
  OTA_BUNDLE_INVALID: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'La actualización no es válida.',
  },
  OTA_BUNDLE_DUPLICATED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'Ya hay una actualización con esa versión para esta app.',
  },
  OTA_BUNDLE_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa actualización.',
  },

  // --- mobile-builds ---
  MOBILE_BUILD_INVALID: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'No se puede lanzar ese build.',
  },
  MOBILE_BUILD_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe ese build.',
  },
  MOBILE_BUILDS_NOT_CONFIGURED: {
    httpStatus: 503,
    level: 'warn',
    defaultMessage: 'Los builds no están configurados en la API.',
  },
  MOBILE_BUILDS_GITHUB_FAILED: {
    httpStatus: 502,
    level: 'error',
    defaultMessage: 'GitHub no respondió bien.',
  },
  // Bodas
  WEDDING_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa boda o no tienes acceso.',
  },
  WEDDING_VENUE_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa finca o no tienes acceso.',
  },
  WEDDING_VENUE_SPACE_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe ese espacio.',
  },
  WEDDING_VENUE_SLUG_TAKEN: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ya hay una finca con ese nombre.',
  },
  WEDDING_DATE_TAKEN: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'La finca ya tiene esa fecha reservada.',
  },
  WEDDING_FORBIDDEN: {
    httpStatus: 403,
    level: 'warn',
    defaultMessage: 'No tienes permiso para hacer esto.',
  },
  WEDDING_INVALID: {
    httpStatus: 400,
    level: 'warn',
    defaultMessage: 'Los datos de la boda no son válidos.',
  },
  WEDDING_USER_TYPE_CONFLICT: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'Ese email ya tiene una cuenta de otro tipo.',
  },
  WEDDING_GUEST_GROUP_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'No existe ese grupo de invitados.',
  },
  WEDDING_GUEST_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'No existe ese invitado.',
  },
  WEDDING_RSVP_NOT_FOUND: {
    httpStatus: 404,
    level: 'warn',
    defaultMessage: 'Este enlace de invitación no es válido.',
  },
  WEDDING_RSVP_CLOSED: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'El plazo para confirmar ya ha terminado.',
  },
  WEDDING_RSVP_CHANGED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'La respuesta ha cambiado mientras la rellenabais.',
  },
  WEDDING_DELIVERY_OUTDATED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'Ha cambiado algo más mientras lo mirabas.',
  },
  WEDDING_DAY_LINK_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este enlace no es válido o ya ha caducado.',
  },
  WEDDING_SURVEY_LINK: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este enlace de la encuesta no es válido.',
  },
  WEDDING_SURVEY_CLOSED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'La encuesta ya está cerrada.',
  },
  WEDDING_OFFER_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Ese presupuesto ya no existe.',
  },
  WEDDING_OFFER_LINK: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este enlace del presupuesto no es válido.',
  },
  WEDDING_OFFER_CHANGED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'El presupuesto ha cambiado.',
  },
  WEDDING_AGREEMENT_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Ese acuerdo ya no existe.',
  },
  WEDDING_AGREEMENT_LINK: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este enlace del acuerdo no es válido.',
  },
  WEDDING_AGREEMENT_CHANGED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'El acuerdo ha cambiado.',
  },
  WEDDING_REVIEW_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Esa reseña ya no está.',
  },
  WEDDING_ALBUM_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este enlace del álbum no es válido.',
  },
  WEDDING_ALBUM_GUEST_NOT_FOUND: {
    httpStatus: 401,
    level: 'info',
    defaultMessage: 'Escribe tu nombre para entrar en el álbum.',
  },
  WEDDING_ALBUM_CLOSED: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'El álbum ya no acepta fotos nuevas.',
  },
  WEDDING_ALBUM_PHOTO_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Esa foto ya no está en el álbum.',
  },
  WEDDING_ALBUM_FULL: {
    httpStatus: 409,
    level: 'warn',
    defaultMessage: 'No caben más fotos en el álbum.',
  },
  WEDDING_ALBUM_DOWNLOAD_EXPIRED: {
    httpStatus: 410,
    level: 'info',
    defaultMessage: 'Este enlace de descarga ya no vale.',
  },
  WEDDING_THREAD_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa conversación o no estás en ella.',
  },
  WEDDING_LEGAL_PENDING: {
    httpStatus: 403,
    level: 'info',
    defaultMessage: 'Antes de seguir, acepta las condiciones y la privacidad.',
  },
  WEDDING_LEGAL_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Este texto aún no está publicado.',
  },
  WEDDING_DATA_REQUEST_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa petición.',
  },
  WEDDING_STAFF_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'No existe esa persona del personal.',
  },
  WEDDING_SITE_NOT_FOUND: {
    httpStatus: 404,
    level: 'info',
    defaultMessage: 'Esta web no existe o los novios aún no la han publicado.',
  },
  WEDDING_SITE_SLUG_TAKEN: {
    httpStatus: 409,
    level: 'info',
    defaultMessage: 'Esa dirección ya la usa otra boda. Probad con otra.',
  },
  WEDDING_GUEST_LOGIN: {
    httpStatus: 401,
    level: 'info',
    defaultMessage: 'Ese email y esa contraseña no coinciden.',
  },
  WEDDING_GUEST_SESSION: {
    httpStatus: 401,
    level: 'info',
    defaultMessage: 'Tu sesión ha terminado. Vuelve a entrar.',
  },
  WEDDING_GUEST_ACCOUNT_TAKEN: {
    httpStatus: 409,
    level: 'info',
    defaultMessage:
      'Esa persona o ese email ya tienen cuenta. Entra con tu contraseña.',
  },
  WEDDING_GUEST_RESET: {
    httpStatus: 400,
    level: 'info',
    defaultMessage: 'Este enlace ya no vale. Pide otro.',
  },
} as const satisfies Record<string, ErrorCatalogEntry>;

export type ErrorCode = keyof typeof ERROR_CATALOG;

export function getErrorCatalogEntry(code: string): ErrorCatalogEntry {
  return (
    (ERROR_CATALOG as Record<string, ErrorCatalogEntry>)[code] ??
    ERROR_CATALOG.INTERNAL_UNEXPECTED
  );
}
