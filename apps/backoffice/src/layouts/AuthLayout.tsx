import { Outlet } from 'react-router-dom';

/**
 * Layout de rutas públicas (login, enlace de acceso, reset). Split-screen en
 * lg+: panel de marca a la izquierda y el formulario centrado a la derecha.
 * La marca es Unaly (isotipo: la U que acuna un anillo).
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
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M7 6.5V12.5A5 5 0 0 0 17 12.5V6.5"
                stroke="#fbf6f1"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <circle
                cx="12"
                cy="11.9"
                r="1.75"
                stroke="#e2b66d"
                strokeWidth="1.3"
              />
            </svg>
          </span>
          <span className="text-lg font-extrabold tracking-[-0.01em]">
            Unaly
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
          © {new Date().getFullYear()} Unaly
        </p>
      </aside>

      <main className="flex items-center justify-center p-6">
        <Outlet />
      </main>
    </div>
  );
}
