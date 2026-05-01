/**
 * VOLTEX — quantity-input.js
 * VtxQuantityInput — stepper custom element.
 * Used on product pages, cart, etc.
 * Original. No Dawn code. No console.log.
 */

(function () {
  'use strict';

  if (!window.customElements) return;

  var VtxQuantityInput = (function (_HTMLElement) {
    function VtxQuantityInput() {
      return _HTMLElement.call(this);
    }

    VtxQuantityInput.prototype = Object.create(_HTMLElement.prototype);
    VtxQuantityInput.prototype.constructor = VtxQuantityInput;

    VtxQuantityInput.prototype.connectedCallback = function () {
      this._input   = this.querySelector('[data-vtx-qty-input]');
      this._inc     = this.querySelector('[data-vtx-qty-inc]');
      this._dec     = this.querySelector('[data-vtx-qty-dec]');

      if (!this._input) return;

      this._min  = parseInt(this._input.getAttribute('min'),  10) || 1;
      this._max  = parseInt(this._input.getAttribute('max'),  10) || Infinity;
      this._step = parseInt(this._input.getAttribute('step'), 10) || 1;

      this._onInc   = this._increment.bind(this);
      this._onDec   = this._decrement.bind(this);
      this._onChange= this._validate.bind(this);

      if (this._inc) this._inc.addEventListener('click', this._onInc);
      if (this._dec) this._dec.addEventListener('click', this._onDec);
      this._input.addEventListener('change', this._onChange);
      this._input.addEventListener('blur',   this._onChange);

      this._updateButtons();
    };

    VtxQuantityInput.prototype.disconnectedCallback = function () {
      if (this._inc) this._inc.removeEventListener('click', this._onInc);
      if (this._dec) this._dec.removeEventListener('click', this._onDec);
      if (this._input) {
        this._input.removeEventListener('change', this._onChange);
        this._input.removeEventListener('blur',   this._onChange);
      }
    };

    VtxQuantityInput.prototype._value = function () {
      return parseInt(this._input.value, 10) || this._min;
    };

    VtxQuantityInput.prototype._set = function (val) {
      var clamped = Math.min(this._max, Math.max(this._min, val));
      this._input.value = clamped;
      this._updateButtons();
      this._dispatch(clamped);
    };

    VtxQuantityInput.prototype._increment = function () {
      this._set(this._value() + this._step);
    };

    VtxQuantityInput.prototype._decrement = function () {
      this._set(this._value() - this._step);
    };

    VtxQuantityInput.prototype._validate = function () {
      this._set(this._value());
    };

    VtxQuantityInput.prototype._updateButtons = function () {
      var val = this._value();
      if (this._dec) {
        this._dec.disabled = val <= this._min;
        this._dec.setAttribute('aria-disabled', val <= this._min ? 'true' : 'false');
      }
      if (this._inc) {
        this._inc.disabled = val >= this._max;
        this._inc.setAttribute('aria-disabled', val >= this._max ? 'true' : 'false');
      }
    };

    VtxQuantityInput.prototype._dispatch = function (val) {
      var evt = new CustomEvent('vtx:quantity:change', {
        bubbles: true,
        detail: { value: val, input: this._input }
      });
      this.dispatchEvent(evt);

      if (window.VtxBus && window.VtxEvents) {
        window.VtxBus.publish(window.VtxEvents.QUANTITY_CHANGED, {
          value: val,
          input: this._input
        });
      }
    };

    Object.defineProperty(VtxQuantityInput.prototype, 'value', {
      get: function () { return this._value(); },
      set: function (v) { this._set(parseInt(v, 10)); }
    });

    return VtxQuantityInput;
  })(HTMLElement);

  customElements.define('vtx-quantity-input', VtxQuantityInput);

})();
