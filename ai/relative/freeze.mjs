import {freeze} from '../value/deal.mjs';
import {sizes} from '../neural/protocol.mjs';
await freeze(process.argv[2],false,Object.fromEntries(Object.entries(sizes).filter(([k])=>k.endsWith('22')&&((k==='rep22')===process.argv.includes('--replicate')))));
