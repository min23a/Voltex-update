/**
 * VOLTEX — media-gallery.js
 * VtxMediaGallery — product image gallery with thumbnail nav,
 * zoom overlay, keyboard navigation and full ARIA support.
 * Original. No Dawn code. No console.log.
 */

(function () {
  'use strict';

  if (!window.customElements) return;

  var VtxMediaGallery = (function (_HTMLElement) {
    function VtxMediaGallery() {
      return _HTMLElement.call(this);
    }

    VtxMediaGallery.prototype = Object.create(_HTMLElement.prototype);
    VtxMediaGallery.prototype.constructor = VtxMediaGallery;

    VtxMediaGallery.prototype.connectedCallback = function () {
      this._slides    = Array.from(this.querySelectorAll('[data-vtx-slide]'));
      this._thumbs    = Array.from(this.querySelectorAll('[data-vtx-thumb]'));
      this._track     = this.querySelector('[data-vtx-gallery-track]');
      this._prevBtn   = this.querySelector('[data-vtx-gallery-prev]');
      this._nextBtn   = this.querySelector('[data-vtx-gallery-next]');
      this._zoomBtn   = this.querySelector('[data-vtx-gallery-zoom]');
      this._counter   = this.querySelector('[data-vtx-gallery-counter]');
      this._current   = 0;
      this._total     = this._slides.length;

      if (!this._total) return;

      this._bindEvents();
      this._goto(0, false);

      /* Listen for variant changes */
      if (window.VtxBus) {
        this._unsub = window.VtxBus.subscribe('vtx:media:activate', this._onMediaActivate.bind(this));
      }
    };

    VtxMediaGallery.prototype.disconnectedCallback = function () {
      if (this._unsub) this._unsub();
      this._removeEvents();
    };

    VtxMediaGallery.prototype._bindEvents = function () {
      var self = this;

      if (this._prevBtn) this._prevBtn.addEventListener('click', function () { self._prev(); });
      if (this._nextBtn) this._nextBtn.addEventListener('click', function () { self._next(); });
      if (this._zoomBtn) this._zoomBtn.addEventListener('click', function () { self._openZoom(self._current); });

      this._thumbs.forEach(function (thumb, i) {
        thumb.addEventListener('click', function () { self._goto(i); });
        thumb.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); self._goto(i); }
        });
      });

      /* Keyboard on the gallery itself */
      this._onKey = function (e) {
        if (e.key === 'ArrowLeft')  { e.preventDefault(); self._prev(); }
        if (e.key === 'ArrowRight') { e.preventDefault(); self._next(); }
      };
      this.addEventListener('keydown', this._onKey);

      /* Touch swipe */
      this._startX  = null;
      this._onTouchStart = function (e) { self._startX = e.touches[0].clientX; };
      this._onTouchEnd   = function (e) {
        if (self._startX === null) return;
        var delta = e.changedTouches[0].clientX - self._startX;
        self._startX = null;
        if (Math.abs(delta) < 40) return;
        if (delta < 0) self._next(); else self._prev();
      };
      if (this._track) {
        this._track.addEventListener('touchstart', this._onTouchStart, { passive: true });
        this._track.addEventListener('touchend',   this._onTouchEnd,   { passive: true });
      }
    };

    VtxMediaGallery.prototype._removeEvents = function () {
      if (this._onKey) this.removeEventListener('keydown', this._onKey);
    };

    VtxMediaGallery.prototype._prev = function () {
      this._goto(this._current === 0 ? this._total - 1 : this._current - 1);
    };

    VtxMediaGallery.prototype._next = function () {
      this._goto(this._current === this._total - 1 ? 0 : this._current + 1);
    };

    VtxMediaGallery.prototype._goto = function (idx, animate) {
      var anim = animate !== false;
      this._slides.forEach(function (slide, i) {
        var active = i === idx;
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        slide.dataset.active = active ? 'true' : 'false';
        if (active && anim) {
          slide.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
        }
      });

      this._thumbs.forEach(function (thumb, i) {
        var active = i === idx;
        thumb.setAttribute('aria-selected', active ? 'true' : 'false');
        thumb.setAttribute('tabindex', active ? '0' : '-1');
        thumb.classList.toggle('vtx-gallery__thumb--active', active);
      });

      this._current = idx;
      this._updateCounter();
      this._updateNavButtons();
      this._lazyLoadSlide(idx);

      this.setAttribute('data-current', idx);
    };

    VtxMediaGallery.prototype._updateCounter = function () {
      if (!this._counter) return;
      this._counter.textContent = (this._current + 1) + ' / ' + this._total;
      this._counter.setAttribute('aria-label', 'Image ' + (this._current + 1) + ' of ' + this._total);
    };

    VtxMediaGallery.prototype._updateNavButtons = function () {
      if (this._prevBtn) {
        this._prevBtn.disabled = false;
        this._prevBtn.setAttribute('aria-disabled', 'false');
      }
      if (this._nextBtn) {
        this._nextBtn.disabled = false;
        this._nextBtn.setAttribute('aria-disabled', 'false');
      }
    };

    VtxMediaGallery.prototype._lazyLoadSlide = function (idx) {
      /* Eager-load adjacent slides */
      [idx - 1, idx, idx + 1].forEach(function (i) {
        var slide = this._slides[i];
        if (!slide) return;
        slide.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
          img.loading = 'eager';
        });
      }, this);
    };

    VtxMediaGallery.prototype._onMediaActivate = function (data) {
      var mediaId = data && data.mediaId;
      if (!mediaId) return;
      var idx = this._slides.findIndex(function (s) {
        return String(s.dataset.mediaId) === String(mediaId);
      });
      if (idx >= 0) this._goto(idx);
    };

    /* ── Zoom overlay ── */
    VtxMediaGallery.prototype._openZoom = function (idx) {
      var slide = this._slides[idx];
      if (!slide) return;
      var img = slide.querySelector('img');
      if (!img) return;

      var self     = this;
      var overlay  = document.createElement('div');
      overlay.className = 'vtx-zoom-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Image zoom');

      var closeBtn = document.createElement('button');
      closeBtn.className = 'vtx-zoom-close';
      closeBtn.setAttribute('aria-label', 'Close zoom');
      closeBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

      var zoomImg = document.createElement('img');
      zoomImg.src = img.src
        .replace(/width=\d+/, 'width=2048')
        .replace(/_\d+x(\.|_)/, '_2048x$1');
      zoomImg.alt = img.alt;
      zoomImg.className = 'vtx-zoom-img';

      overlay.appendChild(closeBtn);
      overlay.appendChild(zoomImg);
      document.body.appendChild(overlay);

      if (window.VtxDom) window.VtxDom.lockScroll();
      closeBtn.focus();

      function close() {
        document.body.removeChild(overlay);
        if (window.VtxDom) window.VtxDom.unlockScroll();
        document.removeEventListener('keydown', onEsc);
        if (self._zoomBtn) self._zoomBtn.focus();
      }

      function onEsc(e) { if (e.key === 'Escape') close(); }

      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
      document.addEventListener('keydown', onEsc);

      /* Inject zoom styles once */
      if (!document.getElementById('vtx-zoom-styles')) {
        var s = document.createElement('style');
        s.id  = 'vtx-zoom-styles';
        s.textContent = [
          '.vtx-zoom-overlay { position:fixed;inset:0;z-index:600;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;padding:2rem;cursor:zoom-out; }',
          '.vtx-zoom-img { max-width:100%;max-height:90vh;object-fit:contain;border-radius:0.8rem;cursor:default; }',
          '.vtx-zoom-close { position:absolute;top:1.6rem;right:1.6rem;width:4rem;height:4rem;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);border-radius:0.6rem;color:#fff;cursor:pointer; }'
        ].join('\n');
        document.head.appendChild(s);
      }
    };

    return VtxMediaGallery;
  })(HTMLElement);

  customElements.define('vtx-media-gallery', VtxMediaGallery);

})();
