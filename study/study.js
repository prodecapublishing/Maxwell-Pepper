(() => {
  const form = document.getElementById('track-filters');
  if (!form) return;
  const search = document.getElementById('track-search');
  const select = document.getElementById('track-category');
  const empty = document.getElementById('track-empty');
  const count = document.getElementById('track-count');
  const clean = s => s.toLowerCase().normalize('NFKD').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const rows = Array.from(document.querySelectorAll('[data-track]'), el => ({
    el, words: clean(el.dataset.search), group: el.dataset.group,
  }));
  function apply() {
    const exact = clean(search.value);
    const terms = exact.split(' ').filter(Boolean);
    let visible = 0;
    for (const row of rows) {
      const match = (!select.value || row.group === select.value) &&
        (terms.every(term => row.words.includes(term)) || row.words.replaceAll(' ', '').includes(exact.replaceAll(' ', '')));
      row.el.hidden = !match;
      if (match) visible++;
    }
    count.textContent = visible + (visible === 1 ? ' study track' : ' study tracks');
    empty.hidden = visible !== 0;
  }
  search.addEventListener('input', apply);
  select.addEventListener('change', apply);
  document.getElementById('track-clear').addEventListener('click', () => {
    search.value = ''; select.value = ''; apply(); search.focus();
  });
  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    const row = /^[a-z0-9-]+$/.test(id) && document.getElementById(id);
    if (row && row.hidden) { search.value = ''; select.value = ''; apply(); row.scrollIntoView(); }
  });
  const q = new URLSearchParams(location.search).get('q');
  if (q) search.value = q.slice(0, 140);
  form.hidden = false;
  apply();
})();
