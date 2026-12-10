# NutriScan UI and responsive audit

## Findings and fixes

- **Focus rings on static content.** The application-wide `:focus-visible` selector styled any focused node. Headings and landmarks with `tabIndex={-1}` could qualify after a programmatic focus change. The previous heading-specific overrides only covered focus that was already excluded from `:focus-visible`. The baseline reproduced green heading outlines in Food Log, saved-meal review, and Account Settings. The default ring now targets interactive elements, with explicit focus destinations for landmarks, stage headings, and dialog labels. Welcome announcements keep their live-region semantics. Initial Food Log entry and welcome dismissal stop moving focus unnecessarily. Dialog, review, editor, recovery, and skip-link navigation can still move focus deliberately.
- **Missing keyboard focus on inputs.** The form stylesheet removed the browser outline for every focused input. The saved-food search also removed its input outline. Keyboard focus now gets the shared ring on both, and touch-sized form controls use at least 16px text to reduce focus-induced zoom on mobile Safari.
- **Alerts filter overflow.** The segmented control combined intrinsic grid minimums, non-wrapping labels, fixed padding, and count badges. The baseline reproduced 44px of internal overflow at 320px and 42px at 390px with three-digit counts. Tracks now shrink, labels wrap, and the badges keep their space. Icons are omitted on the narrowest widths where labels already communicate each choice. The focus ring is inset and the shared selection spring is nearly critically damped.
- **Alerts sidebar overflow.** Competing breakpoint rules could place two sidebar cards into a narrow sidebar track. The baseline measured 37px of page overflow at 768px and 18px at 1024px. Alerts now owns its column breakpoints in one stylesheet, and the sidebar cards use shrinkable grid tracks and wrap long text.
- **Floating navigation and short viewports.** Page clearance depended on fixed padding while the dock size could vary. The workspace now reserves the dock’s measured height, accounts for safe-area insets, and gives focus and scroll targets space above the dock. Compact-height layouts use a shorter header and dock. The moving indicator has its own clipped layer, outside the tab controls and their keyboard focus rings.
- **Flexible forms, dialogs, and public pages.** Form tracks can shrink around native controls, and authenticated and sign-in layouts respect safe areas. Product and account dialogs keep their controls inside the current viewport and scroll internally when necessary. The desktop sidebar also scrolls in short windows. The About hero and data sections use shrinkable tracks, and the hero image is bounded by its column.

## Files

- **Shared styles and navigation** `client/src/index.css`, `client/src/redesign.css`, `client/src/motion.css`, `client/src/components/Layout.js`, and `client/src/components/MobileNavigation.js`.
- **Alerts and forms** `client/src/pages/Alerts.js`, `client/src/pages/Alerts.css`, `client/src/pages/Register.js`, `client/src/components/SavedFoods.css`, and `client/src/components/AuthExperience.css`.
- **Focus destinations and welcome flow** `client/src/pages/Login.js`, `client/src/pages/PhotoLog.js`, `client/src/pages/Profile.js`, `client/src/pages/AccountSettings.js`, `client/src/pages/AccountSettings.css`, `client/src/components/DeleteAccountDialog.js`, `client/src/components/DeleteAccountDialog.css`, `client/src/components/MealCamera.js`, `client/src/components/SessionWelcome.js`, `client/src/components/LogoWelcome.js`, and `client/src/components/LogoWelcome.css`.
- **Public pages** `client/public/brand-pages.css`.


## Verification

The browser layout matrix covered 13 views at 24 viewport configurations per engine. It included all nine requested widths (320, 360, 375, 390, 414, 430, 768, 1024, and 1440 CSS px) plus short and landscape viewports. The views covered Overview, Food Log, saved meal review, manual logging, Food Library, Alerts, Profile, Account Settings, sign-in, registration, About, Privacy, and Terms. Fixture data included three-digit alert counts and long meal and account names. Layout checks measured document overflow, containment of major controls, and unwanted focus outlines on static destinations. The Chrome, Firefox, and Playwright WebKit matrix runs passed all 312 visits per engine. The final narrow Alerts label breakpoint received a separate production check.

- The production web build and all 18 frontend regression tests passed. Embedded-camera checks also passed for touch, desktop, the legacy Android user agent, permission denial, and a stalled permission request, using simulated camera media.
- Targeted interaction checks passed in Edge and Playwright WebKit at 320 × 700, 390 × 360, 844 × 390, and 1440 × 600. They covered keyboard focus, recovery, Alerts filters, profile editing, dialog scrolling, and reaching the last Profile control above the dock.
- A Chromium landscape test with simulated 44px side insets and a 21px bottom inset verified header and dock clearance, dock scrubbing, and containment of the Alerts indicator while it animated.
- The installed Android debug app passed all 13 route checks in the API 34 emulator at 320 × 616 in portrait and 640 × 296 in landscape. The debug APK compiled successfully.
- Physical iOS Safari and Chrome, physical Android devices, and standalone Android Chrome were unavailable. Playwright WebKit ran on Windows. The project currently has no installable PWA configuration, so an installed PWA could not be tested.

## Production deployment

Vercel deployment `dpl_CnmuHAUgZKmbFqttntcbSoh3Fnqu` was promoted and the public hostname resolved to it. The homepage, public policy pages, and updated production stylesheets returned HTTP 200. A production browser smoke test covered 20 visits to Alerts, Account Settings, sign-in, and About at five widths. The final production Alerts check verified single-line labels alongside three-digit badges at 320, 360, 375, 390, 400, 414, and 430px. [Live NutriScan](https://nutriscan-six-theta.vercel.app)
