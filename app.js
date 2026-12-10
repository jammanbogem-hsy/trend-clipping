/* 매일 트렌드 뉴스클리핑 — data-driven static app
   Reads data/index.json + data/posts/YYYY-MM-DD.json. No build step. */
'use strict';

(function () {
  const CATS = ['전체', '마케팅·AI·플랫폼', 'AI·에듀테크·교육', '사회/이슈 트렌드'];
  const TONE = {
    '마케팅·AI·플랫폼': 'tone-marketing',
    'AI·에듀테크·교육': 'tone-edu',
    '사회/이슈 트렌드': 'tone-social',
  };
  const CAT_SHORT = {
    '마케팅·AI·플랫폼': '마케팅',
    'AI·에듀테크·교육': '교육',
    '사회/이슈 트렌드': '사회',
  };

  const state = {
    index: [],
    posts: new Map(),   // date -> post object
    pending: new Map(), // date -> Promise
    date: null,
    cat: '전체',
    q: '',
    scope: 'day',
  };

  let renderToken = 0;
  let pillsKey = '';

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function icon(id, cls) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + id);
    s.append(use);
    return s;
  }

  /* ── data ────────────────────────────────────────────────── */
  async function fetchJSON(path) {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(path + ' · HTTP ' + res.status);
    return res.json();
  }

  function loadPost(date) {
    if (state.posts.has(date)) return Promise.resolve(state.posts.get(date));
    if (state.pending.has(date)) return state.pending.get(date);
    const p = fetchJSON('data/posts/' + date + '.json')
      .then((post) => {
        state.posts.set(date, post);
        state.pending.delete(date);
        return post;
      })
      .catch((err) => {
        state.pending.delete(date);
        throw err;
      });
    state.pending.set(date, p);
    return p;
  }

  async function loadAll() {
    await Promise.all(state.index.map((d) => loadPost(d.date).catch(() => null)));
  }

  function tokens() {
    return state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function matches(item) {
    const tk = tokens();
    if (!tk.length) return true;
    const hay = [item.title, item.summary, item.category]
      .concat(item.keywords || [])
      .concat((item.sources || []).map((s) => s.name))
      .join(' ')
      .toLowerCase();
    return tk.every((t) => hay.includes(t));
  }

  function itemCount(post) {
    return post && Array.isArray(post.items) ? post.items.length : 0;
  }

  async function itemsForView() {
    if (state.scope === 'all') {
      await loadAll();
      const rows = [];
      state.index.forEach((d) => {
        const post = state.posts.get(d.date);
        if (!post) return;
        (post.items || []).forEach((it) => rows.push({ item: it, date: d.date, label: d.label }));
      });
      return rows;
    }
    const post = await loadPost(state.date);
    return (post.items || []).map((it) => ({ item: it, date: state.date, label: post.label }));
  }

  /* ── URL ─────────────────────────────────────────────────── */
  function dateFromUrl() {
    const p = new URLSearchParams(location.search).get('date');
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const candidate = (p || h || '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : null;
  }

  function writeUrl() {
    const url = new URL(location.href);
    if (state.date) url.searchParams.set('date', state.date);
    else url.searchParams.delete('date');
    if (state.cat !== '전체') url.searchParams.set('cat', state.cat);
    else url.searchParams.delete('cat');
    url.hash = '';
    history.replaceState(null, '', url.toString());
  }

  /* ── rich text: numbers, keywords, search terms ──────────── */
  /* metric numbers only: percent · counts · money · time (years and dates are left plain) */
  const NUM_RE = /\d[\d,]*(?:\.\d+)?(?:\s*[~–—-]\s*\d[\d,]*(?:\.\d+)?)?(?:(?:\s*(?:억|만|천|조)\s*\d[\d,]*(?:\.\d+)?)*(?:\s*(?:억|만|천|조))?\s*(?:여\s*)?(?:%p|%|개월|명|개|건|종|가구|원|초|시간|배|위|곳|회))/g;

  function splitExplicit(text) {
    const parts = [];
    const re = /==([^=]+)==/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) parts.push({ t: text.slice(last, m.index), key: false });
      parts.push({ t: m[1], key: true });
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push({ t: text.slice(last), key: false });
    return parts.length ? parts : [{ t: text, key: false }];
  }

  function paintPlain(node, text, terms, keywords) {
    const t = String(text);
    if (!t) return;
    const n = t.length;
    const low = t.toLowerCase();
    const cls = new Array(n).fill('');
    const take = (s, e, c) => {
      for (let i = Math.max(0, s); i < e && i < n; i++) if (!cls[i]) cls[i] = c;
    };

    keywords.forEach((kw) => {
      const kl = kw.toLowerCase();
      if (!kl) return;
      let from = 0;
      let at;
      while ((at = low.indexOf(kl, from)) !== -1) {
        take(at, at + kl.length, 'hl-key');
        from = at + kl.length;
      }
    });

    terms.forEach((term) => {
      if (!term) return;
      let from = 0;
      let at;
      while ((at = low.indexOf(term, from)) !== -1) {
        take(at, at + term.length, 'hl-q');
        from = at + term.length;
      }
    });

    NUM_RE.lastIndex = 0;
    let m;
    while ((m = NUM_RE.exec(t))) {
      if (!m[0]) { NUM_RE.lastIndex++; continue; }
      take(m.index, m.index + m[0].length, 'hl-num');
    }

    let i = 0;
    while (i < n) {
      const c = cls[i];
      let j = i + 1;
      while (j < n && cls[j] === c) j++;
      const seg = t.slice(i, j);
      if (!c) node.append(document.createTextNode(seg));
      else node.append(el('span', c, seg));
      i = j;
    }
  }

  function paint(node, raw, terms, keywords) {
    splitExplicit(String(raw == null ? '' : raw)).forEach((part) => {
      if (!part.t) return;
      if (part.key) node.append(el('span', 'hl-key', part.t));
      else paintPlain(node, part.t, terms, keywords);
    });
  }

  /* ── render pieces ───────────────────────────────────────── */
  function renderStats() {
    $('#statDays').textContent = state.index.length;
    $('#statItems').textContent = state.index.reduce((n, d) => n + (Number(d.count) || 0), 0);
  }

  function renderDatePills() {
    const key = state.date + '|' + state.index.map((d) => d.date).join(',');
    if (key === pillsKey) return;
    pillsKey = key;
    const box = $('#datePills');
    box.textContent = '';
    state.index.forEach((d) => {
      const b = el('button', 'date-pill');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.date = d.date;
      b.setAttribute('aria-selected', d.date === state.date ? 'true' : 'false');
      const [, mm, dd] = d.date.split('-');
      b.append(document.createTextNode(mm + '.' + dd));
      const short = (d.label.match(/\((.)\)/) || [, ''])[1];
      if (short) b.append(document.createTextNode(' (' + short + ')'));
      b.append(el('span', 'n', String(d.count ?? '')));
      b.addEventListener('click', () => selectDate(d.date));
      box.append(b);
    });
    const active = box.querySelector('[aria-selected="true"]');
    if (active && active.scrollIntoView) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  function setDayHeader() {
    const entry = state.index.find((d) => d.date === state.date);
    const post = state.posts.get(state.date);
    $('#dayLabel').textContent = entry ? entry.label : state.date || '';

    const sub = $('#daySub');
    if (post) {
      const counts = {};
      (post.items || []).forEach((it) => {
        counts[it.category] = (counts[it.category] || 0) + 1;
      });
      const parts = CATS.filter((c) => c !== '전체' && counts[c])
        .map((c) => (CAT_SHORT[c] || c) + ' ' + counts[c]);
      sub.textContent = itemCount(post) + '건' + (parts.length ? ' · ' + parts.join(' · ') : '');
    } else {
      sub.textContent = '';
    }

    const notion = $('#notionLink');
    if (entry && entry.notionUrl) {
      notion.href = entry.notionUrl;
      notion.hidden = false;
    } else {
      notion.hidden = true;
    }

    const idx = state.index.findIndex((d) => d.date === state.date);
    $('#prevDay').disabled = idx < 0 || idx >= state.index.length - 1; // older
    $('#nextDay').disabled = idx <= 0; // newer
  }

  function makeBadge(category) {
    return el('span', 'badge', category);
  }

  function makeCard(row, i) {
    const it = row.item;
    const card = el('article', 'card post ' + (TONE[it.category] || 'tone-plain'));
    card.style.setProperty('--i', i);

    const terms = tokens();
    const keywords = (Array.isArray(it.keywords) ? it.keywords : [])
      .map((k) => String(k || '').trim())
      .filter((k) => k.length > 1);

    const top = el('div', 'post-top');
    top.append(makeBadge(it.category || '기타'));
    if (state.scope === 'all') {
      const [, mm, dd] = row.date.split('-');
      top.append(el('span', 'post-date', mm + '.' + dd));
    }
    top.append(el('span', 'post-no', String(it.id || i + 1).padStart(2, '0')));
    card.append(top);

    const h = el('h3', 'post-title');
    paint(h, it.title, terms, keywords);
    card.append(h);

    if (it.summary) {
      const p = el('p', 'post-summary');
      paint(p, it.summary, terms, keywords);
      card.append(p);
    }

    if (keywords.length) {
      const tags = el('div', 'tags');
      keywords.forEach((kw) => {
        const b = el('button', 'tag');
        b.type = 'button';
        b.setAttribute('aria-pressed', state.q.trim().toLowerCase() === kw.toLowerCase() ? 'true' : 'false');
        b.append(el('span', 'hash', '#'));
        b.append(el('span', 'tag-text', kw));
        b.title = '‘' + kw + '’ 키워드로 모아 보기';
        b.addEventListener('click', () => {
          const on = state.q.trim().toLowerCase() === kw.toLowerCase();
          applyQuery(on ? '' : kw);
        });
        tags.append(b);
      });
      card.append(tags);
    }

    const sources = (it.sources || []).filter((s) => s && s.url);
    if (sources.length) {
      const srcRow = el('div', 'sources');
      sources.forEach((s) => {
        const a = el('a', 'src');
        a.href = s.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const name = s.name || s.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
        a.append(el('span', 'src-go', '원문 보기'));
        a.append(el('span', 'src-sep', '·'));
        a.append(el('span', 'src-name', name));
        a.append(icon('ic-arrow-up-right'));
        a.setAttribute('aria-label', name + ' 원문 열기 (새 창)');
        srcRow.append(a);
      });
      card.append(srcRow);
    }
    return card;
  }

  function renderLoading() {
    const list = $('#list');
    list.textContent = '';
    for (let i = 0; i < 3; i++) list.append(el('div', 'skel'));
    $('#empty').hidden = true;
    $('#resultCount').textContent = '불러오는 중…';
    $('#resultHint').textContent = '';
  }

  /* ── main render ─────────────────────────────────────────── */
  async function render() {
    const token = ++renderToken;
    try {
      renderDatePills();
      setDayHeader();
      const rows = await itemsForView();
      if (token !== renderToken) return;
      setDayHeader();

      const filtered = rows.filter((r) => {
        if (state.cat !== '전체' && r.item.category !== state.cat) return false;
        return matches(r.item);
      });

      const list = $('#list');
      list.textContent = '';

      filtered.forEach((row, i) => {
        if (state.scope === 'all') {
          const prev = filtered[i - 1];
          if (!prev || prev.date !== row.date) {
            const head = el('div', 'group-head');
            head.append(document.createTextNode(row.label || row.date));
            const cnt = filtered.filter((r) => r.date === row.date).length;
            head.append(el('span', 'g-count', cnt + '건'));
            list.append(head);
          }
        }
        list.append(makeCard(row, i));
      });

      $('#empty').hidden = filtered.length > 0;
      if (!filtered.length) {
        const hasQuery = tokens().length > 0 || state.cat !== '전체';
        $('#empty').querySelector('.empty-title').textContent = hasQuery
          ? '조건에 맞는 클리핑이 없어요.'
          : '이 날짜의 클리핑이 아직 없어요.';
        $('#empty').querySelector('.empty-sub').textContent = hasQuery
          ? (state.scope === 'all' ? '키워드를 줄이거나 카테고리를 ‘전체’로 바꿔 보세요.' : '‘전체 기간’을 켜면 지난 날짜까지 함께 찾아요.')
          : '매일 아침 7시 30분에 새 클리핑이 올라옵니다.';
      }

      const total = rows.length;
      const shown = filtered.length;
      $('#resultCount').textContent = tokens().length || state.cat !== '전체'
        ? shown + '건 / 전체 ' + total + '건'
        : shown + '건';
      const scopeNote = state.scope === 'all' ? '전체 기간' : ($('#dayLabel').textContent || '');
      const raw = state.q.trim();
      $('#resultHint').textContent = raw
        ? scopeNote + '에서 ‘' + raw + '’ 검색'
        : '';

      document.title = (state.index.find((d) => d.date === state.date)?.label || '') + ' · 트렌드 뉴스클리핑';
    } catch (err) {
      if (token !== renderToken) return;
      const list = $('#list');
      list.textContent = '';
      $('#resultCount').textContent = '불러오지 못했어요';
      $('#resultHint').textContent = String(err.message || err);
      const box = el('div', 'card empty');
      box.append(el('p', 'empty-title', '데이터를 불러오지 못했어요.'));
      box.append(el('p', 'empty-sub', '잠시 뒤 새로고침해 주세요.'));
      list.append(box);
    }
  }

  function selectDate(date, opts) {
    if (!date || date === state.date) {
      render();
      return;
    }
    state.date = date;
    if (!(opts && opts.keepScope)) state.scope = 'day';
    syncScopeButton();
    writeUrl();
    renderLoading();
    render();
  }

  function syncScopeButton() {
    const b = $('#scopeToggle');
    b.setAttribute('aria-pressed', state.scope === 'all' ? 'true' : 'false');
    b.textContent = '전체 기간';
  }

  function applyQuery(q) {
    state.q = q;
    const input = $('#searchInput');
    if (input) input.value = q;
    const clear = $('#searchClear');
    if (clear) clear.hidden = !q;
    render();
  }

  /* ── categories ──────────────────────────────────────────── */
  function renderCategories() {
    const box = $('#catPills');
    box.textContent = '';
    CATS.forEach((c) => {
      const b = el('button', 'cat-pill ' + (TONE[c] || 'tone-plain'), c);
      b.type = 'button';
      b.dataset.cat = c;
      b.setAttribute('aria-pressed', c === state.cat ? 'true' : 'false');
      b.addEventListener('click', () => {
        state.cat = c;
        box.querySelectorAll('.cat-pill').forEach((x) => {
          x.setAttribute('aria-pressed', x.dataset.cat === c ? 'true' : 'false');
        });
        writeUrl();
        render();
      });
      box.append(b);
    });
  }

  /* ── events ──────────────────────────────────────────────── */
  function bind() {
    const input = $('#searchInput');
    let timer = null;
    const onType = () => {
      state.q = input.value;
      $('#searchClear').hidden = !input.value;
      clearTimeout(timer);
      timer = setTimeout(render, 130);
    };
    input.addEventListener('input', onType);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        input.value = '';
        onType();
        input.blur();
      }
    });
    $('#searchClear').addEventListener('click', () => {
      applyQuery('');
      input.focus();
    });

    $('#scopeToggle').addEventListener('click', () => {
      state.scope = state.scope === 'all' ? 'day' : 'all';
      syncScopeButton();
      if (state.scope === 'all') renderLoading();
      render();
    });

    $('#prevDay').addEventListener('click', () => {
      const i = state.index.findIndex((d) => d.date === state.date);
      if (i >= 0 && i < state.index.length - 1) selectDate(state.index[i + 1].date);
    });
    $('#nextDay').addEventListener('click', () => {
      const i = state.index.findIndex((d) => d.date === state.date);
      if (i > 0) selectDate(state.index[i - 1].date);
    });

    document.addEventListener('keydown', (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        input.focus();
        input.select();
      }
      if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const i = state.index.findIndex((d) => d.date === state.date);
        if (e.key === 'ArrowLeft' && i < state.index.length - 1) selectDate(state.index[i + 1].date);
        if (e.key === 'ArrowRight' && i > 0) selectDate(state.index[i - 1].date);
      }
    });

    window.addEventListener('hashchange', () => {
      const d = dateFromUrl();
      if (d && d !== state.date) selectDate(d);
    });
  }

  /* ── boot ────────────────────────────────────────────────── */
  async function boot() {
    renderLoading();
    try {
      const index = await fetchJSON('data/index.json');
      state.index = (Array.isArray(index) ? index : [])
        .filter((d) => d && d.date)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      if (!state.index.length) throw new Error('index.json is empty');

      renderStats();
      renderCategories();
      bind();
      syncScopeButton();

      const fromUrl = dateFromUrl();
      state.date = state.index.some((d) => d.date === fromUrl) ? fromUrl : state.index[0].date;

      const catFromUrl = new URLSearchParams(location.search).get('cat');
      if (catFromUrl && CATS.includes(catFromUrl)) {
        state.cat = catFromUrl;
        document.querySelectorAll('.cat-pill').forEach((x) => {
          x.setAttribute('aria-pressed', x.dataset.cat === catFromUrl ? 'true' : 'false');
        });
      }

      writeUrl();
      await render();
    } catch (err) {
      const list = $('#list');
      list.textContent = '';
      $('#resultCount').textContent = '불러오지 못했어요';
      $('#resultHint').textContent = String(err.message || err);
      const box = el('div', 'card empty');
      box.append(el('p', 'empty-title', '아카이브를 불러오지 못했어요.'));
      box.append(el('p', 'empty-sub', '잠시 뒤 새로고침해 주세요.'));
      list.append(box);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
