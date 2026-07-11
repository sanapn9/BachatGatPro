
/* =====================================================
   BachatGatPro - Storage Module
   storage.js - Single source of truth for LocalStorage
   All data operations MUST go through this module
   ===================================================== */

const Storage = (function () {
    'use strict';

    /* ---- Storage Key Prefix ---- */
    const PREFIX = 'bgp_';

    /* ---- Core Keys ---- */
    const KEYS = {
        USERS: PREFIX + 'users',
        SESSION: PREFIX + 'session',
        REMEMBER: PREFIX + 'remember',
        SETTINGS: PREFIX + 'settings',
        GROUPS: PREFIX + 'groups',
        MEMBERS: PREFIX + 'members',
        SAVINGS: PREFIX + 'savings',
        LOANS: PREFIX + 'loans',
        INSTALLMENTS: PREFIX + 'installments',
        CASHBOOK: PREFIX + 'cashbook',
        CATEGORIES: PREFIX + 'categories',
        AUDIT: PREFIX + 'audit',
        NOTIFICATIONS: PREFIX + 'notifications',
        DB_VERSION: PREFIX + 'db_version',
        LAST_BACKUP: PREFIX + 'last_backup'
    };

    /* ---- Current DB Schema Version ---- */
    const CURRENT_VERSION = 1;

    /* ---- Default Settings ---- */
    const DEFAULT_SETTINGS = {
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

    /* ---- Default Income Categories ---- */
    const DEFAULT_INCOME_CATEGORIES = [
        { id: 'cat_inc_1', name: 'Interest Income', type: 'income', createdAt: new Date().toISOString() },
        { id: 'cat_inc_2', name: 'Donation', type: 'income', createdAt: new Date().toISOString() },
        { id: 'cat_inc_3', name: 'Government Grant', type: 'income', createdAt: new Date().toISOString() },
        { id: 'cat_inc_4', name: 'Bank Interest', type: 'income', createdAt: new Date().toISOString() },
        { id: 'cat_inc_5', name: 'Other Income', type: 'income', createdAt: new Date().toISOString() }
    ];

    /* ---- Default Expense Categories ---- */
    const DEFAULT_EXPENSE_CATEGORIES = [
        { id: 'cat_exp_1', name: 'Meeting Expenses', type: 'expense', createdAt: new Date().toISOString() },
        { id: 'cat_exp_2', name: 'Stationery', type: 'expense', createdAt: new Date().toISOString() },
        { id: 'cat_exp_3', name: 'Travel', type: 'expense', createdAt: new Date().toISOString() },
        { id: 'cat_exp_4', name: 'Refreshment', type: 'expense', createdAt: new Date().toISOString() },
        { id: 'cat_exp_5', name: 'Bank Charges', type: 'expense', createdAt: new Date().toISOString() },
        { id: 'cat_exp_6', name: 'Miscellaneous', type: 'expense', createdAt: new Date().toISOString() }
    ];

    /* ---- Default Admin User ---- */
    function createDefaultAdmin() {
        return {
            id: 'user_admin_001',
            username: 'admin',
            password: hashPassword('admin123'),
            fullName: 'Administrator',
            role: 'admin',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            lastLogin: null
        };
    }

    /* ---- Simple Hash Function (SHA-256 via SubtleCrypto fallback to basic hash) ---- */
    function hashPassword(password) {
        /* Using a deterministic hash for LocalStorage since SubtleCrypto is async.
           This is a simple but effective hash for client-side storage security.
           NOT meant to replace server-side security. */
        let hash = 0;
        const salt = 'BachatGatPro_2025_Salt';
        const str = salt + password + salt;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; /* Convert to 32-bit integer */
        }
        /* Create a more robust string hash */
        let h1 = 0xdeadbeef;
        let h2 = 0x41c6ce57;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
        h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
        h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        const combined = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
        return 'h$' + combined + '$' + Math.abs(hash).toString(36);
    }

    /* ---- Low-level LocalStorage Operations ---- */
    function getItem(key) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            console.error('Storage.getItem error for key:', key, e);
            return null;
        }
    }

    function setItem(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            console.error('Storage.setItem error for key:', key, e);
            if (e.name === 'QuotaExceededError') {
                Toast.show('Storage full! Please backup and clear data.', 'error', 5000);
            }
            return false;
        }
    }

    function removeItem(key) {
        try {
            localStorage.removeItem(key);
            return true;
        } catch (e) {
            console.error('Storage.removeItem error for key:', key, e);
            return false;
        }
    }

    /* ---- Database Initialization ---- */
    function initializeDatabase() {
        const existingVersion = getItem(KEYS.DB_VERSION);

        if (existingVersion === null) {
            /* Fresh install - initialize everything */
            setItem(KEYS.USERS, [createDefaultAdmin()]);
            setItem(KEYS.SESSION, null);
            setItem(KEYS.REMEMBER, null);
            setItem(KEYS.SETTINGS, DEFAULT_SETTINGS);
            setItem(KEYS.GROUPS, []);
            setItem(KEYS.MEMBERS, []);
            setItem(KEYS.SAVINGS, []);
            setItem(KEYS.LOANS, []);
            setItem(KEYS.INSTALLMENTS, []);
            setItem(KEYS.CASHBOOK, []);
            setItem(KEYS.CATEGORIES, [...DEFAULT_INCOME_CATEGORIES, ...DEFAULT_EXPENSE_CATEGORIES]);
            setItem(KEYS.AUDIT, []);
            setItem(KEYS.NOTIFICATIONS, []);
            setItem(KEYS.DB_VERSION, CURRENT_VERSION);
            setItem(KEYS.LAST_BACKUP, null);
            return true;
        }

        if (existingVersion < CURRENT_VERSION) {
            /* Migration logic for future versions */
            migrateDatabase(existingVersion, CURRENT_VERSION);
            return true;
        }

        return false; /* Already initialized */
    }

    /* ---- Database Migration (for future schema changes) ---- */
    function migrateDatabase(fromVersion, toVersion) {
        /* Placeholder for future migrations */
        setItem(KEYS.DB_VERSION, toVersion);
    }

    /* ---- Auto ID Generator ---- */
    function generateId(prefix) {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 8);
        return prefix + '_' + timestamp + '_' + random;
    }

    /* ---- Date/Time Helpers ---- */
    function nowISO() {
        return new Date().toISOString();
    }

    function todayString() {
        return new Date().toISOString().split('T')[0];
    }

    function currentMonthString() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    }

    function formatCurrency(amount) {
        const settings = getSettings();
        const num = parseFloat(amount) || 0;
        return settings.currency + num.toLocaleString('en-IN', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        });
    }

    function formatDateTime(isoString) {
        if (!isoString) return '-';
        const d = new Date(isoString);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function formatDate(isoString) {
        if (!isoString) return '-';
        const d = new Date(isoString);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    }

    function formatTime(isoString) {
        if (!isoString) return '-';
        const d = new Date(isoString);
        return d.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function getGreeting() {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 17) return 'Good Afternoon';
        return 'Good Evening';
    }

    /* =====================================================
       USER CRUD OPERATIONS
       ===================================================== */
    function getUsers() {
        return getItem(KEYS.USERS) || [];
    }

    function getUserById(userId) {
        const users = getUsers();
        return users.find(function (u) { return u.id === userId; }) || null;
    }

    function getUserByUsername(username) {
        const users = getUsers();
        return users.find(function (u) {
            return u.username.toLowerCase() === username.toLowerCase();
        }) || null;
    }

    function createUser(userData) {
        const users = getUsers();
        const user = {
            id: generateId('user'),
            username: userData.username,
            password: hashPassword(userData.password),
            fullName: userData.fullName || userData.username,
            role: userData.role || 'user',
            createdAt: nowISO(),
            updatedAt: nowISO(),
            lastLogin: null
        };
        users.push(user);
        setItem(KEYS.USERS, users);
        return user;
    }

    function updateUser(userId, updates) {
        const users = getUsers();
        const index = users.findIndex(function (u) { return u.id === userId; });
        if (index === -1) return null;
        if (updates.password) {
            updates.password = hashPassword(updates.password);
        }
        users[index] = Object.assign({}, users[index], updates, { updatedAt: nowISO() });
        setItem(KEYS.USERS, users);
        return users[index];
    }

    /* =====================================================
       SESSION OPERATIONS
       ===================================================== */
    function setSession(sessionData) {
        const session = {
            userId: sessionData.userId,
            username: sessionData.username,
            fullName: sessionData.fullName,
            role: sessionData.role,
            loginTime: nowISO(),
            expiresAt: getExpiryTime()
        };
        setItem(KEYS.SESSION, session);
        return session;
    }

    function getSession() {
        const session = getItem(KEYS.SESSION);
        if (!session) return null;
        /* Check if session has expired */
        if (new Date(session.expiresAt) < new Date()) {
            clearSession();
            return null;
        }
        return session;
    }

    function clearSession() {
        setItem(KEYS.SESSION, null);
    }

    function getExpiryTime() {
        /* Session expires in 24 hours */
        const expiry = new Date();
        expiry.setHours(expiry.getHours() + 24);
        return expiry.toISOString();
    }

    function isSessionValid() {
        return getSession() !== null;
    }

    /* =====================================================
       REMEMBER ME OPERATIONS
       ===================================================== */
    function setRememberMe(username) {
        setItem(KEYS.REMEMBER, { username: username });
    }

    function getRememberMe() {
        return getItem(KEYS.REMEMBER);
    }

    function clearRememberMe() {
        setItem(KEYS.REMEMBER, null);
    }

    /* =====================================================
       SETTINGS OPERATIONS
       ===================================================== */
    function getSettings() {
        return getItem(KEYS.SETTINGS) || DEFAULT_SETTINGS;
    }

    function updateSettings(updates) {
        const current = getSettings();
        const updated = Object.assign({}, current, updates);
        setItem(KEYS.SETTINGS, updated);
        return updated;
    }

    /* =====================================================
       GROUP OPERATIONS
       ===================================================== */
    function getGroups() {
        return getItem(KEYS.GROUPS) || [];
    }

    function getGroupById(groupId) {
        const groups = getGroups();
        return groups.find(function (g) { return g.id === groupId; }) || null;
    }

    function getActiveGroupId() {
        const session = getSession();
        if (session && session.activeGroupId) {
            return session.activeGroupId;
        }
        const groups = getGroups();
        const activeGroup = groups.find(function (g) { return g.status === 'active'; });
        return activeGroup ? activeGroup.id : null;
    }

    function setActiveGroupId(groupId) {
        const session = getSession();
        if (session) {
            session.activeGroupId = groupId;
            setItem(KEYS.SESSION, session);
        }
    }

    function createGroup(groupData) {
        const groups = getGroups();
        const group = {
            id: generateId('grp'),
            name: groupData.name,
            president: groupData.president,
            secretary: groupData.secretary,
            monthlySavings: parseFloat(groupData.monthlySavings) || 500,
            maxMembers: parseInt(groupData.maxMembers) || 20,
            address: groupData.address || '',
            status: groupData.status || 'active',
            createdAt: nowISO(),
            updatedAt: nowISO()
        };
        groups.push(group);
        setItem(KEYS.GROUPS, groups);
        return group;
    }

    function updateGroup(groupId, updates) {
        const groups = getGroups();
        const index = groups.findIndex(function (g) { return g.id === groupId; });
        if (index === -1) return null;
        groups[index] = Object.assign({}, groups[index], updates, { updatedAt: nowISO() });
        setItem(KEYS.GROUPS, groups);
        return groups[index];
    }

    function deleteGroup(groupId) {
        let groups = getGroups();
        groups = groups.filter(function (g) { return g.id !== groupId; });
        setItem(KEYS.GROUPS, groups);
        return true;
    }

    /* =====================================================
       MEMBER OPERATIONS
       ===================================================== */
    function getMembers(groupId) {
        let members = getItem(KEYS.MEMBERS) || [];
        if (groupId) {
            members = members.filter(function (m) { return m.groupId === groupId; });
        }
        return members;
    }

    function getMemberById(memberId) {
        const members = getItem(KEYS.MEMBERS) || [];
        return members.find(function (m) { return m.id === memberId; }) || null;
    }

    function createMember(memberData) {
        const members = getItem(KEYS.MEMBERS) || [];
        const member = {
            id: generateId('mem'),
            groupId: memberData.groupId || getActiveGroupId(),
            name: memberData.name,
            mobile: memberData.mobile,
            aadhaar: memberData.aadhaar || '',
            pan: memberData.pan ? memberData.pan.toUpperCase() : '',
            address: memberData.address || '',
            joiningDate: memberData.joiningDate || todayString(),
            photo: memberData.photo || '',
            status: memberData.status || 'active',
            createdAt: nowISO(),
            updatedAt: nowISO()
        };
        members.push(member);
        setItem(KEYS.MEMBERS, members);
        return member;
    }

    function updateMember(memberId, updates) {
        const members = getItem(KEYS.MEMBERS) || [];
        const index = members.findIndex(function (m) { return m.id === memberId; });
        if (index === -1) return null;
        if (updates.pan) {
            updates.pan = updates.pan.toUpperCase();
        }
        members[index] = Object.assign({}, members[index], updates, { updatedAt: nowISO() });
        setItem(KEYS.MEMBERS, members);
        return members[index];
    }

    function deleteMember(memberId) {
        let members = getItem(KEYS.MEMBERS) || [];
        members = members.filter(function (m) { return m.id !== memberId; });
        setItem(KEYS.MEMBERS, members);
        return true;
    }

    function getMemberSavingsTotal(memberId) {
        const savings = getItem(KEYS.SAVINGS) || [];
        let total = 0;
        savings.forEach(function (s) {
            if (s.memberId === memberId && s.type !== 'fine') {
                total += parseFloat(s.amount) || 0;
            }
        });
        return total;
    }

    function getMemberFineTotal(memberId) {
        const savings = getItem(KEYS.SAVINGS) || [];
        let total = 0;
        savings.forEach(function (s) {
            if (s.memberId === memberId && s.type === 'fine') {
                total += parseFloat(s.amount) || 0;
            }
        });
        return total;
    }

    /* =====================================================
       SAVINGS OPERATIONS
       ===================================================== */
    function getSavings(groupId) {
        let savings = getItem(KEYS.SAVINGS) || [];
        if (groupId) {
            savings = savings.filter(function (s) { return s.groupId === groupId; });
        }
        return savings;
    }

    function getSavingsByMember(memberId) {
        const savings = getItem(KEYS.SAVINGS) || [];
        return savings.filter(function (s) { return s.memberId === memberId; });
    }

    function getTodaySavings(groupId) {
        const today = todayString();
        let savings = getItem(KEYS.SAVINGS) || [];
        if (groupId) {
            savings = savings.filter(function (s) { return s.groupId === groupId; });
        }
        return savings.filter(function (s) { return s.date === today; });
    }

    function getSavingsByDateRange(groupId, fromDate, toDate) {
        let savings = getItem(KEYS.SAVINGS) || [];
        if (groupId) {
            savings = savings.filter(function (s) { return s.groupId === groupId; });
        }
        return savings.filter(function (s) {
            return s.date >= fromDate && s.date <= toDate;
        });
    }

    function createSaving(savingData) {
        const savings = getItem(KEYS.SAVINGS) || [];
        const saving = {
            id: generateId('sav'),
            groupId: savingData.groupId || getActiveGroupId(),
            memberId: savingData.memberId,
            type: savingData.type || 'monthly',
            amount: parseFloat(savingData.amount) || 0,
            date: savingData.date || todayString(),
            mode: savingData.mode || 'cash',
            remark: savingData.remark || '',
            createdAt: nowISO()
        };
        savings.push(saving);
        setItem(KEYS.SAVINGS, savings);
        return saving;
    }

    function deleteSaving(savingId) {
        let savings = getItem(KEYS.SAVINGS) || [];
        savings = savings.filter(function (s) { return s.id !== savingId; });
        setItem(KEYS.SAVINGS, savings);
        return true;
    }

    function getTotalSavings(groupId) {
        const savings = getSavings(groupId);
        let total = 0;
        savings.forEach(function (s) {
            if (s.type !== 'fine') {
                total += parseFloat(s.amount) || 0;
            }
        });
        return total;
    }

    function getTodayCollectionTotal(groupId) {
        const todaySavings = getTodaySavings(groupId);
        let total = 0;
        todaySavings.forEach(function (s) {
            total += parseFloat(s.amount) || 0;
        });
        return total;
    }

    function getMonthSavingsTotal(groupId, monthStr) {
        const savings = getSavings(groupId);
        const prefix = monthStr || currentMonthString();
        let total = 0;
        savings.forEach(function (s) {
            if (s.date && s.date.startsWith(prefix) && s.type !== 'fine') {
                total += parseFloat(s.amount) || 0;
            }
        });
        return total;
    }

    /* =====================================================
       LOAN OPERATIONS
       ===================================================== */
    function getLoans(groupId) {
        let loans = getItem(KEYS.LOANS) || [];
        if (groupId) {
            loans = loans.filter(function (l) { return l.groupId === groupId; });
        }
        return loans;
    }

    function getLoanById(loanId) {
        const loans = getItem(KEYS.LOANS) || [];
        return loans.find(function (l) { return l.id === loanId; }) || null;
    }

    function getLoansByMember(memberId) {
        const loans = getItem(KEYS.LOANS) || [];
        return loans.filter(function (l) { return l.memberId === memberId; });
    }

    function createLoan(loanData) {
        const loans = getItem(KEYS.LOANS) || [];
        const loan = {
            id: generateId('loan'),
            groupId: loanData.groupId || getActiveGroupId(),
            memberId: loanData.memberId,
            amount: parseFloat(loanData.amount) || 0,
            tenure: parseInt(loanData.tenure) || 12,
            interestType: loanData.interestType || 'simple',
            interestRate: parseFloat(loanData.interestRate) || 12,
            purpose: loanData.purpose || '',
            guarantorId: loanData.guarantorId || '',
            appliedDate: loanData.appliedDate || todayString(),
            status: 'pending',
            approvedDate: null,
            rejectedDate: null,
            closedDate: null,
            emiAmount: parseFloat(loanData.emiAmount) || 0,
            totalInterest: parseFloat(loanData.totalInterest) || 0,
            totalRepayment: parseFloat(loanData.totalRepayment) || 0,
            amountPaid: 0,
            remark: loanData.remark || '',
            createdAt: nowISO(),
            updatedAt: nowISO()
        };
        loans.push(loan);
        setItem(KEYS.LOANS, loans);
        return loan;
    }

    function updateLoan(loanId, updates) {
        const loans = getItem(KEYS.LOANS) || [];
        const index = loans.findIndex(function (l) { return l.id === loanId; });
        if (index === -1) return null;
        loans[index] = Object.assign({}, loans[index], updates, { updatedAt: nowISO() });
        setItem(KEYS.LOANS, loans);
        return loans[index];
    }

    function deleteLoan(loanId) {
        let loans = getItem(KEYS.LOANS) || [];
        loans = loans.filter(function (l) { return l.id !== loanId; });
        setItem(KEYS.LOANS, loans);
        /* Also delete installments */
        let installments = getItem(KEYS.INSTALLMENTS) || [];
        installments = installments.filter(function (i) { return i.loanId !== loanId; });
        setItem(KEYS.INSTALLMENTS, installments);
        return true;
    }

    function getTotalLoansDisbursed(groupId) {
        const loans = getLoans(groupId);
        let total = 0;
        loans.forEach(function (l) {
            if (l.status === 'approved' || l.status === 'closed') {
                total += parseFloat(l.amount) || 0;
            }
        });
        return total;
    }

    function getTotalLoansOutstanding(groupId) {
        const loans = getLoans(groupId);
        let total = 0;
        loans.forEach(function (l) {
            if (l.status === 'approved') {
                total += (parseFloat(l.totalRepayment) || 0) - (parseFloat(l.amountPaid) || 0);
            }
        });
        return total;
    }

    function getPendingLoansCount(groupId) {
        const loans = getLoans(groupId);
        return loans.filter(function (l) { return l.status === 'pending'; }).length;
    }

    function getRejectedLoansCount(groupId) {
        const loans = getLoans(groupId);
        return loans.filter(function (l) { return l.status === 'rejected'; }).length;
    }

    /* =====================================================
       INSTALLMENT OPERATIONS
       ===================================================== */
    function getInstallments(loanId) {
        let installments = getItem(KEYS.INSTALLMENTS) || [];
        if (loanId) {
            installments = installments.filter(function (i) { return i.loanId === loanId; });
        }
        return installments;
    }

    function createInstallment(installmentData) {
        const installments = getItem(KEYS.INSTALLMENTS) || [];
        const installment = {
            id: generateId('inst'),
            loanId: installmentData.loanId,
            groupId: installmentData.groupId || getActiveGroupId(),
            memberId: installmentData.memberId,
            amount: parseFloat(installmentData.amount) || 0,
            principalPart: parseFloat(installmentData.principalPart) || 0,
            interestPart: parseFloat(installmentData.interestPart) || 0,
            date: installmentData.date || todayString(),
            mode: installmentData.mode || 'cash',
            remark: installmentData.remark || '',
            createdAt: nowISO()
        };
        installments.push(installment);
        setItem(KEYS.INSTALLMENTS, installments);

        /* Update loan amountPaid */
        const loan = getLoanById(installmentData.loanId);
        if (loan) {
            const newPaid = (parseFloat(loan.amountPaid) || 0) + (parseFloat(installmentData.amount) || 0);
            updateLoan(installmentData.loanId, { amountPaid: newPaid });

            /* Auto-close if fully paid */
            if (newPaid >= (parseFloat(loan.totalRepayment) || 0)) {
                updateLoan(installmentData.loanId, { status: 'closed', closedDate: todayString() });
            }
        }

        return installment;
    }

    function getTotalEMICollected(groupId) {
        const installments = getInstallments();
        let total = 0;
        installments.forEach(function (i) {
            if (!groupId || i.groupId === groupId) {
                total += parseFloat(i.amount) || 0;
            }
        });
        return total;
    }

    /* =====================================================
       CASHBOOK OPERATIONS
       ===================================================== */
    function getCashbook(groupId) {
        let entries = getItem(KEYS.CASHBOOK) || [];
        if (groupId) {
            entries = entries.filter(function (e) { return e.groupId === groupId; });
        }
        return entries;
    }

    function getCashbookByDateRange(groupId, fromDate, toDate) {
        let entries = getCashbook(groupId);
        return entries.filter(function (e) {
            return e.date >= fromDate && e.date <= toDate;
        });
    }

    function createCashbookEntry(entryData) {
        const entries = getItem(KEYS.CASHBOOK) || [];
        const entry = {
            id: generateId('cash'),
            groupId: entryData.groupId || getActiveGroupId(),
            type: entryData.type,
            category: entryData.category || '',
            amount: parseFloat(entryData.amount) || 0,
            description: entryData.description || '',
            date: entryData.date || todayString(),
            createdAt: nowISO()
        };
        entries.push(entry);
        setItem(KEYS.CASHBOOK, entries);
        return entry;
    }

    function updateCashbookEntry(entryId, updates) {
        const entries = getItem(KEYS.CASHBOOK) || [];
        const index = entries.findIndex(function (e) { return e.id === entryId; });
        if (index === -1) return null;
        entries[index] = Object.assign({}, entries[index], updates);
        setItem(KEYS.CASHBOOK, entries);
        return entries[index];
    }

    function deleteCashbookEntry(entryId) {
        let entries = getItem(KEYS.CASHBOOK) || [];
        entries = entries.filter(function (e) { return e.id !== entryId; });
        setItem(KEYS.CASHBOOK, entries);
        return true;
    }

    function getTotalIncome(groupId) {
        const entries = getCashbook(groupId);
        let total = 0;
        entries.forEach(function (e) {
            if (e.type === 'income') {
                total += parseFloat(e.amount) || 0;
            }
        });
        return total;
    }

    function getTotalExpense(groupId) {
        const entries = getCashbook(groupId);
        let total = 0;
        entries.forEach(function (e) {
            if (e.type === 'expense') {
                total += parseFloat(e.amount) || 0;
            }
        });
        return total;
    }

    /* =====================================================
       CATEGORY OPERATIONS
       ===================================================== */
    function getCategories(type) {
        const categories = getItem(KEYS.CATEGORIES) || [];
        if (type) {
            return categories.filter(function (c) { return c.type === type; });
        }
        return categories;
    }

    function createCategory(catData) {
        const categories = getItem(KEYS.CATEGORIES) || [];
        const category = {
            id: generateId('cat'),
            name: catData.name,
            type: catData.type,
            createdAt: nowISO()
        };
        categories.push(category);
        setItem(KEYS.CATEGORIES, categories);
        return category;
    }

    function updateCategory(catId, updates) {
        const categories = getItem(KEYS.CATEGORIES) || [];
        const index = categories.findIndex(function (c) { return c.id === catId; });
        if (index === -1) return null;
        categories[index] = Object.assign({}, categories[index], updates);
        setItem(KEYS.CATEGORIES, categories);
        return categories[index];
    }

    function deleteCategory(catId) {
        let categories = getItem(KEYS.CATEGORIES) || [];
        categories = categories.filter(function (c) { return c.id !== catId; });
        setItem(KEYS.CATEGORIES, categories);
        return true;
    }

    /* =====================================================
       AUDIT LOG OPERATIONS
       ===================================================== */
    function getAuditLog() {
        return getItem(KEYS.AUDIT) || [];
    }

    function addAuditLog(entry) {
        const logs = getAuditLog();
        const log = {
            id: generateId('aud'),
            type: entry.type || 'info',
            user: entry.user || '',
            action: entry.action || '',
            details: entry.details || '',
            timestamp: nowISO(),
            tab: entry.tab || 'audit-activity'
        };
        logs.unshift(log);
        /* Keep last 500 entries */
        if (logs.length > 500) {
            logs.length = 500;
        }
        setItem(KEYS.AUDIT, logs);
        return log;
    }

    function clearAuditLog() {
        setItem(KEYS.AUDIT, []);
        return true;
    }

    /* =====================================================
       NOTIFICATION OPERATIONS
       ===================================================== */
    function getNotifications() {
        return getItem(KEYS.NOTIFICATIONS) || [];
    }

    function addNotification(notifData) {
        const notifs = getNotifications();
        const notif = {
            id: generateId('ntf'),
            type: notifData.type || 'info',
            title: notifData.title || '',
            message: notifData.message || '',
            read: false,
            link: notifData.link || '',
            createdAt: nowISO()
        };
        notifs.unshift(notif);
        /* Keep last 50 */
        if (notifs.length > 50) {
            notifs.length = 50;
        }
        setItem(KEYS.NOTIFICATIONS, notifs);
        return notif;
    }

    function markNotificationRead(notifId) {
        const notifs = getNotifications();
        const index = notifs.findIndex(function (n) { return n.id === notifId; });
        if (index !== -1) {
            notifs[index].read = true;
            setItem(KEYS.NOTIFICATIONS, notifs);
        }
    }

    function markAllNotificationsRead() {
        const notifs = getNotifications();
        notifs.forEach(function (n) { n.read = true; });
        setItem(KEYS.NOTIFICATIONS, notifs);
    }

    function getUnreadNotificationCount() {
        const notifs = getNotifications();
        return notifs.filter(function (n) { return !n.read; }).length;
    }

    function clearNotifications() {
        setItem(KEYS.NOTIFICATIONS, []);
        return true;
    }

    /* =====================================================
       BACKUP OPERATIONS
       ===================================================== */
    function exportAllData() {
        const data = {};
        const allKeys = Object.values(KEYS);
        allKeys.forEach(function (key) {
            const shortKey = key.replace(PREFIX, '');
            data[shortKey] = getItem(key);
        });
        data._exportDate = nowISO();
        data._version = CURRENT_VERSION;
        data._app = 'BachatGatPro';
        return data;
    }

    function importAllData(data) {
        if (!data || data._app !== 'BachatGatPro') {
            throw new Error('Invalid backup file');
        }
        const allKeys = Object.values(KEYS);
        allKeys.forEach(function (key) {
            const shortKey = key.replace(PREFIX, '');
            if (data[shortKey] !== undefined) {
                setItem(key, data[shortKey]);
            }
        });
        setItem(KEYS.LAST_BACKUP, nowISO());
        return true;
    }

    function clearAllData() {
        const allKeys = Object.values(KEYS);
        allKeys.forEach(function (key) {
            removeItem(key);
        });
        return true;
    }

    function getStorageSize() {
        let total = 0;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(PREFIX)) {
                const value = localStorage.getItem(key);
                total += (key.length + (value ? value.length : 0)) * 2;
            }
        }
        return total;
    }

    function getTotalRecordCount() {
        let count = 0;
        count += getUsers().length;
        count += getGroups().length;
        count += getMembers().length;
        count += getSavings().length;
        count += getLoans().length;
        count += getInstallments().length;
        count += getCashbook().length;
        count += getCategories().length;
        count += getAuditLog().length;
        return count;
    }

    function getLastBackupDate() {
        return getItem(KEYS.LAST_BACKUP);
    }

    function setLastBackupDate() {
        setItem(KEYS.LAST_BACKUP, nowISO());
    }

    /* =====================================================
       EMI CALCULATION UTILITIES
       ===================================================== */
    function calculateEMI(principal, annualRate, tenureMonths, interestType) {
        const P = parseFloat(principal) || 0;
        const r = (parseFloat(annualRate) || 0) / 12 / 100;
        const n = parseInt(tenureMonths) || 1;

        if (P <= 0 || n <= 0) return { emi: 0, totalInterest: 0, totalRepayment: 0 };

        let emi = 0;
        let totalInterest = 0;
        let totalRepayment = 0;

        if (interestType === 'reducing') {
            if (r === 0) {
                emi = P / n;
            } else {
                const factor = Math.pow(1 + r, n);
                emi = P * r * factor / (factor - 1);
            }
            totalRepayment = emi * n;
            totalInterest = totalRepayment - P;
        } else {
            /* Simple interest */
            totalInterest = P * r * 12 * n;
            totalRepayment = P + totalInterest;
            emi = totalRepayment / n;
        }

        return {
            emi: Math.round(emi * 100) / 100,
            totalInterest: Math.round(totalInterest * 100) / 100,
            totalRepayment: Math.round(totalRepayment * 100) / 100
        };
    }

    function generateEMISchedule(principal, annualRate, tenureMonths, interestType) {
        const calc = calculateEMI(principal, annualRate, tenureMonths, interestType);
        const schedule = [];
        let balance = parseFloat(principal) || 0;
        const r = (parseFloat(annualRate) || 0) / 12 / 100;
        const n = parseInt(tenureMonths) || 1;

        if (interestType === 'reducing' && r > 0) {
            for (let i = 1; i <= n; i++) {
                const interestPart = balance * r;
                const principalPart = calc.emi - interestPart;
                balance = Math.max(0, balance - principalPart);
                schedule.push({
                    month: i,
                    emi: calc.emi,
                    principal: Math.round(principalPart * 100) / 100,
                    interest: Math.round(interestPart * 100) / 100,
                    balance: Math.round(balance * 100) / 100
                });
            }
        } else {
            /* Simple interest - equal principal + interest split */
            const monthlyPrincipal = balance / n;
            const monthlyInterest = calc.totalInterest / n;
            for (let i = 1; i <= n; i++) {
                balance = Math.max(0, balance - monthlyPrincipal);
                schedule.push({
                    month: i,
                    emi: calc.emi,
                    principal: Math.round(monthlyPrincipal * 100) / 100,
                    interest: Math.round(monthlyInterest * 100) / 100,
                    balance: Math.round(balance * 100) / 100
                });
            }
        }

        return schedule;
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        KEYS: KEYS,
        initializeDatabase: initializeDatabase,
        generateId: generateId,
        nowISO: nowISO,
        todayString: todayString,
        currentMonthString: currentMonthString,
        formatCurrency: formatCurrency,
        formatDateTime: formatDateTime,
        formatDate: formatDate,
        formatTime: formatTime,
        getGreeting: getGreeting,
        hashPassword: hashPassword,
        /* Users */
        getUsers: getUsers,
        getUserById: getUserById,
        getUserByUsername: getUserByUsername,
        createUser: createUser,
        updateUser: updateUser,
        /* Session */
        setSession: setSession,
        getSession: getSession,
        clearSession: clearSession,
        isSessionValid: isSessionValid,
        /* Remember Me */
        setRememberMe: setRememberMe,
        getRememberMe: getRememberMe,
        clearRememberMe: clearRememberMe,
        /* Settings */
        getSettings: getSettings,
        updateSettings: updateSettings,
        /* Groups */
        getGroups: getGroups,
        getGroupById: getGroupById,
        getActiveGroupId: getActiveGroupId,
        setActiveGroupId: setActiveGroupId,
        createGroup: createGroup,
        updateGroup: updateGroup,
        deleteGroup: deleteGroup,
        /* Members */
        getMembers: getMembers,
        getMemberById: getMemberById,
        createMember: createMember,
        updateMember: updateMember,
        deleteMember: deleteMember,
        getMemberSavingsTotal: getMemberSavingsTotal,
        getMemberFineTotal: getMemberFineTotal,
        /* Savings */
        getSavings: getSavings,
        getSavingsByMember: getSavingsByMember,
        getTodaySavings: getTodaySavings,
        getSavingsByDateRange: getSavingsByDateRange,
        createSaving: createSaving,
        deleteSaving: deleteSaving,
        getTotalSavings: getTotalSavings,
        getTodayCollectionTotal: getTodayCollectionTotal,
        getMonthSavingsTotal: getMonthSavingsTotal,
        /* Loans */
        getLoans: getLoans,
        getLoanById: getLoanById,
        getLoansByMember: getLoansByMember,
        createLoan: createLoan,
        updateLoan: updateLoan,
        deleteLoan: deleteLoan,
        getTotalLoansDisbursed: getTotalLoansDisbursed,
        getTotalLoansOutstanding: getTotalLoansOutstanding,
        getPendingLoansCount: getPendingLoansCount,
        getRejectedLoansCount: getRejectedLoansCount,
        /* Installments */
        getInstallments: getInstallments,
        createInstallment: createInstallment,
        getTotalEMICollected: getTotalEMICollected,
        /* Cashbook */
        getCashbook: getCashbook,
        getCashbookByDateRange: getCashbookByDateRange,
        createCashbookEntry: createCashbookEntry,
        updateCashbookEntry: updateCashbookEntry,
        deleteCashbookEntry: deleteCashbookEntry,
        getTotalIncome: getTotalIncome,
        getTotalExpense: getTotalExpense,
        /* Categories */
        getCategories: getCategories,
        createCategory: createCategory,
        updateCategory: updateCategory,
        deleteCategory: deleteCategory,
        /* Audit */
        getAuditLog: getAuditLog,
        addAuditLog: addAuditLog,
        clearAuditLog: clearAuditLog,
        /* Notifications */
        getNotifications: getNotifications,
        addNotification: addNotification,
        markNotificationRead: markNotificationRead,
        markAllNotificationsRead: markAllNotificationsRead,
        getUnreadNotificationCount: getUnreadNotificationCount,
        clearNotifications: clearNotifications,
        /* Backup */
        exportAllData: exportAllData,
        importAllData: importAllData,
        clearAllData: clearAllData,
        getStorageSize: getStorageSize,
        getTotalRecordCount: getTotalRecordCount,
        getLastBackupDate: getLastBackupDate,
        setLastBackupDate: setLastBackupDate,
        /* EMI */
        calculateEMI: calculateEMI,
        generateEMISchedule: generateEMISchedule
    };
})();
