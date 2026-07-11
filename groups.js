
/* =====================================================
   BachatGatPro - Groups Module
   groups.js - Complete group management CRUD
   Depends on: storage.js, auth.js, router.js, app.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Groups = (function () {
    'use strict';

    /* ---- Pagination State ---- */
    var _currentPage = 1;
    var _itemsPerPage = 10;
    var _filteredGroups = [];
    var _searchQuery = '';

    /* =====================================================
       PRIVATE: Render Groups Table
       ===================================================== */
    function render() {
        var groupId = Storage.getActiveGroupId();
        var allGroups = Storage.getGroups();

        /* Apply search filter */
        _filteredGroups = allGroups.filter(function (g) {
            if (!_searchQuery) return true;
            var q = _searchQuery.toLowerCase();
            return (
                g.name.toLowerCase().indexOf(q) !== -1 ||
                g.president.toLowerCase().indexOf(q) !== -1 ||
                g.secretary.toLowerCase().indexOf(q) !== -1 ||
                (g.address && g.address.toLowerCase().indexOf(q) !== -1)
            );
        });

        /* Sort: active first, then by creation date descending */
        _filteredGroups.sort(function (a, b) {
            if (a.status === 'active' && b.status !== 'active') return -1;
            if (a.status !== 'active' && b.status === 'active') return 1;
            return b.createdAt.localeCompare(a.createdAt);
        });

        /* Reset page if needed */
        var totalPages = Math.ceil(_filteredGroups.length / _itemsPerPage) || 1;
        if (_currentPage > totalPages) _currentPage = totalPages;

        /* Get page slice */
        var startIdx = (_currentPage - 1) * _itemsPerPage;
        var pageItems = _filteredGroups.slice(startIdx, startIdx + _itemsPerPage);

        var tbody = document.getElementById('groups-tbody');
        if (!tbody) return;

        if (_filteredGroups.length === 0) {
            var isSearch = _searchQuery.length > 0;
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="8">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-' + (isSearch ? 'search' : 'people-group') + '"></i>' +
                '<p>' + (isSearch ? 'No groups match your search' : 'No groups created yet') + '</p>' +
                (isSearch ? '' : '<button class="btn btn-primary btn-sm" id="add-group-btn-empty">Create Your First Group</button>') +
                '</div></td></tr>';

            /* Bind empty state button */
            var emptyBtn = document.getElementById('add-group-btn-empty');
            if (emptyBtn) {
                emptyBtn.addEventListener('click', function () {
                    openCreateForm();
                });
            }

            _renderPagination(totalPages);
            return;
        }

        var html = '';
        for (var i = 0; i < pageItems.length; i++) {
            var g = pageItems[i];
            var memberCount = Storage.getMembers(g.id).length;
            var isActive = g.status === 'active';

            html +=
                '<tr>' +
                '<td><strong>' + AppUtils.escapeHtml(g.name) + '</strong></td>' +
                '<td>' + AppUtils.escapeHtml(g.president) + '</td>' +
                '<td>' + AppUtils.escapeHtml(g.secretary) + '</td>' +
                '<td>' +
                '<span style="font-weight:var(--font-weight-semibold);">' + memberCount + '</span>' +
                (g.maxMembers ? ' / ' + g.maxMembers : '') +
                '</td>' +
                '<td>' + Storage.formatCurrency(g.monthlySavings) + '</td>' +
                '<td><span class="status-badge ' + g.status + '">' +
                (isActive ? 'Active' : 'Inactive') +
                '</span></td>' +
                '<td>' + Storage.formatDate(g.createdAt) + '</td>' +
                '<td><div class="table-actions">' +
                _buildActionButtons(g) +
                '</div></td>' +
                '</tr>';
        }

        tbody.innerHTML = html;

        /* Bind action buttons */
        _bindTableActions();

        /* Render pagination */
        _renderPagination(totalPages);
    }

    /* =====================================================
       PRIVATE: Build Action Buttons HTML
       ===================================================== */
    function _buildActionButtons(group) {
        var html = '';
        var isActive = group.status === 'active';

        html += '<button class="table-action-btn edit" data-action="edit-group" data-group-id="' + group.id + '" title="Edit Group"><i class="fas fa-pen"></i></button>';

        if (isActive) {
            html += '<button class="table-action-btn reject" data-action="deactivate-group" data-group-id="' + group.id + '" title="Deactivate Group"><i class="fas fa-ban"></i></button>';
        } else {
            html += '<button class="table-action-btn approve" data-action="activate-group" data-group-id="' + group.id + '" title="Activate Group"><i class="fas fa-check-circle"></i></button>';
        }

        html += '<button class="table-action-btn delete" data-action="delete-group" data-group-id="' + group.id + '" title="Delete Group"><i class="fas fa-trash"></i></button>';

        return html;
    }

    /* =====================================================
       PRIVATE: Bind Table Action Buttons (Event Delegation)
       ===================================================== */
    function _bindTableActions() {
        var tbody = document.getElementById('groups-tbody');
        if (!tbody) return;

        tbody.removeEventListener('click', _handleTableAction);
        tbody.addEventListener('click', _handleTableAction);
    }

    function _handleTableAction(e) {
        var btn = e.target.closest('[data-action]');
        if (!btn) return;

        var action = btn.getAttribute('data-action');
        var groupId = btn.getAttribute('data-group-id');

        switch (action) {
            case 'edit-group':
                openEditForm(groupId);
                break;
            case 'delete-group':
                deleteGroup(groupId);
                break;
            case 'activate-group':
                toggleGroupStatus(groupId, 'active');
                break;
            case 'deactivate-group':
                toggleGroupStatus(groupId, 'inactive');
                break;
        }
    }

    /* =====================================================
       PRIVATE: Pagination Rendering
       ===================================================== */
    function _renderPagination(totalPages) {
        var infoEl = document.getElementById('groups-pagination-info');
        var controlsEl = document.getElementById('groups-pagination-controls');

        /* Groups table doesn't have pagination HTML in index.html,
           so we create it dynamically if not present */
        var tableParent = document.querySelector('#groups-table').closest('.card-body');
        if (!tableParent) return;

        var existingPagination = tableParent.querySelector('.table-pagination');
        if (!existingPagination) {
            var pagDiv = document.createElement('div');
            pagDiv.className = 'table-pagination';
            pagDiv.id = 'groups-pagination';
            pagDiv.innerHTML =
                '<div class="pagination-info" id="groups-pagination-info"></div>' +
                '<div class="pagination-controls" id="groups-pagination-controls"></div>';
            tableParent.appendChild(pagDiv);
            infoEl = document.getElementById('groups-pagination-info');
            controlsEl = document.getElementById('groups-pagination-controls');
        }

        if (!infoEl || !controlsEl) return;

        var totalItems = _filteredGroups.length;
        var start = totalItems === 0 ? 0 : (_currentPage - 1) * _itemsPerPage + 1;
        var end = Math.min(_currentPage * _itemsPerPage, totalItems);

        infoEl.textContent = 'Showing ' + start + '-' + end + ' of ' + totalItems;

        if (totalPages <= 1) {
            controlsEl.innerHTML = '';
            return;
        }

        var html = '';

        /* Previous button */
        html += '<button class="page-btn" data-page-action="prev"' + (_currentPage === 1 ? ' disabled' : '') + '><i class="fas fa-chevron-left"></i></button>';

        /* Page numbers */
        var pages = _getPageNumbers(_currentPage, totalPages);
        for (var i = 0; i < pages.length; i++) {
            if (pages[i] === '...') {
                html += '<span class="page-btn" style="cursor:default;opacity:0.5;">...</span>';
            } else {
                html += '<button class="page-btn' + (pages[i] === _currentPage ? ' active' : '') + '" data-page-num="' + pages[i] + '">' + pages[i] + '</button>';
            }
        }

        /* Next button */
        html += '<button class="page-btn" data-page-action="next"' + (_currentPage === totalPages ? ' disabled' : '') + '><i class="fas fa-chevron-right"></i></button>';

        controlsEl.innerHTML = html;

        /* Bind pagination clicks */
        controlsEl.removeEventListener('click', _handlePaginationClick);
        controlsEl.addEventListener('click', _handlePaginationClick);
    }

    function _getPageNumbers(current, total) {
        var pages = [];
        if (total <= 7) {
            for (var i = 1; i <= total; i++) pages.push(i);
            return pages;
        }

        pages.push(1);

        if (current > 3) pages.push('...');

        var start = Math.max(2, current - 1);
        var end = Math.min(total - 1, current + 1);

        for (var j = start; j <= end; j++) pages.push(j);

        if (current < total - 2) pages.push('...');

        pages.push(total);

        return pages;
    }

    function _handlePaginationClick(e) {
        var btn = e.target.closest('[data-page-num], [data-page-action]');
        if (!btn) return;
        if (btn.disabled) return;

        var totalPages = Math.ceil(_filteredGroups.length / _itemsPerPage) || 1;

        if (btn.hasAttribute('data-page-num')) {
            _currentPage = parseInt(btn.getAttribute('data-page-num'));
        } else if (btn.getAttribute('data-page-action') === 'prev') {
            _currentPage = Math.max(1, _currentPage - 1);
        } else if (btn.getAttribute('data-page-action') === 'next') {
            _currentPage = Math.min(totalPages, _currentPage + 1);
        }

        render();
    }

    /* =====================================================
       PRIVATE: Open Create Group Form in Modal
       ===================================================== */
    function openCreateForm() {
        var template = document.getElementById('tmpl-group-form');
        if (!template) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        Modal.open('Create New Group', content, '');

        /* Bind form events after modal content is in DOM */
        _bindGroupFormEvents(null);
    }

    /* =====================================================
       PRIVATE: Open Edit Group Form in Modal
       ===================================================== */
    function openEditForm(groupId) {
        var group = Storage.getGroupById(groupId);
        if (!group) {
            Toast.error('Group not found.', 'Error');
            return;
        }

        var template = document.getElementById('tmpl-group-form');
        if (!template) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        Modal.open('Edit Group', content, '');

        /* Populate form with existing data */
        _populateGroupForm(group);

        /* Bind form events */
        _bindGroupFormEvents(group);
    }

    /* =====================================================
       PRIVATE: Populate Group Form with Data
       ===================================================== */
    function _populateGroupForm(group) {
        _setFieldValue('group-form-id', group.id);
        _setFieldValue('group-form-name', group.name);
        _setFieldValue('group-form-president', group.president);
        _setFieldValue('group-form-secretary', group.secretary);
        _setFieldValue('group-form-monthly-savings', group.monthlySavings);
        _setFieldValue('group-form-max-members', group.maxMembers || '');
        _setFieldValue('group-form-address', group.address || '');
        _setFieldValue('group-form-status', group.status || 'active');
    }

    function _setFieldValue(id, value) {
        var el = document.getElementById(id);
        if (el) el.value = value != null ? value : '';
    }

    function _getFieldValue(id) {
        var el = document.getElementById(id);
        return el ? el.value : '';
    }

    /* =====================================================
       PRIVATE: Bind Group Form Events
       ===================================================== */
    function _bindGroupFormEvents(existingGroup) {
        var form = document.getElementById('group-form');
        if (!form) return;

        /* Cancel button */
        var cancelBtn = document.getElementById('group-form-cancel');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function () {
                Modal.close();
            });
        }

        /* Real-time validation */
        _bindFieldValidation('group-form-name', 'group-form-name-error', function (val) {
            if (!val.trim()) return 'Group name is required';
            if (val.trim().length < 2) return 'Name must be at least 2 characters';
            if (val.trim().length > 100) return 'Name must not exceed 100 characters';
            /* Check uniqueness */
            var existing = Storage.getGroups().find(function (g) {
                return g.name.toLowerCase() === val.trim().toLowerCase() && g.id !== (existingGroup ? existingGroup.id : '');
            });
            if (existing) return 'A group with this name already exists';
            return '';
        });

        _bindFieldValidation('group-form-president', 'group-form-president-error', function (val) {
            if (!val.trim()) return 'President name is required';
            if (val.trim().length < 2) return 'Name must be at least 2 characters';
            return '';
        });

        _bindFieldValidation('group-form-secretary', 'group-form-secretary-error', function (val) {
            if (!val.trim()) return 'Secretary name is required';
            if (val.trim().length < 2) return 'Name must be at least 2 characters';
            return '';
        });

        _bindFieldValidation('group-form-monthly-savings', 'group-form-monthly-savings-error', function (val) {
            if (!val || val === '') return 'Monthly savings amount is required';
            var num = parseFloat(val);
            if (isNaN(num)) return 'Please enter a valid number';
            if (num < 0) return 'Amount cannot be negative';
            return '';
        });

        _bindFieldValidation('group-form-max-members', null, function (val) {
            if (val && val !== '') {
                var num = parseInt(val);
                if (isNaN(num)) return 'Please enter a valid number';
                if (num < 1) return 'Must be at least 1';
                if (num > 100) return 'Maximum 100 members';
            }
            return '';
        });

        /* Form submit */
        form.removeEventListener('submit', _handleGroupFormSubmit);
        form.addEventListener('submit', function (e) {
            _handleGroupFormSubmit(e, existingGroup);
        });
    }

    /* =====================================================
       PRIVATE: Field Validation Helper
       ===================================================== */
    function _bindFieldValidation(fieldId, errorId, validatorFn) {
        var field = document.getElementById(fieldId);
        if (!field) return;

        field.addEventListener('blur', function () {
            var error = validatorFn(this.value);
            if (errorId) {
                _showFieldError(errorId, error);
            }
            if (error) {
                this.classList.add('error');
                this.classList.remove('success');
            } else if (this.value.trim()) {
                this.classList.remove('error');
                this.classList.add('success');
            }
        });

        field.addEventListener('input', function () {
            if (errorId) {
                _clearFieldError(errorId);
            }
            this.classList.remove('error');
        });
    }

    function _showFieldError(errorId, message) {
        var el = document.getElementById(errorId);
        if (!el) return;
        el.textContent = message;
        if (message) {
            el.classList.add('visible');
        } else {
            el.classList.remove('visible');
        }
    }

    function _clearFieldError(errorId) {
        _showFieldError(errorId, '');
    }

    /* =====================================================
       PRIVATE: Handle Group Form Submission
       ===================================================== */
    function _handleGroupFormSubmit(e, existingGroup) {
        e.preventDefault();

        var name = _getFieldValue('group-form-name').trim();
        var president = _getFieldValue('group-form-president').trim();
        var secretary = _getFieldValue('group-form-secretary').trim();
        var monthlySavings = _getFieldValue('group-form-monthly-savings');
        var maxMembers = _getFieldValue('group-form-max-members');
        var address = _getFieldValue('group-form-address').trim();
        var status = _getFieldValue('group-form-status');

        /* Validate all fields */
        var errors = {};

        if (!name) {
            errors['group-form-name-error'] = 'Group name is required';
        } else if (name.length < 2) {
            errors['group-form-name-error'] = 'Name must be at least 2 characters';
        } else {
            var duplicate = Storage.getGroups().find(function (g) {
                return g.name.toLowerCase() === name.toLowerCase() && g.id !== (existingGroup ? existingGroup.id : '');
            });
            if (duplicate) {
                errors['group-form-name-error'] = 'A group with this name already exists';
            }
        }

        if (!president) {
            errors['group-form-president-error'] = 'President name is required';
        } else if (president.length < 2) {
            errors['group-form-president-error'] = 'Name must be at least 2 characters';
        }

        if (!secretary) {
            errors['group-form-secretary-error'] = 'Secretary name is required';
        } else if (secretary.length < 2) {
            errors['group-form-secretary-error'] = 'Name must be at least 2 characters';
        }

        if (!monthlySavings || monthlySavings === '') {
            errors['group-form-monthly-savings-error'] = 'Monthly savings amount is required';
        } else if (isNaN(parseFloat(monthlySavings)) || parseFloat(monthlySavings) < 0) {
            errors['group-form-monthly-savings-error'] = 'Please enter a valid positive amount';
        }

        if (maxMembers && maxMembers !== '') {
            var maxNum = parseInt(maxMembers);
            if (isNaN(maxNum) || maxNum < 1 || maxNum > 100) {
                errors['group-form-max-members'] = 'Max members must be between 1 and 100';
            }
        }

        /* Show errors */
        var errorIds = ['group-form-name-error', 'group-form-president-error', 'group-form-secretary-error', 'group-form-monthly-savings-error'];
        for (var i = 0; i < errorIds.length; i++) {
            _showFieldError(errorIds[i], errors[errorIds[i]] || '');
        }

        /* If there are errors, don't submit */
        var errorKeys = Object.keys(errors);
        if (errorKeys.length > 0) {
            /* Focus first error field */
            var firstErrorFieldId = errorKeys[0].replace('-error', '');
            var firstField = document.getElementById(firstErrorFieldId);
            if (firstField) firstField.focus();
            return;
        }

        /* Set loading state */
        var submitBtn = document.getElementById('group-form-submit');
        if (submitBtn) submitBtn.classList.add('loading');

        /* Simulate brief delay for UX */
        setTimeout(function () {
            try {
                var groupData = {
                    name: name,
                    president: president,
                    secretary: secretary,
                    monthlySavings: parseFloat(monthlySavings) || 0,
                    maxMembers: maxMembers ? parseInt(maxMembers) : 20,
                    address: address,
                    status: status || 'active'
                };

                if (existingGroup) {
                    /* Update existing group */
                    Storage.updateGroup(existingGroup.id, groupData);

                    Storage.addAuditLog({
                        type: 'update',
                        user: AppUtils.getCurrentUsername(),
                        action: 'Group updated',
                        details: 'Group "' + name + '" (ID: ' + existingGroup.id + ') was updated',
                        tab: 'audit-activity'
                    });

                    Toast.success('Group "' + name + '" has been updated successfully.', 'Group Updated');

                    /* Update group selector if the updated group is active */
                    if (status === 'active') {
                        var currentActive = Storage.getActiveGroupId();
                        if (currentActive === existingGroup.id) {
                            AppUtils.refreshGroupSelector();
                        }
                    }
                } else {
                    /* Create new group */
                    var newGroup = Storage.createGroup(groupData);

                    Storage.addAuditLog({
                        type: 'create',
                        user: AppUtils.getCurrentUsername(),
                        action: 'Group created',
                        details: 'New group "' + name + '" created with ID: ' + newGroup.id,
                        tab: 'audit-activity'
                    });

                    Toast.success('Group "' + name + '" has been created successfully.', 'Group Created');

                    /* If this is the first group, set it as active */
                    var allGroups = Storage.getGroups();
                    if (allGroups.length === 1 && status === 'active') {
                        Storage.setActiveGroupId(newGroup.id);
                    }
                }

                /* Close modal */
                Modal.close();

                /* Refresh table and group selector */
                render();
                AppUtils.refreshGroupSelector();

                /* If current active group was deactivated, switch to another */
                if (existingGroup && status === 'inactive') {
                    var activeGroupId = Storage.getActiveGroupId();
                    if (activeGroupId === existingGroup.id) {
                        var otherActive = Storage.getGroups().find(function (g) {
                            return g.status === 'active' && g.id !== existingGroup.id;
                        });
                        if (otherActive) {
                            Storage.setActiveGroupId(otherActive.id);
                            AppUtils.refreshGroupSelector();
                        } else {
                            Storage.setActiveGroupId(null);
                            AppUtils.refreshGroupSelector();
                        }
                    }
                }

            } catch (err) {
                console.error('Groups: Save error:', err);
                Toast.error('Failed to save group. Please try again.', 'Error');
            }

            if (submitBtn) submitBtn.classList.remove('loading');
        }, 300);
    }

    /* =====================================================
       PRIVATE: Delete Group
       ===================================================== */
    function deleteGroup(groupId) {
        var group = Storage.getGroupById(groupId);
        if (!group) {
            Toast.error('Group not found.', 'Error');
            return;
        }

        /* Check if group has members */
        var memberCount = Storage.getMembers(groupId).length;

        var warningMsg = 'Are you sure you want to delete the group "' + AppUtils.escapeHtml(group.name) + '"?';
        if (memberCount > 0) {
            warningMsg += ' This group has ' + memberCount + ' member(s). All associated data including savings, loans, and transactions will be lost.';
        }
        warningMsg += ' This action cannot be undone.';

        ConfirmDialog.show({
            title: 'Delete Group',
            message: warningMsg,
            confirmText: 'Delete Group',
            confirmClass: 'btn btn-danger'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                /* Delete all associated data */
                _deleteGroupAssociatedData(groupId);

                /* Delete the group */
                Storage.deleteGroup(groupId);

                Storage.addAuditLog({
                    type: 'delete',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Group deleted',
                    details: 'Group "' + group.name + '" (ID: ' + groupId + ') was permanently deleted along with all associated data',
                    tab: 'audit-deleted'
                });

                /* If deleted group was active, switch to another */
                var activeGroupId = Storage.getActiveGroupId();
                if (activeGroupId === groupId) {
                    var otherActive = Storage.getGroups().find(function (g) { return g.status === 'active'; });
                    Storage.setActiveGroupId(otherActive ? otherActive.id : null);
                }

                Toast.success('Group "' + group.name + '" has been deleted.', 'Group Deleted');

                /* Refresh */
                render();
                AppUtils.refreshGroupSelector();

                /* Refresh dashboard if visible */
                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Groups: Delete error:', err);
                Toast.error('Failed to delete group. Please try again.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Delete All Data Associated with a Group
       ===================================================== */
    function _deleteGroupAssociatedData(groupId) {
        /* Delete all members of this group */
        var members = Storage.getMembers(groupId);
        for (var i = 0; i < members.length; i++) {
            Storage.deleteMember(members[i].id);
        }

        /* Delete all savings of this group */
        var savings = Storage.getSavings(groupId);
        for (var s = 0; s < savings.length; s++) {
            Storage.deleteSaving(savings[s].id);
        }

        /* Delete all loans of this group (also deletes installments) */
        var loans = Storage.getLoans(groupId);
        for (var l = 0; l < loans.length; l++) {
            Storage.deleteLoan(loans[l].id);
        }

        /* Delete all cashbook entries of this group */
        var cashbook = Storage.getCashbook(groupId);
        for (var c = 0; c < cashbook.length; c++) {
            Storage.deleteCashbookEntry(cashbook[c].id);
        }
    }

    /* =====================================================
       PRIVATE: Toggle Group Status (Activate / Deactivate)
       ===================================================== */
    function toggleGroupStatus(groupId, newStatus) {
        var group = Storage.getGroupById(groupId);
        if (!group) {
            Toast.error('Group not found.', 'Error');
            return;
        }

        if (group.status === newStatus) {
            Toast.info('Group is already ' + newStatus + '.', 'No Change');
            return;
        }

        var actionLabel = newStatus === 'active' ? 'Activate' : 'Deactivate';
        var confirmMsg = 'Are you sure you want to ' + actionLabel.toLowerCase() + ' the group "' + AppUtils.escapeHtml(group.name) + '"?';

        if (newStatus === 'inactive') {
            var memberCount = Storage.getMembers(groupId).length;
            if (memberCount > 0) {
                confirmMsg += ' The group has ' + memberCount + ' member(s). Deactivating will not delete data.';
            }
        }

        ConfirmDialog.show({
            title: actionLabel + ' Group',
            message: confirmMsg,
            confirmText: actionLabel,
            confirmClass: newStatus === 'active' ? 'btn btn-success' : 'btn btn-warning'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                Storage.updateGroup(groupId, { status: newStatus });

                Storage.addAuditLog({
                    type: 'update',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Group ' + actionLabel.toLowerCase() + 'd',
                    details: 'Group "' + group.name + '" (ID: ' + groupId + ') status changed to ' + newStatus,
                    tab: 'audit-activity'
                });

                Toast.success('Group "' + group.name + '" has been ' + actionLabel.toLowerCase() + 'd.', actionLabel + 'd');

                /* If deactivating the active group, switch */
                if (newStatus === 'inactive') {
                    var activeGroupId = Storage.getActiveGroupId();
                    if (activeGroupId === groupId) {
                        var otherActive = Storage.getGroups().find(function (g) {
                            return g.status === 'active' && g.id !== groupId;
                        });
                        Storage.setActiveGroupId(otherActive ? otherActive.id : null);
                    }
                }

                /* Refresh */
                render();
                AppUtils.refreshGroupSelector();

            } catch (err) {
                console.error('Groups: Toggle status error:', err);
                Toast.error('Failed to update group status.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Search Handler
       ===================================================== */
    function _initSearch() {
        /* Groups page doesn't have a dedicated search input in index.html,
           so search is not bound here. If needed, it would be added. */
    }

    function setSearchQuery(query) {
        _searchQuery = (query || '').trim();
        _currentPage = 1;
        render();
    }

    /* =====================================================
       PRIVATE: Bind Add Group Buttons
       ===================================================== */
    function _bindAddButtons() {
        var addBtn = document.getElementById('add-group-btn');
        if (addBtn) {
            addBtn.addEventListener('click', function () {
                openCreateForm();
            });
        }
    }

    /* =====================================================
       PRIVATE: Listen to Route Changes
       ===================================================== */
    function _initRouteListener() {
        document.addEventListener('route:change', function (e) {
            if (e.detail.page === 'groups') {
                render();
            }
        });
    }

    /* =====================================================
       PRIVATE: Listen to Group Selector Changes
       Refreshes dashboard when active group changes
       ===================================================== */
    function _initGroupSelectorListener() {
        var selectEl = document.getElementById('active-group-select');
        if (selectEl) {
            selectEl.addEventListener('change', function () {
                /* Dashboard and other pages will refresh via their own route:change handlers */
                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }
            });
        }
    }

    /* =====================================================
       PUBLIC: Initialize Groups Module
       ===================================================== */
    function init() {
        _bindAddButtons();
        _initRouteListener();
        _initGroupSelectorListener();

        /* If groups page is already visible, render immediately */
        if (typeof Router !== 'undefined' && Router.isPage('groups')) {
            render();
        }
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        render: render,
        openCreateForm: openCreateForm,
        openEditForm: openEditForm,
        deleteGroup: deleteGroup,
        toggleGroupStatus: toggleGroupStatus,
        setSearchQuery: setSearchQuery
    };

})();