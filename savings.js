/* =====================================================
   BachatGatPro - Savings Module
   savings.js - Savings entry, bulk entry, member ledger,
   fine collection, daily savings, monthly savings
   Depends on: storage.js, auth.js, router.js, app.js, members.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Savings = (function () {
    'use strict';

    /* ---- Ledger State ---- */
    var _ledgerMemberId = '';
    var _ledgerMonth = '';

    /* =====================================================
       PRIVATE: Initialize Savings Entry Page
       ===================================================== */
    function _initSavingsEntry() {
        _populateSavingsMemberSelect();
        _setSavingsDateToday();
        _bindSavingsEntryForm();
        _bindSavingsMemberChange();
        _renderTodayEntries();
    }

    /* =====================================================
       PRIVATE: Populate Member Select in Savings Entry
       ===================================================== */
    function _populateSavingsMemberSelect() {
        Members.populateMemberSelect('savings-member');
    }

    /* =====================================================
       PRIVATE: Set Today's Date as Default
       ===================================================== */
    function _setSavingsDateToday() {
        var dateEl = document.getElementById('savings-date');
        if (dateEl && !dateEl.value) {
            dateEl.value = Storage.todayString();
        }
    }

    /* =====================================================
       PRIVATE: Bind Savings Entry Form
       ===================================================== */
    function _bindSavingsEntryForm() {
        var form = document.getElementById('savings-entry-form');
        if (!form) return;

        form.removeEventListener('submit', _handleSavingsEntrySubmit);
        form.addEventListener('submit', _handleSavingsEntrySubmit);

        /* Real-time validation */
        _bindFieldValidate('savings-member', 'savings-member-error', function (val) {
            if (!val) return 'Please select a member';
            return '';
        });

        _bindFieldValidate('savings-amount', 'savings-amount-error', function (val) {
            if (!val || val === '') return 'Amount is required';
            var num = parseFloat(val);
            if (isNaN(num)) return 'Enter a valid number';
            if (num <= 0) return 'Amount must be greater than zero';
            if (num > 10000000) return 'Amount seems too high';
            return '';
        });

        _bindFieldValidate('savings-date', 'savings-date-error', function (val) {
            if (!val) return 'Date is required';
            var d = new Date(val);
            if (isNaN(d.getTime())) return 'Enter a valid date';
            if (d > new Date()) return 'Date cannot be in the future';
            return '';
        });

        /* Reset button clears summary */
        var resetBtn = form.querySelector('button[type="reset"]');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                setTimeout(function () {
                    _clearSavingsErrors();
                    _renderMemberSummary('');
                    _renderTodayEntries();
                    _setSavingsDateToday();
                }, 10);
            });
        }
    }

    /* =====================================================
       PRIVATE: Handle Savings Entry Form Submission
       ===================================================== */
    function _handleSavingsEntrySubmit(e) {
        e.preventDefault();

        var memberId = _getVal('savings-member');
        var type = _getVal('savings-type');
        var amount = _getVal('savings-amount');
        var date = _getVal('savings-date');
        var mode = _getVal('savings-mode');
        var remark = _getVal('savings-remark');

        /* Validate */
        var errors = {};

        if (!memberId) errors['savings-member-error'] = 'Please select a member';

        if (!amount || amount === '') {
            errors['savings-amount-error'] = 'Amount is required';
        } else if (isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
            errors['savings-amount-error'] = 'Enter a valid positive amount';
        } else if (parseFloat(amount) > 10000000) {
            errors['savings-amount-error'] = 'Amount seems too high';
        }

        if (!date) {
            errors['savings-date-error'] = 'Date is required';
        } else if (isNaN(new Date(date).getTime())) {
            errors['savings-date-error'] = 'Enter a valid date';
        } else if (new Date(date) > new Date()) {
            errors['savings-date-error'] = 'Date cannot be in the future';
        }

        _showErrors(errors);
        if (Object.keys(errors).length > 0) return;

        /* Loading */
        var submitBtn = document.getElementById('savings-submit-btn');
        if (submitBtn) submitBtn.classList.add('loading');

        setTimeout(function () {
            try {
                Storage.createSaving({
                    memberId: memberId,
                    type: type,
                    amount: parseFloat(amount),
                    date: date,
                    mode: mode,
                    remark: remark
                });

                var member = Storage.getMemberById(memberId);
                var memberName = member ? member.name : 'Unknown';
                var typeLabel = type.charAt(0).toUpperCase() + type.slice(1);

                Storage.addAuditLog({
                    type: 'create',
                    user: AppUtils.getCurrentUsername(),
                    action: typeLabel + ' entry added',
                    details: memberName + ' - ' + Storage.formatCurrency(amount) + ' on ' + Storage.formatDate(date),
                    tab: 'audit-activity'
                });

                Toast.success(
                    typeLabel + ' of ' + Storage.formatCurrency(amount) + ' recorded for ' + memberName + '.',
                    'Entry Saved'
                );

                /* Reset form partially - keep member and date */
                var amountEl = document.getElementById('savings-amount');
                var remarkEl = document.getElementById('savings-remark');
                if (amountEl) amountEl.value = '';
                if (remarkEl) remarkEl.value = '';
                _clearSavingsErrors();

                /* Refresh summary and today entries */
                _renderMemberSummary(memberId);
                _renderTodayEntries();

                /* Update dashboard */
                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Savings: Entry error:', err);
                Toast.error('Failed to save entry. Please try again.', 'Error');
            }

            if (submitBtn) submitBtn.classList.remove('loading');
        }, 300);
    }

    /* =====================================================
       PRIVATE: Bind Member Change in Savings Entry
       Updates summary sidebar
       ===================================================== */
    function _bindSavingsMemberChange() {
        var memberSelect = document.getElementById('savings-member');
        if (!memberSelect) return;

        memberSelect.addEventListener('change', function () {
            var memberId = this.value;
            _renderMemberSummary(memberId);

            /* Auto-fill amount based on type and group default */
            if (memberId) {
                _autoFillAmount();
            }
        });

        /* Also auto-fill when type changes */
        var typeSelect = document.getElementById('savings-type');
        if (typeSelect) {
            typeSelect.addEventListener('change', function () {
                _autoFillAmount();
            });
        }
    }

    /* =====================================================
       PRIVATE: Auto Fill Amount Based on Group Default
       ===================================================== */
    function _autoFillAmount() {
        var type = _getVal('savings-type');
        var amountEl = document.getElementById('savings-amount');
        if (!amountEl) return;

        /* Only auto-fill if field is empty or has default */
        if (amountEl.value && amountEl.value !== '') return;

        var groupId = Storage.getActiveGroupId();
        var settings = Storage.getSettings();

        if (type === 'fine') {
            amountEl.value = settings.fineRate || 50;
        } else if (type === 'monthly') {
            var group = Storage.getGroupById(groupId);
            amountEl.value = group ? group.monthlySavings : (settings.defaultSavings || 500);
        }
        /* Don't auto-fill for daily or extra */
    }

    /* =====================================================
       PRIVATE: Render Member Summary Sidebar
       ===================================================== */
    function _renderMemberSummary(memberId) {
        var container = document.getElementById('savings-member-summary');
        if (!container) return;

        if (!memberId) {
            container.innerHTML =
                '<div class="table-empty-state small">' +
                '<i class="fas fa-user"></i>' +
                '<p>Select a member to view summary</p>' +
                '</div>';
            return;
        }

        var member = Storage.getMemberById(memberId);
        if (!member) {
            container.innerHTML =
                '<div class="table-empty-state small">' +
                '<i class="fas fa-user-slash"></i>' +
                '<p>Member not found</p>' +
                '</div>';
            return;
        }

        var totalSavings = Storage.getMemberSavingsTotal(memberId);
        var totalFines = Storage.getMemberFineTotal(memberId);
        var memberLoans = Storage.getLoansByMember(memberId);
        var approvedLoans = memberLoans.filter(function (l) { return l.status === 'approved'; });
        var outstanding = 0;
        for (var i = 0; i < approvedLoans.length; i++) {
            outstanding += (parseFloat(approvedLoans[i].totalRepayment) || 0) - (parseFloat(approvedLoans[i].amountPaid) || 0);
        }

        var groupId = Storage.getActiveGroupId();
        var group = Storage.getGroupById(groupId);
        var monthlyDefault = group ? group.monthlySavings : 500;

        /* Calculate this month's savings */
        var monthStr = Storage.currentMonthString();
        var allSavings = Storage.getSavingsByMember(memberId);
        var thisMonthTotal = 0;
        for (var s = 0; s < allSavings.length; s++) {
            if (allSavings[s].date && allSavings[s].date.startsWith(monthStr) && allSavings[s].type !== 'fine') {
                thisMonthTotal += parseFloat(allSavings[s].amount) || 0;
            }
        }

        var html = '';
        html += '<div class="member-summary-content">';

        html += '<div class="summary-stat"><span class="summary-stat-label">Member</span><span class="summary-stat-value">' + AppUtils.escapeHtml(member.name) + '</span></div>';
        html += '<div class="summary-stat"><span class="summary-stat-label">Mobile</span><span class="summary-stat-value">' + AppUtils.escapeHtml(member.mobile) + '</span></div>';
        html += '<div class="summary-stat"><span class="summary-stat-label">Joining Date</span><span class="summary-stat-value">' + Storage.formatDate(member.joiningDate) + '</span></div>';

        html += '<div style="border-top:1px solid var(--border-color-light);margin:var(--space-2) 0;"></div>';

        html += '<div class="summary-stat"><span class="summary-stat-label">Total Savings</span><span class="summary-stat-value text-primary" style="font-weight:var(--font-weight-bold);">' + Storage.formatCurrency(totalSavings) + '</span></div>';
        html += '<div class="summary-stat"><span class="summary-stat-label">This Month</span><span class="summary-stat-value">' + Storage.formatCurrency(thisMonthTotal) + '</span></div>';
        html += '<div class="summary-stat"><span class="summary-stat-label">Monthly Default</span><span class="summary-stat-value">' + Storage.formatCurrency(monthlyDefault) + '</span></div>';
        html += '<div class="summary-stat"><span class="summary-stat-label">Total Fines</span><span class="summary-stat-value text-danger">' + Storage.formatCurrency(totalFines) + '</span></div>';

        if (memberLoans.length > 0) {
            html += '<div style="border-top:1px solid var(--border-color-light);margin:var(--space-2) 0;"></div>';
            html += '<div class="summary-stat"><span class="summary-stat-label">Active Loans</span><span class="summary-stat-value">' + approvedLoans.length + '</span></div>';
            html += '<div class="summary-stat"><span class="summary-stat-label">Outstanding</span><span class="summary-stat-value text-warning">' + Storage.formatCurrency(outstanding) + '</span></div>';
        }

        html += '</div>';
        container.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Render Today's Entries
       ===================================================== */
    function _renderTodayEntries() {
        var container = document.getElementById('savings-today-entries');
        if (!container) return;

        var groupId = Storage.getActiveGroupId();
        var todayEntries = Storage.getTodaySavings(groupId);

        /* Sort by creation time descending */
        todayEntries.sort(function (a, b) {
            return (b.createdAt || '').localeCompare(a.createdAt || '');
        });

        if (todayEntries.length === 0) {
            container.innerHTML =
                '<div class="table-empty-state small">' +
                '<i class="fas fa-inbox"></i>' +
                '<p>No entries today</p>' +
                '</div>';
            return;
        }

        var html = '';
        for (var i = 0; i < todayEntries.length; i++) {
            var entry = todayEntries[i];
            var member = Storage.getMemberById(entry.memberId);
            var name = member ? member.name : 'Unknown';
            var isFine = entry.type === 'fine';
            var typeLabel = entry.type.charAt(0).toUpperCase() + entry.type.slice(1);

            html +=
                '<div class="today-entry-item">' +
                '<span class="entry-name">' + AppUtils.escapeHtml(name) + '</span>' +
                '<span class="entry-amount' + (isFine ? ' fine' : '') + '">' +
                (isFine ? '-' : '+') + Storage.formatCurrency(entry.amount) +
                '</span>' +
                '<span style="font-size:var(--font-size-xs);color:var(--text-tertiary);">' + typeLabel + '</span>' +
                '</div>';
        }

        container.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Clear Savings Entry Errors
       ===================================================== */
    function _clearSavingsErrors() {
        _showFieldErr('savings-member-error', '');
        _showFieldErr('savings-amount-error', '');
        _showFieldErr('savings-date-error', '');
    }

    /* =====================================================
       SAVINGS BULK ENTRY
       ===================================================== */
    function _initBulkEntry() {
        _setBulkDateToday();
        _populateBulkTable();
        _bindBulkEvents();
    }

    function _setBulkDateToday() {
        var dateEl = document.getElementById('bulk-date');
        if (dateEl && !dateEl.value) {
            dateEl.value = Storage.todayString();
        }
    }

    function _populateBulkTable() {
        var tbody = document.getElementById('bulk-tbody');
        if (!tbody) return;

        var groupId = Storage.getActiveGroupId();
        if (!groupId) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="6">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-layer-group"></i>' +
                '<p>No active group found</p>' +
                '</div></td></tr>';
            _updateBulkTotal();
            return;
        }

        var members = Storage.getMembers(groupId).filter(function (m) {
            return m.status === 'active';
        });

        if (members.length === 0) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="6">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-layer-group"></i>' +
                '<p>No active members found. Add members first.</p>' +
                '</div></td></tr>';
            _updateBulkTotal();
            return;
        }

        var group = Storage.getGroupById(groupId);
        var defaultAmount = group ? group.monthlySavings : (Storage.getSettings().defaultSavings || 500);

        var html = '';
        for (var i = 0; i < members.length; i++) {
            var m = members[i];
            html +=
                '<tr data-member-id="' + m.id + '">' +
                '<td>' + (i + 1) + '</td>' +
                '<td><strong>' + AppUtils.escapeHtml(m.name) + '</strong></td>' +
                '<td>' + Storage.formatCurrency(defaultAmount) + '</td>' +
                '<td><input type="number" class="bulk-amount-input filter-input" data-member-id="' + m.id + '" ' +
                'value="' + defaultAmount + '" min="0" step="0.01" placeholder="0" style="width:120px;">' +
                '<span class="form-error" id="bulk-error-' + m.id + '"></span></td>' +
                '<td><input type="text" class="bulk-remark-input filter-input" data-member-id="' + m.id + '" ' +
                'placeholder="Remark" style="width:150px;"></td>' +
                '<td><div class="form-check"><input type="checkbox" class="bulk-include-check" data-member-id="' + m.id + '" checked></div></td>' +
                '</tr>';
        }

        tbody.innerHTML = html;
        _updateBulkTotal();
    }

    function _bindBulkEvents() {
        /* Fill default button */
        var fillBtn = document.getElementById('bulk-fill-default');
        if (fillBtn) {
            fillBtn.addEventListener('click', function () {
                var groupId = Storage.getActiveGroupId();
                var group = Storage.getGroupById(groupId);
                var defaultAmount = group ? group.monthlySavings : (Storage.getSettings().defaultSavings || 500);

                var inputs = document.querySelectorAll('.bulk-amount-input');
                for (var i = 0; i < inputs.length; i++) {
                    inputs[i].value = defaultAmount;
                }
                _updateBulkTotal();
                Toast.info('Default amount filled for all members.', 'Bulk Entry');
            });
        }

        /* Amount change updates total */
        var tbody = document.getElementById('bulk-tbody');
        if (tbody) {
            tbody.removeEventListener('input', _handleBulkInput);
            tbody.addEventListener('input', _handleBulkInput);
        }

        /* Save button */
        var saveBtn = document.getElementById('bulk-save-btn');
        if (saveBtn) {
            saveBtn.removeEventListener('click', _handleBulkSave);
            saveBtn.addEventListener('click', _handleBulkSave);
        }
    }

    function _handleBulkInput(e) {
        if (e.target.classList.contains('bulk-amount-input')) {
            _updateBulkTotal();
        }
    }

    function _updateBulkTotal() {
        var totalEl = document.getElementById('bulk-total-amount');
        var saveBtn = document.getElementById('bulk-save-btn');
        if (!totalEl) return;

        var total = 0;
        var hasAny = false;

        var rows = document.querySelectorAll('.bulk-amount-input');
        var checks = document.querySelectorAll('.bulk-include-check');

        for (var i = 0; i < rows.length; i++) {
            var isChecked = checks[i] ? checks[i].checked : true;
            if (isChecked) {
                var val = parseFloat(rows[i].value) || 0;
                if (val > 0) {
                    total += val;
                    hasAny = true;
                }
            }
        }

        totalEl.textContent = Storage.formatCurrency(total);

        if (saveBtn) {
            saveBtn.disabled = !hasAny;
        }
    }

    function _handleBulkSave() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) {
            Toast.warning('Please select a group first.', 'No Group');
            return;
        }

        var date = _getVal('bulk-date');
        var mode = _getVal('bulk-mode');
        var type = _getVal('bulk-type');

        if (!date) {
            Toast.error('Please select a date.', 'Validation Error');
            return;
        }

        var saveBtn = document.getElementById('bulk-save-btn');
        if (saveBtn) saveBtn.classList.add('loading');

        setTimeout(function () {
            try {
                var rows = document.querySelectorAll('.bulk-amount-input');
                var remarks = document.querySelectorAll('.bulk-remark-input');
                var checks = document.querySelectorAll('.bulk-include-check');
                var savedCount = 0;
                var totalAmount = 0;

                for (var i = 0; i < rows.length; i++) {
                    var isChecked = checks[i] ? checks[i].checked : true;
                    if (!isChecked) continue;

                    var amount = parseFloat(rows[i].value) || 0;
                    if (amount <= 0) continue;

                    var memberId = rows[i].getAttribute('data-member-id');
                    var remark = remarks[i] ? remarks[i].value.trim() : '';

                    Storage.createSaving({
                        memberId: memberId,
                        type: type,
                        amount: amount,
                        date: date,
                        mode: mode,
                        remark: remark
                    });

                    totalAmount += amount;
                    savedCount++;
                }

                if (savedCount === 0) {
                    Toast.warning('No valid entries to save. Please enter amounts.', 'No Entries');
                } else {
                    var typeLabel = type.charAt(0).toUpperCase() + type.slice(1);

                    Storage.addAuditLog({
                        type: 'create',
                        user: AppUtils.getCurrentUsername(),
                        action: 'Bulk ' + typeLabel.toLowerCase() + ' entry',
                        details: savedCount + ' entries saved totaling ' + Storage.formatCurrency(totalAmount) + ' on ' + Storage.formatDate(date),
                        tab: 'audit-activity'
                    });

                    Storage.addNotification({
                        type: 'success',
                        title: 'Bulk Entry Saved',
                        message: savedCount + ' ' + typeLabel.toLowerCase() + ' entries totaling ' + Storage.formatCurrency(totalAmount),
                        link: '#savings-entry'
                    });

                    Toast.success(
                        savedCount + ' ' + typeLabel.toLowerCase() + ' entries saved totaling ' + Storage.formatCurrency(totalAmount) + '.',
                        'Bulk Entry Saved'
                    );

                    /* Refresh */
                    _renderTodayEntries();
                    if (typeof App !== 'undefined' && App.updateDashboardStats) {
                        App.updateDashboardStats();
                    }
                }

            } catch (err) {
                console.error('Savings: Bulk save error:', err);
                Toast.error('Failed to save bulk entries. Please try again.', 'Error');
            }

            if (saveBtn) saveBtn.classList.remove('loading');
        }, 400);
    }

    /* =====================================================
       SAVINGS LEDGER
       ===================================================== */
    function _initLedger() {
        _populateLedgerMemberSelect();
        _setDefaultLedgerMonth();
        _bindLedgerEvents();
    }

    function _populateLedgerMemberSelect() {
        Members.populateMemberSelect('ledger-member-select');
    }

    function _setDefaultLedgerMonth() {
        var monthEl = document.getElementById('ledger-month');
        if (monthEl && !monthEl.value) {
            monthEl.value = Storage.currentMonthString();
            _ledgerMonth = monthEl.value;
        }
    }

    function _bindLedgerEvents() {
        var viewBtn = document.getElementById('ledger-view-btn');
        if (viewBtn) {
            viewBtn.addEventListener('click', function () {
                _loadLedger();
            });
        }

        var printBtn = document.getElementById('ledger-print-btn');
        if (printBtn) {
            printBtn.addEventListener('click', function () {
                _printLedger();
            });
        }
    }

    function _loadLedger() {
        var memberId = _getVal('ledger-member-select');
        var monthStr = _getVal('ledger-month');

        if (!memberId) {
            Toast.warning('Please select a member.', 'No Member');
            return;
        }

        var member = Storage.getMemberById(memberId);
        if (!member) {
            Toast.error('Member not found.', 'Error');
            return;
        }

        _ledgerMemberId = memberId;
        _ledgerMonth = monthStr;

        var allSavings = Storage.getSavingsByMember(memberId);

        /* Filter by month if specified */
        var filtered = allSavings;
        if (monthStr) {
            filtered = allSavings.filter(function (s) {
                return s.date && s.date.startsWith(monthStr);
            });
        }

        /* Sort by date ascending */
        filtered.sort(function (a, b) {
            return a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || '');
        });

        /* Update header */
        var nameEl = document.getElementById('ledger-member-name');
        if (nameEl) {
            nameEl.textContent = member.name + ' - Ledger' + (monthStr ? ' (' + _formatMonthLabel(monthStr) + ')' : '');
        }

        /* Calculate running balance */
        var balance = 0;
        var html = '';

        for (var i = 0; i < filtered.length; i++) {
            var s = filtered[i];
            var isFine = s.type === 'fine';
            var typeLabel = s.type.charAt(0).toUpperCase() + s.type.slice(1);

            if (isFine) {
                balance -= parseFloat(s.amount) || 0;
            } else {
                balance += parseFloat(s.amount) || 0;
            }

            var balanceColor = balance >= 0 ? 'text-primary' : 'text-danger';

            html +=
                '<tr>' +
                '<td>' + Storage.formatDate(s.date) + '</td>' +
                '<td><span class="transaction-type-badge ' + s.type + '">' + typeLabel + '</span></td>' +
                '<td>' + (isFine ? '<span class="amount-debit">' + Storage.formatCurrency(s.amount) + '</span>' : '-') + '</td>' +
                '<td>' + (!isFine ? '<span class="amount-credit">' + Storage.formatCurrency(s.amount) + '</span>' : '-') + '</td>' +
                '<td class="' + balanceColor + '" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(balance) + '</td>' +
                '<td><span class="payment-mode-badge">' + AppUtils.escapeHtml(s.mode || 'cash') + '</span></td>' +
                '<td>' + AppUtils.escapeHtml(s.remark || '-') + '</td>' +
                '</tr>';
        }

        if (filtered.length === 0) {
            html =
                '<tr class="table-empty-row"><td colspan="7">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-book"></i>' +
                '<p>No entries found for this period</p>' +
                '</div></td></tr>';
        }

        var tbody = document.getElementById('ledger-tbody');
        if (tbody) tbody.innerHTML = html;

        /* Update total balance */
        var balanceEl = document.getElementById('ledger-total-balance');
        if (balanceEl) {
            balanceEl.textContent = Storage.formatCurrency(balance);
            balanceEl.className = 'balance-value ' + (balance >= 0 ? '' : 'text-danger');
        }

        /* Show result */
        var resultEl = document.getElementById('ledger-result');
        if (resultEl) resultEl.classList.remove('hidden');

        /* Enable print */
        var printBtn = document.getElementById('ledger-print-btn');
        if (printBtn) printBtn.disabled = false;
    }

    function _printLedger() {
        var resultEl = document.getElementById('ledger-result');
        if (!resultEl) return;

        var nameEl = document.getElementById('ledger-member-name');
        var balanceEl = document.getElementById('ledger-total-balance');

        var printWindow = window.open('', '_blank', 'width=800,height=600');
        printWindow.document.write(
            '<!DOCTYPE html><html><head><title>Savings Ledger - ' + (nameEl ? nameEl.textContent : '') + '</title>' +
            '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap" rel="stylesheet">' +
            '<style>' +
            'body{font-family:"Poppins",sans-serif;padding:20px;color:#333;}' +
            'h2{text-align:center;margin-bottom:5px;}' +
            'p.sub{text-align:center;color:#666;margin-bottom:20px;font-size:14px;}' +
            'table{width:100%;border-collapse:collapse;margin-top:10px;}' +
            'th,td{border:1px solid #ddd;padding:8px 12px;text-align:left;font-size:13px;}' +
            'th{background:#f5f5f5;font-weight:600;}' +
            '.credit{color:green;font-weight:600;}' +
            '.debit{color:red;font-weight:600;}' +
            '.balance-cell{font-weight:700;}' +
            '.footer{margin-top:20px;text-align:center;font-size:12px;color:#999;}' +
            '</style></head><body>'
        );

        printWindow.document.write(
            '<h2>' + (nameEl ? nameEl.textContent : 'Savings Ledger') + '</h2>' +
            '<p class="sub">Generated on ' + Storage.formatDateTime(Storage.nowISO()) + '</p>'
        );

        if (balanceEl) {
            printWindow.document.write(
                '<p style="text-align:right;font-size:16px;font-weight:700;">Total Balance: ' + balanceEl.textContent + '</p>'
            );
        }

        /* Clone the table */
        var table = document.getElementById('ledger-table');
        if (table) {
            var clonedTable = table.cloneNode(true);
            printWindow.document.write(clonedTable.outerHTML);
        }

        printWindow.document.write('<div class="footer"><p>BachatGatPro - Digital Savings Ledger</p></div></body></html>');
        printWindow.document.close();
        printWindow.focus();
        setTimeout(function () {
            printWindow.print();
            printWindow.close();
        }, 250);
    }

    /* =====================================================
       PRIVATE UTILITIES (Missing Helpers)
       ===================================================== */
    function _getVal(id) {
        var el = document.getElementById(id);
        return el ? el.value.trim() : '';
    }

    function _showFieldErr(id, msg) {
        var el = document.getElementById(id);
        if (el) {
            el.textContent = msg;
            if (msg) {
                el.style.display = 'block';
            } else {
                el.style.display = 'none';
            }
        }
    }

    function _showErrors(errors) {
        /* Clear all first */
        _clearSavingsErrors();
        for (var key in errors) {
            if (errors.hasOwnProperty(key)) {
                _showFieldErr(key, errors[key]);
            }
        }
    }

    function _bindFieldValidate(id, errId, validateFn) {
        var el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('blur', function () {
            var msg = validateFn(this.value.trim());
            _showFieldErr(errId, msg);
        });
    }

    function _formatMonthLabel(monthStr) {
        if (!monthStr) return '';
        var parts = monthStr.split('-');
        if (parts.length !== 2) return monthStr;
        var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var idx = parseInt(parts[1], 10) - 1;
        return (months[idx] || parts[1]) + ' ' + parts[0];
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        initSavingsEntry: _initSavingsEntry,
        initBulkEntry: _initBulkEntry,
        initLedger: _initLedger
    };

})();