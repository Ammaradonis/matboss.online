# the-onboard.docx generator

Builds `the-onboard.docx` at the repo root — the client-facing setup document you
share with a school owner after they have paid.

## Rebuild

    cd scripts/onboarding-doc
    npm install docx@9
    node build-onboard.mjs        # writes ../../the-onboard.docx

Edit the `children.push(...)` sections in `build-onboard.mjs` to change the copy,
then re-run. The document is generated, so change the script rather than the
.docx — otherwise your next rebuild will overwrite your edits.

## Publishing it as a Google Doc

1. Upload `the-onboard.docx` to Google Drive.
2. Open it, then File → Save as Google Docs.
3. Share it with the owner, set to "Can edit", and send it right after payment —
   same day, not the following week.
4. Fill in the header table (school, dates, who is building it) before you send.

## Why it is structured this way

Per the legacy lessons (batch-01.md:323): onboard with a shared document for
schedule, pricing and FAQs instead of a client portal. The document is written to
the owner, in their language, with dotted lines they type into — not an internal
SOP.
