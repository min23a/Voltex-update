/**
 * VOLTEX — live-search.js
 * VtxLiveSearch — custom element for predictive search.
 * Original implementation. No Dawn code. No console.log.
 */

(function () {
  'use strict';

  if (!window.customElements) return;

  /* ── Constants ── */
  var DEBOUNCE_MS  = 280;
  var MIN_CHARS    = 2;
  var RESULTS_ATTR = 'data-vtx-search-results';

  /* ── Utility: debounce ── */
  function debounce(fn, wait) {
    var t;
    return function () {
      var ctx = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  }

  /* ── Utility: escape HTML ── */
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ── VtxLiveSearch ── */
  var VtxLiveSearch = (function (_HTMLElement) {
    function VtxLiveSearch() {
      return _HTMLElement.call(this);
    }

    VtxLiveSearch.prototype = Object.create(_HTMLElement.prototype);
    VtxLiveSearch.prototype.constructor = VtxLiveSearch;

    VtxLiveSearch.prototype.connectedCallback = function () {
      this._input    = this.querySelector('[data-vtx-search-input]');
      this._results  = this.querySelector('[' + RESULTS_ATTR + ']');
      this._clearBtn = this.querySelector('[data-vtx-search-clear]');
      this._status   = this.querySelector('[data-vtx-search-status]');
      this._abortCtrl= null;
      this._query    = '';

      if (!this._input || !this._results) return;

      this._onInput = debounce(this._handleInput.bind(this), DEBOUNCE_MS);
      this._onKey   = this._handleKey.bind(this);
      this._onFocus = this._handleFocus.bind(this);
      this._onBlur  = this._handleBlur.bind(this);

      this._input.addEventListener('input',   this._onInput);
      this._input.addEventListener('keydown', this._onKey);
      this._input.addEventListener('focus',   this._onFocus);
      this._input.addEventListener('blur',    this._onBlur);

      if (this._clearBtn) {
        this._clearBtn.addEventListener('click', this._clearSearch.bind(this));
      }

      /* Announce for screen readers */
      this._results.setAttribute('aria-live', 'polite');
      this._results.setAttribute('role', 'listbox');
    };

    VtxLiveSearch.prototype.disconnectedCallback = function () {
      if (!this._input) return;
      this._input.removeEventListener('input',   this._onInput);
      this._input.removeEventListener('keydown', this._onKey);
      this._input.removeEventListener('focus',   this._onFocus);
      this._input.removeEventListener('blur',    this._onBlur);
      this._abort();
    };

    VtxLiveSearch.prototype._handleFocus = function () {
      this.setAttribute('data-vtx-open', '');
      if (this._input.value.length >= MIN_CHARS) {
        this._results.removeAttribute('hidden');
      }
    };

    VtxLiveSearch.prototype._handleBlur = function () {
      var self = this;
      /* Delay so clicks on results register first */
      setTimeout(function () {
        self.removeAttribute('data-vtx-open');
        self._results.setAttribute('hidden', '');
      }, 200);
    };

    VtxLiveSearch.prototype._handleInput = function () {
      var q = this._input.value.trim();
      if (this._clearBtn) this._clearBtn.hidden = q.length === 0;

      if (q === this._query) return;
      this._query = q;

      if (q.length < MIN_CHARS) {
        this._clearResults();
        return;
      }

      this._fetch(q);
    };

    VtxLiveSearch.prototype._handleKey = function (e) {
      var items = Array.from(this._results.querySelectorAll('[data-vtx-result-item]'));
      if (!items.length) return;

      var current = this._results.querySelector('[data-vtx-result-item][aria-selected="true"]');
      var idx = items.indexOf(current);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        var next = items[idx + 1] || items[0];
        this._setSelected(items, next);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        var prev = items[idx - 1] || items[items.length - 1];
        this._setSelected(items, prev);
      } else if (e.key === 'Enter' && current) {
        e.preventDefault();
        var link = current.querySelector('a');
        if (link) link.click();
      } else if (e.key === 'Escape') {
        this._clearResults();
        this._input.blur();
      }
    };

    VtxLiveSearch.prototype._setSelected = function (items, target) {
      items.forEach(function (el) { el.setAttribute('aria-selected', 'false'); });
      if (target) {
        target.setAttribute('aria-selected', 'true');
        target.scrollIntoView({ block: 'nearest' });
      }
    };

    VtxLiveSearch.prototype._abort = function () {
      if (this._abortCtrl) {
        try { this._abortCtrl.abort(); } catch (e) {}
      }
    };

    VtxLiveSearch.prototype._fetch = function (q) {
      var self  = this;
      var types = this.dataset.types || 'product,article,page';
      var limit = parseInt(this.dataset.limit, 10) || 8;
      var url   = '/search/suggest.json?q=' + encodeURIComponent(q)
                + '&resources[type]=' + types
                + '&resources[limit]=' + limit
                + '&resources[options][fields]=title,product_type,variants.title,vendor,body';

      this._setLoading(true);
      this._abort();

      if (window.AbortController) {
        this._abortCtrl = new AbortController();
      }

      var fetchOpts = { headers: { 'Accept': 'application/json' } };
      if (this._abortCtrl) fetchOpts.signal = this._abortCtrl.signal;

      fetch(url, fetchOpts)
        .then(function (res) {
          if (!res.ok) throw new Error('Search failed');
          return res.json();
        })
        .then(function (data) {
          self._setLoading(false);
          self._renderResults(data.resources && data.resources.results, q);
        })
        .catch(function (err) {
          if (err && err.name === 'AbortError') return;
          self._setLoading(false);
          self._clearResults();
        });
    };

    VtxLiveSearch.prototype._setLoading = function (state) {
      this.toggleAttribute('data-vtx-loading', state);
      if (this._status) this._status.textContent = state ? 'Loading...' : '';
    };

    VtxLiveSearch.prototype._clearResults = function () {
      this._results.innerHTML = '';
      this._results.setAttribute('hidden', '');
    };

    VtxLiveSearch.prototype._clearSearch = function () {
      this._input.value = '';
      this._query = '';
      this._clearResults();
      if (this._clearBtn) this._clearBtn.hidden = true;
      this._input.focus();
    };

    VtxLiveSearch.prototype._renderResults = function (results, q) {
      var self     = this;
      var products = (results && results.products) || [];
      var articles = (results && results.articles) || [];
      var pages    = (results && results.pages)    || [];

      if (!products.length && !articles.length && !pages.length) {
        this._results.innerHTML = '<p class="vtx-search-no-results">'
          + 'No results for &ldquo;' + escHtml(q) + '&rdquo;</p>';
        this._results.removeAttribute('hidden');
        return;
      }

      var html = '';

      /* Products */
      if (products.length) {
        html += '<div class="vtx-search-group">';
        html += '<p class="vtx-search-group__label">' + escHtml(window.VtxTheme && window.VtxTheme.t && window.VtxTheme.t.products || 'Products') + '</p>';
        html += '<ul class="vtx-search-group__list" role="presentation">';
        products.forEach(function (p) {
          var img = p.image
            ? '<img src="' + escHtml(p.image) + '" alt="" width="48" height="48" loading="lazy">'
            : '<div class="vtx-search-result__img-placeholder"></div>';
          var price = p.price_min
            ? '<span class="vtx-search-result__price">' + escHtml(self._formatMoney(p.price_min)) + '</span>'
            : '';
          html += '<li class="vtx-search-result" role="option" aria-selected="false" data-vtx-result-item>';
          html += '<a href="/products/' + escHtml(p.handle) + '" class="vtx-search-result__link">';
          html += '<span class="vtx-search-result__img">' + img + '</span>';
          html += '<span class="vtx-search-result__body">';
          html += '<span class="vtx-search-result__title">' + escHtml(p.title) + '</span>';
          if (p.vendor) html += '<span class="vtx-search-result__vendor">' + escHtml(p.vendor) + '</span>';
          html += price;
          html += '</span></a></li>';
        });
        html += '</ul></div>';
      }

      /* Articles */
      if (articles.length) {
        html += '<div class="vtx-search-group">';
        html += '<p class="vtx-search-group__label">Articles</p>';
        html += '<ul class="vtx-search-group__list" role="presentation">';
        articles.forEach(function (a) {
          html += '<li class="vtx-search-result vtx-search-result--article" role="option" aria-selected="false" data-vtx-result-item>';
          html += '<a href="' + escHtml(a.url) + '" class="vtx-search-result__link">';
          html += '<span class="vtx-search-result__title">' + escHtml(a.title) + '</span>';
          html += '</a></li>';
        });
        html += '</ul></div>';
      }

      /* Pages */
      if (pages.length) {
        html += '<div class="vtx-search-group">';
        html += '<p class="vtx-search-group__label">Pages</p>';
        html += '<ul class="vtx-search-group__list" role="presentation">';
        pages.forEach(function (pg) {
          html += '<li class="vtx-search-result vtx-search-result--page" role="option" aria-selected="false" data-vtx-result-item>';
          html += '<a href="' + escHtml(pg.url) + '" class="vtx-search-result__link">';
          html += '<span class="vtx-search-result__title">' + escHtml(pg.title) + '</span>';
          html += '</a></li>';
        });
        html += '</ul></div>';
      }

      /* View all */
      html += '<div class="vtx-search-view-all">';
      html += '<a href="/search?q=' + encodeURIComponent(q) + '" class="vtx-search-view-all__link">';
      html += 'View all results for &ldquo;' + escHtml(q) + '&rdquo;';
      html += '</a></div>';

      this._results.innerHTML = html;
      this._results.removeAttribute('hidden');

      /* Announce count */
      var total = products.length + articles.length + pages.length;
      if (window.VtxA11y) {
        window.VtxA11y.announce(total + ' results found for ' + q);
      }
    };

    VtxLiveSearch.prototype._formatMoney = function (cents) {
      return window.VtxDom ? window.VtxDom.formatMoney(cents) : '$' + (cents / 100).toFixed(2);
    };

    return VtxLiveSearch;
  })(HTMLElement);

  customElements.define('vtx-live-search', VtxLiveSearch);

  /* ── Styles injected once ── */
  if (!document.getElementById('vtx-live-search-styles')) {
    var style = document.createElement('style');
    style.id  = 'vtx-live-search-styles';
    style.textContent = [
      'vtx-live-search { display: block; position: relative; }',
      '[' + RESULTS_ATTR + '] { position: absolute; top: calc(100% + 0.4rem); left: 0; right: 0; z-index: 400; background: var(--vtx-bg-elevated); border: 1px solid var(--vtx-border-default); border-radius: 1rem; overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,0.5); max-height: 60vh; overflow-y: auto; }',
      '.vtx-search-group { padding: 0.8rem; }',
      '.vtx-search-group + .vtx-search-group { border-top: 1px solid var(--vtx-border-subtle); }',
      '.vtx-search-group__label { font-size: 1.1rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--vtx-neon-primary); padding: 0.4rem 0.8rem 0.8rem; }',
      '.vtx-search-group__list { display: flex; flex-direction: column; gap: 0.2rem; list-style: none; margin: 0; padding: 0; }',
      '.vtx-search-result { border-radius: 0.6rem; }',
      '.vtx-search-result[aria-selected="true"] { background: rgba(0,255,136,0.07); }',
      '.vtx-search-result__link { display: flex; align-items: center; gap: 1rem; padding: 0.8rem; text-decoration: none; border-radius: 0.6rem; transition: background 0.12s; }',
      '.vtx-search-result__link:hover { background: rgba(0,255,136,0.06); }',
      '.vtx-search-result__img { width: 4.8rem; height: 4.8rem; flex-shrink: 0; border-radius: 0.5rem; overflow: hidden; background: var(--vtx-bg-base); border: 1px solid var(--vtx-border-subtle); }',
      '.vtx-search-result__img img { width: 100%; height: 100%; object-fit: cover; }',
      '.vtx-search-result__img-placeholder { width: 100%; height: 100%; background: var(--vtx-bg-elevated); }',
      '.vtx-search-result__body { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }',
      '.vtx-search-result__title { font-size: 1.4rem; font-weight: 600; color: var(--vtx-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.vtx-search-result__vendor { font-size: 1.2rem; color: var(--vtx-text-muted); }',
      '.vtx-search-result__price { font-size: 1.3rem; font-weight: 700; color: var(--vtx-neon-primary); }',
      '.vtx-search-result--article .vtx-search-result__link,',
      '.vtx-search-result--page .vtx-search-result__link { padding: 0.8rem; }',
      '.vtx-search-no-results { padding: 1.6rem; font-size: 1.4rem; color: var(--vtx-text-muted); text-align: center; }',
      '.vtx-search-view-all { border-top: 1px solid var(--vtx-border-subtle); }',
      '.vtx-search-view-all__link { display: block; padding: 1.2rem 1.6rem; font-size: 1.3rem; font-weight: 600; color: var(--vtx-neon-secondary); text-align: center; text-decoration: none; transition: background 0.12s; }',
      '.vtx-search-view-all__link:hover { background: rgba(0,212,255,0.06); }'
    ].join('\n');
    document.head.appendChild(style);
  }

})();
