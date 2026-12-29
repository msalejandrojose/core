import { type ReactNode } from 'react';
import { PageTitle } from '@/features/bodas/components/kit';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Acción primaria (p. ej. botón "Crear"), alineada a la derecha. */
  actions?: ReactNode;
}

/** Cabecera de página de los ajustes: la misma que en el resto de Unaly. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return <PageTitle title={title} subtitle={description} actions={actions} />;
}
