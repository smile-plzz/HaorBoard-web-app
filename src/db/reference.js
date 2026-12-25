// Reference lists live in the database so the interface never hardcodes them.
export const CATEGORIES = [
  ['luxury', 'Luxury'], ['premium', 'Premium'], ['standard', 'Standard'], ['budget', 'Budget']
];

export const FACILITIES = [
  ['rooftop', 'Rooftop deck', 'comfort'],
  ['lounge', 'Lounge', 'comfort'],
  ['music-system', 'Music system', 'comfort'],
  ['dining-area', 'Dining area', 'dining'],
  ['onboard-cook', 'Onboard cook', 'dining'],
  ['drinking-water', 'Drinking water', 'dining'],
  ['wifi', 'Wi-Fi', 'power'],
  ['charging-points', 'Charging points', 'power'],
  ['generator', 'Generator', 'power'],
  ['solar-power', 'Solar power', 'power'],
  ['life-jackets', 'Life jackets', 'safety'],
  ['first-aid', 'First-aid kit', 'safety'],
  ['guide', 'Local guide', 'service']
];

export const DESTINATIONS = [
  ['tanguar-haor', 'Tanguar Haor', 'Sunamganj', 'A large wetland in Sunamganj and the best known houseboat destination in the region.'],
  ['tekerghat', 'Tekerghat', 'Tahirpur, Sunamganj', 'A border-side stop near the Meghalaya hills.'],
  ['niladri-lake', 'Niladri Lake', 'Tekerghat, Sunamganj', 'A clear-water former quarry lake, also called Shahid Siraj Lake.'],
  ['jadukata-river', 'Jadukata River', 'Tahirpur, Sunamganj', 'A river flowing down from the Meghalaya hills.'],
  ['shimul-bagan', 'Shimul Bagan', 'Tahirpur, Sunamganj', 'A silk-cotton garden that flowers around late winter.'],
  ['barek-tila', 'Barek Tila', 'Tahirpur, Sunamganj', 'A hillock overlooking the Jadukata river.']
];

export function seedReference(db) {
  const category = db.prepare('INSERT OR IGNORE INTO categories (slug,name,sort_order) VALUES (?,?,?)');
  CATEGORIES.forEach(([slug, name], i) => category.run(slug, name, i));
  const facility = db.prepare('INSERT OR IGNORE INTO facilities (slug,name,category,sort_order) VALUES (?,?,?,?)');
  FACILITIES.forEach(([slug, name, group], i) => facility.run(slug, name, group, i));
  const destination = db.prepare('INSERT OR IGNORE INTO destinations (slug,name,location,description,sort_order) VALUES (?,?,?,?,?)');
  DESTINATIONS.forEach(([slug, name, location, description], i) => destination.run(slug, name, location, description, i));
}
