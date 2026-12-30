/** El mismo tope que en el servidor. */
export const MAX_MESSAGE = 1500;

export const whatsappLink = (phone: string, text: string) =>
  `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

/** Abre la conversación con el mensaje escrito. Siempre desde un clic. */
export const openWhatsapp = (phone: string, text: string) =>
  window.open(whatsappLink(phone, text), '_blank', 'noopener');
