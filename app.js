/* 매일 트렌드 뉴스클리핑 — data-driven static app
   Reads data/index.json + data/posts/YYYY-MM-DD.json. No build step. */
'use strict';

(function () {
  const CATS = ['전체', '마케팅·AI·플랫폼', 'AI·에듀테크·교육', '사회/이슈 트렌드'];
  const CAT_CLASS = {
    '마케팅·AI·플랫폼': 'cat-marketing',
    'AI·에듀테크·교육': 'cat-edu',
    '사회/이슈 트렌드': 'cat-social',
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

  /* ── data ────────────────────────────────────────────────── */
  async function fetchJSON(path) {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(path + ' → HTTP ' + res.status);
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
      const n = el('span', 'n', String(d.count ?? ''));
      b.append(n);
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
    const cls = CAT_CLASS[category] || 'cat-plain';
    return el('span', 'badge ' + cls, category);
  }

  function appendHighlighted(node, text, tk) {
    const src = String(text == null ? '' : text);
    if (!tk.length) {
      node.append(document.createTextNode(src));
      return;
    }
    const low = src.toLowerCase();
    const marks = [];
    tk.forEach((t) => {
      let i = 0;
      while (t && (i = low.indexOf(t, i)) !== -1) {
        marks.push([i, i + t.length]);
        i += t.length;
      }
    });
    if (!marks.length) {
      node.append(document.createTextNode(src));
      return;
    }
    marks.sort((a, b) => a[0] - b[0]);
    const merged = [];
    marks.forEach((m) => {
      const last = merged[merged.length - 1];
      if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
      else merged.push([m[0], m[1]]);
    });
    let cursor = 0;
    merged.forEach(([s, e]) => {
      if (s > cursor) node.append(document.createTextNode(src.slice(cursor, s)));
      const mk = document.createElement('mark');
      mk.textContent = src.slice(s, e);
      node.append(mk);
      cursor = e;
    });
    if (cursor < src.length) node.append(document.createTextNode(src.slice(cursor)));
  }

  function makeCard(row, i) {
    const it = row.item;
    const card = el('article', 'card post');
    card.style.setProperty('--i', i);

    const top = el('div', 'post-top');
    top.append(makeBadge(it.category || '기타'));
    if (state.scope === 'all') {
      const [, mm, dd] = row.date.split('-');
      top.append(el('span', 'post-date', mm + '.' + dd));
    }
    top.append(el('span', 'post-no', String(it.id || i + 1).padStart(2, '0')));
    card.append(top);

    const h = el('h3', 'post-title');
    appendHighlighted(h, it.title, tokens());
    card.append(h);

    if (it.summary) {
      const p = el('p', 'post-summary');
      appendHighlighted(p, it.summary, tokens());
      card.append(p);
    }

    const sources = (it.sources || []).filter((s) => s && s.url);
    if (sources.length) {
      const row2 = el('div', 'sources');
      sources.forEach((s) => {
        const a = el('a', 'src');
        a.href = s.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.append(el('span', 'src-name', s.name || s.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]));
        a.append(el('span', 'arrow', '↗'));
        a.setAttribute('aria-label', (s.name || '원문') + ' 원문 열기 (새 창)');
        row2.append(a);
      });
      card.append(row2);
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
      $('#resultHint').textContent = tokens().length ? scopeNote + '에서 검색' : '';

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
    b.textContent = state.scope === 'all' ? '전체 기간 ✓' : '전체 기간';
  }

  /* ── categories ──────────────────────────────────────────── */
  function renderCategories() {
    const box = $('#catPills');
    box.textContent = '';
    CATS.forEach((c) => {
      const b = el('button', 'cat-pill', c);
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
      input.value = '';
      onType();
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
