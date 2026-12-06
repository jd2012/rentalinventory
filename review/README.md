# App Review release checklist

**Land with the December pending-rental redesign, not ahead of it.** The files in
this branch were based on the published repository; the December checkout must
be reconciled before any release. Verify the final persistence, logging,
access and retention behavior, then update the privacy policy effective date
to the actual publication date.

## Verify privacy and contact details

- Support and privacy address: `Support@rentals.jd2012.work`. The store metadata and the
  app link to the public support and privacy pages. Use the same published
  address for the release's Support and Privacy contacts; confirm the
  private App Review contact independently if it is intentionally different.
  Before publishing, verify that the address receives mail and that both live
  links show it. Don’t publish or submit the address while mail routing is
  unavailable. Never change account/legal contacts that serve a different purpose.
- In App Store Connect, check the Privacy Policy URL and all data types against
  the shipping app, backend, integrations and logs. The redesigned flow stores
  a guest's name and age, so evaluate Name and Other Data Types (age),
  App Functionality, linked to identity, and not used for tracking for these
  fields. Verify against the actual build and Apple's latest definitions before
  saving. Keep the disclosures for previously collected data; do not replace
  the full questionnaire with just these two fields.

## Enable a synthetic review shop

1. Create a **new empty Cloudflare D1 database**, e.g.
   `kids-rentals-review-db`. Apply the exact same migrations as the release and
   run `review/seed.sql` on that database only. Do not clone live data.
2. Add a second D1 binding named `REVIEW_DB` referencing that database.
   **Verify its database ID is different from the production `DB`.** Do
   not edit or replace the existing binding. Create the separate
   `REVIEW_SHOP_PIN` Worker secret interactively, using a fresh PIN accepted by
   the shipping UI. Never put the PIN in Git, shell history, or public docs.
   The demo shop is disabled until both the binding and PIN exist.
3. Check from the exact shipping build: select **App Review Demo** →
   **App Review Demo Shop**; sign in with the review PIN; open a pending rental
   for **Sample Guest**, age **32**, due tomorrow. Optionally type
   `REVIEW-PASS-001`. Type or scan `REVIEW-SKI-101` and `REVIEW-BOOT-102`.
   Review, confirm checkout, then preview and return both items. Repeat
   without a pass. Use the final mobile wording and attach Code 128 examples
   if helpful. Return the seeded gear after testing so the reviewer can reuse it.
4. Confirm the demo PIN is denied for both production shops, a real shop PIN
   cannot open the demo shop, and admin/export routes are denied to the demo
   tenant. Recheck every endpoint added by the redesign, including
   concurrency and background expiration in the **review** database.
5. In App Store Connect, enter only the demo credentials and these steps in
   **App Review Information**. Do not submit or release before the actual
   production build, privacy URLs, App Privacy answers, and review access are
   verified. Never provide a live shop PIN or real guest record to Apple.

[Apple App Privacy](https://developer.apple.com/app-store/app-privacy-details/)
· [App Review, section 2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness)
