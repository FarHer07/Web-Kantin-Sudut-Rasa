(function () {
  "use strict";

  const D = window.KantinData;
  const app = document.getElementById("app");
  const header = document.getElementById("header");
  const page = document.body.dataset.page;
  let cartNotes = D.ambilCatatan();

  function formatRupiah(amount) {
    return "Rp " + new Intl.NumberFormat("id-ID").format(amount);
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[char]);
  }

  function pasangFotoMenu(slot, menu) {
    slot.replaceChildren();
    if (!menu.gambar) {
      const fallback = document.createElement("div");
      fallback.className = "card-cover menu-card-photo menu-photo-fallback";
      fallback.setAttribute("role", "img");
      fallback.setAttribute("aria-label", `Foto ${menu.nama} tidak tersedia`);
      fallback.textContent = String(menu.nama || "?").charAt(0).toUpperCase();
      slot.appendChild(fallback);
      return;
    }
    const image = document.createElement("img");
    image.className = "card-cover menu-card-photo";
    image.alt = menu.nama;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.onerror = () => pasangFotoMenu(slot, { ...menu, gambar: "" });
    image.src = menu.gambar;
    slot.appendChild(image);
  }

  function params() {
    return new URLSearchParams(window.location.search);
  }

  function applyTheme() {
    const theme = D.ambilTema();
    document.documentElement.dataset.theme = theme;
  }

  function renderHeader() {
    applyTheme();
    const isStaf = document.body.dataset.halaman === "staf";
    header.innerHTML = `
      <div class="container header-inner">
        <a class="brand" href="./index.html">
  <span class="brand-logos">
    <img class="brand-logo" src="https://sudutrasa.com/menu/logo-polsri.png" alt="Logo kiri">
    <img class="brand-logo" src="https://sudutrasa.com/menu/logo.png" alt="Logo Kantin Sudut Rasa">
  </span>
  <span>Kantin Sudut Rasa</span>
</a>
        <div class="header-actions">
          ${isStaf ? `<a class="ghost-button" style="display:grid;place-items:center" href="./index.html">Kembali ke utama</a>` : `<a class="ghost-button" style="display:grid;place-items:center" href="./status.html" title="Status pesanan">Pesanan</a>`}
          <button class="icon-button" id="themeToggle" aria-label="Ganti mode gelap">${D.ambilTema() === "gelap" ? "Terang" : "Gelap"}</button>
        </div>
      </div>`;
    document.getElementById("themeToggle").addEventListener("click", () => {
      const next = D.ambilTema() === "gelap" ? "terang" : "gelap";
      D.simpanTema(next);
      applyTheme();
      renderHeader();
    });
  }

  function renderFloatingCart() {
    const old = document.querySelector(".floating-cart");
    if (old) old.remove();
    // Keranjang pembeli tidak boleh dibuat pada halaman yang ditandai sebagai staf.
    if (document.body.dataset.halaman === "staf") return;
    if (!D.jumlahKeranjang()) return;
    const bar = document.createElement("div");
    bar.className = "floating-cart";
    bar.innerHTML = `<div class="container floating-cart-inner"><span class="floating-cart-copy"><strong>${D.jumlahKeranjang()} item • ${formatRupiah(D.totalKeranjang())}</strong><small>Lihat pesanan di keranjang</small></span><a class="floating-cart-link" href="./keranjang.html">Lihat keranjang</a></div>`;
    document.body.appendChild(bar);
  }

  function tampilkanToast(pesan) {
    let toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.textContent = pesan;
    toast.classList.add("show");
    window.clearTimeout(tampilkanToast.timer);
    tampilkanToast.timer = window.setTimeout(() => toast.classList.remove("show"), 1800);
  }

  window.addEventListener("storage", () => {
    renderFloatingCart();
    if (page === "cart") renderCart();
    if (page === "pay") renderPay();
    if (page === "cashier" && typeof window.kasirPerbarui === "function") window.kasirPerbarui();
    if (page === "tenant_staff") renderTenantStaff();
  });

  async function renderTenants() {
    app.innerHTML = `<div class="hero"><div><h1>Pilih tenan</h1><p class="muted">Pesan dari beberapa tenan dalam satu keranjang.</p></div></div><div class="grid" id="tenantGrid"></div>`;
    try {
      const data = await D.getMenu();
      const grid = document.getElementById("tenantGrid");
      grid.innerHTML = data.tenants.map((tenant) => `
        <a class="card tenant-card" href="./menu.html?tenant=${encodeURIComponent(tenant.id)}">
          ${tenant.gambar ? `<img class="card-cover tenant-card-image" src="${tenant.gambar}" alt="${escapeHtml(tenant.nama)}">` : ""}
          <div class="card-body">
            <div class="tenant-card-head"><span class="tenant-initial">${escapeHtml((tenant.nama || "?").charAt(0).toUpperCase())}</span><h3>${escapeHtml(tenant.nama)}</h3></div>
            <p class="muted">${escapeHtml(tenant.kategori)}</p>
            <div class="tenant-card-meta"><span class="badge open-badge">Buka</span><span class="muted">${tenant.menu.length} menu</span></div>
          </div>
        </a>`).join("");
    } catch (error) {
      app.innerHTML = `<div class="card empty">Menu gagal dimuat. Jalankan lewat Live Server agar file menu.json dapat dibaca.</div>`;
    }
  }

  async function renderMenu() {
    const tenantId = params().get("tenant");
    app.innerHTML = `<a class="back-link" href="./index.html">← Semua tenan</a><div id="menuContent"></div>`;
    try {
      const data = await D.getMenu();
      const tenant = data.tenants.find((item) => item.id === tenantId);
      if (!tenant) {
        document.getElementById("menuContent").innerHTML = `<div class="card empty">Tenan tidak ditemukan.</div>`;
        return;
      }
      document.getElementById("menuContent").innerHTML = `
        <div class="hero"><div><h1>${escapeHtml(tenant.nama)}</h1><p class="muted">${escapeHtml(tenant.kategori)}</p></div></div>
        <div class="toolbar">
          <input class="field" id="searchMenu" type="search" placeholder="Cari nama atau kategori menu">
          <select class="select" id="priceFilter">
            <option value="all">Semua harga</option>
            <option value="under15">Di bawah Rp 15.000</option>
            <option value="15to20">Rp 15.000 - Rp 20.000</option>
            <option value="over20">Di atas Rp 20.000</option>
          </select>
        </div>
        <div class="category-chips" id="categoryChips" aria-label="Kategori menu"></div>
        <div class="menu-grid" id="menuGrid"></div>`;
      const grid = document.getElementById("menuGrid");
      const search = document.getElementById("searchMenu");
      const filter = document.getElementById("priceFilter");
      const chips = document.getElementById("categoryChips");
      let kategoriAktif = "Semua";
      const kategori = ["Semua", ...new Set(tenant.menu.map((menu) => menu.kategori).filter(Boolean))];
      chips.innerHTML = kategori.map((nama) => `<button class="category-chip ${nama === "Semua" ? "active" : ""}" data-category="${escapeHtml(nama)}">${escapeHtml(nama)}</button>`).join("");
      chips.querySelectorAll(".category-chip").forEach((button) => {
        button.addEventListener("click", () => {
          kategoriAktif = button.dataset.category;
          chips.querySelectorAll(".category-chip").forEach((chip) => chip.classList.toggle("active", chip === button));
          draw();
        });
      });

      function menuControls(menu) {
        const cartItem = D.ambilKeranjang().find((item) => item.id === menu.id);
        if (!cartItem) return `<button class="primary add-button" data-id="${menu.id}">Tambah</button>`;
        return `<div class="qty-actions"><button class="menu-minus" data-id="${menu.id}" aria-label="Kurangi ${escapeHtml(menu.nama)}">−</button><strong>${cartItem.qty}</strong><button class="menu-plus" data-id="${menu.id}" aria-label="Tambah ${escapeHtml(menu.nama)}">+</button></div>`;
      }

      function draw() {
        const term = search.value.trim().toLowerCase();
        const range = filter.value;
        const menus = tenant.menu.filter((menu) => {
          const matchText = `${menu.nama} ${menu.kategori}`.toLowerCase().includes(term);
          const matchCategory = kategoriAktif === "Semua" || menu.kategori === kategoriAktif;
          const matchPrice = range === "all" ||
            (range === "under15" && menu.harga < 15000) ||
            (range === "15to20" && menu.harga >= 15000 && menu.harga <= 20000) ||
            (range === "over20" && menu.harga > 20000);
          return matchText && matchCategory && matchPrice;
        });
        // Susun kartu secara vertikal agar foto dan teks tetap konsisten.
        grid.innerHTML = menus.length ? menus.map((menu) => `
          <article class="card menu-card ${menu.tersedia === false ? "menu-habis" : ""}">
            <div class="menu-photo-slot" data-menu-photo="${escapeHtml(menu.id)}"></div>
            <div class="card-body">
              <span class="badge">${escapeHtml(menu.kategori)}</span>
              <h3>${escapeHtml(menu.nama)}</h3>
              <div class="menu-card-actions"><span class="price">${formatRupiah(menu.harga)}</span>${menu.tersedia === false ? `<button class="primary" disabled>Habis</button>` : menuControls(menu)}</div>
            </div>
          </article>`).join("") : `<div class="card empty" style="grid-column:1/-1"><span class="empty-icon">🔎</span><strong>Menu tidak ditemukan</strong><p class="muted">Coba kata kunci atau kategori lain.</p></div>`;
        grid.querySelectorAll("[data-menu-photo]").forEach((slot) => {
          pasangFotoMenu(slot, menus.find((menu) => String(menu.id) === slot.dataset.menuPhoto));
        });
        grid.querySelectorAll(".add-button").forEach((button) => {
          button.addEventListener("click", () => {
            const menu = tenant.menu.find((item) => item.id === button.dataset.id);
            D.tambahKeKeranjang(menu, tenant);
            renderFloatingCart();
            tampilkanToast(`${menu.nama} ditambahkan ke keranjang`);
            draw();
          });
        });
        grid.querySelectorAll(".menu-minus").forEach((button) => {
          button.addEventListener("click", () => {
            D.ubahQtyKeranjang(button.dataset.id, -1);
            renderFloatingCart();
            draw();
          });
        });
        grid.querySelectorAll(".menu-plus").forEach((button) => {
          button.addEventListener("click", () => {
            const menu = tenant.menu.find((item) => item.id === button.dataset.id);
            D.tambahKeKeranjang(menu, tenant);
            renderFloatingCart();
            tampilkanToast(`${menu.nama} ditambahkan ke keranjang`);
            draw();
          });
        });
      }
      search.addEventListener("input", draw);
      filter.addEventListener("change", draw);
      draw();
    } catch (error) {
      document.getElementById("menuContent").innerHTML = `<div class="card empty">Menu gagal dimuat.</div>`;
    }
  }

  function renderCart() {
    const cart = D.ambilKeranjang();
    if (!cart.length) {
      app.innerHTML = `<div class="card empty"><span class="empty-icon">🛒</span><h2>Keranjang masih kosong</h2><p class="muted">Pilih makanan dari satu atau beberapa tenan.</p><a class="primary" style="display:inline-grid;place-items:center" href="./index.html">Cari tenan</a></div>`;
      return;
    }
    const grouped = {};
    cart.forEach((item) => {
      if (!grouped[item.tenantId]) grouped[item.tenantId] = { nama: item.tenantNama, items: [] };
      grouped[item.tenantId].items.push(item);
    });
    app.innerHTML = `
      <a class="back-link" href="./index.html">← Tambah menu lain</a>
      <div class="hero"><div><h1>Keranjang</h1><p class="muted">${D.jumlahKeranjang()} item dari ${Object.keys(grouped).length} tenan</p></div></div>
      <div class="cart-layout">
        <div id="cartMain">
          <section class="card" id="customerSection">
            <div class="cart-tenant-head"><strong>Data pemesan</strong></div>
            <div class="form-grid">
              <div>
                <label class="muted" for="customerName">Nama</label>
                <input class="field mt" id="customerName" type="text" autocomplete="name" required value="${escapeHtml(D.ambilPelanggan().nama)}">
              </div>
              <div>
                <label class="muted" for="customerContact">No. HP atau email</label>
                <input class="field mt" id="customerContact" type="text" autocomplete="tel" required value="${escapeHtml(D.ambilPelanggan().kontak)}">
              </div>
            </div>
            <p class="form-error" id="customerError" aria-live="polite"></p>
          </section>
          <div id="cartGroups"></div>
        </div>
        <aside class="card summary">
          <h3>Ringkasan pesanan</h3>
          <div class="summary-row"><span>Jumlah item</span><strong>${D.jumlahKeranjang()}</strong></div>
          <div class="summary-row summary-total"><span>Total</span><span>${formatRupiah(D.totalKeranjang())}</span></div>
          <button class="primary" id="checkoutButton" style="width:100%;margin-top:12px">Lanjut bayar</button>
        </aside>
      </div>`;
    const groups = document.getElementById("cartGroups");
    groups.innerHTML = Object.entries(grouped).map(([tenantId, tenant]) => {
      const subtotal = tenant.items.reduce((sum, item) => sum + item.harga * item.qty, 0);
      return `<section class="card cart-tenant">
        <div class="cart-tenant-head"><strong>${escapeHtml(tenant.nama)}</strong><strong>${formatRupiah(subtotal)}</strong></div>
        ${tenant.items.map((item) => `
          <div class="cart-row">
            <div class="cart-thumb" data-cart-photo="${escapeHtml(item.id)}"></div>
            <div><strong>${escapeHtml(item.nama)}</strong><div class="muted">${formatRupiah(item.harga)}</div></div>
            <div class="qty-control">
              <button class="qty-button" data-id="${item.id}" data-delta="-1" aria-label="Kurangi ${escapeHtml(item.nama)}">−</button>
              <strong>${item.qty}</strong>
              <button class="qty-button" data-id="${item.id}" data-delta="1" aria-label="Tambah ${escapeHtml(item.nama)}">+</button>
            </div>
          </div>`).join("")}
        <div style="padding:12px 16px 16px">
          <label class="muted" for="note-${tenantId}">Catatan untuk tenan (opsional)</label>
          <textarea class="field mt" id="note-${tenantId}" data-tenant-note="${tenantId}" placeholder="Contoh: tidak pedas">${escapeHtml(cartNotes[tenantId] || "")}</textarea>
        </div>
      </section>`;
    }).join("");
    const cartItems = Object.values(grouped).flatMap((tenant) => tenant.items);
    groups.querySelectorAll("[data-cart-photo]").forEach((slot) => {
      const item = cartItems.find((menu) => String(menu.id) === slot.dataset.cartPhoto);
      slot.replaceChildren();
      if (item && item.gambar) {
        const image = document.createElement("img");
        image.className = "cart-thumb";
        image.alt = item.nama;
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";
        image.onerror = () => {
          slot.textContent = String(item.nama || "?").charAt(0).toUpperCase();
          slot.className = "cart-thumb menu-photo-fallback";
        };
        image.src = item.gambar;
        slot.appendChild(image);
      } else if (item) {
        slot.textContent = String(item.nama || "?").charAt(0).toUpperCase();
        slot.className = "cart-thumb menu-photo-fallback";
      }
    });
    groups.querySelectorAll(".qty-button").forEach((button) => {
      button.addEventListener("click", () => {
        D.ubahQtyKeranjang(button.dataset.id, Number(button.dataset.delta));
        renderFloatingCart();
        renderCart();
      });
    });
    groups.querySelectorAll("[data-tenant-note]").forEach((field) => {
      field.addEventListener("input", () => {
        cartNotes[field.dataset.tenantNote] = field.value;
        D.simpanCatatan(cartNotes);
      });
    });
    const customerName = document.getElementById("customerName");
    const customerContact = document.getElementById("customerContact");
    const customerError = document.getElementById("customerError");
    [customerName, customerContact].forEach((field) => {
      field.addEventListener("input", () => {
        D.simpanPelanggan({ nama: customerName.value, kontak: customerContact.value });
        customerError.textContent = "";
      });
    });
    document.getElementById("checkoutButton").addEventListener("click", () => {
      const pelanggan = { nama: customerName.value, kontak: customerContact.value };
      D.simpanPelanggan(pelanggan);
      const error = D.validasiPelanggan(pelanggan);
      if (error) {
        customerError.textContent = error;
        if (pelanggan.nama.trim().length < 2) customerName.focus();
        else customerContact.focus();
        return;
      }
      window.location.href = "./bayar.html";
    });
  }

  function renderPay() {
    const orderId = params().get("order");
    if (orderId) {
      const order = D.ambilPesananById(orderId);
      if (!order) {
        app.innerHTML = `<div class="card empty">Pesanan tidak ditemukan.</div>`;
        return;
      }
      if (order.metode === "qris") renderQris(order);
      else renderCash(order);
      return;
    }

    if (!D.ambilKeranjang().length) {
      app.innerHTML = `<div class="card empty"><span class="empty-icon">🛒</span><h2>Keranjang kosong</h2><p class="muted">Tambahkan menu favorit sebelum lanjut bayar.</p><a class="primary" style="display:inline-grid;place-items:center" href="./index.html">Pilih makanan</a></div>`;
      return;
    }
    app.innerHTML = `
      <a class="back-link" href="./keranjang.html">← Kembali ke keranjang</a>
      <div class="checkout-box">
        <h1>Pilih pembayaran</h1>
        <p class="muted">Satu pembayaran untuk seluruh pesanan dari semua tenan.</p>
        <div class="payment-grid">
          <button class="card payment-option selected" data-method="qris"><strong>QRIS</strong><p class="muted">Bayar dengan aplikasi pembayaran</p></button>
          <button class="card payment-option" data-method="tunai"><strong>Tunai di Kasir</strong><p class="muted">Tunjukkan kode pesanan</p></button>
        </div>
        <button class="primary mt" id="createOrder" style="width:100%">Buat Pesanan - ${formatRupiah(D.totalKeranjang())}</button>
      </div>`;
    let method = "qris";
    document.querySelectorAll(".payment-option").forEach((button) => {
      button.addEventListener("click", () => {
        document.querySelectorAll(".payment-option").forEach((item) => item.classList.remove("selected"));
        button.classList.add("selected");
        method = button.dataset.method;
      });
    });
    document.getElementById("createOrder").addEventListener("click", () => {
      try {
        const order = D.buatPesanan(method, cartNotes);
        window.location.href = `./bayar.html?order=${encodeURIComponent(order.id)}`;
      } catch (error) {
        alert(error.message);
      }
    });
  }

  function renderQris(order) {
    app.innerHTML = `
      <div class="checkout-box card" style="padding:20px">
        <span class="badge">Pembayaran QRIS Simulasi</span>
        <h1>Scan untuk membayar</h1>
        <p class="muted">Kode pesanan</p>
        <div class="order-code">${escapeHtml(order.kode)}</div>
        <div class="qr-box" id="qrcode"></div>
        <p>${escapeHtml(order.id)} • <strong>${formatRupiah(order.total)}</strong></p>
        <div class="countdown" id="countdown">05:00</div>
        <p class="muted">Simulasi waktu pembayaran</p>
        <button class="primary" id="paidButton" style="width:100%">Simulasi Sudah Bayar</button>
      </div>`;
    if (order.statusBayar === "dibayar") {
      document.getElementById("qrcode").innerHTML = `<strong>Sudah Dibayar</strong>`;
      document.getElementById("paidButton").textContent = "Lihat Status Pesanan";
    } else if (window.QRCode) {
      new QRCode(document.getElementById("qrcode"), {
        text: JSON.stringify({ kodePesanan: order.kode, orderId: order.id, nominal: order.total }),
        width: 220,
        height: 220
      });
    } else {
      document.getElementById("qrcode").innerHTML = `<strong>Kode: ${order.kode}</strong>`;
    }
    if (order.statusBayar !== "dibayar") startCountdown(order);
    document.getElementById("paidButton").addEventListener("click", () => {
      const updated = D.konfirmasiBayar(order.id);
      if (updated) window.location.href = `./status.html?order=${encodeURIComponent(order.id)}`;
    });
  }

  function startCountdown(order) {
    const el = document.getElementById("countdown");
    const end = new Date(order.dibuatPada).getTime() + 5 * 60 * 1000;
    function tick() {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      const min = String(Math.floor(left / 60)).padStart(2, "0");
      const sec = String(left % 60).padStart(2, "0");
      el.textContent = `${min}:${sec}`;
      if (!left) el.textContent = "Waktu habis";
    }
    tick();
    setInterval(tick, 1000);
  }

  function renderCash(order) {
    app.innerHTML = `
      <div class="checkout-box card" style="padding:20px">
        <span class="badge">Pembayaran Tunai</span>
        <h1>Tunjukkan kode ini ke kasir</h1>
        <div class="order-code">${escapeHtml(order.kode)}</div>
        <p>Nominal <strong>${formatRupiah(order.total)}</strong></p>
        <p class="muted">Status pesanan akan tetap menunggu sampai kasir mengonfirmasi pembayaran.</p>
        <a class="primary" style="display:inline-grid;place-items:center;width:100%" href="./status.html?order=${encodeURIComponent(order.id)}">Lihat Status Pesanan</a>
      </div>`;
  }

  function renderStatus() {
    function draw() {
      const orderId = params().get("order");
      let order = orderId ? D.ambilPesananById(orderId) : D.ambilPesanan()[0];
      if (!order) {
        app.innerHTML = `<div class="card empty"><span class="empty-icon">🍽️</span><h2>Belum ada pesanan</h2><p class="muted">Pesanan yang dibuat akan tampil di sini.</p><a class="primary" style="display:inline-grid;place-items:center" href="./index.html">Mulai pesan</a></div>`;
        return;
      }
      app.innerHTML = `
        <div class="hero"><div><h1>Status pesanan</h1><p class="muted">Kode ${escapeHtml(order.kode)}${order.pelanggan && order.pelanggan.nama ? ` • a.n. ${escapeHtml(order.pelanggan.nama)}` : ""} • ${escapeHtml(order.metode.toUpperCase())}</p></div></div>
        ${order.statusBayar === "menunggu_bayar" ? `<div class="card" style="padding:14px;margin-bottom:14px"><strong>Menunggu pembayaran</strong><span class="muted"> - Pesanan belum dikirim ke tenan.</span></div>` : ""}
        ${order.statusBayar === "dibatalkan" ? `<div class="card" style="padding:14px;margin-bottom:14px"><strong>Pesanan dibatalkan</strong></div>` : ""}
        ${order.tenan.map((tenant) => {
          const statuses = ["Dibayar", "Diproses", "Siap", "Selesai"];
          const statusIndex = statuses.indexOf(tenant.status === "Dibayar" ? "Dibayar" : tenant.status);
          const active = tenant.status === "Menunggu bayar" ? -1 : statusIndex;
          return `<section class="card status-card">
            <div class="card-body">
              <h3>${escapeHtml(tenant.tenantNama)}</h3>
              ${tenant.item.map((item) => `<p class="muted">${item.qty} × ${escapeHtml(item.nama)}</p>`).join("")}
              ${tenant.catatan ? `<p><strong>Catatan:</strong> ${escapeHtml(tenant.catatan)}</p>` : ""}
              <div class="status-stepper">${statuses.map((status, index) => `<div class="status-step ${index <= active ? "active" : ""}"><span class="status-dot">${index + 1}</span><span>${status}</span></div>`).join("")}</div>
            </div>
          </section>`;
        }).join("")}`;
    }
    draw();
    setInterval(draw, 3000);
  }

  function renderCashier() {
    let tabAktif = "aktif";
    app.innerHTML = `
      <div class="hero"><div><h1>Kasir</h1><p class="muted">Konfirmasi pembayaran tunai.</p></div></div>
      <div class="cashier-tabs" role="tablist">
        <button class="tenant-tab cashier-tab active" data-tab="aktif">Pesanan aktif</button>
        <button class="tenant-tab cashier-tab" data-tab="riwayat">Riwayat hari ini</button>
        <button class="tenant-tab cashier-tab" data-tab="qris">QRIS menunggu</button>
      </div>
      <input class="field" id="cashierSearch" type="search" placeholder="Cari kode atau nama pemesan">
      <div class="cashier-summary mt" id="cashierSummary"></div>
      <div class="card mt" id="cashierList"></div>
      <dialog class="cashier-dialog" id="cashierDialog"><div id="cashierDialogBody"></div></dialog>`;

    function jamMasuk(order) {
      return order.dibuatPada ? new Date(order.dibuatPada).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-";
    }

    function subtotalTenan(tenant) {
      return tenant.item.reduce((total, item) => total + item.harga * item.qty, 0);
    }

    function rincianPesanan(order) {
      return order.tenan.map((tenant) => `
        <section class="cashier-tenant">
          <div class="cashier-tenant-head"><strong>${escapeHtml(tenant.tenantNama)}</strong><strong>${formatRupiah(subtotalTenan(tenant))}</strong></div>
          ${tenant.item.map((item) => `<div class="cashier-item">${escapeHtml(item.nama)} <strong>x${item.qty}</strong></div>`).join("")}
          ${tenant.catatan ? `<div class="cashier-note"><strong>Catatan:</strong> ${escapeHtml(tenant.catatan)}</div>` : ""}
        </section>`).join("");
    }

    function dialogKonfirmasi(order, aksi) {
      const dialog = document.getElementById("cashierDialog");
      const adalahBatal = aksi === "batal";
      document.getElementById("cashierDialogBody").innerHTML = `
        <h2>${adalahBatal ? "Batalkan pesanan?" : "Konfirmasi pembayaran"}</h2>
        <p><strong>Kode:</strong> ${escapeHtml(order.kode)}</p>
        <p><strong>Nama pemesan:</strong> ${escapeHtml(order.pelanggan ? order.pelanggan.nama : "-")}</p>
        ${adalahBatal ? "" : `<p><strong>Total yang diterima:</strong> ${formatRupiah(order.total)}</p>`}
        <div class="cashier-dialog-actions">
          <button class="secondary" id="dialogCancel">Batal</button>
          <button class="${adalahBatal ? "danger-button" : "primary"}" id="dialogYes">${adalahBatal ? "Ya, batalkan pesanan" : "Ya, uang sudah diterima"}</button>
        </div>`;
      document.getElementById("dialogCancel").addEventListener("click", () => dialog.close());
      document.getElementById("dialogYes").addEventListener("click", () => {
        if (adalahBatal) D.batalkanPesanan(order.id);
        else D.konfirmasiBayar(order.id);
        dialog.close();
        draw();
      });
      dialog.showModal();
    }

    function draw() {
      const term = document.getElementById("cashierSearch").value.trim().toLowerCase();
      const search = (orders) => orders.filter((order) => {
        const kodeMatch = String(order.kode || "").toLowerCase().includes(term);
        const namaMatch = order.pelanggan && String(order.pelanggan.nama || "").toLowerCase().includes(term);
        return kodeMatch || namaMatch;
      });
      let orders = [];
      if (tabAktif === "aktif") orders = search(D.ambilPesananTunaiMenunggu());
      if (tabAktif === "qris") orders = search(D.ambilPesananQrisMenunggu());
      if (tabAktif === "riwayat") orders = search(D.ambilRiwayatTunaiHariIni());

      const summary = document.getElementById("cashierSummary");
      if (tabAktif === "riwayat") {
        const riwayat = D.ambilRiwayatTunaiHariIni();
        const total = riwayat.reduce((sum, order) => sum + order.total, 0);
        summary.innerHTML = `<div class="card"><strong>${riwayat.length}</strong><span>Pesanan dikonfirmasi</span></div><div class="card"><strong>${formatRupiah(total)}</strong><span>Total tunai diterima</span></div>`;
      } else {
        summary.innerHTML = "";
      }

      const list = document.getElementById("cashierList");
      list.innerHTML = orders.length ? orders.map((order) => `
        <article class="cashier-order">
          <div class="cashier-order-head">
            <div><strong>Kode ${escapeHtml(order.kode)}</strong><br><span class="muted">${escapeHtml(order.pelanggan ? order.pelanggan.nama : "-")} • ${jamMasuk(order)}</span></div>
            <strong>${formatRupiah(order.total)}</strong>
          </div>
          ${rincianPesanan(order)}
          ${tabAktif === "aktif" ? `<div class="cashier-actions"><button class="danger-button cancel-cash" data-id="${order.id}">Batalkan</button><button class="primary confirm-cash" data-id="${order.id}">Konfirmasi Bayar</button></div>` : ""}
        </article>`).join("") : `<div class="empty"><span class="empty-icon">📋</span><strong>${tabAktif === "qris" ? "Tidak ada pesanan QRIS yang menunggu." : tabAktif === "riwayat" ? "Belum ada riwayat hari ini." : "Tidak ada pesanan tunai yang menunggu."}</strong></div>`;
      list.querySelectorAll(".confirm-cash").forEach((button) => {
        button.addEventListener("click", () => {
          const order = D.ambilPesananById(button.dataset.id);
          if (order) dialogKonfirmasi(order, "bayar");
        });
      });
      list.querySelectorAll(".cancel-cash").forEach((button) => {
        button.addEventListener("click", () => {
          const order = D.ambilPesananById(button.dataset.id);
          if (order) dialogKonfirmasi(order, "batal");
        });
      });
    }
    app.querySelectorAll(".cashier-tab").forEach((button) => {
      button.addEventListener("click", () => {
        tabAktif = button.dataset.tab;
        app.querySelectorAll(".cashier-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
        draw();
      });
    });
    document.getElementById("cashierSearch").addEventListener("input", draw);
    window.kasirPerbarui = draw;
    // Pembaruan berkala menjaga daftar kasir tetap terbaru tanpa reload.
    setInterval(draw, 3000);
    draw();
  }

  async function renderTenantStaff() {
    app.innerHTML = `<div class="hero"><div><h1>Halaman Tenan</h1><p class="muted">Pesanan muncul setelah pembayaran dikonfirmasi.</p></div></div><div id="tenantStaffContent"></div>`;
    try {
      const data = await D.getMenu();
      document.getElementById("tenantStaffContent").innerHTML = `
        <select class="select" id="tenantSelect" style="max-width:360px">
          ${data.tenants.map((tenant) => `<option value="${tenant.id}">${escapeHtml(tenant.nama)}</option>`).join("")}
        </select>
        <div class="card mt" id="tenantOrderList"></div>`;
      const select = document.getElementById("tenantSelect");
      function draw() {
        const rows = D.ambilPesananTenan(select.value);
        const list = document.getElementById("tenantOrderList");
        list.innerHTML = rows.length ? rows.map((row) => {
          const tenant = row.tenant;
          const next = tenant.status === "Dibayar" ? "Diproses" : tenant.status === "Diproses" ? "Siap" : tenant.status === "Siap" ? "Selesai" : null;
          return `<div class="staff-row">
            <div><strong>${escapeHtml(row.kode)}</strong> <span class="badge">${escapeHtml(tenant.status)}</span>
              ${row.pelanggan && row.pelanggan.nama ? `<div class="muted">Pemesan: ${escapeHtml(row.pelanggan.nama)}</div>` : ""}
              ${tenant.item.map((item) => `<div class="muted">${item.qty} × ${escapeHtml(item.nama)}</div>`).join("")}
              ${tenant.catatan ? `<div><strong>Catatan:</strong> ${escapeHtml(tenant.catatan)}</div>` : ""}
            </div>
            ${next ? `<button class="primary tenant-status-button" data-order="${row.orderId}" data-tenant="${tenant.tenantId}" data-status="${next}">Ubah ke ${next}</button>` : `<span class="muted">Pesanan selesai</span>`}
          </div>`;
        }).join("") : `<div class="empty muted">Belum ada pesanan dibayar untuk tenan ini.</div>`;
        list.querySelectorAll(".tenant-status-button").forEach((button) => {
          button.addEventListener("click", () => {
            D.ubahStatusTenan(button.dataset.order, button.dataset.tenant, button.dataset.status);
            draw();
          });
        });
      }
      select.addEventListener("change", draw);
      draw();
    } catch (error) {
      document.getElementById("tenantStaffContent").innerHTML = `<div class="card empty">Data tenan gagal dimuat.</div>`;
    }
  }

  renderHeader();
  renderFloatingCart();
  if (page === "tenant") renderTenants();
  if (page === "menu") renderMenu();
  if (page === "cart") renderCart();
  if (page === "pay") renderPay();
  if (page === "status") renderStatus();
  if (page === "cashier") renderCashier();
  if (page === "tenant_staff") renderTenantStaff();
})()