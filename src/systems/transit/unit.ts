import type { Names } from '@/systems/roads/api';
import type { Vehicle } from '@/systems/vehicles/api';
import type { TransitMode, TransitUnit } from './api';
/** what ride.ts needs to know about anything one can board */
export interface Unit extends TransitUnit {
  readonly mode: TransitMode; cars: Vehicle[]; dest: Names; doorsOpen: boolean; atStop: Names | null; next: Names | null;
  /** metres to the next stop; stops until the terminus */
  toNext: number; stopsLeft: number; terminal: boolean;
  /** seconds the doors stay open yet; raise it to wait for somebody */
  dwell: number; pinned: boolean;
  /** somebody aboard is in a hurry: ignore lights */
  express: boolean;
  drive?: { throttle: number; brake: number } | null;
  /** asks to stop as soon as it can (marshrutkas) */
  hail?(): void;
}
