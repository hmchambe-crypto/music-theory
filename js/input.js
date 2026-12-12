// Shared input bus: the on-screen keyboard and the microphone both emit notes here.
const listeners = new Set();
export const bus = {
  emit(midi, source) { for (const fn of [...listeners]) fn(midi, source); },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
