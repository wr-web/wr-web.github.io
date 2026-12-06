(function () {
  var root = document.documentElement;
  var button = document.getElementById('theme-toggle');

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (button) button.textContent = theme === 'dark' ? '☀' : '◐';
    try { localStorage.setItem('theme', theme); } catch (e) {}
  }

  if (button) {
    button.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  applyTheme(root.getAttribute('data-theme') || 'light');

  // Add a copy button to every fenced code block.
  document.querySelectorAll('.post-body pre').forEach(function (pre) {
    var wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.textContent = '复制';
    btn.addEventListener('click', function () {
      var text = pre.innerText;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = '已复制';
          setTimeout(function () { btn.textContent = '复制'; }, 1400);
        });
      }
    });
    wrap.appendChild(btn);
  });
})();
