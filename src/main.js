const header = document.querySelector("[data-header]");
const nav = document.querySelector("[data-nav]");
const navToggle = document.querySelector("[data-nav-toggle]");
const newsletterForm = document.querySelector("[data-newsletter-form]");
const newsletterStatus = document.querySelector("[data-newsletter-status]");
const joinForm = document.querySelector("[data-join-form]");
const joinStatus = document.querySelector("[data-join-status]");
const contactForm = document.querySelector("[data-contact-form]");
const contactStatus = document.querySelector("[data-contact-status]");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setNavOpen(isOpen) {
  if (!nav || !navToggle) return;
  nav.classList.toggle("is-open", isOpen);
  navToggle.setAttribute("aria-expanded", String(isOpen));
  document.body.style.overflow = isOpen ? "hidden" : "";
}

function closeNav() {
  setNavOpen(false);
}

navToggle?.addEventListener("click", () => {
  const next = navToggle.getAttribute("aria-expanded") !== "true";
  setNavOpen(next);
});

nav?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => closeNav());
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeNav();
});

window.addEventListener(
  "scroll",
  () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 8);
  },
  { passive: true },
);

const sectionIds = ["about", "programs", "events", "join", "newsletter", "contact"];
const navLinks = ["about", "programs", "events", "newsletter", "contact"]
  .map((id) => nav?.querySelector(`a[href="#${id}"]`))
  .filter(Boolean);

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      navLinks.forEach((link) => {
        const active = link.getAttribute("href") === `#${id}`;
        if (active) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    });
  },
  {
    rootMargin: "-40% 0px -50% 0px",
    threshold: 0.01,
  },
);

sectionIds.forEach((id) => {
  const section = document.getElementById(id);
  if (section) observer.observe(section);
});

/**
 * @param {HTMLElement | null} statusEl
 * @param {string} message
 * @param {"error" | "success"} type
 */
function showStatus(statusEl, message, type) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.classList.remove("is-error", "is-success", "is-visible");
  statusEl.classList.add(type === "error" ? "is-error" : "is-success");
  requestAnimationFrame(() => {
    statusEl.classList.add("is-visible");
  });
}

/**
 * @param {string} endpoint
 * @param {Record<string, string>} payload
 */
async function postJson(endpoint, payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  return { response, data };
}

/**
 * @param {HTMLFormElement} form
 * @param {boolean} isSubmitting
 */
function setSubmitting(form, isSubmitting) {
  const button = form.querySelector('button[type="submit"]');
  if (!(button instanceof HTMLButtonElement)) return;
  button.disabled = isSubmitting;
  button.dataset.originalLabel ??= button.textContent || "Submit";
  button.textContent = isSubmitting ? "Sending…" : button.dataset.originalLabel;
}

newsletterForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const emailInput = newsletterForm.querySelector("#newsletter-email");
  const email = emailInput instanceof HTMLInputElement ? emailInput.value.trim() : "";

  if (!email) {
    showStatus(newsletterStatus, "Please enter your email address.", "error");
    emailInput?.focus();
    return;
  }

  if (!EMAIL_PATTERN.test(email)) {
    showStatus(newsletterStatus, "Enter a valid email like your@email.com.", "error");
    emailInput?.focus();
    return;
  }

  setSubmitting(newsletterForm, true);
  try {
    const { response, data } = await postJson("/api/newsletter", { email });
    if (!response.ok || !data.ok) {
      showStatus(
        newsletterStatus,
        data.error || "Could not save your subscription. Try again.",
        "error",
      );
      return;
    }
    showStatus(newsletterStatus, data.message || "You're subscribed.", "success");
    newsletterForm.reset();
  } catch {
    showStatus(newsletterStatus, "Network error. Check your connection and try again.", "error");
  } finally {
    setSubmitting(newsletterForm, false);
  }
});

joinForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(joinForm);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const major = String(formData.get("major") || "").trim();
  const interest = String(formData.get("interest") || "").trim();

  if (!name) {
    showStatus(joinStatus, "Please enter your name.", "error");
    joinForm.querySelector("#join-name")?.focus();
    return;
  }
  if (!email || !EMAIL_PATTERN.test(email)) {
    showStatus(joinStatus, "Enter a valid email like your@email.com.", "error");
    joinForm.querySelector("#join-email")?.focus();
    return;
  }

  setSubmitting(joinForm, true);
  try {
    const { response, data } = await postJson("/api/join", { name, email, major, interest });
    if (!response.ok || !data.ok) {
      showStatus(joinStatus, data.error || "Could not save your request. Try again.", "error");
      return;
    }
    showStatus(joinStatus, data.message || "Thanks! Officers will follow up soon.", "success");
    joinForm.reset();
  } catch {
    showStatus(joinStatus, "Network error. Check your connection and try again.", "error");
  } finally {
    setSubmitting(joinForm, false);
  }
});

contactForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const message = String(formData.get("message") || "").trim();

  if (!name) {
    showStatus(contactStatus, "Please enter your name.", "error");
    contactForm.querySelector("#contact-name")?.focus();
    return;
  }
  if (!email || !EMAIL_PATTERN.test(email)) {
    showStatus(contactStatus, "Enter a valid email like your@email.com.", "error");
    contactForm.querySelector("#contact-email")?.focus();
    return;
  }
  if (!message) {
    showStatus(contactStatus, "Please enter a message.", "error");
    contactForm.querySelector("#contact-message")?.focus();
    return;
  }

  setSubmitting(contactForm, true);
  try {
    const { response, data } = await postJson("/api/contact", { name, email, message });
    if (!response.ok || !data.ok) {
      showStatus(contactStatus, data.error || "Could not send your message. Try again.", "error");
      return;
    }
    showStatus(contactStatus, data.message || "Message received.", "success");
    contactForm.reset();
  } catch {
    showStatus(contactStatus, "Network error. Check your connection and try again.", "error");
  } finally {
    setSubmitting(contactForm, false);
  }
});
