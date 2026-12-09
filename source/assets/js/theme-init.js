(() => {
  try {
    const forced = new URLSearchParams(window.location.search).get('theme');
    const stored = forced === 'light' || forced === 'dark'
      ? forced
      : localStorage.getItem('paperline-theme');
    if (forced === 'light' || forced === 'dark') {
      localStorage.setItem('paperline-theme', forced);
    }
    const theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#171512' : '#f6f2ea';
  } catch {
    // CSS prefers-color-scheme remains the fallback.
  }
  document.documentElement.classList.add('js');
})();
