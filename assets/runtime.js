/**
 * VOLTEX — runtime.js
 * Core runtime: VtxBus · VtxCart · VtxDom
 * Loaded deferred in layout/theme.liquid. No other JS in <head>.
 * Original implementation — no Dawn code.
 */

(function (global) {
  'use strict';

  /* ============================================================
     VtxBus — lightweight publish/subscribe event bus
     ============================================================ */

  var VtxBus = (function () {
    var _channels = {};

    function subscribe(event, handler) {
      if (!_channels[event]) {
        _channels[event] = [];
      }
      _channels[event].push(handler);
      return function unsubscribe() {
        _channels[event] = _channels[event].filter(function (fn) {
          return fn !== handler;
        });
      };
    }

    function publish(event, data) {
      if (!_channels[event]) return;
      _channels[event].forEach(function (handler) {
        try {
          handler(data);
        } catch (err) {
          // Silent — don't let one bad handler break others
        }
      });
    }

    function once(event, handler) {
      var unsub = subscribe(event, function (data) {
        handler(data);
        unsub();
      });
    }

    return { subscribe: subscribe, publish: publish, once: once };
  })();

  /* ============================================================
     VtxEvents — named event constants (Voltex-namespaced)
     ============================================================ */

  var VtxEvents = {
    CART_UPDATED:        'vtx:cart:updated',
    CART_ERROR:          'vtx:cart:error',
    CART_OPENED:         'vtx:cart:opened',
    CART_CLOSED:         'vtx:cart:closed',
    PRODUCT_ADDED:       'vtx:product:added',
    VARIANT_CHANGED:     'vtx:variant:changed',
    SEARCH_OPENED:       'vtx:search:opened',
    SEARCH_CLOSED:       'vtx:search:closed',
    SECTION_LOADED:      'vtx:section:loaded',
    SECTION_UNLOADED:    'vtx:section:unloaded',
    QUANTITY_CHANGED:    'vtx:quantity:changed'
  };

  /* ============================================================
     VtxCart — fetch-based cart API
     All methods return Promises with the cart JSON.
     ============================================================ */

  var VtxCart = (function () {
    var _headers = {
      'Content-Type': 'application/json',
      'Accept':        'application/json'
    };

    function _fetch(endpoint, method, body) {
      var opts = { method: method || 'GET', headers: _headers };
      if (body) opts.body = JSON.stringify(body);
      return fetch(endpoint, opts).then(function (res) {
        if (!res.ok) throw new Error('Cart request failed: ' + res.status);
        return res.json();
      });
    }

    function getCart() {
      return _fetch('/cart.js');
    }

    function addItem(items) {
      var payload = Array.isArray(items)
        ? { items: items }
        : { items: [items] };
      return _fetch('/cart/add.js', 'POST', payload).then(function (data) {
        return getCart().then(function (cart) {
          VtxBus.publish(VtxEvents.CART_UPDATED, cart);
          VtxBus.publish(VtxEvents.PRODUCT_ADDED, data);
          return cart;
        });
      });
    }

    function updateItem(key, quantity) {
      return _fetch('/cart/change.js', 'POST', {
        id:       key,
        quantity: quantity
      }).then(function (cart) {
        VtxBus.publish(VtxEvents.CART_UPDATED, cart);
        return cart;
      });
    }

    function updateItems(updates) {
      return _fetch('/cart/update.js', 'POST', { updates: updates })
        .then(function (cart) {
          VtxBus.publish(VtxEvents.CART_UPDATED, cart);
          return cart;
        });
    }

    function removeItem(key) {
      return updateItem(key, 0);
    }

    function clearCart() {
      return _fetch('/cart/clear.js', 'POST').then(function (cart) {
        VtxBus.publish(VtxEvents.CART_UPDATED, cart);
        return cart;
      });
    }

    function applyDiscount(code) {
      return _fetch('/discount/' + encodeURIComponent(code));
    }

    function updateNote(note) {
      return _fetch('/cart/update.js', 'POST', { note: note }).then(function (cart) {
        VtxBus.publish(VtxEvents.CART_UPDATED, cart);
        return cart;
      });
    }

    function refreshCount() {
      return getCart().then(function (cart) {
        var count = cart.item_count || 0;
        document.querySelectorAll('[data-vtx-cart-count]').forEach(function (el) {
          el.textContent = count;
          el.setAttribute('aria-label', count + ' items in cart');
          el.classList.toggle('vtx-cart-count--hidden', count === 0);
        });
        return cart;
      });
    }

    return {
      get:            getCart,
      add:            addItem,
      update:         updateItem,
      updateMany:     updateItems,
      remove:         removeItem,
      clear:          clearCart,
      applyDiscount:  applyDiscount,
      updateNote:     updateNote,
      refreshCount:   refreshCount
    };
  })();

  /* ============================================================
     VtxDom — lightweight DOM utilities
     ============================================================ */

  var VtxDom = (function () {

    function getFocusable(container) {
      var el = container || document;
      return Array.from(el.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), ' +
        'select:not([disabled]), textarea:not([disabled]), ' +
        '[tabindex]:not([tabindex="-1"])'
      )).filter(function (node) {
        return !node.closest('[hidden]') && !node.closest('[aria-hidden="true"]');
      });
    }

    function trapFocus(container) {
      var focusable = getFocusable(container);
      if (!focusable.length) return;
      var first = focusable[0];
      var last  = focusable[focusable.length - 1];

      function handler(e) {
        if (e.key !== 'Tab') return;
        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }

      container.addEventListener('keydown', handler);
      first.focus();

      return function removeTrap() {
        container.removeEventListener('keydown', handler);
      };
    }

    function releaseFocus(el) {
      if (el) el.focus();
    }

    function lockScroll() {
      var scrollY = window.scrollY;
      document.body.style.overflow   = 'hidden';
      document.body.style.position   = 'fixed';
      document.body.style.top        = '-' + scrollY + 'px';
      document.body.style.width      = '100%';
      document.body.dataset.scrollY  = scrollY;
    }

    function unlockScroll() {
      var scrollY = parseInt(document.body.dataset.scrollY || '0', 10);
      document.body.style.overflow   = '';
      document.body.style.position   = '';
      document.body.style.top        = '';
      document.body.style.width      = '';
      window.scrollTo(0, scrollY);
    }

    function debounce(fn, wait) {
      var timer;
      return function () {
        var args = arguments;
        var ctx  = this;
        clearTimeout(timer);
        timer = setTimeout(function () { fn.apply(ctx, args); }, wait);
      };
    }

    function throttle(fn, limit) {
      var lastCall = 0;
      return function () {
        var now = Date.now();
        if (now - lastCall < limit) return;
        lastCall = now;
        fn.apply(this, arguments);
      };
    }

    function formatMoney(cents, format) {
      var fmt = format || (window.VtxTheme && window.VtxTheme.moneyFormat) || '${{amount}}';
      var value = (cents / 100).toFixed(2);
      return fmt.replace('{{amount}}', value)
                .replace('{{amount_no_decimals}}', Math.round(cents / 100))
                .replace('{{amount_with_comma_separator}}', value.replace('.', ','));
    }

    return {
      getFocusable:  getFocusable,
      trapFocus:     trapFocus,
      releaseFocus:  releaseFocus,
      lockScroll:    lockScroll,
      unlockScroll:  unlockScroll,
      debounce:      debounce,
      throttle:      throttle,
      formatMoney:   formatMoney
    };
  })();

  /* ============================================================
     VtxSection — handles Customizer section events
     ============================================================ */

  var VtxSection = (function () {
    function onLoad(sectionId, fn) {
      document.addEventListener('shopify:section:load', function (e) {
        if (e.detail && e.detail.sectionId === sectionId) fn(e);
      });
    }

    function onUnload(sectionId, fn) {
      document.addEventListener('shopify:section:unload', function (e) {
        if (e.detail && e.detail.sectionId === sectionId) fn(e);
      });
    }

    function onBlockSelect(sectionId, fn) {
      document.addEventListener('shopify:block:select', function (e) {
        if (e.detail && e.detail.sectionId === sectionId) fn(e);
      });
    }

    function onBlockDeselect(sectionId, fn) {
      document.addEventListener('shopify:block:deselect', function (e) {
        if (e.detail && e.detail.sectionId === sectionId) fn(e);
      });
    }

    return {
      onLoad:          onLoad,
      onUnload:        onUnload,
      onBlockSelect:   onBlockSelect,
      onBlockDeselect: onBlockDeselect
    };
  })();

  /* ============================================================
     VtxA11y — accessibility helpers
     ============================================================ */

  var VtxA11y = (function () {
    function announce(message, politeness) {
      var region = document.getElementById('vtx-a11y-region');
      if (!region) {
        region = document.createElement('div');
        region.id = 'vtx-a11y-region';
        region.setAttribute('aria-live', politeness || 'polite');
        region.setAttribute('aria-atomic', 'true');
        region.classList.add('vtx-sr-only');
        document.body.appendChild(region);
      }
      region.setAttribute('aria-live', politeness || 'polite');
      region.textContent = '';
      requestAnimationFrame(function () {
        region.textContent = message;
      });
    }

    return { announce: announce };
  })();

  /* ============================================================
     Init — refresh cart count on page load
     ============================================================ */

  document.addEventListener('DOMContentLoaded', function () {
    VtxCart.refreshCount();
  });

  /* ============================================================
     Scroll reveal — IntersectionObserver-based
     ============================================================ */

  (function initReveal() {
    if (!('IntersectionObserver' in window)) return;

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('vtx-reveal--visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });

    function initElements() {
      document.querySelectorAll('.vtx-reveal').forEach(function (el) {
        observer.observe(el);
      });
    }

    document.addEventListener('DOMContentLoaded', initElements);

    // Re-observe after Customizer section loads
    document.addEventListener('shopify:section:load', function () {
      initElements();
    });
  })();

  /* ============================================================
     Expose globals
     ============================================================ */

  global.VtxBus    = VtxBus;
  global.VtxEvents = VtxEvents;
  global.VtxCart   = VtxCart;
  global.VtxDom    = VtxDom;
  global.VtxSection = VtxSection;
  global.VtxA11y   = VtxA11y;

})(window);
