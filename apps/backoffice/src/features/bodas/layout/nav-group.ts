import { createContext } from 'react';

/** Grupo de la pantalla abierta: en el móvil va encima del título. */
export const NavGroupContext = createContext<string | null>(null);
