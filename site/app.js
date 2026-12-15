import {inventoryBarcode} from './inventory-barcode.mjs';

/* Kids Rental Tracker — Multi-device Website (Static UI + Backend API)
   - Frontend: plain HTML/CSS/JS
   - Backend: /api/* (Cloudflare Worker + D1 or any REST backend)
   - Auth: shared PIN/token (stored in browser localStorage)
*/

(function(){
  function $(id){ return document.getElementById(id); }

  function fmt(ts){
    if(!ts) return "—";
    try { return new Date(ts).toLocaleString(); } catch(e){ return String(ts); }
  }
  function escapeHtml(s){
    s = String(s);
    return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
  }

  var TOKEN_KEY = "krt_auth_token_v1";
  var API_BASE = (window && window.KRT_API_BASE) ? String(window.KRT_API_BASE) : "";
  if(API_BASE && API_BASE.endsWith("/")) API_BASE = API_BASE.slice(0, -1);

  var token = null;

  var state = {
    activePassId: null,
    activeRentalId: null,
    returnContextPassId: null,
    lastAction: "—"
  };

  // ----- Modal confirm -----
  var confirmationOpen=false;
  function confirmModal(title, bodyHtml){
    if(confirmationOpen) return Promise.resolve(false);
    confirmationOpen=true;
    return new Promise(function(resolve){
      var modal = $("modal");
      $("modalTitle").textContent = title;
      $("modalBody").innerHTML = bodyHtml;

      function cleanup(){
        confirmationOpen=false;
        modal.classList.remove("show");
        $("modalYes").onclick = null;
        $("modalNo").onclick = null;
      }
      $("modalYes").onclick = function(){ cleanup(); resolve(true); };
      $("modalNo").onclick  = function(){ cleanup(); resolve(false); };
      modal.classList.add("show");
    });
  }

  function setStatus(msg){ $("dbStatus").textContent = msg; }

  function getToken(){
    if(token) return token;
    try { token = localStorage.getItem(TOKEN_KEY) || null; } catch(e){ token = null; }
    return token;
  }
  function setToken(t){
    token = t;
    try { localStorage.setItem(TOKEN_KEY, t); } catch(e){}
  }
  function clearToken(){
    token = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch(e){}
  }

  
        function normalizeBase(b){
          b = (b || "").trim();
          if(b.endsWith("/")) b = b.slice(0, -1);
          return b;
        }

        function getConfiguredBases(){
          var forced = (window && window.KRT_API_BASE) ? String(window.KRT_API_BASE) : "";
          forced = normalizeBase(forced);
          if(forced) return [forced];

          var fallbacks = (window && window.KRT_API_FALLBACKS && window.KRT_API_FALLBACKS.length) ? window.KRT_API_FALLBACKS : [];
          var bases = [location.origin];
          for(var i=0;i<fallbacks.length;i++){
            var b = normalizeBase(String(fallbacks[i] || ""));
            if(b && bases.indexOf(b) === -1) bases.push(b);
          }
          // default if none provided
          if(bases.length === 0) bases = ["https://rentals.jd2012.work", "https://kids-rentals-api.codingjoe14.workers.dev"];
          return bases;
        }

        function probeBase(base){
          // We expect 401 Unauthorized when no token is provided (that's OK and proves routing works)
          return fetch(base + "/api/health", { method: "GET", signal: AbortSignal.timeout(5000) })
            .then(function(res){
              if(res.status === 401) return true;
              if(res.status === 200 && (res.headers.get("content-type") || "").includes("application/json")) return res.json().then(function(data){ return data.ok === true; });
              return false;
            })
            .catch(function(){ return false; });
        }

        function detectApiBase(){
          var bases = getConfiguredBases();
          // If we're NOT inside rentals.jd2012.work origin (e.g. RBI wrapper), prefer absolute bases.
          setStatus("Detecting API…");
          var i = 0;
          function next(){
            if(i >= bases.length) return Promise.reject(new Error("No working API base found"));
            var base = bases[i++];
            return probeBase(base).then(function(ok){
              if(ok){
                API_BASE = base;
                setStatus("Ready");
                return base;
              }
              return next();
            });
          }
          return next();
        }
var shopId='', locations=null;
function api(path, body){
    var headers = { "content-type": "application/json", "x-shop-id": shopId };
    var t = getToken();
    if(t) headers["authorization"] = "Bearer " + t;

    return fetch((API_BASE || "") + path, body ? { method:"POST", headers: headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) } : { method:"GET", headers: headers, signal: AbortSignal.timeout(10000) })
      .then(function(res){
        if(res.ok) return res.json();
        return res.text().then(function(txt){
          var msg = txt || ("HTTP " + res.status);
          try { msg = JSON.parse(txt).error || msg; } catch (_) {}
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        });
      });
  }

  // ----- Rendering -----
  function renderItemRow(title, sub, badgeText, badgeClass){
    var div = document.createElement("div");
    div.className = "item";
    div.innerHTML =
      '<div class="left">' +
        '<div class="title">' + escapeHtml(title) + '</div>' +
        '<div class="sub">' + escapeHtml(sub) + '</div>' +
      '</div>' +
      '<div class="badge ' + badgeClass + '">' + escapeHtml(badgeText) + '</div>';
    return div;
  }

  function setTab(name){
    const previousTab = document.querySelector(".tab.active")?.getBoundingClientRect();
    var btns = document.querySelectorAll(".tab");
    for(var i=0;i<btns.length;i++){
      btns[i].classList.remove("active");
      btns[i].removeAttribute("aria-current");
      if(btns[i].getAttribute("data-tab") === (name.startsWith("pending-") ? "pending" : name)){
        btns[i].classList.add("active");
        btns[i].setAttribute("aria-current","page");
      }
    }
    const currentTab = document.querySelector(".tab.active");
    if (previousTab?.width && currentTab?.offsetWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const next = currentTab.getBoundingClientRect();
      currentTab.animate([
        {transform: `translate(${previousTab.x-next.x}px,${previousTab.bottom-next.bottom}px) scaleX(${previousTab.width/next.width})`},
        {transform: 'none'}
      ], {pseudoElement:'::after', duration:180, easing:'ease-out'});
    }
    var panels = document.querySelectorAll(".panel");
    for(var j=0;j<panels.length;j++) panels[j].classList.remove("active");
    $("tab-" + name).classList.add("active");

    if(name === "dashboard") refreshStats();
    if(name === "new") $('pendingCreate').elements.passId.focus();
    if(name === "pending") loadPending().catch(showError);
    if(name === "checkout") $("coPass").focus();
    if(name === "return") $("reScan").focus();
    if(name === "lookup") $("luGear").focus();
    if(name === "inventory") loadInventory().catch(showError);
  }

  function refreshStats(){
    return api("/api/stats")
      .then(function(s){
        for (const [id,value] of Object.entries({
          overviewOut:s.totalOut,overviewChecked:s.totalOut,overviewToday:s.dueToday,
          overviewTomorrow:s.dueTomorrow,overviewAvailable:s.available,overviewPast:s.pastDue
        })) $(id).textContent = value ?? '—';
        document.querySelectorAll('[data-tab="new"],[data-tab="pending"],#overviewNew,#overviewPending').forEach(el=>{el.hidden=s.pending==null;});
        $("overviewPending").textContent = s.pending == null ? 'Pending rentals' : 'Pending rentals ('+s.pending+')';
        $("overviewUtilization").value = s.totalOut / (s.totalOut + s.available) || 0;
        const due = $("pendingCreate").elements.dueDate;
        if (!due.value && s.nextDueDate) due.value = s.nextDueDate;
        $("stTotalOut").textContent = String(s.totalOut || 0);
        $("stOpenRentals").textContent = String(s.openRentals || 0);
        $("stLastAction").textContent = String(s.lastAction || "—");
        state.lastAction = String(s.lastAction || state.lastAction);
      })
      .catch(function(){
        // non-fatal
      });
  }

  function loadOpenRentals(passId){
    return api("/api/rentals/open", { passId: passId }).then(function(r){ return r.rentals || []; });
  }

  function loadItemsForRental(rentalId){
    return api("/api/items/outByRental", { rentalId: rentalId }).then(function(r){ return r.items || []; });
  }

  var openingWebsiteRental=false;
  async function checkoutPass(passId){
    if(openingWebsiteRental) return;
    openingWebsiteRental=true;
    $('coPass').disabled=true;
    $('coGear').disabled=true;
    setStatus("Working…");
    return api("/api/rentals/ensureOpen", { passId: passId }).then(function(r){
      state.activePassId = passId;
      state.activeRentalId = r.rental.id || r.rental.rentalId || r.rentalId || r.id;
      return Promise.all([loadOpenRentals(passId), loadItemsForRental(state.activeRentalId)]);
    }).then(function(results){
      renderCheckout(passId, results[0], results[1]);
      setStatus("Ready");
      refreshStats();
      $("coGear").focus();
    }).catch(function(e){
      setStatus("Error");
      alert("Checkout error: " + (e.message || e));
    }).finally(function(){openingWebsiteRental=false;$("coPass").disabled=false;$("coGear").disabled=!state.activeRentalId;});
  }

  function newRentalSamePass(){
  if(!state.activePassId){
    alert("Scan a pass first.");
    try{ $("coPass").focus(); }catch(e){}
    return;
  }
  setStatus("Working…");
  return api("/api/rentals/new", { passId: state.activePassId }).then(function(r){
    // Support multiple possible response shapes
    var rent = (r && r.rental) ? r.rental : r;
    var rid = (rent && (rent.id || rent.rentalId || rent.rental_id)) || r.rentalId || r.rental_id || r.id;
    if(!rid) throw new Error("Backend did not return a rental id");
    state.activeRentalId = rid;

    // Refresh open rentals + items for the new rental
    return Promise.all([
      loadOpenRentals(state.activePassId),
      loadItemsForRental(state.activeRentalId)
    ]);
  }).then(function(results){
    renderCheckout(state.activePassId, results[0], results[1]);
    setStatus("Ready");
    refreshStats();
    // Put cursor in gear scan box
    try{ $("coGear").focus(); }catch(e){}
  }).catch(function(e){
    setStatus("Error");
    alert("New rental error: " + (e && e.message ? e.message : e));
  });
}

  async function addGear(gearId){
    if(!await confirmModal("Confirm equipment", "Add " + escapeHtml(gearId) + " to this rental?")) return;
    if(!state.activePassId || !state.activeRentalId){
      alert("Scan a pass first.");
      $("coPass").focus();
      return Promise.resolve();
    }
    setStatus("Working…");
    return api("/api/items/add", { rentalId: state.activeRentalId, passId: state.activePassId, gearId: gearId })
      .then(function(resp){
        if(resp && resp.note === "transfer_confirm"){
          // optional server-driven confirm (not used in this backend)
        }
        return loadItemsForRental(state.activeRentalId).then(function(items){
          renderItems(items);
          $("addedGear").textContent = gearId; setTab("added");
          setStatus("Ready");
          refreshStats();
          $("coGear").focus();
        });
      })
      .catch(function(e){
        setStatus("Error");
        alert("Add gear error: " + (e.message || e));
      });
  }

  function returnScan(code){
    setStatus("Working…");
    return api("/api/return/scan", { code: code }).then(function(r){
      $("reResult").innerHTML = "";
      if(r.kind === "gear"){
        $("reResult").appendChild(renderItemRow(code, "Returned successfully" + (r.item ? " • Pass " + r.item.passId + " • " + (r.item.gearType || "") + " " + (r.item.size || "") : ""), "RETURNED", "good"));
        $("reReturnAll").disabled = true;
        state.returnContextPassId = null;
        setTab("returnResult");
      } else if(r.kind === "pass"){
        $("reReturnAll").parentElement.after($("reResult"));
        var passId = r.passId;
        var items = r.items || [];
        if(items.length === 0){
          $("reResult").appendChild(renderItemRow("Pass " + passId, "No items OUT", "OK", "good"));
          $("reReturnAll").disabled = true;
          state.returnContextPassId = null;
        } else {
          $("reResult").appendChild(renderItemRow("Pass " + passId, items.length + " item(s) OUT", "PASS", "warn"));
          for(var i=0;i<items.length;i++){
            var it = items[i];
            $("reResult").appendChild(renderItemRow(it.gearId, "OUT at " + fmt(it.outTime) + " • Rental " + it.rentalId + " • Due " + (it.dueDate || "Not set") + (it.overdue ? " • OVERDUE" : ""), "OUT", "warn"));
          }
          $("reReturnAll").disabled = false;
          state.returnContextPassId = passId;
        }
      } else {
        $("reResult").appendChild(renderItemRow(code, "Not found as OUT gear or pass", "NONE", "bad"));
        $("reReturnAll").disabled = true;
        state.returnContextPassId = null;
      }
      if(r.kind !== "pass") { $("tab-returnResult").querySelector("h2").after($("reResult")); setTab("returnResult"); }
      setStatus("Ready");
      refreshStats();
    }).catch(function(e){
      setStatus("Error");
      $("reResult").replaceChildren(renderItemRow("Could not return",e.message,"ERROR","bad"));
      setTab("returnResult");
    });
  }

  function returnAllForPass(passId){
    setStatus("Working…");
    return api("/api/return/pass", { passId: passId }).then(function(r){
      $("reResult").innerHTML = "";
      $("reResult").appendChild(renderItemRow("Pass " + passId, "Returned " + (r.returned || 0) + " item(s)", "DONE", "good"));
      $("reReturnAll").disabled = true;
      state.returnContextPassId = null;
      $("tab-returnResult").querySelector("h2").after($("reResult")); setTab("returnResult");
      setStatus("Ready");
      refreshStats();
    }).catch(function(e){
      setStatus("Error");
      alert("Return all error: " + (e.message || e));
    });
  }

  function lookupGear(gearId){
    setStatus("Working…");
    return api("/api/lookup/gear", { gearId: gearId }).then(function(r){
      $("luResult").innerHTML = "";
      if(!r.item){
        $("luResult").appendChild(renderItemRow(gearId, r.inventory ? [r.inventory.gearType,r.inventory.size].filter(Boolean).join(" • ") : "Not registered in inventory", r.inventory ? r.inventory.status : "UNKNOWN", r.inventory && r.inventory.status === "ACTIVE" ? "good" : "warn"));
      } else {
        var it = r.item;
        $("luResult").appendChild(renderItemRow(it.gearId, "OUT to Pass " + it.passId + " • Rental " + it.rentalId + " • Due " + (it.dueDate || "Not set") + (it.overdue ? " • OVERDUE" : "") + " • Since " + fmt(it.outTime) + " • Due " + (it.dueDate || "Not set") + (it.overdue ? " • OVERDUE" : ""), "OUT", "warn"));
      }
      setStatus("Ready");
    }).catch(function(e){
      setStatus("Error");
      alert("Lookup gear error: " + (e.message || e));
    });
  }

  function lookupPass(passId){
    setStatus("Working…");
    return api("/api/lookup/pass", { passId: passId }).then(function(r){
      $("luPassResult").innerHTML = "";
      var items = r.items || [];
      if(items.length === 0){
        $("luPassResult").appendChild(renderItemRow("Pass " + passId, "No items OUT", "OK", "good"));
        $("luReturnAll").disabled = true;
      } else {
        $("luPassResult").appendChild(renderItemRow("Pass " + passId, items.length + " item(s) OUT", "PASS", "warn"));
        for(var i=0;i<items.length;i++){
          var it = items[i];
          $("luPassResult").appendChild(renderItemRow(it.gearId, "OUT at " + fmt(it.outTime) + " • Rental " + it.rentalId + " • Due " + (it.dueDate || "Not set") + (it.overdue ? " • OVERDUE" : ""), "OUT", "warn"));
        }
        $("luReturnAll").disabled = false;
        // store for button
        $("luReturnAll").setAttribute("data-pass", passId);
      }
      setStatus("Ready");
    }).catch(function(e){
      setStatus("Error");
      alert("Lookup pass error: " + (e.message || e));
    });
  }

  function renderCheckout(passId, openRentals, items){
    $("coActivePass").textContent = passId || "—";
    $("coActiveRental").textContent = state.activeRentalId || "—";

    $("coNewRental").disabled = !passId;
    $("coGear").disabled = !(passId && state.activeRentalId);
    $("coClearGear").disabled = !(passId && state.activeRentalId);
    $("coDone").disabled = !passId;

    var list = $("coOpenRentals");
    list.innerHTML = "";
    if(!passId){
      list.appendChild(renderItemRow("Scan a pass", "Open rentals will appear here", "WAITING", "warn"));
    } else if(!openRentals || openRentals.length === 0){
      list.appendChild(renderItemRow("No open rentals", "Use New Rental to start", "NONE", "warn"));
    } else {
      for(var i=0;i<openRentals.length;i++){
        (function(r){
          var rid = r.id || r.rentalId;
          var isActive = (rid === state.activeRentalId);
          var row = renderItemRow("Rental " + rid, "OUT since " + fmt(r.outTime) + " • Due " + (r.dueDate || "Not set"), isActive ? "ACTIVE" : "OPEN", isActive ? "good" : "warn");
          row.style.cursor = "pointer";
          row.onclick = function(){
            state.activeRentalId = rid;
            $("coActiveRental").textContent = rid;
            setStatus("Working…");
            loadItemsForRental(rid).then(function(items2){
              renderItems(items2);
              setStatus("Ready");
              refreshStats();
              $("coGear").focus();
            });
          };
          list.appendChild(row);
        })(openRentals[i]);
      }
    }

    renderItems(items || []);
  }

  function renderItems(items){
    $("coOutCount").textContent = String((items && items.length) ? items.length : 0);
    var itemsEl = $("coItems");
    itemsEl.innerHTML = "";
    if(!state.activeRentalId){
      itemsEl.appendChild(renderItemRow("No active rental", "Scan a pass to start", "WAITING", "warn"));
      return;
    }
    if(!items || items.length === 0){
      itemsEl.appendChild(renderItemRow("No items scanned yet", "Scan gear to add it", "EMPTY", "warn"));
      return;
    }
    for(var i=0;i<items.length;i++){
      var it = items[i];
      itemsEl.appendChild(renderItemRow(it.gearId, "OUT at " + fmt(it.outTime) + " • Pass " + it.passId, "OUT", "good"));
    }
  }

  function bindTabs(){
    var btns = document.querySelectorAll(".tab");
    for(var i=0;i<btns.length;i++){
      (function(btn){
        btn.addEventListener("click", function(){
          setTab(btn.getAttribute("data-tab"));
        });
      })(btns[i]);
    }
  }

  function onEnter(inputEl, handler){
    inputEl.addEventListener("keydown", function(e){
      if(e.key === "Enter"){
        e.preventDefault();
        var value = inputEl.value.trim();
        if(!value) return;
        handler(value);
      }
    });
  }

  

function showPinModal() {
  return new Promise(function(resolve){
    var m = $("pinModal");
    var input = $("pinInput");
    var btn = $("pinGo");
    var err = $("pinErr");

    function showError(msg){
      err.style.display = "block";
      err.textContent = msg;
    }
    function hideError(){
      err.style.display = "none";
      err.textContent = "";
    }

    function cleanup(){
      btn.onclick = null;
      input.onkeydown = null;
      m.classList.remove("show");
      document.querySelectorAll("body > header, body > nav, body > main, body > footer").forEach(element => element.inert = false);
    }

    function attempt(){
      hideError();
      var pin = (input.value || "").trim();
      if(!/^\d{4}$/.test(pin)){ showError("Enter all four digits."); input.focus(); return; }
      setToken(pin);
      setStatus("Verifying PIN…");
      api("/api/health").then(function(){
        cleanup();
        setStatus("Ready");
        resolve(true);
      }).catch(function(e){
        clearToken();
        setStatus("Locked");
        showError("PIN rejected or API unreachable. " + (e && e.message ? e.message : ""));

      });
    }

    btn.onclick = attempt;
    input.onkeydown = function(e){
      if(e.key === "Enter"){ e.preventDefault(); attempt(); }
    };

    function paintPin() {
      input.value = input.value.replace(/[^0-9]/g, '');
      const cursor = Math.min(input.selectionStart ?? input.value.length, 3);
      m.querySelectorAll('.pin-boxes span').forEach((box, index) => {
        box.textContent = index < input.value.length ? '●' : '';
        box.classList.toggle('cursor', index === cursor);
      });
    }
    input.oninput = paintPin;
    input.onselectionchange = paintPin;
    input.value = "";
    paintPin();
    hideError();
    m.classList.add("show");
    document.querySelectorAll("body > header, body > nav, body > main, body > footer").forEach(element => element.inert = true);
    setTimeout(function(){ try{ input.focus(); }catch(e){} }, 50);
  });
}

function ensureLoggedIn() {
  // A location change always starts a new sign-in, even when shops share a PIN.
  clearToken();
  return showPinModal();
}


async function selectLocation(){
  locations=await api('/api/locations');
  var lockedShopId = sessionStorage.getItem('rental-lock-shop');
  sessionStorage.removeItem('rental-lock-shop');
  var lockedShop = locations.shops.find(shop => shop.id === lockedShopId);
  if (lockedShop) {
    shopId = lockedShop.id;
    var resort = locations.resorts.find(item => item.id === lockedShop.resortId);
    $('selectedLocation').textContent = [resort?.name, lockedShop.name].filter(Boolean).join(' · ');
    $('locationModal').classList.remove('show');
    return;
  }
  return new Promise(resolve=>{
    function resorts(){
      $('locationTitle').textContent='Select a resort';$('locationChoices').replaceChildren();
      locations.resorts.forEach(resort=>{
        var b=document.createElement('button');b.textContent=resort.name;b.className='primary';
        b.onclick=()=>{
          $('locationTitle').textContent=resort.name+' — Select a shop';$('locationChoices').replaceChildren();
          locations.shops.filter(s=>s.resortId===resort.id).forEach(shop=>{
            var c=document.createElement('button');c.textContent=shop.name;c.className='primary';
            c.onclick=()=>{shopId=shop.id;$('selectedLocation').textContent=resort.name+' · '+shop.name;$('locationModal').classList.remove('show');document.querySelectorAll('body > header, body > nav, body > main').forEach(e=>e.inert=false);resolve();};
            $('locationChoices').appendChild(c);
          });
          var back=document.createElement('button');back.textContent='Back to resorts';back.onclick=resorts;$('locationChoices').appendChild(back);
        };
        $('locationChoices').appendChild(b);
      });
    }
    document.querySelectorAll('body > header, body > nav, body > main').forEach(e=>e.inert=true);resorts();
  });
}
function animateScreens() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function enter(element, from, duration = 150) {
      if (reduced.matches || !element.animate) return;
      element.animate([{opacity: 0, transform: from}, {opacity: 1, transform: 'none'}],
        {duration, easing: 'ease-out'});
    }
    function press(event) {
      const control = event.target.closest?.('button, a[href], input[type="checkbox"], [role="button"]');
      if (!control || control.matches(':disabled') || reduced.matches || !control.animate) return;
      control.animate([{scale:'1'}, {scale:'.96'}, {scale:'1'}], {duration:145, easing:'ease-out'});
    }
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('click', event => { if (event.detail === 0) press(event); }, true);
    const choices = $('locationChoices');
    new MutationObserver(() => enter(choices, 'translateY(4px)')).observe(choices, {childList:true});
    function reveal(element) {
      if (!element.matches('.panel.active, .modal.show, dialog[open]')) return;
      const target = element.querySelector('.modal-card') || element;
      if (element.id === 'locationModal' || element.id === 'appMenuDialog') {
        const trigger = $('appMenu').getBoundingClientRect();
        const box = target.getBoundingClientRect();
        enter(target, `translate(${trigger.right - box.right}px, ${trigger.top - box.top}px) scale(.25)`, 200);
      } else {
        enter(target, 'translateY(5px)');
      }
    }
    for (const element of document.querySelectorAll('.panel, .modal, .app-dialog')) {
      new MutationObserver(() => reveal(element)).observe(element, {attributes:true, attributeFilter:['class','open']});
    }
    reveal($('locationModal'));
}
function init(){
    animateScreens();
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      function outsideDialog(event) {
        const dialog=event.target;
        if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return null;
        const box=dialog.getBoundingClientRect();
        return event.clientX<box.left || event.clientX>box.right ||
          event.clientY<box.top || event.clientY>box.bottom ? dialog : null;
      }
      let pressedOutside;
      document.addEventListener('pointerdown',event=>{pressedOutside=outsideDialog(event);});
      document.addEventListener('click',event=>{
        const dialog=outsideDialog(event);
        if(dialog && dialog===pressedOutside && dialog.dispatchEvent(new Event('cancel',{cancelable:true}))) dialog.close();
        pressedOutside=null;
      });
    }
    for (const gate of [$('locationModal'), $('pinModal')]) {
      gate.addEventListener('click', event=>{
        if(event.target!==gate)return;
        gate.classList.remove('show');
        $('resumeGate').hidden=false;
        const resume=$('resumeAccess');
        resume.textContent=gate.id==='pinModal'?'Enter shop PIN':'Choose resort and shop';
        resume.focus();
        resume.onclick=()=>{
          $('resumeGate').hidden=true;
          gate.classList.add('show');
          gate.querySelector('input,button')?.focus();
        };
      });
    }
    $('modal').onclick=event=>{if(event.target===$('modal'))$('modalNo').click();};
    const appMenu = $('appMenuDialog');
    $('appMenu').onclick = () => appMenu.showModal();
    $('openAbout').onclick = () => appMenu.close();
    $('lockApp').onclick = () => {
      clearToken();
      sessionStorage.setItem('rental-lock-shop', shopId);
      window.location.reload();
    };
    $('changeShop').onclick=()=>{clearToken();window.location.reload();};
    setStatus("Connecting…");
    bindTabs();
    detectApiBase()
      .then(function(){
        return selectLocation().then(ensureLoggedIn);
      })
      .then(function(ok){
        if(!ok){
          setStatus("Locked");
          return;
        }
        return refreshStats();
      })
      .then(function(){
        document.querySelector('.tab[aria-current="page"]')?.focus();
      })
      .catch(function(e){
        setStatus("API Error");
        alert("Backend not reachable: " + (e && e.message ? e.message : e));
      });

    
    onEnter($("coPass"), function(passId){
      $("coPass").value = "";
      checkoutPass(passId);
    });
    $("coClearPass").onclick = function(){ $("coPass").value=""; $("coPass").focus(); };

    $("coNewRental").onclick = function(){ newRentalSamePass(); };

    onEnter($("coGear"), function(gearId){
      $("coGear").value = "";
      addGear(gearId);
    });
    $("coClearGear").onclick = function(){ $("coGear").value=""; $("coGear").focus(); };
    $("coDone").onclick = reviewOrder;

    onEnter($("reScan"), function(code){
      $("reScan").value = "";
      returnScan(code);
    });
    $("reClear").onclick = function(){ $("reScan").value=""; $("reScan").focus(); };

    $("reReturnAll").onclick = function(){
      if(!state.returnContextPassId){ alert("Scan a pass first."); return; }
      var passId = state.returnContextPassId;
      confirmModal("Return ALL?", "Return all OUT items for pass <b>" + escapeHtml(passId) + "</b>?")
        .then(function(ok){ if(ok) returnAllForPass(passId); });
    };

    onEnter($("luGear"), function(gearId){
      $("luGear").value = "";
      lookupGear(gearId);
      $("luGear").focus();
    });
    $("luClear").onclick = function(){ $("luGear").value=""; $("luGear").focus(); };

    onEnter($("luPass"), function(passId){
      $("luPass").value = "";
      lookupPass(passId);
      $("luPass").focus();
    });
    $("luManagePass").onclick = function(){
      var pass = $("luPass").value.trim() || $("luReturnAll").getAttribute("data-pass");
      setTab("checkout");
      if(pass) checkoutPass(pass);
    };
    $("luPassClear").onclick = function(){ $("luPass").value=""; $("luPass").focus(); };

    $("luReturnAll").onclick = function(){
      var passId = $("luReturnAll").getAttribute("data-pass");
      if(!passId){ alert("Scan a pass first."); return; }
      confirmModal("Return ALL?", "Return all OUT items for pass <b>" + escapeHtml(passId) + "</b>?")
        .then(function(ok){ if(ok) returnAllForPass(passId).then(function(){ lookupPass(passId); }); });
    };

    initManagement();
    initPending();
  }


  var adminRequest=0, adminToken = '', adminOffset=0, inventoryPage=[], selected=new Map(), editing=null;
  function showError(e){ setStatus(e.message || String(e)); }
  function tomorrowDate(){ var d=new Date(); d.setDate(d.getDate()+1); return localDate(d); }
  function localDate(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  async function reviewOrder(){
    try {
      var result=await api('/api/rentals/detail',{rentalId:state.activeRentalId});
      $('reviewSummary').textContent='Pass '+result.rental.passId+' • Rental '+result.rental.id;
      $('reviewDue').value=result.rental.dueDate || tomorrowDate();
      $('reviewDue').min=localDate(new Date());
      $('reviewItems').replaceChildren();
      result.items.forEach(function(i){ $('reviewItems').appendChild(renderItemRow(i.gearId,[i.gearType,i.size].filter(Boolean).join(' • '),i.status,i.status==='OUT'?'warn':'good')); });
      $('finishRental').disabled=!result.items.some(i=>i.status==='OUT');
      setTab('review');
    } catch(e){showError(e);}
  }
  async function adminApi(path,body){
    var res=await fetch((API_BASE || '')+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+getToken(),'x-admin-token':adminToken,'x-shop-id':shopId,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
    if(!res.ok){ var err=await res.json(); if(res.status===403){$('editDialog').close();adminToken='';$('adminContent').hidden=true;} throw new Error(err.error || 'Request failed'); }
    return res;
  }
  function button(label,fn){ var b=document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=()=>Promise.resolve().then(fn).catch(showError); return b; }
  var inventoryRequest=0, inventorySearchTimer;
  async function loadInventory(){
    var request=++inventoryRequest,query=$('inventoryQuery').value.trim();
    $('inventoryFeedback').textContent='Searching…';
    $('selectPage').disabled=true;
    var r={items:[]};
    try {
      let batch;
      do {
        batch=await api('/api/inventory/search',{q:query,offset:r.items.length,limit:200});
        if(request!==inventoryRequest)return;
        r.items.push(...batch.items);
      } while(batch.hasMore);
    }
    catch(e){if(request!==inventoryRequest)return;inventoryPage=[];selectionCount();$('inventoryRows').replaceChildren();$('inventoryFeedback').textContent='Search failed: '+(e.message||String(e))+'. Try Search again.';throw e;}
    if(request!==inventoryRequest)return;
    inventoryPage=r.items;
    var location=$('selectedLocation').textContent;
    const source=document.createElement('em');
    source.textContent=location;
    const prefix=r.items.length?'Showing '+r.items.length+(r.items.length===1?' item in ':' items in '):query?'No matches in ':'No equipment is assigned to ';
    const suffix=r.items.length?(query?' matching “'+query+'”.':'.'):query?'. Try another barcode, type, or size, or clear the search.':'. Add inventory here or change shops.';
    $('inventoryFeedback').replaceChildren(prefix,source,suffix);
    $('inventoryRows').replaceChildren();
    r.items.forEach(function(i){
      var row=renderItemRow(i.gearId,[i.gearType,i.size].filter(Boolean).join(' • '),i.checkedOut?'Checked out':i.status==='ACTIVE'?'Available':i.status,i.status==='ACTIVE'&&!i.checkedOut?'good':'warn');
      var check=document.createElement('input'); check.type='checkbox';check.checked=selected.has(i.gearId);check.setAttribute('aria-label','Select '+i.gearId);
      check.onchange=()=>{if(check.checked) selected.set(i.gearId,i); else selected.delete(i.gearId); selectionCount();};
      const sheet=document.createElement('label');
      sheet.className='sheet-choice';
      sheet.title='Select '+i.gearId+' for label printing';
      sheet.innerHTML='<svg class="ant-icon" aria-hidden="true"><use href="./vendor/ant-icons.svg#sheet"/></svg>';
      sheet.prepend(check);
      row.prepend(sheet);
      row.appendChild(iconButton('Print label','printer',()=>chooseLabels([i])));
      $('inventoryRows').appendChild(row);
    });
    if(!r.items.length) $('inventoryRows').textContent='No inventory matches.';
    $('selectPage').disabled=!r.items.length;
    selectionCount();
  }
  function iconButton(label,icon,action){
    const control=button(label,action);
    control.setAttribute('aria-label',label);
    control.title=label;
    control.innerHTML='<svg class="ant-icon" aria-hidden="true"><use href="./vendor/ant-icons.svg#'+icon+'"/></svg>';
    return control;
  }
  let labelBatch=[];
  function chooseLabels(records){
    if(!records.length) return showError(new Error('Select at least one item.'));
    if(records.length>3000) return showError(new Error('Print up to 3,000 labels at a time.'));
    labelBatch=records.slice();
    $('labelQuantity').textContent=records.length+(records.length===1?' label':' labels');
    $('labelSettings').showModal();
  }
  function selectionCount(){
    const matches=inventoryPage.filter(item=>selected.has(item.gearId)).length;
    $('selectPage').checked=matches>0 && matches===inventoryPage.length;
    $('selectPage').indeterminate=matches>0 && matches<inventoryPage.length;
    $('selectedCount').textContent=selected.size+(selected.size===1?' label selected':' labels selected'); }
  async function printLabels(records,mode){
    if(!records.length) throw new Error('Select at least one item.');
    var offset=mode==='sheet'?Number($('labelOffset').value):0;
    if(!Number.isInteger(offset)||offset<0||offset>29) throw new Error('Check skipped positions.');
    window.RentalLabels.preview(Array.from(new Map(records.map(i=>[i.gearId,i])).values()),{mode,copies:1,offset:mode==='single'?0:offset});
  }
  async function loadRecords(){
    const request=++adminRequest;
    var table=$('adminTable').value;
    const query=$('adminSearch').value.trim().toLowerCase();
    const pageStart=adminOffset;
    const hiddenFields=['rentalId','itemId','gearSize','eolDate','endOfLifeDate'];
    let r;
    if (query) {
      const matches=[];
      let offset=0, batch;
      do {
        batch=await (await adminApi('/api/admin/records?table='+table+'&limit=200&offset='+offset)).json();
        if(request!==adminRequest || !adminToken)return;
        matches.push(...batch.records.filter(row=>Object.entries(row).some(([key,value])=>
          !hiddenFields.includes(key) && value!=null && String(value).toLowerCase().includes(query))));
        offset+=batch.records.length;
      } while(batch.hasMore && matches.length<=pageStart+50);
      r={records:matches.slice(pageStart,pageStart+50),hasMore:matches.length>pageStart+50};
    } else {
      r=await (await adminApi('/api/admin/records?table='+table+'&offset='+pageStart)).json();
    }
    if(request!==adminRequest || !adminToken)return;
    $('adminRecords').replaceChildren();
    var cols=r.records.length?Object.keys(r.records[0]).filter(k=>!hiddenFields.includes(k)):[];
    var head=document.createElement('tr'); cols.concat('Actions').forEach(c=>{var th=document.createElement('th');th.textContent=({serialNumber:'Serial number',acquisitionYear:'Acquisition year',shopId:'Shop ID',shopName:'Shop name',id:'Record ID',passId:'Guest pass',outTime:'Checked out',closedTime:'Closed',dueDate:'Due date',gearId:'Barcode',gearType:'Type',updatedAt:'Updated',returnTime:'Returned',equipmentStatus:'Service status'})[c] || c.charAt(0).toUpperCase()+c.slice(1);head.appendChild(th);});$('adminRecords').appendChild(head);
    r.records.forEach(function(row){
      var tr=document.createElement('tr');cols.forEach(c=>{var td=document.createElement('td');td.textContent=row[c]==null?'—':String(row[c]);tr.appendChild(td);});
      var actions=document.createElement('td');actions.appendChild(iconButton('Edit','edit',()=>editRecord(table,row)));
      if(table==='items'&&row.status==='OUT') actions.appendChild(button('Return item',async()=>{if(await confirmModal('Return item',escapeHtml(row.gearId)+' will be returned.')){await adminApi('/api/admin/returnItem',{id:row.id});await loadRecords();await refreshStats();}}));
      if(table==='rentals'&&row.status==='OUT') actions.appendChild(button('Close empty rental',async()=>{await adminApi('/api/admin/closeRental',{id:row.id});await loadRecords();await refreshStats();}));
      if(['inventory','items','rentals'].includes(table)) actions.appendChild(iconButton('Delete','delete',async()=>{
        var id=row.gearId&&table==='inventory'?row.gearId:row.id;
        var detail=table==='rentals'?'This also deletes its returned item history.':table==='inventory'?'Existing rental history will be kept.':'This removes this returned item from rental history.';
        if(!await confirmModal('Delete record?',escapeHtml(id)+'<br>'+detail+' This cannot be undone.')) return;
        await adminApi('/api/admin/delete',{table,id});selected.delete(row.gearId);selectionCount();$('editDialog').close();editing=null;adminOffset=0;await loadRecords();await refreshStats();setStatus('Record deleted');
      }));
      tr.appendChild(actions);$('adminRecords').appendChild(tr);
    });
    $('adminPrev').disabled=adminOffset===0;$('adminNext').disabled=!r.hasMore;$('adminPage').textContent=' Page '+(adminOffset/50+1)+' ';
    $('databaseStats').textContent=r.records.length+(r.records.length===1?' record':' records')+' on this page';
    $('adminContent').hidden=false;
  }
  function editRecord(table,row){
    editing={table,row};$('recordFields').replaceChildren();
    var names=table==='inventory'?['gearId','gearType','size','acquisitionYear','status','shopId','notes']:table==='rentals'?['dueDate','notes']:table==='items'?['notes']:['value'];
    names.forEach(function(name){
      var label=document.createElement('label');label.textContent=name==='acquisitionYear'?'Acquisition year':name;
      var choices=name==='shopId'?locations.shops.map(s=>s.id):name==='gearType'?['Ski','Snowboard','Ski Boot','Snowboard Boot','Boot','Pole','Helmet','Other']:name==='status'?['ACTIVE','REPAIR','RETIRED','LOST']:null;
      var input=document.createElement(choices?'select':name==='notes'?'textarea':'input');input.name=name;
      if(choices)choices.forEach(v=>{var o=document.createElement('option');o.value=v;o.textContent=name==='shopId'?locations.shops.find(s=>s.id===v).name:v;input.appendChild(o);});
      if(name==='acquisitionYear'){input.inputMode='numeric';input.maxLength=4;input.pattern='[1-9][0-9]{3}';}
      if(name==='dueDate') input.type='date';
      input.value=row[name] || '';if(name==='gearId') input.readOnly=true;label.appendChild(input);$('recordFields').appendChild(label);
    });
    $('editError').textContent='';
    $('editDialog').showModal();
  }
  async function download(path,filename){
    var res=await adminApi(path);var blob=await res.blob(),url=URL.createObjectURL(blob);var a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  let draft, pendingOffset = 0, pendingRequest = 0, pendingBusy = false;
  const drafts = (operation, body = {}) => api('/api/pending/'+operation,body);

  async function loadPending(){
    const request = ++pendingRequest;
    const result = await drafts('list',{offset:pendingOffset});
    if (request !== pendingRequest) return;
    if (!result.rentals.length && pendingOffset > 0){
      pendingOffset -= 50;
      return loadPending();
    }
    $('pendingPrev').disabled = pendingOffset === 0;
    $('pendingNext').disabled = !result.hasMore;
    $('pendingList').replaceChildren();
    if (!result.rentals.length) $('pendingList').textContent = 'No pending rentals';
    for (const rental of result.rentals){
      const row = document.createElement('div');
      row.className = 'pending-row';
      const label = document.createElement('span');
      label.textContent = rental.guestName+' · '+rental.gear.length+(rental.gear.length===1?' item':' items');
      const open = document.createElement('button');
      open.textContent = 'Open';
      open.setAttribute('aria-label','Open rental for '+rental.guestName);
      open.onclick = () => runPending(open,async()=>{
        draft = (await drafts('detail',{id:rental.id})).rental;
        showDraft();
      });
      row.append(label,open);
      $('pendingList').append(row);
    }
  }

  async function runPending(button, action){
    if (pendingBusy) return;
    pendingBusy = button.disabled = true;
    try { await action(); }
    catch (error) { showError(error); }
    finally { pendingBusy = button.disabled = false; }
  }

  function showDraft(focus = true){
    $('pendingGuest').textContent = draft.guestName+' · Equipment assignment';
    $('pendingGear').replaceChildren();
    if (!draft.gear.length) $('pendingGear').textContent = 'No equipment assigned';
    for (const code of draft.gear){
      const row = document.createElement('div'), remove = document.createElement('button');
      row.className = 'pending-row';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label','Remove '+code);
      remove.onclick = () => runPending(remove,async()=>{
        draft = (await drafts('remove',{id:draft.id,revision:draft.revision,gearId:code})).rental;
        showDraft();
        setStatus('Equipment removed');
      });
      const label = document.createElement('span');
      label.textContent = code;
      row.append(label,remove);
      $('pendingGear').append(row);
    }
    $('pendingReview').disabled = !draft.gear.length;
    setTab('pending-equipment');
    if (focus) $('pendingAdd').elements.gearId.focus();
  }

  function initPending(){
    for (const [id,tab] of Object.entries({overviewNew:'new',overviewReturn:'return',overviewPending:'pending',pendingNew:'new',pendingBack:'pending'})){
      $(id).onclick = () => setTab(tab);
    }
    $('pendingPrev').onclick = () => {pendingOffset -= 50;loadPending().catch(showError);};
    $('pendingNext').onclick = () => {pendingOffset += 50;loadPending().catch(showError);};
    $('pendingCreate').onsubmit = event => {
      event.preventDefault();
      const form = event.currentTarget, values = Object.fromEntries(new FormData(form));
      runPending(form.querySelector('button'),async()=>{
        await drafts('create',values);
        form.reset();
        pendingOffset = 0;
        setTab('pending');
        $('pendingNew').focus();
        setStatus('Pending rental saved');
        void refreshStats();
      });
    };
    $('pendingAdd').onsubmit = event => {
      event.preventDefault();
      const form = event.currentTarget;
      runPending(form.querySelector('button'),async()=>{
        draft = (await drafts('add',{id:draft.id,revision:draft.revision,gearId:form.elements.gearId.value})).rental;
        form.reset();
        showDraft();
        setStatus('Equipment added');
      });
    };
    $('pendingReview').onclick = () => {
      $('pendingSummary').textContent = draft.guestName+' · '+draft.gear.length+(draft.gear.length===1?' item':' items');
      $('pendingReviewGear').replaceChildren(...draft.gear.map(code=>{
        const item = document.createElement('li');item.textContent = code;return item;
      }));
      $('pendingFinish').elements.dueDate.value = draft.dueDate;
      setTab('pending-review');
      $('pendingReviewTitle').focus();
    };
    $('pendingEdit').onclick = () => showDraft();
    $('pendingDiscard').onclick = () => runPending($('pendingDiscard'),async()=>{
      if (!await confirmModal('Discard this pending rental?', 'The pending rental will be removed.')) return;
      await drafts('discard',{id:draft.id,revision:draft.revision});
      draft = null;
      setTab('pending');
      setStatus('Pending rental discarded');
      void refreshStats();
    });
    $('pendingFinish').onsubmit = event => {
      event.preventDefault();
      const form = event.currentTarget;
      runPending(form.querySelector('button'),async()=>{
        await drafts('finish',{id:draft.id,revision:draft.revision,dueDate:form.elements.dueDate.value});
        draft = null;
        setTab('pending');
        $('pendingNew').focus();
        setStatus('Rental activated');
        void refreshStats();
      });
    };
  }
  function initManagement(){
    $("returnAgain").onclick=()=>setTab("return"); $("returnDone").onclick=()=>setTab("dashboard");
    $('scanMore').onclick=()=>setTab('checkout');$('addedDone').onclick=reviewOrder;$('reviewBack').onclick=()=>setTab('checkout');
    $('finishRental').onclick=async function(){
      this.disabled=true;
      try{await api('/api/rentals/finish',{rentalId:state.activeRentalId,dueDate:$('reviewDue').value});state.activePassId=null;state.activeRentalId=null;renderCheckout(null,[],[]);setTab('checkout');setStatus('Rental saved');await refreshStats();}catch(e){showError(e);}finally{this.disabled=false;}
    };
    const inventoryForm=$('inventoryForm');
    function updateBarcode(){
      const {gearType,size,serialNumber}=inventoryForm.elements;
      const barcode=inventoryBarcode(shopId,gearType.value,size.value,serialNumber.value);
      const end=inventoryForm.elements.endSerial;
      const last=inventoryBarcode(shopId,gearType.value,size.value,end.value);
      const count=Number(end.value)-Number(serialNumber.value)+1;
      end.setCustomValidity(!end.disabled && end.value && count<1?'Last serial must be at least the first serial.':'');
      $('barcodeText').value=end.disabled?barcode:barcode && last && count>0?barcode+' – '+last+' ('+count+' items)':'';
      size.setCustomValidity(size.value && !inventoryBarcode(shopId,gearType.value,size.value,'001') ? 'Use a size such as 160, 26.5 or XL.' : '');
      return barcode;
    }
    inventoryForm.addEventListener('input',updateBarcode);
    inventoryForm.addEventListener('reset',()=>{$('barcodeText').value=''; inventoryForm.elements.size.setCustomValidity('');});
    const createButton=inventoryForm.querySelector('button');
    document.querySelector('.entry-mode').onchange=()=>{
      const batch=$('batchMode').checked;
      $('endSerialField').hidden=inventoryForm.elements.endSerial.disabled=!batch;
      $('inventoryNotes').hidden=inventoryForm.elements.notes.disabled=batch;
      $('createPrintBatch').hidden=!batch;
      $('serialLabel').textContent=batch?'First serial number':'Serial number';
      createButton.textContent=batch?'Create batch':'Create item';
      updateBarcode();
    };
    inventoryForm.onsubmit=async event=>{
      event.preventDefault();
      if(createButton.disabled)return;
      const printBatch=event.submitter===$('createPrintBatch');
      createButton.disabled=$('createPrintBatch').disabled=true;
      const values=Object.fromEntries(new FormData(inventoryForm));
      const batch=$('batchMode').checked;
      const feedback=$('inventoryCreateStatus');
      feedback.textContent=batch?'Creating batch…':'Creating item…';
      try {
        const result=await api(batch?'/api/inventory/batch':'/api/inventory/create',values);
        setStatus(batch?'Created '+result.created+' inventory items':'Created '+result.gearId);
        if(batch && printBatch){
          const labels=Array.from({length:result.created},(_,index)=>({
            gearId:inventoryBarcode(shopId,values.gearType,values.size,String(Number(values.serialNumber)+index)),
            gearType:values.gearType,size:values.size
          }));
          chooseLabels(labels);
        }
        inventoryForm.reset();
        feedback.textContent=batch?'Created '+result.created+' inventory items.':'Created '+result.gearId+'.';
        updateBarcode();
        await loadInventory();
      } catch(error){feedback.textContent=error.message;showError(error);} finally {createButton.disabled=$('createPrintBatch').disabled=false;}
    };
    function searchInventory(){clearTimeout(inventorySearchTimer);loadInventory().catch(showError);}
    $('inventorySearch').onclick=searchInventory;
    $('inventoryQuery').oninput=()=>{++inventoryRequest;$('selectPage').disabled=true;clearTimeout(inventorySearchTimer);inventorySearchTimer=setTimeout(searchInventory,250);};
    $('inventoryQuery').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchInventory();}};
    $('clearInventorySearch').onclick=()=>{$('inventoryQuery').value='';$('inventoryQuery').focus();searchInventory();};
    $('selectPage').onchange=event=>{
      const checked=event.target.checked;
      inventoryPage.forEach(item=>{
        if(checked)selected.set(item.gearId,item);
        else selected.delete(item.gearId);
      });
      $('inventoryRows').querySelectorAll('input[type=checkbox]').forEach(box=>{box.checked=checked;});
      selectionCount();
    };
    $('labelMode').onchange=()=>{$('labelOffsetWrap').hidden=$('labelMode').value!=='sheet';};
    $('printSelected').onclick=()=>chooseLabels(Array.from(selected.values()));
    $('cancelLabels').onclick=()=>$('labelSettings').close();
    $('labelSettingsForm').onsubmit=async event=>{
      event.preventDefault();
      $('labelSettings').close();
      try {await printLabels(labelBatch,$('labelMode').value);} catch(error){showError(error);}
    };
    $('adminLogin').onsubmit=async e=>{e.preventDefault();adminToken=$('adminKey').value;$('adminKey').value='';adminOffset=0;try{await loadRecords();setStatus('Database unlocked');}catch(e){showError(e);}};
    const exportToggle=$('exportToggle'), exportOptions=$('exportOptions');
    function toggleExports(open){
      exportOptions.hidden=!open;
      exportToggle.setAttribute('aria-expanded',String(open));
    }
    exportToggle.onclick=()=>toggleExports(exportOptions.hidden);
    document.addEventListener('click',event=>{
      if(!exportToggle.contains(event.target))toggleExports(false);
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && !exportOptions.hidden){toggleExports(false);exportToggle.focus();}
    });
    $('recordsSearchForm').onsubmit=event=>{
      event.preventDefault();clearTimeout(searchTimer);adminOffset=0;loadRecords().catch(showError);
    };
    let searchTimer;
    $('adminSearch').oninput=()=>{
      clearTimeout(searchTimer);
      ++adminRequest;
      adminOffset=0;
      $('adminPrev').disabled=$('adminNext').disabled=true;
      $('databaseStats').textContent='Searching…';
      searchTimer=setTimeout(()=>loadRecords().catch(showError),200);
    };
    $('adminLock').onclick=()=>{clearTimeout(searchTimer);++adminRequest;$('adminSearch').value='';adminToken='';$('adminContent').hidden=true;$('adminRecords').replaceChildren();$('editDialog').close();editing=null;setStatus('Database locked');};
    $('adminTable').onchange=()=>{clearTimeout(searchTimer);$('adminSearch').value='';adminOffset=0;$('editDialog').close();loadRecords().catch(showError);};
    $('adminRefresh').onclick=()=>loadRecords().catch(showError);$('adminPrev').onclick=()=>{adminOffset-=50;loadRecords().catch(showError);};$('adminNext').onclick=()=>{adminOffset+=50;loadRecords().catch(showError);};
    const editor=$('recordEditor'), dialog=$('editDialog');
    const save=editor.querySelector('button.primary');
    dialog.oncancel=event=>{if(save.disabled) event.preventDefault();};
    dialog.onclose=()=>{editing=null;};
    editor.onsubmit=async event=>{
      event.preventDefault();
      if(save.disabled || !editing)return;
      save.disabled=$('cancelEdit').disabled=true;
      $('editError').textContent='';
      try {
        await adminApi('/api/admin/update',{table:editing.table,id:editing.row.id||editing.row.key,record:Object.fromEntries(new FormData(editor))});
        dialog.close();
        await loadRecords();
        setStatus('Changes saved');
      } catch(error) {
        $('editError').textContent=error.message;
        showError(error);
      } finally {save.disabled=$('cancelEdit').disabled=false;}
    };
    $('cancelEdit').onclick=()=>dialog.close();
    $('exJson').onclick=()=>download('/api/export.json','rental-backup.json').catch(showError);$('exCsv').onclick=()=>download('/api/export.csv','rental-items.csv').catch(showError);
  }

  window.addEventListener("load", init);
})();
