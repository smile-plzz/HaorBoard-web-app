# Guide for the administrator

Sign in at `/login` with the administrator number. You are taken to `/admin`.

The first administrator is created from the `ADMIN_PHONE` and `ADMIN_PASSWORD` environment settings when the
service starts and no administrator exists. Change that password after your first sign-in (**Password** tab).

## Review listings

**Overview** shows how many listings are waiting. Open **Listings**, choose a boat and read everything on the page,
including photos, prices and dates. **Preview** shows it as a traveller would see it.

| Button | When | Effect |
| --- | --- | --- |
| Approve | Waiting for review | Published |
| Do not approve | Waiting for review | The operator sees your reason and can send it again |
| Suspend | Any listing that is not already suspended | Hidden from travellers. The operator sees your reason |
| Reinstate | Suspended | Back to draft. It must be sent and approved again |
| Mark as reviewed | Edited since approval | Clears the "Edited" mark |
| Feature / Remove from featured | Any time | Featured boats are listed first |

Write reasons the operator can act on, for example "Add the boarding point" or "These photos are of another boat".

### Before you approve

- The photos look like the operator's own, of this boat.
- Every price makes sense with its unit.
- The text does not promise things HaorBoard cannot stand behind, and has no private details of other people.
- There is a phone or WhatsApp number to reach the operator.

Approval means the listing is fit to show. It is not a safety or quality check, so do not describe a boat that way.

### Edited since approval

Operators can change a published listing and the change shows at once. Filter the queue with
**Only listings edited since approval** and look at these regularly.

## Operators

The **Operators** tab lists accounts with their contact details.

- **Suspend** signs the operator out, blocks sign-in and hides all their listings. **Reactivate** undoes it.
- **Temporary password** is for an operator who forgot theirs. Make sure you are speaking to the right person:
  call the number on the account. The password is shown only once. The operator must choose a new one at sign-in.

You cannot suspend or reset your own account or another administrator here.

## Activity log

Every decision, suspension and password reset is recorded with the time, the administrator and the reason.
