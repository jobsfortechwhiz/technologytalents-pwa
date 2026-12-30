(() => {
  "use strict";

  const PAGE_SIZE = 5;
  const state = { posts: [], pages: [], query: "", category: "All", page: 1 };
  const $ = (id) => document.getElementById(id);

  const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  const plainText = (html = "") => {
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
  };

  const formatDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric"
    });
  };

  const safeArticleHtml = (html = "") => {
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    doc.querySelectorAll("script,style,object,embed,form,base,meta,link,iframe").forEach((node) => node.remove());
    doc.body.querySelectorAll("*").forEach((node) => {
      [...node.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = attr.value.trim().toLowerCase();
        if (name.startsWith("on") || ((name === "href" || name === "src") && value.startsWith("javascript:"))) {
          node.removeAttribute(attr.name);
        }
      });
    });
    return doc.body.innerHTML;
  };

  function getPostFromUrl() {
    const key = new URLSearchParams(location.search).get("post");
    if (!key) return null;
    return state.posts.find((post) => post.slug === key || post.id === key) || null;
  }

  function renderArticle(post) {
    const main = document.querySelector("main");
    const title = escapeHtml(post.title || "Untitled");
    const labels = (post.labels || []).map(escapeHtml).join(" · ");
    main.innerHTML = `
      <article class="article-view">
        <a class="back-link" href="/">← Back to all articles</a>
        <div class="post-meta">${escapeHtml(formatDate(post.published || post.updated))}${labels ? ` · ${labels}` : ""}</div>
        <h1>${title}</h1>
        <p class="muted">${post.author ? `By ${escapeHtml(post.author)}` : ""}</p>
        <div class="article-body">${safeArticleHtml(post.content || post.summary || "<p>Article content is not available.</p>")}</div>
      </article>`;
    document.title = `${post.title || "Article"} | Techblogs`;
  }

  function getFilteredPosts() {
    const query = state.query.toLowerCase();
    return state.posts.filter((post) => {
      const labels = (post.labels || []).join(" ");
      const text = `${post.title || ""} ${post.summary || ""} ${labels}`.toLowerCase();
      const matchesQuery = !query || text.includes(query);
      const matchesCategory = state.category === "All" || (post.labels || []).includes(state.category);
      return matchesQuery && matchesCategory;
    });
  }

  function renderCategories() {
    const categories = [...new Set(state.posts.flatMap((post) => post.labels || []))].sort((a, b) => a.localeCompare(b));
    const all = ["All", ...categories];
    $("categoryList").innerHTML = all.map((category) =>
      `<button class="category-chip" type="button" data-category="${escapeHtml(category)}" aria-pressed="${state.category === category}">${escapeHtml(category)}</button>`
    ).join("");
  }

  function renderPagination(totalPages) {
    const nav = $("pagination");
    if (totalPages <= 1) { nav.innerHTML = ""; return; }
    const buttons = [];
    buttons.push(`<button class="page-button" data-page="${state.page - 1}" ${state.page === 1 ? "disabled" : ""}>Previous</button>`);
    for (let number = 1; number <= totalPages; number++) {
      buttons.push(`<button class="page-button" data-page="${number}" ${number === state.page ? 'aria-current="page"' : ""}>${number}</button>`);
    }
    buttons.push(`<button class="page-button" data-page="${state.page + 1}" ${state.page === totalPages ? "disabled" : ""}>Next</button>`);
    nav.innerHTML = buttons.join("");
  }

  function renderPosts() {
    const filtered = getFilteredPosts();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * PAGE_SIZE;
    const visible = filtered.slice(start, start + PAGE_SIZE);
    $("resultCount").textContent = `${filtered.length} article${filtered.length === 1 ? "" : "s"}`;

    if (!state.posts.length) {
      $("statusMessage").hidden = false;
      $("statusMessage").textContent = "The article archive is ready but has not been populated yet. The first successful GitLab sync pipeline will import posts from Blogger.";
    } else if (!filtered.length) {
      $("statusMessage").hidden = false;
      $("statusMessage").textContent = "No articles match your search or selected category.";
    } else {
      $("statusMessage").hidden = true;
    }

    $("postGrid").innerHTML = visible.map((post) => {
      const slug = encodeURIComponent(post.slug || post.id);
      const labels = (post.labels || []).slice(0, 3).map((label) => `<span>${escapeHtml(label)}</span>`).join("");
      const excerpt = escapeHtml(post.summary || plainText(post.content || "").slice(0, 180) || "Open this article to read more.");
      return `<article class="post-card">
        <div class="label-line">${labels || "TECHBLOGS"}</div>
        <h3><a href="/?post=${slug}">${escapeHtml(post.title || "Untitled")}</a></h3>
        <p>${excerpt}</p>
        <div class="post-meta">${escapeHtml(formatDate(post.published || post.updated))}${post.author ? ` · ${escapeHtml(post.author)}` : ""}</div>
        <a class="read-link" href="/?post=${slug}">Read article →</a>
      </article>`;
    }).join("");
    renderPagination(totalPages);
  }

  function renderPages() {
    const target = $("pagesList");
    if (!state.pages.length) {
      target.innerHTML = '<span class="muted">No Blogger Pages have been imported yet.</span>';
      return;
    }
    target.innerHTML = state.pages.map((page) =>
      `<a class="page-link" href="${escapeHtml(page.url || "#")}" target="_blank" rel="noopener">${escapeHtml(page.title || "Page")}</a>`
    ).join("");
  }

  async function loadJson(path) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.json();
  }

  async function init() {
    $("year").textContent = new Date().getFullYear();
    try {
      const [posts, pages] = await Promise.all([
        loadJson("/data/posts.json"),
        loadJson("/data/pages.json")
      ]);
      state.posts = Array.isArray(posts) ? posts : [];
      state.pages = Array.isArray(pages) ? pages : [];
      state.posts.sort((a, b) => new Date(b.updated || b.published || 0) - new Date(a.updated || a.published || 0));
      renderCategories();
      renderPosts();
      renderPages();

      const selected = getPostFromUrl();
      if (selected) renderArticle(selected);
    } catch (error) {
      console.error("Could not load the archive:", error);
      $("statusMessage").hidden = false;
      $("statusMessage").textContent = "The archive could not be loaded. Please check your connection and try again.";
    }
  }

  $("searchInput").addEventListener("input", (event) => {
    state.query = event.target.value.trim();
    state.page = 1;
    renderPosts();
  });

  $("categoryList").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    state.category = button.dataset.category;
    state.page = 1;
    renderCategories();
    renderPosts();
  });

  $("pagination").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-page]");
    if (!button || button.disabled) return;
    state.page = Number(button.dataset.page);
    renderPosts();
    document.getElementById("archiveHeading").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  init();
})();
