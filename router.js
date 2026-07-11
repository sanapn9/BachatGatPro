
/* =====================================================
   BachatGatPro - Router Module
   router.js - Hash-based routing, page switching,
   sidebar navigation, auth guard, browser history
   Depends on: storage.js (Storage), auth.js (Auth)
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

   // He logic check kara kiva add kara:
function checkAuthAndNavigate(targetPage) {
    var isLoggedIn = Storage.getItem('bg_user_logged_in') === 'true'; // kiva tumchi auth check method

    if (!isLoggedIn && targetPage !== 'login') {
        // User login nahiye, mhanun login var forced redirect kara
        Router.navigate('login');
    } else if (isLoggedIn && targetPage === 'login') {
        // User adhi pasun login asel tar direct dashboard var pathva
        Router.navigate('dashboard');
    }
}

const Router = (function () {
    'use strict';

    /* =====================================================
       PAGE CONFIGURATION
       ===================================================== */

    /* Display titles for breadcrumbs */
    var PAGE_TITLES = {
        'dashboard': 'Dashboard',
        'groups': 'Groups',
        'members': 'Members',
        'savings-entry': 'Savings Entry',
        'savings-ledger': 'Member Ledger',
        'savings-bulk': 'Bulk Entry',
        'loan-apply': 'Apply Loan',
        'loan-manage': 'Manage Loans',
        'loan-emi': 'EMI Calculator',
        'loan-history': 'Loan History',
        'cashbook': 'Cashbook',
        'income-categories': 'Categories',
        'report-member': 'Member Report',
        'report-savings': 'Savings Report',
        'report-loan': 'Loan Report',
        'report-fine': 'Fine Report',
        'report-cashbook': 'Cashbook Report',
        'report-monthly': 'Monthly Report',
        'report-yearly': 'Yearly Report',
        'report-custom': 'Custom Date Report',
        'backup': 'Backup & Restore',
        'audit-log': 'Audit Log',
        'settings': 'Settings'
    };

    /* Parent section labels for breadcrumb hierarchy */
    var PAGE_PARENTS = {
        'savings-entry': 'Savings',
        'savings-ledger': 'Savings',
        'savings-bulk': 'Savings',
        'loan-apply': 'Loans',
        'loan-manage': 'Loans',
        'loan-emi': 'Loans',
        'loan-history': 'Loans',
        'cashbook': 'Income / Expense',
        'income-categories': 'Income / Expense',
        'report-member': 'Reports',
        'report-savings': 'Reports',
        'report-loan': 'Reports',
        'report-fine': 'Reports',
        'report-cashbook': 'Reports',
        'report-monthly': 'Reports',
        'report-yearly': 'Reports',
        'report-custom': 'Reports',
        'backup': 'Tools',
        'audit-log': 'Tools'
    };

    /* Parent-only hashes that have no page section — redirect to first child */
    var PARENT_REDIRECTS = {
        'savings': 'savings-entry',
        'loans': 'loan-apply',
        'income-expense': 'cashbook',
        'reports': 'report-monthly',
        'tools': 'backup'
    };

    /* All valid page names that have corresponding page sections */
    var VALID_PAGES = [
        'dashboard', 'groups', 'members',
        'savings-entry', 'savings-ledger', 'savings-bulk',
        'loan-apply', 'loan-manage', 'loan-emi', 'loan-history',
        'cashbook', 'income-categories',
        'report-member', 'report-savings', 'report-loan',
        'report-fine', 'report-cashbook', 'report-monthly',
        'report-yearly', 'report-custom',
        'backup', 'audit-log', 'settings'
    ];

    /* =====================================================
       PRIVATE STATE
       ===================================================== */
    var _currentPage = '';
    var _isNavigating = false;

    /* =====================================================
       PRIVATE: Extract page name from URL hash
       ===================================================== */
    function _getHashPage() {
        var hash = window.location.hash.replace('#', '').trim();
        return hash || '';
    }

    /* =====================================================
       PRIVATE: Auth Guard — block unauthenticated access
       ===================================================== */
    function _isAuthenticated() {
        return typeof Auth !== 'undefined' && Auth.checkAuth();
    }

    function _requireAuth() {
        if (!_isAuthenticated()) {
            _redirectToLogin();
            return false;
        }
        return true;
    }

    function _redirectToLogin() {
        /* Store intended destination for post-login redirect */
        var intended = _getHashPage();
        if (intended && VALID_PAGES.indexOf(intended) !== -1) {
            try {
                sessionStorage.setItem('bgp_intended_route', intended);
            } catch (e) {
                /* sessionStorage may be unavailable */
            }
        }
        window.location.hash = '';
        /* Auth module handles showing login screen */
    }

    /* =====================================================
       PUBLIC: Navigate to a page
       ===================================================== */
    function navigate(pageName, trigger) {
        if (_isNavigating) return;
        if (!pageName || typeof pageName !== 'string') return;

        pageName = pageName.trim().toLowerCase();

        /* Handle parent-only redirects */
        if (PARENT_REDIRECTS[pageName]) {
            window.location.hash = '#' + PARENT_REDIRECTS[pageName];
            return;
        }

        /* Validate page exists */
        if (VALID_PAGES.indexOf(pageName) === -1) {
            window.location.hash = '#dashboard';
            return;
        }

        /* Auth guard */
        if (!_requireAuth()) return;

        /* Update hash without triggering hashchange if already correct */
        if (_getHashPage() !== pageName) {
            _isNavigating = true;
            window.location.hash = '#' + pageName;
            /* _handleHashChange will fire and reset _isNavigating */
            return;
        }

        /* Hash is already correct, just switch */
        _switchToPage(pageName, trigger);
    }

    /* =====================================================
       PRIVATE: Switch to the given page
       ===================================================== */
    function _switchToPage(pageName, trigger) {
        var previousPage = _currentPage;
        _currentPage = pageName;

        /* Hide all page sections */
        _hideAllPages();

        /* Show target page section */
        var pageEl = document.getElementById('page-' + pageName);
        if (pageEl) {
            pageEl.classList.add('active');

            /* Re-trigger entrance animation */
            pageEl.style.animation = 'none';
            /* Force reflow */
            void pageEl.offsetHeight;
            pageEl.style.animation = '';
        }

        /* Update sidebar active states */
        _updateActiveState(pageName);

        /* Update breadcrumb */
        _updateBreadcrumb(pageName);

        /* Close sidebar on mobile */
        _closeSidebarMobile();

        /* Close FAB menu if open */
        _closeFabMenu();

        /* Dispatch route change event for other modules to hook into */
        document.dispatchEvent(new CustomEvent('route:change', {
            detail: {
                page: pageName,
                previousPage: previousPage
            }
        }));

        /* Dispatch trigger event if a data-trigger was provided */
        if (trigger) {
            setTimeout(function () {
                document.dispatchEvent(new CustomEvent('route:trigger', {
                    detail: { trigger: trigger, page: pageName }
                }));
            }, 350);
        }

        _isNavigating = false;
    }

    /* =====================================================
       PRIVATE: Hide all page sections
       ===================================================== */
    function _hideAllPages() {
        var sections = document.querySelectorAll('.page-section');
        for (var i = 0; i < sections.length; i++) {
            sections[i].classList.remove('active');
        }
    }

    /* =====================================================
       PRIVATE: Hash Change Handler
       ===================================================== */
    function _handleHashChange() {
        var pageName = _getHashPage();

        /* Empty hash — show login if not authenticated, else dashboard */
        if (!pageName) {
            if (_isAuthenticated()) {
                _isNavigating = false;
                navigate('dashboard');
            }
            return;
        }

        /* Parent-only redirect */
        if (PARENT_REDIRECTS[pageName]) {
            _isNavigating = false;
            window.location.hash = '#' + PARENT_REDIRECTS[pageName];
            return;
        }

        /* Invalid page — redirect to dashboard */
        if (VALID_PAGES.indexOf(pageName) === -1) {
            _isNavigating = false;
            window.location.hash = '#dashboard';
            return;
        }

        /* Auth guard */
        if (!_isAuthenticated()) {
            _isNavigating = false;
            _redirectToLogin();
            return;
        }

        /* Switch to the page */
        _switchToPage(pageName);
    }

    /* =====================================================
       PRIVATE: Update Sidebar Active States
       ===================================================== */
    function _updateActiveState(pageName) {
        /* Clear all active states */
        var allLinks = document.querySelectorAll('.nav-link.active, .nav-sublink.active');
        for (var i = 0; i < allLinks.length; i++) {
            allLinks[i].classList.remove('active');
        }

        /* Close all submenus first */
        var allSubmenuParents = document.querySelectorAll('.nav-item.has-submenu.open');
        for (var j = 0; j < allSubmenuParents.length; j++) {
            allSubmenuParents[j].classList.remove('open');
        }

        /* Try to find and activate the matching sublink first */
        var sublinks = document.querySelectorAll('.nav-sublink');
        var matchedSublink = null;
        var matchedParentItem = null;

        for (var k = 0; k < sublinks.length; k++) {
            if (sublinks[k].getAttribute('data-page') === pageName) {
                matchedSublink = sublinks[k];
                matchedParentItem = sublinks[k].closest('.nav-item.has-submenu');
                break;
            }
        }

        if (matchedSublink) {
            matchedSublink.classList.add('active');

            /* Open the parent submenu */
            if (matchedParentItem) {
                matchedParentItem.classList.add('open');
            }
        } else {
            /* Try to find a direct nav-link match */
            var navLinks = document.querySelectorAll('.nav-link[data-page]');
            for (var m = 0; m < navLinks.length; m++) {
                if (navLinks[m].getAttribute('data-page') === pageName) {
                    navLinks[m].classList.add('active');
                    break;
                }
            }
        }
    }

    /* =====================================================
       PRIVATE: Update Breadcrumb
       ===================================================== */
    function _updateBreadcrumb(pageName) {
        var breadcrumbEl = document.getElementById('topnav-breadcrumb');
        if (!breadcrumbEl) return;

        var title = PAGE_TITLES[pageName] || pageName;
        var parentLabel = PAGE_PARENTS[pageName] || null;

        var html = '';

        if (parentLabel) {
            html += '<span class="breadcrumb-item" style="color:var(--text-tertiary);font-weight:var(--font-weight-normal);">' +
                _escapeHtml(parentLabel) +
                ' <i class="fas fa-chevron-right" style="font-size:10px;margin:0 6px;opacity:0.5;"></i> ' +
                '</span>';
        }

        html += '<span class="breadcrumb-item">' + _escapeHtml(title) + '</span>';

        breadcrumbEl.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: HTML Escape Utility
       ===================================================== */
    function _escapeHtml(str) {
        if (!str) return '';
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    /* =====================================================
       PRIVATE: Toggle Submenu
       ===================================================== */
    function _toggleSubmenu(navItem) {
        if (!navItem) return;

        var isOpen = navItem.classList.contains('open');

        /* Close all other submenus */
        var allParents = document.querySelectorAll('.nav-item.has-submenu.open');
        for (var i = 0; i < allParents.length; i++) {
            if (allParents[i] !== navItem) {
                allParents[i].classList.remove('open');
            }
        }

        /* Toggle this one */
        if (isOpen) {
            navItem.classList.remove('open');
        } else {
            navItem.classList.add('open');
        }
    }

    /* =====================================================
       PRIVATE: Close Sidebar on Mobile
       ===================================================== */
    function _closeSidebarMobile() {
        var sidebar = document.getElementById('sidebar');
        var overlay = document.getElementById('sidebar-overlay');

        if (sidebar && sidebar.classList.contains('open')) {
            sidebar.classList.remove('open');
        }
        if (overlay && overlay.classList.contains('active')) {
            overlay.classList.remove('active');
        }
    }

    /* =====================================================
       PRIVATE: Open Sidebar on Mobile
       ===================================================== */
    function _openSidebarMobile() {
        var sidebar = document.getElementById('sidebar');
        var overlay = document.getElementById('sidebar-overlay');

        if (sidebar) {
            sidebar.classList.add('open');
        }
        if (overlay) {
            overlay.classList.add('active');
        }
    }

    /* =====================================================
       PRIVATE: Close FAB Menu
       ===================================================== */
    function _closeFabMenu() {
        var fab = document.getElementById('fab-btn');
        var fabMenu = document.getElementById('fab-menu');

        if (fab) fab.classList.remove('open');
        if (fabMenu) fabMenu.classList.add('hidden');
    }

    /* =====================================================
       PRIVATE: Handle Submenu Toggle Click
       Registered FIRST so it can stopPropagation,
       preventing the navigation handler from firing
       ===================================================== */
    function _handleSubmenuToggle(e) {
        var toggleEl = e.target.closest('[data-toggle="submenu"]');
        if (!toggleEl) return;

        e.preventDefault();
        e.stopPropagation();

        var navItem = toggleEl.closest('.nav-item.has-submenu');
        if (navItem) {
            _toggleSubmenu(navItem);
        }
    }

    /* =====================================================
       PRIVATE: Handle Navigation Click (delegated)
       Catches clicks on any element with data-page
       that does NOT have data-toggle="submenu"
       ===================================================== */
    function _handleNavigationClick(e) {
        var target = e.target.closest('[data-page]');
        if (!target) return;

        /* Skip if this element has data-toggle (handled by other handler) */
        if (target.hasAttribute('data-toggle')) return;

        /* Skip if ancestor has data-toggle and is the direct nav-link */
        var parentToggle = target.closest('.nav-link[data-toggle="submenu"]');
        if (parentToggle && parentToggle === target) return;

        e.preventDefault();

        var pageName = target.getAttribute('data-page');
        var trigger = target.getAttribute('data-trigger') || null;

        navigate(pageName, trigger);
    }

    /* =====================================================
       PRIVATE: Bind All Event Listeners
       ===================================================== */
    function _bindEvents() {
        /* 1. Submenu toggle handler — registered FIRST */
        document.addEventListener('click', _handleSubmenuToggle, true);

        /* 2. Navigation click handler — catches data-page clicks */
        document.addEventListener('click', _handleNavigationClick);

        /* 3. Hash change for browser back/forward */
        window.addEventListener('hashchange', _handleHashChange);

        /* 4. Hamburger button — open sidebar on mobile */
        var hamburgerBtn = document.getElementById('hamburger-btn');
        if (hamburgerBtn) {
            hamburgerBtn.addEventListener('click', function () {
                var sidebar = document.getElementById('sidebar');
                if (sidebar && sidebar.classList.contains('open')) {
                    _closeSidebarMobile();
                } else {
                    _openSidebarMobile();
                }
            });
        }

        /* 5. Sidebar close button */
        var sidebarCloseBtn = document.getElementById('sidebar-close-btn');
        if (sidebarCloseBtn) {
            sidebarCloseBtn.addEventListener('click', function () {
                _closeSidebarMobile();
            });
        }

        /* 6. Sidebar overlay click to close */
        var sidebarOverlay = document.getElementById('sidebar-overlay');
        if (sidebarOverlay) {
            sidebarOverlay.addEventListener('click', function () {
                _closeSidebarMobile();
            });
        }

        /* 7. FAB button toggle */
        var fabBtn = document.getElementById('fab-btn');
        if (fabBtn) {
            fabBtn.addEventListener('click', function () {
                var fabMenu = document.getElementById('fab-menu');
                if (!fabMenu) return;

                var isOpen = fabBtn.classList.contains('open');
                if (isOpen) {
                    fabBtn.classList.remove('open');
                    fabMenu.classList.add('hidden');
                } else {
                    fabBtn.classList.add('open');
                    fabMenu.classList.remove('hidden');
                }
            });
        }

        /* 8. Close FAB when clicking outside */
        document.addEventListener('click', function (e) {
            var fabBtn = document.getElementById('fab-btn');
            var fabMenu = document.getElementById('fab-menu');
            if (!fabBtn || !fabMenu) return;

            if (fabBtn.classList.contains('open')) {
                if (!fabBtn.contains(e.target) && !fabMenu.contains(e.target)) {
                    fabBtn.classList.remove('open');
                    fabMenu.classList.add('hidden');
                }
            }
        });

        /* 9. Escape key — close sidebar, modals, FAB */
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                _closeSidebarMobile();
                _closeFabMenu();

                /* Close notification panel if open */
                var notifPanel = document.getElementById('notification-panel');
                if (notifPanel && !notifPanel.classList.contains('hidden')) {
                    notifPanel.classList.add('hidden');
                }

                /* Close profile dropdown */
                var dropdown = document.getElementById('profile-dropdown');
                if (dropdown && dropdown.classList.contains('open')) {
                    dropdown.classList.remove('open');
                }
            }
        });

        /* 10. Close sidebar on window resize past mobile breakpoint */
        var resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
                if (window.innerWidth > 768) {
                    _closeSidebarMobile();
                }
            }, 150);
        });
    }

    /* =====================================================
       PRIVATE: Handle Post-Login Redirect
       If the user was redirected to login with an intended
       route, navigate there after authentication
       ===================================================== */
    function _checkIntendedRoute() {
        try {
            var intended = sessionStorage.getItem('bgp_intended_route');
            if (intended && VALID_PAGES.indexOf(intended) !== -1) {
                sessionStorage.removeItem('bgp_intended_route');
                return intended;
            }
        } catch (e) {
            /* sessionStorage unavailable */
        }
        return null;
    }

    /* =====================================================
       PUBLIC: Initialize Router
       ===================================================== */
    function init() {
        _bindEvents();

        /* Determine initial route */
        var initialPage = 'dashboard';

        if (_isAuthenticated()) {
            /* Check for intended route from pre-login redirect */
            var intended = _checkIntendedRoute();
            if (intended) {
                initialPage = intended;
            } else {
                /* Use current hash or default to dashboard */
                var hash = _getHashPage();
                if (hash && VALID_PAGES.indexOf(hash) !== -1 && !PARENT_REDIRECTS[hash]) {
                    initialPage = hash;
                }
            }

            /* Navigate without adding to history (replace current state) */
            _isNavigating = true;
            window.location.replace('#' + initialPage);
            /* Since replace doesn't always trigger hashchange consistently,
               we manually switch the page */
            _switchToPage(initialPage);
        } else {
            /* Not authenticated — ensure hash is empty, login screen shows */
            if (_getHashPage()) {
                window.location.replace('');
            }
        }
    }

    /* =====================================================
       PUBLIC: Get Current Page Name
       ===================================================== */
    function getCurrentPage() {
        return _currentPage;
    }

    /* =====================================================
       PUBLIC: Check if a specific page is currently active
       ===================================================== */
    function isPage(pageName) {
        return _currentPage === pageName;
    }

    /* =====================================================
       PUBLIC: Refresh current page
       Re-dispatches the route:change event
       ===================================================== */
    function refreshCurrentPage() {
        if (_currentPage) {
            document.dispatchEvent(new CustomEvent('route:change', {
                detail: {
                    page: _currentPage,
                    previousPage: _currentPage,
                    refresh: true
                }
            }));
        }
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        navigate: navigate,
        getCurrentPage: getCurrentPage,
        isPage: isPage,
        refreshCurrentPage: refreshCurrentPage
    };

})();