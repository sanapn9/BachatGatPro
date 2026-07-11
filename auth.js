
/* =====================================================
   BachatGatPro - Authentication Module
   auth.js - Complete authentication system
   Depends on: storage.js (Storage module)
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Auth = (function () {
    'use strict';

    /* ---- Private State ---- */
    var _autoLogoutInterval = null;
    var _AUTO_LOGOUT_CHECK_MS = 60000;

    /* =====================================================
       PRIVATE: Toast Notification (Self-contained)
       Creates toast DOM elements matching style.css classes
       so auth.js works independently before app.js loads
       ===================================================== */
    function _showToast(type, message, title) {
        var container = document.getElementById('toast-container');
        if (!container) return;

        var iconMap = {
            success: 'fa-check',
            error: 'fa-xmark',
            warning: 'fa-triangle-exclamation',
            info: 'fa-info'
        };

        var titleMap = {
            success: 'Success',
            error: 'Error',
            warning: 'Warning',
            info: 'Information'
        };

        var toast = document.createElement('div');
        toast.className = 'toast toast-' + type;

        toast.innerHTML =
            '<div class="toast-icon"><i class="fas ' + (iconMap[type] || iconMap.info) + '"></i></div>' +
            '<div class="toast-content">' +
            '<p class="toast-title">' + (title || titleMap[type] || 'Notice') + '</p>' +
            '<p class="toast-message">' + message + '</p>' +
            '</div>' +
            '<button class="toast-close" aria-label="Close notification"><i class="fas fa-times"></i></button>' +
            '<div class="toast-progress"></div>';

        container.appendChild(toast);

        var closeBtn = toast.querySelector('.toast-close');
        closeBtn.addEventListener('click', function () {
            _removeToast(toast);
        });

        var duration = 4000;
        if (type === 'error') duration = 6000;
        if (type === 'warning') duration = 5000;

        var timer = setTimeout(function () {
            _removeToast(toast);
        }, duration);

        toast._timer = timer;
    }

    function _removeToast(toast) {
        if (!toast || !toast.parentNode) return;
        if (toast._timer) clearTimeout(toast._timer);
        toast.classList.add('toast-removing');
        var handler = function () {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
            toast.removeEventListener('animationend', handler);
        };
        toast.addEventListener('animationend', handler);
        setTimeout(function () {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 500);
    }

    /* =====================================================
       PRIVATE: Field Validation Helpers
       ===================================================== */
    function _showFieldError(fieldId, message) {
        var errorEl = document.getElementById(fieldId);
        var inputEl = null;

        if (fieldId.endsWith('-error')) {
            inputEl = document.getElementById(fieldId.replace('-error', ''));
        }

        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.add('visible');
        }

        if (inputEl) {
            inputEl.classList.add('error');
            inputEl.classList.remove('success');
        }
    }

    function _clearFieldError(fieldId) {
        var errorEl = document.getElementById(fieldId);
        var inputEl = null;

        if (fieldId.endsWith('-error')) {
            inputEl = document.getElementById(fieldId.replace('-error', ''));
        }

        if (errorEl) {
            errorEl.textContent = '';
            errorEl.classList.remove('visible');
        }

        if (inputEl) {
            inputEl.classList.remove('error');
        }
    }

    function _clearAllErrors(errorIds) {
        if (!errorIds) return;
        for (var i = 0; i < errorIds.length; i++) {
            _clearFieldError(errorIds[i]);
        }
    }

    function _markFieldSuccess(inputId) {
        var inputEl = document.getElementById(inputId);
        if (inputEl) {
            inputEl.classList.remove('error');
            inputEl.classList.add('success');
        }
    }

    /* =====================================================
       PRIVATE: Button Loading State
       ===================================================== */
    function _setButtonLoading(btnId, isLoading) {
        var btn = document.getElementById(btnId);
        if (!btn) return;
        if (isLoading) {
            btn.classList.add('loading');
            btn.disabled = true;
        } else {
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    }

    /* =====================================================
       PRIVATE: Form Switching (Login <-> Forgot)
       ===================================================== */
    function _showLoginForm() {
        var loginContainer = document.getElementById('login-form-container');
        var forgotContainer = document.getElementById('forgot-form-container');
        if (loginContainer) loginContainer.classList.add('active');
        if (forgotContainer) forgotContainer.classList.remove('active');

        _clearAllErrors([
            'login-username-error',
            'login-password-error',
            'forgot-username-error',
            'forgot-new-password-error',
            'forgot-confirm-password-error'
        ]);

        var loginForm = document.getElementById('login-form');
        if (loginForm) loginForm.reset();
        var forgotForm = document.getElementById('forgot-form');
        if (forgotForm) forgotForm.reset();

        _clearLoginAlert();
    }

    function _showForgotForm() {
        var loginContainer = document.getElementById('login-form-container');
        var forgotContainer = document.getElementById('forgot-form-container');
        if (loginContainer) loginContainer.classList.remove('active');
        if (forgotContainer) forgotContainer.classList.add('active');

        _clearAllErrors([
            'login-username-error',
            'login-password-error',
            'forgot-username-error',
            'forgot-new-password-error',
            'forgot-confirm-password-error'
        ]);
    }

    /* =====================================================
       PRIVATE: Login Error Alert (inserted above form)
       ===================================================== */
    function _showLoginAlert(message) {
        _clearLoginAlert();
        var formContainer = document.getElementById('login-form-container');
        if (!formContainer) return;

        var alertEl = document.createElement('div');
        alertEl.className = 'login-error-alert';
        alertEl.id = 'login-error-alert';
        alertEl.innerHTML = '<i class="fas fa-circle-exclamation"></i><span>' + message + '</span>';

        var form = document.getElementById('login-form');
        if (form) {
            formContainer.insertBefore(alertEl, form);
        }
    }

    function _clearLoginAlert() {
        var existing = document.getElementById('login-error-alert');
        if (existing) {
            existing.classList.add('removing');
            setTimeout(function () {
                if (existing.parentNode) existing.parentNode.removeChild(existing);
            }, 300);
        }
    }

    /* =====================================================
       PRIVATE: Password Toggle Visibility
       ===================================================== */
    function _handlePasswordToggle(btn) {
        var targetId = btn.getAttribute('data-target');
        if (!targetId) return;

        var input = document.getElementById(targetId);
        if (!input) return;

        var icon = btn.querySelector('i');
        if (!icon) return;

        if (input.type === 'password') {
            input.type = 'text';
            icon.classList.remove('fa-eye');
            icon.classList.add('fa-eye-slash');
            btn.classList.add('password-visible');
        } else {
            input.type = 'password';
            icon.classList.remove('fa-eye-slash');
            icon.classList.add('fa-eye');
            btn.classList.remove('password-visible');
        }
    }

    /* =====================================================
       PRIVATE: Show / Hide Screens
       ===================================================== */
    function _showAppShell(session) {
        var loginScreen = document.getElementById('login-screen');
        var appShell = document.getElementById('app-shell');

        if (loginScreen) {
            loginScreen.style.display = 'none';
        }

        if (appShell) {
            appShell.classList.remove('hidden');
            appShell.style.display = '';
        }

        _updateProfileUI(session);
    }

    function _hideAppShell() {
        var loginScreen = document.getElementById('login-screen');
        var appShell = document.getElementById('app-shell');

        if (appShell) {
            appShell.classList.add('hidden');
        }

        if (loginScreen) {
            loginScreen.style.display = '';
        }
    }

    /* =====================================================
       PRIVATE: Update Profile UI in Topnav
       ===================================================== */
    function _updateProfileUI(session) {
        if (!session) return;

        var avatar = document.getElementById('profile-avatar');
        var nameEl = document.getElementById('profile-name');
        var avatarLg = document.getElementById('profile-avatar-lg');
        var nameLg = document.getElementById('profile-name-lg');
        var roleEl = document.getElementById('profile-role');

        var initials = '';
        var fullName = session.fullName || session.username || 'User';

        if (fullName && fullName.split) {
            var parts = fullName.trim().split(/\s+/);
            if (parts.length >= 2) {
                initials = parts[0].charAt(0).toUpperCase() + parts[parts.length - 1].charAt(0).toUpperCase();
            } else if (parts.length === 1) {
                initials = parts[0].charAt(0).toUpperCase();
            }
        }

        if (!initials) initials = 'U';

        if (avatar) avatar.textContent = initials;
        if (nameEl) nameEl.textContent = fullName;
        if (avatarLg) avatarLg.textContent = initials;
        if (nameLg) nameLg.textContent = fullName;
        if (roleEl) roleEl.textContent = session.role === 'admin' ? 'Administrator' : 'User';
    }

    /* =====================================================
       PRIVATE: Auto Logout Timer
       ===================================================== */
    function _startAutoLogoutCheck() {
        _stopAutoLogoutCheck();
        _autoLogoutInterval = setInterval(function () {
            if (!Storage.isSessionValid()) {
                logout();
                _showToast('warning', 'Your session has expired. Please login again.', 'Session Expired');
            }
        }, _AUTO_LOGOUT_CHECK_MS);
    }

    function _stopAutoLogoutCheck() {
        if (_autoLogoutInterval) {
            clearInterval(_autoLogoutInterval);
            _autoLogoutInterval = null;
        }
    }

    /* =====================================================
       PRIVATE: Login Validation
       ===================================================== */
    function _validateLoginForm(username, password) {
        var isValid = true;

        _clearFieldError('login-username-error');
        _clearFieldError('login-password-error');
        _clearLoginAlert();

        if (!username || username.trim() === '') {
            _showFieldError('login-username-error', 'Username is required');
            isValid = false;
        } else if (username.trim().length < 3) {
            _showFieldError('login-username-error', 'Username must be at least 3 characters');
            isValid = false;
        } else {
            _markFieldSuccess('login-username');
        }

        if (!password || password === '') {
            _showFieldError('login-password-error', 'Password is required');
            isValid = false;
        } else if (password.length < 4) {
            _showFieldError('login-password-error', 'Password must be at least 4 characters');
            isValid = false;
        } else {
            _markFieldSuccess('login-password');
        }

        return isValid;
    }

    /* =====================================================
       PRIVATE: Forgot Password Validation
       ===================================================== */
    function _validateForgotForm(username, newPassword, confirmPassword) {
        var isValid = true;

        _clearFieldError('forgot-username-error');
        _clearFieldError('forgot-new-password-error');
        _clearFieldError('forgot-confirm-password-error');

        if (!username || username.trim() === '') {
            _showFieldError('forgot-username-error', 'Username is required');
            isValid = false;
        } else {
            _markFieldSuccess('forgot-username');
        }

        if (!newPassword || newPassword === '') {
            _showFieldError('forgot-new-password-error', 'New password is required');
            isValid = false;
        } else if (newPassword.length < 4) {
            _showFieldError('forgot-new-password-error', 'Password must be at least 4 characters');
            isValid = false;
        } else {
            _markFieldSuccess('forgot-new-password');
        }

        if (!confirmPassword || confirmPassword === '') {
            _showFieldError('forgot-confirm-password-error', 'Please confirm your password');
            isValid = false;
        } else if (newPassword !== confirmPassword) {
            _showFieldError('forgot-confirm-password-error', 'Passwords do not match');
            isValid = false;
        } else if (newPassword && newPassword.length >= 4) {
            _markFieldSuccess('forgot-confirm-password');
        }

        return isValid;
    }

    /* =====================================================
       PRIVATE: Change Password Validation
       ===================================================== */
    function _validateChangePasswordForm(currentPassword, newPassword, confirmPassword) {
        var isValid = true;

        _clearFieldError('setting-current-password-error');
        _clearFieldError('setting-new-password-error');
        _clearFieldError('setting-confirm-password-error');

        if (!currentPassword || currentPassword === '') {
            _showFieldError('setting-current-password-error', 'Current password is required');
            isValid = false;
        }

        if (!newPassword || newPassword === '') {
            _showFieldError('setting-new-password-error', 'New password is required');
            isValid = false;
        } else if (newPassword.length < 4) {
            _showFieldError('setting-new-password-error', 'Password must be at least 4 characters');
            isValid = false;
        } else if (newPassword === currentPassword) {
            _showFieldError('setting-new-password-error', 'New password must be different from current password');
            isValid = false;
        }

        if (!confirmPassword || confirmPassword === '') {
            _showFieldError('setting-confirm-password-error', 'Please confirm your new password');
            isValid = false;
        } else if (newPassword !== confirmPassword) {
            _showFieldError('setting-confirm-password-error', 'Passwords do not match');
            isValid = false;
        }

        return isValid;
    }

    /* =====================================================
       PUBLIC: Login
       ===================================================== */
    function login(username, password, rememberMe) {
        if (!_validateLoginForm(username, password)) {
            return false;
        }

        _setButtonLoading('login-btn', true);

        /* Simulate brief network delay for UX polish */
        setTimeout(function () {
            var user = Storage.getUserByUsername(username.trim());

            if (!user) {
                _setButtonLoading('login-btn', false);
                _showLoginAlert('No account found with this username.');
                _showFieldError('login-username-error', 'Username not found');
                return;
            }

            var hashedInput = Storage.hashPassword(password);
            if (user.password !== hashedInput) {
                _setButtonLoading('login-btn', false);
                _showLoginAlert('Invalid username or password. Please try again.');
                _showFieldError('login-password-error', 'Incorrect password');
                return;
            }

            /* Update last login */
            Storage.updateUser(user.id, { lastLogin: Storage.nowISO() });

            /* Create session */
            var session = Storage.setSession({
                userId: user.id,
                username: user.username,
                fullName: user.fullName,
                role: user.role
            });

            /* Handle remember me */
            if (rememberMe) {
                Storage.setRememberMe(user.username);
            } else {
                Storage.clearRememberMe();
            }

            /* Audit log */
            Storage.addAuditLog({
                type: 'login',
                user: user.username,
                action: 'User logged in',
                details: 'Successful login from ' + window.location.hostname,
                tab: 'audit-login'
            });

            _setButtonLoading('login-btn', false);

            /* Transition to app */
            _showAppShell(session);
            _startAutoLogoutCheck();

            _showToast('success', 'Welcome back, ' + (user.fullName || user.username) + '!', 'Login Successful');

            /* Navigate to dashboard */
            window.location.hash = '#dashboard';
        }, 400);

        return true;
    }

    /* =====================================================
       PUBLIC: Logout
       ===================================================== */
    function logout() {
        var session = Storage.getSession();

        if (session) {
            Storage.addAuditLog({
                type: 'logout',
                user: session.username,
                action: 'User logged out',
                details: 'User session ended',
                tab: 'audit-login'
            });
        }

        Storage.clearSession();
        _stopAutoLogoutCheck();

        /* Close profile dropdown if open */
        var dropdown = document.getElementById('profile-dropdown');
        if (dropdown) dropdown.classList.remove('open');

        /* Close sidebar if open */
        var sidebar = document.getElementById('sidebar');
        var overlay = document.getElementById('sidebar-overlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('active');

        /* Close notification panel if open */
        var notifPanel = document.getElementById('notification-panel');
        if (notifPanel) notifPanel.classList.add('hidden');

        /* Close FAB menu if open */
        var fab = document.getElementById('fab-btn');
        var fabMenu = document.getElementById('fab-menu');
        if (fab) fab.classList.remove('open');
        if (fabMenu) fabMenu.classList.add('hidden');

        /* Reset forms */
        var loginForm = document.getElementById('login-form');
        if (loginForm) loginForm.reset();
        var forgotForm = document.getElementById('forgot-form');
        if (forgotForm) forgotForm.reset();

        /* Clear errors */
        _clearAllErrors([
            'login-username-error',
            'login-password-error',
            'forgot-username-error',
            'forgot-new-password-error',
            'forgot-confirm-password-error'
        ]);
        _clearLoginAlert();

        /* Show login screen, hide app */
        _hideAppShell();
        _showLoginForm();

        /* Clear hash */
        window.location.hash = '';

        _showToast('info', 'You have been signed out successfully.', 'Signed Out');
    }

    /* =====================================================
       PUBLIC: Forgot Password
       ===================================================== */
    function forgotPassword(username, newPassword, confirmPassword) {
        if (!_validateForgotForm(username, newPassword, confirmPassword)) {
            return false;
        }

        _setButtonLoading('forgot-btn', true);

        setTimeout(function () {
            var user = Storage.getUserByUsername(username.trim());

            if (!user) {
                _setButtonLoading('forgot-btn', false);
                _showFieldError('forgot-username-error', 'Username not found');
                return;
            }

            /* Update password */
            Storage.updateUser(user.id, { password: newPassword });

            /* Audit log */
            Storage.addAuditLog({
                type: 'update',
                user: username.trim(),
                action: 'Password reset via forgot password',
                details: 'Password was reset for user: ' + username.trim(),
                tab: 'audit-activity'
            });

            _setButtonLoading('forgot-btn', false);

            _showToast('success', 'Password has been reset successfully. You can now login with your new password.', 'Password Reset');

            /* Switch back to login form */
            _showLoginForm();
        }, 400);

        return true;
    }

    /* =====================================================
       PUBLIC: Change Password (from Settings page)
       ===================================================== */
    function changePassword(currentPassword, newPassword, confirmPassword) {
        if (!_validateChangePasswordForm(currentPassword, newPassword, confirmPassword)) {
            return false;
        }

        var session = Storage.getSession();
        if (!session) {
            _showToast('error', 'Session expired. Please login again.', 'Error');
            logout();
            return false;
        }

        var user = Storage.getUserByUsername(session.username);
        if (!user) {
            _showToast('error', 'User not found. Please login again.', 'Error');
            logout();
            return false;
        }

        var hashedCurrent = Storage.hashPassword(currentPassword);
        if (user.password !== hashedCurrent) {
            _showFieldError('setting-current-password-error', 'Current password is incorrect');
            return false;
        }

        /* Update password */
        Storage.updateUser(user.id, { password: newPassword });

        /* Audit log */
        Storage.addAuditLog({
            type: 'update',
            user: session.username,
            action: 'Password changed',
            details: 'User changed their password from settings',
            tab: 'audit-activity'
        });

        /* Clear the form */
        var form = document.getElementById('settings-password-form');
        if (form) form.reset();

        _clearAllErrors([
            'setting-current-password-error',
            'setting-new-password-error',
            'setting-confirm-password-error'
        ]);

        _showToast('success', 'Your password has been updated successfully.', 'Password Updated');

        return true;
    }

    /* =====================================================
       PUBLIC: Check Authentication State
       Returns true if user is authenticated, false otherwise
       ===================================================== */
    function checkAuth() {
        var session = Storage.getSession();
        if (!session) return false;
        if (!Storage.isSessionValid()) return false;
        return true;
    }

    /* =====================================================
       PUBLIC: Attempt Auto Login
       Checks session first, then falls back to remember-me
       ===================================================== */
    function attemptAutoLogin() {
        /* First, check existing session */
        var session = Storage.getSession();
        if (session && Storage.isSessionValid()) {
            _showAppShell(session);
            _startAutoLogoutCheck();
            return true;
        }

        /* Session expired or missing, try remember-me */
        var remembered = Storage.getRememberMe();
        if (remembered && remembered.username) {
            var user = Storage.getUserByUsername(remembered.username);
            if (user) {
                /* Auto-login with remembered user */
                var newSession = Storage.setSession({
                    userId: user.id,
                    username: user.username,
                    fullName: user.fullName,
                    role: user.role
                });

                Storage.updateUser(user.id, { lastLogin: Storage.nowISO() });

                Storage.addAuditLog({
                    type: 'login',
                    user: user.username,
                    action: 'Auto login via Remember Me',
                    details: 'Automatic login using saved credentials',
                    tab: 'audit-login'
                });

                _showAppShell(newSession);
                _startAutoLogoutCheck();
                return true;
            } else {
                /* Remembered user no longer exists */
                Storage.clearRememberMe();
            }
        }

        /* No valid session or remember-me, show login */
        _hideAppShell();
        _showLoginForm();
        return false;
    }

    /* =====================================================
       PUBLIC: Initialize Auth Module
       Binds all event listeners for authentication
       ===================================================== */
    function init() {
        _bindLoginEvents();
        _bindForgotPasswordEvents();
        _bindPasswordToggles();
        _bindProfileDropdownEvents();
        _bindChangePasswordEvents();
    }

    /* =====================================================
       PRIVATE: Bind Login Form Events
       ===================================================== */
    function _bindLoginEvents() {
        var loginForm = document.getElementById('login-form');
        if (!loginForm) return;

        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();

            var usernameEl = document.getElementById('login-username');
            var passwordEl = document.getElementById('login-password');
            var rememberEl = document.getElementById('login-remember');

            var username = usernameEl ? usernameEl.value : '';
            var password = passwordEl ? passwordEl.value : '';
            var remember = rememberEl ? rememberEl.checked : false;

            login(username, password, remember);
        });

        /* Real-time validation on blur */
        var usernameInput = document.getElementById('login-username');
        if (usernameInput) {
            usernameInput.addEventListener('blur', function () {
                var val = this.value.trim();
                _clearFieldError('login-username-error');
                if (val === '') {
                    _showFieldError('login-username-error', 'Username is required');
                } else if (val.length < 3) {
                    _showFieldError('login-username-error', 'Username must be at least 3 characters');
                } else {
                    _markFieldSuccess('login-username');
                }
            });

            /* Clear error on input */
            usernameInput.addEventListener('input', function () {
                _clearFieldError('login-username-error');
                _clearLoginAlert();
            });
        }

        var passwordInput = document.getElementById('login-password');
        if (passwordInput) {
            passwordInput.addEventListener('blur', function () {
                var val = this.value;
                _clearFieldError('login-password-error');
                if (val === '') {
                    _showFieldError('login-password-error', 'Password is required');
                } else if (val.length < 4) {
                    _showFieldError('login-password-error', 'Password must be at least 4 characters');
                } else {
                    _markFieldSuccess('login-password');
                }
            });

            passwordInput.addEventListener('input', function () {
                _clearFieldError('login-password-error');
                _clearLoginAlert();
            });

            /* Enter key to submit */
            passwordInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    loginForm.dispatchEvent(new Event('submit'));
                }
            });
        }
    }

    /* =====================================================
       PRIVATE: Bind Forgot Password Events
       ===================================================== */
    function _bindForgotPasswordEvents() {
        var forgotLink = document.getElementById('forgot-password-link');
        if (forgotLink) {
            forgotLink.addEventListener('click', function (e) {
                e.preventDefault();
                _showForgotForm();
            });
        }

        var backBtn = document.getElementById('back-to-login-btn');
        if (backBtn) {
            backBtn.addEventListener('click', function (e) {
                e.preventDefault();
                _showLoginForm();
            });
        }

        var forgotForm = document.getElementById('forgot-form');
        if (!forgotForm) return;

        forgotForm.addEventListener('submit', function (e) {
            e.preventDefault();

            var usernameEl = document.getElementById('forgot-username');
            var newPassEl = document.getElementById('forgot-new-password');
            var confirmEl = document.getElementById('forgot-confirm-password');

            var username = usernameEl ? usernameEl.value : '';
            var newPass = newPassEl ? newPassEl.value : '';
            var confirmPass = confirmEl ? confirmEl.value : '';

            forgotPassword(username, newPass, confirmPass);
        });

        /* Real-time validation for forgot form */
        var forgotUsername = document.getElementById('forgot-username');
        if (forgotUsername) {
            forgotUsername.addEventListener('input', function () {
                _clearFieldError('forgot-username-error');
            });
        }

        var forgotNewPass = document.getElementById('forgot-new-password');
        if (forgotNewPass) {
            forgotNewPass.addEventListener('input', function () {
                _clearFieldError('forgot-new-password-error');
            });
        }

        var forgotConfirmPass = document.getElementById('forgot-confirm-password');
        if (forgotConfirmPass) {
            forgotConfirmPass.addEventListener('input', function () {
                _clearFieldError('forgot-confirm-password-error');
            });
        }
    }

    /* =====================================================
       PRIVATE: Bind All Password Toggle Buttons
       ===================================================== */
    function _bindPasswordToggles() {
        var toggleButtons = document.querySelectorAll('.toggle-password');
        for (var i = 0; i < toggleButtons.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    _handlePasswordToggle(btn);
                });
            })(toggleButtons[i]);
        }
    }

    /* =====================================================
       PRIVATE: Bind Profile Dropdown Events
       ===================================================== */
    function _bindProfileDropdownEvents() {
        var profileBtn = document.getElementById('profile-btn');
        var dropdown = document.getElementById('profile-dropdown');

        if (!profileBtn || !dropdown) return;

        /* Toggle dropdown */
        profileBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var isOpen = dropdown.classList.contains('open');
            _closeAllDropdowns();
            if (!isOpen) {
                dropdown.classList.add('open');
                profileBtn.setAttribute('aria-expanded', 'true');
            }
        });

        /* Handle menu item clicks using event delegation */
        var profileMenu = document.getElementById('profile-menu');
        if (profileMenu) {
            profileMenu.addEventListener('click', function (e) {
                var target = e.target.closest('[data-action]');
                if (!target) return;

                var action = target.getAttribute('data-action');

                switch (action) {
                    case 'change-password':
                        e.preventDefault();
                        _closeAllDropdowns();
                        window.location.hash = '#settings';
                        /* Focus on current password field after page transition */
                        setTimeout(function () {
                            var field = document.getElementById('setting-current-password');
                            if (field) field.focus();
                        }, 500);
                        break;

                    case 'settings':
                        e.preventDefault();
                        _closeAllDropdowns();
                        window.location.hash = '#settings';
                        break;

                    case 'logout':
                        e.preventDefault();
                        _closeAllDropdowns();
                        logout();
                        break;
                }
            });
        }

        /* Close on outside click */
        document.addEventListener('click', function (e) {
            if (dropdown.classList.contains('open')) {
                if (!dropdown.contains(e.target)) {
                    _closeAllDropdowns();
                }
            }
        });

        /* Close on Escape */
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && dropdown.classList.contains('open')) {
                _closeAllDropdowns();
            }
        });
    }

    function _closeAllDropdowns() {
        var dropdown = document.getElementById('profile-dropdown');
        var profileBtn = document.getElementById('profile-btn');

        if (dropdown) dropdown.classList.remove('open');
        if (profileBtn) profileBtn.setAttribute('aria-expanded', 'false');
    }

    /* =====================================================
       PRIVATE: Bind Change Password Form Events (Settings)
       ===================================================== */
    function _bindChangePasswordEvents() {
        var form = document.getElementById('settings-password-form');
        if (!form) return;

        form.addEventListener('submit', function (e) {
            e.preventDefault();

            var currentEl = document.getElementById('setting-current-password');
            var newEl = document.getElementById('setting-new-password');
            var confirmEl = document.getElementById('setting-confirm-password');

            var currentPass = currentEl ? currentEl.value : '';
            var newPass = newEl ? newEl.value : '';
            var confirmPass = confirmEl ? confirmEl.value : '';

            changePassword(currentPass, newPass, confirmPass);
        });

        /* Real-time validation */
        var currentInput = document.getElementById('setting-current-password');
        if (currentInput) {
            currentInput.addEventListener('input', function () {
                _clearFieldError('setting-current-password-error');
            });
        }

        var newInput = document.getElementById('setting-new-password');
        if (newInput) {
            newInput.addEventListener('input', function () {
                _clearFieldError('setting-new-password-error');
                /* Also clear confirm error if it was a mismatch */
                var confirmInput = document.getElementById('setting-confirm-password');
                if (confirmInput && confirmInput.value && confirmInput.value === newInput.value) {
                    _clearFieldError('setting-confirm-password-error');
                }
            });
        }

        var confirmInput = document.getElementById('setting-confirm-password');
        if (confirmInput) {
            confirmInput.addEventListener('input', function () {
                _clearFieldError('setting-confirm-password-error');
            });
        }
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        login: login,
        logout: logout,
        forgotPassword: forgotPassword,
        changePassword: changePassword,
        checkAuth: checkAuth,
        attemptAutoLogin: attemptAutoLogin
    };

})();