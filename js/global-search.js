/* Unified Global Search across Ribocentre, Ribocentre-switch, Ribocentre-aptamer, and FoldBridge */
(() => {
  const EXAMPLES = ['FMN', 'GlmS', '4OJI', 'TPP', 'Spinach', 'SHAPE', 'Adenine', 'ATP', 'Thrombin', 'Twister', 'RF00059', '5GAG'];
  const DB_ORDER = ['ribozyme', 'riboswitch', 'aptamer', 'foldbridge'];
  const LOCAL_PORT_GROUPS = [
    { riboswitch: '4001', ribozyme: '4002', aptamer: '4003', foldbridge: '4004' },
    { riboswitch: '4001', ribozyme: '4002', aptamer: '4003', foldbridge: '5173' },
    { foldbridge: '4100', ribozyme: '4101', riboswitch: '4102', aptamer: '4103' }
  ];

  const indexCache = Object.create(null);

  const loadIndex = indexUrl => {
    if (!indexUrl) return Promise.resolve(null);
    if (indexCache[indexUrl] && indexCache[indexUrl].data) {
      return Promise.resolve(indexCache[indexUrl].data);
    }
    if (!indexCache[indexUrl] || !indexCache[indexUrl].promise) {
      const slot = { data: null, promise: null };
      slot.promise = fetch(indexUrl, { credentials: 'same-origin' })
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(data => {
          const dbMap = Object.create(null);
          (data.databases || []).forEach(db => { dbMap[db.id] = db; });
          const records = (data.records || []).map(rec => {
            const titleL = (rec.title || '').toLowerCase();
            const ligandL = (rec.ligand || '').toLowerCase();
            const catL = (rec.category || '').toLowerCase();
            const summaryL = (rec.summary || '').toLowerCase();
            const aliasesL = (rec.aliases || []).map(s => s.toLowerCase());
            const rfamL = (rec.rfam || []).map(s => s.toLowerCase());
            const pdbL = (rec.pdb || []).map(s => s.toLowerCase());
            const extraL = (rec.extra || []).map(s => s.toLowerCase());
            const yearL = (rec.year || '').toLowerCase();
            const blob = [
              titleL, ligandL, catL, summaryL, yearL,
              aliasesL.join(' '), rfamL.join(' '), pdbL.join(' '), extraL.join(' ')
            ].join(' ');
            return Object.assign({}, rec, {
              _titleL: titleL,
              _ligandL: ligandL,
              _catL: catL,
              _summaryL: summaryL,
              _aliasesL: aliasesL,
              _rfamL: rfamL,
              _pdbL: pdbL,
              _extraL: extraL,
              _yearL: yearL,
              _blob: blob
            });
          });
          slot.data = { dbMap, databases: data.databases || [], records };
          return slot.data;
        })
        .catch(() => {
          slot.promise = null;
          return null;
        });
      indexCache[indexUrl] = slot;
    }
    return indexCache[indexUrl].promise;
  };

  const escapeHtml = str => String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const escapeRegex = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const highlightText = (text, terms) => {
    const safe = escapeHtml(text || '');
    if (!terms.length || !safe) return safe;
    const pattern = terms
      .filter(t => t.length >= 2 || terms.length === 1)
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join('|');
    if (!pattern) return safe;
    return safe.replace(new RegExp(`(${pattern})`, 'gi'), '<mark>$1</mark>');
  };

  const searchRecords = (index, rawQuery) => {
    const query = rawQuery.trim();
    const qLower = query.toLowerCase();
    const terms = qLower.split(/\s+/).filter(Boolean);
    const grouped = { ribozyme: [], riboswitch: [], aptamer: [], foldbridge: [] };
    if (!terms.length || !index) {
      return { query, terms, grouped, total: 0, matchedDbCount: 0 };
    }

    for (const rec of index.records) {
      if (!terms.every(term => rec._blob.includes(term))) continue;

      let score = rec.kind === 'entry' ? 60 : 0;
      let matchTag = '';
      let matchedPdb = '';

      if (rec._titleL === qLower) {
        score += 1000;
      } else if (rec._titleL.startsWith(qLower)) {
        score += 520;
      } else if (rec._titleL.includes(qLower)) {
        score += 320;
      } else if (terms.every(t => rec._titleL.includes(t))) {
        score += 240;
      }

      const exactPdb = (rec.pdb || []).find(p => terms.includes(p.toLowerCase()));
      const partialPdb = !exactPdb && (rec.pdb || []).find(p => terms.some(t => t.length >= 3 && p.toLowerCase().includes(t)));
      if (exactPdb) {
        score += 480;
        matchTag = 'PDB: ' + exactPdb;
        matchedPdb = exactPdb;
      } else if (partialPdb && !rec._titleL.includes(qLower)) {
        score += 180;
        matchTag = 'PDB: ' + partialPdb;
        matchedPdb = partialPdb;
      }

      const exactRfam = (rec.rfam || []).find(r => terms.includes(r.toLowerCase()));
      const partialRfam = !exactRfam && (rec.rfam || []).find(r => terms.some(t => t.length >= 3 && r.toLowerCase().includes(t)));
      if (exactRfam) {
        score += 460;
        if (!matchTag) matchTag = 'Rfam: ' + exactRfam;
      } else if (partialRfam && !rec._titleL.includes(qLower)) {
        score += 180;
        if (!matchTag) matchTag = 'Rfam: ' + partialRfam;
      }

      if (rec._ligandL) {
        if (rec._ligandL === qLower) {
          score += 380;
        } else if (rec._ligandL.includes(qLower) || terms.every(t => rec._ligandL.includes(t))) {
          score += 220;
        }
        if (!matchTag && !rec._titleL.includes(qLower) && terms.some(t => rec._ligandL.includes(t))) {
          matchTag = 'Ligand: ' + rec.ligand;
        }
      }

      const matchedAlias = (rec.aliases || []).find(a => {
        const al = a.toLowerCase();
        return al === qLower || al.includes(qLower) || terms.every(t => al.includes(t));
      });
      if (matchedAlias) {
        score += matchedAlias.toLowerCase() === qLower ? 340 : 170;
        if (!matchTag && !rec._titleL.includes(qLower)) {
          matchTag = 'Alias: ' + (matchedAlias.length > 36 ? matchedAlias.slice(0, 35) + '…' : matchedAlias);
        }
      }

      if (rec._catL.includes(qLower)) score += 90;
      if (rec._yearL && terms.includes(rec._yearL)) score += 70;
      if (rec._summaryL.includes(qLower)) score += 50;

      if (grouped[rec.db]) {
        grouped[rec.db].push({ rec, score, matchTag, matchedPdb });
      }
    }

    let total = 0;
    let matchedDbCount = 0;
    for (const dbId of DB_ORDER) {
      grouped[dbId].sort((a, b) => b.score - a.score || (a.rec.title || '').localeCompare(b.rec.title || ''));
      const count = grouped[dbId].length;
      total += count;
      if (count > 0) matchedDbCount++;
    }

    return { query, terms, grouped, total, matchedDbCount };
  };

  const buildMetaLine = (rec, skipLigand) => {
    const parts = [];
    if (rec.category && rec.category !== 'Section') parts.push(rec.category);
    if (rec.ligand && !skipLigand) parts.push('Ligand: ' + rec.ligand);
    if (rec.rfam && rec.rfam.length) parts.push(rec.rfam.slice(0, 2).join(', ') + (rec.rfam.length > 2 ? '…' : ''));
    if (rec.pdb && rec.pdb.length) parts.push(rec.pdb.length + ' PDB (' + rec.pdb.slice(0, 3).join(', ') + (rec.pdb.length > 3 ? '…' : '') + ')');
    if (rec.year) parts.push(rec.year);
    if (!parts.length && rec.summary) parts.push(rec.summary);
    return parts.join(' · ');
  };

  const makeUrlResolvers = (currentDb, globalPageUrl) => {
    const deriveCurrentBase = () => {
      if (globalPageUrl && globalPageUrl.startsWith('#')) return '';
      try {
        const u = new URL(globalPageUrl || '/global-search/', window.location.href);
        return u.pathname.replace(/\/global-search\/?$/, '').replace(/\/$/, '');
      } catch {
        return '';
      }
    };
    const CURRENT_BASE = deriveCurrentBase();

    const resolveDbBase = (dbId, dbMeta) => {
      if (dbId === currentDb) return CURRENT_BASE;
      const host = window.location.hostname;
      const port = window.location.port;
      if (host.endsWith('.github.io')) {
        return (dbMeta && dbMeta.ghBase) || '';
      }
      if (host === '127.0.0.1' || host === 'localhost') {
        const group = LOCAL_PORT_GROUPS.find(g => Object.values(g).includes(port));
        if (group && group[dbId]) {
          return `${window.location.protocol}//${host}:${group[dbId]}`;
        }
      }
      return (dbMeta && dbMeta.prodBase) || '';
    };

    const resolveRecordUrl = (rec, dbMap, matchedPdb) => {
      const dbMeta = dbMap[rec.db];
      const base = resolveDbBase(rec.db, dbMeta).replace(/\/$/, '');
      let path = (rec.path || '/').startsWith('/') ? rec.path : '/' + rec.path;
      // When an exact PDB ID matches a multi-PDB FoldBridge molecule group, jump straight to that PDB case.
      if (rec.db === 'foldbridge' && matchedPdb && path.startsWith('/#entry-case?pdb=')) {
        path = '/#entry-case?pdb=' + encodeURIComponent(matchedPdb);
      }
      if (rec.db === currentDb && path.startsWith('/#')) {
        return path.slice(1);
      }
      return base + path;
    };

    const resolveDbSearchUrl = (dbId, dbMap, query) => {
      const dbMeta = dbMap[dbId];
      const base = resolveDbBase(dbId, dbMeta).replace(/\/$/, '');
      const sp = (dbMeta && dbMeta.searchPath) || '/';
      if (dbId === currentDb && sp.startsWith('/#')) {
        return `${sp.slice(1)}?q=${encodeURIComponent(query)}`;
      }
      return `${base}${sp}?q=${encodeURIComponent(query)}`;
    };

    const buildGlobalPageHref = raw => {
      const sep = globalPageUrl.includes('?') ? '&' : '?';
      return `${globalPageUrl}${sep}q=${encodeURIComponent(raw)}`;
    };

    return { resolveRecordUrl, resolveDbSearchUrl, buildGlobalPageHref };
  };

  function mountGlobalSearch(root = document) {
    const headerForm = root.querySelector('form[data-global-search="true"]');
    const pageRoot = root.querySelector('[data-global-search-page="true"]');
    if (!headerForm && !pageRoot) return;

    const configEl = headerForm || pageRoot;
    const CURRENT_DB = configEl.dataset.currentDb || 'ribozyme';
    const INDEX_URL = configEl.dataset.indexUrl || '';
    const GLOBAL_PAGE_URL = configEl.dataset.globalPage || (headerForm && headerForm.getAttribute('action')) || '/global-search/';
    const { resolveRecordUrl, resolveDbSearchUrl, buildGlobalPageHref } = makeUrlResolvers(CURRENT_DB, GLOBAL_PAGE_URL);

    /* ================================================================
       1. Top Header Global Search Dropdown
       ================================================================ */
    if (headerForm && headerForm.dataset.gsMounted !== 'true') {
      headerForm.dataset.gsMounted = 'true';
      const input = headerForm.querySelector('input[type="search"]');
      const toolsWrap = headerForm.closest('.rc-search-tools, .bundle-home-meta') || headerForm.parentElement;

      if (input && toolsWrap) {
        const existingPanel = toolsWrap.querySelector('.rc-gs-panel');
        if (existingPanel) existingPanel.remove();

        const panel = document.createElement('div');
        panel.className = 'rc-gs-panel';
        panel.id = 'rc-global-search-panel';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', 'Global search results across four databases');
        panel.hidden = true;
        toolsWrap.append(panel);

        input.setAttribute('autocomplete', 'off');
        input.setAttribute('aria-controls', panel.id);
        input.setAttribute('aria-expanded', 'false');

        let activeFilterDb = null;
        let activeIndex = -1;
        let currentQuery = '';

        const setOpen = open => {
          panel.hidden = !open;
          input.setAttribute('aria-expanded', String(open));
          if (!open) activeIndex = -1;
        };

        const renderEmptyHint = () => {
          panel.innerHTML = `
            <div class="rc-gs-hint">
              <strong>Global search across 4 RNA databases</strong><br>
              Instantly check whether a ribozyme, riboswitch, aptamer, probing method, ligand, Rfam ID, or PDB ID exists in <b>Ribocentre</b>, <b>Ribocentre-switch</b>, <b>Ribocentre-aptamer</b>, or <b>FoldBridge</b> and jump directly to it.
              <div class="rc-gs-chips">
                ${EXAMPLES.slice(0, 7).map(ex => `<button type="button" class="rc-gs-chip" data-gs-example="${escapeHtml(ex)}">${escapeHtml(ex)}</button>`).join('')}
              </div>
            </div>`;
          setOpen(true);
        };

        const renderDropdown = () => {
          const raw = input.value.trim();
          if (!raw) {
            activeFilterDb = null;
            renderEmptyHint();
            return;
          }
          if (raw !== currentQuery) {
            currentQuery = raw;
            activeFilterDb = null;
          }
          const cachedIndex = indexCache[INDEX_URL] && indexCache[INDEX_URL].data;
          if (!cachedIndex) {
            panel.innerHTML = '<div class="rc-gs-empty">Loading global search index across 4 databases…</div>';
            setOpen(true);
            loadIndex(INDEX_URL).then(idx => {
              if (idx && input.value.trim()) renderDropdown();
              else if (!idx) {
                panel.innerHTML = '<div class="rc-gs-empty">Could not load search index. Press Enter to open full search.</div>';
              }
            });
            return;
          }

          const res = searchRecords(cachedIndex, raw);
          const { dbMap } = cachedIndex;

          if (activeFilterDb && res.grouped[activeFilterDb].length === 0) {
            activeFilterDb = null;
          }

          const summaryHtml = DB_ORDER.map(dbId => {
            const meta = dbMap[dbId] || { name: dbId };
            const count = res.grouped[dbId].length;
            const isSelected = activeFilterDb === dbId;
            const cls = ['rc-gs-db-pill', count === 0 ? 'is-empty' : '', isSelected ? 'is-selected' : ''].filter(Boolean).join(' ');
            return `
              <button type="button" class="${cls}" data-gs-db="${dbId}" data-gs-filter="${dbId}" ${count === 0 ? 'disabled' : ''} aria-pressed="${isSelected}" title="${escapeHtml(meta.name)}: ${count} ${count === 1 ? 'match' : 'matches'}">
                <span class="rc-gs-db-pill-label"><span class="rc-gs-dot"></span>${escapeHtml(meta.name)}</span>
                <span class="rc-gs-count">${count}</span>
              </button>`;
          }).join('');

          let bodyHtml = '';
          if (res.total === 0) {
            bodyHtml = `
              <div class="rc-gs-empty">
                No matching records for <strong>“${escapeHtml(raw)}”</strong> across Ribocentre, Ribocentre-switch, Ribocentre-aptamer, or FoldBridge.
                <div class="rc-gs-chips">
                  ${EXAMPLES.slice(0, 6).map(ex => `<button type="button" class="rc-gs-chip" data-gs-example="${escapeHtml(ex)}">${escapeHtml(ex)}</button>`).join('')}
                </div>
              </div>`;
          } else {
            const dbsToShow = activeFilterDb ? [activeFilterDb] : DB_ORDER.filter(id => res.grouped[id].length > 0);
            const perDbLimit = activeFilterDb ? 12 : 3;

            bodyHtml = dbsToShow.map(dbId => {
              const meta = dbMap[dbId] || { name: dbId };
              const hits = res.grouped[dbId];
              const slice = hits.slice(0, perDbLimit);
              const isHere = dbId === CURRENT_DB;
              const rowsHtml = slice.map(({ rec, matchTag, matchedPdb }) => {
                const href = resolveRecordUrl(rec, dbMap, matchedPdb);
                const metaLine = buildMetaLine(rec, matchTag.startsWith('Ligand: '));
                return `
                  <a class="rc-gs-item" href="${escapeHtml(href)}" data-gs-db="${dbId}">
                    <span class="rc-gs-item-main">
                      <span class="rc-gs-item-title-row">
                        <span class="rc-gs-item-title">${highlightText(rec.title, res.terms)}</span>
                        ${matchTag ? `<span class="rc-gs-match-tag">${highlightText(matchTag, res.terms)}</span>` : ''}
                      </span>
                      <span class="rc-gs-item-meta">${highlightText(metaLine, res.terms)}</span>
                    </span>
                    <span class="rc-gs-jump" aria-hidden="true">${isHere ? '→' : '↗'}</span>
                  </a>`;
              }).join('');

              const extraNote = hits.length > perDbLimit
                ? `<span style="font-weight:500;opacity:.85;">Showing ${perDbLimit} of ${hits.length}</span>`
                : `<span>${hits.length} ${hits.length === 1 ? 'hit' : 'hits'}</span>`;

              return `
                <section class="rc-gs-group" data-gs-db="${dbId}">
                  <div class="rc-gs-group-head">
                    <span class="rc-gs-group-title">
                      <span class="rc-gs-dot"></span>
                      ${escapeHtml(meta.name)}
                      ${isHere ? '<span class="rc-gs-here-tag">Current site</span>' : ''}
                    </span>
                    ${extraNote}
                  </div>
                  ${rowsHtml}
                </section>`;
            }).join('');
          }

          const fullUrl = buildGlobalPageHref(raw);
          const footerLabel = res.total > 0
            ? `View all ${res.total} ${res.total === 1 ? 'result' : 'results'} across ${res.matchedDbCount}/4 databases →`
            : `Open global search page →`;

          panel.innerHTML = `
            <div class="rc-gs-summary" role="group" aria-label="Matches by database">${summaryHtml}</div>
            <div class="rc-gs-body">${bodyHtml}</div>
            <div class="rc-gs-footer">
              <a class="rc-gs-footer-link" href="${escapeHtml(fullUrl)}">${footerLabel}</a>
              <span class="rc-gs-kbd-hint">↑↓ · Enter · Esc</span>
            </div>`;

          activeIndex = -1;
          setOpen(true);
        };

        const updateActiveItem = delta => {
          const items = [...panel.querySelectorAll('.rc-gs-item')];
          if (!items.length) return;
          activeIndex = (activeIndex + delta + items.length) % items.length;
          items.forEach((el, idx) => {
            el.classList.toggle('is-active', idx === activeIndex);
          });
          items[activeIndex].scrollIntoView({ block: 'nearest' });
        };

        headerForm.addEventListener('submit', event => {
          const raw = input.value.trim();
          if (!raw) {
            event.preventDefault();
            input.focus();
            renderDropdown();
            return;
          }
          if (GLOBAL_PAGE_URL.startsWith('#')) {
            event.preventDefault();
            setOpen(false);
            window.location.hash = buildGlobalPageHref(raw);
          }
        });

        input.addEventListener('focus', () => {
          loadIndex(INDEX_URL);
          renderDropdown();
        });

        input.addEventListener('input', () => {
          renderDropdown();
        });

        input.addEventListener('keydown', event => {
          if (panel.hidden) return;
          if (event.key === 'Escape') {
            setOpen(false);
            input.blur();
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            updateActiveItem(1);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            updateActiveItem(-1);
          } else if (event.key === 'Enter' && activeIndex >= 0) {
            const active = panel.querySelectorAll('.rc-gs-item')[activeIndex];
            if (active) {
              event.preventDefault();
              setOpen(false);
              const href = active.getAttribute('href') || active.href;
              if (href.startsWith('#')) window.location.hash = href;
              else window.location.href = active.href;
            }
          }
        });

        panel.addEventListener('click', event => {
          const filterBtn = event.target.closest('[data-gs-filter]');
          if (filterBtn && !filterBtn.disabled) {
            const targetDb = filterBtn.dataset.gsFilter;
            activeFilterDb = activeFilterDb === targetDb ? null : targetDb;
            renderDropdown();
            input.focus();
            return;
          }
          const chip = event.target.closest('[data-gs-example]');
          if (chip) {
            input.value = chip.dataset.gsExample || '';
            input.focus();
            renderDropdown();
            return;
          }
          const link = event.target.closest('a[href]');
          if (link) {
            setOpen(false);
          }
        });

        const onDocClick = event => {
          if (!document.body.contains(toolsWrap)) {
            document.removeEventListener('click', onDocClick);
            return;
          }
          if (!toolsWrap.contains(event.target)) {
            setOpen(false);
          }
        };
        document.addEventListener('click', onDocClick);
      }
    }

    /* ================================================================
       2. Full Global Search Page (/global-search/ or #global-search)
       ================================================================ */
    if (pageRoot && pageRoot.dataset.gsPageMounted !== 'true') {
      pageRoot.dataset.gsPageMounted = 'true';
      const pageForm = pageRoot.querySelector('.rc-gs-page-form');
      const pageInput = pageRoot.querySelector('#rc-global-query');
      const statusEl = pageRoot.querySelector('#rc-gs-status');
      const cardsEl = pageRoot.querySelector('#rc-gs-cards');
      const sectionsEl = pageRoot.querySelector('#rc-gs-sections');

      const readParams = () => {
        if (GLOBAL_PAGE_URL.startsWith('#')) {
          const qs = (window.location.hash.split('?')[1] || '');
          return new URLSearchParams(qs);
        }
        return new URLSearchParams(window.location.search);
      };

      const initialParams = readParams();
      let selectedDb = initialParams.get('db') || '';
      if (!DB_ORDER.includes(selectedDb)) selectedDb = '';

      const initialQ = initialParams.get('q') || '';
      if (pageInput) pageInput.value = initialQ;

      const syncUrl = q => {
        try {
          if (GLOBAL_PAGE_URL.startsWith('#')) {
            const params = new URLSearchParams();
            if (q) params.set('q', q);
            if (selectedDb) params.set('db', selectedDb);
            const qs = params.toString();
            const nextHash = GLOBAL_PAGE_URL.split('?')[0] + (qs ? '?' + qs : '');
            history.replaceState(null, '', nextHash);
          } else {
            const url = new URL(window.location.href);
            if (q) url.searchParams.set('q', q);
            else url.searchParams.delete('q');
            if (selectedDb) url.searchParams.set('db', selectedDb);
            else url.searchParams.delete('db');
            history.replaceState(null, '', url.toString());
          }
        } catch {}
      };

      const renderPage = () => {
        const cachedIndex = indexCache[INDEX_URL] && indexCache[INDEX_URL].data;
        if (!cachedIndex) {
          if (statusEl) statusEl.textContent = 'Loading global search index across all 4 databases…';
          return;
        }

        const raw = (pageInput ? pageInput.value : '').trim();
        const res = searchRecords(cachedIndex, raw);
        const { dbMap } = cachedIndex;

        if (selectedDb && raw && res.grouped[selectedDb].length === 0) {
          selectedDb = '';
        }
        syncUrl(raw);

        if (cardsEl) {
          cardsEl.innerHTML = DB_ORDER.map(dbId => {
            const meta = dbMap[dbId] || { name: dbId, subtitle: '' };
            const count = raw ? res.grouped[dbId].length : cachedIndex.records.filter(r => r.db === dbId && r.kind === 'entry').length;
            const isHere = dbId === CURRENT_DB;
            const isSelected = selectedDb === dbId;
            const isEmpty = Boolean(raw) && count === 0;
            const presenceText = !raw
              ? `${count} entries`
              : (count > 0 ? `Found · ${count}` : 'Not found · 0');
            const cls = ['rc-gs-card', isSelected ? 'is-selected' : '', isEmpty ? 'is-empty' : ''].filter(Boolean).join(' ');
            return `
              <button type="button" class="${cls}" data-gs-db="${dbId}" data-gs-page-filter="${dbId}" aria-pressed="${isSelected}">
                <span class="rc-gs-card-top">
                  <span class="rc-gs-card-name">
                    <span class="rc-gs-dot"></span>
                    ${escapeHtml(meta.name)}
                  </span>
                  <span class="rc-gs-card-presence">${presenceText}</span>
                </span>
                <span class="rc-gs-card-desc">${escapeHtml(meta.subtitle || '')}${isHere ? ' · Current site' : ''}</span>
              </button>`;
          }).join('');
        }

        if (!raw) {
          if (statusEl) {
            statusEl.textContent = 'Enter any ribozyme, riboswitch, aptamer, probing method, ligand/target, PDB ID, or Rfam accession to check its presence across all 4 databases.';
          }
          if (sectionsEl) sectionsEl.innerHTML = '';
          return;
        }

        if (res.total === 0) {
          if (statusEl) {
            statusEl.textContent = `No matching records for “${raw}” in Ribocentre, Ribocentre-switch, Ribocentre-aptamer, or FoldBridge.`;
          }
          if (sectionsEl) {
            sectionsEl.innerHTML = `
              <div class="rc-gs-section">
                <div class="rc-gs-empty">
                  Try another keyword, ligand name, probing method (e.g. <code>SHAPE</code>, <code>DMS</code>), Rfam ID (e.g. <code>RF00059</code>), or 4-character PDB ID (e.g. <code>4OJI</code>, <code>1FMN</code>, <code>5GAG</code>).
                </div>
              </div>`;
          }
          return;
        }

        if (statusEl) {
          const dbNames = DB_ORDER.filter(id => res.grouped[id].length > 0).map(id => `${dbMap[id].name} (${res.grouped[id].length})`);
          statusEl.innerHTML = `Found <strong>${res.total}</strong> ${res.total === 1 ? 'result' : 'results'} for “${escapeHtml(raw)}” across <strong>${res.matchedDbCount}/4</strong> databases: ${dbNames.map(escapeHtml).join(' · ')}` +
            (selectedDb ? ` &nbsp;<button type="button" class="rc-gs-filter-reset" data-gs-reset-filter="true">Show all 4 databases</button>` : '');
        }

        const dbsToRender = selectedDb
          ? [selectedDb]
          : DB_ORDER.filter(id => res.grouped[id].length > 0);

        if (sectionsEl) {
          sectionsEl.innerHTML = dbsToRender.map(dbId => {
            const meta = dbMap[dbId] || { name: dbId };
            const hits = res.grouped[dbId];
            const isHere = dbId === CURRENT_DB;
            const dbSearchUrl = resolveDbSearchUrl(dbId, dbMap, raw);
            const displayLimit = selectedDb ? 100 : 25;
            const shownHits = hits.slice(0, displayLimit);

            const itemsHtml = shownHits.map(({ rec, matchTag, matchedPdb }) => {
              const href = resolveRecordUrl(rec, dbMap, matchedPdb);
              const metaLine = buildMetaLine(rec, matchTag.startsWith('Ligand: '));
              return `
                <li>
                  <a class="rc-gs-row" href="${escapeHtml(href)}">
                    <span class="rc-gs-row-body">
                      <span class="rc-gs-row-title">
                        <span>${highlightText(rec.title, res.terms)}</span>
                        ${rec.category ? `<span class="rc-gs-badge">${escapeHtml(rec.category)}</span>` : ''}
                        ${matchTag ? `<span class="rc-gs-match-tag">${highlightText(matchTag, res.terms)}</span>` : ''}
                      </span>
                      ${metaLine ? `<span class="rc-gs-row-meta">${highlightText(metaLine, res.terms)}</span>` : ''}
                      ${rec.summary ? `<p class="rc-gs-row-summary">${highlightText(rec.summary, res.terms)}</p>` : ''}
                    </span>
                    <span class="rc-gs-row-cta">${isHere ? 'Open →' : `Go to ${escapeHtml(meta.name)} ↗`}</span>
                  </a>
                </li>`;
            }).join('');

            const moreHtml = hits.length > displayLimit
              ? `<li><div class="rc-gs-empty">Showing top ${displayLimit} of ${hits.length} matches in ${escapeHtml(meta.name)}. <a href="${escapeHtml(dbSearchUrl)}">Search all in ${escapeHtml(meta.name)} ${isHere ? '→' : '↗'}</a></div></li>`
              : '';

            return `
              <section class="rc-gs-section" data-gs-db="${dbId}">
                <div class="rc-gs-section-head">
                  <div class="rc-gs-section-title" role="heading" aria-level="2">
                    <span class="rc-gs-dot"></span>
                    <span>${escapeHtml(meta.name)} (${hits.length})</span>
                    ${isHere ? '<span class="rc-gs-here-tag">Current site</span>' : ''}
                  </div>
                  <a class="rc-gs-section-link" href="${escapeHtml(dbSearchUrl)}">Search inside ${escapeHtml(meta.name)} ${isHere ? '→' : '↗'}</a>
                </div>
                <ul class="rc-gs-list">${itemsHtml}${moreHtml}</ul>
              </section>`;
          }).join('');
        }
      };

      if (pageForm) {
        pageForm.addEventListener('submit', event => {
          event.preventDefault();
          renderPage();
        });
      }
      if (pageInput) {
        pageInput.addEventListener('input', () => renderPage());
      }
      pageRoot.addEventListener('click', event => {
        const chip = event.target.closest('[data-gs-example]');
        if (chip && pageInput) {
          pageInput.value = chip.dataset.gsExample || '';
          selectedDb = '';
          renderPage();
          pageInput.focus();
          return;
        }
        const card = event.target.closest('[data-gs-page-filter]');
        if (card) {
          const dbId = card.dataset.gsPageFilter;
          const raw = (pageInput ? pageInput.value : '').trim();
          const cachedIndex = indexCache[INDEX_URL] && indexCache[INDEX_URL].data;
          if (!raw) {
            if (cachedIndex) {
              const dest = resolveRecordUrl({ db: dbId, path: '/' }, cachedIndex.dbMap);
              window.location.href = dest;
            }
            return;
          }
          selectedDb = selectedDb === dbId ? '' : dbId;
          renderPage();
          return;
        }
        const reset = event.target.closest('[data-gs-reset-filter]');
        if (reset) {
          selectedDb = '';
          renderPage();
        }
      });

      loadIndex(INDEX_URL).then(() => renderPage());
    }
  }

  window.rcInitGlobalSearch = mountGlobalSearch;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountGlobalSearch(document));
  } else {
    mountGlobalSearch(document);
  }
})();
