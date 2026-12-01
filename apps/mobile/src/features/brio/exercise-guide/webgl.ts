/** ¿Hay WebGL? Sin él (o en pruebas) no se ofrece la vista 3D. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
