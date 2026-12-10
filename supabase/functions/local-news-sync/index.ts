import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type NewsItem = {
  article_url: string;
  title: string;
  summary: string | null;
  source_name: string;
  published_at: string | null;
  region: string;
  provider: string;
  fetched_at: string;
  image_url?: string | null;
  content?: string | null;
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|#39|lt|gt|nbsp);/gi, (match, entity) => {
    const key = String(entity).toLowerCase();
    if (key === "amp") return "&"; if (key === "quot") return '"';
    if (key === "apos" || key === "#39") return "'"; if (key === "lt") return "<";
    if (key === "gt") return ">"; if (key === "nbsp") return " ";
    if (key.startsWith("#x")) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return match;
  });
}
function cleanText(value: string) {
  let text = decodeEntities(value);
  text = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  text = text.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, "$1");
  text = text.replace(/<[^>]*>/g, " ");
  return decodeEntities(text).replace(/\s+/g, " ").trim();
}
function xmlTagText(parent: string, tag: string): string {
  const match = parent.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"));
  return match?.[1] || "";
}
function parseGoogleRss(xml: string, fetchedAt: string, area: string, keywords: string[]): NewsItem[] {
  const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  return blocks.map((block) => {
    const title = cleanText(xmlTagText(block, "title"));
    const articleUrl = cleanText(xmlTagText(block, "link"));
    const sourceName = cleanText(xmlTagText(block, "source")) ||
      (title.includes(" - ") ? title.split(" - ").slice(-1)[0] : "Google News");
    const description = cleanText(xmlTagText(block, "description")).slice(0, 420);
    const titleOnly = title.toLocaleLowerCase();
    if (!keywords.some((keyword) => titleOnly.includes(keyword.toLocaleLowerCase()))) return null;
    const pubDate = cleanText(xmlTagText(block, "pubDate"));
    const parsedDate = pubDate ? new Date(pubDate) : null;
    if (!title || !articleUrl || !/^https?:\/\//i.test(articleUrl)) return null;
    return { article_url: articleUrl, title: title.slice(0, 300), summary: description || null,
      source_name: sourceName.slice(0, 120),
      published_at: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null,
      region: area,
      provider: "google_news_rss", fetched_at: fetchedAt };
  }).filter((item): item is NewsItem => !!item);
}

async function fetchRss(fetchedAt: string): Promise<NewsItem[]> {
  const areas = [
    { q: "Rohtas OR रोहतास", area: "Rohtas", keywords: ["rohtas", "रोहतास"] },
    { q: "Sasaram OR सासाराम", area: "Sasaram", keywords: ["sasaram", "सासाराम"] },
    { q: "Dehri on Sone OR डेहरी", area: "Dehri", keywords: ["dehri", "डेहरी"] },
    { q: "Bikramganj OR बिक्रमगंज", area: "Bikramganj", keywords: ["bikramganj", "बिक्रमगंज"] },
    { q: "Nokha Bihar OR नोखा", area: "Nokha", keywords: ["nokha", "नोखा"] },
    { q: "Karakat OR काराकाट", area: "Karakat", keywords: ["karakat", "काराकाट"] },
    { q: "Nasriganj OR नासरीगंज", area: "Nasriganj", keywords: ["nasriganj", "नासरीगंज"] },
    { q: "Chenari OR चेनारी", area: "Chenari", keywords: ["chenari", "चेनारी"] },
    { q: "Sheosagar OR शिवसागर", area: "Sheosagar", keywords: ["sheosagar", "शिवसागर"] },
    { q: "Kochas OR कोचस", area: "Kochas", keywords: ["kochas", "कोचस"] },
    { q: "Dinara Bihar OR दिनारा", area: "Dinara", keywords: ["dinara", "दिनारा"] },
    { q: "Rajpur Rohtas OR राजपुर", area: "Rajpur", keywords: ["rajpur rohtas", "राजपुर रोहतास"] },
    { q: "Suryapura OR सूर्यपुरा", area: "Suryapura", keywords: ["suryapura", "सूर्यपुरा"] },
    { q: "Dawath OR दावथ", area: "Dawath", keywords: ["dawath", "दावथ"] },
    { q: "Tilouthu OR तिलौथू", area: "Tilouthu", keywords: ["tilouthu", "तिलौथू"] },
  ];
  const feeds = await Promise.all(areas.map(async ({ q, area, keywords }) => {
    try {
      const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(q) +
        "&hl=hi&gl=IN&ceid=IN:hi";
      const response = await fetch(url, { headers: { "User-Agent": "KarmicLocalNews/1.0" }, signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("RSS returned HTTP " + response.status);
      return parseGoogleRss(await response.text(), fetchedAt, area, keywords);
    } catch (error) {
      console.warn("[local-news] area feed failed; continuing with other areas", area, error);
      return [];
    }
  }));
  const unique = new Map<string, NewsItem>();
  for (const item of feeds.flat()) if (!unique.has(item.article_url)) unique.set(item.article_url, item);
  return [...unique.values()].sort((a, b) =>
    (b.published_at ? Date.parse(b.published_at) : 0) - (a.published_at ? Date.parse(a.published_at) : 0)
  ).slice(0, 60);
}

function findRohtasArea(value: string): string | null {
  const title = value.toLocaleLowerCase();
  const areas: Array<[string, string[]]> = [
    ["Rohtas", ["rohtas", "रोहतास"]],
    ["Sasaram", ["sasaram", "सासाराम"]],
    ["Dehri", ["dehri", "डेहरी"]],
    ["Bikramganj", ["bikramganj", "बिक्रमगंज"]],
    ["Nokha", ["nokha", "नोखा"]],
    ["Karakat", ["karakat", "काराकाट"]],
    ["Nasriganj", ["nasriganj", "नासरीगंज"]],
    ["Chenari", ["chenari", "चेनारी"]],
    ["Sheosagar", ["sheosagar", "शिवसागर"]],
    ["Kochas", ["kochas", "कोचस"]],
    ["Dinara", ["dinara", "दिनारा"]],
    ["Rajpur", ["rajpur rohtas", "राजपुर रोहतास"]],
    ["Suryapura", ["suryapura", "सूर्यपुरा"]],
    ["Dawath", ["dawath", "दावथ"]],
    ["Tilouthu", ["tilouthu", "तिलौथू"]],
  ];
  for (const [area, terms] of areas) {
    if (terms.some((term) => title.includes(term))) return area;
  }
  return null;
}

async function fetchNewsData(apiKey: string, fetchedAt: string): Promise<NewsItem[]> {
  const params = new URLSearchParams({
    apikey: apiKey,
    country: "in",
    q: "(Rohtas OR Sasaram OR Dehri)",
    size: "10",
  });
  const response = await fetch("https://newsdata.io/api/1/latest?" + params.toString(), {
    headers: { "User-Agent": "KarmicLocalNews/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("NewsData.io returned HTTP " + response.status);
  const body = await response.json();
  if (body.status !== "success" || !Array.isArray(body.results)) {
    throw new Error("NewsData.io response was not successful");
  }
  return body.results.map((article: Record<string, unknown>) => {
    const title = cleanText(String(article.title || "")).slice(0, 300);
    const description = cleanText(String(article.description || ""));
    const rawContent = cleanText(String(article.content || ""));
    const articleUrl = String(article.link || "").trim();
    const matchedArea = findRohtasArea(title);
    if (!matchedArea) return null;
    const published = String(article.pubDate || "");
    const sourceName = cleanText(String(article.source_name || article.source_id || "News source"));
    const image = String(article.image_url || "").trim();
    return {
      article_url: articleUrl,
      title,
      summary: (description || rawContent).slice(0, 1200) || null,
      content: rawContent && !/ONLY AVAILABLE IN (PAID|CORPORATE) PLANS/i.test(rawContent) ? rawContent.slice(0, 16000) : null,
      image_url: /^https:\/\//i.test(image) ? image : null,
      source_name: sourceName.slice(0, 120),
      published_at: published && !Number.isNaN(Date.parse(published)) ? new Date(published).toISOString() : null,
      region: matchedArea,
      provider: "newsdata_io",
      fetched_at: fetchedAt,
    } as NewsItem;
  }).filter((item: NewsItem | null): item is NewsItem => !!item && item.article_url.startsWith("https://") && !!item.title);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: "Supabase server configuration missing; cached feed remains available." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date();
  const nowIso = now.toISOString();
  const cacheCutoff = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString();
  const lockCutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();

  const readCache = async () => {
    const { data, error } = await admin.from("local_news").select("id,article_url,title,summary,content,image_url,source_name,published_at,region,provider,fetched_at")
      .order("published_at", { ascending: false, nullsFirst: false }).limit(60);
    if (error) throw error;
    const grouped = new Map<string, typeof data>();
    for (const item of data || []) {
      const key = item.region || "Rohtas";
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(item);
    }
    const regions = [...grouped.keys()].sort((a, b) => {
      const aDate = Date.parse(grouped.get(a)?.[0]?.published_at || "") || 0;
      const bDate = Date.parse(grouped.get(b)?.[0]?.published_at || "") || 0;
      return bDate - aDate;
    });
    const balanced: NonNullable<typeof data> = [];
    while (balanced.length < 20) {
      let added = false;
      for (const region of regions) {
        const item = grouped.get(region)?.shift();
        if (item) {
          balanced.push(item);
          added = true;
          if (balanced.length >= 20) break;
        }
      }
      if (!added) break;
    }
    return balanced;
  };

  try {
    const { data: state, error: stateError } = await admin.from("local_news_sync_state")
      .select("last_synced_at").eq("id", "global").maybeSingle();
    if (stateError) throw stateError;
    const lastSynced = state?.last_synced_at ? Date.parse(state.last_synced_at) : 0;
    let refreshed = false;

    if (!lastSynced || lastSynced < Date.parse(cacheCutoff)) {
      const { data: claimed, error: claimError } = await admin.from("local_news_sync_state")
        .update({ refresh_started_at: nowIso })
        .eq("id", "global")
        .or("last_synced_at.is.null,last_synced_at.lt." + cacheCutoff)
        .or("refresh_started_at.is.null,refresh_started_at.lt." + lockCutoff)
        .select("id");
      if (claimError) throw claimError;

      if (claimed?.length) {
        try {
          const { data: storedApiKey, error: keyError } = await admin.rpc("get_newsdata_api_key");
          if (keyError) console.warn("[local-news] NewsData.io key lookup unavailable; using RSS", keyError);
          const apiKey = typeof storedApiKey === "string" ? storedApiKey.trim() : "";
          let dataItems: NewsItem[] = [];
          let rssItems: NewsItem[] = [];
          if (apiKey) {
            try {
              dataItems = await fetchNewsData(apiKey, nowIso);
            } catch (apiError) {
              console.warn("[local-news] NewsData.io failed; RSS will be used", apiError);
            }
          }
          try {
            rssItems = await fetchRss(nowIso);
          } catch (rssError) {
            if (!dataItems.length) throw rssError;
            console.warn("[local-news] Some RSS area feeds failed; keeping NewsData.io results", rssError);
          }
          const merged = new Map<string, NewsItem>();
          for (const item of [...dataItems, ...rssItems]) {
            if (!merged.has(item.article_url)) merged.set(item.article_url, item);
          }
          let items = [...merged.values()].sort((a, b) =>
            (b.published_at ? Date.parse(b.published_at) : 0) - (a.published_at ? Date.parse(a.published_at) : 0)
          ).slice(0, 60);
          const activeProvider = dataItems.length ? "newsdata_io+google_news_rss" : "google_news_rss";
          if (!items.length) throw new Error("News provider returned no usable articles; retry will remain available.");
          const { error: upsertError } = await admin.from("local_news").upsert(items, { onConflict: "article_url", ignoreDuplicates: false });
          if (upsertError) throw upsertError;
          await admin.from("local_news").delete().lt("fetched_at", new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString());
          await admin.from("local_news_sync_state").update({ last_synced_at: nowIso, refresh_started_at: null }).eq("id", "global");
          refreshed = true;
        } catch (syncError) {
          await admin.from("local_news_sync_state").update({ refresh_started_at: null }).eq("id", "global");
          console.warn("[local-news] refresh failed; serving cached articles", syncError);
        }
      }
    }

    const articles = await readCache();
    return new Response(JSON.stringify({ articles, refreshed, cacheHours: 3, provider: articles[0]?.provider || "google_news_rss" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[local-news] handler failed", error);
    return new Response(JSON.stringify({ error: "News cache unavailable", details: error instanceof Error ? error.message : String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
