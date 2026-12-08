(() => {
  const key = 'ribocentre-theme';
  const root = document.documentElement;

  const SHADOW_STYLE_ATTR = 'data-rc-dark-shadow';
  const SHADOW_DARK_CSS = `
    .rna, .rna body { color: #ffffff !important; background: transparent !important; color-scheme: dark; }
    .rna .text-muted, .rna small, .rna #examples ul { color: #ffffff !important; }
    .rna a, .rna a.custom-link { color: #79c0ff !important; }
    .rna a:hover, .rna a.custom-link:hover { color: #a5d6ff !important; }
    .rna textarea.form-control, .rna input.form-control, .rna select.form-control {
      background: #0d1117 !important;
      border: 1px solid rgba(255, 255, 255, 0.18) !important;
      color: #ffffff !important;
      color-scheme: dark;
    }
    .rna textarea.form-control::placeholder, .rna input.form-control::placeholder {
      color: #ffffff !important;
      opacity: 1 !important;
    }
    .rna textarea.form-control:focus, .rna input.form-control:focus, .rna select.form-control:focus {
      border-color: #79c0ff !important;
      box-shadow: 0 0 0 2px rgba(121, 192, 255, 0.25) !important;
      outline: none !important;
    }
    .rna .btn-primary {
      background: #79c0ff !important;
      border-color: #79c0ff !important;
      color: #0d1117 !important;
      font-weight: 600;
    }
    .rna .btn-primary:hover:not(:disabled) {
      background: #a5d6ff !important;
      border-color: #a5d6ff !important;
      color: #0d1117 !important;
    }
    .rna .btn-primary:disabled {
      opacity: 0.55 !important;
    }
    .rna .btn-secondary {
      background: transparent !important;
      border: 1px solid rgba(255, 255, 255, 0.18) !important;
      color: #ffffff !important;
    }
    .rna .btn-secondary:hover:not(:disabled) {
      background: #1c2330 !important;
      border-color: #79c0ff !important;
      color: #a5d6ff !important;
    }
    .rna .custom-file-upload {
      background: #1c2330 !important;
      border: 1px solid rgba(255, 255, 255, 0.18) !important;
      color: #ffffff !important;
      border-radius: 6px;
    }
    .rna .custom-file-upload:hover {
      border-color: #79c0ff !important;
      color: #a5d6ff !important;
    }
    .rna .card, .rna .list-group-item, .rna .table, .rna .alert {
      background: #161b22 !important;
      color: #ffffff !important;
      border-color: rgba(255, 255, 255, 0.10) !important;
    }
    .rna .table th, .rna .card-header {
      background: #1c2330 !important;
      color: #ffffff !important;
      border-color: rgba(255, 255, 255, 0.14) !important;
    }
    .rna .table td {
      border-color: rgba(255, 255, 255, 0.10) !important;
    }
    .rna .badge, .rna .page-link {
      background: #1c2330 !important;
      color: #ffffff !important;
      border-color: rgba(255, 255, 255, 0.18) !important;
    }
    .rna .page-item.active .page-link {
      background: #79c0ff !important;
      border-color: #79c0ff !important;
      color: #0d1117 !important;
    }
    .rna pre, .rna code {
      background: #1c2330 !important;
      color: #ffffff !important;
    }
  `;

  function syncSequenceWidget() {
    const host = document.querySelector('rnacentral-sequence-search');
    if (!host || !host.shadowRoot) return false;
    const sr = host.shadowRoot;
    const isDark = root.dataset.theme === 'dark';
    let styleEl = sr.querySelector('style[' + SHADOW_STYLE_ATTR + ']');
    if (isDark) {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.setAttribute(SHADOW_STYLE_ATTR, '');
        styleEl.textContent = SHADOW_DARK_CSS;
        sr.appendChild(styleEl);
      }
    } else if (styleEl) {
      styleEl.remove();
    }
    return true;
  }

  function watchSequenceWidget() {
    if (syncSequenceWidget()) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (syncSequenceWidget() || tries > 60) clearInterval(timer);
    }, 250);
  }

  function apply(theme) {
    root.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    syncSequenceWidget();
  }

  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }
  apply(saved);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchSequenceWidget, { once: true });
  } else {
    watchSequenceWidget();
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('.rc-theme-toggle')) return;
    apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
    try { localStorage.setItem(key, root.dataset.theme); } catch { /* Keep the in-page selection. */ }
  });
})();
