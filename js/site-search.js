(() => {
  const input = document.querySelector('#site-query');
  const list = document.querySelector('.rc-search-results');
  const status = document.querySelector('#search-status');
  if (!input || !list || !status) return;

  const query = new URLSearchParams(location.search).get('q') || '';
  input.value = query;

  function filter() {
    const text = input.value.trim();
    const terms = text.toLowerCase().split(/\s+/).filter(Boolean);
    let total = 0;
    for (const item of list.children) {
      const value = (item.dataset.terms || '').toLowerCase();
      item.hidden = !terms.length || !terms.every(term => value.includes(term));
      if (!item.hidden) total++;
    }
    list.hidden = !total;
    if (!text) {
      status.textContent = 'Enter a ribozyme name, PDB ID (e.g. 4OJI), Rfam accession (e.g. RF00008), discovery year, or topic.';
    } else if (total) {
      status.textContent = total + (total === 1 ? ' matching result' : ' matching results') + ' for “' + text + '”.';
    } else {
      status.textContent = 'No matching ribozymes, PDB IDs, Rfam entries, or sections found for “' + text + '”.';
    }
  }

  input.addEventListener('input', filter);
  filter();
})();
