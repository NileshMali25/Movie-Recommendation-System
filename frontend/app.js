// =============================
// CONFIG
// =============================

// Deployed backend (same as app.py)
// For local development, change to: "http://127.0.0.1:8000"
const API_BASE = "https://movie-recommendation-system-w8aa.onrender.com";
const TMDB_IMG = "https://image.tmdb.org/t/p/w500";
const CACHE_TTL_MS = 30 * 1000;

// =============================
// STATE
// =============================

const state = {
  view: "home",
  selectedTmdbId: null,
  homeCategory: "trending",
  gridCols: 6,
  searchQuery: "",
};

// Simple 30s TTL cache matching @st.cache_data(ttl=30)
const apiCache = new Map();
let searchDebounceTimer = null;
let activeSearchRequestId = 0;
let activeDetailsRequestId = 0;

// =============================
// DOM REFERENCES
// =============================

const dom = {
  appShell: document.getElementById("appShell"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  sidebarCollapseBtn: document.getElementById("sidebarCollapseBtn"),
  sidebarExpandBtn: document.getElementById("sidebarExpandBtn"),
  sidebarHomeBtn: document.getElementById("sidebarHomeBtn"),
  homeCategorySelect: document.getElementById("homeCategorySelect"),
  gridColsSlider: document.getElementById("gridColsSlider"),
  gridColsValue: document.getElementById("gridColsValue"),

  homeView: document.getElementById("homeView"),
  detailsView: document.getElementById("detailsView"),

  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  searchModeContainer: document.getElementById("searchModeContainer"),
  searchStatus: document.getElementById("searchStatus"),
  suggestionsContainer: document.getElementById("suggestionsContainer"),
  suggestionsSelect: document.getElementById("suggestionsSelect"),
  searchResultsHeading: document.getElementById("searchResultsHeading"),
  searchResultsGrid: document.getElementById("searchResultsGrid"),

  homeFeedContainer: document.getElementById("homeFeedContainer"),
  homeFeedHeading: document.getElementById("homeFeedHeading"),
  homeFeedContent: document.getElementById("homeFeedContent"),

  backToHomeBtn: document.getElementById("backToHomeBtn"),
  detailsContent: document.getElementById("detailsContent"),
};

// =============================
// HELPERS
// =============================

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCategoryTitle(category) {
  return category
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function createAlert(type, message) {
  const div = document.createElement("div");
  div.className = `st-alert st-alert-${type}`;
  div.textContent = message;
  return div;
}

function createLoading(label = "Loading...") {
  const wrap = document.createElement("div");
  wrap.className = "loading-box";
  wrap.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escapeHtml(label)}</span>`;
  return wrap;
}

// =============================
// API HELPERS (with 30s cache)
// =============================

async function apiGetJson(path, params = null) {
  const url = new URL(`${API_BASE}${path}`);
  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        url.searchParams.set(key, String(val));
      }
    });
  }

  const cacheKey = url.toString();
  const cached = apiCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return { data: cached.data, error: null };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(cacheKey, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (response.status >= 400) {
      const text = await response.text();
      return {
        data: null,
        error: `HTTP ${response.status}: ${text.slice(0, 300)}`,
      };
    }

    const json = await response.json();
    apiCache.set(cacheKey, { data: json, ts: Date.now() });
    return { data: json, error: null };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err && err.name === "AbortError") {
      return { data: null, error: "Request failed: Request timed out" };
    }
    return { data: null, error: `Request failed: ${err?.message || err}` };
  }
}

// =============================
// DATA TRANSFORMERS (matches app.py)
// =============================

function toCardsFromTfidfItems(tfidfItems) {
  const cards = [];
  for (const x of tfidfItems || []) {
    const tmdb = x?.tmdb || {};
    if (tmdb.tmdb_id) {
      cards.push({
        tmdb_id: tmdb.tmdb_id,
        title: tmdb.title || x.title || "Untitled",
        poster_url: tmdb.poster_url || null,
      });
    }
  }
  return cards;
}

function parseTmdbSearchToCards(data, keyword, limit = 24) {
  const keywordL = keyword.trim().toLowerCase();
  let rawItems = [];

  // A) Raw TMDB response
  if (data && typeof data === "object" && !Array.isArray(data) && "results" in data) {
    const raw = data.results || [];
    for (const m of raw) {
      const title = (m.title || "").trim();
      const tmdbId = m.id;
      const posterPath = m.poster_path;
      if (!title || !tmdbId) continue;

      rawItems.push({
        tmdb_id: Number(tmdbId),
        title,
        poster_url: posterPath ? `${TMDB_IMG}${posterPath}` : null,
        release_date: m.release_date || "",
      });
    }
  } else if (Array.isArray(data)) {
    // B) List of movie cards
    for (const m of data) {
      const tmdbId = m.tmdb_id || m.id;
      const title = (m.title || "").trim();
      const posterUrl = m.poster_url || null;
      if (!title || !tmdbId) continue;

      rawItems.push({
        tmdb_id: Number(tmdbId),
        title,
        poster_url: posterUrl,
        release_date: m.release_date || "",
      });
    }
  } else {
    return { suggestions: [], cards: [] };
  }

  // Word matching
  const matched = rawItems.filter((x) => x.title.toLowerCase().includes(keywordL));
  const finalList = matched.length > 0 ? matched : rawItems;

  // Suggestions (top 10)
  const suggestions = finalList.slice(0, 10).map((x) => {
    const year = (x.release_date || "").slice(0, 4);
    const label = year ? `${x.title} (${year})` : x.title;
    return { label, tmdb_id: x.tmdb_id };
  });

  // Cards (up to limit)
  const cards = finalList.slice(0, limit).map((x) => ({
    tmdb_id: x.tmdb_id,
    title: x.title,
    poster_url: x.poster_url,
  }));

  return { suggestions, cards };
}

// =============================
// POSTER GRID RENDERER
// =============================

function renderPosterGrid(container, cards) {
  container.innerHTML = "";

  if (!cards || cards.length === 0) {
    container.appendChild(createAlert("info", "No movies to show."));
    return;
  }

  const grid = document.createElement("div");
  grid.className = "poster-grid";
  grid.style.setProperty("--grid-cols", String(state.gridCols));

  cards.forEach((m) => {
    const tmdbId = m.tmdb_id;
    const title = m.title || "Untitled";
    const poster = m.poster_url;

    const item = document.createElement("div");
    item.className = "poster-item";

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "poster-thumb-wrap";
    thumbWrap.title = title;

    if (poster) {
      const img = document.createElement("img");
      img.className = "poster-img";
      img.src = poster;
      img.alt = title;
      img.loading = "lazy";
      thumbWrap.appendChild(img);
    } else {
      const noPoster = document.createElement("div");
      noPoster.className = "no-poster-box";
      noPoster.textContent = "🖼️ No poster";
      thumbWrap.appendChild(noPoster);
    }

    thumbWrap.addEventListener("click", () => {
      if (tmdbId) gotoDetails(tmdbId);
    });

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "st-btn poster-open-btn";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", () => {
      if (tmdbId) gotoDetails(tmdbId);
    });

    const titleEl = document.createElement("div");
    titleEl.className = "movie-title";
    titleEl.title = title;
    titleEl.textContent = title;

    item.appendChild(thumbWrap);
    item.appendChild(openBtn);
    item.appendChild(titleEl);
    grid.appendChild(item);
  });

  container.appendChild(grid);
}

function updateActiveGridsColumns() {
  document.documentElement.style.setProperty("--grid-cols", String(state.gridCols));
  document.querySelectorAll(".poster-grid").forEach((grid) => {
    grid.style.setProperty("--grid-cols", String(state.gridCols));
  });
}

// =============================
// STATE + ROUTING (matches query_params)
// =============================

function syncStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const qpView = params.get("view");
  const qpId = params.get("id");

  if (qpView === "home" || qpView === "details") {
    state.view = qpView;
  } else {
    state.view = "home";
  }

  if (qpId) {
    const parsed = Number.parseInt(qpId, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      state.selectedTmdbId = parsed;
      state.view = "details";
    } else {
      state.selectedTmdbId = null;
    }
  } else {
    state.selectedTmdbId = null;
  }
}

function updateUrlQueryParams(view, tmdbId = null, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  if (view === "details" && tmdbId) {
    url.searchParams.set("id", String(tmdbId));
  } else {
    url.searchParams.delete("id");
  }

  try {
    if (replace) {
      window.history.replaceState({}, "", url.toString());
    } else {
      window.history.pushState({}, "", url.toString());
    }
  } catch {
    // Ignore history errors on restricted file:// origins
  }
}

function gotoHome(clearSearch = false) {
  state.view = "home";
  state.selectedTmdbId = null;

  if (clearSearch) {
    state.searchQuery = "";
    dom.searchInput.value = "";
    dom.clearSearchBtn.classList.add("hidden");
  }

  updateUrlQueryParams("home", null);
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function gotoDetails(tmdbId) {
  state.view = "details";
  state.selectedTmdbId = Number(tmdbId);
  updateUrlQueryParams("details", state.selectedTmdbId);
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// =============================
// VIEW: HOME
// =============================

async function renderHomeView() {
  dom.homeView.classList.remove("hidden");
  dom.detailsView.classList.add("hidden");

  const typed = state.searchQuery.trim();
  dom.clearSearchBtn.classList.toggle("hidden", state.searchQuery.length === 0);

  if (typed) {
    // SEARCH MODE
    dom.homeFeedContainer.classList.add("hidden");
    dom.searchModeContainer.classList.remove("hidden");
    dom.searchStatus.innerHTML = "";
    dom.suggestionsContainer.classList.add("hidden");

    if (typed.length < 2) {
      dom.searchResultsHeading.classList.add("hidden");
      dom.searchResultsGrid.innerHTML = "";
      const caption = document.createElement("div");
      caption.className = "st-caption";
      caption.textContent = "Type at least 2 characters for suggestions.";
      dom.searchStatus.appendChild(caption);
      return;
    }

    dom.searchResultsHeading.classList.remove("hidden");
    dom.searchResultsGrid.innerHTML = "";
    dom.searchResultsGrid.appendChild(createLoading("Searching movies..."));

    const reqId = ++activeSearchRequestId;
    const { data, error } = await apiGetJson("/tmdb/search", { query: typed });

    if (reqId !== activeSearchRequestId || state.view !== "home") return;

    dom.searchStatus.innerHTML = "";
    dom.searchResultsGrid.innerHTML = "";

    if (error || !data) {
      dom.searchStatus.appendChild(createAlert("error", `Search failed: ${error}`));
      return;
    }

    const { suggestions, cards } = parseTmdbSearchToCards(data, typed, 24);

    if (suggestions.length > 0) {
      dom.suggestionsSelect.innerHTML = '<option value="">-- Select a movie --</option>';
      suggestions.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = String(s.tmdb_id);
        opt.textContent = s.label;
        dom.suggestionsSelect.appendChild(opt);
      });
      dom.suggestionsContainer.classList.remove("hidden");
    } else {
      dom.suggestionsContainer.classList.add("hidden");
      dom.searchStatus.appendChild(
        createAlert("info", "No suggestions found. Try another keyword.")
      );
    }

    renderPosterGrid(dom.searchResultsGrid, cards);
    return;
  }

  // HOME FEED MODE
  dom.searchModeContainer.classList.add("hidden");
  dom.homeFeedContainer.classList.remove("hidden");
  dom.homeFeedHeading.textContent = `🏠 Home — ${formatCategoryTitle(state.homeCategory)}`;
  dom.homeFeedContent.innerHTML = "";
  dom.homeFeedContent.appendChild(createLoading("Loading home feed..."));

  const currentCategory = state.homeCategory;
  const { data: homeCards, error } = await apiGetJson("/home", {
    category: currentCategory,
    limit: 24,
  });

  if (state.view !== "home" || state.searchQuery.trim() !== "" || state.homeCategory !== currentCategory) {
    return;
  }

  dom.homeFeedContent.innerHTML = "";
  if (error || !homeCards) {
    dom.homeFeedContent.appendChild(
      createAlert("error", `Home feed failed: ${error || "Unknown error"}`)
    );
    return;
  }

  renderPosterGrid(dom.homeFeedContent, homeCards);
}

// =============================
// VIEW: DETAILS
// =============================

async function renderDetailsView() {
  dom.homeView.classList.add("hidden");
  dom.detailsView.classList.remove("hidden");
  dom.detailsContent.innerHTML = "";

  const tmdbId = state.selectedTmdbId;
  if (!tmdbId) {
    dom.detailsContent.appendChild(createAlert("warning", "No movie selected."));
    return;
  }

  const reqId = ++activeDetailsRequestId;
  dom.detailsContent.appendChild(createLoading("Loading movie details..."));

  const { data, error } = await apiGetJson(`/movie/id/${tmdbId}`);
  if (reqId !== activeDetailsRequestId || state.view !== "details") return;

  dom.detailsContent.innerHTML = "";

  if (error || !data) {
    dom.detailsContent.appendChild(
      createAlert("error", `Could not load details: ${error || "Unknown error"}`)
    );
    return;
  }

  // Two-column layout: Poster LEFT, Details RIGHT
  const layout = document.createElement("div");
  layout.className = "details-layout";

  const leftCard = document.createElement("div");
  leftCard.className = "card";
  if (data.poster_url) {
    const posterImg = document.createElement("img");
    posterImg.className = "details-poster-img";
    posterImg.src = data.poster_url;
    posterImg.alt = data.title || "Movie poster";
    leftCard.appendChild(posterImg);
  } else {
    const noPoster = document.createElement("div");
    noPoster.className = "no-poster-box";
    noPoster.textContent = "🖼️ No poster";
    leftCard.appendChild(noPoster);
  }

  const rightCard = document.createElement("div");
  rightCard.className = "card";

  const release = data.release_date || "-";
  const genres = (data.genres || []).map((g) => g.name).join(", ") || "-";
  const overview = data.overview || "No overview available.";

  rightCard.innerHTML = `
    <h2 class="details-title">${escapeHtml(data.title || "")}</h2>
    <div class="details-meta">
      <div class="small-muted">Release: ${escapeHtml(release)}</div>
      <div class="small-muted">Genres: ${escapeHtml(genres)}</div>
    </div>
    <hr class="st-divider" />
    <h3 class="details-overview-heading">Overview</h3>
    <p class="details-overview-text">${escapeHtml(overview)}</p>
  `;

  layout.appendChild(leftCard);
  layout.appendChild(rightCard);
  dom.detailsContent.appendChild(layout);

  // Backdrop
  if (data.backdrop_url) {
    const backdropSec = document.createElement("div");
    backdropSec.className = "backdrop-section";

    const backdropHeading = document.createElement("h4");
    backdropHeading.className = "backdrop-heading";
    backdropHeading.textContent = "Backdrop";

    const backdropImg = document.createElement("img");
    backdropImg.className = "backdrop-img";
    backdropImg.src = data.backdrop_url;
    backdropImg.alt = `${data.title || "Movie"} backdrop`;

    backdropSec.appendChild(backdropHeading);
    backdropSec.appendChild(backdropImg);
    dom.detailsContent.appendChild(backdropSec);
  }

  const divider = document.createElement("hr");
  divider.className = "st-divider";
  dom.detailsContent.appendChild(divider);

  const recsHeading = document.createElement("h3");
  recsHeading.className = "section-heading";
  recsHeading.textContent = "✅ Recommendations";
  dom.detailsContent.appendChild(recsHeading);

  const recsContainer = document.createElement("div");
  dom.detailsContent.appendChild(recsContainer);

  const title = (data.title || "").trim();
  if (!title) {
    recsContainer.appendChild(
      createAlert("warning", "No title available to compute recommendations.")
    );
    return;
  }

  recsContainer.appendChild(createLoading("Loading recommendations..."));

  const { data: bundle, error: err2 } = await apiGetJson("/movie/search", {
    query: title,
    tfidf_top_n: 12,
    genre_limit: 12,
  });

  if (reqId !== activeDetailsRequestId || state.view !== "details") return;
  recsContainer.innerHTML = "";

  if (!err2 && bundle) {
    const tfidfTitle = document.createElement("h4");
    tfidfTitle.className = "sub-heading";
    tfidfTitle.textContent = "🔎 Similar Movies (TF-IDF)";
    recsContainer.appendChild(tfidfTitle);

    const tfidfGridWrap = document.createElement("div");
    recsContainer.appendChild(tfidfGridWrap);
    renderPosterGrid(tfidfGridWrap, toCardsFromTfidfItems(bundle.tfidf_recommendations));

    const genreTitle = document.createElement("h4");
    genreTitle.className = "sub-heading";
    genreTitle.textContent = "🎭 More Like This (Genre)";
    recsContainer.appendChild(genreTitle);

    const genreGridWrap = document.createElement("div");
    recsContainer.appendChild(genreGridWrap);
    renderPosterGrid(genreGridWrap, bundle.genre_recommendations || []);
  } else {
    recsContainer.appendChild(
      createAlert("info", "Showing Genre recommendations (fallback).")
    );
    recsContainer.appendChild(createLoading("Loading genre recommendations..."));

    const { data: genreOnly, error: err3 } = await apiGetJson("/recommend/genre", {
      tmdb_id: tmdbId,
      limit: 18,
    });

    if (reqId !== activeDetailsRequestId || state.view !== "details") return;
    recsContainer.lastElementChild.remove();

    if (!err3 && genreOnly) {
      const fallbackGridWrap = document.createElement("div");
      recsContainer.appendChild(fallbackGridWrap);
      renderPosterGrid(fallbackGridWrap, genreOnly);
    } else {
      recsContainer.appendChild(
        createAlert("warning", "No recommendations available right now.")
      );
    }
  }
}

function renderCurrentView() {
  if (state.view === "details") {
    renderDetailsView();
  } else {
    renderHomeView();
  }
}

// =============================
// SIDEBAR & EVENT WIRING
// =============================

function setSidebarCollapsed(collapsed) {
  dom.appShell.classList.toggle("sidebar-collapsed", collapsed);
}

function initSidebarResponsiveness() {
  if (window.innerWidth <= 860) {
    setSidebarCollapsed(true);
  }
}

dom.sidebarCollapseBtn.addEventListener("click", () => setSidebarCollapsed(true));
dom.sidebarExpandBtn.addEventListener("click", () => setSidebarCollapsed(false));
dom.sidebarBackdrop.addEventListener("click", () => setSidebarCollapsed(true));

dom.sidebarHomeBtn.addEventListener("click", () => {
  if (window.innerWidth <= 860) setSidebarCollapsed(true);
  gotoHome(true);
});

dom.backToHomeBtn.addEventListener("click", () => {
  gotoHome(false);
});

dom.homeCategorySelect.addEventListener("change", (e) => {
  state.homeCategory = e.target.value;
  if (state.view === "home" && !state.searchQuery.trim()) {
    renderHomeView();
  }
});

dom.gridColsSlider.addEventListener("input", (e) => {
  state.gridCols = Number(e.target.value);
  dom.gridColsValue.textContent = String(state.gridCols);
  updateActiveGridsColumns();
});

dom.searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  clearTimeout(searchDebounceTimer);

  const trimmed = state.searchQuery.trim();
  if (trimmed.length === 0 || trimmed.length < 2) {
    renderHomeView();
    return;
  }

  searchDebounceTimer = setTimeout(() => {
    renderHomeView();
  }, 300);
});

dom.searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    clearTimeout(searchDebounceTimer);
    state.searchQuery = e.target.value;
    renderHomeView();
  }
});

dom.clearSearchBtn.addEventListener("click", () => {
  clearTimeout(searchDebounceTimer);
  state.searchQuery = "";
  dom.searchInput.value = "";
  dom.searchInput.focus();
  renderHomeView();
});

dom.suggestionsSelect.addEventListener("change", (e) => {
  const val = e.target.value;
  if (val) {
    gotoDetails(Number(val));
  }
});

window.addEventListener("popstate", () => {
  syncStateFromUrl();
  renderCurrentView();
});

// =============================
// INIT
// =============================

initSidebarResponsiveness();
updateActiveGridsColumns();
syncStateFromUrl();
renderCurrentView();
