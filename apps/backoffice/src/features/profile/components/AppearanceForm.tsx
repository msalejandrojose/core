import { Segmented } from '@/features/bodas/components/kit';
import { useThemeStore, type Theme } from '@/store/theme.store';

/** Claro, oscuro o lo que diga el dispositivo. Se guarda en este navegador. */
export function AppearanceForm() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  return (
    <Segmented<Theme>
      label="Aspecto"
      value={theme}
      onChange={setTheme}
      options={[
        { value: 'light', label: 'Claro' },
        { value: 'dark', label: 'Oscuro' },
        { value: 'system', label: 'Como el dispositivo' },
      ]}
    />
  );
}
