// Titles, descriptions, canonical URLs and structured data. Nothing here may claim ratings,
// availability or offers: HaorBoard only lists boats and passes travellers to operators.
const SITE = 'HaorBoard';
const SCHEMA_ORG = 'https://schema.org';

// Catalogue query parameters, and the values that mean "nothing chosen".
const FILTER_KEYS = ['q', 'basis', 'price_min', 'price_max', 'guests', 'room_capacity', 'category', 'ac',
  'facility', 'duration', 'destination', 'meals', 'date', 'sort', 'page'];
const DEFAULTS = { basis: 'person', sort: 'recommended', page: '1' };

const origin = baseUrl => String(baseUrl || '').replace(/\/+$/, '');
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim();

/** One line of at most `max` characters, cut at a word boundary. */
export function excerpt(text, max = 160) {
  const line = clean(text);
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[.,;:]+$/, '')}…`;
}

function values(filters, key) {
  const value = typeof filters.getAll === 'function' ? filters.getAll(key) : filters[key];
  return [value].flat().filter(v => v !== undefined && v !== null && v !== '');
}

export function homeMeta(baseUrl) {
  const url = `${origin(baseUrl)}/`;
  const description = 'Browse houseboats around Sunamganj and Tanguar Haor, compare rooms, trips and advertised prices, ' +
    'then contact the operator by phone or WhatsApp.';
  return {
    title: `${SITE}: houseboats in Sunamganj and Tanguar Haor`,
    description,
    canonical: url,
    jsonLd: { '@context': SCHEMA_ORG, '@type': 'WebSite', name: SITE, url, description, inLanguage: 'en' }
  };
}

export function catalogMeta(baseUrl, filters = {}) {
  const url = `${origin(baseUrl)}/boats`;
  const page = Number(values(filters, 'page')[0]) || 1;
  const filtered = FILTER_KEYS.some(key => values(filters, key).some(v => String(v) !== DEFAULTS[key]));
  const title = `Houseboats in Sunamganj${page > 1 ? `, page ${page}` : ''} | ${SITE}`;
  const description = 'Houseboat listings for Sunamganj and Tanguar Haor. Filter by trip length, destination, ' +
    'group size, facilities and price, then contact the operator.';
  if (filtered) return { title, description, canonical: url, noindex: true };
  return {
    title, description, canonical: url,
    jsonLd: { '@context': SCHEMA_ORG, '@type': 'CollectionPage', name: 'Houseboats in Sunamganj', url, description }
  };
}

function coverImage(boat, base) {
  const cover = boat.photos?.find(photo => photo.is_cover) || boat.photos?.[0];
  if (!cover?.url || !URL.canParse(cover.url, `${base}/`)) return undefined;
  return new URL(cover.url, `${base}/`).href;
}

export function boatMeta(boat, baseUrl) {
  const base = origin(baseUrl);
  const url = `${base}/boats/${encodeURIComponent(boat.slug)}`;
  const location = clean(boat.location);
  const demo = Boolean(boat.is_demo);
  const indexable = !demo && boat.listing_status === 'published';
  const summary = [boat.tagline, boat.description].map(clean).filter(Boolean)
    .map(part => /[.!?।]$/.test(part) ? part : `${part}.`).join(' ');
  const fallback = `${boat.name}, a houseboat listed on ${SITE}${location ? ` at ${location}` : ''}.`;
  const image = coverImage(boat, base);
  const meta = {
    title: demo ? `${boat.name} (demonstration listing) | ${SITE}`
      : `${boat.name}: houseboat, ${location || 'Sunamganj'} | ${SITE}`,
    description: excerpt(`${demo ? 'Demonstration listing. ' : ''}${summary || fallback}`),
    canonical: url,
    ...(image ? { ogImage: image } : {})
  };
  if (!indexable) return { ...meta, noindex: true };

  const facilities = (boat.facilities || []).map(facility => (
    { '@type': 'LocationFeatureSpecification', name: facility.name, value: true }));
  return {
    ...meta,
    jsonLd: [
      {
        '@context': SCHEMA_ORG, '@type': 'Accommodation', name: boat.name, url,
        description: excerpt(summary || fallback, 300),
        ...(location ? { address: location } : {}),
        ...(image ? { image } : {}),
        ...(facilities.length ? { amenityFeature: facilities } : {})
      },
      {
        '@context': SCHEMA_ORG, '@type': 'BreadcrumbList',
        itemListElement: [['Home', `${base}/`], ['Houseboats', `${base}/boats`], [boat.name, url]]
          .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item }))
      }
    ]
  };
}
