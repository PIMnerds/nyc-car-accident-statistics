// Cleaning: one spelling per street, one name per cause, one of 11 types per vehicle.

// ---------------------------------------------------------------- streets
// One name per street, in three steps:
//   1. spellStreet: upper-case, drop punctuation, spell out abbreviations (BLVD -> BOULEVARD, CONC -> CONCOURSE),
//      ordinals as numbers (THIRD AVENUE and 3RD AVE -> 3 AVENUE), a direction letter at either end written out
//      (N CONDUIT AVE -> NORTH CONDUIT AVENUE, ASTORIA BLVD N -> ASTORIA BOULEVARD NORTH).
//   2. STREET_ALIAS: names known to be one street, each checked against the coordinates of both spellings. Different
//      roads that share a name stay apart (Astoria Boulevard North and South, service roads, ramps, exits).
//   3. Names that are equal once spaces are removed are one street (VANWYCK and VAN WYCK): the spelling used most
//      often in the borough wins, except that VAN is always a word of its own.
const SUFFIX = {
  AVE: 'AVENUE', AV: 'AVENUE', AVENU: 'AVENUE', AVEUNE: 'AVENUE', AVNEUE: 'AVENUE', BLVD: 'BOULEVARD', BLV: 'BOULEVARD', BLVR: 'BOULEVARD', BL: 'BOULEVARD', BLVE: 'BOULEVARD',
  RD: 'ROAD', PKWY: 'PARKWAY', PKY: 'PARKWAY', PKWAY: 'PARKWAY', EXPY: 'EXPRESSWAY', EXPWY: 'EXPRESSWAY',
  EXWY: 'EXPRESSWAY', EXPRWY: 'EXPRESSWAY', HWY: 'HIGHWAY', HIWAY: 'HIGHWAY', PL: 'PLACE', LN: 'LANE',
  CT: 'COURT', TER: 'TERRACE', TERR: 'TERRACE', CIR: 'CIRCLE', SQ: 'SQUARE', PLZ: 'PLAZA', BRG: 'BRIDGE',
  TPKE: 'TURNPIKE', BWAY: 'BROADWAY', STS: 'STREETS', STREEET: 'STREET', FWY: 'FREEWAY', CONC: 'CONCOURSE', EXT: 'EXTENSION', EXTENTION: 'EXTENSION',
  CRES: 'CRESCENT', GRN: 'GREEN', VLG: 'VILLAGE', HTS: 'HEIGHTS', TRWY: 'THRUWAY', THWY: 'THRUWAY', RDWY: 'ROADWAY', QNS: 'QUEENS', ESPL: 'ESPLANADE', BCH: 'BEACH',
};
const DIRS = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST' };
const ORDINAL = { FIRST: '1', SECOND: '2', THIRD: '3', FOURTH: '4', FIFTH: '5', SIXTH: '6', SEVENTH: '7', EIGHTH: '8', NINTH: '9', TENTH: '10', ELEVENTH: '11', TWELFTH: '12', THIRTEENTH: '13' };
const STREET_ALIAS = {
  'BREWER BOULEVARD': 'GUY R BREWER BOULEVARD', 'GUY BREWER BOULEVARD': 'GUY R BREWER BOULEVARD', 'GUY R BREWER': 'GUY R BREWER BOULEVARD',
  'FRANKLIN D ROOSEVELT DRIVE': 'FDR DRIVE', 'FRANKLIN ROOSEVELT DRIVE': 'FDR DRIVE', 'ROOSEVELT DRIVE': 'FDR DRIVE', FDR: 'FDR DRIVE',
  'FDR DRIVE NORTH': 'FDR DRIVE', 'FDR DRIVE SOUTH': 'FDR DRIVE', 'FDR DRIVE N B': 'FDR DRIVE', 'FDR DRIVE S B': 'FDR DRIVE',
  'AVENUE OF THE AMERICAS': '6 AVENUE', 'AVENUE OF AMERICAS': '6 AVENUE', 'AMERICAS AVENUE': '6 AVENUE',
  'QUEENS MIDTOWN EXPRESSWAY': 'LONG ISLAND EXPRESSWAY', LIE: 'LONG ISLAND EXPRESSWAY',
  'HARDING EXPRESSWAY': 'HORACE HARDING EXPRESSWAY', 'HORACE HARDING': 'HORACE HARDING EXPRESSWAY', 'HORRACE HARDING EXPRESSWAY': 'HORACE HARDING EXPRESSWAY',
  'HUDSON PARKWAY': 'HENRY HUDSON PARKWAY', 'ROBINSON PARKWAY': 'JACKIE ROBINSON PARKWAY',
  'GRANT HIGHWAY': 'EDWARD L GRANT HIGHWAY', 'EDWARD L GRANT': 'EDWARD L GRANT HIGHWAY',
  'GRANT CIRCLE': 'HUGH J GRANT CIRCLE', 'HUGH GRANT CIRCLE': 'HUGH J GRANT CIRCLE',
  'KENNEDY EXPRESSWAY': 'JFK EXPRESSWAY', 'JOHN F KENNEDY EXPRESSWAY': 'JFK EXPRESSWAY',
  'MAJOR DEEGAN': 'MAJOR DEEGAN EXPRESSWAY', 'VAN WYCK': 'VAN WYCK EXPRESSWAY', VANWYCK: 'VAN WYCK EXPRESSWAY',
  'BROOKLYN QUEENS': 'BROOKLYN QUEENS EXPRESSWAY', 'GOWANUS EXPRESSWAY BQE': 'GOWANUS EXPRESSWAY',
  'CROSS BRONX EXTENSION': 'CROSS BRONX EXPRESSWAY EXTENSION',
  'BOYLAND STREET': 'THOMAS S BOYLAND STREET', 'THOMAS BOYLAND STREET': 'THOMAS S BOYLAND STREET', 'THOMAS BOYLAND': 'THOMAS S BOYLAND STREET', 'THOMAS S BOYLAND': 'THOMAS S BOYLAND STREET',
  'CAPODANNO BOULEVARD': 'FATHER CAPODANNO BOULEVARD', 'ZEISER PLACE': 'FATHER ZEISER PLACE', 'LOW TERRACE': 'DANIEL LOW TERRACE',
  'DOUGLASS BOULEVARD': 'FREDERICK DOUGLASS BOULEVARD', 'FREDERICK DOUGLAS BOULEVARD': 'FREDERICK DOUGLASS BOULEVARD', 'FREDRICK DOUGLASS BOULEVARD': 'FREDERICK DOUGLASS BOULEVARD',
  VANDERVORT: 'VANDERVOORT AVENUE', 'VANDERVORT AVENUE': 'VANDERVOORT AVENUE', 'ELDERTS LANE': 'ELDERT LANE', 'CYPRESS HILL STREET': 'CYPRESS HILLS STREET',
  'VAN SIDERIN AVENUE': 'VAN SINDEREN AVENUE', 'KEW GARDEN ROAD': 'KEW GARDENS ROAD', 'COMMONWLTH AVENUE': 'COMMONWEALTH AVENUE', 'SCHIEFELIN AVENUE': 'SCHIEFFELIN AVENUE',
  'BRONX RIV AVENUE': 'BRONX RIVER AVENUE', 'FORT GEORGE HL': 'FORT GEORGE HILL', 'EPSOM CRSE': 'EPSOM COURSE', 'AVENUE ST JOHN': 'AVENUE SAINT JOHN', 'PROSPECT PARK SW': 'PROSPECT PARK SOUTHWEST',
  'NORTH CONDUIT': 'NORTH CONDUIT AVENUE', 'NORTH CONDUIT BOULEVARD': 'NORTH CONDUIT AVENUE', 'SOUTH CONDUIT': 'SOUTH CONDUIT AVENUE', 'SOUTH CONDUIT BOULEVARD': 'SOUTH CONDUIT AVENUE',
  'QUEENS MIDTOWN TUNL': 'QUEENS MIDTOWN TUNNEL', 'MALCOLM X': 'MALCOLM X BOULEVARD',
  'ED KOCH QUEENSBORO BRIDGE': 'QUEENSBORO BRIDGE', 'ED KOTCH QUEENSBORO BRIDGE': 'QUEENSBORO BRIDGE', 'ED KOCH BRIDGE': 'QUEENSBORO BRIDGE', 'QUEENS BORO BRIDGE': 'QUEENSBORO BRIDGE', 'QUEENSBOROUGH BRIDGE': 'QUEENSBORO BRIDGE',
  'VERRAZZANO BRIDGE': 'VERRAZANO BRIDGE', 'VERRAZANO NARROWS BRIDGE': 'VERRAZANO BRIDGE', 'VERRAZZANO NARROWS BRIDGE': 'VERRAZANO BRIDGE',
  'RFK BRIDGE': 'TRIBOROUGH BRIDGE', 'ROBERT F KENNEDY BRIDGE': 'TRIBOROUGH BRIDGE', 'TRIBORO BRIDGE': 'TRIBOROUGH BRIDGE', 'RFK TRIBOROUGH BRIDGE': 'TRIBOROUGH BRIDGE',
  'KOSCIUSKO BRIDGE': 'KOSCIUSZKO BRIDGE', 'MANHATTAN BR': 'MANHATTAN BRIDGE', 'ED KOCH QUEENSBOROUGH BRIDGE': 'QUEENSBORO BRIDGE', NULL: '',
  '6H AVENUE': '6 AVENUE', 'BEDFORD PARK BOULEVARD WEST': 'WEST BEDFORD PARK BOULEVARD',
};
// Short names that are one street only inside the borough named.
const STREET_ALIAS_IN = {
  MANHATTAN: { 'POWELL BOULEVARD': 'ADAM CLAYTON POWELL JR BOULEVARD', 'ADAM CLAYTON POWELL': 'ADAM CLAYTON POWELL JR BOULEVARD', 'ADAM CLAYTON POWELL BOULEVARD': 'ADAM CLAYTON POWELL JR BOULEVARD' },
  QUEENS: { 'KENNEDY STREET': 'CORPORAL KENNEDY STREET', 'CORP KENNEDY STREET': 'CORPORAL KENNEDY STREET', 'SAINT NICHOLAS': 'SAINT NICHOLAS AVENUE' },
  BROOKLYN: { 'MOTHER GASTON': 'MOTHER GASTON BOULEVARD', 'MOTHER GASTON AVENUE': 'MOTHER GASTON BOULEVARD', 'STONE AVENUE': 'MOTHER GASTON BOULEVARD' },
};
const BOROUGH_NAMES = ['BRONX', 'BROOKLYN', 'MANHATTAN', 'QUEENS', 'STATEN ISLAND'];

const spellCache = new Map();
function spellStreet(raw) {
  const hit = spellCache.get(raw);
  if (hit !== undefined) return hit;
  const toks = raw.toUpperCase().replace(/&/g, ' AND ').replace(/['\u2019`]/g, '').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  let tail = '';
  if (toks.length > 2 && DIRS[toks[toks.length - 1]]) tail = ' ' + DIRS[toks.pop()];
  const n = toks.length;
  let out = toks.map((t, i) => {
    const m = /^(\d+)(ST|ND|RD|TH)$/.exec(t);
    if (m) return m[1];
    if (n > 1 && i === 0 && DIRS[t]) return DIRS[t];
    if (n > 1 && i === 0 && t === 'ST') return 'SAINT';
    if (n > 1 && i === 0 && t === 'DR') return 'DOCTOR';
    if (n > 1 && i === 0 && t === 'MT') return 'MOUNT';
    if (n > 1 && i === 0 && t === 'FT') return 'FORT';
    if (n > 1 && i === n - 1 && t === 'ST') return 'STREET';
    if (n > 1 && i === n - 1 && t === 'DR') return 'DRIVE';
    if (t === 'ST' && /^\d+$/.test(toks[i - 1] ?? '')) return 'STREET'; // 145 ST BRIDGE
    return SUFFIX[t] ?? t;
  });
  out = out.map((t, i) => (ORDINAL[t] && /^(AVENUE|STREET|PLACE|ROAD|COURT|DRIVE|LANE)$/.test(out[i + 1] ?? '') ? ORDINAL[t] : t));
  let s = out.join(' ') + tail;
  // A highway's direction of travel is not a different road; a bridge's level or roadway is not a different bridge.
  s = s.replace(/^(.+ EXPRESSWAY) (?:EB|WB|NB|SB|[NSEW] ?B|NORTH|SOUTH|EAST|WEST|WES|EAS|NORTHBOUND|SOUTHBOUND|EASTBOUND|WESTBOUND|N|S|E|W)$/, '$1');
  s = s.replace(/^(.+ BR(?:IDGE)?) (?:UPPER|LOWER|INNER|OUTER)(?: (?:ROADWAY|LEVEL))?$/, '$1');
  s = STREET_ALIAS[s] ?? s;
  spellCache.set(raw, s);
  return s;
}

// Crashes logged by address: the street name is empty and the other street field holds a house number and a street
// ("235       CYPRESS AVENUE", "70-11     QUEENS BOULEVARD"). The street is what follows the house number. A bare numbered
// street ("12 AVENUE") has no house number, and a value with no number in front is taken as the street.
const NUMBERED_STREET = /^\d+(ST|ND|RD|TH)? (AVENUE|AVE|AV|STREET|ST|ROAD|RD|DRIVE|DR|PLACE|PL|LANE|LN|COURT|CT|TERRACE|TER|BOULEVARD|BLVD)$/i;
export function addressStreet(off) {
  const t = (off || '').trim().replace(/\s+/g, ' ');
  if (!t || !/^\d/.test(t) || NUMBERED_STREET.test(t)) return t;
  return t.replace(/^\S+ ?/, '');
}

const squashKey = (s) => s.replace(/ /g, '') + '|' + (s.match(/\d+/g) ?? []).join('-'); // spaces out, numbers kept as they stand
const vanSpaced = (s) => /(^| )VAN /.test(s);
let squash = null; // squash key -> Map(borough or '' -> spelling)

/**
 * Learns each street's usual spelling, in the whole city and in each borough, from every crash record (the street,
 * or the street of the address, and the cross street). Call once before normStreet.
 */
export function learnStreets(records) {
  const n = new Map(); // key -> Map(borough|spelling -> uses), '' = whole city
  const add = (raw, b) => {
    if (!raw) return;
    const s = spellStreet(raw);
    if (!s) return;
    const k = squashKey(s);
    let m = n.get(k);
    if (!m) n.set(k, (m = new Map()));
    for (const a of b ? ['', b] : ['']) m.set(a + '|' + s, (m.get(a + '|' + s) ?? 0) + 1);
  };
  for (const r of records) {
    const b = (r[3] || '').trim().toUpperCase();
    add(r[7] || addressStreet(r[8]), b);
    add(r[9], b);
  }
  squash = new Map();
  for (const [k, m] of n) {
    const best = {};
    for (const [key, uses] of m) {
      const [b, s] = key.split('|');
      const c = (best[b] ??= { s, uses });
      if ((vanSpaced(s) && !vanSpaced(c.s)) || (vanSpaced(s) === vanSpaced(c.s) && (uses > c.uses || (uses === c.uses && s < c.s)))) best[b] = { s, uses };
    }
    squash.set(k, new Map(Object.entries(best).map(([b, c]) => [b, c.s])));
  }
}

const streetCache = new Map();
/** The one name of a street. `borough` picks the borough's usual spelling and its own short names; '' = borough not known. */
export function normStreet(raw, borough = '') {
  if (!raw) return '';
  if (!squash) throw new Error('Call learnStreets first.');
  const ck = borough + '|' + raw;
  const hit = streetCache.get(ck);
  if (hit !== undefined) return hit;
  const b = BOROUGH_NAMES.includes(borough) ? borough : '';
  let s = spellStreet(raw);
  s = STREET_ALIAS_IN[b]?.[s] ?? s;
  const m = s ? squash.get(squashKey(s)) : null;
  s = m?.get(b) ?? m?.get('') ?? s;
  streetCache.set(ck, s);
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
/** Police named no cause for a vehicle when the record says only this, or nothing. */
export const NO_CAUSE = new Set(['unspecified', 'does not apply']);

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
  // "Standing Scooter" is the label police used from 2025 in place of "E-Scooter".
  [/^(STANDING|STAND UP) SCOOTER/, 'escooter'],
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
