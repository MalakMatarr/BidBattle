const form = document.getElementById('login-form');
const formMessage = document.getElementById('form-message');
const submitButton = document.getElementById('submit-button');
const notice = document.getElementById('notice');
const params = new URLSearchParams(window.location.search);
if (params.get('registered') === '1') {
    notice.hidden = false;
} // Where to go after logging in. Only plain same-site page names are accepted,
// so a crafted link cannot send people to another website.
function getRedirectTarget() {
    const next = params.get('next');
    if (next && /^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&-]*)?$/.test(next)) {
        return next;
    }
    return '/';
}
function showMessage(message, type) {
    formMessage.textContent = message;
    formMessage.className = `form-message ${type}`;
}
form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formMessage.textContent = '';
    formMessage.className = 'form-message';
    const identifier = document.getElementById('identifier').value.trim();
    const password = document.getElementById('password').value;
    if (!identifier || !password) {
        showMessage(
            'Please enter your username or email and your password.',
            'error',
        );
        return;
    }
    submitButton.disabled = true;
    submitButton.textContent = 'Logging in...';
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ identifier, password }),
        });
        const data = await response.json();
        if (!response.ok) {
            showMessage(data.error || 'Unable to log in.', 'error');
            return;
        }
        window.location.href = getRedirectTarget();
    } catch (error) {
        console.error('Login error:', error);
        showMessage('Could not reach the server. Please try again.', 'error');
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Log In';
    }
});
