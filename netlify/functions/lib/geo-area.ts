import directory from './geo-directory.json';

// The subdivision a visitor sits in, for the after-hours line:
// "MatBoss answered 263 after hours calls tonight and booked 188 trials in
// Orange County" / "... in Leeds".
//
// The area NAMES and their per-place terminology come from the owner's
// "US GEOGRAPHIC TARGETING .txt", parsed by scripts/build-geo-directory.mjs, so
// the wording matches what each place actually calls its divisions: counties in
// Texas, parishes in Louisiana, boroughs and census areas in Alaska, ceremonial
// counties in England, council areas in Scotland, principal areas in Wales and
// local government districts in Northern Ireland.
//
// HONEST LIMIT: the source lists names only, with no coordinates or boundaries.
// So this resolves an area only when the IP lookup named a town that is in the
// curated city map below, plus Greater London. Otherwise there is no area to
// name and the line deliberately omits it rather than picking a county at random
// out of a state's list. Coverage is therefore good in and around large cities
// and sparse in rural areas.

export interface GeoArea {
  /** e.g. "Orange County", or "Leeds" for a UK council area. */
  name: string;
  /** e.g. "county", "parish", "council area". */
  term: string;
  /** The state or nation the area belongs to. */
  region: string;
  country: string;
}

interface Directory {
  states: Record<string, { name: string; term: string; termPlural: string; areas: string[] }>;
  nations: Record<string, { name: string; term: string; termPlural: string; areas: string[] }>;
  londonBoroughs: { term: string; termPlural: string; areas: string[] } | null;
}

const data = directory as unknown as Directory;

// Town -> area. Keys are lowercase "town, region". Deliberately small and
// high-confidence: a wrong county is worse than no county.
const CITY_AREAS: Record<string, string> = {
  // United States
  'new york, ny': 'New York County', 'manhattan, ny': 'New York County', 'brooklyn, ny': 'Kings County',
  'queens, ny': 'Queens County', 'bronx, ny': 'Bronx County', 'staten island, ny': 'Richmond County',
  'buffalo, ny': 'Erie County', 'rochester, ny': 'Monroe County', 'syracuse, ny': 'Onondaga County',
  'los angeles, ca': 'Los Angeles County', 'san diego, ca': 'San Diego County', 'san jose, ca': 'Santa Clara County',
  'san francisco, ca': 'San Francisco County', 'fresno, ca': 'Fresno County', 'sacramento, ca': 'Sacramento County',
  'long beach, ca': 'Los Angeles County', 'oakland, ca': 'Alameda County', 'bakersfield, ca': 'Kern County',
  'chicago, il': 'Cook County', 'aurora, il': 'Kane County', 'naperville, il': 'DuPage County',
  'houston, tx': 'Harris County', 'san antonio, tx': 'Bexar County', 'dallas, tx': 'Dallas County',
  'austin, tx': 'Travis County', 'fort worth, tx': 'Tarrant County', 'el paso, tx': 'El Paso County',
  'arlington, tx': 'Tarrant County', 'corpus christi, tx': 'Nueces County', 'plano, tx': 'Collin County',
  'phoenix, az': 'Maricopa County', 'tucson, az': 'Pima County', 'mesa, az': 'Maricopa County',
  'scottsdale, az': 'Maricopa County', 'flagstaff, az': 'Coconino County',
  'philadelphia, pa': 'Philadelphia County', 'pittsburgh, pa': 'Allegheny County', 'allentown, pa': 'Lehigh County',
  'jacksonville, fl': 'Duval County', 'miami, fl': 'Miami-Dade County', 'tampa, fl': 'Hillsborough County',
  'orlando, fl': 'Orange County', 'st. petersburg, fl': 'Pinellas County', 'hialeah, fl': 'Miami-Dade County',
  'tallahassee, fl': 'Leon County', 'fort lauderdale, fl': 'Broward County',
  'columbus, oh': 'Franklin County', 'cleveland, oh': 'Cuyahoga County', 'cincinnati, oh': 'Hamilton County',
  'toledo, oh': 'Lucas County', 'dayton, oh': 'Montgomery County',
  'charlotte, nc': 'Mecklenburg County', 'raleigh, nc': 'Wake County', 'greensboro, nc': 'Guilford County',
  'durham, nc': 'Durham County', 'winston-salem, nc': 'Forsyth County', 'asheville, nc': 'Buncombe County',
  'indianapolis, in': 'Marion County', 'fort wayne, in': 'Allen County', 'evansville, in': 'Vanderburgh County',
  'seattle, wa': 'King County', 'spokane, wa': 'Spokane County', 'tacoma, wa': 'Pierce County',
  'vancouver, wa': 'Clark County', 'bellevue, wa': 'King County',
  'denver, co': 'Denver County', 'colorado springs, co': 'El Paso County', 'aurora, co': 'Arapahoe County',
  'fort collins, co': 'Larimer County', 'boulder, co': 'Boulder County',
  'boston, ma': 'Suffolk County', 'worcester, ma': 'Worcester County', 'springfield, ma': 'Hampden County',
  'cambridge, ma': 'Middlesex County', 'lowell, ma': 'Middlesex County',
  'nashville, tn': 'Davidson County', 'memphis, tn': 'Shelby County', 'knoxville, tn': 'Knox County',
  'chattanooga, tn': 'Hamilton County', 'clarksville, tn': 'Montgomery County',
  'detroit, mi': 'Wayne County', 'grand rapids, mi': 'Kent County', 'ann arbor, mi': 'Washtenaw County',
  'lansing, mi': 'Ingham County', 'flint, mi': 'Genesee County',
  'portland, or': 'Multnomah County', 'salem, or': 'Marion County', 'eugene, or': 'Lane County',
  'las vegas, nv': 'Clark County', 'reno, nv': 'Washoe County', 'henderson, nv': 'Clark County',
  'louisville, ky': 'Jefferson County', 'lexington, ky': 'Fayette County', 'bowling green, ky': 'Warren County',
  'baltimore, md': 'Baltimore County', 'annapolis, md': 'Anne Arundel County', 'rockville, md': 'Montgomery County',
  'milwaukee, wi': 'Milwaukee County', 'madison, wi': 'Dane County', 'green bay, wi': 'Brown County',
  'albuquerque, nm': 'Bernalillo County', 'santa fe, nm': 'Santa Fe County', 'las cruces, nm': 'Doña Ana County',
  'kansas city, mo': 'Jackson County', 'st. louis, mo': 'St. Louis County', 'springfield, mo': 'Greene County',
  'atlanta, ga': 'Fulton County', 'augusta, ga': 'Richmond County', 'columbus, ga': 'Muscogee County',
  'savannah, ga': 'Chatham County', 'athens, ga': 'Clarke County',
  'omaha, ne': 'Douglas County', 'lincoln, ne': 'Lancaster County', 'bellevue, ne': 'Sarpy County',
  'minneapolis, mn': 'Hennepin County', 'st. paul, mn': 'Ramsey County', 'rochester, mn': 'Olmsted County',
  'tulsa, ok': 'Tulsa County', 'oklahoma city, ok': 'Oklahoma County', 'norman, ok': 'Cleveland County',
  'new orleans, la': 'Orleans Parish', 'baton rouge, la': 'East Baton Rouge Parish', 'shreveport, la': 'Caddo Parish',
  'salt lake city, ut': 'Salt Lake County', 'provo, ut': 'Utah County', 'west valley city, ut': 'Salt Lake County',
  'san juan, pr': 'San Juan County',
  'honolulu, hi': 'Honolulu County', 'hilo, hi': 'Hawaii County', 'kailua, hi': 'Honolulu County',
  'anchorage, ak': 'Anchorage Borough', 'fairbanks, ak': 'Fairbanks North Star Borough', 'juneau, ak': 'Juneau Borough',
  'boise, id': 'Ada County', 'meridian, id': 'Ada County', 'nampa, id': 'Canyon County',
  'des moines, ia': 'Polk County', 'cedar rapids, ia': 'Linn County', 'davenport, ia': 'Scott County',
  'little rock, ar': 'Pulaski County', 'fort smith, ar': 'Sebastian County', 'fayetteville, ar': 'Washington County',
  'jackson, ms': 'Hinds County', 'gulfport, ms': 'Harrison County', 'southaven, ms': 'DeSoto County',
  'birmingham, al': 'Jefferson County', 'montgomery, al': 'Montgomery County', 'mobile, al': 'Mobile County',
  'huntsville, al': 'Madison County',
  'charleston, sc': 'Charleston County', 'columbia, sc': 'Richland County', 'greenville, sc': 'Greenville County',
  'richmond, va': 'Richmond County', 'virginia beach, va': 'Virginia Beach', 'norfolk, va': 'Norfolk',
  'chesapeake, va': 'Chesapeake', 'arlington, va': 'Arlington County', 'alexandria, va': 'Alexandria',
  'hartford, ct': 'Hartford County', 'new haven, ct': 'New Haven County', 'stamford, ct': 'Fairfield County',
  'bridgeport, ct': 'Fairfield County',
  'providence, ri': 'Providence County', 'warwick, ri': 'Kent County', 'cranston, ri': 'Providence County',
  'wilmington, de': 'New Castle County', 'dover, de': 'Kent County', 'newark, de': 'New Castle County',
  'portland, me': 'Cumberland County', 'lewiston, me': 'Androscoggin County', 'bangor, me': 'Penobscot County',
  'manchester, nh': 'Hillsborough County', 'nashua, nh': 'Hillsborough County', 'concord, nh': 'Merrimack County',
  'burlington, vt': 'Chittenden County', 'rutland, vt': 'Rutland County', 'montpelier, vt': 'Washington County',
  'billings, mt': 'Yellowstone County', 'missoula, mt': 'Missoula County', 'great falls, mt': 'Cascade County',
  'cheyenne, wy': 'Laramie County', 'casper, wy': 'Natrona County', 'laramie, wy': 'Albany County',
  'fargo, nd': 'Cass County', 'bismarck, nd': 'Burleigh County', 'grand forks, nd': 'Grand Forks County',
  'sioux falls, sd': 'Minnehaha County', 'rapid city, sd': 'Pennington County', 'aberdeen, sd': 'Brown County',
  'wichita, ks': 'Sedgwick County', 'overland park, ks': 'Johnson County', 'topeka, ks': 'Shawnee County',
  'charleston, wv': 'Kanawha County', 'huntington, wv': 'Cabell County', 'morgantown, wv': 'Monongalia County',
  // United Kingdom — city to local authority
  'london, eng': 'Greater London', 'leeds, eng': 'West Yorkshire', 'birmingham, eng': 'West Midlands',
  'manchester, eng': 'Greater Manchester', 'liverpool, eng': 'Merseyside', 'sheffield, eng': 'South Yorkshire',
  'bristol, eng': 'Bristol', 'newcastle upon tyne, eng': 'Tyne and Wear', 'nottingham, eng': 'Nottinghamshire',
  'leicester, eng': 'Leicestershire', 'coventry, eng': 'West Midlands', 'southampton, eng': 'Hampshire',
  'portsmouth, eng': 'Hampshire', 'brighton, eng': 'East Sussex', 'plymouth, eng': 'Devon',
  'norwich, eng': 'Norfolk', 'oxford, eng': 'Oxfordshire', 'cambridge, eng': 'Cambridgeshire',
  'york, eng': 'North Yorkshire', 'bath, eng': 'Somerset', 'exeter, eng': 'Devon',
  'lincoln, eng': 'Lincolnshire', 'derby, eng': 'Derbyshire', 'stoke-on-trent, eng': 'Staffordshire',
  'sunderland, eng': 'Tyne and Wear', 'reading, eng': 'Berkshire', 'milton keynes, eng': 'Buckinghamshire',
  'luton, eng': 'Bedfordshire', 'northampton, eng': 'Northamptonshire', 'ipswich, eng': 'Suffolk',
  'hull, eng': 'East Riding of Yorkshire', 'kingston upon hull, eng': 'East Riding of Yorkshire',
  'middlesbrough, eng': 'North Yorkshire', 'bournemouth, eng': 'Dorset', 'swindon, eng': 'Wiltshire',
  'gloucester, eng': 'Gloucestershire', 'worcester, eng': 'Worcestershire', 'warwick, eng': 'Warwickshire',
  'chester, eng': 'Cheshire', 'blackpool, eng': 'Lancashire', 'preston, eng': 'Lancashire',
  'carlisle, eng': 'Cumbria', 'truro, eng': 'Cornwall', 'hereford, eng': 'Herefordshire',
  'shrewsbury, eng': 'Shropshire', 'stafford, eng': 'Staffordshire', 'bedford, eng': 'Bedfordshire',
  'glasgow, sct': 'Glasgow City', 'edinburgh, sct': 'Edinburgh', 'aberdeen, sct': 'Aberdeen City',
  'dundee, sct': 'Dundee City', 'inverness, sct': 'Highland', 'stirling, sct': 'Stirling',
  'perth, sct': 'Perth and Kinross', 'paisley, sct': 'Renfrewshire',
  'cardiff, wls': 'Cardiff', 'swansea, wls': 'Swansea', 'newport, wls': 'Newport',
  'wrexham, wls': 'Wrexham', 'bangor, wls': 'Gwynedd', 'st davids, wls': 'Pembrokeshire',
  'belfast, nir': 'Belfast', 'derry, nir': 'Derry City and Strabane', 'londonderry, nir': 'Derry City and Strabane',
  'lisburn, nir': 'Lisburn and Castlereagh', 'newry, nir': 'Newry, Mourne and Down',
  'armagh, nir': 'Armagh City, Banbridge and Craigavon', 'bangor, nir': 'Ards and North Down',
};

const LONDON_BOROUGHS = new Set((data.londonBoroughs?.areas ?? []).map((area) => area.toLowerCase()));

/**
 * The subdivision to name for this visitor, or null when it cannot be resolved.
 * Never guesses: an unresolvable town yields null so the caller omits the area.
 */
export function geoArea(place: { country?: unknown; region?: unknown; city?: unknown }): GeoArea | null {
  const country = typeof place.country === 'string' ? place.country.toUpperCase() : '';
  const region = typeof place.region === 'string' ? place.region.toUpperCase() : '';
  const city = typeof place.city === 'string' ? place.city.trim() : '';
  if (!city || !region) return null;

  if (country === 'US') {
    const entry = data.states[region];
    if (!entry) return null;
    const mapped = CITY_AREAS[`${city.toLowerCase()}, ${region.toLowerCase()}`];
    if (mapped && entry.areas.includes(mapped)) return { name: mapped, term: entry.term, region, country };
    return null;
  }

  if (country === 'GB') {
    const entry = data.nations[region];
    if (!entry) return null;
    // A London borough, when the IP named one directly.
    if (LONDON_BOROUGHS.has(city.toLowerCase())) {
      return { name: titleCase(city), term: 'London borough', region, country };
    }
    const mapped = CITY_AREAS[`${city.toLowerCase()}, ${region.toLowerCase()}`];
    if (mapped && entry.areas.includes(mapped)) return { name: mapped, term: entry.term, region, country };
    // The town may itself be the council area or principal area.
    const direct = entry.areas.find((area) => area.toLowerCase() === city.toLowerCase());
    if (direct) return { name: direct, term: entry.term, region, country };
    return null;
  }

  return null;
}

function titleCase(value: string): string {
  return value.replace(/\w\S*/g, (word) => word[0].toUpperCase() + word.slice(1));
}

/** "Orange County", "the West Midlands", used inside the after-hours sentence. */
export function areaPhrase(area: GeoArea | null): string | null {
  if (!area) return null;
  // Ceremonial counties and council areas read without "the"; counties read fine either way.
  return area.name;
}

export const geoDirectorySize = Object.keys(data.states).length
  + Object.keys(data.nations).length
  + Object.values(data.states).reduce((n, s) => n + s.areas.length, 0)
  + Object.values(data.nations).reduce((n, s) => n + s.areas.length, 0);
