// @vitest-environment node
// Exact output for the committed fixtures. If a change to extraction or preprocessing alters this,
// update PARSER_VERSIONS or PREPROCESSING_VERSION in limits.ts together with these values.
import path from "node:path";

import { expect, it } from "vitest";

import { documentsForChunking, ingest } from "./ingest";
import { PARSER_VERSIONS, PREPROCESSING_VERSION } from "./limits";

it("matches the recorded versions and output", async () => {
  const report = await ingest(path.resolve("tests/fixtures/ingestion/manifest.json"));
  expect({ parsers: PARSER_VERSIONS, preprocessing: PREPROCESSING_VERSION }).toMatchInlineSnapshot(`
    {
      "parsers": {
        "html": "parse5@8.1.1/2",
        "json": "json/1",
        "pdf": "pdfjs-dist@6.5.438/1",
        "txt": "utf8/1",
      },
      "preprocessing": "4",
    }
  `);
  expect(documentsForChunking(report).map((d) => d.pageContent)).toMatchInlineSnapshot(`
    [
      "കൃഷി സഹായ പദ്ധതി (സാങ്കൽപ്പികം)

    അർഹരായ കർഷകർക്ക് വർഷം ₹6,000 ലഭിക്കും.
    ആദായനികുതി അടയ്ക്കുന്നവർക്ക് ഇത് ലഭിക്കില്ല.",
      "Notice: applications close on 31 March 2099.

    - Home
    - Contact

    # Synthetic Farmer Support Scheme

    Eligible farmers receive ₹6,000 a year in 3 instalments.

    ## Who is not eligible

    1. Income tax payers.
    2. Institutional land holders.

    Instalment | Amount
    First | ₹2,000

    Exception: serving government employees are not eligible.

    This page is invented test data.",
      "Question: योजना में कितनी राशि मिलती है?
    Answer: हर साल ₹6,000 तीन किस्तों में।",
      "Question: क्या आयकर दाता पात्र हैं?
    Answer: नहीं, आयकर दाता पात्र नहीं हैं।",
      "Synthetic guideline, page one.
    Eligible farmers receive Rs. 6,000 a year.",
      "Page two: income tax payers are not eligible.",
    ]
  `);
});
