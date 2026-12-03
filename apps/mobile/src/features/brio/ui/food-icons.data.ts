/** Datos de las ilustraciones de alimentos (ver food-icons.tsx). */

type Path = [d: string, fill: string, stroke: string];

interface FoodIllustration {
  bg: string;
  paths: Path[];
}

export const FOOD_ICONS = {
  toast: { bg: '#FFF1E0', paths: [['M10 14a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v18H10z', '#E0A050', 'none'], ['M13 15a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v14H13z', '#F8D9A8', 'none'], ['M15 20c3-2 7-2 10 0-1 3-9 3-10 0z', '#FF6B4A', 'none']] },
  croissant: { bg: '#FFF1E0', paths: [['M6 25c2-8 9-13 14-13s12 5 14 13c-3 2-6 1-8-1-2 3-10 3-12 0-2 2-5 3-8 1z', '#E0A050', 'none'], ['M14 16l3 8M20 14v9M26 16l-3 8', 'none', '#B9772E']] },
  sandwich: { bg: '#FFF1E0', paths: [['M5 25c0-3 6-5 15-5s15 2 15 5-6 4-15 4-15-1-15-4z', '#D9913F', 'none'], ['M6 22c3 1 5-1 8 0s5-1 8 0 5-1 8 0 4-1 5 0', 'none', '#5BAE4A'], ['M7 20h26', 'none', '#E35D5B'], ['M6 18c0-3 6-5 14-5s14 2 14 5c-3 1-25 1-28 0z', '#E8A94F', 'none'], ['M12 15l2 2M19 14l2 2M26 15l2 2', 'none', '#F8D9A8']] },
  steak: { bg: '#FFE9E7', paths: [['M8 21c0-6 6-10 13-10 7 0 11 4 11 9 0 6-6 10-13 10-7 0-11-3-11-9z', '#C0392B', 'none'], ['M12 21c0-4 4-7 9-7', 'none', '#F5C6B8'], ['M22 20a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#FFFFFF', 'none']] },
  soup: { bg: '#FFF4D6', paths: [['M15 7c-2 2 2 4 0 6M20 6c-2 2 2 4 0 6M25 7c-2 2 2 4 0 6', 'none', '#C8B89A'], ['M6 19h28a14 12 0 0 1-28 0z', '#FF9500', 'none'], ['M9 19c3-2 19-2 22 0', 'none', '#FFC266']] },
  burger: { bg: '#FFF1E0', paths: [['M8 18c0-6 5-9 12-9s12 3 12 9z', '#E8A94F', 'none'], ['M8 21c3 2 5-1 8 1s5-1 8 1 5-1 8-1', 'none', '#5BAE4A'], ['M8 23h24v4H8z', '#7A3E1D', 'none'], ['M8 28h24a3 3 0 0 1-3 4H11a3 3 0 0 1-3-4z', '#D9913F', 'none']] },
  flan: { bg: '#FFF4D6', paths: [['M12 16h16l3 12H9z', '#F7C948', 'none'], ['M12 13h16l.8 3H11.2z', '#A0522D', 'none'], ['M5 31h30', 'none', '#D9C6AE']] },
  drink: { bg: '#FFF8D6', paths: [['M12 10h16l-2 21a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z', '#FFD23F', '#E3B21C'], ['M12 10c1-3 4-3 5-1 1-2 5-2 6 0 1-2 4-2 5 1z', '#FFFFFF', '#EFE6C8']] },
  egg: { bg: '#FFF4D6', paths: [['M20 7c6.5 0 11.5 8 11.5 15 0 6.5-5 11-11.5 11S8.5 28.5 8.5 22C8.5 15 13.5 7 20 7z', '#FFFFFF', '#E8D9B0'], ['M15 22.5a5 5 0 1 0 10 0a5 5 0 1 0-10 0z', '#FFC21A', 'none']] },
  omelette: { bg: '#FFF4D6', paths: [['M6 22c0-7 6-12 14-12s14 5 14 12z', '#F7C948', 'none'], ['M6 22h28a14 6 0 0 1-28 0z', '#E8A93A', 'none'], ['M14 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zM22 14a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z', '#5BAE4A', 'none']] },
  salad: { bg: '#E8F8EC', paths: [['M10 19c0-5 4-8 9-8-1 5-4 8-9 8z', '#34C759', 'none'], ['M18 19c1-6 6-9 12-8-1 5-6 8-12 8z', '#5BAE4A', 'none'], ['M15 15a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#FF3B30', 'none'], ['M6 19h28a14 13 0 0 1-28 0z', '#FFFFFF', '#BFE3CA']] },
  salmon: { bg: '#FFEDE6', paths: [['M7 23c5-9 18-11 26-6-3 8-16 12-26 6z', '#FF8A65', 'none'], ['M14 17l2.5 8M19.5 15.5l2.5 9M25 15.5l2 8', 'none', '#FFFFFF']] },
  rice: { bg: '#EAF2FD', paths: [['M9 20c0-6 5-9 11-9s11 3 11 9z', '#FFFFFF', '#D5E1EE'], ['M6 20h28a14 12 0 0 1-28 0z', '#4B83C4', 'none']] },
  oats: { bg: '#F5EBDD', paths: [['M9 20c0-6 5-9 11-9s11 3 11 9z', '#E8D3A8', 'none'], ['M14 15a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zM21 13a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z', '#FFD23F', 'none'], ['M6 20h28a14 12 0 0 1-28 0z', '#C68A4E', 'none']] },
  chicken: { bg: '#FFF1E0', paths: [['M18 24L9 31', 'none', '#C9B79C'], ['M6 32a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', '#C9B79C', 'none'], ['M23 7a10 10 0 0 1 7 16l-9 3-3-9a10 10 0 0 1 5-10z', '#D9913F', 'none'], ['M25 11a5 5 0 0 1 3 6', 'none', '#F2C27A']] },
  bread: { bg: '#FFF1E0', paths: [['M9 18a7 7 0 0 1 7-8h8a7 7 0 0 1 7 8v12a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z', '#D9913F', 'none'], ['M12.5 18.5a4 4 0 0 1 4-5h7a4 4 0 0 1 4 5V29h-15z', '#F8D9A8', 'none']] },
  yogurt: { bg: '#EAF2FD', paths: [['M11 15h18l-2 16a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2z', '#FFFFFF', '#C7D3E0'], ['M9 11h22v4H9z', '#7AA7FF', 'none'], ['M16 22a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM21 25a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', '#C4123B', 'none']] },
  apple: { bg: '#FFE9E7', paths: [['M20 13c-6-3-12 1-12 8s5 12 9 11c2 0 2-1 3-1s1 1 3 1c4 1 9-4 9-11s-6-11-12-8z', '#FF3B30', 'none'], ['M20 13c0-3 2-6 6-6 0 3-2 6-6 6z', '#34C759', 'none']] },
  banana: { bg: '#FFF8D6', paths: [['M8 13c2 13 15 19 25 13-10 1-18-4-21-14z', '#FFD23F', '#E3B21C'], ['M8 13l-1-3', 'none', '#8A6D1E']] },
  avocado: { bg: '#EEF6E3', paths: [['M20 6c5 0 9 9 9 16a9 9 0 0 1-18 0c0-7 4-16 9-16z', '#4E8B3A', 'none'], ['M20 10c3 0 6 7 6 12a6 6 0 0 1-12 0c0-5 3-12 6-12z', '#C9E58F', 'none'], ['M17 24a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#8B5A2B', 'none']] },
  coffee: { bg: '#F5EBDD', paths: [['M27 17h2a3.5 3.5 0 0 1 0 7h-2', 'none', '#8B5A2B'], ['M9 14h18v10a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7z', '#FFFFFF', '#D9C6AE'], ['M11 16h14v3H11z', '#8B5A2B', 'none']] },
  nuts: { bg: '#F5EBDD', paths: [['M10 20c0-4 3-6 5-6s5 2 5 6-3 6-5 6-5-2-5-6z', '#C68A4E', 'none'], ['M20 17c0-4 3-6 5-6s5 2 5 6-3 6-5 6-5-2-5-6z', '#B07038', 'none'], ['M17 27c0-3 2-5 5-5s5 2 5 5-2 5-5 5-5-2-5-5z', '#D9A066', 'none']] },
  pasta: { bg: '#FFEDE6', paths: [['M10 20c2-5 4 0 6-4s4 0 6-4 4 0 6-2', 'none', '#F2C14E'], ['M13 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0zM21 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z', '#FF3B30', 'none'], ['M6 20h28a14 12 0 0 1-28 0z', '#FFFFFF', '#E5D5CC']] },
  milk: { bg: '#EAF2FD', paths: [['M13 8h14l-2 24a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2z', '#FFFFFF', '#BCCADB'], ['M13.7 15h12.6', 'none', '#BCCADB']] },
  lentils: { bg: '#F5EBDD', paths: [['M11 18a3 2 0 1 0 6 0a3 2 0 1 0-6 0zM19 15a3 2 0 1 0 6 0a3 2 0 1 0-6 0zM22 21a3 2 0 1 0 6 0a3 2 0 1 0-6 0zM14 24a3 2 0 1 0 6 0a3 2 0 1 0-6 0z', '#A0703C', 'none']] },
  stew: { bg: '#F5EBDD', paths: [['M9 20c0-5 5-8 11-8s11 3 11 8z', '#A0703C', 'none'], ['M15 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0zM23 15a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z', '#FF9500', 'none'], ['M6 20h28a14 12 0 0 1-28 0z', '#FFFFFF', '#E0D2C0']] },
  curry: { bg: '#FFF8D6', paths: [['M9 20c0-6 5-9 11-9s11 3 11 9z', '#F2C14E', 'none'], ['M14 15a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM22 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', '#D9913F', 'none'], ['M6 20h28a14 12 0 0 1-28 0z', '#4B83C4', 'none']] },
  chorizo: { bg: '#FFE9E7', paths: [['M9 22c0-6 6-10 12-10h2a6 6 0 0 1 0 12h-8c-3 0-6-1-6-2z', '#C4123B', 'none'], ['M15 18a1 1 0 1 0 2 0a1 1 0 1 0-2 0zM21 20a1 1 0 1 0 2 0a1 1 0 1 0-2 0z', '#F7C1C9', 'none']] },
  potato: { bg: '#F5EBDD', paths: [['M10 21c0-6 5-10 11-10s10 4 10 9-4 10-11 10-10-4-10-9z', '#C9965A', 'none'], ['M16 18a1 1 0 1 0 2 0a1 1 0 1 0-2 0zM23 23a1 1 0 1 0 2 0a1 1 0 1 0-2 0z', '#8B5A2B', 'none']] },
  carrot: { bg: '#FFF1E0', paths: [['M28 12c-4 2-14 12-16 18 6-2 16-12 18-16z', '#FF9500', 'none'], ['M28 12l4-5M28 12l5-1M28 12l1-6', 'none', '#34C759']] },
  onion: { bg: '#F3EAF5', paths: [['M20 9c3 4 9 7 9 14a9 9 0 0 1-18 0c0-7 6-10 9-14z', '#B05FA8', 'none'], ['M20 14v14', 'none', '#E3C3E0']] },
  oil: { bg: '#F4F7D9', paths: [['M17 6h6v5l3 4v16a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V15l3-4z', '#C9D84B', 'none'], ['M17 6h6v3h-6z', '#4E8B3A', 'none']] },
  orange: { bg: '#FFF1E0', paths: [['M8 21a12 12 0 1 0 24 0a12 12 0 1 0-24 0z', '#FF9500', 'none'], ['M14 17a2 2 0 0 1 3-2', 'none', '#FFC266'], ['M20 9c1-3 4-4 7-3-1 3-4 4-7 3z', '#34C759', 'none']] },
  grapes: { bg: '#F3EAF5', paths: [['M20 12V7M20 8c2-2 5-2 7-1', 'none', '#4E8B3A'], ['M11 15a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM17 15a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM23 15a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM14 21a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM20 21a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM17 27a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#8E44AD', 'none']] },
  berries: { bg: '#FFE9E7', paths: [['M20 13c6 0 10 3 10 7 0 6-6 12-10 13-4-1-10-7-10-13 0-4 4-7 10-7z', '#FF3B30', 'none'], ['M15 19h.1M20 18h.1M25 19h.1M17 24h.1M23 24h.1M20 29h.1', 'none', '#FFE08A'], ['M14 13c2-3 4-4 6-3 2-1 4 0 6 3-4 1-8 1-12 0z', '#34C759', 'none']] },
  melon: { bg: '#E8F8EC', paths: [['M5 17h30a15 15 0 0 1-30 0z', '#34C759', 'none'], ['M8 17h24a12 12 0 0 1-24 0z', '#FF5A5F', 'none'], ['M15 21h.1M20 24h.1M25 21h.1', 'none', '#2A2A27']] },
  peach: { bg: '#FFEDE6', paths: [['M20 11c7-2 12 3 12 10s-5 12-12 12S8 28 8 21s5-12 12-10z', '#FF9F68', 'none'], ['M20 12c-2 6-2 14 0 20', 'none', '#F07A4A'], ['M20 11c1-3 4-5 7-4-1 3-4 4-7 4z', '#34C759', 'none']] },
  pineapple: { bg: '#FFF8D6', paths: [['M12 22c0-6 4-9 8-9s8 3 8 9-4 11-8 11-8-5-8-11z', '#FFC21A', 'none'], ['M14 18l12 10M26 18L14 28', 'none', '#D99A0B'], ['M20 13l-4-7 4 3 4-3-4 7z', '#34C759', 'none']] },
  kiwi: { bg: '#EEF6E3', paths: [['M8 20a12 12 0 1 0 24 0a12 12 0 1 0-24 0z', '#8B6B3D', 'none'], ['M10 20a10 10 0 1 0 20 0a10 10 0 1 0-20 0z', '#8CC63F', 'none'], ['M17 20a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', '#F2F7D9', 'none']] },
  // Cocinas del mundo (TASK-431).
  sushi: { bg: '#FFEDE6', paths: [['M8 21a12 12 0 1 0 24 0a12 12 0 1 0-24 0z', '#2F4F3A', 'none'], ['M11 21a9 9 0 1 0 18 0a9 9 0 1 0-18 0z', '#FFFFFF', 'none'], ['M16 21a4 4 0 1 0 8 0a4 4 0 1 0-8 0z', '#FF8A65', 'none'], ['M18 19.5l2 1.5', 'none', '#FFFFFF']] },
  taco: { bg: '#FFF8D6', paths: [['M6 29a14 14 0 0 1 28 0z', '#F2C14E', 'none'], ['M9 24c2-2 4-1 6-2s4 0 6-1 4 0 5 0 3 1 5 2', 'none', '#5BAE4A'], ['M10 27c4-2 16-2 20 0', 'none', '#C0392B'], ['M13 20l1 1M20 18l1 1M27 20l-1 1', 'none', '#E35D5B']] },
  kebab: { bg: '#FFF1E0', paths: [['M12 9h16l-5 25h-6z', '#E8C27A', 'none'], ['M12 9c2 4 14 4 16 0', 'none', '#5BAE4A'], ['M14 13h12', 'none', '#C0392B'], ['M15 16h10', 'none', '#E35D5B'], ['M17 20l6-1M17 24l5-1', 'none', '#D9A350']] },
  arepa: { bg: '#FFF4D6', paths: [['M7 20a13 9 0 1 0 26 0a13 9 0 1 0-26 0z', '#F2D49B', 'none'], ['M8 19c3 2 21 2 24 0', 'none', '#FFFFFF'], ['M10 18c4-3 16-3 20 0', 'none', '#5BAE4A'], ['M15 15l2 1M22 15l2 1', 'none', '#D9A350']] },
  // Creador de tostadas: lo que más se pone encima.
  tomato: { bg: '#FFE9E7', paths: [['M8 22a12 11 0 1 0 24 0a12 11 0 1 0-24 0z', '#FF3B30', 'none'], ['M14 18a3 2.5 0 0 1 4-2', 'none', '#FF8A80'], ['M14 11c2 1.5 4 1.5 6 0 2 1.5 4 1.5 6 0-1 3.5-4 4-6 2.5-2 1.5-5 1-6-2.5z', '#34C759', 'none']] },
  ham: { bg: '#FFE9E7', paths: [['M8 24c0-8 7-14 15-14 6 0 10 4 10 9 0 7-8 12-16 12-6 0-9-3-9-7z', '#D9475A', 'none'], ['M12 25c3-6 9-10 16-10', 'none', '#F7C1C9'], ['M14 29c4-3 9-5 14-5', 'none', '#F7C1C9']] },
  cheese: { bg: '#FFF8D6', paths: [['M7 27l20-15 6 4v11z', '#FFD23F', 'none'], ['M7 27h26v5H7z', '#F2B807', 'none'], ['M18 23a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM26 21a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z', '#E3A800', 'none']] },
  burrito: { bg: '#FFF4D6', paths: [['M9 26L24 11a6 6 0 0 1 8.5 8.5L17.5 34.5A6 6 0 0 1 9 26z', '#F2D49B', 'none'], ['M25.5 13.5a3.5 3.5 0 0 1 5 5', 'none', '#5BAE4A'], ['M27.5 16.5h.1', 'none', '#E35D5B'], ['M13 23l6 6M17 19l6 6', 'none', '#E0B979']] },
  // Temporadas (Navidad, Carnaval, Semana Santa, Halloween, verano, otoño…).
  turron: { bg: '#FFF4D6', paths: [['M7 17h26v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', '#D9A350', 'none'], ['M7 17l4-5h24l-2 5z', '#F3DDB0', 'none'], ['M12 22a2 1.4 0 1 0 4 0a2 1.4 0 1 0-4 0zM19 25a2 1.4 0 1 0 4 0a2 1.4 0 1 0-4 0zM25 21a2 1.4 0 1 0 4 0a2 1.4 0 1 0-4 0z', '#8B5A2B', 'none']] },
  heart: { bg: '#FFE9E7', paths: [['M20 32s-11-7-11-15a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 8-11 15-11 15z', '#E5484D', 'none'], ['M13.5 15.5a3.5 3.5 0 0 1 3.5-2.5', 'none', '#FF9A9E']] },
  mask: { bg: '#F3EAF5', paths: [['M6 16c4-2 10-2 14 1 4-3 10-3 14-1 0 7-4 12-9 12-3 0-4-3-5-3s-2 3-5 3c-5 0-9-5-9-12z', '#8E44AD', 'none'], ['M10 19a3 2 0 1 0 6 0a3 2 0 1 0-6 0zM24 19a3 2 0 1 0 6 0a3 2 0 1 0-6 0z', '#F3EAF5', 'none'], ['M31 14c1-3 3-6 5-7M28 13c0-3 1-6 3-8', 'none', '#FFC21A']] },
  torrija: { bg: '#FFF1E0', paths: [['M9 17a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v13H9z', '#C9853F', 'none'], ['M12 18a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9H12z', '#F2C27A', 'none'], ['M16 19h.1M22 18.5h.1M19 23h.1M24 24h.1M15 25h.1', 'none', '#FFFFFF']] },
  pumpkin: { bg: '#FFF1E0', paths: [['M20 12c-8 0-13 4-13 10s5 10 13 10 13-4 13-10-5-10-13-10z', '#FF8A1F', 'none'], ['M20 13c-3 4-3 14 0 18M20 13c3 4 3 14 0 18', 'none', '#E06A00'], ['M19 12c0-3 1-5 3-6', 'none', '#4E8B3A']] },
  icecream: { bg: '#FFEDE6', paths: [['M13 20h14l-7 14z', '#E0A050', 'none'], ['M16 23l6 5M23 22l-6 6', 'none', '#B9772E'], ['M12 20a8 8 0 0 1 16 0z', '#FF8FA3', 'none'], ['M16 15a3 3 0 0 1 3-2', 'none', '#FFD1DA']] },
  chestnut: { bg: '#F5EBDD', paths: [['M20 9c6 0 12 6 12 13 0 6-5 10-12 10S8 28 8 22c0-7 6-13 12-13z', '#8B4A22', 'none'], ['M9 25c3 4 19 4 22 0 0 4-5 7-11 7S9 29 9 25z', '#D9A066', 'none'], ['M15 15c1-2 3-3 5-3', 'none', '#B86B3C']] },
  // Salsas, especias y hierbas.
  sauce: { bg: '#FFE9E7', paths: [['M17 9h6v5h-6z', '#F2E6E3', 'none'], ['M18 5h4v4h-4z', '#C0392B', 'none'], ['M14 16a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z', '#E35D5B', 'none'], ['M14 20h12v5H14z', '#FFF1E0', 'none']] },
  spice: { bg: '#FFF1E0', paths: [['M12 15h16v15a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3z', '#FFFFFF', '#E5D5CC'], ['M12 22h16v8a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3z', '#D9542B', 'none'], ['M11 9h18v6H11z', '#8B5A2B', 'none'], ['M15 12h.1M20 12h.1M25 12h.1', 'none', '#F5EBDD']] },
  herb: { bg: '#E8F8EC', paths: [['M20 33V13', 'none', '#4E8B3A'], ['M20 24c-6 0-9-4-9-8 5 0 9 3 9 8z', '#34C759', 'none'], ['M20 19c6 0 9-4 9-8-5 0-9 3-9 8z', '#5BAE4A', 'none'], ['M20 13c-3-2-3-5-1-7 2 2 3 5 1 7z', '#34C759', 'none']] },
  garlic: { bg: '#F5EBDD', paths: [['M20 9c2 4 10 7 10 14a10 9 0 0 1-20 0c0-7 8-10 10-14z', '#FFFFFF', '#D9C6AE'], ['M20 14c-2 4-2 12 0 17M15.5 18c-1.5 4-1.5 8 0 12M24.5 18c1.5 4 1.5 8 0 12', 'none', '#E8DCCB'], ['M20 9V5', 'none', '#C9B79C']] },
  plate: { bg: '#F2F2F7', paths: [['M6 20h28a14 12 0 0 1-28 0z', '#FFFFFF', '#D1D1D6'], ['M12 17a8 4 0 0 1 16 0z', '#E5E5EA', 'none']] },
} satisfies Record<string, FoodIllustration>;

export type FoodIconKey = keyof typeof FOOD_ICONS;

/** Palabras del nombre → dibujo. El orden importa: lo más específico arriba. */
const KEYWORDS: [RegExp, FoodIconKey][] = [
  // Lo que se le echa al plato: salsas, especias y hierbas («Salsa de…» al principio,
  // para que «Albóndigas en salsa» siga siendo carne y «Boquerones en vinagre», pescado).
  [/^salsa|^tomate frito|ketchup|mostaza|alioli|mayonesa|^nata para|^vinagre/i, 'sauce'],
  [/^(sal|az[uú]car)$|pimienta|piment[oó]n|or[eé]gano|comino|canela|curry en polvo|c[uú]rcuma|ajo en polvo|hierbas provenzales|guindilla|pastilla de caldo/i, 'spice'],
  [/perejil|albahaca|jengibre/i, 'herb'],
  [/^ajo$/i, 'garlic'],
  [/fettuccine|penne|tortellini/i, 'pasta'],
  // Temporadas: antes que las reglas generales («Torrijas» no es una tostada,
  // «Polo de hielo» no es pollo, «Sopa de marisco» sigue siendo sopa).
  [/turr[oó]n|polvor[oó]n|mantecado|mazap[aá]n|peladilla/i, 'turron'],
  [/bomb[oó]n/i, 'heart'],
  [/chocolate a la taza|cacao soluble/i, 'coffee'],
  [/torrija/i, 'torrija'],
  [/calabaza asada/i, 'pumpkin'],
  [/casta[nñ]a/i, 'chestnut'],
  [/helado|polo de hielo/i, 'icecream'],
  [/granizado/i, 'drink'],
  [/tortillitas|soldadito|espeto|langostino|besugo/i, 'salmon'],
  [/consom|caldo|ajoblanco/i, 'soup'],
  [/potaje/i, 'lentils'],
  [/escudella/i, 'stew'],
  [/canelon/i, 'pasta'],
  [/lac[oó]n|chicharr|cochinillo/i, 'ham'],
  [/botillo/i, 'chorizo'],
  [/hornazo/i, 'sandwich'],
  [/boniato/i, 'potato'],
  [/n[ií]spero/i, 'peach'],
  [/leche frita|tarta|coulant/i, 'flan'],
  [/rosc[oó]n|coca de|mona de pascua|orejas de|flores de carnaval|bartolillo|pesti[nñ]o|bu[nñ]uelo|rosquilla|filloa|huesos de santo|panellet/i, 'croissant'],
  [/ensaladilla|pipirrana|esqueixada|lombarda|cardo|menestra|alcachofa|\bhabas\b|guisante|cal[cç]ot|setas a la/i, 'salad'],
  [/arroz con leche|flan|natillas|postre/i, 'flan'],
  // Pasta con atún, fideuá…: manda la pasta, no lo que lleva.
  [/^(pasta|espagu|macarr|fideu)/i, 'pasta'],
  // Cocinas del mundo (TASK-431): antes que las reglas generales.
  [/sushi|sashimi|maki|nigiri/i, 'sushi'],
  [/burrito/i, 'burrito'],
  [/taco|fajita|nacho|enchilada|totopo/i, 'taco'],
  [/kebab|shawarma|d[uü]r[uü]m|falafel|kofta/i, 'kebab'],
  [/arepa|pupusa/i, 'arepa'],
  [/ramen|ph[oó] de|sopa de miso|harira/i, 'soup'],
  [/pad thai|tallarines|wok|ñoquis|raviolis|lasa[nñ]a|mac and cheese/i, 'pasta'],
  [/hummus|dal de|chana|edamame/i, 'lentils'],
  [/naan|pan de pita|bagel|bruschetta/i, 'bread'],
  [/guacamole/i, 'avocado'],
  [/tiramis|panna cotta|brownie|cheesecake|tarta de queso|baklava|alfajor/i, 'flan'],
  [/cerveza|vino|refresco|zumo|batido|bebida|isot[oó]nica/i, 'drink'],
  [/whey|prote[ií]na en polvo/i, 'milk'],
  [/barrita/i, 'nuts'],
  [/croissant|napolitana|magdalena|bizcocho|churro|porra|galleta|boller|tortitas|ensaimada|palmera/i, 'croissant'],
  [/tostada/i, 'toast'],
  [/bocadillo|s[aá]ndwich|bocata|empanad|wrap|quesadilla/i, 'sandwich'],
  [/hamburguesa|pizza/i, 'burger'],
  [/sopa|crema de|gazpacho|salmorejo/i, 'soup'],
  [/filete de ternera|lomo|alb[oó]ndiga|carne\b|solomillo|costilla|entrecot|cordero/i, 'steak'],
  [/tortilla/i, 'omelette'],
  [/huevo|revuelto/i, 'egg'],
  [/ensalada|lechuga|verdura|esp[aá]rrago|br[oó]coli|champi/i, 'salad'],
  [/salm[oó]n|at[uú]n|merluza|pescado|dorada|lubina|bacalao|gamba|sardina|boquer|pulpo|calamar/i, 'salmon'],
  [/lentej|garbanz|alubia/i, 'lentils'],
  [/curry/i, 'curry'],
  // «Jamón cocido» no es un guiso.
  [/jam[oó]n|bacon|beicon/i, 'ham'],
  [/guiso|cocido|estofado/i, 'stew'],
  [/arroz|paella|risotto|poke/i, 'rice'],
  [/avena|cereal|muesli/i, 'oats'],
  [/pollo|pavo|carne|ternera/i, 'chicken'],
  [/pan\b|tostada|bocadillo|s[aá]ndwich/i, 'bread'],
  [/yogur|k[eé]fir/i, 'yogurt'],
  [/manzana|\bpera\b|macedonia|granada|caqui/i, 'apple'],
  [/naranja|mandarina|clementina/i, 'orange'],
  [/\buvas?\b|ar[aá]ndano/i, 'grapes'],
  [/fresa|frambuesa|cereza/i, 'berries'],
  [/sand[ií]a|mel[oó]n/i, 'melon'],
  [/melocot[oó]n|nectarina|paraguayo|albaricoque|ciruela|mango|higo/i, 'peach'],
  [/pi[nñ]a/i, 'pineapple'],
  [/kiwi/i, 'kiwi'],
  [/pl[aá]tano|banana/i, 'banana'],
  [/aguacate/i, 'avocado'],
  // Antes que el café: «tomate» acaba en «te».
  [/tomate/i, 'tomato'],
  // «té» suelto, no el final de «aceite» o «tomate».
  [/caf[eé]|\bt[eé](?![a-záéíóúñ])/i, 'coffee'],
  [/nuez|nueces|almendra|cacahuete|fruto seco/i, 'nuts'],
  [/pasta|macarr|espagu|fideo/i, 'pasta'],
  [/leche/i, 'milk'],
  [/chorizo|salchich|embutido/i, 'chorizo'],
  [/patata/i, 'potato'],
  [/zanahoria/i, 'carrot'],
  [/cebolla/i, 'onion'],
  [/aceite/i, 'oil'],
  // Lo que va encima de una tostada: al final, para que mande el plato
  // («Tostada con tomate», «Huevos con jamón») cuando lo hay.
  [/queso/i, 'cheese'],
];

export function iconForFood(name: string): FoodIconKey {
  return KEYWORDS.find(([rx]) => rx.test(name))?.[1] ?? 'plate';
}

