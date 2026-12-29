"use strict";

const $ = id => document.getElementById(id);

const categories = [
    "Sensor",
    "Microcontroller",
    "Measuring instrument",
    "Components",
    "Accessories"
];

const state = {
    csrf: "",
    user: null,
    equipment: [],
    loans: [],
    today: "",
    page: "overview",
    loanStatus: ""
};

let confirmAction = null;
let toastTimer;

function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = String(text);
    return node;
}

const n = value => Number(value) || 0;

const number = value => n(value).toLocaleString("en-US");

const stockStatus = row =>
    n(row.available) === 0 ? "out" :
    n(row.available) <= 2 ? "low" : "available";

const equipmentById = id =>
    state.equipment.find(row => n(row.id) === n(id));

const loanById = id =>
    state.loans.find(row => n(row.id) === n(id));

const activeLoans = () =>
    state.loans.filter(row => row.status !== "returned");

const matching = (query, ...values) =>
    values.some(value =>
        String(value ?? "").toLowerCase().includes(query)
    );

const fmtDate = value => {
    if (!value) return "—";

    const date = new Date(String(value).slice(0, 10) + "T12:00:00");

    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
};

function showError(id, message = "") {
    const target = $(id);
    target.textContent = message;
    target.hidden = !message;
}

function toast(message) {
    clearTimeout(toastTimer);

    $("toast").textContent = message;
    $("toast").hidden = false;

    toastTimer = setTimeout(() => {
        $("toast").hidden = true;
    }, 4200);
}

// API

async function api(action, body = null) {
    const options = {
        credentials: "same-origin",
        cache: "no-store"
    };

    if (body !== null) {
        options.method = "POST";
        options.headers = {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrf
        };
        options.body = JSON.stringify(body);
    }

    let response;

    try {
        response = await fetch(
            "api.php?action=" + encodeURIComponent(action),
            options
        );
    } catch {
        throw new Error(
            "Cannot connect. Start Apache and open LabDesk through http://localhost/LabDesk/."
        );
    }

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(
            "Server response is not JSON. Open through Apache/XAMPP and check the PHP error log."
        );
    }

    if (!response.ok) {
        if (response.status === 401 && action !== "login") {
            showLogin();
        }

        throw new Error(result.error || "Request failed.");
    }

    return result;
}

// AUTHENTICATION

function applySession(result) {
    state.csrf = result.csrf;
    state.user = result.user;
    state.today = result.today;
}

function showLogin() {
    state.user = null;

    for (const modal of document.querySelectorAll("dialog[open]")) {
        modal.close();
    }

    $("workspace").hidden = true;
    $("login-screen").hidden = false;
    $("login-form").reset();

    closeNav();
}

function showWorkspace() {
    $("login-screen").hidden = true;
    $("workspace").hidden = false;

    $("user-name").textContent = state.user.display_name;
    $("today-label").textContent = fmtDate(state.today);

    showPage(location.hash.slice(1) || "overview");
}

async function refresh() {
    try {
        const result = await api("dashboard");

        state.equipment = result.equipment;
        state.loans = result.loans;
        state.today = result.today;

        $("today-label").textContent = fmtDate(state.today);

        showError("global-error");
        renderAll();

    } catch (error) {
        if (!state.user) {
            showError("login-error", error.message);
        } else {
            showError("global-error", error.message);
        }
    }
}

async function submitForm(form, errorId, task) {
    const button = form.querySelector('button[type="submit"]');

    if (button.disabled) return;

    button.disabled = true;
    showError(errorId);

    try {
        await task();
    } catch (error) {
        showError(errorId, error.message);
    } finally {
        button.disabled = false;
    }
}

function formObject(form) {
    return Object.fromEntries(new FormData(form).entries());
}

// NAVIGATION

function closeNav() {
    $("sidebar").classList.remove("open");
    $("scrim").hidden = true;
    $("menu").setAttribute("aria-expanded", "false");
}

const pageNames = {
    overview: "Overview",
    inventory: "Inventory",
    loans: "Loans & returns"
};

function showPage(page) {
    if (!(page in pageNames)) {
        page = "overview";
    }

    state.page = page;

    for (const key of Object.keys(pageNames)) {
        $(key).hidden = key !== page;
    }

    $("breadcrumb-page").textContent = pageNames[page];

    document.querySelectorAll(".nav-link").forEach(link => {
        const selected = link.dataset.page === page;

        link.classList.toggle("active", selected);

        if (selected) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });

    closeNav();
}

function navigate(page) {
    showPage(page);

    history.replaceState(null, "", "#" + state.page);

    window.scrollTo({
        top: 0,
        behavior: "instant"
    });
}

window.addEventListener("hashchange", () => {
    if (state.user) {
        showPage(location.hash.slice(1));
    }
});

// COMPONENTS

function statusBadge(status) {
    const labels = {
        available: "Available",
        low: "Low stock",
        out: "Out of stock",
        active: "Active",
        overdue: "Overdue",
        returned: "Returned"
    };

    return el("span", "status " + status, labels[status] || status);
}

function actionButton(label, action, id, className = "") {
    const button = el("button", "action " + className, label);

    button.type = "button";
    button.dataset.action = action;

    if (id !== undefined) {
        button.dataset.id = id;
    }

    return button;
}

function cell(row, value, className = "") {
    const td = el("td", className);

    if (value instanceof Node) {
        td.append(value);
    } else {
        td.textContent = String(value ?? "");
    }

    row.append(td);

    return td;
}

function nameBlock(name, sub = "", code = false) {
    const box = el("div");

    box.append(el("strong", "cell-name", name));

    if (sub) {
        box.append(
            el("small", code ? "cell-code" : "cell-sub", sub)
        );
    }

    return box;
}

function emptyTable(target, columns, message) {
    const row = el("tr");
    const td = el("td", "empty", message);

    td.colSpan = columns;

    row.append(td);
    target.append(row);
}

// OVERVIEW

function renderOverview() {
    const total = state.equipment.reduce(
        (sum, row) => sum + n(row.total_qty), 0
    );

    const available = state.equipment.reduce(
        (sum, row) => sum + n(row.available), 0
    );

    const current = activeLoans();

    const overdue = current.filter(
        loan => loan.status === "overdue"
    );

    const low = state.equipment.filter(
        row => stockStatus(row) !== "available"
    );

    const pct = total
        ? Math.round(available / total * 100)
        : 0;

    $("kpi-types").textContent = number(state.equipment.length);
    $("kpi-units").textContent = number(total);
    $("kpi-available").textContent = number(available);

    $("kpi-active-label").textContent =
        number(total - available) + " units on loan";

    $("kpi-overdue").textContent = number(overdue.length);
    $("nav-stock").textContent = number(state.equipment.length);
    $("nav-loans").textContent = number(current.length);
    $("ready-count").textContent = number(available);
    $("ready-total").textContent = "of " + number(total) + " units";
    $("readiness-pct").textContent = pct + "%";
    $("ready-bar").style.width = pct + "%";

    const categoryList = $("category-bars");

    categoryList.replaceChildren();

    for (const category of categories) {
        const matchingRows = state.equipment.filter(
            r => r.category === category
        );

        if (!matchingRows.length) continue;

        const qty = matchingRows.reduce(
            (sum, r) => sum + n(r.total_qty), 0
        );

        const free = matchingRows.reduce(
            (sum, r) => sum + n(r.available), 0
        );

        const bar = el("div", "category-row");
        const track = el("div", "category-track");
        const fill = el("i");

        fill.style.width = qty
            ? 100 * free / qty + "%"
            : "0%";

        track.append(fill);

        bar.append(
            el("span", "", category),
            track,
            el("span", "category-number", number(free) + " / " + number(qty))
        );

        categoryList.append(bar);
    }

    if (!state.equipment.length) {
        categoryList.append(
            el("p", "empty", "No equipment records yet.")
        );
    }

    const attention = $("attention-list");

    attention.replaceChildren();

    $("attention-count").textContent = overdue.length + low.length;

    for (const loan of overdue) {
        const row = el("div", "attention-row");

        const icon = el("span", "attention-icon urgent", "!");

        const detail = el("div", "attention-text");

        detail.append(
            el("strong", "", loan.equipment_name),
            el(
                "small", "",
                loan.borrower + " · Due " + fmtDate(loan.due_date)
            )
        );

        const button = el("button", "text-btn", "Return");

        button.type = "button";
        button.dataset.action = "return-loan";
        button.dataset.id = loan.id;

        row.append(icon, detail, button);
        attention.append(row);
    }

    for (const item of low) {
        const row = el("div", "attention-row");

        const icon = el(
            "span",
            "attention-icon",
            n(item.available) ? "↓" : "!"
        );

        const detail = el("div", "attention-text");

        detail.append(
            el("strong", "", item.name),
            el(
                "small", "",
                number(item.available) + " of " +
                number(item.total_qty) + " units available"
            )
        );

        const button = el("button", "text-btn", "Stock");

        button.type = "button";
        button.dataset.pageLink = "inventory";
        button.dataset.search = item.code;

        row.append(icon, detail, button);
        attention.append(row);
    }

    if (!overdue.length && !low.length) {
        attention.append(
            el("p", "empty", "All clear. No overdue loans or low stock.")
        );
    }

    const recent = $("recent-rows");

    recent.replaceChildren();

    const loans = state.loans.slice(0, 5);

    if (!loans.length) {
        emptyTable(recent, 6, "No loans recorded yet.");
    }

    for (const loan of loans) {
        const tr = el("tr");

        cell(tr, nameBlock(loan.equipment_name, loan.code, true));
        cell(tr, loan.borrower);
        cell(tr, number(loan.quantity), "qty");
        cell(tr, fmtDate(loan.due_date));
        cell(tr, statusBadge(loan.status));

        cell(
            tr,
            loan.status === "returned"
                ? "—"
                : actionButton("Return", "return-loan", loan.id, "return")
        );

        recent.append(tr);
    }
}

// INVENTORY

function renderInventory() {
    const query = $("inventory-search").value.trim().toLowerCase();

    const category = $("category-filter").value;
    const status = $("stock-filter").value;

    const rows = state.equipment.filter(row =>
        (!category || row.category === category) &&
        (!status || stockStatus(row) === status) &&
        matching(query, row.name, row.code, row.location, row.category)
    );

    $("inventory-count").textContent =
        rows.length + " of " + state.equipment.length + " records";

    const target = $("inventory-rows");

    target.replaceChildren();

    if (!rows.length) {
        emptyTable(target, 6, "No matching equipment records.");
    }

    for (const item of rows) {
        const row = el("tr");

        cell(row, nameBlock(item.name, item.code, true));
        cell(row, item.category);
        cell(row, item.location);

        const stock = el("div", "stock-mini");

        stock.append(
            el(
                "span",
                "qty",
                number(item.available) + " / " + number(item.total_qty)
            )
        );

        const track = el("div", "stock-mini-track");
        const fill = el("i");

        fill.style.width = n(item.total_qty)
            ? Math.max(0, 100 * n(item.available) / n(item.total_qty)) + "%"
            : "0%";

        track.append(fill);
        stock.append(track);

        cell(row, stock);
        cell(row, statusBadge(stockStatus(item)));

        const actions = el("div", "actions");

        const borrow = actionButton(
            "Loan", "new-loan", item.id
        );

        borrow.disabled = n(item.available) < 1;

        const edit = actionButton(
            "Edit", "edit-equipment", item.id
        );

        const remove = actionButton(
            "Delete", "delete-equipment", item.id, "delete"
        );

        remove.disabled = n(item.history_count) > 0;

        if (remove.disabled) {
            remove.title = "Cannot delete equipment with loan history";
        }

        actions.append(borrow, edit, remove);

        cell(row, actions);

        target.append(row);
    }
}

// LOANS AND RETURNS

function renderLoans() {
    const query = $("loan-search").value.trim().toLowerCase();

    const rows = state.loans.filter(row =>
        (!state.loanStatus || row.status === state.loanStatus) &&
        matching(
            query,
            row.equipment_name,
            row.code,
            row.borrower,
            row.purpose
        )
    );

    $("loans-total").textContent = state.loans.length;

    $("loan-count").textContent =
        rows.length + " of " + state.loans.length + " loan records";

    const target = $("loan-rows");

    target.replaceChildren();

    if (!rows.length) {
        emptyTable(target, 8, "No matching loan records.");
    }

    for (const loan of rows) {
        const tr = el("tr");

        cell(tr, nameBlock(loan.equipment_name, loan.code, true));
        cell(tr, nameBlock(loan.borrower, loan.purpose));
        cell(tr, number(loan.quantity), "qty");
        cell(tr, fmtDate(loan.loan_date));
        cell(tr, fmtDate(loan.due_date));
        cell(tr, fmtDate(loan.returned_at));
        cell(tr, statusBadge(loan.status));

        cell(
            tr,
            loan.status === "returned"
                ? "—"
                : actionButton("Return", "return-loan", loan.id, "return")
        );

        target.append(tr);
    }
}

function renderAll() {
    renderOverview();
    renderInventory();
    renderLoans();
}

// EQUIPMENT FORM

function openEquipment(id = null) {
    const item = id == null ? null : equipmentById(id);

    if (id != null && !item) return;

    const form = $("equipment-form");

    form.reset();
    showError("equipment-error");

    $("equipment-modal-title").textContent =
        item ? "Edit equipment" : "Add equipment";

    for (const key of [
        "id",
        "name",
        "code",
        "category",
        "total_qty",
        "location",
        "notes"
    ]) {
        form.elements.namedItem(key).value = item?.[key] ?? "";
    }

    $("equipment-dialog").showModal();
}

// LOAN FORM

function loanStock() {
    const form = $("loan-form");

    const item = equipmentById(form.elements.equipment_id.value);

    const available = n(item?.available);

    $("loan-availability").textContent = available
        ? number(available) + " unit(s) available"
        : "No units available.";

    form.elements.quantity.max = available || 1;

    if (n(form.elements.quantity.value) > available && available) {
        form.elements.quantity.value = available;
    }

    form.querySelector('button[type="submit"]').disabled = available < 1;
}

function openLoan(id = null) {
    const form = $("loan-form");
    const select = $("loan-equipment");

    form.reset();
    showError("loan-error");
    select.replaceChildren();

    const available = state.equipment.filter(
        item => n(item.available) > 0
    );

    if (!available.length) {
        toast("No equipment is available to borrow.");
        return;
    }

    for (const item of available) {
        const opt = el(
            "option", "",
            item.name + " · " + item.code +
            " (" + number(item.available) + " available)"
        );

        opt.value = item.id;

        select.append(opt);
    }

    if (
        id !== null &&
        available.some(item => n(item.id) === n(id))
    ) {
        select.value = id;
    }

    form.elements.quantity.value = 1;
    form.elements.due_date.min = state.today;

    const parts = state.today.split("-").map(Number);

    const date = new Date(
        Date.UTC(parts[0], parts[1] - 1, parts[2] + 7)
    );

    form.elements.due_date.value =
        date.toISOString().slice(0, 10);

    loanStock();

    $("loan-dialog").showModal();
}

// CONFIRMATION

function openConfirm(action, id) {
    const item = action === "equipment-delete"
        ? equipmentById(id)
        : loanById(id);

    if (!item) return;

    confirmAction = { action, id };

    showError("confirm-error");

    const deleting = action === "equipment-delete";

    $("confirm-title").textContent = deleting
        ? "Delete equipment?"
        : "Record return?";

    $("confirm-description").textContent = deleting
        ? "Remove " + item.name +
          " from inventory? This cannot be undone."
        : "Mark " + number(item.quantity) +
          " unit(s) of " + item.equipment_name +
          " borrowed by " + item.borrower +
          " as returned? The units will become available again.";

    $("confirm-button").textContent = deleting
        ? "Delete equipment"
        : "Confirm return";

    $("confirm-button").className =
        "btn " + (deleting ? "danger" : "primary");

    $("confirm-dialog").showModal();
}

// FORM EVENTS

$("equipment-form").addEventListener("submit", event => {
    event.preventDefault();

    const form = event.currentTarget;

    submitForm(form, "equipment-error", async () => {
        const values = formObject(form);

        const action = values.id
            ? "equipment-update"
            : "equipment-create";

        const result = await api(action, values);

        $("equipment-dialog").close();

        toast(result.message);

        await refresh();
    });
});

$("loan-form").addEventListener("submit", event => {
    event.preventDefault();

    const form = event.currentTarget;

    submitForm(form, "loan-error", async () => {
        const result = await api(
            "loan-create",
            formObject(form)
        );

        $("loan-dialog").close();

        toast(result.message);

        await refresh();
    });
});

$("confirm-form").addEventListener("submit", event => {
    event.preventDefault();

    if (!confirmAction) return;

    const form = event.currentTarget;

    submitForm(form, "confirm-error", async () => {
        const result = await api(
            confirmAction.action,
            { id: confirmAction.id }
        );

        $("confirm-dialog").close();

        confirmAction = null;

        toast(result.message);

        await refresh();
    });
});

// FILTERS

$("loan-equipment").addEventListener("change", loanStock);

$("inventory-search").addEventListener("input", renderInventory);

$("category-filter").addEventListener("change", renderInventory);

$("stock-filter").addEventListener("change", renderInventory);

$("loan-search").addEventListener("input", renderLoans);

document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
        state.loanStatus = button.dataset.status;

        document.querySelectorAll(".tab").forEach(tab => {
            tab.classList.toggle("active", tab === button);
        });

        renderLoans();
    });
});

for (const category of categories) {
    for (const select of [
        $("category-filter"),
        $("equipment-form").elements.category
    ]) {
        const opt = el("option", "", category);

        opt.value = category;

        select.append(opt);
    }
}

// BUTTON EVENTS

document.addEventListener("click", event => {
    const button = event.target.closest("button");

    if (button?.dataset.close) {
        $(button.dataset.close).close();
        return;
    }

    if (button?.dataset.pageLink) {
        navigate(button.dataset.pageLink);

        if (button.dataset.search) {
            $("inventory-search").value = button.dataset.search;
            $("category-filter").value = "";
            $("stock-filter").value = "";

            renderInventory();
        }

        return;
    }

    if (!button?.dataset.action || !state.user || button.disabled) {
        return;
    }

    const id = button.dataset.id ?? null;

    switch (button.dataset.action) {
        case "add-equipment":
            openEquipment();
            break;

        case "edit-equipment":
            openEquipment(id);
            break;

        case "new-loan":
            openLoan(id);
            break;

        case "return-loan":
            openConfirm("loan-return", id);
            break;

        case "delete-equipment":
            openConfirm("equipment-delete", id);
            break;
    }
});

// MOBILE NAVIGATION

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();

        navigate(link.dataset.page);
    });
});

$("menu").addEventListener("click", () => {
    const open = $("sidebar").classList.toggle("open");

    $("scrim").hidden = !open;

    $("menu").setAttribute("aria-expanded", String(open));
});

$("scrim").addEventListener("click", closeNav);

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeNav();
    }
});

// LOGIN

$("login-form").addEventListener("submit", event => {
    event.preventDefault();

    const form = event.currentTarget;

    submitForm(form, "login-error", async () => {
        applySession(await api("session"));

        applySession(
            await api("login", formObject(form))
        );

        form.reset();

        showWorkspace();

        await refresh();
    });
});

// LOGOUT

$("logout").addEventListener("click", async () => {
    try {
        applySession(await api("logout", {}));

        showLogin();

    } catch (error) {
        showError(
            state.user ? "global-error" : "login-error",
            error.message
        );
    }
});

// INITIALIZATION

(async function init() {
    try {
        applySession(await api("session"));

        if (state.user) {
            showWorkspace();

            await refresh();
        }

    } catch (error) {
        showError("login-error", error.message);
    }
})();