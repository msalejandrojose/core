import { Heart } from 'lucide-react';
import { Outlet } from 'react-router-dom';

/**
 * Layout de rutas públicas (login, enlace de acceso, reset). Split-screen en
 * lg+: panel de marca a la izquierda y el formulario centrado a la derecha.
 * La marca es neutra ("Bodas") hasta que se decida el nombre definitivo.
 */
export function AuthLayout() {
  return (
    <div className="bg-background grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-primary text-primary-foreground relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -bottom-40 size-[560px] rounded-full border-[56px] border-white/[0.07]"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
            <Heart size={20} />
          </span>
          <span className="text-lg font-extrabold tracking-[-0.01em]">
            Bodas
          </span>
        </div>
        <div className="relative max-w-md space-y-4">
          <p className="text-[40px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance">
            Cada boda, organizada en un solo sitio.
          </p>
          <p className="text-[17px] leading-relaxed text-pretty opacity-85">
            El equipo organizador, las fincas y los novios trabajan sobre la
            misma información: fechas, invitados, menús y tareas.
          </p>
        </div>
        <p className="relative text-xs opacity-60">
          © {new Date().getFullYear()}
        </p>
      </aside>

      <main className="flex items-center justify-center p-6">
        <Outlet />
      </main>
    </div>
  );
}
