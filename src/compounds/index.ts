import sandboxRaw from './sandbox.json';
import type { CompoundData } from '../types/compound';

export interface CompoundRegistryEntry {
  id: string;
  name: string;
  data: CompoundData;
}

const sandbox = sandboxRaw as unknown as CompoundData;

export const DEFAULT_COMPOUND_ID = sandbox.id;

export const COMPOUNDS: readonly CompoundRegistryEntry[] = [
  { id: sandbox.id, name: sandbox.name, data: sandbox },
];

export function getCompoundById(id: string | null | undefined): CompoundData {
  if (id) {
    const match = COMPOUNDS.find((c) => c.id === id);
    if (match) return match.data;
  }
  return sandbox;
}

export function resolveCompoundIdFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const raw = params.get('map');
  if (raw && COMPOUNDS.some((c) => c.id === raw)) {
    return raw;
  }
  return DEFAULT_COMPOUND_ID;
}
