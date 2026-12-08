
const $ = (id) => document.getElementById(id);

const entityLabels = {
  mahasiswa: "Mahasiswa",
  kendaraan: "Kendaraan",
  area_parkir: "Area Parkir",
  data_parkir: "Data Parkir"
};

let currentEntity = null;
let editingId = null;
let verifiedStudent = null;
let cached = {
  mahasiswa: [],
  kendaraan: [],
  area_parkir: []
};

// =========================================================================
// ParkirTULT Static Front-End Adapter for Vercel Deployment (Kelompok BeKawan)
// Menggunakan localStorage dengan data awal dari JSON ParkirTULT
// =========================================================================
const SEED_DATA = {
  mahasiswa: [{"id_mahasiswa": 1, "nim": "103012430061", "nama": "Dillah Emeylia Putri"}, {"id_mahasiswa": 2, "nim": "103012400012", "nama": "Nayla Ghumaisha"}, {"id_mahasiswa": 3, "nim": "1103012400127", "nama": "Fadhlurrahman Azra"}, {"id_mahasiswa": 4, "nim": "103012400267", "nama": "Gumilang Abdillah Rabbani"}, {"nim": "102012300001", "nama": "Abdul", "id_mahasiswa": 5}],
  kendaraan: [{"id_kendaraan": 1, "id_mahasiswa": 1, "nomor_polisi": "D 1234 TLT"}, {"id_kendaraan": 2, "id_mahasiswa": 2, "nomor_polisi": "D 5678 TLT"}, {"id_kendaraan": 3, "id_mahasiswa": 3, "nomor_polisi": "D 9012 TLT"}, {"id_kendaraan": 4, "id_mahasiswa": 4, "nomor_polisi": "BG 9393 BAY"}, {"id_mahasiswa": 5, "nomor_polisi": "B 1234 BAC", "id_kendaraan": 5}],
  area_parkir: [{"id_area": 1, "nama_area": "Area A", "kapasitas": 50}, {"id_area": 2, "nama_area": "Area B", "kapasitas": 40}, {"id_area": 3, "nama_area": "Area C", "kapasitas": 30}, {"nama_area": "atas", "kapasitas": 10, "id_area": 4}],
  data_parkir: [{"id_data": 1, "id_kendaraan": 1, "id_area": 1, "waktu_masuk": "2026-11-17T15:43:08+07:00", "waktu_keluar": "2026-11-17T15:47:44+07:00"}, {"id_data": 2, "id_kendaraan": 1, "id_area": 1, "waktu_masuk": "2026-11-17T15:48:25+07:00", "waktu_keluar": "2026-12-03T21:02:59", "nim": "103012430061", "status": "keluar"}, {"id_data": 3, "id_kendaraan": 3, "id_area": 1, "waktu_masuk": "2026-11-17T15:50:06+07:00", "waktu_keluar": null}, {"id_data": 4, "nim": "103012400267", "nama_mahasiswa": "Gumilang Abdillah Rabbani", "id_kendaraan": 4, "nomor_polisi": "BG 9393 BAY", "id_area": 1, "nama_area": "Area A", "waktu_masuk": "2026-12-03T21:03:28", "waktu_keluar": null, "status": "masuk"}, {"id_data": 5, "nim": "102012300001", "nama_mahasiswa": "Abdul", "id_kendaraan": 5, "nomor_polisi": "B 1234 BAC", "id_area": 1, "nama_area": "Area A", "waktu_masuk": "2026-12-03T21:06:55", "waktu_keluar": "2026-12-03T21:06:58", "status": "keluar"}, {"id_kendaraan": 2, "id_area": 1, "waktu_masuk": "2026-12-03T14:07:00.000Z", "id_data": 6, "waktu_keluar": "2026-12-03T21:08:11", "status": "keluar", "nim": "103012400012"}]
};

const ID_FIELDS = {
  mahasiswa: "id_mahasiswa",
  kendaraan: "id_kendaraan",
  area_parkir: "id_area",
  data_parkir: "id_data"
};

function initLocalStore() {
  for (const key of Object.keys(SEED_DATA)) {
    if (!localStorage.getItem("parkirtult_" + key)) {
      localStorage.setItem("parkirtult_" + key, JSON.stringify(SEED_DATA[key]));
    }
  }
}
initLocalStore();

function getStore(entity) {
  try {
    return JSON.parse(localStorage.getItem("parkirtult_" + entity) || "[]");
  } catch {
    return [];
  }
}

function setStore(entity, data) {
  localStorage.setItem("parkirtult_" + entity, JSON.stringify(data));
}

function nextStoreId(list, field) {
  return list.reduce((max, item) => Math.max(max, Number(item[field] || 0)), 0) + 1;
}

function enrichParkingRecords() {
  const mhs = getStore("mahasiswa");
  const knd = getStore("kendaraan");
  const area = getStore("area_parkir");
  const dp = getStore("data_parkir");

  return dp.map(item => {
    const veh = knd.find(k => Number(k.id_kendaraan) === Number(item.id_kendaraan));
    const stu = veh ? mhs.find(m => Number(m.id_mahasiswa) === Number(veh.id_mahasiswa)) : mhs.find(m => m.nim === item.nim);
    const ar = area.find(a => Number(a.id_area) === Number(item.id_area));
    return {
      ...item,
      nama_mahasiswa: item.nama_mahasiswa || (stu ? stu.nama : "Tidak diketahui"),
      nim: item.nim || (stu ? stu.nim : "-"),
      nomor_polisi: item.nomor_polisi || (veh ? veh.nomor_polisi : "-"),
      nama_area: item.nama_area || (ar ? ar.nama_area : "-")
    };
  }).sort((a, b) => Number(b.id_data) - Number(a.id_data));
}

async function api(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body ? JSON.parse(options.body) : null;
  const parsedUrl = new URL(url, window.location.origin);
  const path = parsedUrl.pathname;

  if (path === "/api/dashboard" && method === "GET") {
    const mhs = getStore("mahasiswa");
    const area = getStore("area_parkir");
    const dp = getStore("data_parkir");
    const active = dp.filter(d => !d.waktu_keluar && d.status !== "keluar");

    const areaStats = area.map(a => {
      const cap = Number(a.kapasitas || 0);
      const occ = active.filter(d => Number(d.id_area) === Number(a.id_area)).length;
      const avail = Math.max(0, cap - occ);
      const pct = cap > 0 ? Math.round((occ / cap) * 100) : 0;
      return { ...a, terisi: occ, tersedia: avail, persentase: pct };
    });

    const totalCap = areaStats.reduce((s, a) => s + Number(a.kapasitas || 0), 0);
    const totalOcc = areaStats.reduce((s, a) => s + a.terisi, 0);
    return {
      success: true,
      data: {
        total_kapasitas: totalCap,
        terisi: totalOcc,
        tersedia: Math.max(0, totalCap - totalOcc),
        mahasiswa: mhs.length,
        area: areaStats
      }
    };
  }

  if (path === "/api/riwayat" && method === "GET") {
    return { success: true, data: enrichParkingRecords() };
  }

  if (path === "/api/lookup/mahasiswa" && method === "GET") {
    const nim = parsedUrl.searchParams.get("nim") || "";
    const stu = getStore("mahasiswa").find(m => m.nim === nim);
    if (!stu) throw new Error("Mahasiswa dengan NIM tersebut tidak ditemukan.");
    const knd = getStore("kendaraan").filter(k => Number(k.id_mahasiswa) === Number(stu.id_mahasiswa));
    return { success: true, data: { mahasiswa: stu, kendaraan: knd } };
  }

  if (path === "/api/parkir/masuk" && method === "POST") {
    const dp = getStore("data_parkir");
    const knd = getStore("kendaraan").find(k => Number(k.id_kendaraan) === Number(body.id_kendaraan));
    const stu = getStore("mahasiswa").find(m => m.nim === body.nim);
    const ar = getStore("area_parkir").find(a => Number(a.id_area) === Number(body.id_area));
    const newRec = {
      id_data: nextStoreId(dp, "id_data"),
      nim: body.nim,
      nama_mahasiswa: stu ? stu.nama : "-",
      id_kendaraan: Number(body.id_kendaraan),
      nomor_polisi: knd ? knd.nomor_polisi : "-",
      id_area: Number(body.id_area),
      nama_area: ar ? ar.nama_area : "-",
      waktu_masuk: new Date().toISOString(),
      waktu_keluar: null,
      status: "masuk"
    };
    dp.push(newRec);
    setStore("data_parkir", dp);
    return { success: true, message: "Parkir masuk berhasil dicatat.", data: newRec };
  }

  if (path === "/api/parkir/keluar" && method === "POST") {
    const dp = getStore("data_parkir");
    const mhs = getStore("mahasiswa").find(m => m.nim === body.nim);
    const kndIds = mhs ? getStore("kendaraan").filter(k => Number(k.id_mahasiswa) === Number(mhs.id_mahasiswa)).map(k => Number(k.id_kendaraan)) : [];
    const idx = dp.findIndex(d => (!d.waktu_keluar && d.status !== "keluar") && (d.nim === body.nim || kndIds.includes(Number(d.id_kendaraan))));
    if (idx === -1) throw new Error("Tidak ada kendaraan aktif untuk NIM tersebut.");
    dp[idx].waktu_keluar = new Date().toISOString();
    dp[idx].status = "keluar";
    setStore("data_parkir", dp);
    return { success: true, message: "Parkir keluar berhasil dicatat.", data: dp[idx] };
  }

  const parts = path.replace(/^\/api\//, "").split("/");
  const entity = parts[0];
  const itemId = parts[1] ? Number(parts[1]) : null;
  if (!ID_FIELDS[entity]) throw new Error("Endpoint tidak ditemukan.");
  const idField = ID_FIELDS[entity];
  let list = getStore(entity);

  if (method === "GET") {
    if (entity === "data_parkir") return { success: true, data: enrichParkingRecords() };
    if (entity === "area_parkir") {
      const active = getStore("data_parkir").filter(d => !d.waktu_keluar && d.status !== "keluar");
      return {
        success: true,
        data: list.map(a => {
          const occ = active.filter(d => Number(d.id_area) === Number(a.id_area)).length;
          return { ...a, terisi: occ, tersedia: Math.max(0, Number(a.kapasitas || 0) - occ) };
        })
      };
    }
    if (entity === "kendaraan") {
      const mhs = getStore("mahasiswa");
      return {
        success: true,
        data: list.map(k => {
          const stu = mhs.find(m => Number(m.id_mahasiswa) === Number(k.id_mahasiswa));
          return { ...k, nama_mahasiswa: stu ? stu.nama : "-", nim: stu ? stu.nim : "-" };
        })
      };
    }
    return { success: true, data: list };
  }

  if (method === "POST") {
    const newItem = { ...body, [idField]: nextStoreId(list, idField) };
    list.push(newItem);
    setStore(entity, list);
    return { success: true, message: "Data berhasil ditambahkan.", data: newItem };
  }

  if (method === "PUT" && itemId !== null) {
    const idx = list.findIndex(i => Number(i[idField]) === itemId);
    if (idx === -1) throw new Error("Data tidak ditemukan.");
    list[idx] = { ...list[idx], ...body, [idField]: itemId };
    setStore(entity, list);
    return { success: true, message: "Data berhasil diperbarui.", data: list[idx] };
  }

  if (method === "DELETE" && itemId !== null) {
    list = list.filter(i => Number(i[idField]) !== itemId);
    setStore(entity, list);
    return { success: true, message: "Data berhasil dihapus." };
  }

  throw new Error("Metode tidak didukung.");
}

// Set nama user dari localStorage jika login
const savedUser = localStorage.getItem("parkirtult_active_user");
if (savedUser && document.getElementById("userName")) {
  document.getElementById("userName").textContent = savedUser;
  document.getElementById("userInitial").textContent = savedUser.charAt(0).toUpperCase();
}

function toast(message, type = "success") {
  const container = $("toastContainer");
  if (!container) {
    alert(message);
    return;
  }

  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "error" : ""}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => el.remove(), 3400);
}

function fmtDate(value) {
  if (!value) return "—";

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;

  return d.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function showPage(page) {
  document.querySelectorAll(".page").forEach(p =>
    p.classList.remove("active")
  );

  const target = $("page-" + page);
  if (target) target.classList.add("active");

  document.querySelectorAll(".nav-item").forEach(b =>
    b.classList.toggle("active", b.dataset.page === page)
  );

  $("breadcrumbPage").textContent =
    page === "area_parkir" ? "Area Parkir" :
    page === "data_parkir" ? "Data Parkir" :
    page === "profil_anggota" ? "Profil Anggota" :
    page.charAt(0).toUpperCase() + page.slice(1);

  $("sidebar").classList.remove("open");

  if (page === "dashboard") loadDashboard();
  if (page === "riwayat") loadHistory();

  if (["mahasiswa", "kendaraan", "area_parkir", "data_parkir"].includes(page)) {
    loadEntity(page);
  }
}

document.querySelectorAll("[data-page]").forEach(b =>
  b.addEventListener("click", () => showPage(b.dataset.page))
);

document.querySelectorAll("[data-goto]").forEach(b =>
  b.addEventListener("click", () => showPage(b.dataset.goto))
);

$("mobileMenu")?.addEventListener("click", () =>
  $("sidebar").classList.toggle("open")
);

if ($("todayDate")) {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}


// DASHBOARD
async function loadDashboard() {
  try {
    const [dash, history] = await Promise.all([
      api("/api/dashboard"),
      api("/api/riwayat")
    ]);

    const d = dash.data;

    $("totalCapacity").textContent = d.total_kapasitas;
    $("occupied").textContent = d.terisi;
    $("available").textContent = d.tersedia;
    $("studentCount").textContent = d.mahasiswa;

    $("areaCards").innerHTML = d.area.length
      ? d.area.map(a => `
        <div>
          <div class="area-row-top">
            <span class="area-name">${esc(a.nama_area)}</span>
            <span class="area-count">${a.terisi} / ${a.kapasitas} terisi</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(a.persentase, 100)}%"></div>
          </div>
          <div class="area-meta">
            ${a.tersedia} slot tersedia · ${a.persentase}% terpakai
          </div>
        </div>
      `).join("")
      : '<div class="empty-state">Belum ada area parkir.</div>';

    $("recentTable").innerHTML = history.data.slice(0, 5).map(row => `
      <tr>
        <td class="cell-main">${esc(row.nama_mahasiswa)}</td>
        <td>${esc(row.nim)}</td>
        <td>${esc(row.nomor_polisi)}</td>
        <td>${esc(row.nama_area)}</td>
        <td>${fmtDate(row.waktu_masuk)}</td>
        <td>
          <span class="status-badge ${row.waktu_keluar ? "done" : ""}">
            ${row.waktu_keluar ? "Selesai" : "Sedang Parkir"}
          </span>
        </td>
      </tr>
    `).join("") || `
      <tr><td colspan="6" class="empty-state">Belum ada aktivitas parkir.</td></tr>
    `;

  } catch (e) {
    toast(e.message, "error");
  }
}


// RIWAYAT
async function loadHistory() {
  try {
    const result = await api("/api/riwayat");

    $("historyTable").innerHTML = result.data.map(r => `
      <tr>
        <td>${r.id_data}</td>
        <td class="cell-main">${esc(r.nama_mahasiswa)}</td>
        <td>${esc(r.nim)}</td>
        <td>${esc(r.nomor_polisi)}</td>
        <td>${esc(r.nama_area)}</td>
        <td>${fmtDate(r.waktu_masuk)}</td>
        <td>${fmtDate(r.waktu_keluar)}</td>
        <td>
          <span class="status-badge ${r.waktu_keluar ? "done" : ""}">
            ${r.waktu_keluar ? "Selesai" : "Sedang Parkir"}
          </span>
        </td>
      </tr>
    `).join("") || `
      <tr><td colspan="8" class="empty-state">Belum ada riwayat parkir.</td></tr>
    `;

  } catch (e) {
    toast(e.message, "error");
  }
}

$("refreshHistory")?.addEventListener("click", loadHistory);


// DATA MASTER
async function loadEntity(entity) {
  try {
    const [rows, students, vehicles, areas] = await Promise.all([
      api(`/api/${entity}`),
      api("/api/mahasiswa"),
      api("/api/kendaraan"),
      api("/api/area_parkir")
    ]);

    cached = {
      mahasiswa: students.data,
      kendaraan: vehicles.data,
      area_parkir: areas.data
    };

    const data = rows.data;
    const body = $(entity + "Table");

    if (entity === "mahasiswa") {
      body.innerHTML = data.map(x => `
        <tr>
          <td>${x.id_mahasiswa}</td>
          <td>${esc(x.nim)}</td>
          <td class="cell-main">${esc(x.nama)}</td>
          ${actions(entity, x.id_mahasiswa)}
        </tr>
      `).join("");

    } else if (entity === "kendaraan") {
      body.innerHTML = data.map(x => {
        const s = cached.mahasiswa.find(
          m => Number(m.id_mahasiswa) === Number(x.id_mahasiswa)
        ) || {};

        return `
          <tr>
            <td>${x.id_kendaraan}</td>
            <td class="cell-main">${esc(s.nama || "-")}</td>
            <td>${esc(s.nim || "-")}</td>
            <td>${esc(x.nomor_polisi)}</td>
            ${actions(entity, x.id_kendaraan)}
          </tr>
        `;
      }).join("");

    } else if (entity === "area_parkir") {
      const dash = await api("/api/dashboard");

      body.innerHTML = data.map(x => {
        const a = dash.data.area.find(
          a => Number(a.id_area) === Number(x.id_area)
        ) || {};

        return `
          <tr>
            <td>${x.id_area}</td>
            <td class="cell-main">${esc(x.nama_area)}</td>
            <td>${x.kapasitas}</td>
            <td>${a.terisi || 0}</td>
            <td>${a.tersedia ?? x.kapasitas}</td>
            ${actions(entity, x.id_area)}
          </tr>
        `;
      }).join("");

    } else {
      const history = await api("/api/riwayat");

      body.innerHTML = history.data.map(x => `
        <tr>
          <td>${x.id_data}</td>
          <td>${esc(x.nomor_polisi)}</td>
          <td>${esc(x.nama_area)}</td>
          <td>${fmtDate(x.waktu_masuk)}</td>
          <td>${fmtDate(x.waktu_keluar)}</td>
          <td>
            <span class="status-badge ${x.waktu_keluar ? "done" : ""}">
              ${x.waktu_keluar ? "Selesai" : "Aktif"}
            </span>
          </td>
          ${actions(entity, x.id_data, !x.waktu_keluar)}
        </tr>
      `).join("");
    }

    if (!data.length) {
      body.innerHTML = `
        <tr>
          <td colspan="7" class="empty-state">
            Belum ada data ${entityLabels[entity].toLowerCase()}.
          </td>
        </tr>
      `;
    }

  } catch (e) {
    toast(e.message, "error");
  }
}


function actions(entity, id, active = false) {
  if (entity === "data_parkir" && active) {
    return `
      <td>
        <div class="action-buttons">
          <button class="icon-btn" onclick="finishParking(${id})">Keluar</button>
          <button class="icon-btn delete" onclick="deleteRow('${entity}',${id})">Hapus</button>
        </div>
      </td>
    `;
  }

  return `
    <td>
      <div class="action-buttons">
        <button class="icon-btn" onclick="editRow('${entity}',${id})">Edit</button>
        <button class="icon-btn delete" onclick="deleteRow('${entity}',${id})">Hapus</button>
      </div>
    </td>
  `;
}


// MODAL
const modal = $("modalBackdrop");

function openModal(entity, row = null) {
  currentEntity = entity;

  const keys = {
    mahasiswa: "id_mahasiswa",
    kendaraan: "id_kendaraan",
    area_parkir: "id_area",
    data_parkir: "id_data"
  };

  editingId = row ? row[keys[entity]] : null;

  $("modalTitle").textContent =
    `${row ? "Edit" : "Tambah"} ${entityLabels[entity]}`;

  const input = (name, label, value = "", type = "text", extra = "") => `
    <label>${label}</label>
    <input name="${name}" type="${type}" value="${esc(value)}" ${extra} required>
  `;

  let fields = "";

  if (entity === "mahasiswa") {
    fields =
      input("nim", "NIM", row?.nim || "") +
      input("nama", "Nama Lengkap", row?.nama || "");
  }

  if (entity === "kendaraan") {
    fields = `
      <label>Pemilik Mahasiswa</label>
      <select name="id_mahasiswa" required>
        ${cached.mahasiswa.map(s => `
          <option value="${s.id_mahasiswa}"
            ${Number(row?.id_mahasiswa) === Number(s.id_mahasiswa) ? "selected" : ""}>
            ${esc(s.nim)} — ${esc(s.nama)}
          </option>
        `).join("")}
      </select>
    ` + input("nomor_polisi", "Nomor Polisi", row?.nomor_polisi || "");
  }

  if (entity === "area_parkir") {
    fields =
      input("nama_area", "Nama Area", row?.nama_area || "") +
      input("kapasitas", "Kapasitas", row?.kapasitas ?? "", "number", 'min="1"');
  }

  if (entity === "data_parkir") {
    fields = `
      <label>Kendaraan</label>
      <select name="id_kendaraan" required>
        ${cached.kendaraan.map(v => {
          const s = cached.mahasiswa.find(
            m => Number(m.id_mahasiswa) === Number(v.id_mahasiswa)
          ) || {};

          return `
            <option value="${v.id_kendaraan}"
              ${Number(row?.id_kendaraan) === Number(v.id_kendaraan) ? "selected" : ""}>
              ${esc(v.nomor_polisi)} — ${esc(s.nama || "")}
            </option>
          `;
        }).join("")}
      </select>

      <label>Area Parkir</label>
      <select name="id_area" required>
        ${cached.area_parkir.map(a => `
          <option value="${a.id_area}"
            ${Number(row?.id_area) === Number(a.id_area) ? "selected" : ""}>
            ${esc(a.nama_area)}
          </option>
        `).join("")}
      </select>
    `;

    if (!row) {
      fields += `
        <label>Waktu Masuk</label>
        <input name="waktu_masuk" type="datetime-local" required>
      `;
    } else {
      fields += `
        <label>Waktu Keluar (kosongkan jika masih aktif)</label>
        <input name="waktu_keluar" type="datetime-local"
          value="${row.waktu_keluar ? row.waktu_keluar.slice(0, 16) : ""}">
      `;
    }
  }

  $("modalFields").innerHTML = fields ||
    "<p>Belum ada data referensi. Tambahkan data induk terlebih dahulu.</p>";

  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  $("entityForm").reset();
}

$("closeModal")?.addEventListener("click", closeModal);
$("cancelModal")?.addEventListener("click", closeModal);

modal?.addEventListener("click", e => {
  if (e.target === modal) closeModal();
});

document.querySelectorAll("[data-add]").forEach(b => {
  b.addEventListener("click", async () => {
    const entity = b.dataset.add;
    await loadEntity(entity);
    openModal(entity);
  });
});


// EDIT DATA
window.editRow = async (entity, id) => {
  await loadEntity(entity);

  const result = await api(`/api/${entity}`);
  const keys = {
    mahasiswa: "id_mahasiswa",
    kendaraan: "id_kendaraan",
    area_parkir: "id_area",
    data_parkir: "id_data"
  };

  const row = result.data.find(
    x => Number(x[keys[entity]]) === Number(id)
  );

  if (row) openModal(entity, row);
};


// HAPUS DATA
window.deleteRow = async (entity, id) => {
  if (!confirm("Yakin ingin menghapus data ini?")) return;

  try {
    const result = await api(`/api/${entity}/${id}`, {
      method: "DELETE"
    });

    toast(result.message);
    await loadEntity(entity);
    await loadDashboard();

  } catch (e) {
    toast(e.message, "error");
  }
};


// PARKIR KELUAR DARI TABEL
window.finishParking = async (id) => {
  if (!confirm("Tandai transaksi ini sebagai parkir keluar?")) return;

  try {
    const result = await api(`/api/data_parkir/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        waktu_keluar: new Date().toISOString()
      })
    });

    toast(result.message);
    await loadEntity("data_parkir");
    await loadDashboard();

  } catch (e) {
    toast(e.message, "error");
  }
};


// SIMPAN FORM CRUD
$("entityForm").addEventListener("submit", async e => {
  e.preventDefault();

  const form = new FormData(e.target);
  const payload = Object.fromEntries(form.entries());

  for (const key of [
    "id_mahasiswa",
    "id_kendaraan",
    "id_area",
    "kapasitas"
  ]) {
    if (payload[key] !== undefined && payload[key] !== "") {
      payload[key] = Number(payload[key]);
    }
  }

  for (const key of ["waktu_masuk", "waktu_keluar"]) {
    if (payload[key] && payload[key].length === 16) {
      payload[key] = new Date(payload[key]).toISOString();
    }
  }

  if (payload.waktu_keluar === "") {
    payload.waktu_keluar = null;
  }

  try {
    const url = editingId
      ? `/api/${currentEntity}/${editingId}`
      : `/api/${currentEntity}`;

    const method = editingId ? "PUT" : "POST";

    const result = await api(url, {
      method,
      body: JSON.stringify(payload)
    });

    toast(result.message);
    closeModal();

    await loadEntity(currentEntity);
    await loadDashboard();

  } catch (err) {
    toast(err.message, "error");
  }
});


// TAB PARKIR MASUK / KELUAR
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t =>
      t.classList.toggle("active", t === tab)
    );

    $("entryForm").classList.toggle(
      "hidden",
      tab.dataset.tab !== "masuk"
    );

    $("exitForm").classList.toggle(
      "hidden",
      tab.dataset.tab !== "keluar"
    );
  });
});


// VERIFIKASI NIM
$("verifyNim").addEventListener("click", async () => {
  const nim = $("entryNim").value.trim();

  if (!nim) {
    toast("Masukkan NIM terlebih dahulu.", "error");
    return;
  }

  try {
    const result = await api(
      `/api/lookup/mahasiswa?nim=${encodeURIComponent(nim)}`
    );

    verifiedStudent = result.data;

    if (!verifiedStudent.kendaraan.length) {
      throw new Error("Mahasiswa belum memiliki kendaraan terdaftar.");
    }

    $("studentPreview").classList.remove("hidden");
    $("studentPreview").textContent =
      `✓ ${verifiedStudent.mahasiswa.nama} · ${verifiedStudent.mahasiswa.nim}`;

    $("entryVehicle").innerHTML = verifiedStudent.kendaraan.map(v => `
      <option value="${v.id_kendaraan}">
        ${esc(v.nomor_polisi)}
      </option>
    `).join("");

    const dashboard = await api("/api/dashboard");
    const available = dashboard.data.area.filter(a => a.tersedia > 0);

    $("entryArea").innerHTML = available.map(a => `
      <option value="${a.id_area}">
        ${esc(a.nama_area)} — ${a.tersedia} slot tersedia
      </option>
    `).join("");

    if (!available.length) {
      throw new Error("Semua area parkir sedang penuh.");
    }

    $("entryOptions").classList.remove("hidden");
    toast("NIM berhasil diverifikasi.");

  } catch (e) {
    verifiedStudent = null;
    $("studentPreview").classList.add("hidden");
    $("entryOptions").classList.add("hidden");
    toast(e.message, "error");
  }
});


// SUBMIT PARKIR MASUK
$("submitEntry").addEventListener("click", async () => {
  if (!verifiedStudent) {
    toast("Verifikasi NIM terlebih dahulu.", "error");
    return;
  }

  try {
    const result = await api("/api/parkir/masuk", {
      method: "POST",
      body: JSON.stringify({
        nim: verifiedStudent.mahasiswa.nim,
        id_kendaraan: Number($("entryVehicle").value),
        id_area: Number($("entryArea").value)
      })
    });

    toast(result.message);

    $("entryNim").value = "";
    $("studentPreview").classList.add("hidden");
    $("entryOptions").classList.add("hidden");

    verifiedStudent = null;

    await loadDashboard();
    await loadHistory();

  } catch (e) {
    toast(e.message, "error");
  }
});


// SUBMIT PARKIR KELUAR
$("submitExit").addEventListener("click", async () => {
  const nim = $("exitNim").value.trim();

  if (!nim) {
    toast("Masukkan NIM terlebih dahulu.", "error");
    return;
  }

  try {
    const result = await api("/api/parkir/keluar", {
      method: "POST",
      body: JSON.stringify({ nim })
    });

    toast(result.message);
    $("exitNim").value = "";

    await loadDashboard();
    await loadHistory();

  } catch (e) {
    toast(e.message, "error");
  }
});

// JALANKAN DASHBOARD
loadDashboard();
