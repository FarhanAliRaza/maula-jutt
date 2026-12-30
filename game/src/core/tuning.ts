/* Every number worth tuning by feel is registered here by the module that owns it, so the feel lab can show a slider
   for it without knowing what it is. Keep the object you get back and read from it every time: the lab edits it live.

     const T = tuning('sim.dum', { max: 100, regenPerSec: 6 });
     ... T.max ...                                                                                               */
export type TuningGroup = Record<string, number>;
const groups = new Map<string, TuningGroup>();
const defaults = new Map<string, TuningGroup>();

export function tuning<T extends TuningGroup>(name: string, values: T): T {
  const had = groups.get(name) as T | undefined;
  if (had) return had;
  groups.set(name, values); defaults.set(name, { ...values });
  return values;
}
export const tuningGroups = (): ReadonlyMap<string, TuningGroup> => groups;
export const tuningDefaults = (name: string): Readonly<TuningGroup> | undefined => defaults.get(name);
export function resetTuning(name?: string): void {
  for (const [k, g] of groups) if (!name || name === k) Object.assign(g, defaults.get(k));
}
