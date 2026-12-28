// Data-driven port area; edit assets-src/port/build.ts and src/landmarks/port_lib/area.ts, not this file.
import { portArea } from '../port_lib/area';
import data from './data.json';
export default portArea(data as any);
