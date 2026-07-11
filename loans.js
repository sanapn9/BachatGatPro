/* =====================================================
   BachatGatPro - Loans Module
   loans.js - Loan application, approval, rejection, EMI
   calculation, installment entry, loan history, closure
   Depends on: storage.js, auth.js, router.js, app.js, members.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Loans = (function () {
    'use strict';

    /* ---- Pagination State ---- */
    var _currentPage = 1;
    var _itemsPerPage = 10;
    var _filteredLoans = [];
    var _searchQuery = '';
    var _statusFilter = 'all';

    /* ---- EMI Schedule State ---- */
    var _emiScheduleData = [];

    /* =====================================================
       PRIVATE: Initialize Loan Apply Page
       ===================================================== */
    function _initLoanApply() {
        _populateLoanMemberSelect();
        _populateGuarantorSelect();
        _setLoanDateToday();
        _setDefaultInterestRate();
        _bindLoanApplyForm();
        _bindEmiPreview();
    }

    /* =====================================================
       PRIVATE: Populate Member and Guarantor Selects
       ===================================================== */
    function _populateLoanMemberSelect() {
        Members.populateMemberSelect('loan-member');
    }

    function _populateGuarantorSelect() {
        Members.populateMemberSelect('loan-guarantor');
    }

    function _setLoanDateToday() {
        var dateEl = document.getElementById('loan-applied-date');
        if (dateEl && !dateEl.value) {
            dateEl.value = Storage.todayString();
        }
    }

    function _setDefaultInterestRate() {
        var rateEl = document.getElementById('loan-interest-rate');
        if (rateEl && !rateEl.value) {
            rateEl.value = Storage.getSettings().interestRate || 12;
        }
    }

    /* =====================================================
       PRIVATE: Bind Loan Apply Form
       ===================================================== */
    function _bindLoanApplyForm() {
        var form = document.getElementById('loan-apply-form');
        if (!form) return;

        form.removeEventListener('submit', _handleLoanApplySubmit);
        form.addEventListener('submit', _handleLoanApplySubmit);

        /* Real-time validations */
        _bindFieldValidate('loan-member', 'loan-member-error', function (val) {
            if (!val) return 'Please select a member';
            return '';
        });

        _bindFieldValidate('loan-amount', 'loan-amount-error', function (val) {
            if (!val || val === '') return 'Loan amount is required';
            var num = parseFloat(val);
            if (isNaN(num)) return 'Enter a valid number';
            if (num < 100) return 'Minimum loan amount is ' + Storage.formatCurrency(100);
            if (num > 10000000) return 'Amount exceeds maximum limit';
            return '';
        });

        _bindFieldValidate('loan-tenure', 'loan-tenure-error', function (val) {
            if (!val || val === '') return 'Tenure is required';
            var num = parseInt(val);
            if (isNaN(num)) return 'Enter a valid number';
            if (num < 1) return 'Minimum tenure is 1 month';
            if (num > 360) return 'Maximum tenure is 360 months';
            return '';
        });

        _bindFieldValidate('loan-interest-rate', 'loan-interest-rate-error', function (val) {
            if (!val || val === '') return 'Interest rate is required';
            var num = parseFloat(val);
            if (isNaN(num)) return 'Enter a valid number';
            if (num < 0) return 'Rate cannot be negative';
            if (num > 100) return 'Rate cannot exceed 100%';
            return '';
        });

        _bindFieldValidate('loan-purpose', 'loan-purpose-error', function (val) {
            if (!val || !val.trim()) return 'Purpose is required';
            if (val.trim().length < 3) return 'Please provide a valid purpose';
            return '';
        });

        /* Member change updates eligibility */
        var memberSelect = document.getElementById('loan-member');
        if (memberSelect) {
            memberSelect.addEventListener('change', function () {
                _renderLoanEligibility(this.value);
            });
        }
    }

    /* =====================================================
       PRIVATE: Bind EMI Preview - Live Calculation
       ===================================================== */
    function _bindEmiPreview() {
        var fields = ['loan-amount', 'loan-tenure', 'loan-interest-rate', 'loan-interest-type'];
        for (var i = 0; i < fields.length; i++) {
            (function (fieldId) {
                var el = document.getElementById(fieldId);
                if (el) {
                    el.addEventListener('input', function () {
                        _updateEmiPreview();
                    });
                    el.addEventListener('change', function () {
                        _updateEmiPreview();
                    });
                }
            })(fields[i]);
        }
    }

    function _updateEmiPreview() {
        var principal = parseFloat(_getVal('loan-amount')) || 0;
        var tenure = parseInt(_getVal('loan-tenure')) || 0;
        var rate = parseFloat(_getVal('loan-interest-rate')) || 0;
        var type = _getVal('loan-interest-type') || 'simple';

        var emiEl = document.getElementById('emi-preview-amount');
        var interestEl = document.getElementById('emi-preview-interest');
        var totalEl = document.getElementById('emi-preview-total');

        if (principal <= 0 || tenure <= 0 || rate <= 0) {
            if (emiEl) emiEl.textContent = Storage.formatCurrency(0);
            if (interestEl) interestEl.textContent = Storage.formatCurrency(0);
            if (totalEl) totalEl.textContent = Storage.formatCurrency(0);
            return;
        }

        var calc = Storage.calculateEMI(principal, rate, tenure, type);

        if (emiEl) emiEl.textContent = Storage.formatCurrency(calc.emi);
        if (interestEl) interestEl.textContent = Storage.formatCurrency(calc.totalInterest);
        if (totalEl) totalEl.textContent = Storage.formatCurrency(calc.totalRepayment);
    }

    /* =====================================================
       PRIVATE: Render Loan Eligibility Check
       ===================================================== */
    function _renderLoanEligibility(memberId) {
        var container = document.getElementById('loan-eligibility-content');
        if (!container) return;

        if (!memberId) {
            container.innerHTML =
                '<div class="table-empty-state small">' +
                '<i class="fas fa-user"></i>' +
                '<p>Select a member to check eligibility</p>' +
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
        var memberLoans = Storage.getLoansByMember(memberId);
        var activeLoans = memberLoans.filter(function (l) { return l.status === 'approved'; });
        var outstanding = 0;
        var totalBorrowed = 0;

        for (var i = 0; i < activeLoans.length; i++) {
            outstanding += (parseFloat(activeLoans[i].totalRepayment) || 0) - (parseFloat(activeLoans[i].amountPaid) || 0);
            totalBorrowed += parseFloat(activeLoans[i].amount) || 0;
        }

        var maxLoanAmount = totalSavings * 3;
        var isEligible = outstanding === 0 && totalSavings >= 500;
        var hasActiveLoan = activeLoans.length > 0;

        var html = '';
        html += '<div class="eligibility-content">';

        html += '<div class="eligibility-item"><span class="info-label">Total Savings</span><span class="info-value text-primary" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(totalSavings) + '</span></div>';
        html += '<div class="eligibility-item"><span class="info-label">Max Eligible (3x)</span><span class="info-value">' + Storage.formatCurrency(maxLoanAmount) + '</span></div>';
        html += '<div class="eligibility-item"><span class="info-label">Active Loans</span><span class="info-value">' + activeLoans.length + '</span></div>';
        html += '<div class="eligibility-item"><span class="info-label">Total Borrowed</span><span class="info-value">' + Storage.formatCurrency(totalBorrowed) + '</span></div>';
        html += '<div class="eligibility-item"><span class="info-label">Outstanding</span><span class="info-value ' + (outstanding > 0 ? 'text-danger' : '') + '">' + Storage.formatCurrency(outstanding) + '</span></div>';

        html += '<div style="border-top:1px solid var(--border-color-light);margin:var(--space-2) 0;"></div>';

        html += '<div class="eligibility-item"><span class="info-label">Eligibility</span>';
        if (isEligible) {
            html += '<span class="eligibility-status eligible">Eligible</span>';
        } else {
            html += '<span class="eligibility-status not-eligible">Not Eligible</span>';
        }
        html += '</div>';

        if (!isEligible) {
            html += '<div style="margin-top:var(--space-2);font-size:var(--font-size-xs);color:var(--text-tertiary);">';
            if (totalSavings < 500) {
                html += 'Minimum savings of ' + Storage.formatCurrency(500) + ' required.';
            }
            if (hasActiveLoan) {
                html += (totalSavings < 500 ? ' ' : '') + 'Clear outstanding loans to apply.';
            }
            html += '</div>';
        }

        html += '</div>';
        container.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Handle Loan Apply Form Submission
       ===================================================== */
    function _handleLoanApplySubmit(e) {
        e.preventDefault();

        var memberId = _getVal('loan-member');
        var amount = _getVal('loan-amount');
        var tenure = _getVal('loan-tenure');
        var interestType = _getVal('loan-interest-type');
        var interestRate = _getVal('loan-interest-rate');
        var purpose = _getVal('loan-purpose').trim();
        var appliedDate = _getVal('loan-applied-date');
        var guarantorId = _getVal('loan-guarantor');
        var remark = _getVal('loan-remark');

        /* Validate */
        var errors = {};

        if (!memberId) errors['loan-member-error'] = 'Please select a member';

        if (!amount || amount === '') {
            errors['loan-amount-error'] = 'Loan amount is required';
        } else if (isNaN(parseFloat(amount)) || parseFloat(amount) < 100) {
            errors['loan-amount-error'] = 'Minimum loan amount is ' + Storage.formatCurrency(100);
        } else if (parseFloat(amount) > 10000000) {
            errors['loan-amount-error'] = 'Amount exceeds maximum limit';
        }

        if (!tenure || tenure === '') {
            errors['loan-tenure-error'] = 'Tenure is required';
        } else if (isNaN(parseInt(tenure)) || parseInt(tenure) < 1) {
            errors['loan-tenure-error'] = 'Minimum tenure is 1 month';
        } else if (parseInt(tenure) > 360) {
            errors['loan-tenure-error'] = 'Maximum tenure is 360 months';
        }

        if (!interestRate || interestRate === '') {
            errors['loan-interest-rate-error'] = 'Interest rate is required';
        } else if (isNaN(parseFloat(interestRate)) || parseFloat(interestRate) < 0) {
            errors['loan-interest-rate-error'] = 'Enter a valid interest rate';
        } else if (parseFloat(interestRate) > 100) {
            errors['loan-interest-rate-error'] = 'Rate cannot exceed 100%';
        }

        if (!purpose) {
            errors['loan-purpose-error'] = 'Purpose is required';
        } else if (purpose.length < 3) {
            errors['loan-purpose-error'] = 'Please provide a valid purpose';
        }

        /* Check for active loans */
        if (memberId && !errors['loan-member-error']) {
            var activeLoans = Storage.getLoansByMember(memberId).filter(function (l) { return l.status === 'approved'; });
            if (activeLoans.length > 0) {
                errors['loan-member-error'] = 'Member has ' + activeLoans.length + ' active loan(s). Clear outstanding loans first.';
            }
        }

        _showErrors(errors);
        if (Object.keys(errors).length > 0) return;

        var submitBtn = document.getElementById('loan-apply-submit-btn');
        if (submitBtn) submitBtn.classList.add('loading');

        setTimeout(function () {
            try {
                var calc = Storage.calculateEMI(
                    parseFloat(amount),
                    parseFloat(interestRate),
                    parseInt(tenure),
                    interestType
                );

                Storage.createLoan({
                    memberId: memberId,
                    amount: parseFloat(amount),
                    tenure: parseInt(tenure),
                    interestType: interestType,
                    interestRate: parseFloat(interestRate),
                    purpose: purpose,
                    appliedDate: appliedDate || Storage.todayString(),
                    guarantorId: guarantorId || '',
                    remark: remark,
                    emiAmount: calc.emi,
                    totalInterest: calc.totalInterest,
                    totalRepayment: calc.totalRepayment
                });

                var member = Storage.getMemberById(memberId);
                var memberName = member ? member.name : 'Unknown';

                Storage.addAuditLog({
                    type: 'create',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Loan application submitted',
                    details: memberName + ' applied for ' + Storage.formatCurrency(amount) + ' for ' + tenure + ' months',
                    tab: 'audit-activity'
                });

                Storage.addNotification({
                    type: 'info',
                    title: 'New Loan Application',
                    message: memberName + ' applied for ' + Storage.formatCurrency(amount),
                    link: '#loan-manage'
                });

                Toast.success('Loan application for ' + Storage.formatCurrency(amount) + ' submitted successfully.', 'Application Submitted');

                /* Reset form */
                var formEl = document.getElementById('loan-apply-form');
                if (formEl) formEl.reset();
                _clearLoanApplyErrors();
                _setLoanDateToday();
                _setDefaultInterestRate();
                _renderLoanEligibility('');
                _updateEmiPreview();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Loans: Apply error:', err);
                Toast.error('Failed to submit application. Please try again.', 'Error');
            }

            if (submitBtn) submitBtn.classList.remove('loading');
        }, 400);
    }

    function _clearLoanApplyErrors() {
        _showFieldErr('loan-member-error', '');
        _showFieldErr('loan-amount-error', '');
        _showFieldErr('loan-tenure-error', '');
        _showFieldErr('loan-interest-rate-error', '');
        _showFieldErr('loan-purpose-error', '');
    }

    /* =====================================================
       LOAN MANAGEMENT - Render Table
       ===================================================== */
    function _initLoanManage() {
        _bindLoanManageFilters();
        renderLoanTable();
    }

    function renderLoanTable() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) {
            _renderLoanNoGroupState();
            return;
        }

        var allLoans = Storage.getLoans(groupId);

        /* Apply filters */
        _filteredLoans = allLoans.filter(function (l) {
            if (_statusFilter !== 'all' && l.status !== _statusFilter) return false;

            if (_searchQuery) {
                var q = _searchQuery.toLowerCase();
                var member = Storage.getMemberById(l.memberId);
                var memberName = member ? member.name.toLowerCase() : '';
                return (
                    l.id.toLowerCase().indexOf(q) !== -1 ||
                    memberName.indexOf(q) !== -1 ||
                    l.purpose.toLowerCase().indexOf(q) !== -1 ||
                    Storage.formatCurrency(l.amount).indexOf(q) !== -1
                );
            }
            return true;
        });

        /* Sort: pending first, then by applied date descending */
        _filteredLoans.sort(function (a, b) {
            var statusOrder = { pending: 0, approved: 1, rejected: 2, closed: 3 };
            var aOrder = statusOrder[a.status] !== undefined ? statusOrder[a.status] : 4;
            var bOrder = statusOrder[b.status] !== undefined ? statusOrder[b.status] : 4;
            if (aOrder !== bOrder) return aOrder - bOrder;
            return b.appliedDate.localeCompare(a.appliedDate);
        });

        var totalPages = Math.ceil(_filteredLoans.length / _itemsPerPage) || 1;
        if (_currentPage > totalPages) _currentPage = totalPages;

        var startIdx = (_currentPage - 1) * _itemsPerPage;
        var pageItems = _filteredLoans.slice(startIdx, startIdx + _itemsPerPage);

        var tbody = document.getElementById('loans-tbody');
        if (!tbody) return;

        if (_filteredLoans.length === 0) {
            var isSearch = _searchQuery.length > 0 || _statusFilter !== 'all';
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="9">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-' + (isSearch ? 'search' : 'hand-holding-dollar') + '"></i>' +
                '<p>' + (isSearch ? 'No loans match your search' : 'No loan applications yet') + '</p>' +
                '</div></td></tr>';
            _renderLoanPagination(totalPages);
            return;
        }

        var html = '';
        for (var i = 0; i < pageItems.length; i++) {
            var loan = pageItems[i];
            var member = Storage.getMemberById(loan.memberId);
            var memberName = member ? member.name : 'Unknown';
            var paid = parseFloat(loan.amountPaid) || 0;
            var totalRepay = parseFloat(loan.totalRepayment) || 0;
            var paidPercent = totalRepay > 0 ? Math.min(100, Math.round((paid / totalRepay) * 100)) : 0;
            var shortId = loan.id.length > 12 ? loan.id.substring(loan.id.length - 8) : loan.id;

            html += '<tr>';
            html += '<td><code style="font-size:var(--font-size-xs);color:var(--text-secondary);">' + AppUtils.escapeHtml(shortId) + '</code></td>';
            html += '<td><strong>' + AppUtils.escapeHtml(memberName) + '</strong></td>';
            html += '<td>' + Storage.formatCurrency(loan.amount) + '</td>';
            html += '<td>' + loan.interestRate + '% ' + (loan.interestType === 'reducing' ? 'Red.' : 'Sim.') + '</td>';
            html += '<td>' + Storage.formatCurrency(loan.emiAmount) + '</td>';
            html += '<td>';
            html += '<div style="margin-bottom:2px;">' + Storage.formatCurrency(paid) + '</div>';
            html += '<div style="width:100%;height:4px;background:var(--bg-surface-alt);border-radius:var(--border-radius-full);overflow:hidden;">';
            html += '<div style="width:' + paidPercent + '%;height:100%;background:var(--color-primary);border-radius:var(--border-radius-full);transition:width 0.5s ease;"></div>';
            html += '</div>';
            html += '</td>';
            html += '<td><span class="status-badge ' + loan.status + '">' + _capitalizeFirst(loan.status) + '</span></td>';
            html += '<td>' + Storage.formatDate(loan.appliedDate) + '</td>';
            html += '<td><div class="table-actions">';
            html += _buildLoanActionButtons(loan);
            html += '</div></td>';
            html += '</tr>';
        }

        tbody.innerHTML = html;
        _bindLoanTableActions();
        _renderLoanPagination(totalPages);
    }

    function _renderLoanNoGroupState() {
        var tbody = document.getElementById('loans-tbody');
        if (tbody) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="9">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-people-group"></i>' +
                '<p>Please create and select a group first</p>' +
                '<button class="btn btn-primary btn-sm" onclick="Router.navigate(\'groups\')">Go to Groups</button>' +
                '</div></td></tr>';
        }
    }

    /* =====================================================
       PRIVATE: Build Loan Action Buttons
       ===================================================== */
    function _buildLoanActionButtons(loan) {
        var html = '';

        if (loan.status === 'pending') {
            html += '<button class="table-action-btn approve" data-action="approve-loan" data-loan-id="' + loan.id + '" title="Approve"><i class="fas fa-check-circle"></i></button>';
            html += '<button class="table-action-btn reject" data-action="reject-loan" data-loan-id="' + loan.id + '" title="Reject"><i class="fas fa-times-circle"></i></button>';
        } else if (loan.status === 'approved') {
            html += '<button class="table-action-btn view" data-action="pay-emi" data-loan-id="' + loan.id + '" title="Record Payment"><i class="fas fa-indian-rupee-sign"></i></button>';
            html += '<button class="table-action-btn close-loan" data-action="close-loan" data-loan-id="' + loan.id + '" title="Close Loan"><i class="fas fa-flag-checkered"></i></button>';
            html += '<button class="table-action-btn view" data-action="view-schedule" data-loan-id="' + loan.id + '" title="View Schedule"><i class="fas fa-calendar-days"></i></button>';
        } else if (loan.status === 'closed') {
            html += '<button class="table-action-btn view" data-action="view-schedule" data-loan-id="' + loan.id + '" title="View Schedule"><i class="fas fa-calendar-days"></i></button>';
        }

        html += '<button class="table-action-btn delete" data-action="delete-loan" data-loan-id="' + loan.id + '" title="Delete"><i class="fas fa-trash"></i></button>';

        return html;
    }

    /* =====================================================
       PRIVATE: Bind Loan Table Actions (Delegation)
       ===================================================== */
    function _bindLoanTableActions() {
        var tbody = document.getElementById('loans-tbody');
        if (!tbody) return;

        tbody.removeEventListener('click', _handleLoanTableAction);
        tbody.addEventListener('click', _handleLoanTableAction);
    }

    function _handleLoanTableAction(e) {
        var btn = e.target.closest('[data-action]');
        if (!btn) return;

        var action = btn.getAttribute('data-action');
        var loanId = btn.getAttribute('data-loan-id');

        switch (action) {
            case 'approve-loan':
                approveLoan(loanId);
                break;
            case 'reject-loan':
                rejectLoan(loanId);
                break;
            case 'pay-emi':
                openEmiEntryForm(loanId);
                break;
            case 'close-loan':
                closeLoan(loanId);
                break;
            case 'view-schedule':
                viewLoanSchedule(loanId);
                break;
            case 'delete-loan':
                deleteLoan(loanId);
                break;
        }
    }

    /* =====================================================
       PRIVATE: Loan Management Filters
       ===================================================== */
    function _bindLoanManageFilters() {
        var statusFilterEl = document.getElementById('loan-status-filter');
        if (statusFilterEl) {
            statusFilterEl.addEventListener('change', function () {
                _statusFilter = this.value;
                _currentPage = 1;
                renderLoanTable();
            });
        }

        var searchInput = document.getElementById('loan-search');
        if (searchInput) {
            var timer = null;
            searchInput.addEventListener('input', function () {
                var self = this;
                clearTimeout(timer);
                timer = setTimeout(function () {
                    _searchQuery = self.value.trim();
                    _currentPage = 1;
                    renderLoanTable();
                }, 250);
            });
        }

        var resetBtn = document.getElementById('loan-filter-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                _searchQuery = '';
                _statusFilter = 'all';
                _currentPage = 1;
                if (searchInput) searchInput.value = '';
                if (statusFilterEl) statusFilterEl.value = 'all';
                renderLoanTable();
            });
        }
    }

    /* =====================================================
       PRIVATE: Loan Pagination
       ===================================================== */
    function _renderLoanPagination(totalPages) {
        var infoEl = document.getElementById('loans-pagination-info');
        var controlsEl = document.getElementById('loans-pagination-controls');
        if (!infoEl || !controlsEl) return;

        var totalItems = _filteredLoans.length;
        var start = totalItems === 0 ? 0 : (_currentPage - 1) * _itemsPerPage + 1;
        var end = Math.min(_currentPage * _itemsPerPage, totalItems);

        infoEl.textContent = 'Showing ' + start + '-' + end + ' of ' + totalItems;

        if (totalPages <= 1) {
            controlsEl.innerHTML = '';
            return;
        }

        var html = '';
        html += '<button class="page-btn" data-loan-page="prev"' + (_currentPage === 1 ? ' disabled' : '') + '><i class="fas fa-chevron-left"></i></button>';

        var pages = _getPageNums(_currentPage, totalPages);
        for (var i = 0; i < pages.length; i++) {
            if (pages[i] === '...') {
                html += '<span class="page-btn" style="cursor:default;opacity:0.5;">...</span>';
            } else {
                html += '<button class="page-btn' + (pages[i] === _currentPage ? ' active' : '') + '" data-loan-page-num="' + pages[i] + '">' + pages[i] + '</button>';
            }
        }

        html += '<button class="page-btn" data-loan-page="next"' + (_currentPage === totalPages ? ' disabled' : '') + '><i class="fas fa-chevron-right"></i></button>';

        controlsEl.innerHTML = html;
        controlsEl.removeEventListener('click', _handleLoanPaginationClick);
        controlsEl.addEventListener('click', _handleLoanPaginationClick);
    }

    function _getPageNums(current, total) {
        var p = [];
        if (total <= 7) { for (var i = 1; i <= total; i++) p.push(i); return p; }
        p.push(1);
        if (current > 3) p.push('...');
        var s = Math.max(2, current - 1), e = Math.min(total - 1, current + 1);
        for (var j = s; j <= e; j++) p.push(j);
        if (current < total - 2) p.push('...');
        p.push(total);
        return p;
    }

    function _handleLoanPaginationClick(e) {
        var btn = e.target.closest('[data-loan-page-num], [data-loan-page]');
        if (!btn || btn.disabled) return;

        var totalPages = Math.ceil(_filteredLoans.length / _itemsPerPage) || 1;

        if (btn.hasAttribute('data-loan-page-num')) {
            _currentPage = parseInt(btn.getAttribute('data-loan-page-num'), 10);
        } else if (btn.getAttribute('data-loan-page') === 'prev') {
            _currentPage = Math.max(1, _currentPage - 1);
        } else if (btn.getAttribute('data-loan-page') === 'next') {
            _currentPage = Math.min(totalPages, _currentPage + 1);
        }
        renderLoanTable();
    }

    /* =====================================================
       PRIVATE: Approve Loan
       ===================================================== */
    function approveLoan(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';

        ConfirmDialog.show({
            title: 'Approve Loan',
            message: 'Approve loan of ' + Storage.formatCurrency(loan.amount) + ' for ' + AppUtils.escapeHtml(memberName) + '?\n\nEMI: ' + Storage.formatCurrency(loan.emiAmount) + ' for ' + loan.tenure + ' months at ' + loan.interestRate + '% ' + loan.interestType + ' interest.\nTotal Repayment: ' + Storage.formatCurrency(loan.totalRepayment),
            confirmText: 'Approve',
            confirmClass: 'btn btn-success'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.updateLoan(loanId, {
                    status: 'approved',
                    approvedDate: Storage.todayString()
                });

                Storage.addAuditLog({
                    type: 'update',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Loan approved',
                    details: 'Loan ' + loan.id + ' (' + memberName + ') for ' + Storage.formatCurrency(loan.amount) + ' approved',
                    tab: 'audit-activity'
                });

                Storage.addNotification({
                    type: 'success',
                    title: 'Loan Approved',
                    message: 'Loan of ' + Storage.formatCurrency(loan.amount) + ' approved for ' + memberName,
                    link: '#loan-manage'
                });

                Toast.success('Loan approved for ' + memberName + '.', 'Loan Approved');
                renderLoanTable();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }
            } catch (err) {
                console.error('Loans: Approve error:', err);
                Toast.error('Failed to approve loan.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Reject Loan
       ===================================================== */
    function rejectLoan(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';

        ConfirmDialog.show({
            title: 'Reject Loan',
            message: 'Reject loan application of ' + Storage.formatCurrency(loan.amount) + ' from ' + AppUtils.escapeHtml(memberName) + '?',
            confirmText: 'Reject',
            confirmClass: 'btn btn-danger'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.updateLoan(loanId, {
                    status: 'rejected',
                    rejectedDate: Storage.todayString()
                });

                Storage.addAuditLog({
                    type: 'update',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Loan rejected',
                    details: 'Loan ' + loan.id + ' (' + memberName + ') for ' + Storage.formatCurrency(loan.amount) + ' rejected',
                    tab: 'audit-activity'
                });

                Toast.warning('Loan rejected for ' + memberName + '.', 'Loan Rejected');
                renderLoanTable();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }
            } catch (err) {
                console.error('Loans: Reject error:', err);
                Toast.error('Failed to reject loan.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Delete Loan
       ===================================================== */
    function deleteLoan(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';

        var warning = 'Delete loan ' + loan.id + ' (' + AppUtils.escapeHtml(memberName) + ') for ' + Storage.formatCurrency(loan.amount) + '?';
        if (loan.status === 'approved') {
            var paid = parseFloat(loan.amountPaid) || 0;
            warning += '\n\nThis loan has ' + Storage.formatCurrency(paid) + ' in recorded payments. All installment data will be deleted.';
        }
        warning += '\n\nThis action cannot be undone.';

        ConfirmDialog.show({
            title: 'Delete Loan',
            message: warning,
            confirmText: 'Delete Loan',
            confirmClass: 'btn btn-danger'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.deleteLoan(loanId);

                Storage.addAuditLog({
                    type: 'delete',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Loan deleted',
                    details: 'Loan ' + loan.id + ' (' + memberName + ') permanently deleted',
                    tab: 'audit-deleted'
                });

                Toast.success('Loan deleted.', 'Loan Deleted');
                renderLoanTable();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }
            } catch (err) {
                console.error('Loans: Delete error:', err);
                Toast.error('Failed to delete loan.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Close Loan Manually
       ===================================================== */
    function closeLoan(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';
        var outstanding = (parseFloat(loan.totalRepayment) || 0) - (parseFloat(loan.amountPaid) || 0);

        ConfirmDialog.show({
            title: 'Close Loan',
            message: 'Close loan of ' + AppUtils.escapeHtml(memberName) + '?\n\nOutstanding balance: ' + Storage.formatCurrency(outstanding) + '\nAmount paid so far: ' + Storage.formatCurrency(loan.amountPaid || 0) + '\n\nClosing will mark this loan as settled.',
            confirmText: 'Close Loan',
            confirmClass: 'btn btn-warning'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.updateLoan(loanId, { status: 'closed', closedDate: Storage.todayString() });

                Storage.addAuditLog({
                    type: 'update',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Loan closed',
                    details: 'Loan ' + loan.id + ' (' + memberName + ') manually closed. Outstanding: ' + Storage.formatCurrency(outstanding),
                    tab: 'audit-activity'
                });

                Toast.success('Loan closed for ' + memberName + '.', 'Loan Closed');
                renderLoanTable();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }
            } catch (err) {
                console.error('Loans: Close error:', err);
                Toast.error('Failed to close loan.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: View Loan Schedule in Modal
       ===================================================== */
    function viewLoanSchedule(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';

        var schedule = Storage.generateEMISchedule(
            loan.amount,
            loan.interestRate,
            loan.tenure,
            loan.interestType
        );

        var installments = Storage.getInstallments(loanId) || [];
        var paidCount = installments.length;

        var html = '';
        html += '<div style="margin-bottom:var(--space-4);">';
        html += '<p style="font-size:var(--font-size-sm);color:var(--text-secondary);"><strong>Member:</strong> ' + AppUtils.escapeHtml(memberName) + '</p>';
        html += '<p style="font-size:var(--font-size-sm);color:var(--text-secondary);"><strong>Amount:</strong> ' + Storage.formatCurrency(loan.amount) + ' | <strong>EMI:</strong> ' + Storage.formatCurrency(loan.emiAmount) + ' | <strong>Type:</strong> ' + _capitalizeFirst(loan.interestType) + '</p>';
        html += '</div>';

        html += '<div class="table-responsive" style="margin:0;padding:0;">';
        html += '<table class="table table-sm"><thead><tr>';
        html += '<th>Month</th><th>EMI (₹)</th><th>Principal (₹)</th><th>Interest (₹)</th><th>Balance (₹)</th><th>Status</th>';
        html += '</tr></thead><tbody>';

        for (var i = 0; i < schedule.length; i++) {
            var s = schedule[i];
            var isPaid = i < paidCount;
            var rowStyle = isPaid ? '' : 'style="opacity:0.6;"';

            html += '<tr ' + rowStyle + '>';
            html += '<td>' + s.month + '</td>';
            html += '<td>' + Storage.formatCurrency(s.emi) + '</td>';
            html += '<td>' + Storage.formatCurrency(s.principal) + '</td>';
            html += '<td>' + Storage.formatCurrency(s.interest) + '</td>';
            html += '<td>' + Storage.formatCurrency(s.balance) + '</td>';
            html += '<td>' + (isPaid ? '<span class="status-badge active">Paid</span>' : '<span class="status-badge pending">Pending</span>') + '</td>';
            html += '</tr>';
        }

        html += '</tbody></table></div>';

        Modal.open('Loan Schedule - ' + memberName, html, '');
    }

    /* =====================================================
       PRIVATE: Open EMI Entry Form Modal
       ===================================================== */
    function openEmiEntryForm(loanId) {
        var loan = Storage.getLoanById(loanId);
        if (!loan) { Toast.error('Loan not found.', 'Error'); return; }

        var member = Storage.getMemberById(loan.memberId);
        var memberName = member ? member.name : 'Unknown';
        var outstanding = (parseFloat(loan.totalRepayment) || 0) - (parseFloat(loan.amountPaid) || 0);
        var installments = Storage.getInstallments(loanId) || [];

        var template = document.getElementById('tmpl-installment-form');
        if (!template) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        Modal.open('Record EMI Payment', content, '');

        /* Fill info box */
        var infoBox = document.getElementById('installment-info-box');
        if (infoBox) {
            infoBox.innerHTML =
                '<div class="info-row"><span class="info-label">Member</span><span class="info-value">' + AppUtils.escapeHtml(memberName) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Loan Amount</span><span class="info-value">' + Storage.formatCurrency(loan.amount) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Monthly EMI</span><span class="info-value text-primary" style="font-weight:var(--font-weight-bold);">' + Storage.formatCurrency(loan.emiAmount) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Paid So Far</span><span class="info-value">' + Storage.formatCurrency(loan.amountPaid || 0) + ' (' + installments.length + ' installments)</span></div>' +
                '<div class="info-row"><span class="info-label">Outstanding</span><span class="info-value text-danger" style="font-weight:var(--font-weight-bold);">' + Storage.formatCurrency(outstanding) + '</span></div>';
        }

        /* Set hidden fields */
        _setVal('installment-form-loan-id', loanId);

        /* Set defaults */
        var amountEl = document.getElementById('installment-form-amount');
        if (amountEl) amountEl.value = loan.emiAmount;

        var dateEl = document.getElementById('installment-form-date');
        if (dateEl && !dateEl.value) dateEl.value = Storage.todayString();

        /* Bind events */
        _bindInstallmentFormEvents(loan);
    }

    /* =====================================================
       PRIVATE: Bind Installment Form Events
       ===================================================== */
    function _bindInstallmentFormEvents(loan) {
        var form = document.getElementById('installment-form');
        if (!form) return;

        var cancelBtn = document.getElementById('installment-form-cancel');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function () { Modal.close(); });
        }

        _bindFieldValidate('installment-form-amount', 'installment-form-amount-error', function (val) {
            if (!val || val === '') return 'Amount is required';
            var num = parseFloat(val);
            if (isNaN(num) || num <= 0) return 'Enter a valid positive amount';
            var outstanding = (parseFloat(loan.totalRepayment) || 0) - (parseFloat(loan.amountPaid) || 0);
            if (num > outstanding + 1) return 'Amount exceeds outstanding balance of ' + Storage.formatCurrency(outstanding);
            return '';
        });

        _bindFieldValidate('installment-form-date', 'installment-form-date-error', function (val) {
            if (!val) return 'Date is required';
            if (isNaN(new Date(val).getTime())) return 'Enter a valid date';
            if (new Date(val) > new Date()) return 'Date cannot be in the future';
            return '';
        });

        form.removeEventListener('submit', _handleInstallmentSubmit);
        form.addEventListener('submit', function (e) {
            _handleInstallmentSubmit(e, loan);
        });
    }

    /* =====================================================
       PRIVATE: Handle Installment Form Submission
       ===================================================== */
    function _handleInstallmentSubmit(e, loan) {
        e.preventDefault();

        var loanId = _getVal('installment-form-loan-id');
        var amount = _getVal('installment-form-amount');
        var date = _getVal('installment-form-date');
        var mode = _getVal('installment-form-mode');
        var remark = _getVal('installment-form-remark');

        var errors = {};

        if (!amount || parseFloat(amount) <= 0) {
            errors['installment-form-amount-error'] = 'Enter a valid positive amount';
        } else {
            var outstanding = (parseFloat(loan.totalRepayment) || 0) - (parseFloat(loan.amountPaid) || 0);
            if (parseFloat(amount) > outstanding + 1) {
                errors['installment-form-amount-error'] = 'Amount exceeds outstanding balance';
            }
        }

        if (!date) {
            errors['installment-form-date-error'] = 'Date is required';
        } else if (isNaN(new Date(date).getTime())) {
            errors['installment-form-date-error'] = 'Enter a valid date';
        }

        _showErrors(errors);
        if (Object.keys(errors).length > 0) return;

        var submitBtn = document.getElementById('installment-form-submit');
        if (submitBtn) submitBtn.classList.add('loading');

        setTimeout(function () {
            try {
                /* Calculate principal and interest parts */
                var totalRepayment = parseFloat(loan.totalRepayment) || 0;
                var totalInterest = parseFloat(loan.totalInterest) || 0;
                var principalAmount = parseFloat(loan.amount) || 0;
                var paymentAmount = parseFloat(amount);
                var interestPart = 0;
                var principalPart = paymentAmount;

                if (totalInterest > 0) {
                    interestPart = (paymentAmount / totalRepayment) * totalInterest;
                    principalPart = paymentAmount - interestPart;
                }

                Storage.createInstallment({
                    loanId: loanId,
                    memberId: loan.memberId,
                    amount: paymentAmount,
                    principalPart: Math.max(0, principalPart),
                    interestPart: Math.max(0, interestPart),
                    date: date,
                    mode: mode,
                    remark: remark
                });

                var member = Storage.getMemberById(loan.memberId);
                var memberName = member ? member.name : 'Unknown';

                /* Check if loan should auto-close */
                var updatedLoan = Storage.getLoanById(loanId);
                var isClosed = updatedLoan && updatedLoan.status === 'closed';

                Storage.addAuditLog({
                    type: 'create',
                    user: AppUtils.getCurrentUsername(),
                    action: 'EMI payment recorded',
                    details: memberName + ' - ' + Storage.formatCurrency(paymentAmount) + ' on ' + Storage.formatDate(date) + (isClosed ? ' (Loan closed)' : ''),
                    tab: 'audit-activity'
                });

                if (isClosed) {
                    Storage.addNotification({
                        type: 'success',
                        title: 'Loan Fully Repaid',
                        message: memberName + ' has completed loan repayment of ' + Storage.formatCurrency(principalAmount),
                        link: '#loan-manage'
                    });
                }

                Toast.success(
                    'EMI of ' + Storage.formatCurrency(paymentAmount) + ' recorded for ' + memberName + '.' + (isClosed ? ' Loan closed!' : ''),
                    'Payment Recorded'
                );

                Modal.close();
                renderLoanTable();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Loans: Installment error:', err);
                Toast.error('Failed to record payment.', 'Error');
            }

            if (submitBtn) submitBtn.classList.remove('loading');
        }, 300);
    }

    /* =====================================================
       EMI CALCULATOR PAGE
       ===================================================== */
    function _initEmiCalculator() {
        _setEmiDefaults();
        _bindEmiCalcEvents();
    }

    function _setEmiDefaults() {
        var principalEl = document.getElementById('emi-principal');
        var rateEl = document.getElementById('emi-rate');
        var tenureEl = document.getElementById('emi-tenure');

        if (principalEl && !principalEl.value) principalEl.value = '50000';
        if (rateEl && !rateEl.value) rateEl.value = Storage.getSettings().interestRate || 12;
        if (tenureEl && !tenureEl.value) tenureEl.value = 12;
    }

    function _bindEmiCalcEvents() {
        var calcBtn = document.getElementById('emi-calculate-btn');
        if (calcBtn) {
            calcBtn.addEventListener('click', _calculateEmi);
        }

        /* Live calculation on input */
        var fields = ['emi-principal', 'emi-rate', 'emi-tenure', 'emi-type'];
        for (var i = 0; i < fields.length; i++) {
            (function (fieldId) {
                var el = document.getElementById(fieldId);
                if (el) {
                    el.addEventListener('input', function () { _calculateEmi(); });
                }
            })(fields[i]);
        }
    }

    function _calculateEmi() {
        var principal = parseFloat(_getVal('emi-principal')) || 0;
        var rate = parseFloat(_getVal('emi-rate')) || 0;
        var tenure = parseInt(_getVal('emi-tenure')) || 0;
        var type = _getVal('emi-type') || 'reducing';

        var monthlyEl = document.getElementById('emi-result-monthly');
        var principalEl = document.getElementById('emi-result-principal');
        var interestEl = document.getElementById('emi-result-total-interest');
        var totalEl = document.getElementById('emi-result-total-payment');
        var scheduleCard = document.getElementById('emi-schedule-card');
        var scheduleTbody = document.getElementById('emi-schedule-tbody');

        if (principal <= 0 || rate < 0 || tenure <= 0) {
            if (monthlyEl) monthlyEl.textContent = Storage.formatCurrency(0);
            if (principalEl) principalEl.textContent = Storage.formatCurrency(0);
            if (interestEl) interestEl.textContent = Storage.formatCurrency(0);
            if (totalEl) totalEl.textContent = Storage.formatCurrency(0);
            if (scheduleCard) scheduleCard.style.display = 'none';
            return;
        }

        var calc = Storage.calculateEMI(principal, rate, tenure, type);

        if (monthlyEl) monthlyEl.textContent = Storage.formatCurrency(calc.emi);
        if (principalEl) principalEl.textContent = Storage.formatCurrency(principal);
        if (interestEl) {
            interestEl.textContent = Storage.formatCurrency(calc.totalInterest);
            interestEl.className = 'emi-detail-value emi-interest';
        }
        if (totalEl) totalEl.textContent = Storage.formatCurrency(calc.totalRepayment);

        /* Generate schedule */
        var schedule = Storage.generateEMISchedule(principal, rate, tenure, type);
        _emiScheduleData = schedule;

        if (scheduleCard && scheduleTbody) {
            scheduleCard.style.display = '';

            var html = '';
            for (var i = 0; i < schedule.length; i++) {
                var s = schedule[i];
                html +=
                    '<tr>' +
                    '<td>' + s.month + '</td>' +
                    '<td>' + Storage.formatCurrency(s.emi) + '</td>' +
                    '<td>' + Storage.formatCurrency(s.principal) + '</td>' +
                    '<td>' + Storage.formatCurrency(s.interest) + '</td>' +
                    '<td>' + Storage.formatCurrency(s.balance) + '</td>' +
                    '</tr>';
            }
            scheduleTbody.innerHTML = html;
        }
    }

    /* =====================================================
       LOAN HISTORY PAGE
       ===================================================== */
    function _initLoanHistory() {
        _populateHistoryMemberSelect();
        _setHistoryDefaultDates();
        _bindHistoryEvents();
        _loadLoanHistory();
    }

    function _populateHistoryMemberSelect() {
        var selectEl = document.getElementById('history-member-select');
        if (!selectEl) return;

        var groupId = Storage.getActiveGroupId();
        var members = Storage.getMembers(groupId);

        var html = '<option value="">-- All Members --</option>';
        for (var i = 0; i < members.length; i++) {
            html += '<option value="' + members[i].id + '">' + AppUtils.escapeHtml(members[i].name) + '</option>';
        }
        selectEl.innerHTML = html;
    }

    function _setHistoryDefaultDates() {
        var fromEl = document.getElementById('history-from-date');
        var toEl = document.getElementById('history-to-date');

        if (toEl && !toEl.value) {
            toEl.value = Storage.todayString();
        }

        if (fromEl && !fromEl.value) {
            var d = new Date();
            d.setMonth(d.getMonth() - 1);
            fromEl.value = d.toISOString().split('T')[0];
        }
    }

    function _bindHistoryEvents() {
        var filterBtn = document.getElementById('history-filter-btn');
        if (filterBtn) {
            filterBtn.addEventListener('click', function () {
                _loadLoanHistory();
            });
        }
    }

    function _loadLoanHistory() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) return;

        var memberId = _getVal('history-member-select');
        var fromDate = _getVal('history-from-date');
        var toDate = _getVal('history-to-date');

        var entries = [];

        /* Get all loans for this group */
        var loans = Storage.getLoans(groupId);
        var filteredLoans = loans;

        if (memberId) {
            filteredLoans = loans.filter(function (l) { return l.memberId === memberId; });
        }

        /* Loan applications */
        for (var i = 0; i < filteredLoans.length; i++) {
            var l = filteredLoans[i];
            var member = Storage.getMemberById(l.memberId);
            var dateMatch = true;

            if (fromDate && l.appliedDate < fromDate) dateMatch = false;
            if (toDate && l.appliedDate > toDate) dateMatch = false;

            if (dateMatch) {
                entries.push({
                    date: l.appliedDate,
                    loanId: l.id,
                    member: member ? member.name : 'Unknown',
                    type: 'Application',
                    amount: parseFloat(l.amount) || 0,
                    outstanding: 0,
                    remark: l.status + ' - ' + l.purpose
                });
            }

            /* Status change entries */
            if (l.approvedDate) {
                var appDateMatch = true;
                if (fromDate && l.approvedDate < fromDate) appDateMatch = false;
                if (toDate && l.approvedDate > toDate) appDateMatch = false;
                if (appDateMatch) {
                    entries.push({
                        date: l.approvedDate,
                        loanId: l.id,
                        member: member ? member.name : 'Unknown',
                        type: 'Approved',
                        amount: parseFloat(l.amount) || 0,
                        outstanding: parseFloat(l.totalRepayment) || 0,
                        remark: 'Loan approved at ' + l.interestRate + '% ' + l.interestType
                    });
                }
            }
        }

        /* Installment entries */
        var allInstallments = Storage.getInstallments() || [];
        var filteredInstallments = allInstallments.filter(function (inst) {
            if (inst.groupId !== groupId) return false;
            if (memberId && inst.memberId !== memberId) return false;
            if (fromDate && inst.date < fromDate) return false;
            if (toDate && inst.date > toDate) return false;
            return true;
        });

        for (var j = 0; j < filteredInstallments.length; j++) {
            var inst = filteredInstallments[j];
            var instLoan = Storage.getLoanById(inst.loanId);
            var instMember = Storage.getMemberById(inst.memberId);
            var instOutstanding = 0;

            if (instLoan) {
                instOutstanding = (parseFloat(instLoan.totalRepayment) || 0) - (parseFloat(instLoan.amountPaid) || 0);
                if (instOutstanding < 0) instOutstanding = 0;
            }

            entries.push({
                date: inst.date,
                loanId: inst.loanId || '',
                member: instMember ? instMember.name : 'Unknown',
                type: 'EMI Payment',
                amount: parseFloat(inst.amount) || 0,
                outstanding: instOutstanding,
                remark: inst.remark || inst.mode
            });
        }

        /* Sort by date descending */
        entries.sort(function (a, b) {
            return b.date.localeCompare(a.date) || (b.loanId || '').localeCompare(a.loanId || '');
        });

        /* Render */
        var tbody = document.getElementById('loan-history-tbody');
        if (!tbody) return;

        if (entries.length === 0) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="7">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-clock-rotate-left"></i>' +
                '<p>No loan history found</p>' +
                '</div></td></tr>';
            return;
        }

        var html = '';
        for (var k = 0; k < entries.length; k++) {
            var entry = entries[k];
            var shortId = entry.loanId.length > 10 ? '...' + entry.loanId.substring(entry.loanId.length - 7) : entry.loanId;

            var amountHtml = '';
            if (entry.type === 'Application') {
                amountHtml = '<span class="amount-credit">' + Storage.formatCurrency(entry.amount) + '</span>';
            } else if (entry.type === 'Approved') {
                amountHtml = '<span class="text-info" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(entry.amount) + '</span>';
            } else {
                amountHtml = '<span class="amount-credit">' + Storage.formatCurrency(entry.amount) + '</span>';
            }

            html +=
                '<tr>' +
                '<td>' + Storage.formatDate(entry.date) + '</td>' +
                '<td><code style="font-size:var(--font-size-xs);color:var(--text-secondary);">' + AppUtils.escapeHtml(shortId) + '</code></td>' +
                '<td>' + AppUtils.escapeHtml(entry.member) + '</td>' +
                '<td>' + AppUtils.escapeHtml(entry.type) + '</td>' +
                '<td>' + amountHtml + '</td>' +
                '<td>' + (entry.outstanding > 0 ? Storage.formatCurrency(entry.outstanding) : '-') + '</td>' +
                '<td style="font-size:var(--font-size-xs);color:var(--text-secondary);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + AppUtils.escapeHtml(entry.remark) + '">' + AppUtils.escapeHtml(entry.remark) + '</td>' +
                '</tr>';
        }

        tbody.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Listen to Route Changes
       ===================================================== */
    function _initRouteListeners() {
        document.addEventListener('route:change', function (e) {
            switch (e.detail.page) {
                case 'loan-apply':
                    _initLoanApply();
                    break;
                case 'loan-manage':
                    _initLoanManage();
                    break;
                case 'loan-emi':
                    _initEmiCalculator();
                    _calculateEmi();
                    break;
                case 'loan-history':
                    _initLoanHistory();
                    break;
            }
        });
    }

    /* =====================================================
       PRIVATE: Listen to Group Changes
       ===================================================== */
    function _initGroupChangeListener() {
        var selectEl = document.getElementById('active-group-select');
        if (selectEl) {
            selectEl.addEventListener('change', function () {
                if (typeof Router !== 'undefined') {
                    if (Router.isPage('loan-manage')) {
                        _currentPage = 1;
                        _searchQuery = '';
                        _statusFilter = 'all';
                        renderLoanTable();
                    }
                }
            });
        }
    }

    /* =====================================================
       PRIVATE: Utility - Capitalize First Letter
       ===================================================== */
    function _capitalizeFirst(str) {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    /* =====================================================
       PRIVATE: Get/Set Field Value Helpers
       ===================================================== */
    function _getVal(id) {
        var el = document.getElementById(id);
        return el ? el.value : '';
    }

    /* Update safe check helper */
    function _setVal(id, value) {
        var el = document.getElementById(id);
        if (el) el.value = value != null ? value : '';
    }

    /* =====================================================
       PRIVATE: Field Validation Helper
       ===================================================== */
    function _bindFieldValidate(fieldId, errorId, validatorFn) {
        var field = document.getElementById(fieldId);
        if (!field) return;

        field.addEventListener('blur', function () {
            var error = validatorFn(this.value);
            if (errorId) _showFieldErr(errorId, error);
            if (error) {
                this.classList.add('error');
                this.classList.remove('success');
            } else if (this.value.trim()) {
                this.classList.remove('error');
                this.classList.add('success');
            }
        });

        field.addEventListener('input', function () {
            if (errorId) _showFieldErr(errorId, '');
            this.classList.remove('error');
        });
    }

    function _showFieldErr(errorId, message) {
        var el = document.getElementById(errorId);
        if (!el) return;
        el.textContent = message;
        if (message) {
            el.classList.add('visible');
        } else {
            el.classList.remove('visible');
        }
    }

    function _showErrors(errorsObj) {
        var keys = Object.keys(errorsObj);
        for (var i = 0; i < keys.length; i++) {
            _showFieldErr(keys[i], errorsObj[keys[i]]);
        }
    }

    /* =====================================================
       PUBLIC: Initialize Loans Module
       ===================================================== */
    function init() {
        _initRouteListeners();
        _initGroupChangeListener();

        /* If a loan page is already visible, initialize it */
        if (typeof Router !== 'undefined') {
            if (Router.isPage('loan-apply')) _initLoanApply();
            if (Router.isPage('loan-manage')) _initLoanManage();
            if (Router.isPage('loan-emi')) { _initEmiCalculator(); _calculateEmi(); }
            if (Router.isPage('loan-history')) _initLoanHistory();
        }
    }

    /* =====================================================
       PUBLIC: Get Loan Options for Dropdowns (used by other modules)
       ===================================================== */
    function getActiveLoanOptions(memberId) {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) return '<option value="">-- No Group --</option>';

        var loans = Storage.getLoans(groupId).filter(function (l) {
            return l.status === 'approved';
        });

        if (memberId) {
            loans = loans.filter(function (l) { return l.memberId === memberId; });
        }

        if (loans.length === 0) {
            return '<option value="">-- No Active Loans --</option>';
        }

        var html = '<option value="">-- Select Loan --</option>';
        for (var i = 0; i < loans.length; i++) {
            var l = loans[i];
            var m = Storage.getMemberById(l.memberId);
            var shortId = l.id.length > 12 ? l.id.substring(l.id.length - 8) : l.id;
            html += '<option value="' + l.id + '">' + AppUtils.escapeHtml(m ? m.name : 'Unknown') + ' (' + shortId + ') - ' + Storage.formatCurrency(l.amount) + '</option>';
        }
        return html;
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        renderLoanTable: renderLoanTable,
        approveLoan: approveLoan,
        rejectLoan: rejectLoan,
        deleteLoan: deleteLoan,
        closeLoan: closeLoan,
        openEmiEntryForm: openEmiEntryForm,
        getActiveLoanOptions: getActiveLoanOptions
    };

})();