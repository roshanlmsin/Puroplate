// Hindi Watch – TMDB-powered browser for Hindi movies & web series.
const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';
const $ = (id) => document.getElementById(id);

const state = { type: 'movie', sort: 'latest', query: '', page: 1, totalPages: 1, ottOnly: false };

// ---- API key handling (stored only in this browser) ----
// Accepts either a v3 API key (32 hex chars) or a v4 "Read Access Token" (JWT).
function getKey() { return localStorage.getItem('tmdb_key') || ''; }
function askKey() {
  const k = prompt('Paste your free TMDB API key (v3) or Read Access Token (v4).\nGet one at themoviedb.org → Settings → API.', getKey());
  if (k !== null) { localStorage.setItem('tmdb_key', k.trim()); reload(); }
}

async function tmdb(path, params = {}) {
  const key = getKey();
  if (!key) throw new Error('NO_KEY');
  const url = new URL(API + path);
  const headers = {};
  if (key.length > 40) headers.Authorization = 'Bearer ' + key; else url.searchParams.set('api_key', key);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers });
  if (res.status === 401) throw new Error('BAD_KEY');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// ---- Query building ----
const today = () => new Date().toISOString().slice(0, 10);

function buildRequest() {
  const isMovie = state.type === 'movie';
  const dateField = isMovie ? 'primary_release_date' : 'first_air_date';
  const base = { with_original_language: 'hi', language: 'hi-IN', page: state.page, region: 'IN', include_adult: 'false' };

  if (state.query) {
    return { path: '/search/' + state.type, params: { query: state.query, language: 'hi-IN', page: state.page, region: 'IN', include_adult: 'false' }, filterHindi: true };
  }
  if (state.ottOnly) { base.watch_region = 'IN'; base.with_watch_monetization_types = 'flatrate|free|ads'; }
  switch (state.sort) {
    case 'popular': return { path: '/discover/' + state.type, params: { ...base, sort_by: 'popularity.desc', [dateField + '.lte']: today() } };
    case 'top':     return { path: '/discover/' + state.type, params: { ...base, sort_by: 'vote_average.desc', 'vote_count.gte': 50 } };
    case 'upcoming':return { path: '/discover/' + state.type, params: { ...base, sort_by: dateField + '.asc', [dateField + '.gte']: today() } };
    default:        return { path: '/discover/' + state.type, params: { ...base, sort_by: dateField + '.desc', [dateField + '.lte']: today(), 'vote_count.gte': isMovie ? 0 : 0 } };
  }
}

// ---- Rendering ----
function card(item) {
  const title = item.title || item.name || 'Untitled';
  const date = (item.release_date || item.first_air_date || '').slice(0, 10);
  const poster = item.poster_path ? IMG + 'w342' + item.poster_path : 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="100%" height="100%" fill="#222"/><text x="50%" y="50%" fill="#666" text-anchor="middle" font-size="20">No poster</text></svg>');
  const el = document.createElement('div');
  el.className = 'card';
  el.innerHTML = `<img loading="lazy" alt=""><div class="info"><p class="t"></p><div class="d"></div></div>` +
    (item.vote_average ? `<span class="badge">⭐ ${item.vote_average.toFixed(1)}</span>` : '');
  el.querySelector('img').src = poster;
  el.querySelector('.t').textContent = title;
  el.querySelector('.d').textContent = date || 'TBA';
  el.onclick = () => openDetail(item.id);
  return el;
}

async function load(append = false) {
  const status = $('status');
  status.textContent = 'Loading…';
  try {
    const { path, params, filterHindi } = buildRequest();
    const data = await tmdb(path, params);
    let results = data.results;
    if (filterHindi) results = results.filter((r) => r.original_language === 'hi');
    state.totalPages = data.total_pages;
    if (!append) $('grid').innerHTML = '';
    results.forEach((r) => $('grid').appendChild(card(r)));
    status.textContent = results.length || append ? '' : 'No Hindi titles found.';
    $('more').hidden = state.page >= state.totalPages;
  } catch (e) {
    $('more').hidden = true;
    if (e.message === 'NO_KEY') { status.innerHTML = 'Add your free TMDB API key to start → <a href="#" id="setKey">set key</a>'; $('setKey').onclick = (ev) => { ev.preventDefault(); askKey(); }; }
    else if (e.message === 'BAD_KEY') status.textContent = 'TMDB rejected the API key. Click “API key” to fix it.';
    else status.textContent = 'Failed to load: ' + e.message;
  }
}

function reload() { state.page = 1; load(false); }

// ---- Detail modal ----
async function openDetail(id) {
  const modal = $('modal'), box = $('modalContent');
  box.innerHTML = '<p style="padding:24px">Loading…</p>';
  modal.hidden = false;
  try {
    const d = await tmdb(`/${state.type}/${id}`, { language: 'hi-IN', append_to_response: 'videos,watch/providers,credits' });
    const title = d.title || d.name;
    const date = d.release_date || d.first_air_date || 'TBA';
    const runtime = d.runtime ? d.runtime + ' min' : (d.number_of_seasons ? d.number_of_seasons + ' season(s)' : '');
    const trailer = (d.videos?.results || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    const cast = (d.credits?.cast || []).slice(0, 8).map((c) => c.name).join(', ');
    const inIN = d['watch/providers']?.results?.IN || {};
    const provs = [...(inIN.flatrate || []), ...(inIN.rent || []), ...(inIN.buy || [])];
    const seen = new Set();
    const provHtml = provs.filter((p) => !seen.has(p.provider_id) && seen.add(p.provider_id))
      .map((p) => `<a href="${esc(inIN.link || '#')}" target="_blank" rel="noopener"><img src="${IMG}w92${p.logo_path}" alt="">${esc(p.provider_name)}</a>`).join('');
    box.innerHTML = `<div class="detail">
      ${d.poster_path ? `<img src="${IMG}w500${d.poster_path}" alt="">` : ''}
      <div class="txt">
        <h2>${esc(title)}</h2>
        <div class="chips"><span>${esc(date)}</span>${runtime ? `<span>${esc(runtime)}</span>` : ''}<span>⭐ ${(d.vote_average || 0).toFixed(1)}</span>${(d.genres || []).map((g) => `<span>${esc(g.name)}</span>`).join('')}</div>
        <p>${esc(d.overview || 'No description available in Hindi yet.')}</p>
        ${cast ? `<p><b>Cast:</b> ${esc(cast)}</p>` : ''}
        <h4>Where to watch (India)</h4>
        <div class="providers">${provHtml || '<span style="color:var(--muted)">No streaming info yet.</span>'}</div>
        ${trailer ? `<div id="trailerBox"><button class="trailer-btn" id="playTrailer">▶ Play trailer</button></div>` : '<p style="color:var(--muted)">No trailer available.</p>'}
      </div></div>`;
    if (trailer) $('playTrailer').onclick = () => {
      $('trailerBox').innerHTML = `<div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    };
  } catch (e) { box.innerHTML = '<p style="padding:24px">Failed to load details.</p>'; }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---- Events ----
$('tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; state.type = b.dataset.type; [...$('tabs').children].forEach((x) => x.classList.toggle('active', x === b)); reload(); };
$('filters').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; state.sort = b.dataset.sort; state.query = ''; $('searchInput').value = ''; [...$('filters').children].forEach((x) => x.classList.toggle('active', x === b)); reload(); };
$('searchForm').onsubmit = (e) => { e.preventDefault(); state.query = $('searchInput').value.trim(); reload(); };
$('more').onclick = () => { state.page++; load(true); };
$('keyBtn').onclick = askKey;
function closeModal() { $('modal').hidden = true; $('modalContent').innerHTML = ''; }
$('close').onclick = closeModal;
$('ottOnly').onchange = (e) => { state.ottOnly = e.target.checked; reload(); };
$('modal').onclick = (e) => { if (e.target === $('modal')) closeModal(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

reload();
