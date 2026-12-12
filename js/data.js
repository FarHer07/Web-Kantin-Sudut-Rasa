(function () {
  "use strict";

  const CART_KEY = "kantin_cart";
  const ORDERS_KEY = "kantin_orders";
  const THEME_KEY = "kantin_theme";
  let menuCache = null;

  function read(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      console.error("Gagal membaca data lokal:", error);
      return fallback;
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  async function getMenu() {
    if (menuCache) return menuCache;
    const response = await fetch("./menu.json");
    if (!response.ok) throw new Error("Data menu tidak dapat dimuat");
    menuCache = await response.json();
    return menuCache;
  }

  function ambilKeranjang() {
    return read(CART_KEY, []);
  }

  function simpanKeranjang(items) {
    write(CART_KEY, items);
  }

  function tambahKeKeranjang(item, tenant) {
    const cart = ambilKeranjang();
    const found = cart.find((entry) => entry.id === item.id);
    if (found) found.qty += 1;
    else cart.push({ ...item, qty: 1, tenantId: tenant.id, tenantNama: tenant.nama });
    simpanKeranjang(cart);
  }

  function ubahQtyKeranjang(itemId, delta) {
    const cart = ambilKeranjang();
    const found = cart.find((entry) => entry.id === itemId);
    if (!found) return;
    found.qty += delta;
    const updated = found.qty > 0 ? cart : cart.filter((entry) => entry.id !== itemId);
    simpanKeranjang(updated);
  }

  function totalKeranjang() {
    return ambilKeranjang().reduce((total, item) => total + item.harga * item.qty, 0);
  }

  function jumlahKeranjang() {
    return ambilKeranjang().reduce((total, item) => total + item.qty, 0);
  }

  function buatPesanan(metode, catatanTenan = {}) {
    const cart = ambilKeranjang();
    if (!cart.length) throw new Error("Keranjang masih kosong");

    const grouped = {};
    cart.forEach((item) => {
      if (!grouped[item.tenantId]) {
        grouped[item.tenantId] = {
          tenantId: item.tenantId,
          tenantNama: item.tenantNama,
          catatan: catatanTenan[item.tenantId] || "",
          status: "Menunggu bayar",
          item: []
        };
      }
      grouped[item.tenantId].item.push({ id: item.id, nama: item.nama, harga: item.harga, qty: item.qty });
    });

    const order = {
      id: "ORD-" + Date.now(),
      kode: acakKode(),
      dibuatPada: new Date().toISOString(),
      metode,
      statusBayar: "menunggu_bayar",
      total: totalKeranjang(),
      tenan: Object.values(grouped)
    };
    const orders = ambilPesanan();
    orders.unshift(order);
    write(ORDERS_KEY, orders);
    simpanKeranjang([]);
    return order;
  }

  function acakKode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let kode = "";
    for (let i = 0; i < 4; i++) kode += chars[Math.floor(Math.random() * chars.length)];
    return kode;
  }

  function ambilPesanan() {
    return read(ORDERS_KEY, []);
  }

  function ambilPesananById(orderId) {
    return ambilPesanan().find((order) => order.id === orderId) || null;
  }

  function perbaruiPesanan(order) {
    const orders = ambilPesanan();
    const index = orders.findIndex((item) => item.id === order.id);
    if (index >= 0) {
      orders[index] = order;
      write(ORDERS_KEY, orders);
    }
  }

  function konfirmasiBayar(orderId) {
    const order = ambilPesananById(orderId);
    if (!order) return null;
    order.statusBayar = "dibayar";
    order.tenan.forEach((tenant) => {
      tenant.status = "Dibayar";
    });
    perbaruiPesanan(order);
    return order;
  }

  function ubahStatusTenan(orderId, tenantId, status) {
    const order = ambilPesananById(orderId);
    if (!order || order.statusBayar !== "dibayar") return null;
    const tenant = order.tenan.find((item) => item.tenantId === tenantId);
    if (tenant) {
      tenant.status = status;
      perbaruiPesanan(order);
    }
    return order;
  }

  function ambilPesananTenan(tenantId) {
    return ambilPesanan()
      .filter((order) => order.statusBayar === "dibayar")
      .map((order) => {
        const tenant = order.tenan.find((item) => item.tenantId === tenantId);
        return tenant ? { orderId: order.id, kode: order.kode, dibuatPada: order.dibuatPada, metode: order.metode, tenant } : null;
      })
      .filter(Boolean);
  }

  function simpanCatatanTenan(orderId, tenantId, catatan) {
    const order = ambilPesananById(orderId);
    if (!order) return;
    const tenant = order.tenan.find((item) => item.tenantId === tenantId);
    if (tenant) {
      tenant.catatan = catatan;
      perbaruiPesanan(order);
    }
  }

  function ambilPesananTunaiMenunggu() {
    return ambilPesanan().filter((order) => order.metode === "tunai" && order.statusBayar === "menunggu_bayar");
  }

  function ambilTema() {
    return read(THEME_KEY, "terang");
  }

  function simpanTema(theme) {
    write(THEME_KEY, theme);
  }

  window.KantinData = {
    getMenu,
    ambilKeranjang,
    simpanKeranjang,
    tambahKeKeranjang,
    ubahQtyKeranjang,
    totalKeranjang,
    jumlahKeranjang,
    buatPesanan,
    ambilPesanan,
    ambilPesananById,
    konfirmasiBayar,
    ubahStatusTenan,
    ambilPesananTenan,
    simpanCatatanTenan,
    ambilPesananTunaiMenunggu,
    ambilTema,
    simpanTema
  };
})();
