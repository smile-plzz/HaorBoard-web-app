# Demo acceptance walkthrough

The environment is a **simulation**. Do not enter payment information or treat an ID as a boarding pass.

## Traveler flow

1. Open the marketplace or `/?showcase=nautilus`. Confirm the demo banner is visible and Nautilus details link back to the BD Cruise source.
2. Filter by date and group size. Open a boat, select a room, and note the **full private-room total**. Change the date if the operator set a dated rate.
3. Start checkout, then open the same page in a second browser. That room should be unavailable while the first checkout hold is active.
4. Finish the simulated checkout with a test name and phone. Check the booking ID; the room stays unavailable after refresh.
5. On a different room, propose a total price. An open offer must **not** remove that room from the public catalog.

## Owner flow

1. Visit `/owner` and log in with the demo owner password stored in Render's Environment settings.
2. Use **Manage boats & rooms** to create or edit a boat and private room. Publish them to show in the catalog; hide them to remove from the catalog without deleting bookings.
3. Add a future departure. Set a dated rate for a room and verify the displayed price and new checkout amount change.
4. Close the departure. New holds should fail; a hold begun before closure must not confirm until the departure is reopened.
5. Block a room sold by phone/Facebook; it should become unavailable. Reopen that **external block** if that outside reservation is cancelled.
6. Accept or counter a traveler offer. Once accepted, the traveler can use its offer ID to start a held checkout at the agreed total, provided the room is still available.

## Expected limits

- The dashboard uses a single shared password across all demo boats.
- The Nautilus concept has illustrative cabin entries, dates and rate, and is not affiliated with its owner.
- No payment, messaging, actual refunds, owner payouts, verified operator accounts or trip fulfillment occurs.
- On a free Render service without a persistent disk, changes and bookings are lost after restart.
