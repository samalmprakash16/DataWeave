async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function getUsers() {
  return JSON.parse(localStorage.getItem("dataweave_users_db") || "[]");
}

function saveUser(user) {
  const users = getUsers();
  users.push(user);
  localStorage.setItem("dataweave_users_db", JSON.stringify(users));
}

function getSession() {
  return JSON.parse(localStorage.getItem("dataweave_active_session") || "null");
}

function setSession(user) {
  const { passwordHash, ...sessionUser } = user;
  localStorage.setItem("dataweave_active_session", JSON.stringify(sessionUser));
}

function clearSession() {
  localStorage.removeItem("dataweave_active_session");
}

function signOut() {
  clearSession();
}

function strengthScore(password) {
  return [password.length >= 8, /[A-Za-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
}

function getPasswordStrength(password) {
  const score = strengthScore(password);
  const meetsMinimum = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  if (!meetsMinimum || score < 3) return "weak";
  return score === 4 ? "strong" : "medium";
}

function calculateAge(dateOfBirth) {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  return age;
}

function renderAuth() {
  const content = document.getElementById("auth-content");
  content.innerHTML = `
    <div class="auth-switch" role="tablist" aria-label="Account access">
      <button id="register-tab" type="button" role="tab" aria-selected="false">Create account</button>
      <button id="login-tab" class="active" type="button" role="tab" aria-selected="true">Sign in</button>
    </div>
    <div class="auth-copy">
      <h1 class="auth-heading" id="auth-heading">Welcome back</h1>
      <p class="auth-subtitle" id="auth-subtitle">Sign in to pick up where you left off and continue exploring your data.</p>
    </div>
    <div class="auth-form-viewport">
      <div class="auth-form-track show-login" id="auth-form-track">
    <form id="register-form" class="form-grid" aria-label="Create account" aria-hidden="true" inert>
      <div class="field full"><label>Full Name</label><input id="reg-name" autocomplete="name" required></div>
      <div class="field full"><label>Email Address</label><input id="reg-email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="reg-dob">Date of Birth</label><input id="reg-dob" type="date" required></div>
      <div class="field"><label>User Persona</label><select id="reg-persona" required><option value="" disabled selected hidden>Choose</option><option>Student</option><option>Teacher</option><option>Corporate Professional</option><option>Business Owner</option><option>Government Official</option><option>Individual</option></select></div>
      <div class="field full"><label>Password</label><div class="password-input-wrap"><input id="reg-password" type="password" autocomplete="new-password" required><button class="password-toggle" type="button" data-password-toggle="reg-password" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg><span></span></button></div><div class="strength" role="progressbar" aria-label="Password strength" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="strength-bar"></i></div><small id="strength-message" class="password-strength-message" aria-live="polite" hidden></small></div>
      <div class="field full"><label>Confirm Password</label><div class="password-input-wrap"><input id="reg-confirm" type="password" autocomplete="new-password" required><button class="password-toggle" type="button" data-password-toggle="reg-confirm" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg><span></span></button></div><small id="match-message"></small></div>
      <button id="register-submit" class="btn primary full full-width" type="submit" disabled>Continue →</button>
    </form>
    <form id="login-form" class="form-grid" aria-label="Sign in">
      <p id="login-message" class="login-message full" role="status" aria-live="polite" hidden></p>
      <div class="field full"><label for="login-email">Registered Email</label><input id="login-email" type="email" autocomplete="email" required></div>
      <div class="field full">
        <div class="field-label-row"><label for="login-password">Password</label><button id="forgot-password" class="forgot-password-link" type="button">Forgot password?</button></div>
        <div class="password-input-wrap"><input id="login-password" type="password" autocomplete="current-password" required><button class="password-toggle" type="button" data-password-toggle="login-password" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg><span></span></button></div>
      </div>
      <button id="login-submit" class="btn primary full full-width" type="submit">Sign in</button>
    </form>
      </div>
    </div>`;

  const registerTab = document.getElementById("register-tab");
  const loginTab = document.getElementById("login-tab");
  const registerForm = document.getElementById("register-form");
  const loginForm = document.getElementById("login-form");
  const loginMessage = document.getElementById("login-message");
  const authView = document.getElementById("auth-view");
  const resetOverlay = document.createElement("div");
  resetOverlay.id = "password-reset-overlay";
  resetOverlay.className = "password-reset-overlay";
  resetOverlay.hidden = true;
  resetOverlay.innerHTML = `
    <section class="password-reset-dialog" role="dialog" aria-modal="true" aria-labelledby="password-reset-title">
      <button class="password-reset-close" type="button" aria-label="Close password reset">&times;</button>
      <p class="password-reset-eyebrow">ACCOUNT RECOVERY</p>
      <h2 id="password-reset-title">Reset your password</h2>
      <p class="password-reset-copy">Enter your registered email and choose a new password.</p>
      <form id="password-reset-form">
        <div class="field"><label for="reset-email">Registered Email</label><input id="reset-email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="reset-password">New Password</label><input id="reset-password" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="reset-confirm">Confirm Password</label><input id="reset-confirm" type="password" autocomplete="new-password" minlength="8" required></div>
        <p id="password-reset-message" class="password-reset-message" aria-live="polite"></p>
        <button class="btn primary full-width" type="submit">Reset password</button>
      </form>
    </section>`;
  authView.append(resetOverlay);
  const formTrack = document.getElementById("auth-form-track");
  const formViewport = document.querySelector(".auth-form-viewport");
  const dots = [...document.querySelectorAll(".auth-left .step-dots i")];
  const updateStep = step => dots.forEach((dot, index) => dot.classList.toggle("active", index === step - 1));
  const updateTrackHeight = () => {
    requestAnimationFrame(() => {
      formViewport.style.height = `${Math.max(registerForm.scrollHeight, loginForm.scrollHeight)}px`;
    });
  };
  const setAuthView = view => {
    const showLogin = view === "login";
    const viewChanged = (loginTab.getAttribute("aria-selected") === "true") !== showLogin;
    formTrack.classList.toggle("show-login", showLogin);
    registerTab.classList.toggle("active", !showLogin);
    loginTab.classList.toggle("active", showLogin);
    registerTab.setAttribute("aria-selected", String(!showLogin));
    loginTab.setAttribute("aria-selected", String(showLogin));
    registerForm.inert = showLogin;
    loginForm.inert = !showLogin;
    registerForm.setAttribute("aria-hidden", String(showLogin));
    loginForm.setAttribute("aria-hidden", String(!showLogin));
    updateStep(showLogin ? 2 : 1);
    updateTrackHeight();
    if (viewChanged) window.DataWeave.animatePreview();
  };
  registerTab.onclick = () => {
    setAuthView("register");
    document.getElementById("auth-heading").textContent = "See DataWeave In Action";
    document.getElementById("auth-subtitle").textContent = "Create your account and bring your data into a clearer, more useful workspace.";
  };
  loginTab.onclick = () => {
    setAuthView("login");
    document.getElementById("auth-heading").textContent = "Welcome back";
    document.getElementById("auth-subtitle").textContent = "Sign in to pick up where you left off and continue exploring your data.";
  };
  document.getElementById("login-email").value = localStorage.getItem("dataweave_last_email") || "";
  updateStep(2);
  updateTrackHeight();
  window.addEventListener("resize", updateTrackHeight, { passive: true });

  const password = document.getElementById("reg-password");
  const confirm = document.getElementById("reg-confirm");
  const submitButton = document.getElementById("register-submit");
  const strengthMessage = document.getElementById("strength-message");
  const strengthBar = document.getElementById("strength-bar");
  const strengthProgress = strengthBar.parentElement;
  password.oninput = () => {
    const score = strengthScore(password.value);
    const strength = getPasswordStrength(password.value);
    const strengthConfig = {
      weak: { label:"Weak — you can't continue", width:password.value ? Math.max(score * 15, 15) : 0, progress:password.value ? Math.max(score * 15, 15) : 0 },
      medium: { label:"Medium", width:65, progress:65 },
      strong: { label:"Strong", width:100, progress:100 }
    }[strength];
    strengthBar.style.width = `${strengthConfig.width}%`;
    strengthBar.className = password.value ? `is-${strength}` : "";
    strengthMessage.hidden = !password.value;
    strengthMessage.textContent = password.value ? strengthConfig.label : "";
    strengthMessage.className = password.value ? `password-strength-message is-${strength}` : "password-strength-message";
    strengthProgress.setAttribute("aria-valuenow", String(strengthConfig.progress));
    submitButton.disabled = !password.value || strength === "weak";
    updateMatchMessage();
    updateTrackHeight();
  };
  function updateMatchMessage() {
    const message = document.getElementById("match-message");
    if (!confirm.value) { message.textContent = ""; message.className = ""; }
    else if (password.value === confirm.value) { message.textContent = "Passwords match"; message.className = "match-ok"; }
    else { message.textContent = "Passwords do not match"; message.className = "match-bad"; }
  }
  confirm.oninput = updateMatchMessage;
  document.querySelectorAll(".password-toggle").forEach(button => {
    button.onclick = () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      const isVisible = input.type === "text";
      input.type = isVisible ? "password" : "text";
      button.classList.toggle("is-visible", !isVisible);
      button.setAttribute("aria-label", isVisible ? "Show password" : "Hide password");
      button.title = isVisible ? "Show password" : "Hide password";
    };
  });

  const dobInput = document.getElementById("reg-dob");
  const formatLocalDate = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const today = new Date();
  const latestBirthDate = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
  const earliestBirthDate = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
  dobInput.max = formatLocalDate(latestBirthDate);
  dobInput.min = formatLocalDate(earliestBirthDate);

  registerForm.onsubmit = async event => {
    event.preventDefault();
    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const dateOfBirth = dobInput.value;
    const age = dateOfBirth ? calculateAge(dateOfBirth) : 0;
    const persona = document.getElementById("reg-persona").value;
    if (!name) return window.DataWeave.toast("Enter your full name.");
    if (!persona) return window.DataWeave.toast("Choose a user persona.");
    if (!dateOfBirth || Number.isNaN(age) || age < 13 || age > 120) return window.DataWeave.toast("Enter a valid date of birth. You must be between 13 and 120 years old.");
    if (password.value !== confirm.value) return window.DataWeave.toast("Passwords do not match.");
    if (getPasswordStrength(password.value) === "weak") return window.DataWeave.toast("Use 8+ characters with a letter and number.");
    if (getUsers().some(user => String(user.email || "").trim().toLowerCase() === email)) return window.DataWeave.toast("An account with this email already exists.");
    const user = { id:`user_${Date.now()}`, name, email, dateOfBirth, age, persona, passwordHash:await sha256(password.value), createdAt:new Date().toISOString(), engagement:0 };
    saveUser(user);
    loginEmail.value = email;
    loginPassword.value = "";
    setAuthView("login");
    document.getElementById("auth-heading").textContent = "Welcome back";
    document.getElementById("auth-subtitle").textContent = "Sign in to pick up where you left off and continue exploring your data.";
    loginMessage.hidden = false;
    loginMessage.className = "login-message full is-success";
    loginMessage.textContent = "Account created. Sign in with your email and password to continue.";
    requestAnimationFrame(() => loginPassword.focus());
  };

  const loginEmail = document.getElementById("login-email");
  const loginPassword = document.getElementById("login-password");
  loginEmail.addEventListener("input", () => { loginMessage.hidden = true; });
  loginPassword.addEventListener("input", () => { loginMessage.hidden = true; });
  const resetForm = document.getElementById("password-reset-form");
  const resetEmail = document.getElementById("reset-email");
  const resetPassword = document.getElementById("reset-password");
  const resetConfirm = document.getElementById("reset-confirm");
  const resetMessage = document.getElementById("password-reset-message");
  const resetDialog = resetOverlay.querySelector(".password-reset-dialog");
  let resetCloseTimer = null;
  const openPasswordReset = () => {
    window.clearTimeout(resetCloseTimer);
    resetCloseTimer = null;
    resetOverlay.hidden = false;
    resetOverlay.classList.remove("is-closing");
    resetDialog.classList.remove("is-closing");
    resetForm.reset();
    resetMessage.textContent = "";
    requestAnimationFrame(() => resetEmail.focus());
  };
  const closePasswordReset = () => {
    window.clearTimeout(resetCloseTimer);
    resetOverlay.classList.add("is-closing");
    resetDialog.classList.add("is-closing");
    resetCloseTimer = window.setTimeout(() => {
      resetOverlay.hidden = true;
      resetOverlay.classList.remove("is-closing");
      resetDialog.classList.remove("is-closing");
      document.getElementById("forgot-password").focus();
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 360);
  };
  document.getElementById("forgot-password").onclick = openPasswordReset;
  resetOverlay.querySelector(".password-reset-close").onclick = closePasswordReset;
  resetOverlay.addEventListener("click", event => {
    if (event.target === resetOverlay) closePasswordReset();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !resetOverlay.hidden) closePasswordReset();
  });
  resetForm.onsubmit = async event => {
    event.preventDefault();
    resetMessage.className = "password-reset-message";
    resetMessage.textContent = "";
    const email = resetEmail.value.trim().toLowerCase();
    const users = getUsers();
    const user = users.find(item => String(item.email || "").trim().toLowerCase() === email);
    if (!user) {
      resetMessage.classList.add("is-error");
      resetMessage.textContent = "No account exists with this email.";
      return;
    }
    if (getPasswordStrength(resetPassword.value) === "weak") {
      resetMessage.classList.add("is-error");
      resetMessage.textContent = "Use at least 8 characters with a letter and number.";
      return;
    }
    if (resetPassword.value !== resetConfirm.value) {
      resetMessage.classList.add("is-error");
      resetMessage.textContent = "Passwords do not match.";
      return;
    }
    const submit = resetForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      user.passwordHash = await sha256(resetPassword.value);
      localStorage.setItem("dataweave_users_db", JSON.stringify(users));
      loginEmail.value = email;
      loginPassword.value = "";
      loginMessage.hidden = false;
      loginMessage.className = "login-message full is-success";
      loginMessage.textContent = "Password updated. Sign in with your new password.";
      setAuthView("login");
      document.getElementById("auth-heading").textContent = "Welcome back";
      document.getElementById("auth-subtitle").textContent = "Sign in to pick up where you left off and continue exploring your data.";
      resetMessage.classList.add("is-success");
      resetMessage.textContent = "Password updated. Sign in with your new password.";
      window.DataWeave.toast("Password updated. Please sign in.");
      window.setTimeout(() => {
        closePasswordReset();
        window.setTimeout(() => loginPassword.focus(), 380);
      }, 550);
    } catch (error) {
      resetMessage.classList.add("is-error");
      resetMessage.textContent = `Could not update your password: ${error.message}`;
    } finally {
      submit.disabled = false;
    }
  };

  loginForm.onsubmit = async event => {
    event.preventDefault();
    const email = loginEmail.value.trim().toLowerCase();
    const user = getUsers().find(item => String(item.email || "").trim().toLowerCase() === email);
    if (!user) {
      loginPassword.value = "";
      if (String(localStorage.getItem("dataweave_last_email") || "").trim().toLowerCase() === email) {
        localStorage.removeItem("dataweave_last_email");
      }
      loginMessage.hidden = false;
      loginMessage.className = "login-message full is-error";
      loginMessage.textContent = "This account does not exist or was removed, so it cannot sign in normally. Create an account to continue.";
      const createButton = document.createElement("button");
      createButton.type = "button";
      createButton.className = "login-create-account";
      createButton.textContent = "Create your account";
      createButton.onclick = () => {
        document.getElementById("reg-email").value = email;
        registerTab.click();
      };
      loginMessage.append(" ", createButton);
      return;
    }
    const valid = await sha256(loginPassword.value) === user.passwordHash;
    if (!valid) {
      loginMessage.hidden = false;
      loginMessage.className = "login-message full is-error";
      loginMessage.textContent = "Incorrect password. Use “Forgot password?” to reset it.";
      return;
    }
    loginMessage.hidden = true;
    localStorage.setItem("dataweave_last_email", email);
    setSession(user);
    const { passwordHash, ...sessionUser } = user;
    window.DataWeave.loginComplete(sessionUser);
  };

}

window.DataWeave = window.DataWeave || {};
Object.assign(window.DataWeave, {
  auth: { renderAuth, getSession, clearSession, signOut, sha256 },
  getSession
});
