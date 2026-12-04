'use strict';

const { EventEmitter } = require('node:events');

class MessageCollector extends EventEmitter {
  constructor(client, options = {}) {
    super();
    if (!client || typeof client.onMessage !== 'function') {
      throw new TypeError('A client with onMessage(handler) is required');
    }
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Collector options must be an object');
    }

    this.filter = options.filter ?? (() => true);
    this.max = options.max ?? Infinity;
    this.time = options.time ?? 0;
    this.idle = options.idle ?? 0;
    if (typeof this.filter !== 'function') throw new TypeError('Collector filter must be a function');
    if (!(this.max === Infinity || (Number.isInteger(this.max) && this.max > 0))) {
      throw new RangeError('Collector max must be a positive integer');
    }
    for (const [name, value] of [['time', this.time], ['idle', this.idle]]) {
      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`Collector ${name} must be a non-negative number`);
      }
    }

    this.collected = [];
    this.ended = false;
    this._timer = null;
    this._idleTimer = null;
    this._unsubscribe = client.onMessage(message => this._handle(message));
    if (this.time > 0) this._timer = setTimeout(() => this.stop('time'), this.time);
  }

  _handle(message) {
    if (this.ended) return;
    let accepted;
    try {
      accepted = this.filter(message);
      if (accepted && typeof accepted.then === 'function') {
        Promise.resolve(accepted).catch(() => {});
        throw new TypeError('Collector filter must be synchronous');
      }
    } catch (error) {
      this.emit('collector_error', error);
      this.stop('filter_error');
      return;
    }
    if (!accepted) return;

    this.collected.push(message);
    this.emit('collect', message);
    if (this.ended) return;
    if (this.idle > 0) {
      clearTimeout(this._idleTimer);
      this._idleTimer = setTimeout(() => this.stop('idle'), this.idle);
    }
    if (this.collected.length >= this.max) this.stop('limit');
  }

  stop(reason = 'stopped') {
    if (this.ended) return;
    this.ended = true;
    if (this._timer) clearTimeout(this._timer);
    if (this._idleTimer) clearTimeout(this._idleTimer);
    this._timer = null;
    this._idleTimer = null;
    if (this._unsubscribe) this._unsubscribe();
    this._unsubscribe = null;
    this.emit('end', this.collected.slice(), reason);
  }
}

module.exports = { MessageCollector };
