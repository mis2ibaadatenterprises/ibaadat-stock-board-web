/* Stock Board — web build.
   Supplies the downloads capability the board expects, and decrypts the stock
   data behind a passcode so the file can sit on public hosting safely.
   The board's own code is untouched. */
(function () {
  "use strict";

  /* ---------- downloads ---------- */
  function toBytes(d) {
    if (typeof d === 'string') return new TextEncoder().encode(d);
    if (d instanceof Uint8Array) return d;
    if (d instanceof ArrayBuffer) return new Uint8Array(d);
    if (d && d.buffer instanceof ArrayBuffer) return new Uint8Array(d.buffer, d.byteOffset || 0, d.byteLength);
    return new TextEncoder().encode(String(d));
  }
  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }

  var downloads = {
    save: function (opts) {
      return new Promise(function (resolve, reject) {
        try {
          var name = String((opts && opts.filename) || 'download');
          var blob = new Blob([toBytes(opts && opts.data)], { type: 'application/octet-stream' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = name; a.rel = 'noopener';
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
          resolve({ ok: true, filename: name });
        } catch (e) { reject(err('unknown', String(e))); }
      });
    }
  };
  window.claude = window.claude || {};
  window.claude.use = function (n) { return Promise.resolve(n === 'downloads' ? downloads : null); };

  /* ---------- passcode gate + decryption ---------- */
  var KEY_STORE = 'ims_pass';
  var ITER = 310000;

  function deriveKey(pass, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      });
  }

  function decrypt(buf, pass) {
    var all = new Uint8Array(buf);
    var salt = all.slice(0, 16), nonce = all.slice(16, 28), body = all.slice(28);
    return deriveKey(pass, salt).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body);
    }).then(function (plain) {
      var text = new TextDecoder().decode(plain);
      JSON.parse(text);
      return text;
    });
  }

  function ask(buf, note) {
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.id = 'passGate';
      wrap.innerHTML =
        '<div class="pg-card">' +
        '<div class="pg-mark">IB</div>' +
        '<h1>Stock Board</h1>' +
        '<p>Ibaadat Enterprises</p>' +
        '<form><input type="password" inputmode="text" autocomplete="current-password" ' +
        'placeholder="Passcode" aria-label="Passcode">' +
        '<button type="submit">Open</button></form>' +
        '<div class="pg-msg"></div></div>';
      document.body.appendChild(wrap);

      var form = wrap.querySelector('form');
      var input = wrap.querySelector('input');
      var btn = wrap.querySelector('button');
      var msg = wrap.querySelector('.pg-msg');
      if (note) msg.textContent = note;

      // One gate for the whole session: a wrong code re-enables this same form
      // rather than stacking another overlay on top of it.
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!input.value) return;
        btn.disabled = true;
        btn.textContent = 'Checking\u2026';
        msg.textContent = '';
        var tried = input.value;
        decrypt(buf, tried).then(function (text) {
          try { localStorage.setItem(KEY_STORE, tried); } catch (e2) {}
          wrap.remove();
          resolve(text);
        }, function () {
          btn.disabled = false;
          btn.textContent = 'Open';
          msg.textContent = 'That passcode did not work.';
          input.select();
        });
      });
      setTimeout(function () { input.focus(); }, 50);
    });
  }

  function loadEncrypted() {
    return fetch('data.enc', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    });
  }

  function obtain() {
    return loadEncrypted().then(function (buf) {
      var saved = null;
      try { saved = localStorage.getItem(KEY_STORE); } catch (e) {}
      if (saved) {
        return decrypt(buf, saved).catch(function () {
          try { localStorage.removeItem(KEY_STORE); } catch (e2) {}
          return ask(buf, 'Saved passcode no longer works.');
        });
      }
      return ask(buf, '');
    });
  }

  var pending = null;
  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var u = (typeof input === 'string') ? input : (input && input.url) || '';
    if (u === 'data.json' || /\/data\.json(\?.*)?$/.test(u)) {
      if (!pending) pending = obtain();
      return pending.then(function (text) {
        return new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } });
      });
    }
    return origFetch(input, init);
  };
})();
