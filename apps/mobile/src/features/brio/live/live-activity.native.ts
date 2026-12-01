import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ActivityState } from './live-activity';

/** Plugin propio (native/ios/App/BrioLiveActivityPlugin.swift). Solo en iOS. */
interface BrioLiveActivityPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  /** `skipped`: la Live Activity tenía cambios sin recoger y no se pisó; hay que traerlos y volver a mandar. */
  start(o: { state: ActivityState }): Promise<{ active: boolean; skipped?: boolean }>;
  update(o: { state: ActivityState }): Promise<{ active: boolean; skipped?: boolean }>;
  end(): Promise<void>;
  /** `finish`: se tocó «Finalizar entreno» en la Live Activity. */
  takeChanges(): Promise<{ state: ActivityState | null; finish?: boolean }>;
  addListener(event: 'change', cb: () => void): Promise<PluginListenerHandle>;
}

const plugin = registerPlugin<BrioLiveActivityPlugin>('BrioLiveActivity');

/** Hay Live Activity si es la app de iOS y el plugin está (builds viejos no lo traen). */
export const liveActivitySupported = () =>
  Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('BrioLiveActivity');

export const liveActivity = plugin;
