/* Boot: password gate + shared storage client.
 * The planner (app.js) talks to `window.wmStore`, which exposes a tiny
 * Firestore-like API backed by /api/data and kept in sync by polling. */
(function () {
  "use strict";
  var POLL_MS = 5000;
  var IDLE_MS = 3 * 60 * 1000; // stop polling after 3 minutes without interaction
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
  var appLoaded = false, setupMode = false;
  function setMode(setup) {
    setupMode = !!setup;
    $("gateLead").textContent = setup
      ? "Welcome! Choose the password everyone will use to open this planner. Share it only with people who should be able to see and edit it."
      : "Enter the shared password to open the planner.";
    $("gatePw").placeholder = setup ? "Choose a password (6+ characters)" : "Password";
    $("gatePw").autocomplete = setup ? "new-password" : "current-password";
    $("gatePw2").hidden = !setup; $("gatePw2").required = setup;
    $("gateBtn").textContent = setup ? "Set password & open" : "Open planner";
  }
  function showGate(msg, setup) {
    setMode(setup);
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
    if (setupMode) {
      if (pw.length < 6) { $("gateErr").textContent = "Use at least 6 characters"; return; }
      if (pw !== $("gatePw2").value) { $("gateErr").textContent = "The passwords don't match"; return; }
    }
    btn.disabled = true; $("gateErr").textContent = "";
    fetch(setupMode ? "/api/setup" : "/api/login", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        btn.disabled = false;
        if (r.ok) { $("gatePw").value = ""; $("gatePw2").value = ""; showApp(); }
        else if (r.status === 409) { $("gatePw").value = ""; $("gatePw2").value = ""; showGate(b.error, false); }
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
    // Poll only while someone is actually using the page, so the database can go to sleep
    // (and save its free compute hours) when the planner is just left open.
    var lastActive = Date.now(), sleeping = false;
    function idle() { return document.hidden || Date.now() - lastActive > IDLE_MS; }
    function schedule() {
      clearTimeout(timer);
      if (!listeners.length) return;
      timer = setTimeout(function () {
        if (idle()) { sleeping = true; return; }
        poll().then(schedule);
      }, POLL_MS);
    }
    function wake() {
      lastActive = Date.now();
      if (sleeping && !document.hidden && listeners.length) { sleeping = false; poll().then(schedule); }
    }
    ["pointerdown", "keydown", "wheel", "touchstart", "mousemove", "focus"].forEach(function (ev) {
      window.addEventListener(ev, wake, { passive: true, capture: true });
    });
    document.addEventListener("visibilitychange", wake);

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
    .then(function (r) {
      if (r.ok) return showApp();
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (r.status === 401) showGate("", !!b.needsSetup);
        else showGate(b.error || "Server error – please try again later.");
      });
    }, function () { showGate("Can't reach the server – check your connection."); });
})();
