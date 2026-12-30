import fs from "node:fs/promises";
import path from "node:path";

const BLOG_URL = "https://technologytalents.blogspot.com";
const PUBLIC_DIR = path.resolve("public");
const DATA_DIR = path.join(PUBLIC_DIR, "data");
const MAX_RESULTS = 500;

async function readArchive(filePath) {
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getText(value) {
  return value && typeof value === "object" && "$t" in value ? value.$t : "";
}

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "entry";
}

function alternateUrl(entry) {
  return (entry.link || []).find((link) => link.rel === "alternate" && link.href)?.href || "";
}

function stableSlug(entry, previous) {
  if (previous?.slug) return previous.slug;
  const url = alternateUrl(entry);
  const lastPart = url.split("?")[0].split("/").filter(Boolean).pop() || "";
  const fromUrl = lastPart.replace(/\.html?$/i, "");
  return slugify(fromUrl || getText(entry.title));
}

function mapEntry(entry, previous, kind) {
  const id = getText(entry.id) || alternateUrl(entry) || `${kind}:${getText(entry.title)}`;
  const content = getText(entry.content) || getText(entry.summary) || "";
  const labels = (entry.category || []).map((item) => item.term).filter(Boolean);
  const author = entry.author?.map((item) => getText(item.name)).filter(Boolean).join(", ") || "";
  return {
    id,
    slug: stableSlug(entry, previous),
    title: getText(entry.title) || "Untitled",
    published: getText(entry.published),
    updated: getText(entry.updated) || getText(entry.published),
    author,
    labels,
    summary: getText(entry.summary).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 320),
    content,
    url: alternateUrl(entry)
  };
}

async function fetchFeed(kind) {
  const endpoint = kind === "pages" ? "pages" : "posts";
  const url = `${BLOG_URL}/feeds/${endpoint}/default?alt=json&max-results=${MAX_RESULTS}&orderby=updated`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": "TechnologyTalents-PWA-Archive/1.0" },
        signal: AbortSignal.timeout(25000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      const payload = await response.json();
      return payload?.feed?.entry || [];
    } catch (error) {
      lastError = error;
      console.warn(`${kind} feed attempt ${attempt} failed: ${error.message}`);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw lastError;
}

function mergeArchive(existing, incoming, kind) {
  const byId = new Map(existing.map((item) => [String(item.id), item]));
  for (const entry of incoming) {
    const id = getText(entry.id) || alternateUrl(entry) || `${kind}:${getText(entry.title)}`;
    const previous = byId.get(id);
    byId.set(id, mapEntry(entry, previous, kind));
  }

  // Preserve historical entries that Blogger no longer returns.
  const merged = [...byId.values()];
  merged.sort((a, b) => new Date(b.updated || b.published || 0) - new Date(a.updated || a.published || 0));
  return merged;
}

async function syncKind(kind) {
  const file = path.join(DATA_DIR, `${kind}.json`);
  const existing = await readArchive(file);
  try {
    const entries = await fetchFeed(kind);
    const merged = mergeArchive(existing, entries, kind);
    await fs.writeFile(file, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
    console.log(`${kind}: fetched ${entries.length}; archive now contains ${merged.length}.`);
  } catch (error) {
    if (existing.length) {
      console.warn(`${kind}: feed unavailable; keeping ${existing.length} archived entries. ${error.message}`);
      await fs.writeFile(file, `${JSON.stringify(existing, null, 2)}\n`, "utf8");
      return;
    }
    console.warn(`${kind}: feed unavailable and no previous archive exists. Creating an empty archive. ${error.message}`);
    await fs.writeFile(file, "[]\n", "utf8");
  }
}

await fs.mkdir(DATA_DIR, { recursive: true });
await syncKind("posts");
await syncKind("pages");
