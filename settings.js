
/* =====================================================
   BachatGatPr   o - Settings Module
   settings.js - Application settings, theme, preferences, auto-save,
   reset to defaults
   Depends on: storage.js, auth.js, router.js, app.js
   Uses existing HTML IDs from index.html exactly
   NOTE: Form submissions for General Settings and Interest Rates are handled
         by app.js. This module handles initialization, auto-save, reset, and
         page-level settings logic.
   ===================================================== */

const Settings = (function () {
    'use strict';

    /* ---- Auto Save Timer ---- */
    var _autoSaveTimer = null;
    var _autoSaveEnabled = false;
    var _AUTO_SAVE_DELAY_MS = 2000;

    /* =====================================================
       PRIVATE: Initialize Settings Module
       Called when settings page becomes visible (via route:change)
       Populates all fields, starts auto-save, binds page events
       ===================================================== */
    function init() {
        _populateAllSettings();
        _startAutoSave();
        _bindPageEvents();
    }

    /* =====================================================
       PRIVATE: Populate ALL Settings fields from Storage
       Reads from Storage and sets values on all settings inputs
       ===================================================== */
    function _populateAllSettings() {
        var settings = Storage.getSettings();

        /* General Settings */
        _setVal('setting-group-name', settings.groupName || '');
        _setVal('setting-currency', settings.currency || '₹');
        _setVal('setting-language', settings.language || 'en');

        /* Interest & Fine Rates */
        _setVal('setting-interest-rate', settings.interestRate || 12);
        _setVal('setting-fine-rate', settings.fineRate || 50);
        _setVal('setting-default-savings', settings.defaultSavings || 500);

        /* Appearance */
        var darkModeEl = document.getElementById('setting-dark-mode');
        if (darkModeEl) darkMode.checked = !!settings.darkMode;

        var compactEl = document.getElementById('setting-compact-mode');
        if (null !== settings.compactMode) {
            if (compactEl) compactEl.checked = settings.compactMode;
        }

        /* Backup Frequency */
        var backupFreqEl = document.getElementById('setting-backup-frequency');
        if (backupFreqEl) backupFreqEl.value = settings.backupFrequency || 'manual';

        /* Update theme and compact mode display */
        _syncThemeUI();
        _syncCompactUI();
    }

    /* =====================================================
       PRIVATE: Auto-Save on Input Change
       Debounced auto-save that triggers when user changes settings fields
       Does NOT interfere with form submit (handled by app.js)
       ===================================================== */
    function _startAutoSave() {
        _autoSaveEnabled = true;

        /* Bind input events on all settings form inputs */
        var selectors = [
            '#setting-group-name',
            '#setting-currency',
            '#setting-language',
            '#setting-interest-rate',
            '#setting-fine-rate',
            '#setting-backup-frequency',
            '#setting-default-savings'
        ];

        for (var i = 0; i < selectors.length; i++) {
            (function (sel) {
                var el = document.querySelector(sel);
                if (el) {
                    el.removeEventListener('input', _handleAutoSaveInput);
                    el.addEventListener('input', _handleAutoSaveInput);
                }
            })(selectors[i]);
        }

        /* Also bind backup frequency change separately for immediate save */
        var backupFreqEl = document.getElementById('setting-backup-frequency');
        if (backupFreqEl) {
            backupFreqEl.removeEventListener('change', _handleBackupFreqChange);
            backupFreqEl.addEventListener('change', _handleBackupFreqChange);
        }
    }

    function _handleAutoSaveInput() {
        if (!_autoSaveEnabled) return;

        clearTimeout(_autoSaveTimer);
        _autoSaveTimer = setTimeout(function () {
            _saveCurrentSettings();
        }, _AUTO_SAVE_DELAY_MS);
    }

    function _handleBackupFreqChange() {
        var val = _getVal('setting-backup-frequency');
        _saveField('backupFrequency', val);
    }

    /* =====================================================
       PRIVATE: Save Current Settings to Storage
       Reads all settings fields from DOM and writes to Storage
       Called by auto-save and reset
       ===================================================== */
    function _saveCurrentSettings() {
        var settings = {
            groupName: _getVal('setting-group-name').trim(),
            currency: _getVal('setting-currency').trim() || '₹',
            language: _getVal('setting-language'),
            interestRate: parseFloat(_getVal('setting-interest-rate')) || 0,
            fineRate: parseFloat(_getVal('setting-fine-rate')) || 0,
            defaultSavings: parseFloat(_getVal('setting-default-savings')) || 500,
            darkMode: _getChecked('setting-dark-mode'),
            compactMode: _getChecked('setting-compact-mode'),
            backupFrequency: _getVal('setting-backup-frequency') || 'manual'
        };

        Storage.updateSettings(settings);
    }

    /* =====================================================
       PRIVATE: Reset All Settings to Defaults
       Restores default values, updates Storage, refreshes UI
       ===================================================== */
    function resetAllSettings() {
        /* Restore defaults */
        var defaults = {
            groupName: 'My Bachat Gat',
            currency: '₹',
            language: 'en',
            interestRate: 12,
            fineRate: 50,
            defaultSavings: 500,
            darkMode: false,
            compactMode: false,
            backupFrequency: 'manual'
        };

        Storage.updateSettings(defaults);
        _populateAllSettings();
        _syncThemeUI();
        _syncCompactUI();

        /* Clear all error states */
        var errorIds = [
            'setting-current-password-error',
            'setting-new-password-error',
            'setting-confirm-password-error'
        ];
        for (var i = 0; i < errorIds.length; i++) {
            _showFieldErr(errorIds[i], '');
        }

        Storage.addAuditLog({
            type: 'update',
            user: AppUtils.getCurrentUsername(),
            action: 'Settings reset to defaults',
            details: 'All settings restored to default values',
            tab: 'audit-activity'
        });

        Toast.success('All settings have been reset to defaults.', 'Settings Reset');
    }

    /* =====================================================
       PRIVATE: Sync Theme UI with Storage
       Updates theme toggle icon and active state
       ===================================================== */
    function _syncThemeUI() {
        var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        var icon = document.getElementById('theme-icon');
        var toggleBtn = document.getElementById('theme-toggle-btn');
        var settingsDarkMode = Storage.getSettings().darkMode;

        /* Only update if state differs (avoid unnecessary re-renders) */
        if (isDark !== settingsDarkMode) {
            document.documentElement.setAttribute('data-theme', settingsDarkMode ? 'dark' : 'light');
            _applyThemeUI(settingsDarkMode);
        }
    }

    function _applyThemeUI(isDark) {
        var icon = document.getElementById('theme-icon');
        if (icon) {
            icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    /* =====================================================
       PRIVATE: Sync Compact Mode UI
       ===================================================== */
    function _syncCompactUI() {
        var isCompact = Storage.getSettings().compactMode;
        var el = document.documentElement;

        if (null !== isCompact) {
            if (isCompact) {
                el.setAttribute('data-compact', 'true');
            } else {
                el.removeAttribute('data-compact');
            }
        }
    }

    /* =====================================================
       PRIVATE: Bind Settings Page Events
       Handles change password form display, auto-save indicator, page-level actions
       NOTE: General Settings and Rates form submissions are handled by app.js.
       We only bind page-specific features here.
       ===================================================== */
    function _bindPageEvents() {
        /* Show/hide change password form based on whether user navigated from profile dropdown */
        var hash = window.location.hash;
        var isFromProfile = sessionStorage.getItem('bgp_intended_action') === 'change-password';
        if (isFromProfile) {
            sessionStorage.removeItem('bgp_intended_action');
            var form = document.getElementById('settings-password-form');
            if (form) {
                form.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }

        /* Auto-save visual indicator */
        var settingsFormWrapper = document.querySelector('#page-settings .form-layout-grid');
        if (settingsFormWrapper) {
            var indicator = settingsFormWrapper.querySelector('.auto-save-indicator');
            if (!indicator) {
                indicator = document.createElement('div');
                indicator.className = 'auto-save-indicator';
                indicator.innerHTML = '<i class="fas fa-cloud-arrow-up"></i> <span>Auto-saving...</span>';
                var card = document.querySelector('#page-settings > .card');
                if (card) card.insertBefore(indicator, card.firstChild);
            }
        }
    }

    /* =====================================================
       PRIVATE: Bind Route Listeners
       Ensures settings are populated every time page is shown
       ===================================================== */
    function _initRouteListeners() {
        document.removeEventListener('route:change', _handleRouteChange);
        document.addEventListener('route:change', _handleRouteChange);
    }

    function _handleRouteChange(e) {
        if (e.detail.page === 'settings') {
            _populateAllSettings();
            _startAutoSave();
            _bindPageEvents();
            _showHidePasswordForm(false);
        }
    }

    function _showHidePasswordForm(show) {
        var form = document.getElementById('settings-password-card');
        if (!form) return;
        if (show) {
            form.style.display = '';
        } else {
            form.style.display = 'none';
        }
    }

    /* =====================================================
       PRIVATE: Utility - Get/Set field value
       ===================================================== */
    function _setVal(id, value) {
        var el = document.getElementById(id);
        if (el) el.value = value != null ? value : '';
    }

    function _getVal(id) {
        var el = document.getElementById(id);
        return el ? el.value : '';
    }

    function _getChecked(id) {
        var el = document.getElementById(id);
        return el ? el.checked : false;
    }

    /* =====================================================
       PRIVATE: Show Field Error
       ===================================================== */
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

    /* =====================================================
       PRIVATE: Remove All Field Errors
       ===================================================== */
    function _clearAllErrors() {
        var errorIds = [
            'setting-current-password-error',
            'setting-new-password-error',
            'setting-confirm-password-error'
        ];
        for (var i = 0; i < errorIds.length; i++) {
            _showFieldErr(errorIds[i], '');
        }
    }

    /* =====================================================
       PUBLIC: Initialize on startup (for pre-settings setup)
       Called during bootstrap for initial field population before app.js
       ===================================================== */
    function preloadSettings() {
        _populateAllSettings();
        _syncThemeUI();
        _syncCompactMode();
    }

    /* =====================================================
       PUBLIC: Refresh all settings from Storage and update UI
       Called after settings are changed elsewhere (e.g., from change password)
       ===================================================== */
    function refreshAllSettings() {
        _populateAllSettings();
        _syncThemeUI();
        _syncCompactMode();
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        preloadSettings: preloadSettings,
        resetAllSettings: resetAllSettings,
        refreshAllSettings: refreshAllSettings
    };

})();