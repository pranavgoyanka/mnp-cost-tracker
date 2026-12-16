/* Boot: password gate + shared storage client.
 * The planner (app.js) talks to `window.wmStore`, which exposes a tiny
 * Firestore-like API backed by /api/data and kept in sync by polling. */
(function () {
  "use strict";
  var POLL_MS = 5000;
  var $ = function (id) { return document.getElementById(id); };

  function api(path, opts) {
    opts = opts || {};
    opts.credentials = "same-origin";
    opts.cache = "no-store";
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    return fetch(path, opts).then(function (r) {
      if (r.status === 401) { showGate("Your session has expired – please enter the password again."); throw new Error("Not signed in"); }
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) throw new Error(body.error || ("Request failed (" + r.status + ")"));
        return body;
      });
    });
  }

  /* ---------- gate ---------- */
  var appLoaded = false;
  function showGate(msg) {
    $("app").hidden = true;
    $("gate").hidden = false;
    $("gateErr").textContent = msg || "";
    setTimeout(function () { $("gatePw").focus(); }, 0);
  }
  function showApp() {
    $("gate").hidden = true;
    $("app").hidden = false;
    if (appLoaded) { location.reload(); return; } // re-auth after expiry: reload to resync cleanly
    appLoaded = true;
    var s = document.createElement("script");
    s.src = "/app.js";
    document.body.appendChild(s);
  }
  $("gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = $("gateBtn"), pw = $("gatePw").value;
    if (!pw) return;
    btn.disabled = true; $("gateErr").textContent = "";
    fetch("/api/login", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        btn.disabled = false;
        if (r.ok) { $("gatePw").value = ""; showApp(); }
        else $("gateErr").textContent = b.error || "Wrong password";
      });
    }, function () { btn.disabled = false; $("gateErr").textContent = "Network error – please try again"; });
  });

  /* ---------- shared store ---------- */
  function makeDb() {
    var ver = -1, docs = {}, listeners = [], timer = null, busy = false;

    function emit() {
      var snap = {
        docs: Object.keys(docs).map(function (id) { var d = docs[id]; return { id: id, data: function () { return d; } }; }),
        metadata: { fromCache: false }
      };
      listeners.forEach(function (l) { try { l.next(snap); } catch (e) { console.error(e); } });
    }
    function poll() {
      if (busy) return Promise.resolve();
      busy = true;
      return api("/api/data?ver=" + ver).then(function (r) {
        busy = false;
        if (r.changed !== false) { docs = r.docs || {}; ver = r.ver; emit(); }
        else if (ver === -1) { ver = r.ver; emit(); }
      }, function (err) {
        busy = false;
        listeners.forEach(function (l) { if (l.error) l.error(err); });
      });
    }
    function schedule() {
      clearTimeout(timer);
      if (!listeners.length) return;
      timer = setTimeout(function () { (document.hidden ? Promise.resolve() : poll()).then(schedule); }, POLL_MS);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && listeners.length) poll().then(schedule); });
    window.addEventListener("focus", function () { if (listeners.length) poll(); });

    return {
      collection: function () {
        return {
          onSnapshot: function (next, error) {
            var l = { next: next, error: error };
            listeners.push(l);
            poll().then(schedule);
            return function () { listeners = listeners.filter(function (x) { return x !== l; }); };
          }
        };
      },
      doc: function (path) {
        var id = path.split("/").pop();
        return {
          set: function (data) {
            return api("/api/data?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify(data) }).then(function (r) {
              docs[id] = data;
              // If nobody else wrote in between, we are already up to date.
              if (r.ver === ver + 1) ver = r.ver;
            });
          }
        };
      }
    };
  }
  window.wmStore = { connect: function () { return Promise.resolve(makeDb()); } };

  /* ---------- start ---------- */
  fetch("/api/session", { credentials: "same-origin", cache: "no-store" })
    .then(function (r) { if (r.ok) showApp(); else showGate(); }, function () { showGate("Can't reach the server – check your connection."); });
})();
