
/* =====================================================
   BachatGatPro - Audit Log Module
   audit.js - Activity log, login log, deleted records, search,
   filter, pagination, full audit trail
   Depends on: storage.js, auth.js, router.js, app.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Audit = (function () {
    'use strict';

    /* ---- Pagination State ---- */
    var _currentPage = 1;
    var _itemsPerPage = 15;
    _filteredLogs = [];
    _searchQuery = '';
    _typeFilter = 'all';
    _dateFilter = '';
    _currentTab = 'audit-activity';

    /* =====================================================
       PRIVATE: Initialize Audit Log Page
       Called every time the audit log page becomes visible
       Populates filters, binds events, renders data
       ===================================================== */
    function init() {
        _bindFilterEvents();
        _bindTabEvents();
        render();
    }

    /* =====================================================
       PRIVATE: Bind Tab Events
       Switches between Activity, Deleted Records, Login Log
       ===================================================== */
    function _bindTabEvents() {
        var tabsContainer = document.getElementById('audit-tabs');
        if (!tabsContainer) return;

        tabsContainer.removeEventListener('click', _handleTabClick);
        tabsContainer.addEventListener('click', _handleTabClick);
    }

    function _handleTabClick(e) {
        var tabBtn = e.target.closest('.tab-btn');
        if (!tabBtn) return;

        var tabId = tabBtn.getAttribute('data-tab');
        if (!tabId) return;

        /* Deactivate all tabs */
        var tabs = tabsContainer.querySelectorAll('.tab-btn');
        for (var i = 0; i < tabs.length; i++) {
            tabs[i].classList.remove('active');
        }

        /* Activate clicked tab */
        tabBtn.classList.add('active');
        _currentTab = tabId;

        /* Reset filters and re-render */
        _searchQuery = '';
        _typeFilter = 'all';
        _dateFilter = '';
        _currentPage = 1;

        var searchInput = document.getElementById('audit-search');
        if (searchInput) searchInput.value = '';

        var typeFilter = document.getElementById('audit-type-filter');
        if (typeFilter) typeFilter.value = 'all';

        var dateFilter = document.getElementById('audit-date-filter');
        if (dateFilter) dateFilter.value = '';

        render();
    }

    /* =====================================================
       PRIVATE: Bind Filter Events
       Search, type filter, date filter, clear button
       ===================================================== */
    function _bindFilterEvents() {
        var searchInput = document.getElementById('audit-search');
        var typeFilter = document.getElementById('audit-type-filter');
        var dateFilter = document.getElementById('audit-date-filter');
        var clearBtn = document.getElementById('audit-clear-btn');

        if (searchInput) {
            var timer = null;
            searchInput.addEventListener('input', function () {
                var self = this;
                clearTimeout(timer);
                timer = setTimeout(function () {
                    _searchQuery = self.value.trim();
                    _currentPage = 1;
                    render();
                }, 250);
            });
        }

        if (typeFilter) {
            typeFilter.addEventListener('change', function () {
                _typeFilter = this.value;
                _currentPage = 1;
                render();
            });
        }

        if (dateFilter) {
            dateFilter.addEventListener('change', function () {
                _dateFilter = this.value;
                _currentPage = 1;
                render();
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', _handleClearLog);
        }
    }

    /* =====================================================
       PRIVATE: Render Audit Log Table
       Reads from Storage, applies filters, renders table and pagination
       ===================================================== */
    function render() {
        var logs = Storage.getAuditLog();

        /* Filter by current tab */
        var tabLogs = logs.filter(function (log) {
            if (_currentTab === 'audit-activity') return log.tab === 'audit-activity';
            if (_currentTab === 'audit-deleted') return log.tab === 'audit-deleted';
            if (_currentTab === 'audit-login') return log.tab === 'audit-login';
            return false;
        });

        /* Apply search filter */
        if (_searchQuery) {
            var q = _searchQuery.toLowerCase();
            tabLogs = tabLogs.filter(function (log) {
                return (
                    (log.user && log.user.toLowerCase().indexOf(q) !== -1) ||
                    (log.action && log.action.toLowerCase().indexOf(q) !== -1) ||
                    (log.details && log.details.toLowerCase().indexOf(q) !== -1)
                );
            });
        }

        /* Apply type filter */
        if (_typeFilter && _typeFilter !== 'all') {
            tabLogs = tabLogs.filter(function (log) { return log.type === _typeFilter; });
        }

        /* Apply date filter */
        if (_dateFilter) {
            tabLogs = tabLogs.filter(function (log) {
                return log.timestamp && log.timestamp.startsWith(_dateFilter);
            });
        }

        /* Sort by timestamp descending */
        tabLogs.sort(function (a, b) {
            return (b.timestamp || '').localeCompare(a.timestamp || '');
        });

        _filteredLogs = tabLogs;

        /* Reset page if needed */
        var totalPages = Math.ceil(_filteredLogs.length / _itemsPerPage) || 1;
        if (_currentPage > totalPages) _currentPage = totalPages;

        /* Slice for current page */
        var startIdx = (_currentPage - 1) * _itemsPerPage;
        var pageItems = _filteredLogs.slice(startIdx, startIdx + _itemsPerPage);

        var tbody = document.getElementById('audit-tbody');
        if (!tbody) return;

        if (_filteredLogs.length === 0) {
            var isSearch = _searchQuery.length > 0 || _typeFilter !== 'all' || _dateFilter !== '';
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="5">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-clipboard-list"></i>' +
                '<p>' + (isSearch ? 'No logs match your search' : 'No audit logs yet') + '</p>' +
                '</div></td></tr>';

            _renderPagination(totalPages);
            return;
        }

        var html = '';
        for (var i = 0; i < pageItems.length; i++) {
            var log = pageItems[i];
            var typeClass = _getTypeClass(log.type);
            var typeLabel = _getTypeLabel(log.type);

            html +=
                '<tr>' +
                '<td>' + Storage.formatDateTime(log.timestamp) + '</td>' +
                '<td><span class="status-badge ' + typeClass + '">' + typeLabel + '</span></td>' +
                '<td>' + AppUtils.escapeHtml(log.user) + '</td>' +
                '<td style="max-width:350px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + AppUtils.escapeHtml(log.action) + ' - ' + AppUtils.escapeHtml(log.details) + '">' +
                AppUtils.escapeHtml(log.action) + '</td>' +
                '</tr>';
        }

        tbody.innerHTML = html;

        _renderPagination(totalPages);
    }

    /* =====================================================
       PRIVATE: Render Pagination
       Creates pagination controls dynamically if not present
       ===================================================== */
    function _renderPagination(totalPages) {
        var infoEl = document.getElementById('audit-pagination-info');
        var controlsEl = document.getElementById('audit-pagination-controls');
        if (!infoEl || !controlsEl) return;

        var totalItems = _filteredLogs.length;
        var start = totalItems === 0 ? 0 : (_currentPage - 1) * _itemsPerPage + 1;
        var end = Math.min(_currentPage * _itemsPerPage, totalItems);

        infoEl.textContent = 'Showing ' + start + '-' + end + ' of ' + totalItems;

        if (totalPages <= 1) {
            controlsEl.innerHTML = '';
            return;
        }

        var html = '';
        html += '<button class="page-btn" data-audit-page="prev"' + (_currentPage === 1 ? ' disabled' : '') + '><i class="fas fa-chevron-left"></i></button>';

        var pages = _getPageNums(_currentPage, totalPages);
        for (var i = 0; i < pages.length; i++) {
            if (pages[i] === '...') {
                html += '<span class="page-btn" style="cursor:default;opacity:0.5;">...</span>';
            } else {
                html += '<button class="page-btn' + (pages[i] === _currentPage ? ' active' : '') + '" data-audit-page-num="' + pages[i] + '">' + pages[i] + '</button>';
            }
        }

        html += '<button class="page-btn" data-audit-page="next"' + (_currentPage === totalPages ? ' disabled' : '') + '><i class="fas fa-chevron-right"></i></button>';

        controlsEl.innerHTML = html;

        controlsEl.removeEventListener('click', _handlePaginationClick);
        controlsEl.addEventListener('click', _handlePaginationClick);
    }

    function _getPageNums(current, total) {
        var p = [];
        if (total <= 7) {
            for (var i = 1; i <= total; i++) p.push(i);
            return p;
        }
        p.push(1);
        if (current > 3) p.push('...');
        var s = Math.max(2, current - 1), e = Math.min(total - 1, current + 1);
        for (var j = s; j <= e; j++) p.push(j);
        if (current < total - 2) p.push('...');
        p.push(total);
        return p;
    }

    function _handlePaginationClick(e) {
        var btn = e.target.closest('[data-audit-page-num], [data-audit-page]');
        if (!btn || btn.disabled) return;

        var totalPages = Math.ceil(_filteredLogs.length / _itemsPerPage) || 1;

        if (btn.hasAttribute('data-audit-page-num')) {
            _currentPage = parseInt(btn.getAttribute('data-audit-page-num'));
        } else if (btn.getAttribute('data-audit-page') === 'prev') {
            _currentPage = Math.max(1, _currentPage - 1);
        } else if (btn.getAttribute('data-audit-page') === 'next') {
            _currentPage = Math.min(totalPages, _currentPage + 1);
        }

        render();
    }

    /* =====================================================
       PRIVATE: Clear Audit Log
       With confirmation dialog
       ===================================================== */
    function _handleClearLog() {
        ConfirmDialog.show({
            title: 'Clear Audit Log',
            message: 'This will permanently delete all audit logs. This action cannot be undone.',
            confirmText: 'Clear All Logs',
            confirmClass: 'btn btn-danger'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.clearAuditLog();

                Toast.success('All audit logs have been cleared.', 'Logs Cleared');
                render();
            } catch (err) {
                console.error('Audit: Clear error:', err);
                Toast.error('Failed to clear logs.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Get Type CSS class for badges
       Maps audit log type to CSS class
       ===================================================== */
    function _getTypeClass(type) {
        var map = {
            'create': 'active',
            'update': 'approved',
            'delete': 'rejected',
            'login': 'info',
            'logout': 'pending',
            'backup': 'info',
            'restore': 'info'
        };
        return map[type] || 'pending';
    }

    /* =====================================================
       PRIVATE: Get display label for type
       Maps audit log type to readable label
       ===================================================== */
    function _getTypeLabel(type) {
        var map = {
            'create': 'Created',
            'update': 'Updated',
            'delete': 'Deleted',
            'login': 'Login',
            'logout': 'Logout',
            'backup': 'Backup',
            'restore': 'Restore'
        };
        return map[type] || type;
    }

    /* =====================================================
       PRIVATE: Add a log entry convenience method
       For other modules to easily add audit entries
       ===================================================== */
    function log(type, action, details) {
        Storage.addAuditLog({
            type: type || 'info',
            user: AppUtils.getCurrentUsername(),
            action: action || '',
            details: details || '',
            tab: _currentTab || 'audit-activity'
        });
    }

    /* =====================================================
       PRIVATE: Log specific actions with tab routing
       For login/logout, route to correct tab
       ===================================================== */
    function logLogin(username) {
        Storage.addAuditLog({
            type: 'login',
            user: username,
            action: 'User logged in',
            details: 'Login from ' + window.location.hostname,
            tab: 'audit-login'
        });
    }

    function logLogout(username) {
        Storage.addAuditLog({
            type: 'logout',
            user: username,
            action: 'User logged out',
            details: 'User session ended',
            tab: 'audit-login'
        });
    }

    /* =====================================================
       PRIVATE: Delete log entry (for soft delete tracking)
       Records deleted items in the audit-deleted tab
       ===================================================== */
    function logDeleted(action, details) {
        Storage.addAuditLog({
            type: 'delete',
            user: AppUtils.getCurrentUsername(),
            action: action || 'Record deleted',
            details: details || '',
            tab: 'audit-deleted'
        });
    }

    /* =====================================================
       PRIVATE: Log restore action
       ===================================================== */
    function logRestore(action, details) {
        Storage.addAuditLog({
            type: 'restore',
            user: AppUtils.getCurrentUsername(),
            action: action || 'Data restored',
            details: details || '',
            tab: 'audit-activity'
        });

        /* Switch to activity tab when restore happens */
        if (typeof Router !== 'undefined' && Router.isPage('audit-log')) {
            if (_currentTab !== 'audit-activity') {
                _switchToTab('audit-activity');
            } else {
                render();
            }
        }
    }

    /* =====================================================
       PRIVATE: Switch to a specific tab
       ===================================================== */
    function _switchToTab(tabId) {
        _currentTab = tabId;

        var tabsContainer = document.getElementById('audit-tabs');
        if (!tabsContainer) return;

        var tabs = tabsContainer.querySelectorAll('.tab-btn');
        for (var i = 0; i < tabs.length; i++) {
            tabs[i].classList.remove('active');
            if (tabs[i].getAttribute('data-tab') === tabId) {
                tabs[i].classList.add('active');
            }
        }

        /* Reset filters and re-render */
        _searchQuery = '';
        _typeFilter = 'all';
        _dateFilter = '';
        _currentPage = 1;

        var searchInput = document.getElementById('audit-search');
        if (searchInput) searchInput.value = '';

        var typeFilter = document.getElementById('audit-type-filter');
        if (typeFilter) typeFilter.value = 'all';

        var dateFilter = document.getElementById('audit-date-filter');
        if (dateFilter) dateFilter.value = '';

        render();
    }

    /* =====================================================
       PUBLIC: Initialize on startup (pre-populates from storage)
       Called during bootstrap before app.js init to ensure audit logging works
       immediately
       ===================================================== */
    function preload() {
        /* Ensure logging is available for bootstrap and auth module */
        /* The actual rendering happens in init() when page is visited */
    }

    /* =====================================================
       PUBLIC: Initialize when page becomes visible
       Called by route:change handler
       ===================================================== */
    function init() {
        _bindTabEvents();
        _bindFilterEvents();
        render();
    }

    /* =====================================================
       PUBLIC: Refresh when new logs are added
       Called by other modules after creating audit entries
       Only re-renders if currently on audit-log page
       ===================================================== */
    function refreshIfActive() {
        if (typeof Router !== 'undefined' && Router.isPage('audit-log')) {
            render();
        }
    }

    /* =====================================================
       PUBLIC: Get total log count
       For display outside the module (e.g., notification badge)
       ===================================================== */
    function getTotalCount() {
        return Storage.getAuditLog().length;
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        preload: preload,
        refreshIfActive: refreshIfActive,
        log: log,
        logLogin: logLogin,
        logLogout: logLogout,
        logDeleted: logDeleted,
        logRestore: logRestore,
        getTotalCount: getTotalCount,
        switchToTab: _switchToTab
    };

})();