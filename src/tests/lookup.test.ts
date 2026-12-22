import { afterEach, expect, it, vi } from "vitest";
import { parseReference } from "@shared/refparse";
import type { LookupResponse } from "@shared/messages";
import type { ParsedReference } from "@shared/types";

afterEach(() => vi.unstubAllGlobals());

it("keeps same-title citations separate across pending, cached and follow-up lookups", async () => {
  const onMessage = { addListener: vi.fn() };
  const event = { addListener: vi.fn() };
  const sources = { crossref: true, semanticScholar: false, arxiv: false, openAlex: false };
  vi.stubGlobal("chrome", {
    runtime: { onInstalled: event, onMessage },
    tabs: { onRemoved: event },
    webRequest: { onHeadersReceived: event },
    storage: { sync: { get: async () => ({ settings: { sources } }) } },
  });
  const title = "A Survey of Graph Neural Networks";
  const fetch = vi.fn(async (url: string) => {
    const family = new URL(url).searchParams.get("query.author");
    const item = { title: [title], author: [{ family }] };
    return Response.json({ message: { items: [item] } });
  });
  vi.stubGlobal("fetch", fetch);
  await import("../background/index");
  const handle = onMessage.addListener.mock.calls[0][0];
  const lookup = (reference: ParsedReference, type = "lookup") =>
    new Promise<LookupResponse>((resolve) => handle({ type, reference }, {}, resolve));

  const smith = parseReference(`Smith, A. (2019). ${title}. Journal of Graphs.`);
  const jones = parseReference(`Jones, B. (2024). ${title}. Journal of Graphs.`);
  expect([smith.title, jones.title]).toEqual([title, title]);

  const [first, second] = await Promise.all([lookup(smith), lookup(jones)]);
  expect(first.result.candidates[0].authors).toEqual(["Smith"]);
  expect(second.result.candidates[0].authors).toEqual(["Jones"]);
  expect(await lookup(smith)).toEqual(first);
  expect(await lookup(jones, "lookupDetails")).toEqual(second);
  expect(fetch).toHaveBeenCalledTimes(2);
});
