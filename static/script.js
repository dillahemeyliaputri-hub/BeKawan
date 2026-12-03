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
let cached = {};

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: {"Content-Type":"application/json", ...(options.headers || {})},
    ...options
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Terjadi kesalahan.");
  return result;
}
function toast(message, type="success") {
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "error" : ""}`;
  el.textContent = message;
  $("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), 3400);
}
function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", {dateStyle:"medium", timeStyle:"short"});
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function showPage(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  const target = $("page-" + page);
  if (target) target.classList.add("active");
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  $("breadcrumbPage").textContent = page === "area_parkir" ? "Area Parkir" : page === "data_parkir" ? "Data Parkir" : page.charAt(0).toUpperCase() + page.slice(1);
  $("sidebar").classList.remove("open");
  if (page === "dashboard") loadDashboard();
  if (page === "riwayat") loadHistory();
  if (["mahasiswa","kendaraan","area_parkir","data_parkir"].includes(page)) loadEntity(page);
}
document.querySelectorAll("[data-page]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.goto)));
$("mobileMenu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
$("todayDate").textContent = new Date().toLocaleDateString("id-ID", {weekday:"long", day:"numeric", month:"long", year:"numeric"});

async function loadDashboard() {
  try {
    const [dash, history] = await Promise.all([api("/api/dashboard"), api("/api/riwayat")]);
    const d = dash.data;
    $("totalCapacity").textContent = d.total_kapasitas;
    $("occupied").textContent = d.terisi;
    $("available").textContent = d.tersedia;
    $("studentCount").textContent = d.mahasiswa;
    $("areaCards").innerHTML = d.area.length ? d.area.map(a => `
      <div><div class="area-row-top"><span class="area-name">${esc(a.nama_area)}</span><span class="area-count">${a.terisi} / ${a.kapasitas} terisi</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${Math.min(a.persentase,100)}%"></div></div>
      <div class="area-meta">${a.tersedia} slot tersedia · ${a.persentase}% terpakai</div></div>`).join("") : '<div class="empty-state">Belum ada area parkir.</div>';
    $("recentTable").innerHTML = history.data.slice(0,5).map(row => `
      <tr><td class="cell-main">${esc(row.nama_mahasiswa)}</td><td>${esc(row.nim)}</td><td>${esc(row.nomor_polisi)}</td><td>${esc(row.nama_area)}</td><td>${fmtDate(row.waktu_masuk)}</td><td><span class="status-badge ${row.waktu_keluar ? "done" : ""}">${row.waktu_keluar ? "Selesai" : "Sedang Parkir"}</span></td></tr>`).join("") || '<tr><td colspan="6" class="empty-state">Belum ada aktivitas parkir.</td></tr>';
  } catch(e) { toast(e.message, "error"); }
}

async function loadHistory() {
  try {
    const result = await api("/api/riwayat");
    $("historyTable").innerHTML = result.data.map(r => `
      <tr><td>${r.id_data}</td><td class="cell-main">${esc(r.nama_mahasiswa)}</td><td>${esc(r.nim)}</td><td>${esc(r.nomor_polisi)}</td><td>${esc(r.nama_area)}</td><td>${fmtDate(r.waktu_masuk)}</td><td>${fmtDate(r.waktu_keluar)}</td><td><span class="status-badge ${r.waktu_keluar ? "done" : ""}">${r.waktu_keluar ? "Selesai" : "Sedang Parkir"}</span></td></tr>`).join("") || '<tr><td colspan="8" class="empty-state">Belum ada riwayat parkir.</td></tr>';
  } catch(e) { toast(e.message, "error"); }
}
$("refreshHistory").addEventListener("click", loadHistory);

async function loadEntity(entity) {
  try {
    const [rows, students, vehicles, areas] = await Promise.all([
      api(`/api/${entity}`), api("/api/mahasiswa"), api("/api/kendaraan"), api("/api/area_parkir")
    ]);
    cached = {mahasiswa:students.data, kendaraan:vehicles.data, area_parkir:areas.data};
    const data = rows.data;
    const body = $(entity + "Table");
    if (entity === "mahasiswa") {
      body.innerHTML = data.map(x => `<tr><td>${x.id_mahasiswa}</td><td>${esc(x.nim)}</td><td class="cell-main">${esc(x.nama)}</td>${actions(entity,x.id_mahasiswa)}</tr>`).join("");
    } else if (entity === "kendaraan") {
      body.innerHTML = data.map(x => {
        const s = cached.mahasiswa.find(m => m.id_mahasiswa === x.id_mahasiswa) || {};
        return `<tr><td>${x.id_kendaraan}</td><td class="cell-main">${esc(s.nama || "-")}</td><td>${esc(s.nim || "-")}</td><td>${esc(x.nomor_polisi)}</td>${actions(entity,x.id_kendaraan)}</tr>`;
      }).join("");
    } else if (entity === "area_parkir") {
      const dash = await api("/api/dashboard");
      body.innerHTML = data.map(x => {
        const a = dash.data.area.find(a => a.id_area === x.id_area) || {};
        return `<tr><td>${x.id_area}</td><td class="cell-main">${esc(x.nama_area)}</td><td>${x.kapasitas}</td><td>${a.terisi || 0}</td><td>${a.tersedia ?? x.kapasitas}</td>${actions(entity,x.id_area)}</tr>`;
      }).join("");
    } else {
      const history = await api("/api/riwayat");
      body.innerHTML = history.data.map(x => `<tr><td>${x.id_data}</td><td>${esc(x.nomor_polisi)}</td><td>${esc(x.nama_area)}</td><td>${fmtDate(x.waktu_masuk)}</td><td>${fmtDate(x.waktu_keluar)}</td><td><span class="status-badge ${x.waktu_keluar ? "done" : ""}">${x.waktu_keluar ? "Selesai" : "Aktif"}</span></td>${actions(entity,x.id_data, !x.waktu_keluar)}</tr>`).join("");
    }
    if (!data.length) body.innerHTML = `<tr><td colspan="7" class="empty-state">Belum ada data ${entityLabels[entity].toLowerCase()}.</td></tr>`;
  } catch(e) { toast(e.message, "error"); }
}
function actions(entity,id,active=false) {
  if (entity === "data_parkir" && active) return `<td><div class="action-buttons"><button class="icon-btn" onclick="finishParking(${id})">Keluar</button><button class="icon-btn delete" onclick="deleteRow('${entity}',${id})">Hapus</button></div></td>`;
  return `<td><div class="action-buttons"><button class="icon-btn" onclick="editRow('${entity}',${id})">Edit</button><button class="icon-btn delete" onclick="deleteRow('${entity}',${id})">Hapus</button></div></td>`;
}

const modal = $("modalBackdrop");
function openModal(entity, row=null) {
  currentEntity = entity;
  editingId = row ? row[({mahasiswa:"id_mahasiswa",kendaraan:"id_kendaraan",area_parkir:"id_area",data_parkir:"id_data"})[entity]] : null;
  $("modalTitle").textContent = `${row ? "Edit" : "Tambah"} ${entityLabels[entity]}`;
  let fields = "";
  const input = (name,label,value="",type="text",extra="") => `<label>${label}</label><input name="${name}" type="${type}" value="${esc(value)}" ${extra} required>`;
  if (entity === "mahasiswa") fields = input("nim","NIM",row?.nim || "") + input("nama","Nama Lengkap",row?.nama || "");
  if (entity === "kendaraan") {
    fields = `<label>Pemilik Mahasiswa</label><select name="id_mahasiswa" required>${cached.mahasiswa.map(s=>`<option value="${s.id_mahasiswa}" ${row?.id_mahasiswa===s.id_mahasiswa?"selected":""}>${esc(s.nim)} — ${esc(s.nama)}</option>`).join("")}</select>` + input("nomor_polisi","Nomor Polisi",row?.nomor_polisi || "");
  }
  if (entity === "area_parkir") fields = input("nama_area","Nama Area",row?.nama_area || "") + input("kapasitas","Kapasitas",row?.kapasitas ?? "", "number", 'min="1"');
  if (entity === "data_parkir") {
    fields = `<label>Kendaraan</label><select name="id_kendaraan" required>${cached.kendaraan.map(v=>{const s=cached.mahasiswa.find(m=>m.id_mahasiswa===v.id_mahasiswa)||{};return `<option value="${v.id_kendaraan}" ${row?.id_kendaraan===v.id_kendaraan?"selected":""}>${esc(v.nomor_polisi)} — ${esc(s.nama||"")}</option>`}).join("")}</select>
    <label>Area Parkir</label><select name="id_area" required>${cached.area_parkir.map(a=>`<option value="${a.id_area}" ${row?.id_area===a.id_area?"selected":""}>${esc(a.nama_area)}</option>`).join("")}</select>`;
    if (!row) fields += `<label>Waktu Masuk</label><input name="waktu_masuk" type="datetime-local" required>`;
    else fields += `<label>Waktu Keluar (kosongkan jika masih aktif)</label><input name="waktu_keluar" type="datetime-local" value="${row.waktu_keluar ? row.waktu_keluar.slice(0,16) : ""}">`;
  }
  $("modalFields").innerHTML = fields || '<p>Belum ada data referensi. Tambahkan data induk terlebih dahulu.</p>';
  modal.classList.remove("hidden");
}
function closeModal(){modal.classList.add("hidden");$("entityForm").reset();}
$("closeModal").addEventListener("click",closeModal);
$("cancelModal").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",async()=>{
  const e=b.dataset.add;
  await loadEntity(e);
  openModal(e);
}));
window.editRow = async (entity,id) => {
  await loadEntity(entity);
  const result = await api(`/api/${entity}`);
  const key = {mahasiswa:"id_mahasiswa",kendaraan:"id_kendaraan",area_parkir:"id_area",data_parkir:"id_data"}[entity];
  const row = result.data.find(x=>x[key]===id);
  if(row) openModal(entity,row);
};
window.deleteRow = async (entity,id) => {
  if(!confirm("Yakin ingin menghapus data ini?")) return;
  try { const r=await api(`/api/${entity}/${id}`,{method:"DELETE"});toast(r.message);loadEntity(entity);loadDashboard(); }
  catch(e){toast(e.message,"error");}
};
window.finishParking = async (id) => {
  if(!confirm("Tandai transaksi ini sebagai parkir keluar?")) return;
  try {
    const r=await api(`/api/data_parkir/${id}`,{method:"PUT",body:JSON.stringify({waktu_keluar:new Date().toISOString()})});
    toast(r.message);loadEntity("data_parkir");loadDashboard();
  } catch(e){toast(e.message,"error");}
};
$("entityForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const form = new FormData(e.target);
  const payload = Object.fromEntries(form.entries());
  if(payload.id_mahasiswa) payload.id_mahasiswa=Number(payload.id_mahasiswa);
  if(payload.id_kendaraan) payload.id_kendaraan=Number(payload.id_kendaraan);
  if(payload.id_area) payload.id_area=Number(payload.id_area);
  if(payload.kapasitas) payload.kapasitas=Number(payload.kapasitas);
  if(payload.waktu_masuk && payload.waktu_masuk.length===16) payload.waktu_masuk=new Date(payload.waktu_masuk).toISOString();
  if(payload.waktu_keluar && payload.waktu_keluar.length===16) payload.waktu_keluar=new Date(payload.waktu_keluar).toISOString();
  if(payload.waktu_keluar==="") payload.waktu_keluar=null;
  try {
    const url = editingId ? `/api/${currentEntity}/${editingId}` : `/api/${currentEntity}`;
    const method = editingId ? "PUT" : "POST";
    const r=await api(url,{method,body:JSON.stringify(payload)});
    toast(r.message);closeModal();loadEntity(currentEntity);loadDashboard();
  } catch(err){toast(err.message,"error");}
});

document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===tab));
  $("entryForm").classList.toggle("hidden",tab.dataset.tab!=="masuk");
  $("exitForm").classList.toggle("hidden",tab.dataset.tab!=="keluar");
}));
$("verifyNim").addEventListener("click",async()=>{
  try {
    const result=await api(`/api/lookup/mahasiswa?nim=${encodeURIComponent($("entryNim").value.trim())}`);
    verifiedStudent=result.data;
    $("studentPreview").classList.remove("hidden");
    $("studentPreview").textContent=`✓ ${result.data.mahasiswa.nama} · ${result.data.mahasiswa.nim}`;
    if(!result.data.kendaraan.length) throw new Error("Mahasiswa belum memiliki kendaraan terdaftar.");
    $("entryVehicle").innerHTML=result.data.kendaraan.map(v=>`<option value="${v.id_kendaraan}">${esc(v.nomor_polisi)}</option>`).join("");
    const dash=await api("/api/dashboard");
    const available=dash.data.area.filter(a=>a.tersedia>0);
    $("entryArea").innerHTML=available.map(a=>`<option value="${a.id_area}">${esc(a.nama_area)} — ${a.tersedia} slot tersedia</option>`).join("");
    if(!available.length) throw new Error("Semua area parkir sedang penuh.");
    $("entryOptions").classList.remove("hidden");
    toast("NIM berhasil diverifikasi.");
  } catch(e) { $("entryOptions").classList.add("hidden");toast(e.message,"error"); }
});
$("submitEntry").addEventListener("click",async()=>{
  if(!verifiedStudent)return;
  try {
    const r=await api("/api/parkir/masuk",{method:"POST",body:JSON.stringify({nim:verifiedStudent.mahasiswa.nim,id_kendaraan:Number($("entryVehicle").value),id_area:Number($("entryArea").value)})});
    toast(r.message);$("entryNim").value="";$("studentPreview").classList.add("hidden");$("entryOptions").classList.add("hidden");verifiedStudent=null;loadDashboard();
  } catch(e){toast(e.message,"error");}
});
$("submitExit").addEventListener("click",async()=>{
  try {
    const r=await api("/api/parkir/keluar",{method:"POST",body:JSON.stringify({nim:$("exitNim").value.trim()})});
    toast(r.message);$("exitNim").value="";loadDashboard();
  } catch(e){toast(e.message,"error");}
});

loadDashboard();
