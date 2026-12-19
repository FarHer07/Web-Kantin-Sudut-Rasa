(function () {
  "use strict";

  const D = window.KantinData;
  const app = document.getElementById("app");
  const header = document.getElementById("header");
  let tenants = [];
  let activeTenantId = "";
  let activeTab = "pesanan";
  let knownOrders = new Set();
  let initialized = false;
  let newOrders = new Set();
  let audioContext = null;

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[char]);
  }

  function formatRupiah(amount) {
    return "Rp " + new Intl.NumberFormat("id-ID").format(amount);
  }

  function applyTheme() {
    document.documentElement.dataset.theme = D.ambilTema();
  }

  function renderHeader() {
    applyTheme();
    // Header staf hanya menyediakan navigasi kembali, bukan tautan khusus pembeli.
    header.innerHTML = `<div class="container header-inner"><a class="brand" href="./index.html"><span class="brand-mark">KR</span><span>Kantin Sudut Rasa</span></a><div class="header-actions"><a class="ghost-button" style="display:grid;place-items:center" href="./index.html">Kembali ke utama</a><button class="icon-button" id="tenantTheme">Mode gelap</button></div></div>`;
    document.getElementById("tenantTheme").textContent = D.ambilTema() === "gelap" ? "Mode terang" : "Mode gelap";
    document.getElementById("tenantTheme").addEventListener("click", () => {
      D.simpanTema(D.ambilTema() === "gelap" ? "terang" : "gelap");
      applyTheme();
      renderHeader();
    });
  }

  function mainbeep() {
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.05;
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      setTimeout(() => oscillator.stop(), 180);
    } catch (error) {
      // Browser dapat memblokir bunyi sampai ada interaksi pengguna.
    }
  }

  function renderLogin() {
    const remembered = D.ambilTenanTerpilih();
    app.innerHTML = `<section class="tenant-login card"><h1>Masuk Tenan</h1><p class="muted">Pilih tenan dan masukkan PIN.</p><label>Tenan<select class="select" id="loginTenant">${tenants.map((tenant) => `<option value="${tenant.id}" ${tenant.id === remembered ? "selected" : ""}>${escapeHtml(tenant.nama)}</option>`).join("")}</select></label><label class="tenant-pin-label">PIN 4 digit<input class="field" id="loginPin" inputmode="numeric" maxlength="4" autocomplete="off" type="password"></label><button class="primary tenant-big" id="loginButton">Masuk</button><p class="muted tenant-demo-note">Demo PIN: kunci ini bukan autentikasi sungguhan. Untuk produksi harus memakai autentikasi server.</p></section>`;
    document.getElementById("loginButton").addEventListener("click", () => {
      const tenantId = document.getElementById("loginTenant").value;
      const tenant = tenants.find((item) => item.id === tenantId);
      if (document.getElementById("loginPin").value !== String(tenant.pin || "")) {
        alert("PIN salah.");
        return;
      }
      D.simpanTenanTerpilih(tenantId);
      activeTenantId = tenantId;
      if (audioContext) audioContext.resume();
      renderDashboard();
      refreshOrders();
    });
  }

  function renderDashboard() {
    const tenant = tenants.find((item) => item.id === activeTenantId);
    app.innerHTML = `<div class="tenant-top"><div><h1>${escapeHtml(tenant.nama)}</h1><p class="muted">Dasbor kios tenan</p></div><label>Ganti tenan<select class="select" id="tenantSelect">${tenants.map((item) => `<option value="${item.id}" ${item.id === activeTenantId ? "selected" : ""}>${escapeHtml(item.nama)}</option>`).join("")}</select></label></div><div class="tenant-tabs"><button data-tab="pesanan" class="tenant-tab">Papan pesanan</button><button data-tab="menu" class="tenant-tab">Kelola menu</button></div><div id="tenantSummary"></div><div id="tenantContent"></div>`;
    document.getElementById("tenantSelect").addEventListener("change", () => {
      activeTenantId = "";
      knownOrders = new Set();
      initialized = false;
      renderLogin();
    });
    app.querySelectorAll(".tenant-tab").forEach((button) => {
      button.classList.toggle("active", button.dataset.tab === activeTab);
      button.addEventListener("click", () => {
        activeTab = button.dataset.tab;
        app.querySelectorAll(".tenant-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === activeTab));
        refreshContent();
      });
    });
  }

  function subtotalTenant(tenant) {
    return tenant.item.reduce((total, item) => total + item.harga * item.qty, 0);
  }

  function todayKey() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 10);
  }

  function refreshOrders() {
    if (!activeTenantId) return;
    const rows = D.ambilPesananTenan(activeTenantId);
    const ids = new Set(rows.map((row) => row.orderId));
    if (!initialized) {
      knownOrders = ids;
      initialized = true;
    } else {
      let hasNewOrder = false;
      ids.forEach((id) => {
        if (!knownOrders.has(id)) {
          newOrders.add(id);
          hasNewOrder = true;
        }
      });
      if (hasNewOrder) mainbeep();
      knownOrders = ids;
    }
    refreshContent();
  }

  function refreshContent() {
    if (activeTab === "menu") renderMenuManager();
    else renderBoard();
  }

  function tenantStatus(status) {
    if (status === "Diproses") return "Diproses";
    if (status === "Siap") return "Siap";
    if (status === "Selesai") return "Selesai";
    return "Dibayar";
  }

  function renderBoard() {
    const rows = D.ambilPesananTenan(activeTenantId);
    const today = todayKey();
    const todayRows = rows.filter((row) => String(row.dibuatPada || "").slice(0, 10) === today);
    const activeRows = todayRows.filter((row) => tenantStatus(row.tenant.status) !== "Selesai");
    const revenue = todayRows.reduce((total, row) => total + subtotalTenant(row.tenant), 0);
    document.getElementById("tenantSummary").innerHTML = `<div class="tenant-summary"><div class="card"><strong>${todayRows.length}</strong><span>Pesanan hari ini</span></div><div class="card"><strong>${activeRows.length}</strong><span>Pesanan aktif</span></div><div class="card"><strong>${formatRupiah(revenue)}</strong><span>Pendapatan hari ini</span></div></div>`;
    const columns = [
      { title: "Baru", status: "Dibayar" },
      { title: "Diproses", status: "Diproses" },
      { title: "Siap diambil", status: "Siap" },
      { title: "Selesai", status: "Selesai" }
    ];
    document.getElementById("tenantContent").innerHTML = `<div class="tenant-board">${columns.map((column) => {
      let cards = todayRows
        .filter((row) => tenantStatus(row.tenant.status) === column.status)
        .sort((a, b) => new Date(b.dibuatPada) - new Date(a.dibuatPada));
      // Kolom selesai hanya menampilkan pesanan hari ini dan 10 pesanan terbaru.
      if (column.status === "Selesai") cards = cards.slice(0, 10);
      return `<section class="tenant-column"><h2>${column.title} <span>${cards.length}</span></h2>${cards.map((row) => cardHtml(row)).join("") || '<p class="muted tenant-empty">Tidak ada pesanan</p>'}</section>`;
    }).join("")}</div>`;
    document.querySelectorAll(".tenant-new").forEach((badge) => {
      badge.addEventListener("click", () => {
        newOrders.delete(badge.dataset.order);
        badge.remove();
      });
    });
    document.querySelectorAll(".tenant-status-button").forEach((button) => {
      button.addEventListener("click", () => {
        D.ubahStatusTenan(button.dataset.order, activeTenantId, button.dataset.status);
        refreshOrders();
      });
    });
  }

  function cardHtml(row) {
    const status = tenantStatus(row.tenant.status);
    const next = status === "Dibayar" ? ["Diproses", "Proses"] : status === "Diproses" ? ["Siap", "Siap"] : status === "Siap" ? ["Selesai", "Selesai"] : null;
    const time = row.dibuatPada ? new Date(row.dibuatPada).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-";
    return `<article class="card tenant-order">${newOrders.has(row.orderId) ? `<button class="tenant-new" data-order="${row.orderId}">BARU</button>` : ""}<div class="tenant-order-head"><strong>${escapeHtml(row.kode)}</strong><span class="muted">${escapeHtml(time)}</span></div><div class="tenant-items">${row.tenant.item.map((item) => `<div>${escapeHtml(item.nama)} <strong>x${item.qty}</strong></div>`).join("")}</div>${row.tenant.catatan ? `<p class="tenant-note"><strong>Catatan:</strong> ${escapeHtml(row.tenant.catatan)}</p>` : ""}<div class="tenant-subtotal">Subtotal ${formatRupiah(subtotalTenant(row.tenant))}</div>${next ? `<button class="primary tenant-big tenant-status-button" data-order="${row.orderId}" data-status="${next[0]}">${next[1]}</button>` : ""}</article>`;
  }

  async function renderMenuManager() {
    const data = await D.getMenu();
    const tenant = data.tenants.find((item) => item.id === activeTenantId);
    document.getElementById("tenantSummary").innerHTML = "";
    document.getElementById("tenantContent").innerHTML = `<div class="tenant-menu-toolbar"><button class="primary tenant-big" id="addMenu">Tambah menu</button></div><div class="tenant-menu-list menu-grid">${tenant.menu.map((menu) => `<article class="card menu-card tenant-menu-row ${menu.tersedia === false ? "menu-habis" : ""}">
      ${menu.gambar ? `<img class="card-cover menu-card-photo" src="${menu.gambar}" alt="${escapeHtml(menu.nama)}" loading="lazy" onerror="this.outerHTML='<div class=&quot;card-cover menu-card-photo menu-photo-fallback&quot; role=&quot;img&quot; aria-label=&quot;Foto tidak tersedia&quot;><span>${escapeHtml(menu.nama.charAt(0).toUpperCase())}</span></div>'">` : `<div class="card-cover menu-card-photo menu-photo-fallback" role="img" aria-label="Foto ${escapeHtml(menu.nama)} tidak tersedia"><span>${escapeHtml(menu.nama.charAt(0).toUpperCase())}</span></div>`}
      <div class="card-body"><span class="badge">${escapeHtml(menu.kategori)}</span><h3>${escapeHtml(menu.nama)}</h3><strong>${formatRupiah(menu.harga)}</strong><div class="tenant-menu-actions"><button class="secondary menu-toggle" data-id="${menu.id}">${menu.tersedia === false ? "Tersedia" : "Habis"}</button><button class="secondary menu-price" data-id="${menu.id}">Ubah harga</button><button class="danger-button menu-delete" data-id="${menu.id}">Hapus</button></div></div>
    </article>`).join("")}</div>`;
    document.getElementById("addMenu").addEventListener("click", async () => {
      const nama = prompt("Nama menu:");
      if (!nama) return;
      const harga = prompt("Harga menu:", "10000");
      if (harga === null || !Number(harga)) return;
      D.tambahMenuTenan(activeTenantId, { nama: nama.trim(), harga: Number(harga), kategori: "Lainnya" });
      renderMenuManager();
    });
    document.querySelectorAll(".menu-toggle").forEach((button) => {
      button.addEventListener("click", async () => {
        const dataNow = await D.getMenu();
        const tenantNow = dataNow.tenants.find((item) => item.id === activeTenantId);
        const menu = tenantNow.menu.find((item) => item.id === button.dataset.id);
        D.ubahMenuTenan(activeTenantId, menu.id, { tersedia: menu.tersedia === false });
        renderMenuManager();
      });
    });
    document.querySelectorAll(".menu-price").forEach((button) => {
      button.addEventListener("click", async () => {
        const dataNow = await D.getMenu();
        const tenantNow = dataNow.tenants.find((item) => item.id === activeTenantId);
        const menu = tenantNow.menu.find((item) => item.id === button.dataset.id);
        const harga = prompt("Harga baru:", menu.harga);
        if (harga !== null && Number(harga) > 0) {
          D.ubahMenuTenan(activeTenantId, menu.id, { harga: Number(harga) });
          renderMenuManager();
        }
      });
    });
    document.querySelectorAll(".menu-delete").forEach((button) => {
      button.addEventListener("click", () => {
        if (confirm("Hapus menu ini?")) {
          D.hapusMenuTenan(activeTenantId, button.dataset.id);
          renderMenuManager();
        }
      });
    });
  }

  async function start() {
    renderHeader();
    const menu = await D.getMenu();
    tenants = menu.tenants;
    renderLogin();
  }

  window.addEventListener("storage", () => {
    if (activeTenantId) refreshOrders();
  });
  setInterval(() => {
    if (activeTenantId) refreshOrders();
  }, 3000);

  start().catch(() => {
    app.innerHTML = '<div class="card empty">Data menu gagal dimuat. Jalankan lewat Live Server.</div>';
  });
})();
