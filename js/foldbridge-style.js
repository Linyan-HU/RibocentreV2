/* Presentation enhancements only; database records and viewer logic stay in place. */
(() => {
  const normalizePath = path => path.replace(/\/$/, '') || '/';
  const current = normalizePath(location.pathname);
  document.querySelectorAll('.rc-route-nav a').forEach(link => {
    const target = normalizePath(new URL(link.href).pathname);
    if (target === current || (target.endsWith('/ribozyme') && current.includes('/docs/'))) {
      link.setAttribute('aria-current', 'page');
    }
  });
  const wrapTables = () => {
    document.querySelectorAll('.rc-main .dataTables_wrapper table.dataTable').forEach(table => {
      if (table.closest('.rc-dt-table-wrap, .msp-plugin, .gsc-control-cse')) return;
      table.classList.add('rc-dt-wrapped');
      const inner = document.createElement('div');
      inner.className = 'rc-dt-table-wrap';
      inner.tabIndex = 0;
      inner.setAttribute('role', 'region');
      inner.setAttribute('aria-label', 'Scrollable data table');
      table.before(inner);
      inner.append(table);
    });
    document.querySelectorAll('.rc-main table.table-style1, .rc-main table.dataTable, .rc-main #ribozyme table, .rc-main .post-content > table, .rc-main .post-content > div > table').forEach(table => {
      if (table.closest('.rc-table-scroll, .rc-dt-table-wrap, .dataTables_wrapper, .msp-plugin, .gsc-control-cse')) return;
      const wrap = document.createElement('div');
      wrap.className = 'rc-table-scroll';
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-label', 'Scrollable data table');
      table.before(wrap);
      wrap.append(table);
    });
  };
  wrapTables();
  if (window.jQuery) window.jQuery(document).on('init.dt', wrapTables);
  const rcMain = document.querySelector('.rc-main');
  if (rcMain && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      if (rcMain.querySelector('.dataTables_wrapper table.dataTable:not(.rc-dt-wrapped)')) {
        wrapTables();
      }
    }).observe(rcMain, { childList: true, subtree: true });
  }

  // Static figure tables can stack; interactive scientific viewers keep their
  // coordinate systems and the existing horizontal scrolling container.
  document.querySelectorAll('.post-content table').forEach(table => {
    if (!table.querySelector('img') || table.matches('.table-style1, .dataTable') ||
        table.querySelector('th, script, iframe, canvas, svg, form, input, button, .viewerSection, .main-container, [id]')) return;
    table.classList.add('rc-figure-table');
    table.closest('.rc-table-scroll')?.classList.add('rc-figure-scroll');
  });

  // Preserve authored desktop figure sizes while letting both dimensions shrink
  // proportionally. Fixed height + max-width alone stretches figures on phones.
  document.querySelectorAll('.rc-main img').forEach(img => {
    if (img.closest('.carousel, #newsid, .msp-plugin, [class*="zoom-area"]') ||
        img.classList.contains('rc-team-photo')) return;
    const authoredWidth = img.style.width || img.getAttribute('width') || '';
    const authoredHeight = img.style.height || img.getAttribute('height') || '';
    if (authoredWidth.includes('%') || (!authoredWidth && !authoredHeight)) return;
    const fit = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const width = parseFloat(authoredWidth) ||
        (parseFloat(authoredHeight) * img.naturalWidth / img.naturalHeight) || img.naturalWidth;
      img.style.setProperty('--rc-image-max-width', `${width}px`);
      img.classList.add('rc-responsive-image');
    };
    if (img.complete) fit();
    else img.addEventListener('load', fit, { once: true });
  });

  document.querySelectorAll('.rc-main p').forEach(paragraph => {
    if (!paragraph.textContent.trim() && paragraph.children.length &&
        [...paragraph.children].every(child => child.tagName === 'BR')) {
      paragraph.classList.add('rc-empty-spacer');
    }
  });

  // Promote legacy section jump lists (#click-into-different-sections + ul, or anchor-only .button-container)
  // into a collapsible sticky left sidebar TOC that never overlaps page content.
  const contentRow = document.querySelector('.rc-main .rc-content-row');
  let sourceHeading = null;
  let sourceList = null;

  if (contentRow) {
    const legacyHeading = contentRow.querySelector('#click-into-different-sections');
    if (legacyHeading && legacyHeading.nextElementSibling && legacyHeading.nextElementSibling.tagName === 'UL') {
      const listAnchors = legacyHeading.nextElementSibling.querySelectorAll('a[href^="#"]');
      if (listAnchors.length >= 2) {
        sourceHeading = legacyHeading;
        sourceList = legacyHeading.nextElementSibling;
      }
    }
    if (!sourceList) {
      const btnBox = Array.from(contentRow.querySelectorAll('.button-container')).find(box => {
        const anchors = box.querySelectorAll('a[href^="#"]');
        return anchors.length >= 2 && !box.querySelector('button');
      });
      if (btnBox) {
        sourceList = btnBox;
        const prev = btnBox.previousElementSibling;
        if (prev && /click (the buttons|into different)/i.test(prev.textContent)) {
          sourceHeading = prev;
        }
      }
    }
  }

  if (contentRow && contentRow.dataset.tocMounted !== 'true' && sourceList) {
    contentRow.dataset.tocMounted = 'true';
    const anchors = [...sourceList.querySelectorAll('a[href^="#"]')];
    const toc = document.createElement('aside');
    toc.className = 'rc-doc-toc';
    toc.setAttribute('aria-label', 'On this page');

    const head = document.createElement('div');
    head.className = 'rc-toc-head';

    const title = document.createElement('p');
    title.className = 'rc-toc-title';
    title.textContent = 'On this page';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'rc-toc-toggle';

    const iconCollapse = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><path d="M5.5 2.5v11"/><path d="M11 6l-2 2 2 2"/></svg>';
    const iconExpand = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><path d="M5.5 2.5v11"/><path d="M9 6l2 2-2 2"/></svg>';

    const setCollapsed = collapsed => {
      contentRow.dataset.toc = collapsed ? 'collapsed' : 'open';
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
      toggleBtn.setAttribute('aria-label', collapsed ? 'Expand section directory' : 'Collapse section directory');
      toggleBtn.title = collapsed ? 'Expand directory' : 'Collapse directory';
      toggleBtn.innerHTML = collapsed ? iconExpand : iconCollapse;
    };

    toggleBtn.addEventListener('click', () => {
      const next = contentRow.dataset.toc !== 'collapsed';
      setCollapsed(next);
      try { sessionStorage.setItem('rc-toc-collapsed', String(next)); } catch {}
    });

    head.append(title, toggleBtn);

    const nav = document.createElement('nav');
    nav.className = 'rc-toc-list';

    const items = anchors.map(orig => {
      const href = orig.getAttribute('href');
      const rawId = decodeURIComponent(href.slice(1));
      const target = document.getElementById(rawId) ||
        document.querySelector('[name="' + CSS.escape(rawId) + '"]');
      if (target) target.classList.add('rc-toc-target');

      const link = document.createElement('a');
      link.className = 'rc-toc-link';
      link.href = href;
      link.textContent = orig.textContent
        .trim()
        .replace(/&/g, ' & ')
        .replace(/\s+/g, ' ');

      link.addEventListener('click', event => {
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', href);
        setActive(link);
        link.blur();
      });

      nav.append(link);
      return { link, target };
    });

    const topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'rc-toc-top';
    topBtn.textContent = '↑ Back to top';
    topBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    toc.append(head, nav, topBtn);

    sourceList.hidden = true;
    if (sourceHeading) sourceHeading.hidden = true;

    contentRow.classList.add('rc-has-toc');
    contentRow.prepend(toc);

    let savedCollapsed = null;
    try { savedCollapsed = sessionStorage.getItem('rc-toc-collapsed'); } catch {}
    setCollapsed(savedCollapsed !== null ? savedCollapsed === 'true' : window.innerWidth <= 1080);

    const setActive = activeLink => {
      items.forEach(({ link }) => {
        if (link === activeLink) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };

    const validItems = items.filter(it => it.target);
    let ticking = false;
    const updateActive = () => {
      ticking = false;
      if (!validItems.length) return;
      const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (nearBottom) {
        setActive(validItems[validItems.length - 1].link);
        return;
      }
      let current = validItems[0];
      for (const item of validItems) {
        if (item.target.getBoundingClientRect().top <= 120) {
          current = item;
        }
      }
      setActive(current.link);
    };

    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateActive);
      }
    }, { passive: true });
    updateActive();
  }
})();

(() => {
  const menu = document.querySelector('.rc-menu-trigger');
  if (menu) {
    const header = menu.closest('.rc-header');
    menu.hidden = false;
    header.dataset.menu = 'closed';
    menu.addEventListener('click', () => {
      const open = header.dataset.menu !== 'open';
      header.dataset.menu = open ? 'open' : 'closed';
      menu.setAttribute('aria-expanded', String(open));
    });
  }

  const gallery = document.querySelector('.rc-specimens');
  if (gallery) {
    const plates = [...gallery.querySelectorAll('.rc-plate')];
    const controls = gallery.querySelector('.rc-plate-controls');
    let active = 0;
    const show = () => {
      plates.forEach((plate, index) => { plate.hidden = index !== active; });
      const counter = gallery.querySelector('.rc-plate-counter');
      counter.textContent = (active + 1) + ' / ' + plates.length;
      const nameEl = plates[active].querySelector('.rc-family-link');
      const name = nameEl ? nameEl.textContent : (plates[active].querySelector('img')?.alt || '');
      if (name) {
        const accessibleName = document.createElement('span');
        accessibleName.className = 'sr-only';
        accessibleName.textContent = ', ' + name;
        counter.append(accessibleName);
      }
    };
    if (plates.length) {
      show();
      controls.hidden = plates.length < 2;
      controls.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => {
          active = (active + Number(button.dataset.step) + plates.length) % plates.length;
          show();
        });
      });
    }
  }

  const tools = document.querySelector('.rc-catalog-tools');
  if (tools) {
    const table = document.querySelector('.rc-family-table');
    const query = tools.querySelector('input');
    const size = tools.querySelector('select');
    const count = tools.querySelector('output');
    const filter = () => {
      const term = query.value.trim().toLowerCase();
      let matches = 0;
      for (const group of table.tBodies) {
        let visibleRows = 0;
        for (const row of [...group.rows].slice(1)) {
          const searchable = [row.cells[0], row.cells[3], row.cells[4]].map(cell => cell.textContent.toLowerCase());
          row.hidden = (size.value && group.dataset.size !== size.value) || !searchable.some(text => text.includes(term));
          if (!row.hidden) visibleRows++;
        }
        group.hidden = visibleRows === 0;
        matches += visibleRows;
      }
      count.textContent = matches === 0 ? 'No matching families. Try another name, accession or size.' : matches + (matches === 1 ? ' family' : ' families');
    };
    tools.hidden = false;
    query.addEventListener('input', filter);
    size.addEventListener('change', filter);
    filter();
  }
})();
