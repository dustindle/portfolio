/* Visitor tracking for internetdustin.com (Umami Cloud, cookie-free).
   Umami itself records page views, the referrer, and utm_* tags on its own.
   This file adds two things on top:
     1. Clicks: case studies, Book a Call, Email, LinkedIn, Are.na, the full case study,
        company links, menus, in-page section links, and the pool easter egg.
     2. Scroll depth: "Scroll 25%", "Scroll 50%", "Scroll 75%", and "Scroll 100%", once each per page view.
   Off the live domain nothing is sent; events are only logged to the console. */
(function () {
  var live = /(^|\.)internetdustin\.com$/.test(location.hostname);
  var queue = [];

  function send(name, data) {
    if (!live) { console.log('[analytics]', name, data || ''); document.dispatchEvent(new CustomEvent('analytics:event', { detail: { name: name, data: data } })); return; }
    if (window.umami && umami.track) umami.track(name, data); else queue.push([name, data]);
  }
  // Umami loads with defer; hand over anything tracked before it arrived.
  var flush = setInterval(function () {
    if (window.umami && umami.track) { clearInterval(flush); queue.forEach(function (q) { umami.track(q[0], q[1]); }); queue = []; }
  }, 500);
  setTimeout(function () { clearInterval(flush); }, 15000);

  var page = location.pathname.replace(/^\/|\.html$/g, '') || 'home';
  var projects = {
    'nike-ai-sales-tool': 'Nike Sales AI',
    'nike-product-alerts': 'Nike B2B Alerts',
    'vaxcare': 'Clinic Inventory',
    'autonomous-car': 'Self-Driving Car'
  };

  /* ---- Clicks ---- */
  window.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a, button');
    if (!el) return;
    var where = el.closest('.header, .nav-sheet, .dropdown, .drop-links') ? 'menu' : 'page';
    var href = el.getAttribute('href') || '';
    var name = null, data = { from: page, where: where };

    if (el.tagName === 'BUTTON') {
      if (el.id === 'nav-toggle') name = 'Open menu';
      else if (el.id === 'cs-toggle') name = 'Open projects';
      else if (el.classList.contains('pool-link')) name = 'Pool easter egg';
      else return;                                   // theme buttons and other UI chrome
      if (el.getAttribute('aria-expanded') === 'true') return;   // only count opening, not closing
    } else {
      var slug = href.replace(/^\.?\//, '').replace(/\.html.*$/, '');
      if (projects[slug]) { name = 'Open case study'; data.project = projects[slug]; }
      else if (/^mailto:/.test(href)) name = 'Email';
      else if (/calendar\.app\.google/.test(href)) name = 'Book a call';
      else if (/linkedin\.com\/in\//.test(href)) name = 'LinkedIn';
      else if (/are\.na/.test(href)) name = 'Are.na';
      else if (/figma\.com\/proto/.test(href)) name = 'Open full case study';
      else if (href.charAt(0) === '#') { name = 'Jump to section'; data.section = href.slice(1); }
      else if (href === './' || href === '/' || /index\.html$/.test(href)) name = 'Home';
      else if (/^https?:/.test(href)) { name = 'Outbound link'; data.url = el.hostname.replace(/^www\./, ''); }
      else return;
    }
    send(name, data);
  }, true);

  /* ---- Scroll depth ---- */
  var marks = [25, 50, 75, 100], hit = {};
  var ticking = false;
  function check() {
    ticking = false;
    var doc = document.documentElement;
    var max = doc.scrollHeight - innerHeight;
    if (max < 200) return;                           // page barely scrolls; nothing to measure
    var pct = Math.min(100, Math.round(scrollY / max * 100));
    marks.forEach(function (m) {
      if (pct >= (m === 100 ? 98 : m) && !hit[m]) { hit[m] = true; send('Scroll ' + m + '%', { page: page }); }
    });
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
})();
