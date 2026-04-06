const STORAGE_KEY = "dhafaf_system_v1";

const defaultData = {
  settings: {
    companyName: "شركة ضفاف البحر للتجارة العامة والتخليص الكمركي والنقل العام",
    defaultTax: 15,
    defaultProfitPerUnit: 750000,
    phone: "",
    address: ""
  },
  companies: [],
  selectedCompanyId: null,
  theme: "dark"
};

let appData = loadData();

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultData);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultData),
      ...parsed,
      settings: { ...defaultData.settings, ...(parsed.settings || {}) },
      companies: Array.isArray(parsed.companies) ? parsed.companies : []
    };
  } catch {
    return structuredClone(defaultData);
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

function uid(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("ar-IQ").format(num);
}

function formatDate(date) {
  if (!date) return "-";
  return new Intl.DateTimeFormat("ar-IQ").format(new Date(date));
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function currentCompany() {
  return appData.companies.find(c => c.id === appData.selectedCompanyId) || null;
}

function ensureCollections(company) {
  company.containers ||= [];
  company.payments ||= [];
  company.clearance ||= [];
  company.bills ||= [];
}

function computeContainer(container) {
  const count = Number(container.count || 0);
  const perUnit = Number(container.profitPerUnit || 0);
  const autoProfit = count * perUnit;
  const finalProfit = container.manualProfit !== "" && container.manualProfit !== null && container.manualProfit !== undefined
    ? Number(container.manualProfit || 0)
    : autoProfit;
  const taxRate = Number(container.taxRate || 0);
  const taxAmount = (finalProfit * taxRate) / 100;
  const netProfit = finalProfit - taxAmount;
  return { autoProfit, finalProfit, taxAmount, netProfit };
}

function companyMetrics(company) {
  ensureCollections(company);
  const containers = company.containers.map(c => ({ ...c, calc: computeContainer(c) }));
  const totalContainers = containers.reduce((s, c) => s + Number(c.count || 0), 0);
  const grossProfit = containers.reduce((s, c) => s + c.calc.finalProfit, 0);
  const tax = containers.reduce((s, c) => s + c.calc.taxAmount, 0);
  const net = containers.reduce((s, c) => s + c.calc.netProfit, 0);
  const paymentsIn = company.payments.filter(p => ["قبض", "تسديد"].includes(p.type)).reduce((s, p) => s + Number(p.amount || 0), 0);
  const paymentsOut = company.payments.filter(p => p.type === "صرف").reduce((s, p) => s + Number(p.amount || 0), 0);
  const clearanceFees = company.clearance.reduce((s, c) => s + Number(c.fees || 0), 0);
  const billAmounts = company.bills.reduce((s, b) => s + Number(b.amount || 0), 0);
  const debt = Math.max(0, billAmounts + clearanceFees - paymentsIn + paymentsOut);
  return { totalContainers, grossProfit, tax, net, paymentsIn, paymentsOut, clearanceFees, billAmounts, debt };
}

function allMetrics() {
  const total = { companies: appData.companies.length, totalContainers: 0, grossProfit: 0, tax: 0, net: 0, debt: 0 };
  appData.companies.forEach(company => {
    const m = companyMetrics(company);
    total.totalContainers += m.totalContainers;
    total.grossProfit += m.grossProfit;
    total.tax += m.tax;
    total.net += m.net;
    total.debt += m.debt;
  });
  return total;
}

function setActiveTab(tabName) {
  document.querySelectorAll(".tab-page").forEach(page => page.classList.toggle("active", page.id === `tab-${tabName}`));
  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tabName));
}

function setActiveSubtab(name) {
  document.querySelectorAll(".subtab-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.subtab === name));
  document.querySelectorAll(".subtab-page").forEach(page => page.classList.toggle("active", page.id === `subtab-${name}`));
}

function openModal(id) { document.getElementById(id).classList.add("show"); }
function closeModal(id) { document.getElementById(id).classList.remove("show"); }

function renderDashboard() {
  const stats = allMetrics();
  const statsBox = document.getElementById("dashboardStats");
  const items = [
    ["عدد الشركات", stats.companies, "شركة مسجلة"],
    ["مجموع الحاويات", formatCurrency(stats.totalContainers), "إجمالي كل الشركات"],
    ["إجمالي الأرباح", formatCurrency(stats.grossProfit), "قبل الضريبة"],
    ["إجمالي الضرائب", formatCurrency(stats.tax), "استقطاع تلقائي"],
    ["صافي الربح", formatCurrency(stats.net), "بعد الضريبة"],
    ["إجمالي الديون", formatCurrency(stats.debt), "حسب القيود الحالية"]
  ];
  statsBox.innerHTML = items.map(([label, value, mini]) => `
    <div class="stat-card">
      <div class="label">${label}</div>
      <div class="value">${value}</div>
      <div class="mini">${mini}</div>
    </div>
  `).join("");

  const activities = [];
  appData.companies.forEach(company => {
    ensureCollections(company);
    company.containers.forEach(item => activities.push({ type: "حاويات", text: `${company.name} - ${item.customer}`, date: item.date }));
    company.payments.forEach(item => activities.push({ type: "دفعة", text: `${company.name} - ${item.party}`, date: item.date }));
  });
  activities.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  document.getElementById("recentActivities").innerHTML = activities.length
    ? activities.slice(0, 8).map(item => `
      <div class="list-item">
        <div>
          <strong>${item.type}</strong>
          <div>${item.text}</div>
        </div>
        <small>${formatDate(item.date)}</small>
      </div>`).join("")
    : "لا توجد عمليات بعد";

  document.getElementById("quickSummary").innerHTML = `
    <div class="list-item"><span>أعلى أولوية حالياً</span><strong>${appData.companies.length ? "متابعة الشركات والتقارير" : "إضافة أول شركة"}</strong></div>
    <div class="list-item"><span>ربح الحاوية الافتراضي</span><strong>${formatCurrency(appData.settings.defaultProfitPerUnit)}</strong></div>
    <div class="list-item"><span>الضريبة الافتراضية</span><strong>${appData.settings.defaultTax}%</strong></div>
    <div class="list-item"><span>الوضع</span><strong>${appData.theme === "light" ? "نهاري" : "ليلي"}</strong></div>
  `;
}

function renderCompanies() {
  const q = document.getElementById("companySearch").value.trim().toLowerCase();
  const list = document.getElementById("companiesList");
  const companies = appData.companies.filter(c => !q || c.name.toLowerCase().includes(q) || (c.clientName || "").toLowerCase().includes(q));
  if (!companies.length) {
    list.innerHTML = `<div class="empty-state-large glass full-span"><h3>لا توجد شركات مطابقة</h3></div>`;
    return;
  }
  list.innerHTML = companies.map(company => {
    const m = companyMetrics(company);
    return `
      <div class="company-card">
        <h4>${company.name}</h4>
        <p><i class="fa-solid fa-user"></i> ${company.clientName || "بدون اسم زبون"}</p>
        <p><i class="fa-solid fa-boxes-stacked"></i> حاويات: ${formatCurrency(m.totalContainers)}</p>
        <p><i class="fa-solid fa-chart-line"></i> صافي الربح: ${formatCurrency(m.net)}</p>
        <p><i class="fa-solid fa-phone"></i> ${company.phone || "-"}</p>
        <div class="company-actions">
          <button class="primary-btn" onclick="selectCompany('${company.id}')">فتح</button>
          <button class="secondary-btn" onclick="startEditCompany('${company.id}')">تعديل</button>
          <button class="danger-btn" onclick="deleteCompany('${company.id}')">حذف</button>
        </div>
      </div>`;
  }).join("");
  renderReportCompanyFilter();
}

function renderSelectedCompany() {
  const company = currentCompany();
  const empty = document.getElementById("noSelectedCompany");
  const view = document.getElementById("selectedCompanyView");
  if (!company) {
    empty.classList.remove("hidden");
    view.classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  view.classList.remove("hidden");
  document.getElementById("selectedCompanyName").textContent = company.name;
  document.getElementById("selectedCompanyMeta").textContent = `${company.clientName || "بدون اسم زبون"} • ${company.phone || "بدون هاتف"}`;
  const m = companyMetrics(company);
  document.getElementById("companyStats").innerHTML = [
    ["مجموع الحاويات", formatCurrency(m.totalContainers)],
    ["مجموع الأرباح", formatCurrency(m.grossProfit)],
    ["مجموع الضرائب", formatCurrency(m.tax)],
    ["صافي الربح", formatCurrency(m.net)],
    ["الديون", formatCurrency(m.debt)],
    ["الدفعات", formatCurrency(m.paymentsIn)]
  ].map(([label, value]) => `<div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div></div>`).join("");

  renderContainerTable();
  renderPaymentsTable();
  renderClearanceTable();
  renderBillsTable();
}

function renderContainerTable() {
  const company = currentCompany();
  if (!company) return;
  ensureCollections(company);
  const monthFilter = document.getElementById("containerMonthFilter").value;
  let items = [...company.containers].sort((a,b) => (b.date || "").localeCompare(a.date || ""));
  if (monthFilter) items = items.filter(item => (item.date || "").startsWith(monthFilter));
  document.getElementById("containersTableBody").innerHTML = items.length ? items.map(item => {
    const calc = computeContainer(item);
    return `
      <tr>
        <td><input type="checkbox" class="invoice-check" value="${item.id}"></td>
        <td>${formatDate(item.date)}</td>
        <td>${item.customer}</td>
        <td>${formatCurrency(item.count)}</td>
        <td>${formatCurrency(item.profitPerUnit)}</td>
        <td>${formatCurrency(calc.finalProfit)}</td>
        <td>${formatCurrency(calc.taxAmount)}</td>
        <td>${formatCurrency(calc.netProfit)}</td>
        <td>
          <div class="table-actions">
            <button class="secondary-btn" onclick="editContainer('${item.id}')">تعديل</button>
            <button class="danger-btn" onclick="deleteItem('containers','${item.id}')">حذف</button>
          </div>
        </td>
      </tr>`;
  }).join("") : `<tr><td colspan="9">لا توجد عمليات حاويات</td></tr>`;
}

function renderPaymentsTable() {
  const company = currentCompany();
  if (!company) return;
  ensureCollections(company);
  document.getElementById("paymentsTableBody").innerHTML = company.payments.length ? [...company.payments].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(item => `
    <tr>
      <td>${formatDate(item.date)}</td><td>${item.party}</td><td>${item.type}</td><td>${formatCurrency(item.amount)}</td><td>${item.notes || "-"}</td>
      <td><div class="table-actions"><button class="secondary-btn" onclick="editPayment('${item.id}')">تعديل</button><button class="danger-btn" onclick="deleteItem('payments','${item.id}')">حذف</button></div></td>
    </tr>`).join("") : `<tr><td colspan="6">لا توجد دفعات</td></tr>`;
}

function renderClearanceTable() {
  const company = currentCompany();
  if (!company) return;
  ensureCollections(company);
  document.getElementById("clearanceTableBody").innerHTML = company.clearance.length ? [...company.clearance].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(item => `
    <tr>
      <td>${formatDate(item.date)}</td><td>${item.description}</td><td>${formatCurrency(item.fees)}</td>
      <td><span class="badge ${item.status === "مكتمل" ? "success" : item.status === "قيد المعالجة" ? "warn" : "danger"}">${item.status}</span></td>
      <td>${item.notes || "-"}</td>
      <td><div class="table-actions"><button class="secondary-btn" onclick="editClearance('${item.id}')">تعديل</button><button class="danger-btn" onclick="deleteItem('clearance','${item.id}')">حذف</button></div></td>
    </tr>`).join("") : `<tr><td colspan="6">لا توجد عمليات تخليص</td></tr>`;
}

function renderBillsTable() {
  const company = currentCompany();
  if (!company) return;
  ensureCollections(company);
  document.getElementById("billsTableBody").innerHTML = company.bills.length ? [...company.bills].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(item => `
    <tr>
      <td>${formatDate(item.date)}</td><td>${item.number}</td><td>${item.type || "-"}</td><td>${formatCurrency(item.amount)}</td><td>${item.details || "-"}</td>
      <td><div class="table-actions"><button class="secondary-btn" onclick="editBill('${item.id}')">تعديل</button><button class="danger-btn" onclick="deleteItem('bills','${item.id}')">حذف</button></div></td>
    </tr>`).join("") : `<tr><td colspan="6">لا توجد بوالص</td></tr>`;
}

function renderReportCompanyFilter() {
  const select = document.getElementById("reportCompanyFilter");
  select.innerHTML = `<option value="all">كل الشركات</option>` + appData.companies.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
}

function renderSettings() {
  document.getElementById("settingCompanyName").value = appData.settings.companyName || "";
  document.getElementById("settingDefaultTax").value = appData.settings.defaultTax ?? 15;
  document.getElementById("settingDefaultProfitPerUnit").value = appData.settings.defaultProfitPerUnit ?? 750000;
  document.getElementById("settingPhone").value = appData.settings.phone || "";
  document.getElementById("settingAddress").value = appData.settings.address || "";
  document.body.classList.toggle("light", appData.theme === "light");
  document.querySelector("#toggleThemeBtn i").className = appData.theme === "light" ? "fa-solid fa-sun" : "fa-solid fa-moon";
}

function renderAll() {
  saveData();
  renderDashboard();
  renderCompanies();
  renderSelectedCompany();
  renderSettings();
}

function resetCompanyForm() {
  document.getElementById("companyForm").reset();
  document.getElementById("companyId").value = "";
  document.getElementById("companyModalTitle").textContent = "إضافة شركة";
}

function selectCompany(id) {
  appData.selectedCompanyId = id;
  renderAll();
  setActiveTab("company");
}
window.selectCompany = selectCompany;

function startEditCompany(id) {
  const company = appData.companies.find(c => c.id === id);
  if (!company) return;
  document.getElementById("companyModalTitle").textContent = "تعديل شركة";
  document.getElementById("companyId").value = company.id;
  document.getElementById("companyName").value = company.name || "";
  document.getElementById("companyClientName").value = company.clientName || "";
  document.getElementById("companyPhone").value = company.phone || "";
  document.getElementById("companyAddress").value = company.address || "";
  document.getElementById("companyNotes").value = company.notes || "";
  openModal("companyModal");
}
window.startEditCompany = startEditCompany;

function deleteCompany(id) {
  if (!confirm("هل أنت متأكد من حذف الشركة؟")) return;
  appData.companies = appData.companies.filter(c => c.id !== id);
  if (appData.selectedCompanyId === id) appData.selectedCompanyId = null;
  renderAll();
  showToast("تم حذف الشركة");
}
window.deleteCompany = deleteCompany;

function deleteItem(collectionKey, id) {
  const company = currentCompany();
  if (!company || !confirm("هل تريد حذف هذا السجل؟")) return;
  company[collectionKey] = company[collectionKey].filter(item => item.id !== id);
  renderAll();
  showToast("تم الحذف بنجاح");
}
window.deleteItem = deleteItem;

function editContainer(id) {
  const company = currentCompany();
  const item = company?.containers.find(x => x.id === id);
  if (!item) return;
  document.getElementById("containerId").value = item.id;
  document.getElementById("containerDate").value = item.date || todayISO();
  document.getElementById("containerCustomer").value = item.customer || "";
  document.getElementById("containerCount").value = item.count || 0;
  document.getElementById("containerProfitPerUnit").value = item.profitPerUnit || 0;
  document.getElementById("containerManualProfit").value = item.manualProfit ?? "";
  document.getElementById("containerTaxRate").value = item.taxRate ?? appData.settings.defaultTax;
  document.getElementById("containerRef").value = item.ref || "";
  document.getElementById("containerNotes").value = item.notes || "";
  updateContainerAutoProfit();
  setActiveSubtab("containers");
}
window.editContainer = editContainer;

function editPayment(id) {
  const company = currentCompany();
  const item = company?.payments.find(x => x.id === id);
  if (!item) return;
  document.getElementById("paymentId").value = item.id;
  document.getElementById("paymentDate").value = item.date || todayISO();
  document.getElementById("paymentParty").value = item.party || "";
  document.getElementById("paymentAmount").value = item.amount || 0;
  document.getElementById("paymentType").value = item.type || "قبض";
  document.getElementById("paymentNotes").value = item.notes || "";
  setActiveSubtab("payments");
}
window.editPayment = editPayment;

function editClearance(id) {
  const company = currentCompany();
  const item = company?.clearance.find(x => x.id === id);
  if (!item) return;
  document.getElementById("clearanceId").value = item.id;
  document.getElementById("clearanceDate").value = item.date || todayISO();
  document.getElementById("clearanceDescription").value = item.description || "";
  document.getElementById("clearanceFees").value = item.fees || 0;
  document.getElementById("clearanceStatus").value = item.status || "مكتمل";
  document.getElementById("clearanceNotes").value = item.notes || "";
  setActiveSubtab("clearance");
}
window.editClearance = editClearance;

function editBill(id) {
  const company = currentCompany();
  const item = company?.bills.find(x => x.id === id);
  if (!item) return;
  document.getElementById("billId").value = item.id;
  document.getElementById("billDate").value = item.date || todayISO();
  document.getElementById("billNumber").value = item.number || "";
  document.getElementById("billType").value = item.type || "";
  document.getElementById("billAmount").value = item.amount || 0;
  document.getElementById("billDetails").value = item.details || "";
  setActiveSubtab("bills");
}
window.editBill = editBill;

function updateContainerAutoProfit() {
  const count = Number(document.getElementById("containerCount").value || 0);
  const perUnit = Number(document.getElementById("containerProfitPerUnit").value || 0);
  document.getElementById("containerAutoProfit").value = count * perUnit;
}

function generateReport(customContainerIds = null) {
  const companyFilter = document.getElementById("reportCompanyFilter").value;
  const reportType = document.getElementById("reportType").value;
  const range = document.getElementById("reportRange").value;
  const dateValue = document.getElementById("reportDate").value || todayISO();
  let companies = companyFilter === "all" ? appData.companies : appData.companies.filter(c => c.id === companyFilter);
  if (customContainerIds && currentCompany()) companies = [currentCompany()];

  const reportBlocks = companies.map(company => {
    ensureCollections(company);
    let containers = [...company.containers];
    if (customContainerIds) containers = containers.filter(c => customContainerIds.includes(c.id));
    else if (range === "day") containers = containers.filter(c => c.date === dateValue);
    else if (range === "month") containers = containers.filter(c => (c.date || "").slice(0, 7) === dateValue.slice(0, 7));
    else if (range === "year") containers = containers.filter(c => (c.date || "").slice(0, 4) === dateValue.slice(0, 4));

    const metrics = {
      totalContainers: containers.reduce((s, c) => s + Number(c.count || 0), 0),
      grossProfit: containers.reduce((s, c) => s + computeContainer(c).finalProfit, 0),
      tax: containers.reduce((s, c) => s + computeContainer(c).taxAmount, 0),
      net: containers.reduce((s, c) => s + computeContainer(c).netProfit, 0)
    };

    return `
      <div class="report-section">
        <h3>${company.name}</h3>
        <small>${company.clientName || ""}</small>
        <div class="report-stats">
          <div class="report-stat"><strong>عدد الحاويات</strong><div>${formatCurrency(metrics.totalContainers)}</div></div>
          ${reportType === "internal" ? `
          <div class="report-stat"><strong>مجموع الأرباح</strong><div>${formatCurrency(metrics.grossProfit)}</div></div>
          <div class="report-stat"><strong>مجموع الضرائب</strong><div>${formatCurrency(metrics.tax)}</div></div>
          <div class="report-stat"><strong>صافي الربح</strong><div>${formatCurrency(metrics.net)}</div></div>` : ""}
        </div>
        <table class="report-table">
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>الزبون</th>
              <th>عدد الحاويات</th>
              <th>ربح/حاوية</th>
              ${reportType === "internal" ? "<th>الربح</th><th>الضريبة</th><th>الصافي</th>" : ""}
              <th>ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            ${containers.length ? containers.map(item => {
              const calc = computeContainer(item);
              return `<tr>
                <td>${formatDate(item.date)}</td>
                <td>${item.customer}</td>
                <td>${formatCurrency(item.count)}</td>
                <td>${formatCurrency(item.profitPerUnit)}</td>
                ${reportType === "internal" ? `<td>${formatCurrency(calc.finalProfit)}</td><td>${formatCurrency(calc.taxAmount)}</td><td>${formatCurrency(calc.netProfit)}</td>` : ""}
                <td>${item.notes || "-"}</td>
              </tr>`;
            }).join("") : `<tr><td colspan="${reportType === "internal" ? 7 : 5}">لا توجد بيانات ضمن الفترة المحددة</td></tr>`}
          </tbody>
        </table>
      </div>`;
  }).join("");

  document.getElementById("reportOutput").innerHTML = `
    <div class="report-head">
      <div>
        <h2>${appData.settings.companyName}</h2>
        <div class="report-meta">الهاتف: ${appData.settings.phone || "-"} • العنوان: ${appData.settings.address || "-"}</div>
        <div class="report-title">${customContainerIds ? "فاتورة / كشف محدد" : (reportType === "internal" ? "تقرير داخلي" : "كشف حساب للزبون")}</div>
        <div class="report-meta">التاريخ المرجعي: ${formatDate(dateValue)} • الفترة: ${range === "day" ? "يومي" : range === "month" ? "شهري" : range === "year" ? "سنوي" : "الكل"}</div>
      </div>
      <img src="logo.png" alt="logo">
    </div>
    ${reportBlocks || "<div class='report-section'>لا توجد بيانات</div>"}
  `;
}

function initDefaults() {
  document.getElementById("containerDate").value = todayISO();
  document.getElementById("paymentDate").value = todayISO();
  document.getElementById("clearanceDate").value = todayISO();
  document.getElementById("billDate").value = todayISO();
  document.getElementById("reportDate").value = todayISO();
  document.getElementById("containerTaxRate").value = appData.settings.defaultTax;
  document.getElementById("containerProfitPerUnit").value = appData.settings.defaultProfitPerUnit;
  updateContainerAutoProfit();
}

function attachEvents() {
  document.querySelectorAll(".nav-btn").forEach(btn => btn.addEventListener("click", () => setActiveTab(btn.dataset.tab)));
  document.querySelectorAll(".subtab-btn").forEach(btn => btn.addEventListener("click", () => setActiveSubtab(btn.dataset.subtab)));
  document.querySelectorAll(".modal-close").forEach(btn => btn.addEventListener("click", () => closeModal(btn.dataset.close)));

  document.getElementById("addCompanyBtn").addEventListener("click", () => { resetCompanyForm(); openModal("companyModal"); });
  document.getElementById("quickAddCompanyBtn").addEventListener("click", () => { resetCompanyForm(); openModal("companyModal"); setActiveTab("companies"); });
  document.getElementById("editSelectedCompanyBtn").addEventListener("click", () => currentCompany() && startEditCompany(currentCompany().id));
  document.getElementById("deleteSelectedCompanyBtn").addEventListener("click", () => currentCompany() && deleteCompany(currentCompany().id));
  document.getElementById("companySearch").addEventListener("input", renderCompanies);

  document.getElementById("companyForm").addEventListener("submit", e => {
    e.preventDefault();
    const id = document.getElementById("companyId").value;
    const payload = {
      id: id || uid("company"),
      name: document.getElementById("companyName").value.trim(),
      clientName: document.getElementById("companyClientName").value.trim(),
      phone: document.getElementById("companyPhone").value.trim(),
      address: document.getElementById("companyAddress").value.trim(),
      notes: document.getElementById("companyNotes").value.trim(),
      containers: [], payments: [], clearance: [], bills: []
    };
    if (id) {
      const old = appData.companies.find(c => c.id === id);
      payload.containers = old?.containers || [];
      payload.payments = old?.payments || [];
      payload.clearance = old?.clearance || [];
      payload.bills = old?.bills || [];
      appData.companies = appData.companies.map(c => c.id === id ? payload : c);
      showToast("تم تحديث الشركة");
    } else {
      appData.companies.unshift(payload);
      appData.selectedCompanyId = payload.id;
      showToast("تمت إضافة الشركة");
    }
    closeModal("companyModal");
    renderAll();
  });

  document.getElementById("containerCount").addEventListener("input", updateContainerAutoProfit);
  document.getElementById("containerProfitPerUnit").addEventListener("input", updateContainerAutoProfit);
  document.getElementById("resetContainerFormBtn").addEventListener("click", () => {
    document.getElementById("containerForm").reset();
    document.getElementById("containerId").value = "";
    initDefaults();
  });

  document.getElementById("containerForm").addEventListener("submit", e => {
    e.preventDefault();
    const company = currentCompany();
    if (!company) return showToast("اختر شركة أولاً");
    ensureCollections(company);
    const id = document.getElementById("containerId").value || uid("container");
    const payload = {
      id,
      date: document.getElementById("containerDate").value,
      customer: document.getElementById("containerCustomer").value.trim(),
      count: Number(document.getElementById("containerCount").value || 0),
      profitPerUnit: Number(document.getElementById("containerProfitPerUnit").value || 0),
      manualProfit: document.getElementById("containerManualProfit").value === "" ? "" : Number(document.getElementById("containerManualProfit").value),
      taxRate: Number(document.getElementById("containerTaxRate").value || 0),
      ref: document.getElementById("containerRef").value.trim(),
      notes: document.getElementById("containerNotes").value.trim()
    };
    const exists = company.containers.some(x => x.id === id);
    company.containers = exists ? company.containers.map(x => x.id === id ? payload : x) : [payload, ...company.containers];
    renderAll();
    document.getElementById("containerForm").reset();
    document.getElementById("containerId").value = "";
    initDefaults();
    showToast(exists ? "تم تحديث العملية" : "تمت إضافة عملية الحاويات");
  });

  document.getElementById("paymentForm").addEventListener("submit", e => {
    e.preventDefault();
    const company = currentCompany();
    if (!company) return showToast("اختر شركة أولاً");
    ensureCollections(company);
    const id = document.getElementById("paymentId").value || uid("payment");
    const payload = {
      id,
      date: document.getElementById("paymentDate").value,
      party: document.getElementById("paymentParty").value.trim(),
      amount: Number(document.getElementById("paymentAmount").value || 0),
      type: document.getElementById("paymentType").value,
      notes: document.getElementById("paymentNotes").value.trim()
    };
    const exists = company.payments.some(x => x.id === id);
    company.payments = exists ? company.payments.map(x => x.id === id ? payload : x) : [payload, ...company.payments];
    renderAll();
    document.getElementById("paymentForm").reset(); document.getElementById("paymentId").value = ""; document.getElementById("paymentDate").value = todayISO();
    showToast(exists ? "تم تحديث الدفعة" : "تمت إضافة الدفعة");
  });
  document.getElementById("resetPaymentFormBtn").addEventListener("click", () => { document.getElementById("paymentForm").reset(); document.getElementById("paymentId").value = ""; document.getElementById("paymentDate").value = todayISO(); });

  document.getElementById("clearanceForm").addEventListener("submit", e => {
    e.preventDefault();
    const company = currentCompany();
    if (!company) return showToast("اختر شركة أولاً");
    ensureCollections(company);
    const id = document.getElementById("clearanceId").value || uid("clearance");
    const payload = {
      id,
      date: document.getElementById("clearanceDate").value,
      description: document.getElementById("clearanceDescription").value.trim(),
      fees: Number(document.getElementById("clearanceFees").value || 0),
      status: document.getElementById("clearanceStatus").value,
      notes: document.getElementById("clearanceNotes").value.trim()
    };
    const exists = company.clearance.some(x => x.id === id);
    company.clearance = exists ? company.clearance.map(x => x.id === id ? payload : x) : [payload, ...company.clearance];
    renderAll();
    document.getElementById("clearanceForm").reset(); document.getElementById("clearanceId").value = ""; document.getElementById("clearanceDate").value = todayISO();
    showToast(exists ? "تم تحديث التخليص" : "تمت إضافة التخليص");
  });
  document.getElementById("resetClearanceFormBtn").addEventListener("click", () => { document.getElementById("clearanceForm").reset(); document.getElementById("clearanceId").value = ""; document.getElementById("clearanceDate").value = todayISO(); });

  document.getElementById("billForm").addEventListener("submit", e => {
    e.preventDefault();
    const company = currentCompany();
    if (!company) return showToast("اختر شركة أولاً");
    ensureCollections(company);
    const id = document.getElementById("billId").value || uid("bill");
    const payload = {
      id,
      date: document.getElementById("billDate").value,
      number: document.getElementById("billNumber").value.trim(),
      type: document.getElementById("billType").value.trim(),
      amount: Number(document.getElementById("billAmount").value || 0),
      details: document.getElementById("billDetails").value.trim()
    };
    const exists = company.bills.some(x => x.id === id);
    company.bills = exists ? company.bills.map(x => x.id === id ? payload : x) : [payload, ...company.bills];
    renderAll();
    document.getElementById("billForm").reset(); document.getElementById("billId").value = ""; document.getElementById("billDate").value = todayISO();
    showToast(exists ? "تم تحديث البوليصة" : "تمت إضافة البوليصة");
  });
  document.getElementById("resetBillFormBtn").addEventListener("click", () => { document.getElementById("billForm").reset(); document.getElementById("billId").value = ""; document.getElementById("billDate").value = todayISO(); });

  document.getElementById("containerMonthFilter").addEventListener("input", renderContainerTable);
  document.getElementById("generateReportBtn").addEventListener("click", () => generateReport());
  document.getElementById("printReportBtn").addEventListener("click", () => {
    if (!document.getElementById("reportOutput").innerHTML.trim()) generateReport();
    window.print();
  });
  document.getElementById("quickPrintDashboardBtn").addEventListener("click", () => { setActiveTab("reports"); generateReport(); setTimeout(() => window.print(), 150); });

  document.getElementById("customerInvoiceBtn").addEventListener("click", () => {
    const selected = [...document.querySelectorAll(".invoice-check:checked")].map(x => x.value);
    if (!selected.length) return showToast("حدد عملية أو أكثر لإصدار الفاتورة");
    setActiveTab("reports");
    document.getElementById("reportType").value = "customer";
    document.getElementById("reportCompanyFilter").value = currentCompany()?.id || "all";
    document.getElementById("reportRange").value = "all";
    generateReport(selected);
  });

  document.getElementById("settingsForm").addEventListener("submit", e => {
    e.preventDefault();
    appData.settings.companyName = document.getElementById("settingCompanyName").value.trim();
    appData.settings.defaultTax = Number(document.getElementById("settingDefaultTax").value || 0);
    appData.settings.defaultProfitPerUnit = Number(document.getElementById("settingDefaultProfitPerUnit").value || 0);
    appData.settings.phone = document.getElementById("settingPhone").value.trim();
    appData.settings.address = document.getElementById("settingAddress").value.trim();
    renderAll();
    initDefaults();
    showToast("تم حفظ الإعدادات");
  });

  document.getElementById("toggleThemeBtn").addEventListener("click", () => {
    appData.theme = appData.theme === "light" ? "dark" : "light";
    renderAll();
  });

  document.getElementById("exportDataBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "dhafaf-system-backup.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("importDataInput").addEventListener("change", async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      appData = {
        ...structuredClone(defaultData),
        ...parsed,
        settings: { ...defaultData.settings, ...(parsed.settings || {}) },
        companies: Array.isArray(parsed.companies) ? parsed.companies : []
      };
      renderAll();
      initDefaults();
      showToast("تم استيراد النسخة بنجاح");
    } catch {
      showToast("فشل استيراد الملف");
    }
    e.target.value = "";
  });

  document.getElementById("resetAllBtn").addEventListener("click", () => {
    if (!confirm("سيتم حذف كل البيانات المحلية. هل تريد المتابعة؟")) return;
    appData = structuredClone(defaultData);
    renderAll();
    initDefaults();
    showToast("تم مسح البيانات");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  attachEvents();
  renderAll();
  initDefaults();
  generateReport();
});
