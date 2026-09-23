# Product rationale and market-fit plan

_Working hypothesis, reviewed 23 September 2026. This is not a market-size study or proof of product-market fit._

## Problem to investigate

A traveler needs to reconcile trip date, room size, group size, inclusions, boarding point, total cost and trust in the operator. Owners may sell by phone or Facebook, making cabin availability difficult to keep current across channels. Price questions and repeated package inquiries consume owner time.

The founder visited **Nautilus** in a sponsored penthouse cabin. The quality of the boat and service made a high package price easier to understand once aboard. Because there was no paid booking, that trip does **not** establish how Nautilus actually confirms inventory, takes payment or handles refunds. The owner-count estimate of 500–800 boats is an informal observation to verify.

## Existing options and position

This is an active market: [TravelTangua](https://traveltangua.com/) advertises houseboat comparison and booking; [Tripzao's Haorer Sultan page](https://tripzao.com/houseboats/haorer-sultan/) shows dates, room choices and WhatsApp fallback; [BD Cruise's Nautilus page](https://www.bdcruise.com/nautilus/) describes cabin types, itinerary, inclusions and agent cancellation rules. Public pages do not prove how fresh their inventory is or how reliably bookings are fulfilled. Examples reviewed September 2026.

HaorBoard's proposed differentiation must be **proved in operation**:

1. Accurate dated cabin inventory even when owners sell on other channels.
2. Clear full-room total, guest count, meals, route, boarding point and exclusions before payment.
3. In-platform price offers with an expiring written record of the accepted total and guest count.
4. Confirmed bookings with explicit responsibility for money, trip changes and refunds.

Visual design alone is unlikely to justify another marketplace.

## Agreed product rules

- Inventory is a **private room on a dated departure**. Current scope excludes strangers sharing a room.
- Listed total = per-person package rate × room capacity. An accepted offer may set a lower total for a smaller group while reserving the whole room.
- Traveler may book at the listed price or offer a total. Owner may accept, decline or counter. **An offer never holds inventory.**
- Intended production checkout charges the **full agreed trip amount** through the platform, confirms after verified payment, takes a disclosed platform fee and arranges payout under a supported provider agreement.
- The prototype issues sample IDs only. Operator trip duties and platform payment/refund/support duties need written terms before launch.

## Pilot plan

Start with a handful of operators willing to share actual cabin layouts, dated rates, package terms and a repeatable process for recording external sales. Observe real inquiries before enabling payment.

| Hypothesis | Test | Evidence |
| --- | --- | --- |
| Travelers understand room pricing | Give five travelers a comparison task | Correct recall of total, guests and inclusions |
| Inventory stays accurate | Compare dashboard against owner phone/Facebook sales log | Stale listings, conflicts and update delay |
| Offers create completed sales | Pilot listed and negotiated paths | Response time, accepted offers and completed bookings |
| Owners save time | Compare pre-booking conversations | Repeated questions and follow-up effort |
| Full payment feels trustworthy | Interview potential travelers | Objections, required proof and policy questions |

Do not publish conversion or market-size claims until measured. A useful pilot gate is **zero double bookings**, written terms for each trip, and reliable owner updates for external sales.

## Sequence

1. Prototype discovery, dated room inventory, timed holds, simulated full checkout, offers and owner blocks.
2. Verify real listings and permits; add individual owner accounts and a robust external-sales process.
3. Select a provider supporting collection, refunds and payouts; add verified, idempotent payment events, settlement ledger and notifications.
4. Expand only if inventory freshness and fulfilled-trip outcomes hold up.

Routes and permissions must be checked for each departure. Review current [Bangladesh Bank payment-system information](https://www.bb.org.bd/en/index.php/financialsystems/paysystems) and local guidance with qualified partners before taking customer funds or promising particular routes.
