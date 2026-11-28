// Presentation only: add hints to the inherited Keycloak login inputs.
// Never read values, submit a form, or handle credentials here.
function presentLoginFields() {
  const form = document.getElementById('kc-form-login');
  if (!form) return;
  const username = form.querySelector('#username');
  const password = form.querySelector('#password');
  if (!username || !password) return;
  for (const input of [username, password]) {
    const label = form.querySelector(`label[for="${input.id}"]`);
    if (label) input.setAttribute('placeholder', label.textContent.trim());
  }
  document.body.dataset.avPlaceholders = 'true';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', presentLoginFields, { once: true });
else presentLoginFields();
