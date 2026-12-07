// Runs in the page's own JS world: the only place page APIs can be wrapped.
// content.js turns features on through <html data-hw="notif unload">; checked at call time, so load order doesn't matter.
(() => {
  const on = flag => (document.documentElement?.dataset.hw || '').split(' ').includes(flag);
  const hit = id => dispatchEvent(new CustomEvent('hw-hit', { detail: id }));
  const undecided = () => window.Notification?.permission === 'default';

  if (window.Notification?.requestPermission) {
    const ask = Notification.requestPermission;
    Notification.requestPermission = function (cb) {
      if (!on('notif') || !undecided()) return ask.apply(this, arguments);
      hit('notifications');
      if (typeof cb === 'function') cb('denied');
      return Promise.resolve('denied');
    };
  }
  if (window.PushManager) {
    const subscribe = PushManager.prototype.subscribe;
    PushManager.prototype.subscribe = function () {
      if (!on('notif') || !undecided()) return subscribe.apply(this, arguments);
      hit('notifications');
      return Promise.reject(new DOMException('Blocked by Honest Web', 'NotAllowedError'));
    };
  }

  // "Leave site?" — wrap every beforeunload handler so it is skipped while the flag is on.
  // shortcut: listener objects with handleEvent and <body onbeforeunload> are not wrapped; rare.
  const wrapped = new WeakMap();
  const wrap = fn => {
    if (typeof fn !== 'function') return fn;
    if (!wrapped.has(fn)) wrapped.set(fn, function (e) { if (!on('unload')) return fn.call(this, e); });
    return wrapped.get(fn);
  };
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    return add.call(this, type, type === 'beforeunload' ? wrap(fn) : fn, opts);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    return remove.call(this, type, (type === 'beforeunload' && wrapped.get(fn)) || fn, opts);
  };
  try {
    const d = Object.getOwnPropertyDescriptor(window, 'onbeforeunload') || Object.getOwnPropertyDescriptor(Window.prototype, 'onbeforeunload');
    let current = null;
    Object.defineProperty(window, 'onbeforeunload', {
      configurable: true,
      get: () => current,
      set(fn) { current = fn; d.set.call(window, wrap(fn)); },
    });
  } catch {}
})();
