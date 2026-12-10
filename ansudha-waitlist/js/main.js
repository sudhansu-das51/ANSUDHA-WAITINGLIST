/**
 * ==============================================================================
 * ANSUDHA — Heritage Waiting List
 * Main Frontend Controller (Vanilla JavaScript)
 * 1-Step Registration with Multi-Layer Anti-Bot & Fake-Entry Protection
 * ==============================================================================
 */

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'tempmail.com', 'temp-mail.org', '10minutemail.com',
  '10minutemail.net', 'guerrillamail.com', 'guerrillamailblock.com',
  'guerrillamail.org', 'guerrillamail.net', 'yopmail.com', 'yopmail.fr',
  'yopmail.net', 'trashmail.com', 'trashmail.net', 'fakeinbox.com',
  'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc',
  'mintemail.com', 'throwawaymail.com', 'mohmal.com', 'emailondeck.com',
  'tempail.com', 'burnermail.io', 'mailnesia.com', 'spamgourmet.com',
  'mytemp.email', 'tmpmail.org', 'tmpmail.net', 'tempr.email',
  'dropmail.me', 'mailcatch.com', 'spam4.me', 'example.com',
  'example.org', 'example.net', 'test.com', 'invalid.com', 'domain.com'
]);

const EMAIL_TYPO_SUGGESTIONS = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com'
};

const FAKE_LOCAL_WORDS = new Set([
  'test', 'testing', 'fake', 'asdf', 'qwerty', 'admin', 'null',
  'none', 'noreply', 'no-reply', 'spam', 'bot', 'demo', 'sample'
]);

const RATE_LIMIT_KEY = 'ansudha_submit_timestamps';
const RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 3;
const MIN_HUMAN_FILL_MS = 1200; // Bots submit almost instantaneously (< 1.2s)

document.addEventListener('DOMContentLoaded', () => {
  const waitlistForm = document.getElementById('waitlist-form');
  const successPageContainer = document.getElementById('success-page');

  if (waitlistForm) {
    initWaitlistLandingPage();
  }

  if (successPageContainer) {
    initSuccessPage();
  }
});

/**
 * ==============================================================================
 * 1. LANDING PAGE 1-STEP FORM & ANTI-BOT CONTROLLER
 * ==============================================================================
 */
function initWaitlistLandingPage() {
  const registrationForm = document.getElementById('waitlist-form');
  const nameInput = document.getElementById('full-name');
  const emailInput = document.getElementById('email-address');
  const honeypotInput = document.getElementById('website-url');
  const submitBtn = document.getElementById('submit-btn');
  const formStatus = document.getElementById('form-status');

  const nameError = document.getElementById('name-error');
  const emailError = document.getElementById('email-error');

  let formLoadedAt = Date.now();

  function resetToFreshRegistration() {
    if (registrationForm) registrationForm.reset();
    if (nameInput) nameInput.value = '';
    if (emailInput) emailInput.value = '';
    if (honeypotInput) honeypotInput.value = '';

    clearFieldError(nameInput, nameError);
    clearFieldError(emailInput, emailError);
    hideFormStatus(formStatus);

    setButtonLoading(submitBtn, false, 'JOIN THE WAITING LIST');
    if (submitBtn) submitBtn.disabled = false;

    formLoadedAt = Date.now();
  }

  resetToFreshRegistration();

  // Reset form cleanly if user returns via Browser Back Button / BFCache
  window.addEventListener('pageshow', () => {
    resetToFreshRegistration();
  });

  // Clear inline errors on typing
  nameInput.addEventListener('input', () => clearFieldError(nameInput, nameError));
  emailInput.addEventListener('input', () => clearFieldError(emailInput, emailError));

  registrationForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormStatus(formStatus);

    // ------------------------------------------
    // ANTI-BOT LAYER 1: Honeypot Trap
    // ------------------------------------------
    if (honeypotInput && honeypotInput.value.trim() !== '') {
      showFormStatus(
        formStatus,
        "Automated bot submission blocked. Please fill out the form manually.",
        'error'
      );
      return;
    }

    // ------------------------------------------
    // ANTI-BOT LAYER 2: Minimum Human Fill Time
    // ------------------------------------------
    if (Date.now() - formLoadedAt < MIN_HUMAN_FILL_MS) {
      showFormStatus(
        formStatus,
        "Submission was too fast. Please wait a moment and try again.",
        'error'
      );
      return;
    }

    // ------------------------------------------
    // ANTI-BOT LAYER 3: Browser Rate Limit
    // ------------------------------------------
    if (isRateLimited()) {
      showFormStatus(
        formStatus,
        "Too many attempts detected. Please wait 2 minutes before trying again.",
        'error'
      );
      return;
    }

    // ------------------------------------------
    // ANTI-FAKE LAYER 4: Strict Name & Email Checks
    // ------------------------------------------
    const isNameValid = validateName(nameInput, nameError);
    const isEmailValid = validateEmailFormat(emailInput, emailError);

    if (!isNameValid || !isEmailValid) {
      if (!isNameValid) nameInput.focus();
      else emailInput.focus();
      return;
    }

    recordSubmissionAttempt();

    const nameVal = nameInput.value.trim().replace(/\s+/g, ' ');
    const emailVal = emailInput.value.trim().toLowerCase();

    setButtonLoading(submitBtn, true, 'JOINING WAITLIST...');

    try {
      const result = await window.AnsudhaSupabase.register({
        fullName: nameVal,
        email: emailVal
      });

      if (result.success) {
        try {
          sessionStorage.setItem('ansudha_subscriber', JSON.stringify({
            name: nameVal,
            email: emailVal
          }));
        } catch (_) {}

        const params = new URLSearchParams();
        params.set('name', nameVal);
        params.set('email', emailVal);

        window.location.href = `success.html?${params.toString()}`;
      } else if (result.isDuplicate) {
        setButtonLoading(submitBtn, false);
        showFormStatus(
          formStatus,
          "You're already on our waiting list! We will notify you as soon as ANSUDHA goes live.",
          'info'
        );
      } else {
        setButtonLoading(submitBtn, false);
        showFormStatus(
          formStatus,
          result.error || "Unable to complete your registration right now. Please try again.",
          'error'
        );
      }
    } catch (err) {
      console.error('[ANSUDHA] Registration Error:', err);
      setButtonLoading(submitBtn, false);
      showFormStatus(
        formStatus,
        "An unexpected error occurred. Please check your connection and try again.",
        'error'
      );
    }
  });
}

/**
 * Rate-Limiting Helpers (stops automated repeat loops in the browser)
 */
function getRecentAttempts() {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
    return Array.isArray(list) ? list.filter(ts => typeof ts === 'number' && ts > cutoff) : [];
  } catch {
    return [];
  }
}

function isRateLimited() {
  return getRecentAttempts().length >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordSubmissionAttempt() {
  try {
    const recent = getRecentAttempts();
    recent.push(Date.now());
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(recent));
  } catch (_) {}
}

/**
 * Field & Anti-Fake Validation Helpers
 */
function validateName(input, errorEl) {
  const value = input.value.trim().replace(/\s+/g, ' ');

  if (!value) {
    showFieldError(input, errorEl, "Please enter your full name.");
    return false;
  }

  if (value.length < 2) {
    showFieldError(input, errorEl, "Name must be at least 2 characters.");
    return false;
  }

  if (value.length > 80) {
    showFieldError(input, errorEl, "Name is too long. Please keep it under 80 characters.");
    return false;
  }

  // Block URLs / spam links in name field
  if (/(https?:\/\/|www\.|\.(com|in|org|net|io|xyz|co)\b)/i.test(value)) {
    showFieldError(input, errorEl, "Links or URLs are not allowed in the name field.");
    return false;
  }

  // Block digits inside names
  if (/\d/.test(value)) {
    showFieldError(input, errorEl, "Please enter a valid name using letters only (no numbers).");
    return false;
  }

  // Allow letters, spaces, dots, apostrophes, and hyphens; require at least 2 letters
  if (!/^[\p{L}\s.'-]+$/u.test(value) || (value.match(/\p{L}/gu) || []).length < 2) {
    showFieldError(input, errorEl, "Please enter a valid full name without special symbols.");
    return false;
  }

  // Block gibberish repeated characters like "aaaa" or "zzzz"
  if (/(.)\1{3,}/i.test(value)) {
    showFieldError(input, errorEl, "Please enter your real full name.");
    return false;
  }

  clearFieldError(input, errorEl);
  return true;
}

function validateEmailFormat(input, errorEl) {
  const value = input.value.trim().toLowerCase();

  if (!value) {
    showFieldError(input, errorEl, "Please enter your email address.");
    return false;
  }

  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
  if (!emailRegex.test(value) || value.includes('..')) {
    showFieldError(input, errorEl, "Please enter a valid email address (e.g. name@domain.com).");
    return false;
  }

  const [localPart, domain] = value.split('@');
  const tld = domain.split('.').pop() || '';

  if (localPart.length < 2 || tld.length < 2) {
    showFieldError(input, errorEl, "Please enter a complete, valid email address.");
    return false;
  }

  // Catch common typos (e.g. gmial.com -> gmail.com)
  if (EMAIL_TYPO_SUGGESTIONS[domain]) {
    const suggestedDomain = EMAIL_TYPO_SUGGESTIONS[domain];
    showFieldError(
      input,
      errorEl,
      `Did you mean ${localPart}@${suggestedDomain}? Please check the spelling.`
    );
    return false;
  }

  // Block disposable / temporary email providers
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    showFieldError(
      input,
      errorEl,
      "Temporary or disposable email addresses are not allowed. Please use a genuine email."
    );
    return false;
  }

  // Block obvious fake / placeholder combinations (e.g. test@test.com, fake@gmail.com)
  const domainRoot = domain.split('.')[0];
  if (FAKE_LOCAL_WORDS.has(localPart) && (localPart === domainRoot || FAKE_LOCAL_WORDS.has(domainRoot))) {
    showFieldError(input, errorEl, "Please enter your real email address to join the waiting list.");
    return false;
  }

  if (/(.)\1{5,}/.test(localPart)) {
    showFieldError(input, errorEl, "This email looks invalid. Please enter a real email address.");
    return false;
  }

  clearFieldError(input, errorEl);
  return true;
}

function showFieldError(input, errorEl, message) {
  input.classList.add('is-invalid');
  input.setAttribute('aria-invalid', 'true');
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.classList.add('visible');
  }
}

function clearFieldError(input, errorEl) {
  input.classList.remove('is-invalid');
  input.removeAttribute('aria-invalid');
  if (errorEl) {
    errorEl.textContent = '';
    errorEl.classList.remove('visible');
  }
}

function showFormStatus(statusEl, message, type = 'error') {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = `form-status visible ${type}`;
  statusEl.setAttribute('role', 'alert');
  statusEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideFormStatus(statusEl) {
  if (!statusEl) return;
  statusEl.className = 'form-status';
  statusEl.textContent = '';
}

function setButtonLoading(btn, isLoading, loadingText = 'PROCESSING...') {
  if (!btn) return;
  const btnText = btn.querySelector('.btn-text');

  if (isLoading) {
    btn.disabled = true;
    btn.classList.add('loading');
    if (btnText) btnText.textContent = loadingText;
  } else {
    btn.disabled = false;
    btn.classList.remove('loading');
    if (btnText) btnText.textContent = 'JOIN THE WAITING LIST';
  }
}

/**
 * ==============================================================================
 * 2. SUCCESS PAGE CONTROLLER (success.html)
 * ==============================================================================
 */
function initSuccessPage() {
  const userNameElement = document.getElementById('subscriber-name');
  const userEmailElement = document.getElementById('subscriber-email');
  const shareBtn = document.getElementById('share-btn');

  const urlParams = new URLSearchParams(window.location.search);
  let name = urlParams.get('name');
  let email = urlParams.get('email');

  if (!name || !email) {
    try {
      const stored = sessionStorage.getItem('ansudha_subscriber');
      if (stored) {
        const parsed = JSON.parse(stored);
        name = name || parsed.name;
        email = email || parsed.email;
      }
    } catch {
      // Ignore
    }
  }

  if (name && userNameElement) {
    userNameElement.textContent = name;
  }

  if (userEmailElement) {
    if (email) {
      userEmailElement.textContent = `A confirmation has been reserved for ${email}.`;
    } else {
      userEmailElement.textContent = 'Your spot on the waiting list has been reserved.';
    }
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      const shareData = {
        title: 'ANSUDHA',
        text: "Join me on the waiting list for ANSUDHA — a meaningful new chapter celebrating Odisha's timeless craft heritage.",
        url: window.location.origin + window.location.pathname.replace('success.html', 'index.html')
      };

      if (navigator.share) {
        try {
          await navigator.share(shareData);
        } catch {
          // User canceled share
        }
      } else {
        try {
          await navigator.clipboard.writeText(shareData.url);
          const originalText = shareBtn.textContent;
          shareBtn.textContent = 'LINK COPIED TO CLIPBOARD';
          setTimeout(() => {
            shareBtn.textContent = originalText;
          }, 3000);
        } catch {
          // Clipboard fallback
        }
      }
    });
  }
}
