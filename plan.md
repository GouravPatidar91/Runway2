# Implementation plan — Try the Look — Runway

## Scope and approach
Build the supplied Shopify “Try the Look.” export as a responsive, single-page website using plain HTML, CSS, and vanilla JavaScript only. Define the experience as the custom element `<runway-section>` and preserve the exact Nike copy, look/product order, prices, URLs, image asset URLs, data attributes, metadata, and key IDs from the source brief. Keep the catalog data inline. The styling bag is a local shortlist stored in `localStorage`; it must not imply checkout or submit orders.

## Design
- **Design movement:** Minimalist performance-fashion editorial, following the supplied Nike runway reference.
- **Core principles:** Let the full-body looks dominate; keep product data legible and calm; make navigation tactile but keyboard-accessible; keep the styling shortlist clearly local and non-transactional.
- **Color philosophy:** Near-black type and controls against a seamless white stage, with restrained warm-grey dividers and muted secondary copy.
- **Layout paradigm:** An immersive runway stage paired with a narrow, fixed-width product rail on desktop; on phones, a full-width stage overlaps a docked, horizontally browsable product panel.
- **Signature elements:** The depth-stacked 3D carousel; fine progress ticks and a custom drag/view cursor; numbered product pins that connect the model to its product row.
- **Interaction and animation:** Drag/swipe, keyboard and tick navigation; five-second autoplay with pause; subtle spring/depth movement, light sweep, animated pins and panel transitions. Respect reduced-motion settings by disabling autoplay and nonessential motion.
- **Typography:** Helvetica/Arial system stack throughout with the supplied Inter 600 face limited to header navigation; large regular-weight editorial title and compact tracking for labels.
- **Brand essence:** A focused Nike lookbook for discovering complete streetwear outfits; direct, editorial, tactile.
- **Brand voice:** Use the provided copy verbatim, including “Try the Look.” and “Tap a pin to see the piece.”; CTAs clearly describe saving the look rather than ordering it.
- **Wordmark and signature color:** Use the exact supplied Nike swoosh asset; retain the near-black `#151413` / `#0e0e0e` accent on white.

## Structure
- `index.html`: document metadata, header, custom element host, styling-bag dialog, live toast, and inline page CSS/JS. Keep the provided remote image URLs unchanged and inline the provided catalog data.
- `public/manus-routes.json`: static route manifest for `/`.
- No framework, server, database, payment, checkout or service-worker dependency.

## Experience details
Implement the six-look desktop ring and mobile classic lineup, responsive dimensions, stage gestures, arrows/ticks/autoplay, popup with three linked pins, product list and size picker, bundle CTA, accessible live announcements, and locally persisted styling bag with quantity counter, removal, reference subtotal and text export. Include focus states, semantic controls and dialogs, reduced motion, resilient storage handling, and graceful image/network failures. Use only the original URLs and exact product/link information in the brief.
