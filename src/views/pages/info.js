// Information pages, sitemap and robots rules.
import { html, escapeHtml } from '../html.js';
import { layout } from '../layout.js';

export const INFO_PATHS = ['/how-it-works', '/about', '/privacy', '/list-your-boat'];

const origin = baseUrl => String(baseUrl || '').replace(/\/+$/, '');

function page({ baseUrl, user }, { path, title, description, active, body }) {
  return layout({
    title: `${title} | HaorBoard`,
    description,
    canonical: origin(baseUrl) + path,
    user,
    active,
    body: html`<div class="page"><article class="prose">${body}</article></div>`
  });
}

export function howItWorksPage(request) {
  return page(request, {
    path: '/how-it-works',
    title: 'How it works',
    description: 'How travellers find a houseboat on HaorBoard and contact its operator, and how operators list a boat.',
    active: 'how',
    body: html`
      <h1>How HaorBoard works</h1>
      <p>HaorBoard lists houseboats around Sunamganj and Tanguar Haor. You find a boat here, then talk to its
      operator by phone or WhatsApp. Whatever you arrange after that is between you and the operator.
      HaorBoard takes no bookings and no payments.</p>

      <h2>For travellers</h2>
      <ol>
        <li><a href="/boats">Browse the boats</a> and narrow the list by trip length, destination, group size,
        facilities or price.</li>
        <li>Open a listing to read about its rooms, trips, meals, inclusions, exclusions and advertised prices.</li>
        <li>Call the operator or send a WhatsApp message using the number on the listing.</li>
        <li>Agree the date, price and terms with the operator directly.</li>
      </ol>

      <h3>Reading prices and dates</h3>
      <ul>
        <li>Every price is shown with its unit, such as per person, per room or whole boat. These are not the same
        thing, so compare like with like and ask for the total for your group.</li>
        <li>An advertised departure date is a schedule the operator has published. It does not tell you whether
        there is still space. Ask.</li>
        <li>Listings are written by operators. Details can change, so confirm anything that matters to you.</li>
        <li>Listings marked as demonstrations are examples. They have no contact numbers.</li>
      </ul>

      <h3>Questions worth asking the operator</h3>
      <ul>
        <li>What is the total for our group, and what does it include and leave out?</li>
        <li>Where and when do we board, and when do we get back?</li>
        <li>Which stops are on this trip, and is access to them currently permitted?</li>
        <li>Are there life jackets for everyone, including children?</li>
        <li>What happens if the weather or water level changes the plan, or if we have to cancel?</li>
        <li>Can you send the agreed date, price and terms in writing?</li>
      </ul>

      <h2>For operators</h2>
      <ol>
        <li>Create an operator account with your mobile number.</li>
        <li>Add your boat: description, location, rooms, trips, prices, departure dates and photos.</li>
        <li>Send the listing for review. An administrator publishes it or returns it with a reason.</li>
        <li>Travellers contact you on your own phone or WhatsApp. Your dashboard shows listing views and taps on
        the call and WhatsApp buttons.</li>
      </ol>
      <p><a href="/list-your-boat">Read about listing your boat</a></p>`
  });
}

export function aboutPage(request) {
  return page(request, {
    path: '/about',
    title: 'About',
    description: 'HaorBoard is a place to discover houseboats in Sunamganj and contact their operators directly.',
    body: html`
      <h1>About HaorBoard</h1>
      <p>Planning a houseboat trip on the haor can mean searching through many pages and messages to learn what a
      boat offers. HaorBoard puts rooms, trips, facilities and advertised prices in one consistent form, so you can
      decide which operators to contact.</p>

      <h2>What HaorBoard is</h2>
      <p>A directory of houseboats around Sunamganj, with a direct line to each operator by phone or WhatsApp.</p>

      <h2>What HaorBoard is not</h2>
      <ul>
        <li>It is not a boat operator or a travel agent.</li>
        <li>It takes no bookings or payments and does not track which rooms are free.</li>
        <li>It does not publish ratings or reviews.</li>
        <li>A listing here is not an inspection of the boat, its permits or its safety equipment.</li>
      </ul>

      <h2>Demonstration listings</h2>
      <p>Some installations show demonstration listings so the site can be tried out. They are marked, their details
      are illustrative and they have no contact numbers. A demonstration that uses a real boat’s name says that the
      operator has not approved it.</p>

      <h2>On the water</h2>
      <p>Conditions on the haor change with the season. Ask your operator which places can be visited, follow local
      rules and take your waste back with you.</p>`
  });
}

export function privacyPage(request) {
  return page(request, {
    path: '/privacy',
    title: 'Privacy',
    description: 'What HaorBoard stores about operators and visitors, what appears publicly and what stays private.',
    body: html`
      <h1>Privacy</h1>
      <p>Travellers do not need an account, and browsing listings does not ask for your name or phone number.</p>

      <h2>Views and contact taps</h2>
      <p>So that operators can see how much interest a listing gets, HaorBoard records a view of a listing and each
      tap on its call or WhatsApp button. Each record holds the listing, the time and an anonymous daily visitor
      code. The code is a one-way hash made from the date, your network address, your browser’s description and a
      secret kept by the server. It changes every day, and your network address is not saved with it.</p>
      <p>Network addresses are also held briefly in the server’s memory to limit repeated requests. The company
      hosting the site may keep its own server logs.</p>

      <h2>Contacting an operator</h2>
      <p>Calls and WhatsApp messages happen outside HaorBoard. It does not receive or store what you say there.
      The operator, your phone company and WhatsApp handle that information under their own terms.</p>

      <h2>Operator accounts</h2>
      <p>For operators, HaorBoard stores your name, mobile number, email if you give one, address, operating
      location, business name and description, contact and WhatsApp numbers, and the listings and photos you add.
      Passwords are stored only as a salted hash. Administrators can see account details, and their decisions about
      listings and accounts are logged.</p>
      <p>A published listing shows your business name, business description, operating location, contact and
      WhatsApp numbers, and the listing content and photos. Your name, email and address are not shown on it. If you
      use your sign-in number as a contact number, that number is public.</p>
      <p>The operator pages re-save each photo in your browser before uploading it, which removes hidden information
      such as where it was taken. Check what is visible in the picture before you add it.</p>

      <h2>Cookies and outside services</h2>
      <p>The only cookie HaorBoard sets is a sign-in cookie for operators and administrators. It lasts up to seven
      days and is removed when you sign out.</p>
      <p>Page fonts may be loaded from Google Fonts, and photos may be served by a separate storage provider. When
      your browser fetches them, those services receive your network address.</p>

      <h2>Keeping and removing information</h2>
      <p>This release has no automatic deletion schedule for view and contact records and no self-service account
      deletion. Operators can edit their profile and listings, and can unpublish or archive a listing.</p>
      <p>If this site was upgraded from the earlier HaorBoard prototype, anything typed into that prototype’s sample
      forms, including names and phone numbers, is still kept in the database and is not shown on the site.</p>`
  });
}

export function listYourBoatPage(request) {
  return page(request, {
    path: '/list-your-boat',
    title: 'List your boat',
    description: 'List your Sunamganj houseboat on HaorBoard so travellers can contact you by phone or WhatsApp.',
    active: 'owners',
    body: html`
      <h1>List your boat</h1>
      <p>If you run a houseboat around Sunamganj, you can publish its details here and have travellers contact you
      on your own phone or WhatsApp. You keep arranging trips and taking payment the way you do now, outside
      HaorBoard.</p>
      <p><a href="/register">Create an operator account</a></p>
      <p>Already registered? <a href="/login">Sign in</a></p>

      <h2>What to have ready</h2>
      <ul>
        <li>Your name, mobile number, address and operating location.</li>
        <li>The boat’s name, a description and where it is based. A listing needs these and at least one contact
        number before you can send it for review.</li>
        <li>Rooms, with how many people each one takes.</li>
        <li>Trips, with duration, boarding point, destinations, meals, inclusions and exclusions.</li>
        <li>Prices, each with its unit, such as per person, per room or whole boat.</li>
        <li>Photos you have the right to use, in JPEG, PNG or WebP format, up to 5 MB each.</li>
      </ul>

      <h2>Review before publication</h2>
      <ol>
        <li>Save your listing as a draft and work on it as long as you like.</li>
        <li>Send it for review. It is not public while it waits.</li>
        <li>An administrator publishes it, or returns it with a reason so you can fix it and send it again.</li>
      </ol>
      <p>The review looks at the listing before it goes public. It is not an inspection of your boat or your
      permits. Changes you make to a published listing can be reviewed again afterwards, and an administrator can
      suspend a listing, giving a reason.</p>
      <p>You are responsible for keeping your details, prices and departure dates accurate.</p>`
  });
}

/** `listings` is the result of publicListingSlugs; demonstration listings are left out. */
export function sitemapXml(baseUrl, listings = []) {
  const base = origin(baseUrl);
  const entry = (path, lastmod) =>
    `  <url><loc>${escapeHtml(base + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
  const day = value => {
    const date = new Date(value ?? NaN);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  };
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...['/', '/boats', ...INFO_PATHS].map(path => entry(path)),
    ...listings.filter(listing => !listing.is_demo)
      .map(listing => entry(`/boats/${encodeURIComponent(listing.slug)}`, day(listing.updated_at))),
    '</urlset>',
    ''
  ].join('\n');
}

export function robotsTxt(baseUrl) {
  return [
    'User-agent: *',
    'Disallow: /operator',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /login',
    '',
    `Sitemap: ${origin(baseUrl)}/sitemap.xml`,
    ''
  ].join('\n');
}
