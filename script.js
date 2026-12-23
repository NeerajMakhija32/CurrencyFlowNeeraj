
// ========================================
// API CONFIGURATION
// ========================================

const API_URL = "https://api.frankfurter.dev/v1";

// ========================================
// HTML ELEMENTS
// ========================================

const converterForm = document.getElementById("converter-form");
const amountInput = document.getElementById("amount");

const fromCurrency = document.getElementById("from-currency");
const toCurrency = document.getElementById("to-currency");

const fromFlag = document.getElementById("from-flag");
const toFlag = document.getElementById("to-flag");

const amountCurrency = document.getElementById("amount-currency");

const swapButton = document.getElementById("swap-btn");

const convertButton = document.getElementById("convert-btn");
const convertButtonText = document.getElementById("convert-btn-text");

const conversionLabel = document.getElementById("conversion-label");
const convertedAmount = document.getElementById("converted-amount");

const exchangeRate = document.getElementById("exchange-rate");
const lastUpdated = document.getElementById("last-updated");

const errorMessage = document.getElementById("error-message");

const ratesGrid = document.getElementById("rates-grid");
const refreshRatesButton = document.getElementById("refresh-rates");

const historyList = document.getElementById("history-list");
const emptyHistory = document.getElementById("empty-history");
const clearHistoryButton = document.getElementById("clear-history");

const themeToggle = document.getElementById("theme-toggle");
const toastContainer = document.getElementById("toast-container");

const navLinks = document.querySelectorAll(".nav-links a");
const navbar = document.querySelector(".navbar");

// ========================================
// APPLICATION STATE
// ========================================

let currencies = {};
let conversionHistory = [];
let isConverting = false;
let isReady = false;
let requestVersion = 0;

const ratesCache = new Map();

// ========================================
// LOCAL STORAGE
// ========================================

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);

        return value ? JSON.parse(value) : fallback;

    } catch (error) {
        console.error("Storage error:", error);
        return fallback;
    }
}

function writeStorage(key, value, notify = true) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;

    } catch (error) {
        console.error(error);

        if (notify) {
            showToast("Unable to save browser data.", "error");
        }

        return false;
    }
}

const savedHistory = readStorage("currencyFlowHistory", []);

conversionHistory = Array.isArray(savedHistory)
    ? savedHistory.filter(item =>
        item &&
        Number.isFinite(item.amount) &&
        Number.isFinite(item.result) &&
        Number.isFinite(item.rate) &&
        /^[A-Z]{3}$/.test(item.from) &&
        /^[A-Z]{3}$/.test(item.to)
    )
    : [];

// ========================================
// SAVE CONVERTER PREFERENCES
// ========================================

function saveConverterPreferences() {

    if (!isReady) return;

    const previous = readStorage(
        "currencyFlowPreferences", {}
    ) || {};

    const amount = Number(amountInput.value);

    const preferences = {
        amount: Number.isFinite(amount) && amount >= 0.01
            ? amount
            : previous.amount || 100,

        from: fromCurrency.value,
        to: toCurrency.value
    };

    writeStorage(
        "currencyFlowPreferences",
        preferences,
        false
    );
}

// ========================================
// RESTORE CONVERTER PREFERENCES
// ========================================

function restoreConverterPreferences() {

    const preferences = readStorage(
        "currencyFlowPreferences", {}
    ) || {};

    const savedAmount = Number(preferences.amount);

    amountInput.value =
        Number.isFinite(savedAmount) && savedAmount >= 0.01
            ? savedAmount
            : 100;

    fromCurrency.value =
        Object.hasOwn(currencies, preferences.from)
            ? preferences.from
            : "USD";

    toCurrency.value =
        Object.hasOwn(currencies, preferences.to)
            ? preferences.to
            : "INR";

    updateFlags();
}

// ========================================
// CURRENCY FLAGS
// ========================================

const currencyFlags = {
    USD: "us",
    INR: "in",
    EUR: "eu",
    GBP: "gb",
    JPY: "jp",
    AUD: "au",
    CAD: "ca",
    CHF: "ch",
    CNY: "cn",
    HKD: "hk",
    SGD: "sg",
    NZD: "nz",
    KRW: "kr",
    THB: "th",
    IDR: "id",
    MYR: "my",
    PHP: "ph",
    BRL: "br",
    MXN: "mx",
    ZAR: "za",
    TRY: "tr",
    SEK: "se",
    NOK: "no",
    DKK: "dk",
    PLN: "pl",
    CZK: "cz",
    HUF: "hu",
    RON: "ro",
    ISK: "is",
    ILS: "il",
    BGN: "bg",
    AED: "ae",
    SAR: "sa",
    PKR: "pk",
    BDT: "bd",
    NPR: "np",
    LKR: "lk",
    RUB: "ru",
    VND: "vn",
    EGP: "eg",
    KWD: "kw",
    QAR: "qa"
};

// ========================================
// FORMAT NUMBERS
// ========================================

function formatCurrency(amount, currency) {

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

function formatNumber(number) {

    return new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 6
    }).format(number);
}

function formatDate(date) {

    return new Date(date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

// ========================================
// TOAST NOTIFICATIONS
// ========================================

function showToast(message, type = "success") {

    const existingToasts =
        toastContainer.querySelectorAll(".toast");

    for (const existing of existingToasts) {
        if (existing.textContent === message) {
            return;
        }
    }

    while (toastContainer.children.length >= 2) {
        toastContainer.firstElementChild.remove();
    }

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;

    const icon = document.createElement("i");

    if (type === "success") {
        icon.className = "fa-solid fa-circle-check";

    } else if (type === "error") {
        icon.className = "fa-solid fa-circle-exclamation";

    } else {
        icon.className = "fa-solid fa-circle-info";
    }

    icon.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.textContent = message;

    toast.append(icon, text);
    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3500);
}

// ========================================
// ERROR HANDLING
// ========================================

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
}

function hideError() {
    errorMessage.textContent = "";
    errorMessage.hidden = true;
}

// ========================================
// FETCH API DATA
// ========================================

async function fetchData(endpoint) {

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, 15000);

    try {

        const response = await fetch(
            `${API_URL}${endpoint}`,
            {
                signal: controller.signal
            }
        );

        if (!response.ok) {
            throw new Error(
                `API request failed: ${response.status}`
            );
        }

        return await response.json();

    } finally {
        clearTimeout(timeout);
    }
}

// ========================================
// LOAD AVAILABLE CURRENCIES
// ========================================

async function loadCurrencies() {

    try {

        const data = await fetchData("/currencies");

        if (!data.USD || !data.INR) {
            throw new Error("Invalid currency response.");
        }

        currencies = data;

        populateCurrencyDropdowns();
        restoreConverterPreferences();

        hideError();

        return true;

    } catch (error) {

        console.error(error);

        showError(
            "Unable to load currencies. Check your internet connection and refresh the page."
        );

        showToast(
            "Currency API unavailable.",
            "error"
        );

        return false;
    }
}

// ========================================
// POPULATE CURRENCY DROPDOWNS
// ========================================

function populateCurrencyDropdowns() {

    fromCurrency.innerHTML = "";
    toCurrency.innerHTML = "";

    const currencyCodes =
        Object.keys(currencies).sort();

    currencyCodes.forEach(code => {

        const option = document.createElement("option");

        option.value = code;

        option.textContent =
            `${code} - ${currencies[code]}`;

        fromCurrency.appendChild(option);

        toCurrency.appendChild(
            option.cloneNode(true)
        );
    });
}

// ========================================
// UPDATE COUNTRY FLAGS
// ========================================

function updateFlag(image, currency) {

    const countryCode = currencyFlags[currency];

    if (!countryCode) {
        image.hidden = true;
        return;
    }

    image.hidden = false;

    image.onerror = () => {
        image.hidden = true;
    };

    image.src =
        `https://flagcdn.com/w80/${countryCode}.png`;

    image.alt = `${currency} currency flag`;
}

function updateFlags() {

    updateFlag(fromFlag, fromCurrency.value);
    updateFlag(toFlag, toCurrency.value);

    amountCurrency.textContent =
        fromCurrency.value;
}

// ========================================
// FETCH EXCHANGE RATES
// ========================================

async function getExchangeRates(
    baseCurrency,
    forceRefresh = false
) {

    const cachedData = ratesCache.get(baseCurrency);

    const cacheDuration = 5 * 60 * 1000;

    if (
        !forceRefresh &&
        cachedData &&
        Date.now() - cachedData.timestamp < cacheDuration
    ) {
        return cachedData.data;
    }

    const data = await fetchData(
        `/latest?base=${encodeURIComponent(baseCurrency)}`
    );

    if (!data.rates || !data.date) {
        throw new Error("Invalid exchange rate data.");
    }

    ratesCache.set(baseCurrency, {
        data: data,
        timestamp: Date.now()
    });

    return data;
}

// ========================================
// LOADING STATE
// ========================================

function setLoading(loading) {

    isConverting = loading;

    convertButton.disabled =
        loading || !isReady;

    convertButton.classList.toggle(
        "loading", loading
    );

    convertButton.setAttribute(
        "aria-busy", String(loading)
    );

    convertButtonText.textContent = loading
        ? "Converting..."
        : "Convert Currency";
}

// ========================================
// RESET CONVERSION RESULT
// ========================================

function resetResult() {

    requestVersion++;

    setLoading(false);

    conversionLabel.textContent =
        `${amountInput.value || "0"} ${fromCurrency.value} equals`;

    convertedAmount.textContent =
        `-- ${toCurrency.value}`;

    exchangeRate.textContent =
        "Click Convert Currency to get the result.";

    lastUpdated.textContent =
        "Waiting for conversion";

    hideError();
}

// ========================================
// CONVERT CURRENCY
// ========================================

async function convertCurrency(saveHistory = true) {

    if (!isReady || isConverting) {
        return;
    }

    hideError();

    const amount = Number(amountInput.value);

    const from = fromCurrency.value;
    const to = toCurrency.value;

    if (!Number.isFinite(amount) || amount < 0.01) {

        showError(
            "Please enter a valid amount of at least 0.01."
        );

        return;
    }

    if (!from || !to) {

        showError("Please select both currencies.");

        return;
    }

    saveConverterPreferences();

    const currentRequest = ++requestVersion;

    setLoading(true);

    try {

        let rate;
        let rateDate;

        if (from === to) {

            rate = 1;
            rateDate = null;

        } else {

            const data = await getExchangeRates(from);

            rate = data.rates[to];
            rateDate = data.date;
        }

        if (currentRequest !== requestVersion) {
            return;
        }

        if (!Number.isFinite(rate) || rate <= 0) {
            throw new Error("Exchange rate unavailable.");
        }

        const result = amount * rate;

        if (!Number.isFinite(result)) {
            throw new Error("Amount is too large.");
        }

        conversionLabel.textContent =
            `${formatNumber(amount)} ${from} equals`;

        convertedAmount.textContent =
            formatCurrency(result, to);

        exchangeRate.textContent =
            `1 ${from} = ${formatNumber(rate)} ${to}`;

        lastUpdated.textContent = rateDate

            ? `Reference rate date: ${formatDate(rateDate + "T00:00:00")}`

            : "Same currency conversion";

        if (saveHistory) {

            const status = addToHistory({

                id: globalThis.crypto?.randomUUID?.()
                    || Date.now() + "-" + Math.random(),

                amount: amount,
                from: from,
                to: to,
                result: result,
                rate: rate,
                rateDate: rateDate,
                date: new Date().toISOString()
            });

            if (status === "duplicate") {

                showToast(
                    "Converted! Already in your history.",
                    "info"
                );

            } else if (status === "saved") {

                showToast(
                    "Currency converted successfully!"
                );
            }
        }

    } catch (error) {

        if (currentRequest !== requestVersion) {
            return;
        }

        console.error(error);

        convertedAmount.textContent =
            `-- ${to}`;

        exchangeRate.textContent =
            "Exchange rate unavailable.";

        lastUpdated.textContent =
            "Please try again.";

        const message = error.name === "AbortError"

            ? "Request timed out. Please try again."

            : "Conversion failed. Check your internet connection and try again.";

        showError(message);

        if (saveHistory) {

            showToast(
                "Currency conversion failed.",
                "error"
            );
        }

    } finally {

        if (currentRequest === requestVersion) {
            setLoading(false);
        }
    }
}

// ========================================
// FORM SUBMISSION
// ========================================

converterForm.addEventListener("submit", event => {

    event.preventDefault();

    convertCurrency();
});

// ========================================
// CURRENCY CHANGE EVENTS
// ========================================

fromCurrency.addEventListener("change", () => {

    updateFlags();
    saveConverterPreferences();
    resetResult();
});

toCurrency.addEventListener("change", () => {

    updateFlags();
    saveConverterPreferences();
    resetResult();
});

amountInput.addEventListener("input", () => {

    saveConverterPreferences();
    resetResult();
});

// ========================================
// SWAP CURRENCIES
// ========================================

swapButton.addEventListener("click", () => {

    if (!isReady) return;

    const previousFrom = fromCurrency.value;

    fromCurrency.value = toCurrency.value;
    toCurrency.value = previousFrom;

    updateFlags();
    saveConverterPreferences();
    resetResult();

    showToast("Currencies swapped.", "info");

    if (amountInput.checkValidity()) {
        convertCurrency(false);
    }
});

// ========================================
// POPULAR EXCHANGE RATES
// ========================================

const popularCurrencies = [
    "USD",
    "EUR",
    "GBP",
    "JPY"
];

async function loadPopularRates(forceRefresh = false) {

    refreshRatesButton.disabled = true;

    refreshRatesButton.classList.add("loading");

    refreshRatesButton.setAttribute(
        "aria-busy", "true"
    );

    try {

        const data = await getExchangeRates(
            "INR", forceRefresh
        );

        const fragment =
            document.createDocumentFragment();

        popularCurrencies.forEach(code => {

            const rate = data.rates[code];

            if (!Number.isFinite(rate) || rate <= 0) {
                return;
            }

            const inrRate = 1 / rate;

            const card = document.createElement("div");
            card.className = "rate-card";

            const cardTop = document.createElement("div");
            cardTop.className = "rate-card-top";

            const flag = document.createElement("img");

            updateFlag(flag, code);

            const codeLabel = document.createElement("span");
            codeLabel.textContent = code;

            cardTop.append(flag, codeLabel);

            const name = document.createElement("h3");
            name.textContent = currencies[code] || code;

            const value = document.createElement("h2");
            value.textContent = formatCurrency(inrRate, "INR");

            const description = document.createElement("p");
            description.textContent = `1 ${code} in INR`;

            const date = document.createElement("p");

            date.textContent =
                `Rate date: ${formatDate(data.date + "T00:00:00")}`;

            card.append(
                cardTop,
                name,
                value,
                description,
                date
            );

            fragment.appendChild(card);
        });

        if (!fragment.children.length) {
            throw new Error("No popular rates available.");
        }

        ratesGrid.replaceChildren(fragment);

        if (forceRefresh) {

            showToast(
                "Latest available rates loaded!"
            );
        }

    } catch (error) {

        console.error(error);

        if (!ratesGrid.querySelector("[data-rate-error]")) {

            const message = document.createElement("p");

            message.dataset.rateError = "true";

            message.textContent =
                "Unable to refresh rates. Please try again.";

            ratesGrid.appendChild(message);
        }

        showToast(
            "Unable to load exchange rates.",
            "error"
        );

    } finally {

        refreshRatesButton.disabled = false;

        refreshRatesButton.classList.remove("loading");

        refreshRatesButton.setAttribute(
            "aria-busy", "false"
        );
    }
}

refreshRatesButton.addEventListener("click", async () => {

    if (!isReady) {
        await initializeApp();
        return;
    }

    await loadPopularRates(true);
});

// ========================================
// ADD CONVERSION TO HISTORY
// ========================================

function addToHistory(conversion) {

    const isDuplicate = conversionHistory.some(item =>

        item.amount === conversion.amount &&
        item.from === conversion.from &&
        item.to === conversion.to &&
        item.rate === conversion.rate &&
        item.rateDate === conversion.rateDate
    );

    if (isDuplicate) {
        return "duplicate";
    }

    const updatedHistory = [
        conversion,
        ...conversionHistory
    ].slice(0, 50);

    if (writeStorage("currencyFlowHistory", updatedHistory)) {

        conversionHistory = updatedHistory;

        renderHistory();

        return "saved";
    }

    return "failed";
}

// ========================================
// RENDER CONVERSION HISTORY
// ========================================

function renderHistory() {

    historyList.innerHTML = "";

    emptyHistory.hidden =
        conversionHistory.length > 0;

    clearHistoryButton.disabled =
        conversionHistory.length === 0;

    conversionHistory.forEach(item => {

        const historyItem = document.createElement("div");
        historyItem.className = "history-item";

        // Left Side

        const historyLeft = document.createElement("div");
        historyLeft.className = "history-left";

        const historyIcon = document.createElement("div");
        historyIcon.className = "history-icon";

        historyIcon.innerHTML =
            '<i class="fa-solid fa-arrow-right-arrow-left"></i>';

        const historyDetails = document.createElement("div");
        historyDetails.className = "history-details";

        const title = document.createElement("h3");

        title.textContent =
            `${formatNumber(item.amount)} ${item.from} → ${item.to}`;

        const date = document.createElement("p");

        date.textContent =
            `${formatDate(item.date)} • Rate: ${formatNumber(item.rate)}`;

        historyDetails.append(title, date);

        historyLeft.append(
            historyIcon,
            historyDetails
        );

        // Right Side

        const historyRight = document.createElement("div");
        historyRight.className = "history-right";

        const result = document.createElement("div");
        result.className = "history-result";

        result.textContent =
            formatCurrency(item.result, item.to);

        const deleteButton = document.createElement("button");

        deleteButton.className = "delete-history-btn";
        deleteButton.type = "button";

        deleteButton.setAttribute(
            "aria-label",
            `Delete ${item.from} to ${item.to} conversion`
        );

        deleteButton.title = "Delete conversion";

        deleteButton.innerHTML =
            '<i class="fa-solid fa-trash"></i>';

        deleteButton.addEventListener("click", () => {
            deleteHistoryItem(item.id);
        });

        historyRight.append(
            result,
            deleteButton
        );

        historyItem.append(
            historyLeft,
            historyRight
        );

        historyList.appendChild(historyItem);
    });

    scheduleNavigationUpdate();
}

// ========================================
// DELETE SINGLE HISTORY ITEM
// ========================================

function deleteHistoryItem(id) {

    const updatedHistory =
        conversionHistory.filter(item => item.id !== id);

    if (writeStorage("currencyFlowHistory", updatedHistory)) {

        conversionHistory = updatedHistory;

        renderHistory();

        showToast(
            "Conversion deleted successfully."
        );
    }
}

// ========================================
// CLEAR COMPLETE HISTORY
// ========================================

clearHistoryButton.addEventListener("click", () => {

    if (conversionHistory.length === 0) {
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to clear all conversion history?"
    );

    if (!confirmed) {
        return;
    }

    if (writeStorage("currencyFlowHistory", [])) {

        conversionHistory = [];

        renderHistory();

        showToast(
            "Conversion history cleared."
        );
    }
});

// ========================================
// DARK AND LIGHT THEME
// ========================================

function applyTheme(theme) {

    const isLight = theme === "light";

    document.body.classList.toggle(
        "light-mode", isLight
    );

    themeToggle.innerHTML = isLight

        ? '<i class="fa-solid fa-moon"></i>'

        : '<i class="fa-solid fa-sun"></i>';

    themeToggle.setAttribute(
        "aria-label",

        isLight
            ? "Switch to dark mode"
            : "Switch to light mode"
    );

    themeToggle.setAttribute(
        "aria-pressed",
        String(isLight)
    );

    const themeColor = document.querySelector(
        'meta[name="theme-color"]'
    );

    if (themeColor) {

        themeColor.setAttribute(
            "content",
            isLight ? "#f1f5f9" : "#080f1e"
        );
    }
}

const savedTheme = readStorage(
    "currencyFlowTheme", "dark"
);

applyTheme(savedTheme);

themeToggle.addEventListener("click", () => {

    const isLight = document.body.classList.contains(
        "light-mode"
    );

    const newTheme = isLight
        ? "dark"
        : "light";

    applyTheme(newTheme);

    writeStorage(
        "currencyFlowTheme",
        newTheme
    );
});

// ========================================
// ACTIVE NAVIGATION LINKS
// ========================================

function updateActiveNavigation(hash) {

    navLinks.forEach(link => {

        const isActive =
            link.getAttribute("href") === hash;

        link.classList.toggle(
            "active", isActive
        );

        if (isActive) {

            link.setAttribute(
                "aria-current", "location"
            );

        } else {

            link.removeAttribute("aria-current");
        }
    });
}

// ========================================
// AUTOMATIC NAVIGATION ON SCROLL
// ========================================

const navigationSections = [
    document.getElementById("converter"),
    document.getElementById("rates"),
    document.getElementById("history")
].filter(Boolean);

let navigationFrame = null;

function detectActiveSection() {

    const navbarHeight =
        navbar ? navbar.offsetHeight : 80;

    const offset = navbarHeight + 45;

    let activeSection = "converter";

    navigationSections.forEach(section => {

        const sectionTop =
            section.getBoundingClientRect().top;

        if (sectionTop <= offset) {
            activeSection = section.id;
        }
    });

    const scrollBottom =
        window.scrollY + window.innerHeight;

    const pageHeight =
        document.documentElement.scrollHeight;

    if (
        window.scrollY > 0 &&
        scrollBottom >= pageHeight - 20
    ) {
        activeSection = "history";
    }

    updateActiveNavigation(`#${activeSection}`);
}

function scheduleNavigationUpdate() {

    if (navigationFrame !== null) {
        return;
    }

    navigationFrame = requestAnimationFrame(() => {

        detectActiveSection();

        navigationFrame = null;
    });
}

window.addEventListener(
    "scroll",
    scheduleNavigationUpdate,
    { passive: true }
);

window.addEventListener(
    "resize",
    scheduleNavigationUpdate
);

navLinks.forEach(link => {

    link.addEventListener("click", () => {

        updateActiveNavigation(
            link.getAttribute("href")
        );
    });
});

window.addEventListener("hashchange", () => {

    updateActiveNavigation(
        window.location.hash || "#converter"
    );

    scheduleNavigationUpdate();
});

// ========================================
// INTERNET CONNECTION HANDLING
// ========================================

window.addEventListener("offline", () => {

    showToast(
        "You are offline. Internet is required for updated rates.",
        "error"
    );
});

window.addEventListener("online", () => {

    showToast(
        "Internet connection restored!",
        "success"
    );

    if (!isReady) {
        initializeApp();
    }
});

// ========================================
// INITIALIZE APPLICATION
// ========================================

let isInitializing = false;

async function initializeApp() {

    if (isInitializing) return;

    isInitializing = true;

    try {

        renderHistory();

        updateActiveNavigation(
            window.location.hash || "#converter"
        );

        convertButton.disabled = true;
        swapButton.disabled = true;
        fromCurrency.disabled = true;
        toCurrency.disabled = true;
        amountInput.disabled = true;
        refreshRatesButton.disabled = true;

        const loaded = await loadCurrencies();

        if (!loaded) {

            isReady = false;

            refreshRatesButton.disabled = false;

            return;
        }

        isReady = true;

        convertButton.disabled = false;
        swapButton.disabled = false;
        fromCurrency.disabled = false;
        toCurrency.disabled = false;
        amountInput.disabled = false;

        await Promise.allSettled([
            convertCurrency(false),
            loadPopularRates()
        ]);

        scheduleNavigationUpdate();

    } finally {

        isInitializing = false;
    }
}

// ========================================
// START APPLICATION
// ========================================

initializeApp();
