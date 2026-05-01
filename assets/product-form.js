/**
 * VOLTEX — product-form.js
 * VtxProductForm  — handles variant selection and add-to-cart.
 * VtxVariantPicker — syncs option selects / pills to URL + price.
 * Original implementation. No Dawn code. No console.log.
 */

(function () {
  'use strict';

  if (!window.customElements) return;

  /* ── Helpers ── */
  function findVariant(variants, selectedOptions) {
    return variants.find(function (v) {
      return v.options.every(function (opt, i) {
        return opt === selectedOptions[i];
      });
    }) || null;
  }

  function getSelectedOptions(form) {
    var opts = [];
    form.querySelectorAll('[data-vtx-option-select]').forEach(function (el) {
      opts.push(el.value);
    });
    return opts;
  }

  function formatMoney(cents) {
    return window.VtxDom
      ? window.VtxDom.formatMoney(cents)
      : '$' + (cents / 100).toFixed(2);
  }

  /* ================================================================
     VtxProductForm
     ================================================================ */
  var VtxProductForm = (function (_HTMLElement) {
    function VtxProductForm() {
      return _HTMLElement.call(this);
    }

    VtxProductForm.prototype = Object.create(_HTMLElement.prototype);
    VtxProductForm.prototype.constructor = VtxProductForm;

    VtxProductForm.prototype.connectedCallback = function () {
      this._form      = this.querySelector('[data-vtx-product-form]');
      this._submitBtn = this.querySelector('[data-vtx-add-to-cart]');
      this._errorBox  = this.querySelector('[data-vtx-form-error]');

      if (!this._form) return;

      this._onSubmit = this._handleSubmit.bind(this);
      this._form.addEventListener('submit', this._onSubmit);

      /* Disable native browser validation — we handle it */
      this._form.setAttribute('novalidate', '');
    };

    VtxProductForm.prototype.disconnectedCallback = function () {
      if (this._form) this._form.removeEventListener('submit', this._onSubmit);
    };

    VtxProductForm.prototype._setLoading = function (state) {
      if (!this._submitBtn) return;
      this._submitBtn.setAttribute('aria-busy', state ? 'true' : 'false');
      this._submitBtn.disabled = state;
      var label = this._submitBtn.querySelector('[data-vtx-btn-label]');
      var spinner = this._submitBtn.querySelector('[data-vtx-btn-spinner]');
      if (label)   label.hidden   = state;
      if (spinner) spinner.hidden = !state;
    };

    VtxProductForm.prototype._showError = function (msg) {
      if (!this._errorBox) return;
      this._errorBox.textContent = msg;
      this._errorBox.hidden = false;
      this._errorBox.setAttribute('aria-live', 'assertive');
      if (window.VtxA11y) window.VtxA11y.announce(msg, 'assertive');
    };

    VtxProductForm.prototype._clearError = function () {
      if (!this._errorBox) return;
      this._errorBox.textContent = '';
      this._errorBox.hidden = true;
    };

    VtxProductForm.prototype._handleSubmit = function (e) {
      e.preventDefault();
      if (!window.VtxCart) return;

      var self    = this;
      var formData = new FormData(this._form);
      var variantId = formData.get('id');
      var quantity  = parseInt(formData.get('quantity'), 10) || 1;
      var properties= {};

      formData.forEach(function (val, key) {
        if (key.indexOf('properties[') === 0) {
          var propKey = key.replace('properties[', '').replace(']', '');
          properties[propKey] = val;
        }
      });

      if (!variantId) {
        self._showError('Please select a variant.');
        return;
      }

      self._clearError();
      self._setLoading(true);

      var item = { id: parseInt(variantId, 10), quantity: quantity };
      if (Object.keys(properties).length) item.properties = properties;

      var sellingPlan = formData.get('selling_plan');
      if (sellingPlan) item.selling_plan = parseInt(sellingPlan, 10);

      window.VtxCart.add(item)
        .then(function () {
          self._setLoading(false);
          if (window.VtxTheme && window.VtxTheme.cartType === 'drawer') {
            if (window.VtxBus && window.VtxEvents) {
              window.VtxBus.publish(window.VtxEvents.CART_OPENED);
            }
          } else if (window.VtxTheme && window.VtxTheme.cartType === 'notification') {
            self._showNotification();
          } else {
            window.location.href = window.VtxTheme ? window.VtxTheme.routeCart : '/cart';
          }
        })
        .catch(function (err) {
          self._setLoading(false);
          var msg = (err && err.message) ? err.message : 'Could not add to cart. Please try again.';
          self._showError(msg);
        });
    };

    VtxProductForm.prototype._showNotification = function () {
      var note = document.querySelector('[data-vtx-cart-notification]');
      if (!note) return;
      note.setAttribute('aria-hidden', 'false');
      note.classList.add('vtx-toast--visible');
      var t = parseInt(note.dataset.duration, 10) || 3000;
      setTimeout(function () {
        note.setAttribute('aria-hidden', 'true');
        note.classList.remove('vtx-toast--visible');
      }, t);
    };

    return VtxProductForm;
  })(HTMLElement);

  customElements.define('vtx-product-form', VtxProductForm);

  /* ================================================================
     VtxVariantPicker — syncs option UI → hidden variant ID input
     ================================================================ */
  var VtxVariantPicker = (function (_HTMLElement) {
    function VtxVariantPicker() {
      return _HTMLElement.call(this);
    }

    VtxVariantPicker.prototype = Object.create(_HTMLElement.prototype);
    VtxVariantPicker.prototype.constructor = VtxVariantPicker;

    VtxVariantPicker.prototype.connectedCallback = function () {
      var raw = this.querySelector('[data-vtx-product-json]');
      if (!raw) return;

      try {
        this._product  = JSON.parse(raw.textContent);
        this._variants = this._product.variants;
      } catch (e) { return; }

      this._onChange = this._handleChange.bind(this);

      /* Pill-type option buttons */
      this.querySelectorAll('[data-vtx-option-btn]').forEach(function (btn) {
        btn.addEventListener('click', this._onPillClick.bind(this));
      }, this);

      /* Select dropdowns */
      this.querySelectorAll('[data-vtx-option-select]').forEach(function (sel) {
        sel.addEventListener('change', this._onChange);
      }, this);

      /* Set initial state */
      this._syncFromUrl();
    };

    VtxVariantPicker.prototype.disconnectedCallback = function () {
      this.querySelectorAll('[data-vtx-option-select]').forEach(function (sel) {
        sel.removeEventListener('change', this._onChange);
      }, this);
    };

    VtxVariantPicker.prototype._onPillClick = function (e) {
      var btn   = e.currentTarget;
      var pos   = parseInt(btn.dataset.optionPosition, 10) - 1;
      var value = btn.dataset.optionValue;

      /* Deselect siblings */
      this.querySelectorAll('[data-vtx-option-btn][data-option-position="' + btn.dataset.optionPosition + '"]').forEach(function (b) {
        b.setAttribute('aria-pressed', 'false');
        b.classList.remove('vtx-option-btn--selected');
      });

      btn.setAttribute('aria-pressed', 'true');
      btn.classList.add('vtx-option-btn--selected');

      /* Sync hidden select */
      var sel = this.querySelector('[data-vtx-option-select][data-position="' + (pos + 1) + '"]');
      if (sel) sel.value = value;

      this._handleChange();
    };

    VtxVariantPicker.prototype._handleChange = function () {
      var selectedOpts = getSelectedOptions(this);
      var variant      = findVariant(this._variants, selectedOpts);

      this._updateVariantInput(variant);
      this._updatePrice(variant);
      this._updateAvailability(variant);
      this._updateMedia(variant);
      this._updateUrl(variant);

      if (window.VtxBus && window.VtxEvents) {
        window.VtxBus.publish(window.VtxEvents.VARIANT_CHANGED, {
          variant:  variant,
          product:  this._product,
          section:  this.dataset.section
        });
      }
    };

    VtxVariantPicker.prototype._updateVariantInput = function (variant) {
      var input = document.querySelector('[name="id"][data-vtx-variant-id]');
      if (!input) return;
      input.value    = variant ? variant.id : '';
      input.disabled = !variant;
    };

    VtxVariantPicker.prototype._updatePrice = function (variant) {
      var priceEl   = document.querySelector('[data-vtx-price-current]');
      var compareEl = document.querySelector('[data-vtx-price-compare]');
      var badgeEl   = document.querySelector('[data-vtx-sale-badge]');
      var unitEl    = document.querySelector('[data-vtx-unit-price]');

      if (!variant) return;

      if (priceEl)   priceEl.textContent = formatMoney(variant.price);

      if (compareEl) {
        if (variant.compare_at_price && variant.compare_at_price > variant.price) {
          compareEl.textContent = formatMoney(variant.compare_at_price);
          compareEl.hidden = false;
          if (badgeEl) badgeEl.hidden = false;
        } else {
          compareEl.hidden = true;
          if (badgeEl) badgeEl.hidden = true;
        }
      }

      if (unitEl && variant.unit_price) {
        unitEl.textContent = formatMoney(variant.unit_price) + '/'
          + (variant.unit_price_measurement
            ? variant.unit_price_measurement.reference_value + variant.unit_price_measurement.reference_unit
            : '');
        unitEl.hidden = false;
      } else if (unitEl) {
        unitEl.hidden = true;
      }
    };

    VtxVariantPicker.prototype._updateAvailability = function (variant) {
      var btn        = document.querySelector('[data-vtx-add-to-cart]');
      var label      = document.querySelector('[data-vtx-btn-label]');
      var stockEl    = document.querySelector('[data-vtx-stock-badge]');
      var addLabel   = btn && btn.dataset.labelAdd    || 'Add to cart';
      var soldLabel  = btn && btn.dataset.labelSold   || 'Sold out';
      var unavLabel  = btn && btn.dataset.labelUnavail|| 'Unavailable';

      if (!btn) return;

      if (!variant) {
        btn.disabled = true;
        if (label) label.textContent = unavLabel;
        return;
      }

      btn.disabled = !variant.available;
      if (label) label.textContent = variant.available ? addLabel : soldLabel;

      if (stockEl) {
        stockEl.hidden = variant.available;
      }
    };

    VtxVariantPicker.prototype._updateMedia = function (variant) {
      if (!variant || !variant.featured_media) return;
      var gallery = document.querySelector('[data-vtx-media-gallery]');
      if (!gallery) return;
      var target = gallery.querySelector('[data-media-id="' + variant.featured_media.id + '"]');
      if (!target) return;
      /* Scroll / activate target slide */
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
      if (window.VtxBus) {
        window.VtxBus.publish('vtx:media:activate', { mediaId: variant.featured_media.id });
      }
    };

    VtxVariantPicker.prototype._updateUrl = function (variant) {
      if (!variant || !history || !history.replaceState) return;
      var url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      history.replaceState({}, '', url.toString());
    };

    VtxVariantPicker.prototype._syncFromUrl = function () {
      var params    = new URLSearchParams(window.location.search);
      var variantId = params.get('variant');
      if (!variantId) { this._handleChange(); return; }

      var variant = this._variants.find(function (v) {
        return String(v.id) === String(variantId);
      });
      if (!variant) { this._handleChange(); return; }

      /* Set option selects */
      var self = this;
      variant.options.forEach(function (opt, i) {
        var sel = self.querySelector('[data-vtx-option-select][data-position="' + (i + 1) + '"]');
        if (sel) sel.value = opt;
        var btn = self.querySelector('[data-vtx-option-btn][data-option-position="' + (i + 1) + '"][data-option-value="' + opt + '"]');
        if (btn) {
          btn.setAttribute('aria-pressed', 'true');
          btn.classList.add('vtx-option-btn--selected');
        }
      });

      this._handleChange();
    };

    return VtxVariantPicker;
  })(HTMLElement);

  customElements.define('vtx-variant-picker', VtxVariantPicker);

})();
