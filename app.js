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
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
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

/* Pertemuan rail */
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

/* Matkul filter */
function renderTicker() {
  const track = document.getElementById("ticker-track");
  if (!track) return;
  const items = allSubjects.length
    ? allSubjects.map((subject) => subject.name)
    : ["Arsip terbuka slide kuliah"];
  const latest = allSlides.length ? `Terbaru: ${allSlides[0].judul}` : "Arsip terbuka";
  const sequence = [...items, "Pertemuan 1 sampai 16", latest];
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
  const hadFocus = els.matkulNav.contains(document.activeElement);
  const focusedLabel = hadFocus ? document.activeElement.textContent.trim() : null;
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
  if (hadFocus) {
    const restore = [...els.matkulNav.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === focusedLabel,
    );
    if (restore) restore.focus();
  }
}

/* Catalog rows */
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
    link.tabIndex = -1;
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
    open.setAttribute("aria-label", `Buka slide ${item.judul} (tab baru)`);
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

function render(animateRows = true) {
  els.loading.hidden = true;
  els.error.hidden = !loadFailed;
  if (loadFailed) {
    els.list.replaceChildren();
    els.empty.hidden = true;
    els.resultCount.textContent = "Katalog gagal dimuat.";
    return;
  }
  const slides = filteredSlides();
  els.list.classList.toggle("animate-rows", animateRows && !reducedMotionQuery.matches);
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
  const duration = 450;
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

/* Data */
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
    renderTicker();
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

/* Search, sort, clear */
let searchTimer = null;
els.search.addEventListener("input", (event) => {
  searchQuery = event.target.value.trim();
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => render(false), 150);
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
    els.search.scrollIntoView({ behavior: reducedMotionQuery.matches ? "auto" : "smooth", block: "center" });
  }
});

/* Auth */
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
  els.loginError.textContent = "";
  if (!auth) {
    els.loginError.textContent = "Layanan login belum terhubung. Periksa koneksi, lalu muat ulang halaman.";
    return;
  }
  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = "Memeriksa akun…";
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

/* Dialogs */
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

/* Matkul admin */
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

/* Upload */
function setUploadOpen(open) {
  els.uploadPanel.hidden = !open;
  if (open) {
    els.uploadPanel.scrollIntoView({ behavior: reducedMotionQuery.matches ? "auto" : "smooth", block: "start" });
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

/* Scroll reveal */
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

/* Lively layer */
const reducedMotion = reducedMotionQuery.matches;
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
    if (document.hidden || document.body.classList.contains("motion-paused")) return;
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
  footerWord.setAttribute("role", "img");
  footerWord.setAttribute("aria-label", text);
}

/* Motion level 4 */
if (!reducedMotion) {
  /* Floating outlined numerals in the opening */
  const floatNums = document.getElementById("float-nums");
  const spots = [
    [4, 6, 64, 7], [38, 2, 44, 9], [55, 62, 58, 8], [8, 72, 40, 6],
    [30, 84, 72, 10], [48, 18, 36, 7], [18, 40, 30, 8], [62, 84, 46, 9],
  ];
  spots.forEach(([left, top, size, duration], i) => {
    const span = document.createElement("span");
    span.textContent = String(((i * 5) % 16) + 1);
    span.style.left = `${left}%`;
    span.style.top = `${top}%`;
    span.style.fontSize = `${size}px`;
    span.style.setProperty("--d", `${duration}s`);
    span.style.animationDelay = `${i * -0.9}s`;
    floatNums.appendChild(span);
  });

  /* Headline letters jump on hover */
  const headline = document.getElementById("judul-utama");
  headline.setAttribute("aria-label", "Slide kuliah, per pertemuan.");
  headline.querySelectorAll(".line > span").forEach((lineSpan) => {
    const text = lineSpan.textContent;
    lineSpan.textContent = "";
    lineSpan.setAttribute("aria-hidden", "true");
    [...text].forEach((char) => {
      const ch = document.createElement("span");
      ch.className = "ch";
      ch.textContent = char === " " ? "\u00A0" : char;
      lineSpan.appendChild(ch);
    });
  });

  /* Trailing gold cursor ring, native cursor stays */
  const ring = document.getElementById("cursor-ring");
  let ringX = -100, ringY = -100, targetX = -100, targetY = -100;
  let ringFrame = null;
  window.addEventListener("pointermove", (event) => {
    targetX = event.clientX;
    targetY = event.clientY;
    if (!ringFrame) ringFrame = requestAnimationFrame(followRing);
    ring.classList.add("on");
    ring.classList.toggle(
      "hot",
      Boolean(event.target.closest("a, button, input, select, textarea")),
    );
  }, { passive: true });
  const followRing = () => {
    ringX += (targetX - ringX) * 0.16;
    ringY += (targetY - ringY) * 0.16;
    ring.style.left = `${ringX}px`;
    ring.style.top = `${ringY}px`;
    if (Math.hypot(targetX - ringX, targetY - ringY) > 0.5) {
      ringFrame = requestAnimationFrame(followRing);
    } else {
      ringFrame = null;
    }
  };

  /* Confetti bursts on pertemuan pick and slide open */
  const canvas = document.getElementById("confetti");
  const ctx = canvas.getContext("2d");
  let particles = [];
  const sizeCanvas = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  sizeCanvas();
  window.addEventListener("resize", sizeCanvas);
  const burst = (x, y, count = 42) => {
    const colors = ["#D4AF37", "#7A5E14", "#1C1A17", "#F7F2E9"];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 5 + Math.random() * 7,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        life: 1,
      });
    }
  };
  let particlesRunning = false;
  const drawParticles = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter((pt) => pt.life > 0);
    particles.forEach((pt) => {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.22;
      pt.vx *= 0.985;
      pt.rotation += pt.spin;
      pt.life -= 0.014;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation);
      ctx.globalAlpha = Math.max(pt.life, 0);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.62);
      ctx.restore();
    });
    if (particles.length) requestAnimationFrame(drawParticles);
    else {
      particlesRunning = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
  document.addEventListener("click", (event) => {
    const railButton = event.target.closest(".rail-grid button");
    const openButton = event.target.closest(".slide-row .btn-primary");
    const target = railButton || openButton;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, openButton ? 64 : 40);
    if (!particlesRunning) {
      particlesRunning = true;
      requestAnimationFrame(drawParticles);
    }
  });

  /* 3D tilt on the pertemuan rail */
  const railPanelEl = document.querySelector(".rail");
  railPanelEl.addEventListener("pointermove", (event) => {
    const rect = railPanelEl.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    railPanelEl.style.transform =
      `perspective(900px) rotateY(${x * 7}deg) rotateX(${y * -7}deg)`;
  });
  railPanelEl.addEventListener("pointerleave", () => {
    railPanelEl.style.transform = "";
  });

  /* Magnetic primary buttons */
  let magneticFrame = null;
  document.addEventListener("pointermove", (event) => {
    if (magneticFrame) return;
    magneticFrame = requestAnimationFrame(() => {
      magneticFrame = null;
      document.querySelectorAll(".btn-primary").forEach((button) => {
      const rect = button.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
        button.style.translate = distance < 110
          ? `${dx * 0.14}px ${dy * 0.22}px`
          : "";
      });
    });
  }, { passive: true });

  /* Typewriter placeholder cycling real titles */
  const searchInput = els.search;
  let typeTimer = null;
  const startTypewriter = () => {
    const examples = allSlides.length
      ? allSlides.map((slide) => slide.judul.slice(0, window.innerWidth < 640 ? 26 : 42))
      : ["graph traversal", "normalisasi basis data", "routing dasar"];
    let exampleIndex = 0;
    let charIndex = 0;
    let deleting = false;
    const step = () => {
      if (document.activeElement === searchInput || searchInput.value || document.body.classList.contains("motion-paused")) {
        typeTimer = window.setTimeout(step, 900);
        return;
      }
      const word = examples[exampleIndex % examples.length];
      charIndex += deleting ? -1 : 1;
      searchInput.placeholder = `Contoh: ${word.slice(0, charIndex)}`;
      let delay = deleting ? 26 : 58;
      if (!deleting && charIndex === word.length) {
        delay = 1700;
        deleting = true;
      } else if (deleting && charIndex === 0) {
        deleting = false;
        exampleIndex += 1;
        delay = 350;
        if (exampleIndex >= examples.length) {
          searchInput.placeholder = `Contoh: ${examples[0]}`;
          return;
        }
      }
      typeTimer = window.setTimeout(step, delay);
    };
    step();
  };
  window.setTimeout(startTypewriter, 1600);
}

/* Curtain runs once per session, then leaves the DOM */
const curtain = document.querySelector(".curtain");
if (curtain) {
  if (sessionStorage.getItem("gam-curtain-seen")) {
    curtain.remove();
  } else {
    sessionStorage.setItem("gam-curtain-seen", "1");
    window.setTimeout(() => curtain.remove(), 1400);
  }
}

/* Pause toggle for ambient motion */
const pauseButton = document.getElementById("btn-pause-motion");
if (pauseButton) {
  const applyPause = (paused) => {
    document.body.classList.toggle("motion-paused", paused);
    pauseButton.setAttribute("aria-pressed", String(paused));
    pauseButton.textContent = paused ? "Lanjutkan gerak" : "Jeda gerak";
    localStorage.setItem("gam-motion-paused", paused ? "1" : "0");
  };
  applyPause(localStorage.getItem("gam-motion-paused") === "1");
  pauseButton.addEventListener("click", () =>
    applyPause(!document.body.classList.contains("motion-paused")),
  );
}
renderTicker();

/* Start */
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
    renderTicker();
    renderMatkulNav();
    renderStats();
    render();
  }
}
init();
