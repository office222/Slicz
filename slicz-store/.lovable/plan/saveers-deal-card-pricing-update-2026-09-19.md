# Saveers deal-card pricing update

## Goal
Update storefront deal cards to show one compact pricing line:

`$1 today  $9 at merchant  $18`

The coupon price remains the standard Saveers $1.00 display value, the merchant amount comes from each deal’s stored discounted price, and the regular amount comes from its stored original price.

## Changes
- Add one reusable pricing-line component so every card uses identical wording, wrapping, emphasis, accessibility, and missing-data handling.
- Use that component in the shared deal card, homepage “Ending soon” cards, and homepage featured “Deal of the day” display.
- Show the regular price only when it exists and exceeds the merchant price, with a visible red strike and “Regular price” accessibility text.
- Show a clear data warning if the merchant deal price is absent/invalid; never fabricate merchant or regular prices.
- Preserve all card images, titles, merchants, ratings, countdowns, links, buttons, cart behavior, and checkout logic.

## Validation
- Check homepage top deals, Ending Soon, featured deal, all-deals/search/category grids, and related/account cards.
- Verify desktop and mobile wrapping with browser screenshots.
- Add a cart item and confirm checkout still shows $1.00 coupon, $0.65 fee, and $1.65 paid today.
- Run the existing PHP pricing/checkout tests, TypeScript check, and production build.
- Return screenshots and the exact changed-file list; do not prepare deployment packages yet.

## Technical details
- Keep pricing values in cents.
- Reuse `DEFAULT_CLAIM_PRICE_CENTS` for the currently defined standard coupon price; do not alter server calculations or schemas.
- No API, database, payment, inventory, coupon-term, deployment, or hosted-system changes.
