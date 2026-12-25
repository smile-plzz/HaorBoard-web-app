# HaorBoard

**Find the right houseboat, then talk to the people who run it.** HaorBoard is a discovery and contact platform
for houseboats in the haor region of Bangladesh, starting with Sunamganj.

Operators register, describe their boats, cabins, trips and prices, and upload photographs. Travellers search and
compare, then phone or WhatsApp the operator. An administrator reviews each listing before it is public.

**HaorBoard does not take bookings or money.** It holds no inventory and makes no availability claims.
Departure dates on a listing are the operator's advertised schedule.

## Run locally

Requires Node.js 22.13 or newer (the repository pins 24 in `.node-version`). There are no npm packages.

```sh
git clone https://github.com/smile-plzz/HaorBoard-web-app.git
cd HaorBoard-web-app
ADMIN_PHONE=01XXXXXXXXX ADMIN_PASSWORD='at-least-8-characters' npm start
```

Open http://localhost:3000. Demonstration listings are added automatically outside production.

| Address | Who |
| --- | --- |
| `/`, `/boats` | Travellers |
| `/register`, `/login`, `/operator` | Boat operators |
| `/admin` | Administrator |

```sh
npm test
```

## Documentation

- [Product](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [API and module contract](docs/API.md)
- [Design system](docs/DESIGN.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Operator guide](docs/OPERATOR_GUIDE.md)
- [Admin guide](docs/ADMIN_GUIDE.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)

## Not in this release

Verification documents and "verified" badges, favourites, richer analytics, SMS or email messages, and a Bangla
interface.
