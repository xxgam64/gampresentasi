// Firebase loads dynamically so the page itself, search, filters, and the
// error state still work if the CDN or network fails. A dead page with a
// loading skeleton forever is not an acceptable failure mode.
let auth = null;
let db = null;
let signInWithEmailAndPassword;
let onAuthStateChanged;
let signOut;
let collection;
let addDoc;
let getDocs;
let query;
let orderBy;
let doc;
let deleteDoc;

// Public web config carried over from the original site so the rebuild
// reads and writes the same archive. Firebase web config is not a secret,
// access is governed by Firestore and Auth rules.
const firebaseConfig = {
  apiKey: "AIzaSyD7DlZkw-Cq0I6Rlgpta9px4RnGSJlajhc",
  authDomain: "presentasi-kuliahku.firebaseapp.com",
  projectId: "presentasi-kuliahku",
  storageBucket: "presentasi-kuliahku.firebasestorage.app",
  messagingSenderId: "305618091828",
  appId: "1:305618091828:web:41419009f6e00698c42f61",
  measurementId: "G-GCV0S9BNEK",
};

const $ = (id) => document.getElementById(id);
const els = {
  btnLogin: $("btn-login"),
  btnLogout: $("btn-logout"),
  btnUploadNav: $("btn-upload-nav"),
  btnManageMatkul: $("btn-manage-matkul"),
  loginDialog: $("login-dialog"),
  loginForm: $("login-form"),
  loginEmail: $("login-email"),
  loginPassword: $("login-password"),
  loginError: $("login-error"),
  loginSubmit: $("login-submit"),
  matkulDialog: $("matkul-dialog"),
  addMatkulForm: $("add-matkul-form"),
  newMatkulInput: $("new-matkul-input"),
  matkulError: $("matkul-error"),
  matkulList: $("matkul-list"),
  uploadPanel: $("upload-panel"),
  uploadForm: $("upload-form"),
  uploadError: $("upload-error"),
  formMatkul: $("form-matkul"),
  formJudul: $("form-judul"),
  formPertemuan: $("form-pertemuan"),
  formUrl: $("form-url"),
  formTipe: $("form-tipe"),
  formSubmit: $("form-submit"),
  search: $("search-input"),
  sort: $("sort-select"),
  matkulNav: $("matkul-nav"),
  rail: $("pertemuan-rail"),
  btnClearPertemuan: $("btn-clear-pertemuan"),
  list: $("index-list"),
  loading: $("loading-state"),
  error: $("error-state"),
  empty: $("empty-state"),
  emptyMessage: $("empty-message"),
  errorMessage: $("error-message"),
  resultCount: $("result-count"),
  statSlide: $("stat-slide"),
  statMatkul: $("stat-matkul"),
  statLatest: $("stat-latest"),
  toast: $("toast"),
};

let allSlides = [];
let allSubjects = [];
let currentUser = null;
let activeMatkul = "all";
let activePertemuan = null;
let searchQuery = "";
let loadFailed = false;

const FORMAT_LABEL = {
  PDF: "Dokumen PDF",
  PPTX: "Presentasi PowerPoint",
  LINK: "Tautan web",
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.setTimeout(() => els.toast.classList.remove("show"), 3500);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function slideDate(item) {
  if (item.timestamp && typeof item.timestamp.toDate === "function") {
    return item.timestamp.toDate();
  }
  const parsed = new Date(item.timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(date) {
  if (!date) return "Tanggal tidak tercatat";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function pertemuanNumber(item) {
  const n = Number.parseInt(item.pertemuan, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/* ---------- Pertemuan rail ---------- */
function buildRail() {
  els.rail.replaceChildren();
  for (let n = 1; n <= 16; n += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(n);
    button.setAttribute("aria-pressed", String(activePertemuan === n));
    button.setAttribute("aria-label", `Saring pertemuan ${n}`);
    button.style.setProperty("--i", String(n - 1));
    button.addEventListener("click", () => {
      activePertemuan = activePertemuan === n ? null : n;
      syncRail();
      render();
    });
    els.rail.appendChild(button);
  }
}

function syncGhost() {
  const ghost = document.getElementById("ghost-number");
  if (!ghost) return;
  const next = activePertemuan === null ? "16" : String(activePertemuan);
  if (ghost.textContent === next) return;
  ghost.classList.add("swap");
  window.setTimeout(() => {
    ghost.textContent = next;
    ghost.classList.remove("swap");
  }, 180);
}

function syncRail() {
  syncGhost();
  [...els.rail.children].forEach((button, index) => {
    button.setAttribute("aria-pressed", String(activePertemuan === index + 1));
  });
  els.btnClearPertemuan.hidden = activePertemuan === null;
}

els.btnClearPertemuan.addEventListener("click", () => {
  activePertemuan = null;
  syncRail();
  render();
});

/* ---------- Matkul filter ---------- */
function renderTicker() {
  const track = document.getElementById("ticker-track");
  if (!track) return;
  const items = allSubjects.length
    ? allSubjects.map((subject) => subject.name)
    : ["Arsip terbuka slide kuliah"];
  const sequence = [...items, "Pertemuan 1 sampai 16", "Cari, saring, buka slide"];
  track.replaceChildren();
  for (let copy = 0; copy < 2; copy += 1) {
    sequence.forEach((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      const dot = document.createElement("b");
      dot.textContent = " ·";
      span.appendChild(dot);
      track.appendChild(span);
    });
  }
}

function renderMatkulNav() {
  els.matkulNav.replaceChildren();
  const counts = new Map();
  allSlides.forEach((slide) => {
    counts.set(slide.matkul, (counts.get(slide.matkul) || 0) + 1);
  });

  const makeButton = (value, label, count) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(activeMatkul === value));
    button.append(document.createTextNode(`${label} `));
    const countSpan = document.createElement("span");
    countSpan.className = "count";
    countSpan.textContent = `(${count})`;
    button.appendChild(countSpan);
    button.addEventListener("click", () => {
      activeMatkul = value;
      renderMatkulNav();
      render();
    });
    return button;
  };

  els.matkulNav.appendChild(makeButton("all", "Semua mata kuliah", allSlides.length));
  allSubjects.forEach((subject) => {
    els.matkulNav.appendChild(
      makeButton(subject.name, subject.name, counts.get(subject.name) || 0),
    );
  });
}

/* ---------- Catalog rows ---------- */
function filteredSlides() {
  let result = [...allSlides];
  if (activeMatkul !== "all") {
    result = result.filter((slide) => slide.matkul === activeMatkul);
  }
  if (activePertemuan !== null) {
    result = result.filter((slide) => pertemuanNumber(slide) === activePertemuan);
  }
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    result = result.filter((slide) =>
      [slide.judul, slide.matkul, String(slide.pertemuan ?? "")]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }
  if (els.sort.value === "pertemuan") {
    result.sort(
      (a, b) =>
        (pertemuanNumber(a) ?? 99) - (pertemuanNumber(b) ?? 99) ||
        String(a.judul).localeCompare(String(b.judul), "id"),
    );
  } else if (els.sort.value === "judul") {
    result.sort((a, b) => String(a.judul).localeCompare(String(b.judul), "id"));
  } else {
    result.sort((a, b) => (slideDate(b) || 0) - (slideDate(a) || 0));
  }
  return result;
}

function trashIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13H7L6 7");
  svg.appendChild(path);
  return svg;
}

function renderRow(item, index = 0) {
  const row = document.createElement("li");
  row.className = "slide-row";
  row.style.setProperty("--i", String(index));

  const call = document.createElement("div");
  call.className = "call-number";
  const number = document.createElement("b");
  const pertemuan = pertemuanNumber(item);
  number.textContent = pertemuan === null ? "–" : String(pertemuan);
  const callLabel = document.createElement("span");
  callLabel.textContent = pertemuan === null ? "pertemuan belum diisi" : "pertemuan";
  call.append(number, callLabel);

  const main = document.createElement("div");
  main.className = "slide-main";
  const matkul = document.createElement("p");
  matkul.className = "slide-matkul";
  matkul.textContent = item.matkul || "Mata kuliah belum diisi";

  const title = document.createElement("h3");
  title.className = "slide-title";
  const url = safeUrl(item.url);
  if (url) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.judul || "Tanpa judul";
    title.appendChild(link);
  } else {
    title.textContent = item.judul || "Tanpa judul";
  }

  const meta = document.createElement("p");
  meta.className = "slide-meta";
  meta.textContent = `${FORMAT_LABEL[item.type] || "Dokumen"} · ditambah ${formatDate(slideDate(item))}`;
  main.append(matkul, title, meta);

  const actions = document.createElement("div");
  actions.className = "slide-actions";
  if (currentUser) {
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "icon-btn";
    deleteButton.setAttribute("aria-label", `Hapus slide ${item.judul || ""}`);
    deleteButton.appendChild(trashIcon());
    deleteButton.addEventListener("click", () => deleteSlide(item));
    actions.appendChild(deleteButton);
  }
  if (url) {
    const open = document.createElement("a");
    open.className = "btn btn-primary";
    open.href = url;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = "Buka slide";
    actions.appendChild(open);
  } else {
    const broken = document.createElement("span");
    broken.className = "slide-meta";
    broken.textContent = "Link tidak valid";
    actions.appendChild(broken);
  }

  row.append(call, main, actions);
  return row;
}

function activeFilterText() {
  const parts = [];
  if (activeMatkul !== "all") parts.push(activeMatkul);
  if (activePertemuan !== null) parts.push(`pertemuan ${activePertemuan}`);
  if (searchQuery) parts.push(`kata kunci “${searchQuery}”`);
  return parts.join(", ");
}

function render() {
  els.loading.hidden = true;
  els.error.hidden = !loadFailed;
  if (loadFailed) {
    els.list.replaceChildren();
    els.empty.hidden = true;
    els.resultCount.textContent = "Katalog gagal dimuat.";
    return;
  }
  const slides = filteredSlides();
  els.list.replaceChildren(...slides.map((slide, i) => renderRow(slide, i)));
  els.empty.hidden = slides.length > 0;
  if (slides.length === 0) {
    els.emptyMessage.textContent =
      allSlides.length === 0
        ? "Arsip masih kosong. Slide pertama yang diterbitkan admin akan muncul di sini."
        : `Tidak ada hasil untuk ${activeFilterText()}. Coba kata kunci lain, atau hapus saringan yang sedang aktif.`;
  }
  const filterText = activeFilterText();
  els.resultCount.textContent = filterText
    ? `${slides.length} slide untuk ${filterText}.`
    : `${slides.length} slide di katalog.`;
}

function countUp(element, target) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || target === 0) {
    element.textContent = String(target);
    return;
  }
  const start = performance.now();
  const duration = 700;
  const tick = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = String(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderStats() {
  if (loadFailed) {
    els.statSlide.textContent = "–";
    els.statMatkul.textContent = "–";
  } else {
    countUp(els.statSlide, allSlides.length);
    countUp(els.statMatkul, allSubjects.length);
  }
  const latest = allSlides
    .map(slideDate)
    .filter(Boolean)
    .sort((a, b) => b - a)[0];
  els.statLatest.textContent = loadFailed || !latest
    ? "–"
    : latest.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/* ---------- Data ---------- */
async function loadSubjects() {
  const snapshot = await getDocs(
    query(collection(db, "subjects"), orderBy("name", "asc")),
  );
  allSubjects = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

  els.formMatkul.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.value = "";
  placeholder.textContent = "Pilih mata kuliah";
  els.formMatkul.appendChild(placeholder);
  allSubjects.forEach((subject) => {
    const option = document.createElement("option");
    option.value = subject.name;
    option.textContent = subject.name;
    els.formMatkul.appendChild(option);
  });

  els.matkulList.replaceChildren();
  allSubjects.forEach((subject) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = subject.name;
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "icon-btn";
    deleteButton.setAttribute("aria-label", `Hapus mata kuliah ${subject.name}`);
    deleteButton.appendChild(trashIcon());
    deleteButton.addEventListener("click", () => deleteMatkul(subject));
    li.append(name, deleteButton);
    els.matkulList.appendChild(li);
  });
}

async function loadSlides() {
  const snapshot = await getDocs(
    query(collection(db, "presentations"), orderBy("timestamp", "desc")),
  );
  allSlides = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function loadAll() {
  loadFailed = false;
  els.loading.hidden = false;
  els.error.hidden = true;
  els.empty.hidden = true;
  try {
    await Promise.all([loadSubjects(), loadSlides()]);
  } catch (error) {
    console.error("Gagal memuat arsip", error);
    loadFailed = true;
    if (error && error.code === "permission-denied") {
      els.errorMessage.textContent =
        "Arsip menolak akses baca publik, jadi materi tidak bisa ditampilkan. Materinya tidak hilang. Admin perlu membuka izin baca di aturan keamanan Firestore.";
    }
  }
  renderTicker();
  renderMatkulNav();
  renderStats();
  render();
}

$("btn-retry").addEventListener("click", () => (db ? loadAll() : init()));

/* ---------- Search, sort, clear ---------- */
els.search.addEventListener("input", (event) => {
  searchQuery = event.target.value.trim();
  render();
});
els.sort.addEventListener("change", render);
$("btn-clear-filters").addEventListener("click", () => {
  searchQuery = "";
  els.search.value = "";
  activeMatkul = "all";
  activePertemuan = null;
  syncRail();
  renderMatkulNav();
  render();
  els.search.focus();
});
window.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    els.search.focus();
    els.search.scrollIntoView({ behavior: "smooth", block: "center" });
  }
});

/* ---------- Auth ---------- */
function watchAuth() {
  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    els.btnLogin.hidden = Boolean(user);
    els.btnLogout.hidden = !user;
    els.btnUploadNav.hidden = !user;
    els.btnManageMatkul.hidden = !user;
    if (!user) els.uploadPanel.hidden = true;
    if (!loadFailed) render();
  });
}

els.btnLogin.addEventListener("click", () => {
  els.loginError.textContent = "";
  els.loginDialog.showModal();
  els.loginEmail.focus();
});
els.btnLogout.addEventListener("click", async () => {
  await signOut(auth);
  showToast("Kamu sudah keluar dari panel admin.");
});

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = "Memeriksa akun…";
  els.loginError.textContent = "";
  if (!auth) {
    els.loginError.textContent = "Layanan login belum terhubung. Periksa koneksi, lalu muat ulang halaman.";
    return;
  }
  try {
    await signInWithEmailAndPassword(auth, els.loginEmail.value, els.loginPassword.value);
    els.loginDialog.close();
    els.loginForm.reset();
    showToast("Login berhasil. Panel admin terbuka.");
  } catch {
    els.loginError.textContent =
      "Login gagal. Periksa email dan kata sandi, lalu coba lagi.";
  } finally {
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = "Masuk ke panel";
  }
});

/* ---------- Dialogs ---------- */
document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
[els.loginDialog, els.matkulDialog].forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});
els.btnManageMatkul.addEventListener("click", () => {
  els.matkulError.textContent = "";
  els.matkulDialog.showModal();
  els.newMatkulInput.focus();
});

/* ---------- Matkul admin ---------- */
els.addMatkulForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = els.newMatkulInput.value.trim();
  if (!name) return;
  els.matkulError.textContent = "";
  try {
    await addDoc(collection(db, "subjects"), { name, timestamp: new Date() });
    els.newMatkulInput.value = "";
    showToast(`Mata kuliah ${name} ditambahkan.`);
    await loadAll();
  } catch {
    els.matkulError.textContent = "Gagal menambah mata kuliah. Coba lagi sebentar.";
  }
});

async function deleteMatkul(subject) {
  if (!window.confirm(`Hapus mata kuliah ${subject.name}? Slide yang sudah ada tidak ikut terhapus.`)) return;
  try {
    await deleteDoc(doc(db, "subjects", subject.id));
    if (activeMatkul === subject.name) activeMatkul = "all";
    showToast(`Mata kuliah ${subject.name} dihapus.`);
    await loadAll();
  } catch {
    els.matkulError.textContent = "Gagal menghapus mata kuliah. Coba lagi sebentar.";
  }
}

async function deleteSlide(item) {
  if (!window.confirm(`Hapus slide “${item.judul}” dari katalog?`)) return;
  try {
    await deleteDoc(doc(db, "presentations", item.id));
    showToast("Slide dihapus dari katalog.");
    await loadAll();
  } catch {
    showToast("Gagal menghapus slide. Coba lagi sebentar.");
  }
}

/* ---------- Upload ---------- */
function setUploadOpen(open) {
  els.uploadPanel.hidden = !open;
  if (open) {
    els.uploadPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    els.formMatkul.focus();
  }
}
els.btnUploadNav.addEventListener("click", () => setUploadOpen(els.uploadPanel.hidden));
$("btn-close-upload").addEventListener("click", () => setUploadOpen(false));
$("btn-cancel-upload").addEventListener("click", () => setUploadOpen(false));

els.uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.uploadError.textContent = "";
  if (!safeUrl(els.formUrl.value)) {
    els.uploadError.textContent = "Link harus diawali https:// dan bisa dibuka mahasiswa.";
    els.formUrl.focus();
    return;
  }
  els.formSubmit.disabled = true;
  els.formSubmit.textContent = "Menyimpan ke arsip…";
  try {
    await addDoc(collection(db, "presentations"), {
      matkul: els.formMatkul.value,
      judul: els.formJudul.value.trim(),
      pertemuan: els.formPertemuan.value || "-",
      url: els.formUrl.value.trim(),
      fileName: "Materi Terbit",
      type: els.formTipe.value,
      timestamp: new Date(),
    });
    els.uploadForm.reset();
    setUploadOpen(false);
    showToast("Slide diterbitkan dan sudah muncul di katalog.");
    await loadAll();
  } catch {
    els.uploadError.textContent =
      "Gagal menerbitkan slide. Periksa koneksi dan izin akun, lalu coba lagi.";
  } finally {
    els.formSubmit.disabled = false;
    els.formSubmit.textContent = "Publikasikan slide";
  }
});

/* ---------- Scroll reveal ---------- */
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("inview");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.25 },
);
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));
window.setTimeout(() => {
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("inview"));
}, 4000);

/* ---------- Lively layer ---------- */
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reducedMotion) {
  const progress = document.getElementById("scroll-progress");
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? window.scrollY / max : 0;
    progress.style.transform = `scaleX(${ratio})`;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const opening = document.querySelector(".opening");
  const ghost = document.getElementById("ghost-number");
  opening.addEventListener("pointermove", (event) => {
    const rect = opening.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    ghost.style.translate = `${x * -36}px ${y * -24}px`;
  });
  opening.addEventListener("pointerleave", () => {
    ghost.style.translate = "0px 0px";
  });

  const railPanel = document.querySelector(".rail");
  window.setInterval(() => {
    if (document.hidden) return;
    railPanel.classList.remove("wave");
    void railPanel.offsetWidth;
    railPanel.classList.add("wave");
  }, 7000);
}

const footerWord = document.getElementById("footer-word");
if (footerWord) {
  const text = footerWord.textContent;
  footerWord.replaceChildren();
  [...text].forEach((char, i) => {
    const span = document.createElement("span");
    span.className = "letter";
    span.style.setProperty("--i", String(i));
    span.textContent = char === " " ? "\u00A0" : char;
    footerWord.appendChild(span);
  });
  footerWord.setAttribute("aria-label", text);
}

/* ---------- Start ---------- */
async function init() {
  buildRail();
  syncRail();
  try {
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js"),
    ]);
    ({ signInWithEmailAndPassword, onAuthStateChanged, signOut } = authModule);
    ({ collection, addDoc, getDocs, query, orderBy, doc, deleteDoc } = firestoreModule);
    const firebaseApp = appModule.initializeApp(firebaseConfig);
    auth = authModule.getAuth(firebaseApp);
    db = firestoreModule.getFirestore(firebaseApp);
    watchAuth();
    await loadAll();
  } catch (error) {
    console.error("Firebase gagal dimuat", error);
    loadFailed = true;
    renderMatkulNav();
    renderStats();
    render();
  }
}
init();
