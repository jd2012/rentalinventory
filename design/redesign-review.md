# Rental Inventory redesign review

## Preview

Run `npm run preview:design` from the repository and open [the local website](http://127.0.0.1:4191). Use PIN `1234` in either shop. For the Mountain Village checkout, use equipment barcode `MV-SKI-001`. In Canyons Village, use `CV-SKI-001`. Use any fictional guest name and a due date. The preview runs the real website and Worker with an in-memory database, sample equipment, and a local-only API. Restarting resets the records. The local administrator token is `preview-admin`.

## Design and workflow audit

The counter needs an immediate next action, readable identifiers, and a clear boundary between the current shop and database administration. The web shell uses a dark shop header, plain navigation, a compact metrics strip and a restrained green for primary actions. Native uses the same semantic roles, platform inputs and a four-action home screen.

| Surface | Review and implementation |
| --- | --- |
| Resort, shop, and PIN | Clearer sign-in hierarchy, named PIN field and dialog, inline error announcement, and scrollable native sign-in with the keyboard open. |
| Dashboard and home | Web rental and return actions precede the operational metrics. Native retains the four-button grid and uses a vector-like return mark built from native view borders. |
| Creation, pending, and checkout | Shared field and action styles cover optional guest pass, name, due date, draft queue, equipment assignment, and confirmation. Existing API calls and revision checks stay in place. |
| Active rentals and returns | Checkout, equipment changes, scan and manual return entry, lookup and result views use the same controls and status styling. Native scanning fits the available layout and announces scanner feedback on supported platforms. |
| Inventory, search, printing, and database administration | Keeps search and filters, separate shop data, inventory editing, print preview and admin tables. Wide tables scroll within their region. Print rendering stays in the existing label code. Database editing and label generation are web surfaces. |
| Loading, empty, error and success | The existing states use consistent spacing and contrast. Focus rings and reduced-motion behavior apply to web controls. Native retains platform alerts and busy indicators. |

## Tool sourcing

- [Hallmark](https://github.com/Nutlope/hallmark) is the upstream MIT-licensed skill. Its local skill and redesign criteria informed the web audit. The local lint script can run without its optional image-generation service.
- [Unslop](https://github.com/heydamir/unslop), by Damir Sokolovsky (CC BY 4.0), was downloaded and read locally. Its audit passes informed removal of the redundant style cascade, decorative surfaces and emoji return mark. Its optional media integrations were unnecessary.
- [Astryx](https://github.com/meta/astryx) is MIT-licensed and targets React DOM with StyleX. This project uses plain HTML and native React Native. The redesign applies role-based tokens, accessible control states and consistent spacing locally.
- [MiniMax Hailuo](https://www.minimax.io/) is the likely intended name. The vendor's Hailuo product generates video, and no official UI design tool or installable repository under “Haililuo” was verified. Existing app screenshots provide the visual reference.
- [21st MCP](https://github.com/21st-dev/magic-mcp) supersedes the ISC-licensed Magic compatibility package. The documented current setup is a hosted, authenticated MCP service, with a web React component focus. The app uses self-contained native controls and web styles instead. The design review required no third-party account access, paid dependencies or transfer of guest records.

## Privacy and existing behavior

The production baseline removes age via migration 0007 and does not collect it in either client. Reintroducing required age would reverse that migration and change the API, store disclosures and data handling for records concerning children. The review branch preserves the age-free baseline.

The current Worker uses persistent pending records with revision checks and removes a draft when it is discarded or activated. The five-minute expiration and quiet recreation described in the brief could not be verified in the current implementation. Introducing that behavior could affect cross-device assignment and recovery and is outside this UI-only change.

The policy currently covers staff operation, guest names and optional passes, rental history, PINs, client storage, on-device camera scanning, hosting, retention and requests, and records concerning children. The redesign adds no data collection, SDKs, permissions, or storage. For release, compare the actual App Privacy and Data safety answers with current behavior, including name and pass data, linked rental records and any hosting diagnostics. Google requires an accessible policy and accurate disclosures. Apple requires accurate App Privacy answers and an accessible policy; Apple separately requested a recording on a physical iPhone for the prior submission. No legal or store approval is implied by this review.

Official references: [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/), [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311).
