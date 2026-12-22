(() => {
  const form = $('authForm');
  let signup = false;
  let session = null;
  try { session = JSON.parse(localStorage.getItem('session')); } catch { /* private mode */ }

  function save(value) {
    session = value;
    try { localStorage.setItem('session', JSON.stringify(value)); } catch { /* private mode */ }
    $('account').textContent = value ? `${value.user.name} · Log out` : 'Log in';
  }

  function setMode(isSignup) {
    signup = isSignup;
    $('nameRow').hidden = !signup;
    form.elements.name.required = signup;
    $('authTitle').textContent = $('authSubmit').textContent = signup ? 'Sign up' : 'Log in';
    $('authSwitch').textContent = signup ? 'Have an account? Log in' : 'New here? Sign up';
    $('authError').textContent = '';
  }

  $('account').addEventListener('click', () => {
    if (session) return save(null);
    setMode(false);
    $('authBox').showModal();
  });
  $('authSwitch').addEventListener('click', () => setMode(!signup));
  $('authClose').addEventListener('click', () => $('authBox').close());

  form.addEventListener('submit', async e => {
    e.preventDefault();
    $('authSubmit').disabled = true;
    $('authError').textContent = '';
    try {
      const res = await fetch(`/api/auth/${signup ? 'signup' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      save(data);
      form.reset();
      $('authBox').close();
    } catch (err) {
      $('authError').textContent = err.message || 'Network problem. Try again.';
    }
    $('authSubmit').disabled = false;
  });

  save(session);
})();
