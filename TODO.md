# TODO

## Responsive runway page and exact source content
- [ ] Use `<html lang="en">`, UTF-8, viewport and theme metadata, the exact title and description, and preload the first model image with high fetch priority.
- [ ] Build a white 88px desktop / 68px phone header with the exact Nike logo URL, navigation labels and destinations, and accessible styling-bag button and count.
- [ ] Define the custom element `<runway-section>` with id `Runway-template--28035983671601__the_runway_wdM8BG`, classes `rw rw--add-icon rw--popup rw--list has-dividers has-border`, and source attributes and design tokens.
- [ ] Preserve all six look names/order, model image mappings and URLs, exact product order, vendor lines, displayed prices, product URLs, product images, size labels/order, bundle prices, pin labels and coordinates, and exact variant IDs from the brief.
- [ ] Use the original absolute Nike deployment URLs for every image and link; do not re-host the supplied assets. Keep the catalog inline and do not register a service worker.

## Carousel, popup and responsive interactions
- [ ] Implement the six-look desktop depth ring and phone classic lineup, correct active hero/body handoff, responsive model sizing, and queue models.
- [ ] Support autoplay every 5000ms, pause/play control, progress ticks, previous/next navigation, shortest-path tick selection, keyboard arrows, horizontal trackpad, pointer drag, touch swipe, live announcements and the phone progress line.
- [ ] Implement the desktop custom drag/view cursor and the view-look popup with FLIP-style expansion, close paths, three interactive pins, tooltips and linked highlighted/scroll-revealed product rows.
- [ ] Provide the responsive desktop product rail and phone docked panel with horizontally snapping product rows, new tags, bundle pricing and complete-look CTA.
- [ ] Implement inline size pickers on desktop and a single movable bottom sheet with scrim on phones; default options must not be guessed as shopper selections for bundle additions.

## Styling bag, accessibility and delivery
- [ ] Implement `runway-styling-bag-v3` localStorage handling with defensive validation, available-variant checks, quantity limits, item add/remove, accurate quantity count and reference subtotal, and Shopify-host-validated original product links.
- [ ] Implement bag dialog, empty state, local-only explanatory copy, text-file shortlist export, toast, item and full-look add states, missing-size prompts and completion state. Do not implement checkout/payment/order submission.
- [ ] Include semantic controls, accessible names, focus-visible styles, carousel region and live region, `aria-current`, `aria-pressed`, picker expansion/control relationships, dialog keyboard/backdrop close, reduced-motion behavior and graceful storage/image failure handling.
- [ ] Include the static `/manus-routes.json` route manifest and ensure the requested HTML, CSS and JavaScript artifacts are in the project.
- [ ] Verify source structure and diagnostics, ensure the declared static site server serves the route manifest and page, and save the delivered change to the canonical project checkpoint as required.
