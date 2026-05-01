/**
 * VOLTEX — scheme-toggle.js
 * Dark / light mode toggle — FOUC-safe via inline script in theme.liquid.
 * This file handles the interactive VtxThemeToggle custom element.
 * Original implementation.
 */

(function () {
  'use strict';

  var STORAGE_KEY  = 'vtx-theme';
  var ATTR_NAME    = 'data-vtx-theme';
  var DARK_VALUE   = 'dark';
  var LIGHT_VALUE  = 'light';

  /* ── Get stored or system preference ── */
  function resolveTheme(defaultDark) {
    var stored;
    try { stored = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (stored === DARK_VALUE || stored === LIGHT_VALUE) return stored;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return DARK_VALUE;
    return defaultDark ? DARK_VALUE : LIGHT_VALUE;
  }

  /* ── Apply theme to document root ── */
  function applyTheme(theme) {
    document.documentElement.setAttribute(ATTR_NAME, theme);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (e) {}

    // Update all toggle buttons in the page
    document.querySelectorAll('vtx-scheme-toggle').forEach(function (el) {
      el.dataset.active = theme;
      var btn = el.querySelector('[data-vtx-toggle-btn]');
      if (btn) {
        btn.setAttribute('aria-pressed', theme === DARK_VALUE ? 'true' : 'false');
        btn.setAttribute('aria-label', theme === DARK_VALUE ? 'Switch to light mode' : 'Switch to dark mode');
      }
    });
  }

  /* ── Toggle ── */
  function toggle() {
    var current = document.documentElement.getAttribute(ATTR_NAME) || DARK_VALUE;
    applyTheme(current === DARK_VALUE ? LIGHT_VALUE : DARK_VALUE);
  }

  /* ── Custom Element ── */
  if (window.customElements) {
    customElements.define('vtx-scheme-toggle', (function (_HTMLElement) {
      function VtxSchemeToggle() {
        var instance = _HTMLElement.call(this);
        return instance;
      }

      VtxSchemeToggle.prototype = Object.create(_HTMLElement.prototype);
      VtxSchemeToggle.prototype.constructor = VtxSchemeToggle;

      VtxSchemeToggle.prototype.connectedCallback = function () {
        var _this = this;
        var btn = this.querySelector('[data-vtx-toggle-btn]');
        if (!btn) return;

        var current = document.documentElement.getAttribute(ATTR_NAME) || DARK_VALUE;
        this.dataset.active = current;
        btn.setAttribute('aria-pressed', current === DARK_VALUE ? 'true' : 'false');
        btn.setAttribute('aria-label',   current === DARK_VALUE ? 'Switch to light mode' : 'Switch to dark mode');

        btn.addEventListener('click', function () {
          toggle();
        });
      };

      VtxSchemeToggle.prototype.disconnectedCallback = function () {};

      return VtxSchemeToggle;
    })(HTMLElement));
  }

  /* ── System preference change listener ── */
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
      try {
        if (!localStorage.getItem(STORAGE_KEY)) {
          applyTheme(e.matches ? DARK_VALUE : LIGHT_VALUE);
        }
      } catch (err) {}
    });
  }

  /* ── Expose helpers ── */
  window.VtxScheme = {
    apply:   applyTheme,
    toggle:  toggle,
    resolve: resolveTheme
  };
})();
