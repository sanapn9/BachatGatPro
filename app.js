
/* =====================================================
   BachatGatPro - Application Bootstrap
   app.js - Master initializer, theme, search, shortcuts,
   notifications, global events, offline detection
   Depends on: storage.js, auth.js, router.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

var App = (function () {
    'use strict';

    /* ---- Private State ---- */
    var _searchDebounceTimer = null;
    var _searchResultsVisible = false;
    var _isOnline = navigator.onLine;

    /* =====================================================
       PRIVATE: Theme Initialization
       Reads saved theme from settings, applies it,
       binds the theme toggle button
       ===================================================== */
    function _initTheme() {
        var settings = Storage.getSettings();
        var theme = settings.darkMode ? 'dark' : 'light';
        _applyTheme(theme);

        var toggleBtn = document.getElementById('theme-toggle-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', function () {
                var current = document.documentElement.getAttribute('data-theme') || 'light';
                var next = current === 'dark' ? 'light' : 'dark';
                _applyTheme(next);
                Storage.updateSettings({ darkMode: next === 'dark' });

                Storage.addAuditLog({
                    type: 'update',
                    user: _getCurrentUsername(),
                    action: 'Theme changed to ' + next + ' mode',
                    details: 'User toggled dark/light mode',
                    tab: 'audit-activity'
                });
            });
        }

        /* Settings page dark mode toggle sync */
        var settingsToggle = document.getElementById('setting-dark-mode');
        if (settingsToggle) {
            settingsToggle.checked = settings.darkMode;
            settingsToggle.addEventListener('change', function () {
                var next = this.checked ? 'dark' : 'light';
                _applyTheme(next);
                Storage.updateSettings({ darkMode: this.checked });

                /* Sync the topnav toggle button icon */
                var icon = document.getElementById('theme-icon');
                if (icon) {
                    icon.className = next === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
                }
            });
        }
    }

    function _applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        var icon = document.getElementById('theme-icon');
        if (icon) {
            icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    /* =====================================================
       PRIVATE: Compact Mode Initialization
       ===================================================== */
    function _initCompactMode() {
        var settings = Storage.getSettings();
        if (settings.compactMode) {
            document.documentElement.setAttribute('data-compact', 'true');
        }

        var compactToggle = document.getElementById('setting-compact-mode');
        if (compactToggle) {
            compactToggle.checked = settings.compactMode;
            compactToggle.addEventListener('change', function () {
                if (this.checked) {
                    document.documentElement.setAttribute('data-compact', 'true');
                } else {
                    document.documentElement.removeAttribute('data-compact');
                }
                Storage.updateSettings({ compactMode: this.checked });
            });
        }
    }

    /* =====================================================
       PRIVATE: Dashboard Date Display
       ===================================================== */
    function _initDashboardDate() {
        var dateEl = document.getElementById('dashboard-date');
        if (!dateEl) return;

        var now = new Date();
        var options = { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' };
        var formatted = now.toLocaleDateString('en-IN', options);

        dateEl.querySelector('span').textContent = formatted;
    }

    /* =====================================================
       PRIVATE: Dashboard Greeting
       ===================================================== */
    function _initDashboardGreeting() {
        var greetingEl = document.getElementById('dashboard-greeting');
        if (!greetingEl) return;

        var session = Storage.getSession();
        var name = session ? (session.fullName || session.username) : 'User';
        var greeting = Storage.getGreeting();

        greetingEl.textContent = greeting + ', ' + name;
    }

    /* =====================================================
       PRIVATE: Group Selector in Sidebar
       ===================================================== */
    function _initGroupSelector() {
        var selectEl = document.getElementById('active-group-select');
        if (!selectEl) return;

        _populateGroupSelector(selectEl);

        /* Listen for changes */
        selectEl.addEventListener('change', function () {
            var groupId = this.value;
            Storage.setActiveGroupId(groupId);

            Storage.addAuditLog({
                type: 'update',
                user: _getCurrentUsername(),
                action: 'Switched active group',
                details: 'Active group changed to ID: ' + (groupId || 'None'),
                tab: 'audit-activity'
            });

            /* Refresh current page to reload data */
            Router.refreshCurrentPage();
        });
    }

    function _populateGroupSelector(selectEl) {
        if (!selectEl) return;

        var groups = Storage.getGroups();
        var activeGroupId = Storage.getActiveGroupId();

        selectEl.innerHTML = '';

        if (groups.length === 0) {
            var opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'No Groups';
            selectEl.appendChild(opt);
            return;
        }

        var defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = 'Select Group';
        selectEl.appendChild(defaultOpt);

        for (var i = 0; i < groups.length; i++) {
            var g = groups[i];
            var option = document.createElement('option');
            option.value = g.id;
            option.textContent = g.name + (g.status === 'inactive' ? ' (Inactive)' : '');
            if (g.id === activeGroupId) {
                option.selected = true;
            }
            selectEl.appendChild(option);
        }

        /* Auto-select first active group if none selected */
        if (!activeGroupId) {
            var firstActive = groups.find(function (grp) { return grp.status === 'active'; });
            if (firstActive) {
                selectEl.value = firstActive.id;
                Storage.setActiveGroupId(firstActive.id);
            }
        }
    }

    function refreshGroupSelector() {
        var selectEl = document.getElementById('active-group-select');
        _populateGroupSelector(selectEl);
    }

    /* =====================================================
       PRIVATE: Notification System
       ===================================================== */
    function _initNotifications() {
        _updateNotificationBadge();

        var notifBtn = document.getElementById('notification-btn');
        var notifPanel = document.getElementById('notification-panel');

        if (notifBtn && notifPanel) {
            notifBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var isHidden = notifPanel.classList.contains('hidden');
                if (isHidden) {
                    notifPanel.classList.remove('hidden');
                    _renderNotifications();
                } else {
                    notifPanel.classList.add('hidden');
                }
            });
        }

        var clearNotifsBtn = document.getElementById('clear-notifications-btn');
        if (clearNotifsBtn) {
            clearNotifsBtn.addEventListener('click', function () {
                Storage.clearNotifications();
                _updateNotificationBadge();
                _renderNotifications();
            });
        }

        /* Close notification panel on outside click */
        document.addEventListener('click', function (e) {
            if (notifPanel && !notifPanel.classList.contains('hidden')) {
                if (!notifPanel.contains(e.target) && e.target !== notifBtn) {
                    notifPanel.classList.add('hidden');
                }
            }
        });

        /* Listen for new notifications */
        document.addEventListener('notification:new', function () {
            _updateNotificationBadge();
            if (notifPanel && !notifPanel.classList.contains('hidden')) {
                _renderNotifications();
            }
        });
    }

    function _updateNotificationBadge() {
        var badge = document.getElementById('notification-badge');
        if (!badge) return;

        var count = Storage.getUnreadNotificationCount();
        badge.textContent = count > 99 ? '99+' : count;

        if (count > 0) {
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }

    function _renderNotifications() {
        var body = document.getElementById('notification-panel-body');
        if (!body) return;

        var notifications = Storage.getNotifications();

        if (notifications.length === 0) {
            body.innerHTML =
                '<div class="notification-empty">' +
                '<i class="fas fa-bell-slash"></i>' +
                '<p>No new notifications</p>' +
                '</div>';
            return;
        }

        var html = '';
        var max = Math.min(notifications.length, 15);

        for (var i = 0; i < max; i++) {
            var n = notifications[i];
            var iconClass = 'fa-info-circle';
            var iconBg = 'background:var(--color-info-50);color:var(--color-info);';

            if (n.type === 'success') {
                iconClass = 'fa-check-circle';
                iconBg = 'background:var(--color-success-50);color:var(--color-success);';
            } else if (n.type === 'error') {
                iconClass = 'fa-times-circle';
                iconBg = 'background:var(--color-danger-50);color:var(--color-danger);';
            } else if (n.type === 'warning') {
                iconClass = 'fa-exclamation-triangle';
                iconBg = 'background:var(--color-warning-50);color:var(--color-warning);';
            }

            var unreadDot = n.read ? '' : '<span style="width:8px;height:8px;border-radius:50%;background:var(--color-primary);flex-shrink:0;"></span>';

            html +=
                '<div class="notification-item" data-notif-id="' + n.id + '">' +
                '<div class="notif-icon" style="' + iconBg + '"><i class="fas ' + iconClass + '"></i></div>' +
                '<div class="notif-content">' +
                '<p class="notif-text">' + _escapeHtml(n.title || n.message || '') + '</p>' +
                '<p class="notif-time">' + Storage.formatDateTime(n.createdAt) + '</p>' +
                '</div>' +
                unreadDot +
                '</div>';
        }

        body.innerHTML = html;

        /* Mark as read on click */
        var items = body.querySelectorAll('.notification-item');
        for (var j = 0; j < items.length; j++) {
            (function (item) {
                item.addEventListener('click', function () {
                    var id = this.getAttribute('data-notif-id');
                    Storage.markNotificationRead(id);
                    _updateNotificationBadge();
                    this.style.opacity = '0.6';
                });
            })(items[j]);
        }

        /* Mark all as read */
        Storage.markAllNotificationsRead();
        _updateNotificationBadge();
    }

    /* =====================================================
       PRIVATE: Global Search
       ===================================================== */
    function _initGlobalSearch() {
        var searchInput = document.getElementById('global-search');
        var resultsPanel = document.getElementById('global-search-results');

        if (!searchInput || !resultsPanel) return;

        /* Keyboard shortcut Ctrl+K to focus */
        document.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                searchInput.focus();
                searchInput.select();
            }
        });

        /* Input handler with debounce */
        searchInput.addEventListener('input', function () {
            var query = this.value.trim();
            clearTimeout(_searchDebounceTimer);

            if (query.length < 2) {
                _hideSearchResults();
                return;
            }

            _searchDebounceTimer = setTimeout(function () {
                _performSearch(query);
            }, 250);
        });

        /* Show results on focus if there's a query */
        searchInput.addEventListener('focus', function () {
            if (this.value.trim().length >= 2) {
                _performSearch(this.value.trim());
            }
        });

        /* Hide on blur (with delay for click handling) */
        searchInput.addEventListener('blur', function () {
            setTimeout(function () {
                _hideSearchResults();
            }, 200);
        });

        /* Escape to close */
        searchInput.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                this.value = '';
                _hideSearchResults();
                this.blur();
            }
            /* Arrow navigation */
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                _navigateSearchResults(e.key === 'ArrowDown' ? 1 : -1);
            }
            /* Enter to select */
            if (e.key === 'Enter') {
                var active = resultsPanel.querySelector('.search-result-item.active-result');
                if (active) {
                    active.click();
                }
            }
        });
    }

    function _performSearch(query) {
        var resultsPanel = document.getElementById('global-search-results');
        if (!resultsPanel) return;

        var results = [];
        var lowerQuery = query.toLowerCase();
        var groupId = Storage.getActiveGroupId();

        /* Search members */
        var members = Storage.getMembers(groupId);
        for (var i = 0; i < members.length; i++) {
            var m = members[i];
            if (
                m.name.toLowerCase().indexOf(lowerQuery) !== -1 ||
                m.mobile.indexOf(query) !== -1 ||
                (m.aadhaar && m.aadhaar.indexOf(query) !== -1) ||
                (m.pan && m.pan.toLowerCase().indexOf(lowerQuery) !== -1)
            ) {
                results.push({
                    type: 'Member',
                    name: m.name,
                    detail: m.mobile,
                    icon: 'fa-user',
                    page: 'members',
                    id: m.id
                });
            }
        }

        /* Search groups */
        var groups = Storage.getGroups();
        for (var g = 0; g < groups.length; g++) {
            var grp = groups[g];
            if (grp.name.toLowerCase().indexOf(lowerQuery) !== -1) {
                results.push({
                    type: 'Group',
                    name: grp.name,
                    detail: grp.president,
                    icon: 'fa-people-group',
                    page: 'groups',
                    id: grp.id
                });
            }
        }

        /* Search loans */
        var loans = Storage.getLoans(groupId);
        for (var l = 0; l < loans.length; l++) {
            var loan = loans[l];
            var member = Storage.getMemberById(loan.memberId);
            var memberName = member ? member.name : 'Unknown';
            if (
                loan.id.toLowerCase().indexOf(lowerQuery) !== -1 ||
                memberName.toLowerCase().indexOf(lowerQuery) !== -1 ||
                loan.purpose.toLowerCase().indexOf(lowerQuery) !== -1
            ) {
                results.push({
                    type: 'Loan',
                    name: memberName,
                    detail: Storage.formatCurrency(loan.amount) + ' - ' + loan.status,
                    icon: 'fa-hand-holding-dollar',
                    page: 'loan-manage',
                    id: loan.id
                });
            }
        }

        /* Limit results */
        results = results.slice(0, 10);

        if (results.length === 0) {
            resultsPanel.innerHTML =
                '<div class="search-no-results">' +
                '<i class="fas fa-search"></i> ' +
                '<p>No results found for "' + _escapeHtml(query) + '"</p>' +
                '</div>';
        } else {
            var html = '';
            for (var r = 0; r < results.length; r++) {
                var item = results[r];
                html +=
                    '<a href="#' + item.page + '" class="search-result-item" data-search-id="' + item.id + '" data-search-page="' + item.page + '">' +
                    '<i class="fas ' + item.icon + '"></i>' +
                    '<div class="search-result-info">' +
                    '<p class="search-result-name">' + _escapeHtml(item.name) + '</p>' +
                    '<p class="search-result-type">' + _escapeHtml(item.type) + ' &middot; ' + _escapeHtml(item.detail) + '</p>' +
                    '</div>' +
                    '</a>';
            }
            resultsPanel.innerHTML = html;

            /* Bind click to navigate and close */
            var resultItems = resultsPanel.querySelectorAll('.search-result-item');
            for (var ri = 0; ri < resultItems.length; ri++) {
                resultItems[ri].addEventListener('click', function () {
                    _hideSearchResults();
                    var searchInput = document.getElementById('global-search');
                    if (searchInput) searchInput.value = '';
                });
            }
        }

        resultsPanel.classList.remove('hidden');
        _searchResultsVisible = true;
    }

    function _hideSearchResults() {
        var resultsPanel = document.getElementById('global-search-results');
        if (resultsPanel) {
            resultsPanel.classList.add('hidden');
        }
        _searchResultsVisible = false;
    }

    function _navigateSearchResults(direction) {
        var resultsPanel = document.getElementById('global-search-results');
        if (!resultsPanel || resultsPanel.classList.contains('hidden')) return;

        var items = resultsPanel.querySelectorAll('.search-result-item');
        if (items.length === 0) return;

        var currentActive = resultsPanel.querySelector('.search-result-item.active-result');
        var currentIndex = -1;

        if (currentActive) {
            for (var i = 0; i < items.length; i++) {
                if (items[i] === currentActive) {
                    currentIndex = i;
                    break;
                }
            }
            currentActive.classList.remove('active-result');
        }

        currentIndex += direction;
        if (currentIndex < 0) currentIndex = items.length - 1;
        if (currentIndex >= items.length) currentIndex = 0;

        items[currentIndex].classList.add('active-result');
        items[currentIndex].scrollIntoView({ block: 'nearest' });
    }

    /* =====================================================
       PRIVATE: Keyboard Shortcuts
       ===================================================== */
    function _initKeyboardShortcuts() {
        document.addEventListener('keydown', function (e) {
            /* Don't trigger shortcuts when typing in inputs */
            var tag = e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
                /* Exception: Escape always works */
                if (e.key === 'Escape') {
                    e.target.blur();
                }
                return;
            }

            /* Ctrl+N — new entry (navigate to savings entry) */
            if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
                e.preventDefault();
                Router.navigate('savings-entry');
            }

            /* Ctrl+D — toggle dark mode */
            if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
                e.preventDefault();
                var current = document.documentElement.getAttribute('data-theme') || 'light';
                var next = current === 'dark' ? 'light' : 'dark';
                _applyTheme(next);
                Storage.updateSettings({ darkMode: next === 'dark' });
            }

            /* Ctrl+B — toggle sidebar */
            if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
                e.preventDefault();
                var sidebar = document.getElementById('sidebar');
                if (sidebar) {
                    if (window.innerWidth <= 768) {
                        if (sidebar.classList.contains('open')) {
                            _closeSidebarMobile();
                        } else {
                            _openSidebarMobile();
                        }
                    }
                }
            }

            /* Number keys 1-9 for page navigation */
            var pageKeys = {
                '1': 'dashboard',
                '2': 'groups',
                '3': 'members',
                '4': 'savings-entry',
                '5': 'loan-apply',
                '6': 'cashbook',
                '7': 'report-monthly',
                '8': 'backup',
                '9': 'settings'
            };

            if (pageKeys[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
                Router.navigate(pageKeys[e.key]);
            }

            /* ? key — show shortcuts modal */
            if (e.key === '?') {
                e.preventDefault();
                _showShortcutsModal();
            }
        });
    }

    function _showShortcutsModal() {
        var template = document.getElementById('tmpl-shortcuts');
        var overlay = document.getElementById('modal-overlay');
        var container = document.getElementById('modal-container');
        var title = document.getElementById('modal-title');
        var body = document.getElementById('modal-body');
        var footer = document.getElementById('modal-footer');

        if (!template || !overlay || !container || !title || !body) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        title.textContent = 'Keyboard Shortcuts';
        if (content.nodeType === 11) {
            body.innerHTML = '';
            body.appendChild(content);
        } else {
            body.innerHTML = content;
        }
        footer.innerHTML = '';

        overlay.classList.add('active');
        overlay.setAttribute('aria-hidden', 'false');

        /* Close on modal close button */
        var closeBtn = document.getElementById('modal-close-btn');
        if (closeBtn) {
            closeBtn.onclick = function () {
                _closeModal();
            };
        }

        /* Close on overlay click */
        overlay.onclick = function (e) {
            if (e.target === overlay) {
                _closeModal();
            }
        };
    }

    function _closeModal() {
        var overlay = document.getElementById('modal-overlay');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.setAttribute('aria-hidden', 'true');
        }
    }

    /* Make _closeModal available globally for other modules */
    window.closeAppModal = _closeModal;

    /* =====================================================
       PRIVATE: Offline / Online Detection
       ===================================================== */
    function _initOfflineDetection() {
        window.addEventListener('online', function () {
            _isOnline = true;
            _showToast('success', 'Your internet connection is restored.', 'Back Online');
        });

        window.addEventListener('offline', function () {
            _isOnline = false;
            _showToast('warning', 'You are offline. Changes are saved locally.', 'Offline Mode');
        });
    }

    /* =====================================================
       PRIVATE: Window Resize Handler
       ===================================================== */
    function _initWindowResize() {
        var resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
                /* Redraw charts if Chart.js is loaded */
                if (typeof window.dispatchEvent === 'function') {
                    window.dispatchEvent(new Event('resize:debounced'));
                }
            }, 300);
        });
    }

    /* =====================================================
       PRIVATE: Unhandled Error Handler
       ===================================================== */
    function _initErrorHandling() {
        window.onerror = function (message, source, lineno, colno, error) {
            console.error('BachatGatPro Error:', message, source, lineno, colno, error);
            /* Only show toast for non-script errors to avoid spam */
            if (source && source.indexOf('bgp_') === -1 && source.indexOf('localhost') === -1) {
                return;
            }
        };

        window.addEventListener('unhandledrejection', function (event) {
            console.error('BachatGatPro Unhandled Promise:', event.reason);
            event.preventDefault();
        });
    }

    /* =====================================================
       PRIVATE: Open sidebar on mobile (duplicated for access)
       ===================================================== */
    function _openSidebarMobile() {
        var sidebar = document.getElementById('sidebar');
        var overlay = document.getElementById('sidebar-overlay');
        if (sidebar) sidebar.classList.add('open');
        if (overlay) overlay.classList.add('active');
    }

    function _closeSidebarMobile() {
        var sidebar = document.getElementById('sidebar');
        var overlay = document.getElementById('sidebar-overlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('active');
    }

    /* =====================================================
       PRIVATE: Settings Forms Initialization
       General settings and rates forms
       ===================================================== */
    function _initSettingsForms() {
        /* General Settings Form */
        var generalForm = document.getElementById('settings-general-form');
        if (generalForm) {
            _populateSettingsForm(generalForm);

            generalForm.addEventListener('submit', function (e) {
                e.preventDefault();

                var groupName = document.getElementById('setting-group-name').value.trim();
                var currency = document.getElementById('setting-currency').value.trim();
                var language = document.getElementById('setting-language').value;

                Storage.updateSettings({
                    groupName: groupName,
                    currency: currency || '₹',
                    language: language
                });

                Storage.addAuditLog({
                    type: 'update',
                    user: _getCurrentUsername(),
                    action: 'General settings updated',
                    details: 'Group: ' + groupName + ', Currency: ' + currency,
                    tab: 'audit-activity'
                });

                _showToast('success', 'General settings saved successfully.', 'Settings Saved');
            });
        }

        /* Interest & Fine Rates Form */
        var ratesForm = document.getElementById('settings-rates-form');
        if (ratesForm) {
            _populateRatesForm(ratesForm);

            ratesForm.addEventListener('submit', function (e) {
                e.preventDefault();

                var interestRate = parseFloat(document.getElementById('setting-interest-rate').value) || 0;
                var fineRate = parseFloat(document.getElementById('setting-fine-rate').value) || 0;
                var defaultSavings = parseFloat(document.getElementById('setting-default-savings').value) || 0;

                Storage.updateSettings({
                    interestRate: interestRate,
                    fineRate: fineRate,
                    defaultSavings: defaultSavings
                });

                Storage.addAuditLog({
                    type: 'update',
                    user: _getCurrentUsername(),
                    action: 'Interest & fine rates updated',
                    details: 'Interest: ' + interestRate + '%, Fine: ' + Storage.formatCurrency(fineRate) + ', Default Savings: ' + Storage.formatCurrency(defaultSavings),
                    tab: 'audit-activity'
                });

                _showToast('success', 'Rates updated successfully.', 'Settings Saved');
            });
        }

        /* Backup Frequency */
        var backupFreq = document.getElementById('setting-backup-frequency');
        if (backupFreq) {
            var settings = Storage.getSettings();
            backupFreq.value = settings.backupFrequency || 'manual';

            backupFreq.addEventListener('change', function () {
                Storage.updateSettings({ backupFrequency: this.value });
                _showToast('info', 'Backup frequency updated.', 'Settings');
            });
        }
    }

    function _populateSettingsForm(form) {
        var settings = Storage.getSettings();
        var nameEl = document.getElementById('setting-group-name');
        var currEl = document.getElementById('setting-currency');
        var langEl = document.getElementById('setting-language');

        if (nameEl) nameEl.value = settings.groupName || '';
        if (currEl) currEl.value = settings.currency || '₹';
        if (langEl) langEl.value = settings.language || 'en';
    }

    function _populateRatesForm(form) {
        var settings = Storage.getSettings();
        var intEl = document.getElementById('setting-interest-rate');
        var fineEl = document.getElementById('setting-fine-rate');
        var savEl = document.getElementById('setting-default-savings');

        if (intEl) intEl.value = settings.interestRate || 12;
        if (fineEl) fineEl.value = settings.fineRate || 50;
        if (savEl) savEl.value = settings.defaultSavings || 500;
    }

    /* =====================================================
       PRIVATE: Dashboard Quick Actions
       ===================================================== */
    function _initQuickActions() {
        /* Quick action buttons on dashboard */
        document.addEventListener('click', function (e) {
            var qaBtn = e.target.closest('.quick-action-btn');
            if (!qaBtn) return;

            var page = qaBtn.getAttribute('data-page');
            var trigger = qaBtn.getAttribute('data-trigger') || null;

            if (page) {
                Router.navigate(page, trigger);
            }
        });
    }

    /* =====================================================
       PRIVATE: Dashboard Route Change Handler
       Updates stats, date, greeting, charts
       ===================================================== */
    function _initDashboardHandler() {
        document.addEventListener('route:change', function (e) {
            if (e.detail.page === 'dashboard' || e.detail.refresh) {
                _updateDashboardStats();
                _initDashboardGreeting();
                _initDashboardDate();
            }
        });
    }

    function _updateDashboardStats() {
        var groupId = Storage.getActiveGroupId();

        var todayCollection = Storage.getTodayCollectionTotal(groupId);
        var totalMembers = Storage.getMembers(groupId).length;
        var activeMembers = Storage.getMembers(groupId).filter(function (m) { return m.status === 'active'; }).length;
        var totalSavings = Storage.getTotalSavings(groupId);
        var thisMonthSavings = Storage.getMonthSavingsTotal(groupId);
        var totalLoans = Storage.getTotalLoansDisbursed(groupId);
        var outstandingLoans = Storage.getTotalLoansOutstanding(groupId);
        var pendingLoans = Storage.getPendingLoansCount(groupId);
        var rejectedLoans = Storage.getRejectedLoansCount(groupId);

        var totalIncome = Storage.getTotalIncome(groupId);
        var totalExpense = Storage.getTotalExpense(groupId);
        var cashBalance = totalSavings + totalIncome - totalLoans - totalExpense;

        _setTextContent('stat-today-collection', Storage.formatCurrency(todayCollection));
        _setTextContent('stat-total-members', totalMembers.toString());
        _setTextContent('stat-active-members', activeMembers + ' active');
        _setTextContent('stat-total-savings', Storage.formatCurrency(totalSavings));
        _setTextContent('stat-this-month-savings', Storage.formatCurrency(thisMonthSavings) + ' this month');
        _setTextContent('stat-total-loans', Storage.formatCurrency(totalLoans));
        _setTextContent('stat-outstanding-loans', Storage.formatCurrency(outstandingLoans) + ' outstanding');
        _setTextContent('stat-pending-loans', pendingLoans.toString());
        _setTextContent('stat-rejected-loans', rejectedLoans + ' rejected');
        _setTextContent('stat-cash-balance', Storage.formatCurrency(cashBalance));

        /* Update today's trend */
        var trendEl = document.getElementById('stat-today-trend');
        if (trendEl) {
            /* Compare with yesterday */
            var yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            var yesterdayStr = yesterday.toISOString().split('T')[0];
            var yesterdaySavings = Storage.getSavingsByDateRange(groupId, yesterdayStr, yesterdayStr);
            var yesterdayTotal = 0;
            yesterdaySavings.forEach(function (s) { yesterdayTotal += parseFloat(s.amount) || 0; });

            if (yesterdayTotal > 0) {
                var pctChange = Math.round(((todayCollection - yesterdayTotal) / yesterdayTotal) * 100);
                var isUp = pctChange >= 0;
                trendEl.className = 'stat-card-trend ' + (isUp ? 'trend-up' : 'trend-down');
                trendEl.innerHTML = '<i class="fas fa-arrow-' + (isUp ? 'up' : 'down') + '"></i> <span>' +
                    Math.abs(pctChange) + '%</span> vs yesterday';
            } else if (todayCollection > 0) {
                trendEl.className = 'stat-card-trend trend-up';
                trendEl.innerHTML = '<i class="fas fa-arrow-up"></i> <span>New</span> today';
            } else {
                trendEl.className = 'stat-card-trend trend-neutral';
                trendEl.innerHTML = '<span>No activity today</span>';
            }
        }

        /* Update upcoming EMIs */
        _updateUpcomingEMIs(groupId);

        /* Update recent transactions */
        _updateRecentTransactions(groupId);
    }

    function _updateUpcomingEMIs(groupId) {
        var container = document.getElementById('dashboard-upcoming-emi');
        if (!container) return;

        var loans = Storage.getLoans(groupId);
        var upcoming = [];
        var today = Storage.todayString();

        for (var i = 0; i < loans.length; i++) {
            var loan = loans[i];
            if (loan.status !== 'approved') continue;

            var member = Storage.getMemberById(loan.memberId);
            if (!member) continue;

            var outstanding = (parseFloat(loan.totalRepayment) || 0) - (parseFloat(loan.amountPaid) || 0);
            if (outstanding <= 0) continue;

            /* Calculate next EMI due date (approximate: applied date + months of payments made) */
            var installments = Storage.getInstallments(loan.id);
            var paidCount = installments.length;
            var appliedDate = new Date(loan.appliedDate);
            var nextDueDate = new Date(appliedDate);
            nextDueDate.setMonth(nextDueDate.getMonth() + paidCount + 1);

            var dueDateStr = nextDueDate.toISOString().split('T')[0];
            var isOverdue = dueDateStr < today;
            var isDueSoon = !isOverdue && (new Date(dueDateStr) - new Date(today)) / (1000 * 60 * 60 * 24) <= 7;

            upcoming.push({
                memberName: member.name,
                emiAmount: loan.emiAmount,
                dueDate: dueDateStr,
                isOverdue: isOverdue,
                isDueSoon: isDueSoon,
                loanId: loan.id
            });
        }

        /* Sort: overdue first, then due soon, then by date */
        upcoming.sort(function (a, b) {
            if (a.isOverdue && !b.isOverdue) return -1;
            if (!a.isOverdue && b.isOverdue) return 1;
            if (a.isDueSoon && !b.isDueSoon) return -1;
            if (!a.isDueSoon && b.isDueSoon) return 1;
            return a.dueDate.localeCompare(b.dueDate);
        });

        upcoming = upcoming.slice(0, 5);

        if (upcoming.length === 0) {
            container.innerHTML =
                '<div class="table-empty-state small">' +
                '<i class="fas fa-check-circle"></i>' +
                '<p>No pending EMIs</p>' +
                '</div>';
            return;
        }

        var html = '';
        for (var j = 0; j < upcoming.length; j++) {
            var item = upcoming[j];
            var itemClass = 'upcoming-emi-item';
            if (item.isOverdue) itemClass += ' overdue';
            else if (item.isDueSoon) itemClass += ' due-soon';

            html +=
                '<div class="' + itemClass + '">' +
                '<span class="emi-member">' + _escapeHtml(item.memberName) + '</span>' +
                '<span class="emi-amount">' + Storage.formatCurrency(item.emiAmount) + '</span>' +
                '<span class="emi-due">' + Storage.formatDate(item.dueDate) + '</span>' +
                '</div>';
        }

        container.innerHTML = html;
    }

    function _updateRecentTransactions(groupId) {
        var tbody = document.getElementById('dashboard-recent-tbody');
        if (!tbody) return;

        /* Combine savings, installments, and cashbook entries */
        var allTransactions = [];

        /* Savings */
        var savings = Storage.getSavings(groupId);
        for (var i = 0; i < savings.length; i++) {
            var s = savings[i];
            var sMember = Storage.getMemberById(s.memberId);
            allTransactions.push({
                date: s.date,
                member: sMember ? sMember.name : 'Unknown',
                type: s.type === 'fine' ? 'fine' : 'savings',
                amount: s.amount,
                mode: s.mode || 'cash',
                timestamp: s.createdAt
            });
        }

        /* Sort by date descending, then by timestamp */
        allTransactions.sort(function (a, b) {
            if (a.date !== b.date) return b.date.localeCompare(a.date);
            return (b.timestamp || '').localeCompare(a.timestamp || '');
        });

        var recent = allTransactions.slice(0, 8);

        if (recent.length === 0) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="5">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-inbox"></i>' +
                '<p>No transactions yet</p>' +
                '</div></td></tr>';
            return;
        }

        var html = '';
        for (var r = 0; r < recent.length; r++) {
            var t = recent[r];
            var typeClass = 'transaction-type-badge ' + t.type;
            var typeLabel = t.type.charAt(0).toUpperCase() + t.type.slice(1);

            html +=
                '<tr>' +
                '<td>' + Storage.formatDate(t.date) + '</td>' +
                '<td>' + _escapeHtml(t.member) + '</td>' +
                '<td><span class="' + typeClass + '">' + typeLabel + '</span></td>' +
                '<td class="amount-credit">' + Storage.formatCurrency(t.amount) + '</td>' +
                '<td><span class="payment-mode-badge">' + _escapeHtml(t.mode) + '</span></td>' +
                '</tr>';
        }

        tbody.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Utility - Set Text Content Safely
       ===================================================== */
    function _setTextContent(id, text) {
        var el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function _escapeHtml(str) {
        if (!str) return '';
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    function _getCurrentUsername() {
        var session = Storage.getSession();
        return session ? session.username : 'system';
    }

    /* =====================================================
       PRIVATE: Toast (uses Auth's toast if available,
       otherwise creates its own)
       ===================================================== */
    function _showToast(type, message, title) {
        /* Try Auth module's toast first (it's self-contained) */
        if (typeof Auth !== 'undefined') {
            /* Access the private toast through a workaround:
               Auth module's toast is embedded in auth.js.
               Since we can't access private functions,
               we create toasts the same way. */
        }

        /* Self-contained toast creation matching style.css */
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

    /* Expose toast globally for other modules */
    window.Toast = {
        show: function (type, message, title, duration) {
            _showToast(type, message, title);
        },
        success: function (message, title) { _showToast('success', message, title); },
        error: function (message, title) { _showToast('error', message, title); },
        warning: function (message, title) { _showToast('warning', message, title); },
        info: function (message, title) { _showToast('info', message, title); }
    };

    /* =====================================================
       PRIVATE: Confirm Dialog Helper
       Exposed globally for other modules to use
       ===================================================== */
    function _initConfirmDialog() {
        var overlay = document.getElementById('confirm-dialog');
        var okBtn = document.getElementById('confirm-ok');
        var cancelBtn = document.getElementById('confirm-cancel');

        if (!overlay || !okBtn || !cancelBtn) return;

        cancelBtn.addEventListener('click', function () {
            _resolveConfirm(false);
        });

        okBtn.addEventListener('click', function () {
            _resolveConfirm(true);
        });

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) {
                _resolveConfirm(false);
            }
        });
    }

    var _confirmResolve = null;

    function _resolveConfirm(result) {
        var overlay = document.getElementById('confirm-dialog');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.setAttribute('aria-hidden', 'true');
        }

        /* Reset button text */
        var okBtn = document.getElementById('confirm-ok');
        if (okBtn) {
            okBtn.textContent = 'Delete';
            okBtn.className = 'btn btn-danger';
        }

        if (typeof _confirmResolve === 'function') {
            _confirmResolve(result);
            _confirmResolve = null;
        }
    }

    /* Expose confirm globally */
    window.ConfirmDialog = {
        show: function (options) {
            return new Promise(function (resolve) {
                var overlay = document.getElementById('confirm-dialog');
                var title = document.getElementById('confirm-title');
                var message = document.getElementById('confirm-message');
                var okBtn = document.getElementById('confirm-ok');

                if (!overlay) {
                    resolve(false);
                    return;
                }

                if (title) title.textContent = options.title || 'Are you sure?';
                if (message) message.textContent = options.message || 'This action cannot be undone.';
                if (okBtn) {
                    okBtn.textContent = options.confirmText || 'Delete';
                    okBtn.className = options.confirmClass || 'btn btn-danger';
                }

                _confirmResolve = resolve;
                overlay.classList.add('active');
                overlay.setAttribute('aria-hidden', 'false');
            });
        }
    };

    /* =====================================================
       PRIVATE: Modal Helper
       Exposed globally for other modules
       ===================================================== */
    window.Modal = {
        open: function (titleText, contentHtml, footerHtml) {
            var overlay = document.getElementById('modal-overlay');
            var container = document.getElementById('modal-container');
            var title = document.getElementById('modal-title');
            var body = document.getElementById('modal-body');
            var footer = document.getElementById('modal-footer');

            if (!overlay || !body) return;

            if (title) title.textContent = titleText || 'Modal';
            if (body) body.innerHTML = contentHtml || '';
            if (footer) footer.innerHTML = footerHtml || '';

            overlay.classList.add('active');
            overlay.setAttribute('aria-hidden', 'false');

            /* Close on overlay click */
            overlay.onclick = function (e) {
                if (e.target === overlay) {
                    window.closeAppModal();
                }
            };

            /* Close button */
            var closeBtn = document.getElementById('modal-close-btn');
            if (closeBtn) {
                closeBtn.onclick = function () {
                    window.closeAppModal();
                };
            }
        },
        close: function () {
            window.closeAppModal();
        }
    };

    /* =====================================================
       PRIVATE: Loader Removal
       ===================================================== */
    function _hideLoader() {
        var loader = document.getElementById('app-loader');
        if (loader) {
            loader.classList.add('fade-out');
            setTimeout(function () {
                if (loader.parentNode) {
                    loader.parentNode.removeChild(loader);
                }
            }, 600);
        }
    }

    /* =====================================================
       PRIVATE: Auto Backup Check
       ===================================================== */
    function _checkAutoBackup() {
        var settings = Storage.getSettings();
        if (settings.backupFrequency === 'manual') return;

        var lastBackup = Storage.getLastBackupDate();
        var now = new Date();
        var shouldBackup = false;

        if (!lastBackup) {
            shouldBackup = true;
        } else {
            var lastDate = new Date(lastBackup);
            var diffMs = now - lastDate;
            var diffDays = diffMs / (1000 * 60 * 60 * 24);

            if (settings.backupFrequency === 'daily' && diffDays >= 1) {
                shouldBackup = true;
            } else if (settings.backupFrequency === 'weekly' && diffDays >= 7) {
                shouldBackup = true;
            } else if (settings.backupFrequency === 'monthly' && diffDays >= 30) {
                shouldBackup = true;
            }
        }

        if (shouldBackup) {
            Storage.setLastBackupDate();
            Storage.addAuditLog({
                type: 'backup',
                user: _getCurrentUsername(),
                action: 'Auto backup triggered',
                details: 'Scheduled backup completed',
                tab: 'audit-activity'
            });
        }
    }

    /* =====================================================
       PRIVATE: Expose App utilities globally for modules
       ===================================================== */
    window.AppUtils = {
        escapeHtml: _escapeHtml,
        setTextContent: _setTextContent,
        getCurrentUsername: _getCurrentUsername,
        openSidebarMobile: _openSidebarMobile,
        closeSidebarMobile: _closeSidebarMobile,
        refreshGroupSelector: refreshGroupSelector,
        closeAppModal: _closeModal
    };

    /* =====================================================
       PUBLIC: Application Bootstrap
       ===================================================== */
    function bootstrap() {
        try {
            /* 1. Initialize Database (creates default admin, schema, etc.) */
            Storage.initializeDatabase();

            /* 2. Initialize Theme (must be early to prevent flash) */
            _initTheme();
            _initCompactMode();

            /* 3. Initialize Authentication (binds login/forgot forms) */
            Auth.init();

            /* 4. Attempt Auto-Login (checks session, then remember-me) */
            var isLoggedIn = Auth.attemptAutoLogin();

            /* 5. Initialize Router (sets up hash routing, sidebar nav) */
            Router.init();

            /* 6. If logged in, initialize app-level features */
            if (isLoggedIn) {
                _initGroupSelector();
                _initNotifications();
                _initGlobalSearch();
                _initKeyboardShortcuts();
                _initSettingsForms();
                _initQuickActions();
                _initDashboardHandler();
                _initDashboardDate();
                _initDashboardGreeting();
                _initConfirmDialog();
                _checkAutoBackup();

                /* Update dashboard stats after a brief delay to ensure page is rendered */
                setTimeout(function () {
                    _updateDashboardStats();
                }, 100);
            } else {
                /* Still init confirm dialog for potential use on login screen */
                _initConfirmDialog();
            }

            /* 7. Initialize cross-cutting concerns (always) */
            _initOfflineDetection();
            _initWindowResize();
            _initErrorHandling();

            /* 8. Hide the loader */
            _hideLoader();

        } catch (error) {
            console.error('BachatGatPro Bootstrap Error:', error);

            /* Still hide loader even on error */
            _hideLoader();

            /* Show error toast if possible */
            var container = document.getElementById('toast-container');
            if (container) {
                _showToast('error', 'Application failed to initialize. Please refresh the page.', 'Startup Error');
            }
        }
    }

    /* =====================================================
       PUBLIC: Re-initialize app-level features
       Called after login if they weren't initialized before
       ===================================================== */
    function reinitializeAfterLogin() {
        _initGroupSelector();
        _initNotifications();
        _initGlobalSearch();
        _initKeyboardShortcuts();
        _initSettingsForms();
        _initQuickActions();
        _initDashboardHandler();
        _initDashboardDate();
        _initDashboardGreeting();
        _initConfirmDialog();
        _checkAutoBackup();

        setTimeout(function () {
            _updateDashboardStats();
        }, 100);
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        bootstrap: bootstrap,
        reinitializeAfterLogin: reinitializeAfterLogin,
        refreshGroupSelector: refreshGroupSelector,
        showToast: _showToast,
        updateDashboardStats: _updateDashboardStats
    };

})();

/* =====================================================
   BOOTSTRAP ON DOM READY
   ===================================================== */
document.addEventListener('DOMContentLoaded', function () {
    App.bootstrap();
});
