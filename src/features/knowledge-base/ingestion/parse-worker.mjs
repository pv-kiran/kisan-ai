// PDF and HTML extraction, in a thread that the caller can terminate. This is not a security
// sandbox: the thread has the same file and network access as the process.
// Plain JavaScript so that Node can run it directly. Replies are validated by run-parser.ts.
import { createRequire } from "node:module";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";

import { annotationNotes } from "./pdf-annotations.mjs";

// Nothing here needs the network.
globalThis.fetch = () => Promise.reject(new Error("network disabled"));

class Failure extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

let used = 0;
function countText(text) {
  for (let i = 0; i < text.length; i++, used++) {
    if (text.codePointAt(i) > 0xffff) i++;
  }
  if (used > workerData.limits.codePoints) throw new Failure("content_too_large");
}

async function parsePdf(bytes) {
  // pdf.js recovers from some damage and only logs a warning, which can leave a page with part of
  // its text. Count the warnings so that a person checks; their wording is not kept.
  let warnings = 0;
  const record = (message) => {
    if (String(message).startsWith("Warning:")) warnings++;
  };
  console.log = record;
  console.warn = record;

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  const task = pdfjs.getDocument({
    data: bytes,
    verbosity: 1, // errors and warnings, both only counted above
    stopAtErrors: true, // fail instead of returning a page with text missing
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    // pdf.js requires a trailing "/" on Windows too.
    cMapUrl: `${path.join(root, "cmaps")}/`,
    standardFontDataUrl: `${path.join(root, "standard_fonts")}/`,
  });
  try {
    const document = await task.promise;
    if (document.numPages > workerData.limits.pdfPages) throw new Failure("too_many_pages");

    const units = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const warningsBefore = warnings;
      // Streamed, so that an oversized page is stopped while it is being read.
      // pdf.js applies its own compatibility normalization unless told not to.
      const reader = page.streamTextContent({ disableNormalization: true }).getReader();
      const parts = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (typeof item.str !== "string") continue;
          const part = item.hasEOL ? `${item.str}\n` : item.str;
          countText(part);
          parts.push(part);
        }
      }
      const notes = await annotationNotes(page);
      if (warnings > warningsBefore) notes.push("parser_warnings");
      units.push({ page: number, text: parts.join(""), notes });
      page.cleanup();
    }
    return { units, flags: warnings ? ["parser_warnings"] : [] };
  } finally {
    await task.destroy();
  }
}

// Never content. Only <nav> is treated as navigation: guessing at other menus lost real notices.
const SKIP = new Set(
  "head script style template noscript svg math iframe object embed canvas nav input textarea".split(" "),
);
const BLOCK = new Set(
  ("address article aside blockquote body caption center dd details dialog div dl dt fieldset " +
    "figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr legend main menu ol optgroup p pre " +
    "section select summary table tbody tfoot thead ul").split(" "),
);
const MAX_DEPTH = 512;
// Stands for one space of list indentation until lines have been trimmed. Like the placeholders
// for preformatted text it starts with NUL, which page text cannot contain.
const INDENT = "\u0000i";

const attr = (node, name) => node.attrs?.find((a) => a.name === name)?.value;
const integer = (value) => Number.parseInt(value ?? "", 10); // NaN when absent or not a number
const isHidden = (node) =>
  attr(node, "hidden") !== undefined ||
  attr(node, "aria-hidden") === "true" ||
  /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr(node, "style") ?? "");

function textOf(node, depth = 0) {
  if (depth > MAX_DEPTH) throw new Failure("parse_failed");
  if (node.nodeName === "#text") return node.value;
  if (SKIP.has(node.tagName)) return "";
  return (node.childNodes ?? []).map((child) => textOf(child, depth + 1)).join("");
}

// A loop: a trailing-space pattern takes quadratic time on long runs.
function trimSpaces(line) {
  let start = 0;
  let end = line.length;
  while (start < end && line[start] === " ") start++;
  while (end > start && line[end - 1] === " ") end--;
  return line.slice(start, end);
}
const lines = (text) => text.split("\n").map(trimSpaces);

async function parseHtml(html) {
  const { parse } = await import("parse5");
  const flags = new Set();
  const preformatted = [];
  const parts = [];
  const emit = (text) => {
    countText(text);
    parts.push(text);
  };
  // Renders children apart from the rest, so that they can be laid out as one item or cell.
  const capture = (render) => {
    const start = parts.length;
    const before = used;
    render();
    used = before; // counted again, once, when it is emitted
    return lines(parts.splice(start).join("")).filter(Boolean);
  };

  function walk(node, context, depth) {
    if (depth > MAX_DEPTH) throw new Failure("parse_failed");
    if (node.nodeName === "#text") {
      if (context.pre) emit(node.value);
      else emit(node.value.replace(/[ \t\r\n\f]+/g, " "));
      return;
    }
    const tag = node.tagName;
    if (node.nodeName === "#comment" || node.nodeName === "#documentType" || SKIP.has(tag)) return;
    if (tag && isHidden(node)) {
      // May hold collapsed eligibility text, or text planted for a model. A person decides.
      if (textOf(node).trim()) flags.add("hidden_content_excluded");
      return;
    }
    if (tag === "img") {
      const alt = attr(node, "alt")?.trim();
      if (alt) emit(`[Image: ${alt}]`);
      return;
    }

    const heading = /^h([1-6])$/.exec(tag ?? "");
    // A button is its own line, except as the text of an accordion heading.
    const block = BLOCK.has(tag) || (tag === "button" && !context.heading);
    const inner = { ...context, heading: context.heading || Boolean(heading) || tag === "summary" };

    let { list } = context;
    if (tag === "ol") {
      const type = attr(node, "type");
      if (type !== undefined && type !== "1") flags.add("list_numbering_uncertain");
      const reversed = attr(node, "reversed") !== undefined;
      const start = integer(attr(node, "start"));
      const items = node.childNodes.filter((child) => child.tagName === "li").length;
      list = {
        next: Number.isNaN(start) ? (reversed ? items : 1) : start,
        step: reversed ? -1 : 1,
      };
    } else if (tag === "ul" || tag === "menu") {
      list = undefined;
    }
    inner.list = list;

    if (tag === "table" && context.cell) flags.add("complex_table");
    const isCell = tag === "td" || tag === "th";
    if (isCell) {
      inner.cell = true;
      const spans = [attr(node, "rowspan"), attr(node, "colspan")];
      if (spans.some((span) => span !== undefined && span.trim() !== "1")) flags.add("complex_table");
    }

    const children = () => {
      let cells = 0;
      let afterItem = false;
      for (const child of node.childNodes ?? []) {
        const blank = child.nodeName === "#comment" || (child.value !== undefined && !child.value.trim());
        if (!blank) {
          // Invalid but common: content directly after a list item must not join its line.
          if (afterItem && child.tagName !== "li") emit("\n");
          afterItem = child.tagName === "li";
        }
        if (tag === "tr") {
          if (child.tagName !== "td" && child.tagName !== "th") continue; // layout whitespace
          if (cells++ > 0) emit(" | ");
        }
        walk(child, inner, depth + 1);
      }
    };

    if (tag === "li") {
      let marker = "- ";
      if (context.list) {
        const value = integer(attr(node, "value"));
        if (!Number.isNaN(value)) context.list.next = value;
        marker = `${context.list.next}. `;
        context.list.next += context.list.step;
      }
      const [first = "", ...rest] = capture(children);
      const indent = INDENT.repeat(marker.length);
      // Later lines of a preformatted block move with the item, keeping their own indentation.
      for (const [, index] of [first, ...rest].join("\n").matchAll(/\u0000(\d+)\u0000/g)) {
        const block = preformatted[index];
        countText(indent.repeat(block.split("\n").length - 1));
        preformatted[index] = block.replaceAll("\n", `\n${indent}`);
      }
      emit(`\n${marker}${first}`);
      for (const line of rest) emit(`\n${indent}${line}`);
      return;
    }
    if (isCell) {
      // One line per cell, whatever it contains, so that a row stays a row.
      emit(capture(children).join(" "));
      return;
    }
    // Kept aside so that trimming does not remove its indentation.
    if (tag === "pre" && !context.cell && !context.pre) {
      const start = parts.length;
      inner.pre = true;
      children();
      preformatted.push(parts.splice(start).join(""));
      emit(`\n\u0000${preformatted.length - 1}\u0000\n`);
      return;
    }

    // Table rows and options start one new line each, without blank lines between them.
    if (block || tag === "tr" || tag === "option" || tag === "br") emit("\n");
    if (tag === "optgroup" && attr(node, "label")) emit(attr(node, "label"));
    if (heading) emit(`${"#".repeat(Number(heading[1]))} `);
    if (tag === "sup") {
      // 10<sup>2</sup> must not read as 102, but 31<sup>st</sup> is just 31st.
      const ordinal = /^(st|nd|rd|th)$/i.test(textOf(node).trim()) && /\d$/.test(parts.at(-1) ?? "");
      if (!ordinal) emit("^");
    }
    const struck = (tag === "del" || tag === "s" || tag === "strike") && textOf(node).trim();
    if (struck) {
      flags.add("struck_through_text");
      emit("~~");
    }
    children();
    if (struck) emit("~~");
    if (block) emit("\n");
  }

  walk(parse(html), { heading: false, cell: false, pre: false, list: undefined }, 0);
  // Input cannot contain NUL, so the placeholders cannot collide with page text. After the second
  // replacement newline runs are at most two, which keeps the third linear.
  const text = lines(parts.join(""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "")
    .replace(/\u0000(\d+)\u0000/g, (_, index) => preformatted[Number(index)])
    .replaceAll(INDENT, " ");
  return { units: [{ text }], flags: [...flags] };
}

try {
  const { kind, bytes, html } = workerData;
  const result = kind === "pdf" ? await parsePdf(bytes) : await parseHtml(html);
  parentPort.postMessage({ ok: true, ...result });
} catch (error) {
  // Never the message: it can contain document text.
  let code = "parse_failed";
  if (error instanceof Failure) code = error.code;
  else if (error?.name === "PasswordException") code = "encrypted";
  parentPort.postMessage({ ok: false, code });
}
