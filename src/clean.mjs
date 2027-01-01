// Cleaning: one spelling per street, one name per cause, one of 11 types per vehicle.

// ---------------------------------------------------------------- streets
// Upper-case, drop punctuation, spell out abbreviations (BLVD -> BOULEVARD, N CONDUIT AVE -> NORTH
// CONDUIT AVENUE), drop ordinal endings (34TH -> 34), merge a few roads known by two names.
const SUFFIX = {
  AVE: 'AVENUE', AV: 'AVENUE', AVENU: 'AVENUE', BLVD: 'BOULEVARD', BLV: 'BOULEVARD', BLVR: 'BOULEVARD',
  RD: 'ROAD', PKWY: 'PARKWAY', PKY: 'PARKWAY', PKWAY: 'PARKWAY', EXPY: 'EXPRESSWAY', EXPWY: 'EXPRESSWAY',
  EXWY: 'EXPRESSWAY', EXPRWY: 'EXPRESSWAY', HWY: 'HIGHWAY', HIWAY: 'HIGHWAY', PL: 'PLACE', LN: 'LANE',
  CT: 'COURT', TER: 'TERRACE', TERR: 'TERRACE', CIR: 'CIRCLE', SQ: 'SQUARE', PLZ: 'PLAZA', BRG: 'BRIDGE',
  TPKE: 'TURNPIKE', BWAY: 'BROADWAY', STS: 'STREETS',
};
const DIRS = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST' };
const STREET_ALIAS = {
  'BREWER BOULEVARD': 'GUY R BREWER BOULEVARD',
  'GUY BREWER BOULEVARD': 'GUY R BREWER BOULEVARD',
  'FRANKLIN D ROOSEVELT DRIVE': 'FDR DRIVE',
  'AVENUE OF THE AMERICAS': '6 AVENUE',
  'QUEENS MIDTOWN EXPRESSWAY': 'LONG ISLAND EXPRESSWAY',
};
const streetCache = new Map();
export function normStreet(raw) {
  if (!raw) return '';
  const hit = streetCache.get(raw);
  if (hit !== undefined) return hit;
  const toks = raw.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const n = toks.length;
  const out = toks.map((t, i) => {
    const m = /^(\d+)(ST|ND|RD|TH)$/.exec(t);
    if (m) return m[1];
    if (n > 1 && i === 0 && DIRS[t]) return DIRS[t];
    if (n > 1 && i === 0 && t === 'ST') return 'SAINT';
    if (n > 1 && i === 0 && t === 'DR') return 'DOCTOR';
    if (n > 1 && i === 0 && t === 'MT') return 'MOUNT';
    if (n > 1 && i === 0 && t === 'FT') return 'FORT';
    if (n > 1 && i === n - 1 && t === 'ST') return 'STREET';
    if (n > 1 && i === n - 1 && t === 'DR') return 'DRIVE';
    return SUFFIX[t] ?? t;
  });
  let s = out.join(' ');
  s = STREET_ALIAS[s] ?? s;
  streetCache.set(raw, s);
  return s;
}

// ---------------------------------------------------------------- causes
const FACTOR_ALIAS = {
  illnes: 'illness',
  'cell phone (hand held)': 'cell phone (hand-held)',
  'cell phone (hand-held)': 'cell phone (hand-held)',
  'cell phone (hands-free)': 'cell phone (hands-free)',
  'cell phone (hand free)': 'cell phone (hands-free)',
  'unsafe lane changing': 'unsafe lane changing',
};
export function factorKey(raw) {
  if (!raw) return null;
  const t = raw.trim().replace(/\s+/g, ' ').replace(/\.$/, '');
  if (!t) return null;
  const k = t.toLowerCase();
  if (/^\d+$/.test(k)) return 'invalid code (numeric)';
  return FACTOR_ALIAS[k] ?? k;
}

// ---------------------------------------------------------------- vehicles
// The table holds the most common values exactly; the rules then catch the rest, first match wins.
export const CLASS_LABEL = {
  car: 'Passenger car / SUV', taxi: 'Taxi and for-hire', pickup_van: 'Pickup / van', large_truck: 'Large truck',
  bus: 'Bus (incl. school bus)', motorcycle: 'Motorcycle', moped_scooter: 'Moped / scooter (motorized)',
  ebike: 'E-bike', escooter: 'E-scooter', bicycle: 'Bicycle', other_unknown: 'Other / unknown',
};
const VEH_EXACT = {
  'SEDAN': 'car', '4 DR SEDAN': 'car', '2 DR SEDAN': 'car', 'STATION WAGON SPORT UTILITY VEHICLE': 'car',
  'PASSENGER VEHICLE': 'car', 'SPORT UTILITY STATION WAGON': 'car', 'SUV': 'car', 'CONVERTIBLE': 'car',
  '3 DOOR': 'car', 'COUPE': 'car', 'TAXI': 'taxi', 'LIVERY VEHICLE': 'taxi', 'LIMOUSINE': 'taxi',
  'VAN': 'pickup_van', 'PICKUP TRUCK': 'pickup_van', 'PICK UP TRUCK': 'pickup_van', 'PK': 'pickup_van',
  'CARRY ALL': 'pickup_van', 'SMALL COM VEH 4 TIRES': 'pickup_van', 'MINIVAN': 'pickup_van',
  'LARGE COM VEH 6 OR MORE TIRES': 'large_truck', 'BOX TRUCK': 'large_truck', 'DUMP': 'large_truck',
  'FLAT BED': 'large_truck', 'TRACTOR TRUCK DIESEL': 'large_truck', 'TRACTOR TRUCK GASOLINE': 'large_truck',
  'TANKER': 'large_truck', 'CONCRETE MIXER': 'large_truck', 'GARBAGE OR REFUSE': 'large_truck',
  'REFRIGERATED VAN': 'large_truck', 'BEVERAGE TRUCK': 'large_truck', 'TOW TRUCK WRECKER': 'large_truck',
  'TOW TRUCK': 'large_truck', 'FLAT RACK': 'large_truck', 'STAKE OR RACK': 'large_truck', 'OPEN BODY': 'large_truck',
  'ARMORED TRUCK': 'large_truck', 'LIFT BOOM': 'large_truck', 'CHASSIS CAB': 'large_truck',
  'BUS': 'bus', 'SCHOOL BUS': 'bus', 'OMNIBUS': 'bus',
  'MOTORCYCLE': 'motorcycle', 'MINIBIKE': 'motorcycle', 'MINICYCLE': 'motorcycle', 'DIRT BIKE': 'motorcycle', 'MC': 'motorcycle',
  'MOPED': 'moped_scooter', 'SCOOTER': 'moped_scooter', 'MOTORSCOOTER': 'moped_scooter',
  'E BIKE': 'ebike', 'E BIKE MUST HAVE PEDALS': 'ebike', 'EBIKE': 'ebike', 'ELECTRIC BIKE': 'ebike',
  'E SCOOTER': 'escooter', 'ESCOOTER': 'escooter', 'ELECTRIC SCOOTER': 'escooter',
  'BIKE': 'bicycle', 'BICYCLE': 'bicycle',
  'UNKNOWN': 'other_unknown', 'UNK': 'other_unknown', 'OTHER': 'other_unknown',
  'AMBULANCE': 'other_unknown', 'FIRE TRUCK': 'other_unknown', 'PEDICAB': 'other_unknown',
};
const VEH_RULES = [
  [/^(UNKNOWN|UNK|NONE|NA|N A|UNKNOWN VEHICLE|OTHER|\d+)$/, 'other_unknown'],
  [/AMBULANCE|FIRE ?TRUCK|\bFDNY\b|\bEMS\b|POLICE|\bNYPD\b|\bFIRE\b/, 'other_unknown'],
  [/\bE ?BIKE\b|EBIKE|ELECTRIC BIKE|ELECTRIC BICYCLE|\bE BICYCLE\b|^E BIK/, 'ebike'],
  [/\bE ?SCOOT|ESCOOT|ELECTRIC SCOOT|ELEC SCOOT|^E SCO|^ELECTRIC S$|^ELEC SC/, 'escooter'],
  [/MOTORCYCLE|MOTOR CYCLE|MOTORBIKE|MOTOR BIKE|MINI ?BIKE|MINI ?CYCLE|DIRT ?BIKE|POCKET ?BIKE|\bMC\b/, 'motorcycle'],
  [/MOPED|SCOOTER|VESPA|^SCOOT$|MOTOR SCOO|GAS SCOOT/, 'moped_scooter'],
  [/BICYCLE|BICYCLIST|^BIKE$|PEDAL|^CYCLE$/, 'bicycle'],
  [/\bBUS\b|OMNIBUS|MINIBUS|\bCOACH\b|^MTA B$|^SCHOO$/, 'bus'],
  [/^CAB$|\bTAXI|\bLIVERY\b|LIMO|FOR HIRE|\bUBER\b|\bLYFT\b|CAR SERVICE/, 'taxi'],
  [/PICK ?UP|^PK$|\bPK\b|^PICK$/, 'pickup_van'],
  [/TRACTOR|TRUCK|\bDUMP|FLAT ?BED|\bTANK|CONCRETE|MIXER|GARBAGE|REFUSE|REFRIG|BEVERAGE|\bSTAKE|FLAT RACK|OPEN BODY|^TOW\b|\bTOW\b|WRECKER|TRAILER|ARMORED|CHASSIS|LIFT BOOM|CRANE|\bSEMI\b|LARGE COM|18 WHEEL|BOX|LUMBER|CEMENT|ROLL OFF|SANITATION|^TRAIL$|^TRL$|^TRAC|\bRACK\b|DELIVERY T$|REFG/, 'large_truck'],
  [/\bVAN\b|MINIVAN|MINI VAN|VANETTE|CARGO|SMALL COM|\bPANEL\b|SPRINTER|^VAN T$/, 'pickup_van'],
  [/SEDAN|STATION WAGON|SPORT UTIL|\bSUV\b|PASSENGER|CONVERTIBLE|COUPE|HATCH|\b[234] ?(DR|DOOR)\b|STATION WAGON|SUBURBAN|SUBN|JEEP|\bCAR\b|^PAS$/, 'car'],
];
const vehCache = new Map();
export function classifyVehicle(raw) {
  let hit = vehCache.get(raw);
  if (hit) return hit;
  const v = raw.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (VEH_EXACT[v]) hit = { cls: VEH_EXACT[v], via: 'table', norm: v };
  else {
    hit = { cls: 'other_unknown', via: 'default', norm: v };
    for (const [re, cls] of VEH_RULES) if (re.test(v)) { hit = { cls, via: 'rule', norm: v }; break; }
  }
  vehCache.set(raw, hit);
  return hit;
}
