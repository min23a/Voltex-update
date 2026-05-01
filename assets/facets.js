/**
 * VOLTEX — facets.js
 * VtxFacets — filter & sort for collection and search pages.
 * Uses fetch + Shopify section rendering API for live filter updates.
 * Original. No Dawn code. No console.log.
 */

(function () {
  'use strict';

  if (!window.customElements) return;

  function debounce(fn, wait) {
    var t;
    return function () {
      var ctx = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  }

  /* ================================================================
     VtxFacets — wraps the filter form
     ================================================================ */
  var VtxFacets = (function (_HTMLElement) {
    function VtxFacets() {
      return _HTMLElement.call(this);
    }

    VtxFacets.prototype = Object.create(_HTMLElement.prototype);
    VtxFacets.prototype.constructor = VtxFacets;

    VtxFacets.prototype.connectedCallback = function () {
      this._form     = this.querySelector('[data-vtx-facets-form]');
      this._sections = (this.dataset.sections || '').split(',').filter(Boolean);

      if (!this._form) return;

      this._onChange = debounce(this._handleChange.bind(this), 300);
      this._form.addEventListener('change', this._onChange);

      /* Sort select — immediate */
      var sortSel = this.querySelector('[data-vtx-sort-by]');
      if (sortSel) {
        sortSel.addEventListener('change', this._handleChange.bind(this));
      }

      /* Price range inputs */
      var priceMin = this.querySelector('[data-vtx-price-min]');
      var priceMax = this.querySelector('[data-vtx-price-max]');
      if (priceMin) priceMin.addEventListener('change', this._onChange);
      if (priceMax) priceMax.addEventListener('change', this._onChange);
    };

    VtxFacets.prototype.disconnectedCallback = function () {
      if (this._form) this._form.removeEventListener('change', this._onChange);
    };

    VtxFacets.prototype._handleChange = function () {
      var formData = new FormData(this._form);
      var params   = new URLSearchParams();

      formData.forEach(function (val, key) {
        if (val !== '') params.append(key, val);
      });

      /* Remove empty filter values */
      var filtered = new URLSearchParams();
      params.forEach(function (val, key) {
        if (val) filtered.append(key, val);
      });

      var url = window.location.pathname + '?' + filtered.toString();
      this._fetchResults(url);
    };

    VtxFacets.prototype._fetchResults = function (url) {
      var self     = this;
      var sections = this._sections;
      var fetchUrl = url + (url.indexOf('?') > -1 ? '&' : '?') + 'sections=' + sections.join(',');

      this._setLoading(true);

      fetch(fetchUrl, { headers: { 'Accept': 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('Filter request failed');
          return res.json();
        })
        .then(function (data) {
          self._setLoading(false);
          sections.forEach(function (sectionId) {
            if (!data[sectionId]) return;
            var tmp = document.createElement('div');
            tmp.innerHTML = data[sectionId];

            /* Replace product grid */
            var newGrid = tmp.querySelector('[data-vtx-product-grid]');
            var curGrid = document.querySelector('[data-vtx-product-grid]');
            if (newGrid && curGrid) curGrid.innerHTML = newGrid.innerHTML;

            /* Replace facets form */
            var newForm = tmp.querySelector('[data-vtx-facets-form]');
            var curForm = self._form;
            if (newForm && curForm) curForm.innerHTML = newForm.innerHTML;

            /* Replace count */
            var newCount = tmp.querySelector('[data-vtx-product-count]');
            var curCount = document.querySelector('[data-vtx-product-count]');
            if (newCount && curCount) curCount.innerHTML = newCount.innerHTML;

            /* Replace pagination */
            var newPag = tmp.querySelector('[data-vtx-pagination]');
            var curPag = document.querySelector('[data-vtx-pagination]');
            if (newPag && curPag) curPag.innerHTML = newPag.innerHTML;
          });

          history.pushState({}, '', url);
          if (window.VtxA11y) window.VtxA11y.announce('Products filtered');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        })
        .catch(function () {
          self._setLoading(false);
        });
    };

    VtxFacets.prototype._setLoading = function (state) {
      var grid = document.querySelector('[data-vtx-product-grid]');
      if (grid) grid.setAttribute('aria-busy', state ? 'true' : 'false');
      this.toggleAttribute('data-vtx-loading', state);
    };

    return VtxFacets;
  })(HTMLElement);

  customElements.define('vtx-facets', VtxFacets);

  /* ================================================================
     VtxFacetRemove — removes a single active filter
     ================================================================ */
  var VtxFacetRemove = (function (_HTMLElement) {
    function VtxFacetRemove() {
      return _HTMLElement.call(this);
    }

    VtxFacetRemove.prototype = Object.create(_HTMLElement.prototype);
    VtxFacetRemove.prototype.constructor = VtxFacetRemove;

    VtxFacetRemove.prototype.connectedCallback = function () {
      var self = this;
      this._link = this.querySelector('[data-vtx-remove-filter]');
      if (!this._link) return;

      this._link.addEventListener('click', function (e) {
        e.preventDefault();
        var url = self._link.href;
        var facets = document.querySelector('vtx-facets');
        if (facets) {
          facets._fetchResults(url);
        } else {
          window.location.href = url;
        }
      });
    };

    return VtxFacetRemove;
  })(HTMLElement);

  customElements.define('vtx-facet-remove', VtxFacetRemove);

  /* ================================================================
     Handle browser back/forward
     ================================================================ */
  window.addEventListener('popstate', function () {
    var facets = document.querySelector('vtx-facets');
    if (facets) facets._fetchResults(window.location.href);
  });

})();
