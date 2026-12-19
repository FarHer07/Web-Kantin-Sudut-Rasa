(function () {
  "use strict";

  const CART_KEY = "kantin_cart";
  const ORDERS_KEY = "kantin_orders";
  const THEME_KEY = "kantin_theme";
  const CUSTOMER_KEY = "kantin_customer";
  const NOTES_KEY = "kantin_notes";
  const MENU_OVERRIDES_KEY = "kantin_menu_overrides";
  const TENANT_KEY = "kantin_selected_tenant";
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
    if (!menuCache) {
      const response = await fetch("./menu.json");
      if (!response.ok) throw new Error("Data menu tidak dapat dimuat");
      menuCache = await response.json();
    }
    const overrides = ambilOverrideMenu();
    const data = JSON.parse(JSON.stringify(menuCache));
    data.tenants.forEach((tenant) => {
      const override = overrides[tenant.id] || {};
      const deleted = override.hapus || [];
      tenant.menu = tenant.menu
        .filter((menu) => !deleted.includes(menu.id))
        .map((menu) => ({
          ...menu,
          tersedia: menu.tersedia !== false,
          ...(override.ubah && override.ubah[menu.id] ? override.ubah[menu.id] : {})
        }));
      (override.tambah || []).forEach((menu) => tenant.menu.push({ tersedia: true, ...menu }));
    });
    return data;
  }

  function ambilOverrideMenu() {
    return read(MENU_OVERRIDES_KEY, {});
  }

  function simpanOverrideMenu(overrides) {
    write(MENU_OVERRIDES_KEY, overrides);
  }

  function ubahMenuTenan(tenantId, menuId, perubahan) {
    const overrides = ambilOverrideMenu();
    overrides[tenantId] = overrides[tenantId] || { ubah: {}, hapus: [], tambah: [] };
    const tenantOverride = overrides[tenantId];
    const added = (tenantOverride.tambah || []).find((menu) => menu.id === menuId);
    if (added) Object.assign(added, perubahan);
    else {
      tenantOverride.ubah = tenantOverride.ubah || {};
      tenantOverride.ubah[menuId] = { ...(tenantOverride.ubah[menuId] || {}), ...perubahan };
    }
    simpanOverrideMenu(overrides);
  }

  function tambahMenuTenan(tenantId, menu) {
    const overrides = ambilOverrideMenu();
    overrides[tenantId] = overrides[tenantId] || { ubah: {}, hapus: [], tambah: [] };
    overrides[tenantId].tambah = overrides[tenantId].tambah || [];
    overrides[tenantId].tambah.push({
      id: menu.id || tenantId + "-menu-" + Date.now(),
      nama: menu.nama,
      harga: Number(menu.harga),
      kategori: menu.kategori || "Lainnya",
      gambar: menu.gambar || "",
      tersedia: menu.tersedia !== false
    });
    simpanOverrideMenu(overrides);
  }

  function hapusMenuTenan(tenantId, menuId) {
    const overrides = ambilOverrideMenu();
    overrides[tenantId] = overrides[tenantId] || { ubah: {}, hapus: [], tambah: [] };
    const tenantOverride = overrides[tenantId];
    const addedIndex = (tenantOverride.tambah || []).findIndex((menu) => menu.id === menuId);
    if (addedIndex >= 0) tenantOverride.tambah.splice(addedIndex, 1);
    else {
      tenantOverride.hapus = tenantOverride.hapus || [];
      if (!tenantOverride.hapus.includes(menuId)) tenantOverride.hapus.push(menuId);
    }
    simpanOverrideMenu(overrides);
  }

  function ambilTenanTerpilih() {
    return read(TENANT_KEY, "");
  }

  function simpanTenanTerpilih(tenantId) {
    write(TENANT_KEY, tenantId);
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

  function ambilPelanggan() {
    return read(CUSTOMER_KEY, { nama: "", kontak: "" });
  }

  function simpanPelanggan(pelanggan) {
    write(CUSTOMER_KEY, pelanggan);
  }

  function ambilCatatan() {
    return read(NOTES_KEY, {});
  }

  function simpanCatatan(catatan) {
    write(NOTES_KEY, catatan);
  }

  function validasiPelanggan(pelanggan) {
    const nama = String(pelanggan && pelanggan.nama ? pelanggan.nama : "").trim();
    const kontak = String(pelanggan && pelanggan.kontak ? pelanggan.kontak : "").trim();
    if (nama.length < 2) return "Nama minimal 2 karakter";
    if (!kontak) return "Kontak wajib diisi";

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(kontak);
    const nomorTanpaSpasi = kontak.replace(/[ \-]/g, "");
    const nomorValid = /^(0|62|\+62)\d+$/.test(nomorTanpaSpasi);
    const jumlahDigit = nomorTanpaSpasi.replace(/\D/g, "").length;
    if (!emailValid && (!nomorValid || jumlahDigit < 9 || jumlahDigit > 14)) {
      return "Kontak harus berupa email valid atau nomor HP Indonesia";
    }
    return "";
  }

  function buatPesanan(metode, catatanTenan = {}) {
    const cart = ambilKeranjang();
    if (!cart.length) throw new Error("Keranjang masih kosong");

    const pelanggan = ambilPelanggan();
    const errorPelanggan = validasiPelanggan(pelanggan);
    if (errorPelanggan) throw new Error(errorPelanggan);
    pelanggan.nama = pelanggan.nama.trim();
    pelanggan.kontak = pelanggan.kontak.trim();
    const catatanTersimpan = ambilCatatan();

    const grouped = {};
    cart.forEach((item) => {
      if (!grouped[item.tenantId]) {
        grouped[item.tenantId] = {
          tenantId: item.tenantId,
          tenantNama: item.tenantNama,
          catatan: catatanTersimpan[item.tenantId] || catatanTenan[item.tenantId] || "",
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
      pelanggan: { nama: pelanggan.nama, kontak: pelanggan.kontak },
      tenan: Object.values(grouped)
    };
    const orders = ambilPesanan();
    orders.unshift(order);
    write(ORDERS_KEY, orders);
    simpanKeranjang([]);
    simpanCatatan({});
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
    order.dibayarPada = new Date().toISOString();
    order.tenan.forEach((tenant) => {
      tenant.status = "Dibayar";
    });
    perbaruiPesanan(order);
    return order;
  }

  function batalkanPesanan(orderId) {
    const order = ambilPesananById(orderId);
    if (!order) return null;
    // Status dibatalkan dipakai agar pesanan keluar dari daftar aktif kasir.
    order.statusBayar = "dibatalkan";
    order.dibatalkanPada = new Date().toISOString();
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
        return tenant ? {
          orderId: order.id,
          kode: order.kode,
          dibuatPada: order.dibuatPada,
          metode: order.metode,
          pelanggan: order.pelanggan || null,
          tenant
        } : null;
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

  function ambilPesananQrisMenunggu() {
    return ambilPesanan().filter((order) => order.metode === "qris" && order.statusBayar === "menunggu_bayar");
  }

  function ambilRiwayatTunaiHariIni() {
    const hariIni = new Date();
    const tanggalAwal = new Date(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate()).getTime();
    const besok = new Date(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate() + 1).getTime();
    return ambilPesanan().filter((order) => {
      if (order.metode !== "tunai" || order.statusBayar !== "dibayar") return false;
      const waktu = new Date(order.dibayarPada || order.dibuatPada).getTime();
      return waktu >= tanggalAwal && waktu < besok;
    });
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
    ambilPelanggan,
    simpanPelanggan,
    ambilCatatan,
    simpanCatatan,
    validasiPelanggan,
    buatPesanan,
    ambilPesanan,
    ambilPesananById,
    konfirmasiBayar,
    batalkanPesanan,
    ubahStatusTenan,
    ambilPesananTenan,
    simpanCatatanTenan,
    ambilPesananTunaiMenunggu,
    ambilPesananQrisMenunggu,
    ambilRiwayatTunaiHariIni,
    ambilTema,
    simpanTema,
    ambilOverrideMenu,
    simpanOverrideMenu,
    ubahMenuTenan,
    tambahMenuTenan,
    hapusMenuTenan,
    ambilTenanTerpilih,
    simpanTenanTerpilih
  };
})();
