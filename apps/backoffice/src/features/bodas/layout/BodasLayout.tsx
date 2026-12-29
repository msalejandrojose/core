import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Navigate,
  Outlet,
  useLocation,
  useOutletContext,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useWedding, useWeddingContext, type WeddingContext } from '../api';
import { AcceptLegal } from '../legal/AcceptLegal';
import { StepBanner } from '../onboarding/StepBanner';
import { Logo } from './Logo';
import {
  activeNav,
  canSettings,
  SETTINGS_NAV,
  useNav,
  weddingIdOf,
  weddingNav,
} from './nav';
import { NavGroupContext } from './nav-group';
import { TopNav } from './TopNav';
import { useSignOut } from './use-sign-out';
import {
  BRAND,
  HOME,
  mainView,
  SHARED,
  viewFor,
  type BodasView,
  type WorkView,
} from './views';

/**
 * Shell del backoffice de bodas: cabecera con pestañas en dos niveles en
 * escritorio y, en pantallas estrechas, un botón ☰ que abre el menú lateral. El
 * color, el nombre y las secciones salen de los permisos de la cuenta: nadie
 * elige perfil.
 */
export function BodasLayout() {
  const { data: ctx, isLoading, isError } = useWeddingContext();
  const { pathname, search } = useLocation();
  const main = ctx ? mainView(ctx) : null;
  const view = ctx ? viewFor(ctx, pathname, search) : null;
  useRoleColor(main);
  const signOut = useSignOut();

  if (isLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="text-muted-foreground animate-spin" size={24} />
      </div>
    );
  }
  if (isError || !ctx) {
    return (
      <NoAccess
        title="No hemos podido cargar tu perfil"
        text="Prueba a recargar la página."
      />
    );
  }
  if (!view || !main) {
    return ctx.profiles.includes('COUPLE') ? (
      <NoAccess
        title="Vuestra boda está en la app"
        text="Los novios entráis desde la app de la boda, con el enlace que os llega por email."
      />
    ) : (
      <NoAccess
        title="Tu cuenta no tiene acceso a bodas"
        text="Pide al administrador que te dé acceso como administrador o como finca."
      />
    );
  }

  if (ctx.legal.pending.length > 0) {
    return (
      <AcceptLegal
        ctx={ctx}
        brand={
          <>
            <Logo />
            <span className="text-[18px] font-extrabold tracking-[-0.02em]">
              {BRAND}
            </span>
          </>
        }
        onSignOut={signOut}
      />
    );
  }

  // Lo que no es suyo no se lo daría la API: mejor su panel que un error.
  const catering = pathname.startsWith('/catering');
  if (
    catering ? view !== 'CATERER' : view === 'CATERER' && !SHARED.has(pathname)
  )
    return <Navigate to={HOME[view]} replace />;

  return <Shell ctx={ctx} main={main} view={view} />;
}

/** Cabecera y pantalla, una vez se sabe qué puede ver la cuenta. */
function Shell({
  ctx,
  main,
  view,
}: {
  ctx: WeddingContext;
  main: BodasView;
  view: BodasView;
}) {
  const { pathname, search } = useLocation();
  // El menú se abre en una ruta y se cierra solo al navegar a otra.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const general = useNav(ctx, main);
  // Dentro de una boda, sus secciones ocupan el sitio de las generales.
  const weddingId = view === 'CATERER' ? undefined : weddingIdOf(pathname);
  const { data: wedding, isError: missing } = useWedding(weddingId);
  const inWedding = weddingId && view !== 'CATERER' && (wedding || !missing);
  // Los ajustes hacen lo mismo con las suyas.
  const inSettings =
    canSettings(ctx) && activeNav(SETTINGS_NAV, pathname, search) !== null;
  const groups = inWedding
    ? weddingNav(ctx, view, weddingId)
    : inSettings
      ? SETTINGS_NAV
      : general;
  const active = activeNav(groups, pathname, search);
  // El asistente ocupa todo el ancho en el móvil, como un chat.
  const chat = pathname === '/asistente';

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <TopNav
        ctx={ctx}
        main={main}
        view={view}
        groups={groups}
        active={active}
        wedding={inWedding ? (wedding ?? 'loading') : null}
        inSettings={inSettings}
        open={openAt === pathname}
        onOpen={() => setOpenAt(pathname)}
        onClose={() => setOpenAt(null)}
      />
      <main
        key={`${view}${pathname}`}
        className={cn(
          'mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-6',
          chat ? 'p-0 lg:px-10 lg:py-7' : 'px-5 py-7 sm:px-10',
        )}
      >
        <NavGroupContext
          value={
            active && active.group.items.length > 1 ? active.group.label : null
          }
        >
          <StepBanner view={view} />
          <Outlet context={{ ctx, main, view }} />
        </NavGroupContext>
      </main>
    </div>
  );
}

/** Los ajustes son de administración: a los demás la API no les daría nada. */
export function SettingsGuard() {
  const context = useOutletContext<BodasOutletContext>();
  if (!canSettings(context.ctx)) return <Navigate to="/" replace />;
  return <Outlet context={context} />;
}

/** Tiñe el panel con el color del rol (ver `data-role` en index.css). */
function useRoleColor(main: BodasView | null) {
  useEffect(() => {
    if (!main) return;
    const root = document.documentElement;
    root.dataset.role = main.toLowerCase();
    return () => {
      delete root.dataset.role;
    };
  }, [main]);
}

export interface BodasOutletContext {
  ctx: WeddingContext;
  /** Perfil principal de la cuenta: el que da el menú. */
  main: BodasView;
  /** En las pantallas de la boda nunca es CATERER: el layout lo lleva a su panel. */
  view: WorkView;
}

/** Contexto en las pantallas que también abre el catering. */
export interface SharedOutletContext {
  ctx: WeddingContext;
  view: BodasView;
}

function NoAccess({ title, text }: { title: string; text: string }) {
  const signOut = useSignOut();
  return (
    <div className="bg-background flex min-h-svh items-center justify-center p-6">
      <div className="bg-card flex max-w-md flex-col items-start gap-3 rounded-[18px] border p-8">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{title}</h1>
        <p className="text-body text-[15px] leading-relaxed">{text}</p>
        <Button variant="outline" onClick={signOut}>
          Volver al acceso
        </Button>
      </div>
    </div>
  );
}
