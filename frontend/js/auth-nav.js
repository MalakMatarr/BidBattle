// Shared by every page: swaps "Log In / Sign Up" for the username and a
// "Log Out" button when somebody is logged in.
(function () {
    const navActions = document.querySelector('.nav-actions');
    if (!navActions) {
        return;
    }
    async function loadNav() {
        try {
            const response = await fetch('/api/auth/me', {
                credentials: 'same-origin',
            });
            const data = await response.json();
            window.currentUser = data.user || null;
            if (data.user) {
                showLoggedIn(data.user);
            }
        } catch (error) {
            // Leave the default Log In / Sign Up links in place.
            console.error('Could not check login status:', error);
        }
    }
    function showLoggedIn(user) {
        navActions.replaceChildren();
        const greeting = document.createElement('span');
        greeting.className = 'nav-user';
        greeting.append('Signed in as ');
        const name = document.createElement('strong');
        name.textContent = user.username;
        greeting.appendChild(name);
        const logoutButton = document.createElement('button');
        logoutButton.type = 'button';
        logoutButton.className = 'btn btn-outline';
        logoutButton.textContent = 'Log Out';
        logoutButton.addEventListener('click', async () => {
            logoutButton.disabled = true;
            try {
                await fetch('/api/auth/logout', {
                    method: 'POST',
                    credentials: 'same-origin',
                });
            } finally {
                window.location.href = '/';
            }
        });
        navActions.append(greeting, logoutButton);
    }
    loadNav();
})();
