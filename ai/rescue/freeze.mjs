import {freeze} from '../value/deal.mjs';
import {sizes} from '../neural/protocol.mjs';
await freeze(process.argv[2],false,Object.fromEntries(Object.entries(sizes).filter(([k])=>k.endsWith('38')&&k!=='confirm38'&&k!=='rare34')));
