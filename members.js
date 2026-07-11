
/* =====================================================
   BachatGatPro - Members Module
   members.js - Complete member management CRUD with
   photo upload, validation, search, filter, pagination
   Depends on: storage.js, auth.js, router.js, app.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Members = (function () {
    'use strict';

    /* ---- Pagination State ---- */
    var _currentPage = 1;
    var _itemsPerPage = 10;
    var _filteredMembers = [];
    var _searchQuery = '';
    var _statusFilter = 'all';
    var _sortBy = 'name-asc';

    /* ---- Photo State ---- */
    var _currentPhotoData = '';

    /* =====================================================
       PRIVATE: Render Members Table
       ===================================================== */
    function render() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) {
            _renderNoGroupState();
            return;
        }

        var allMembers = Storage.getMembers(groupId);

        /* Apply search filter */
        _filteredMembers = allMembers.filter(function (m) {
            /* Status filter */
            if (_statusFilter !== 'all' && m.status !== _statusFilter) return false;

            /* Search filter */
            if (!_searchQuery) return true;
            var q = _searchQuery.toLowerCase();
            return (
                m.name.toLowerCase().indexOf(q) !== -1 ||
                m.mobile.indexOf(q) !== -1 ||
                (m.aadhaar && m.aadhaar.indexOf(q) !== -1) ||
                (m.pan && m.pan.toLowerCase().indexOf(q) !== -1) ||
                (m.address && m.address.toLowerCase().indexOf(q) !== -1)
            );
        });

        /* Sort */
        _filteredMembers.sort(function (a, b) {
            switch (_sortBy) {
                case 'name-asc':
                    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
                case 'name-desc':
                    return b.name.toLowerCase().localeCompare(a.name.toLowerCase());
                case 'date-desc':
                    return b.joiningDate.localeCompare(a.joiningDate);
                case 'date-asc':
                    return a.joiningDate.localeCompare(b.joiningDate);
                case 'savings-desc':
                    return Storage.getMemberSavingsTotal(b.id) - Storage.getMemberSavingsTotal(a.id);
                default:
                    return 0;
            }
        });

        /* Reset page if needed */
        var totalPages = Math.ceil(_filteredMembers.length / _itemsPerPage) || 1;
        if (_currentPage > totalPages) _currentPage = totalPages;

        /* Get page slice */
        var startIdx = (_currentPage - 1) * _itemsPerPage;
        var pageItems = _filteredMembers.slice(startIdx, startIdx + _itemsPerPage);

        var tbody = document.getElementById('members-tbody');
        if (!tbody) return;

        /* Update subtitle with group name */
        var subtitleEl = document.getElementById('members-subtitle');
        if (subtitleEl) {
            var group = Storage.getGroupById(groupId);
            subtitleEl.textContent = group ? 'Manage members of ' + group.name : 'Manage group members';
        }

        if (_filteredMembers.length === 0) {
            var isSearch = _searchQuery.length > 0 || _statusFilter !== 'all';
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="8">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-' + (isSearch ? 'search' : 'user-group') + '"></i>' +
                '<p>' + (isSearch ? 'No members match your search or filter' : 'No members added yet') + '</p>' +
                (isSearch ? '' : '<button class="btn btn-primary btn-sm" id="add-member-btn-empty">Add Your First Member</button>') +
                '</div></td></tr>';

            var emptyBtn = document.getElementById('add-member-btn-empty');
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
            var m = pageItems[i];
            var totalSavings = Storage.getMemberSavingsTotal(m.id);
            var totalFines = Storage.getMemberFineTotal(m.id);
            var isActive = m.status === 'active';
            var initials = _getInitials(m.name);
            var hasPhoto = m.photo && m.photo.length > 10;

            html += '<tr>';

            /* Photo cell */
            html += '<td class="th-photo">';
            if (hasPhoto) {
                html += '<img src="' + m.photo + '" alt="' + AppUtils.escapeHtml(m.name) + '" class="member-photo-cell">';
            } else {
                html += '<div class="member-photo-placeholder">' + AppUtils.escapeHtml(initials) + '</div>';
            }
            html += '</td>';

            /* Name */
            html += '<td><strong>' + AppUtils.escapeHtml(m.name) + '</strong></td>';

            /* Mobile */
            html += '<td>' + AppUtils.escapeHtml(m.mobile) + '</td>';

            /* Aadhaar - masked */
            html += '<td>';
            if (m.aadhaar && m.aadhaar.length === 12) {
                html += AppUtils.escapeHtml(m.aadhaar.substring(0, 4)) + ' **** ' + AppUtils.escapeHtml(m.aadhaar.substring(8));
            } else if (m.aadhaar) {
                html += AppUtils.escapeHtml(m.aadhaar);
            } else {
                html += '<span class="text-tertiary">-</span>';
            }
            html += '</td>';

            /* Joining Date */
            html += '<td>' + Storage.formatDate(m.joiningDate) + '</td>';

            /* Total Savings */
            html += '<td><strong class="text-primary">' + Storage.formatCurrency(totalSavings) + '</strong>';
            if (totalFines > 0) {
                html += '<br><span class="text-danger" style="font-size:var(--font-size-xs);">Fines: ' + Storage.formatCurrency(totalFines) + '</span>';
            }
            html += '</td>';

            /* Status */
            html += '<td><span class="status-badge ' + m.status + '">' + (isActive ? 'Active' : 'Inactive') + '</span></td>';

            /* Actions */
            html += '<td><div class="table-actions">';
            html += '<button class="table-action-btn edit" data-action="edit-member" data-member-id="' + m.id + '" title="Edit Member"><i class="fas fa-pen"></i></button>';
            html += '<button class="table-action-btn delete" data-action="delete-member" data-member-id="' + m.id + '" title="Delete Member"><i class="fas fa-trash"></i></button>';
            html += '</div></td>';

            html += '</tr>';
        }

        tbody.innerHTML = html;

        /* Bind table action buttons */
        _bindTableActions();

        /* Render pagination */
        _renderPagination(totalPages);
    }

    /* =====================================================
       PRIVATE: No Group State
       ===================================================== */
    function _renderNoGroupState() {
        var tbody = document.getElementById('members-tbody');
        var subtitleEl = document.getElementById('members-subtitle');

        if (subtitleEl) subtitleEl.textContent = 'No active group selected';

        if (tbody) {
            tbody.innerHTML =
                '<tr class="table-empty-row"><td colspan="8">' +
                '<div class="table-empty-state">' +
                '<i class="fas fa-people-group"></i>' +
                '<p>Please create and select a group first</p>' +
                '<button class="btn btn-primary btn-sm" onclick="Router.navigate(\'groups\')">Go to Groups</button>' +
                '</div></td></tr>';
        }

        var pagInfo = document.getElementById('members-pagination-info');
        var pagControls = document.getElementById('members-pagination-controls');
        if (pagInfo) pagInfo.textContent = 'Showing 0 of 0';
        if (pagControls) pagControls.innerHTML = '';
    }

    /* =====================================================
       PRIVATE: Get Initials from Name
       ===================================================== */
    function _getInitials(name) {
        if (!name) return 'M';
        var parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return parts[0].charAt(0).toUpperCase() + parts[parts.length - 1].charAt(0).toUpperCase();
        }
        return parts[0].charAt(0).toUpperCase();
    }

    /* =====================================================
       PRIVATE: Bind Table Action Buttons (Delegation)
       ===================================================== */
    function _bindTableActions() {
        var tbody = document.getElementById('members-tbody');
        if (!tbody) return;

        /* Remove previous listener to avoid duplicates */
        tbody.removeEventListener('click', _handleTableAction);
        tbody.addEventListener('click', _handleTableAction);
    }

    function _handleTableAction(e) {
        var btn = e.target.closest('[data-action]');
        if (!btn) return;

        var action = btn.getAttribute('data-action');
        var memberId = btn.getAttribute('data-member-id');

        switch (action) {
            case 'edit-member':
                openEditForm(memberId);
                break;
            case 'delete-member':
                deleteMember(memberId);
                break;
        }
    }

    /* =====================================================
       PRIVATE: Pagination
       ===================================================== */
    function _renderPagination(totalPages) {
        var infoEl = document.getElementById('members-pagination-info');
        var controlsEl = document.getElementById('members-pagination-controls');
        if (!infoEl || !controlsEl) return;

        var totalItems = _filteredMembers.length;
        var start = totalItems === 0 ? 0 : (_currentPage - 1) * _itemsPerPage + 1;
        var end = Math.min(_currentPage * _itemsPerPage, totalItems);

        infoEl.textContent = 'Showing ' + start + '-' + end + ' of ' + totalItems;

        if (totalPages <= 1) {
            controlsEl.innerHTML = '';
            return;
        }

        var html = '';
        html += '<button class="page-btn" data-page-action="prev"' + (_currentPage === 1 ? ' disabled' : '') + '><i class="fas fa-chevron-left"></i></button>';

        var pages = _getPageNumbers(_currentPage, totalPages);
        for (var i = 0; i < pages.length; i++) {
            if (pages[i] === '...') {
                html += '<span class="page-btn" style="cursor:default;opacity:0.5;">...</span>';
            } else {
                html += '<button class="page-btn' + (pages[i] === _currentPage ? ' active' : '') + '" data-page-num="' + pages[i] + '">' + pages[i] + '</button>';
            }
        }

        html += '<button class="page-btn" data-page-action="next"' + (_currentPage === totalPages ? ' disabled' : '') + '><i class="fas fa-chevron-right"></i></button>';

        controlsEl.innerHTML = html;

        /* Remove old listener, add new */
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
        var s = Math.max(2, current - 1);
        var e = Math.min(total - 1, current + 1);
        for (var j = s; j <= e; j++) pages.push(j);
        if (current < total - 2) pages.push('...');
        pages.push(total);
        return pages;
    }

    function _handlePaginationClick(e) {
        var btn = e.target.closest('[data-page-num], [data-page-action]');
        if (!btn || btn.disabled) return;

        var totalPages = Math.ceil(_filteredMembers.length / _itemsPerPage) || 1;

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
       PRIVATE: Open Create Member Form
       ===================================================== */
    function openCreateForm() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) {
            Toast.warning('Please select a group first.', 'No Group');
            return;
        }

        var template = document.getElementById('tmpl-member-form');
        if (!template) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        Modal.open('Add New Member', content, '');

        _currentPhotoData = '';

        /* Set default joining date to today */
        var joiningEl = document.getElementById('member-form-joining');
        if (joiningEl && !joiningEl.value) {
            joiningEl.value = Storage.todayString();
        }

        _bindMemberFormEvents(null);
    }

    /* =====================================================
       PRIVATE: Open Edit Member Form
       ===================================================== */
    function openEditForm(memberId) {
        var member = Storage.getMemberById(memberId);
        if (!member) {
            Toast.error('Member not found.', 'Error');
            return;
        }

        var template = document.getElementById('tmpl-member-form');
        if (!template) return;

        var content = template.content ? template.content.cloneNode(true) : template.innerHTML;

        Modal.open('Edit Member', content, '');

        /* Store existing photo */
        _currentPhotoData = member.photo || '';

        _populateMemberForm(member);
        _bindMemberFormEvents(member);
    }

    /* =====================================================
       PRIVATE: Populate Member Form
       ===================================================== */
    function _populateMemberForm(member) {
        _setVal('member-form-id', member.id);
        _setVal('member-form-name', member.name);
        _setVal('member-form-mobile', member.mobile);
        _setVal('member-form-aadhaar', member.aadhaar || '');
        _setVal('member-form-pan', member.pan || '');
        _setVal('member-form-joining', member.joiningDate);
        _setVal('member-form-status', member.status || 'active');
        _setVal('member-form-address', member.address || '');

        /* Show existing photo */
        if (member.photo && member.photo.length > 10) {
            var preview = document.getElementById('member-photo-preview');
            if (preview) {
                preview.innerHTML = '<img src="' + member.photo + '" alt="Photo" style="width:100%;height:100%;object-fit:cover;border-radius:var(--border-radius-full);">';
                preview.classList.add('has-photo');
            }
            var removeBtn = document.getElementById('member-photo-remove');
            if (removeBtn) removeBtn.classList.remove('hidden');
        }
    }

    function _setVal(id, value) {
        var el = document.getElementById(id);
        if (el) el.value = value != null ? value : '';
    }

    function _getVal(id) {
        var el = document.getElementById(id);
        return el ? el.value : '';
    }

    /* =====================================================
       PRIVATE: Bind Member Form Events
       ===================================================== */
    function _bindMemberFormEvents(existingMember) {
        var form = document.getElementById('member-form');
        if (!form) return;

        /* Cancel */
        var cancelBtn = document.getElementById('member-form-cancel');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function () {
                Modal.close();
            });
        }

        /* Photo upload */
        _bindPhotoUpload();

        /* Field validations */
        _bindFieldValidation('member-form-name', 'member-form-name-error', function (val) {
            if (!val.trim()) return 'Full name is required';
            if (val.trim().length < 2) return 'Name must be at least 2 characters';
            if (val.trim().length > 100) return 'Name must not exceed 100 characters';
            return '';
        });

        _bindFieldValidation('member-form-mobile', 'member-form-mobile-error', function (val) {
            if (!val.trim()) return 'Mobile number is required';
            if (!/^[0-9]{10}$/.test(val.trim())) return 'Enter a valid 10-digit mobile number';
            /* Check duplicate within same group */
            var groupId = Storage.getActiveGroupId();
            var duplicate = Storage.getMembers(groupId).find(function (m) {
                return m.mobile === val.trim() && m.id !== (existingMember ? existingMember.id : '');
            });
            if (duplicate) return 'This mobile number is already registered';
            return '';
        });

        _bindFieldValidation('member-form-aadhaar', 'member-form-aadhaar-error', function (val) {
            if (!val || val.trim() === '') return '';
            if (!/^[0-9]{12}$/.test(val.trim())) return 'Enter a valid 12-digit Aadhaar number';
            var groupId = Storage.getActiveGroupId();
            var duplicate = Storage.getMembers(groupId).find(function (m) {
                return m.aadhaar === val.trim() && m.id !== (existingMember ? existingMember.id : '');
            });
            if (duplicate) return 'This Aadhaar number is already registered';
            return '';
        });

        _bindFieldValidation('member-form-pan', 'member-form-pan-error', function (val) {
            if (!val || val.trim() === '') return '';
            if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val.trim().toUpperCase())) return 'Enter valid PAN (e.g., ABCDE1234F)';
            return '';
        });

        _bindFieldValidation('member-form-joining', 'member-form-joining-error', function (val) {
            if (!val) return 'Joining date is required';
            var d = new Date(val);
            if (isNaN(d.getTime())) return 'Enter a valid date';
            if (d > new Date()) return 'Joining date cannot be in the future';
            return '';
        });

        /* Form submit */
        form.removeEventListener('submit', _handleMemberFormSubmit);
        form.addEventListener('submit', function (e) {
            _handleMemberFormSubmit(e, existingMember);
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
            if (errorId) _showFieldError(errorId, error);
            if (error) {
                this.classList.add('error');
                this.classList.remove('success');
            } else if (this.value.trim()) {
                this.classList.remove('error');
                this.classList.add('success');
            } else {
                this.classList.remove('error', 'success');
            }
        });

        field.addEventListener('input', function () {
            if (errorId) _clearFieldError(errorId);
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
       PRIVATE: Photo Upload Handling
       ===================================================== */
    function _bindPhotoUpload() {
        var fileInput = document.getElementById('member-form-photo');
        var photoZone = document.getElementById('member-photo-zone');
        var removeBtn = document.getElementById('member-photo-remove');

        if (fileInput) {
            fileInput.addEventListener('change', function (e) {
                var file = e.target.files[0];
                if (!file) return;

                /* Validate file type */
                if (!file.type.startsWith('image/')) {
                    Toast.error('Please select an image file.', 'Invalid File');
                    this.value = '';
                    return;
                }

                /* Validate file size (max 2MB) */
                if (file.size > 2 * 1024 * 1024) {
                    Toast.error('Photo must be smaller than 2MB.', 'File Too Large');
                    this.value = '';
                    return;
                }

                var reader = new FileReader();
                reader.onload = function (event) {
                    /* Resize image to save storage space */
                    _resizeAndSetPhoto(event.target.result);
                };
                reader.readAsDataURL(file);
            });
        }

        /* Drag and drop */
        if (photoZone) {
            photoZone.addEventListener('dragover', function (e) {
                e.preventDefault();
                e.stopPropagation();
                this.style.borderColor = 'var(--color-primary)';
                this.style.background = 'var(--color-primary-50)';
            });

            photoZone.addEventListener('dragleave', function (e) {
                e.preventDefault();
                e.stopPropagation();
                this.style.borderColor = '';
                this.style.background = '';
            });

            photoZone.addEventListener('drop', function (e) {
                e.preventDefault();
                e.stopPropagation();
                this.style.borderColor = '';
                this.style.background = '';

                var file = e.dataTransfer.files[0];
                if (!file) return;

                if (!file.type.startsWith('image/')) {
                    Toast.error('Please select an image file.', 'Invalid File');
                    return;
                }

                if (file.size > 2 * 1024 * 1024) {
                    Toast.error('Photo must be smaller than 2MB.', 'File Too Large');
                    return;
                }

                var reader = new FileReader();
                reader.onload = function (event) {
                    _resizeAndSetPhoto(event.target.result);
                };
                reader.readAsDataURL(file);
            });
        }

        /* Remove photo */
        if (removeBtn) {
            removeBtn.addEventListener('click', function () {
                _currentPhotoData = '';
                var preview = document.getElementById('member-photo-preview');
                if (preview) {
                    preview.innerHTML = '<i class="fas fa-user-circle"></i>';
                    preview.classList.remove('has-photo');
                }
                removeBtn.classList.add('hidden');
                if (fileInput) fileInput.value = '';
            });
        }
    }

    /* =====================================================
       PRIVATE: Resize Image to Save Storage
       Compresses to max 150x150px JPEG at 0.7 quality
       ===================================================== */
    function _resizeAndSetPhoto(dataUrl) {
        var img = new Image();
        img.onload = function () {
            var canvas = document.createElement('canvas');
            var MAX_SIZE = 150;
            var width = img.width;
            var height = img.height;

            if (width > height) {
                if (width > MAX_SIZE) {
                    height = Math.round((height * MAX_SIZE) / width);
                    width = MAX_SIZE;
                }
            } else {
                if (height > MAX_SIZE) {
                    width = Math.round((width * MAX_SIZE) / height);
                    height = MAX_SIZE;
                }
            }

            canvas.width = Math.max(1, width);
            canvas.height = Math.max(1, height);

            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            var resizedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
            _currentPhotoData = resizedDataUrl;

            /* Update preview */
            var preview = document.getElementById('member-photo-preview');
            if (preview) {
                preview.innerHTML = '<img src="' + resizedDataUrl + '" alt="Photo" style="width:100%;height:100%;object-fit:cover;border-radius:var(--border-radius-full);">';
                preview.classList.add('has-photo');
            }

            var removeBtn = document.getElementById('member-photo-remove');
            if (removeBtn) removeBtn.classList.remove('hidden');
        };
        img.src = dataUrl;
    }

    /* =====================================================
       PRIVATE: Handle Member Form Submission
       ===================================================== */
    function _handleMemberFormSubmit(e, existingMember) {
        e.preventDefault();

        var name = _getVal('member-form-name').trim();
        var mobile = _getVal('member-form-mobile').trim();
        var aadhaar = _getVal('member-form-aadhaar').trim();
        var pan = _getVal('member-form-pan').trim().toUpperCase();
        var joiningDate = _getVal('member-form-joining');
        var status = _getVal('member-form-status');
        var address = _getVal('member-form-address').trim();

        /* Run all validations */
        var errors = {};

        if (!name) {
            errors['member-form-name-error'] = 'Full name is required';
        } else if (name.length < 2) {
            errors['member-form-name-error'] = 'Name must be at least 2 characters';
        } else if (name.length > 100) {
            errors['member-form-name-error'] = 'Name must not exceed 100 characters';
        } else {
            var groupId = Storage.getActiveGroupId();
            var dupName = Storage.getMembers(groupId).find(function (m) {
                return m.name.toLowerCase() === name.toLowerCase() && m.id !== (existingMember ? existingMember.id : '');
            });
            if (dupName) {
                errors['member-form-name-error'] = 'A member with this name already exists in this group';
            }
        }

        if (!mobile) {
            errors['member-form-mobile-error'] = 'Mobile number is required';
        } else if (!/^[0-9]{10}$/.test(mobile)) {
            errors['member-form-mobile-error'] = 'Enter a valid 10-digit mobile number';
        } else {
            var gId = Storage.getActiveGroupId();
            var dupMobile = Storage.getMembers(gId).find(function (m) {
                return m.mobile === mobile && m.id !== (existingMember ? existingMember.id : '');
            });
            if (dupMobile) {
                errors['member-form-mobile-error'] = 'This mobile number is already registered';
            }
        }

        if (aadhaar && !/^[0-9]{12}$/.test(aadhaar)) {
            errors['member-form-aadhaar-error'] = 'Enter a valid 12-digit Aadhaar number';
        }

        if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) {
            errors['member-form-pan-error'] = 'Enter valid PAN (e.g., ABCDE1234F)';
        }

        if (!joiningDate) {
            errors['member-form-joining-error'] = 'Joining date is required';
        } else if (isNaN(new Date(joiningDate).getTime())) {
            errors['member-form-joining-error'] = 'Enter a valid date';
        } else if (new Date(joiningDate) > new Date()) {
            errors['member-form-joining-error'] = 'Joining date cannot be in the future';
        }

        /* Display errors */
        var errorIds = [
            'member-form-name-error',
            'member-form-mobile-error',
            'member-form-aadhaar-error',
            'member-form-pan-error',
            'member-form-joining-error'
        ];

        for (var i = 0; i < errorIds.length; i++) {
            _showFieldError(errorIds[i], errors[errorIds[i]] || '');
        }

        /* Stop if errors exist */
        if (Object.keys(errors).length > 0) {
            var firstErrorId = Object.keys(errors)[0].replace('-error', '');
            var firstField = document.getElementById(firstErrorId);
            if (firstField) firstField.focus();
            return;
        }

        /* Loading state */
        var submitBtn = document.getElementById('member-form-submit');
        if (submitBtn) submitBtn.classList.add('loading');

        setTimeout(function () {
            try {
                var memberData = {
                    name: name,
                    mobile: mobile,
                    aadhaar: aadhaar || '',
                    pan: pan || '',
                    joiningDate: joiningDate,
                    status: status || 'active',
                    address: address || '',
                    photo: _currentPhotoData || ''
                };

                if (existingMember) {
                    Storage.updateMember(existingMember.id, memberData);

                    Storage.addAuditLog({
                        type: 'update',
                        user: AppUtils.getCurrentUsername(),
                        action: 'Member updated',
                        details: 'Member "' + name + '" (ID: ' + existingMember.id + ') was updated',
                        tab: 'audit-activity'
                    });

                    Toast.success('Member "' + name + '" has been updated.', 'Member Updated');

                } else {
                    var newMember = Storage.createMember(memberData);

                    Storage.addAuditLog({
                        type: 'create',
                        user: AppUtils.getCurrentUsername(),
                        action: 'Member added',
                        details: 'New member "' + name + '" added (ID: ' + newMember.id + ')',
                        tab: 'audit-activity'
                    });

                    Storage.addNotification({
                        type: 'success',
                        title: 'New Member Added',
                        message: name + ' has been added to the group.',
                        link: '#members'
                    });

                    Toast.success('Member "' + name + '" has been added successfully.', 'Member Added');
                }

                Modal.close();
                render();

                /* Update dashboard stats if visible */
                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Members: Save error:', err);
                Toast.error('Failed to save member. Please try again.', 'Error');
            }

            if (submitBtn) submitBtn.classList.remove('loading');
        }, 300);
    }

    /* =====================================================
       PRIVATE: Delete Member
       ===================================================== */
    function deleteMember(memberId) {
        var member = Storage.getMemberById(memberId);
        if (!member) {
            Toast.error('Member not found.', 'Error');
            return;
        }

        /* Check for active loans */
        var loans = Storage.getLoansByMember(memberId);
        var activeLoans = loans.filter(function (l) { return l.status === 'approved'; });

        var warningMsg = 'Are you sure you want to delete member "' + AppUtils.escapeHtml(member.name) + '"?';

        if (activeLoans.length > 0) {
            warningMsg += ' This member has ' + activeLoans.length + ' active loan(s) with outstanding balance. All associated savings, loans, and transactions will be permanently deleted.';
        } else {
            var savings = Storage.getMemberSavingsTotal(memberId);
            if (savings > 0) {
                warningMsg += ' This member has ' + Storage.formatCurrency(savings) + ' in savings that will be deleted.';
            }
        }

        warningMsg += ' This action cannot be undone.';

        ConfirmDialog.show({
            title: 'Delete Member',
            message: warningMsg,
            confirmText: 'Delete Member',
            confirmClass: 'btn btn-danger'
        }).then(function (confirmed) {
            if (!confirmed) return;

            try {
                /* Delete associated savings */
                var memberSavings = Storage.getSavingsByMember(memberId);
                for (var i = 0; i < memberSavings.length; i++) {
                    Storage.deleteSaving(memberSavings[i].id);
                }

                /* Delete associated loans and installments */
                for (var l = 0; l < loans.length; l++) {
                    Storage.deleteLoan(loans[l].id);
                }

                /* Delete the member */
                Storage.deleteMember(memberId);

                Storage.addAuditLog({
                    type: 'delete',
                    user: AppUtils.getCurrentUsername(),
                    action: 'Member deleted',
                    details: 'Member "' + member.name + '" (ID: ' + memberId + ') was permanently deleted along with all associated data',
                    tab: 'audit-deleted'
                });

                Toast.success('Member "' + member.name + '" has been deleted.', 'Member Deleted');

                render();

                if (typeof App !== 'undefined' && App.updateDashboardStats) {
                    App.updateDashboardStats();
                }

            } catch (err) {
                console.error('Members: Delete error:', err);
                Toast.error('Failed to delete member. Please try again.', 'Error');
            }
        });
    }

    /* =====================================================
       PRIVATE: Initialize Search, Filter, Sort
       ===================================================== */
    function _initFilters() {
        /* Search input */
        var searchInput = document.getElementById('member-search');
        if (searchInput) {
            var searchTimer = null;
            searchInput.addEventListener('input', function () {
                var self = this;
                clearTimeout(searchTimer);
                searchTimer = setTimeout(function () {
                    _searchQuery = self.value.trim();
                    _currentPage = 1;
                    render();
                }, 250);
            });
        }

        /* Status filter */
        var statusFilter = document.getElementById('member-status-filter');
        if (statusFilter) {
            statusFilter.addEventListener('change', function () {
                _statusFilter = this.value;
                _currentPage = 1;
                render();
            });
        }

        /* Sort */
        var sortSelect = document.getElementById('member-sort');
        if (sortSelect) {
            sortSelect.addEventListener('change', function () {
                _sortBy = this.value;
                _currentPage = 1;
                render();
            });
        }

        /* Reset button */
        var resetBtn = document.getElementById('member-filter-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                _searchQuery = '';
                _statusFilter = 'all';
                _sortBy = 'name-asc';
                _currentPage = 1;

                if (searchInput) searchInput.value = '';
                if (statusFilter) statusFilter.value = 'all';
                if (sortSelect) sortSelect.value = 'name-asc';

                render();
            });
        }
    }

    /* =====================================================
       PRIVATE: Bind Add Member Buttons
       ===================================================== */
    function _bindAddButtons() {
        var addBtn = document.getElementById('add-member-btn');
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
            if (e.detail.page === 'members') {
                render();
            }
        });

        /* Handle trigger: add-member from quick actions / FAB */
        document.addEventListener('route:trigger', function (e) {
            if (e.detail.trigger === 'add-member' && e.detail.page === 'members') {
                setTimeout(function () {
                    openCreateForm();
                }, 400);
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
                if (typeof Router !== 'undefined' && Router.isPage('members')) {
                    _currentPage = 1;
                    _searchQuery = '';
                    _statusFilter = 'all';
                    render();
                }
            });
        }
    }

    /* =====================================================
       PUBLIC: Get Member Options for Dropdowns
       Used by other modules (savings, loans)
       ===================================================== */
    function getMemberOptions(groupId) {
        var gid = groupId || Storage.getActiveGroupId();
        if (!gid) return '<option value="">-- No Group --</option>';

        var members = Storage.getMembers(gid).filter(function (m) {
            return m.status === 'active';
        });

        if (members.length === 0) {
            return '<option value="">-- No Active Members --</option>';
        }

        var html = '<option value="">-- Select Member --</option>';
        for (var i = 0; i < members.length; i++) {
            html += '<option value="' + members[i].id + '">' + AppUtils.escapeHtml(members[i].name) + ' (' + members[i].mobile + ')</option>';
        }
        return html;
    }

    /* Populate a select element with member options */
    function populateMemberSelect(selectId, groupId) {
        var el = document.getElementById(selectId);
        if (!el) return;

        var currentValue = el.value;
        el.innerHTML = getMemberOptions(groupId);

        /* Restore previous selection if still valid */
        if (currentValue) {
            var optionExists = el.querySelector('option[value="' + currentValue + '"]');
            if (optionExists) el.value = currentValue;
        }
    }

    /* =====================================================
       PUBLIC: Initialize Members Module
       ===================================================== */
    function init() {
        _bindAddButtons();
        _initFilters();
        _initRouteListener();
        _initGroupChangeListener();

        /* If members page is already visible, render */
        if (typeof Router !== 'undefined' && Router.isPage('members')) {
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
        deleteMember: deleteMember,
        getMemberOptions: getMemberOptions,
        populateMemberSelect: populateMemberSelect
    };

})();
