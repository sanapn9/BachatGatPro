/* =====================================================
   BachatGatPro - Reports Module
   reports.js - Member, Savings, Loan, Fine, Cashbook,
   Monthly, Yearly, Custom Date reports with charts,
   print, PDF and Excel export
   Depends on: storage.js, auth.js, router.js, app.js, members.js
   Uses existing HTML IDs from index.html exactly
   ===================================================== */

const Reports = (function () {
    'use strict';

    /* ---- Chart.js loaded flag ---- */
    var _chartJsLoaded = false;
    var _chartInstances = {};

    /* =====================================================
       PRIVATE: Load Chart.js Dynamically
       Since index.html doesn't include Chart.js CDN,
       we load it dynamically when first chart is needed
       ===================================================== */
    function _ensureChartJs() {
        if (_chartJsLoaded) return Promise.resolve(true);

        return new Promise(function (resolve) {
            if (typeof Chart !== 'undefined') {
                _chartJsLoaded = true;
                resolve(true);
                return;
            }

            var script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
            script.onload = function () {
                _chartJsLoaded = true;
                resolve(true);
            };
            script.onerror = function () {
                console.warn('Chart.js failed to load. Charts will be rendered as tables.');
                resolve(false);
            };
            document.head.appendChild(script);
        });
    }

    /* =====================================================
       PRIVATE: Get Chart Theme Colors
       ===================================================== */
    function _getChartColors() {
        var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        return {
            text: isDark ? '#CBD5E1' : '#334155',
            textMuted: isDark ? '#64748B' : '#94A3B8',
            gridColor: isDark ? 'rgba(148,163,184,0.12)' : 'rgba(0,0,0,0.06)',
            primary: '#0D9488',
            primaryLight: '#14B8A6',
            success: '#10B981',
            danger: '#EF4444',
            warning: '#F59E0B',
            info: '#3B82F6',
            purple: '#8B5CF6',
            pink: '#EC4899',
            cyan: '#06B6D4',
            primaryBg: isDark ? 'rgba(13,148,136,0.2)' : 'rgba(13,148,136,0.1)',
            successBg: isDark ? 'rgba(16,185,129,0.2)' : 'rgba(16,185,129,0.1)',
            dangerBg: isDark ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.1)',
            warningBg: isDark ? 'rgba(245,158,11,0.2)' : 'rgba(245,158,11,0.1)',
            infoBg: isDark ? 'rgba(59,130,246,0.2)' : 'rgba(59,130,246,0.1)',
            purpleBg: isDark ? 'rgba(139,92,246,0.2)' : 'rgba(139,92,246,0.1)',
            pinkBg: isDark ? 'rgba(236,72,153,0.2)' : 'rgba(236,72,153,0.1)',
            cyanBg: isDark ? 'rgba(6,182,213,0.2)' : 'rgba(6,182,213,0.1)'
        };
    }

    /* =====================================================
       PRIVATE: Create or Update Chart
       ===================================================== */
    function _createChart(canvasId, config) {
        var canvas = document.getElementById(canvasId);
        if (!canvas) return null;

        if (_chartInstances[canvasId]) {
            _chartInstances[canvasId].destroy();
            delete _chartInstances[canvasId];
        }

        if (!_chartJsLoaded) return null;

        var ctx = canvas.getContext('2d');
        var chart = new Chart(ctx, config);
        _chartInstances[canvasId] = chart;
        return chart;
    }

    /* =====================================================
       PRIVATE: Render Simple Table Chart (fallback when no Chart.js)
       ===================================================== */
    function _renderTableFallback(canvasId, data, labels) {
        var canvas = document.getElementById(canvasId);
        if (!canvas) return;

        var container = canvas.parentElement;
        if (!container) return;

        /* Replace canvas with a table */
        var table = document.createElement('div');
        table.style.width = '100%';
        table.style.overflowX = 'auto';

        var html = '<table class="table table-sm" style="margin:0;">';
        html += '<thead><tr><th>#</th><th>' + (labels.label1 || 'Category') + '</th><th>' + (labels.value || 'Amount') + '</th></tr></thead><tbody>';

        for (var i = 0; i < data.length; i++) {
            html += '<tr>';
            html += '<td>' + (i + 1) + '</td>';
            html += '<td>' + AppUtils.escapeHtml(data[i].label) + '</td>';
            html += '<td style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(data[i].value) + '</td>';
            html += '</tr>';
        }

        html += '</tbody></table>';
        table.innerHTML = html;

        canvas.style.display = 'none';
        container.appendChild(table);
    }

    /* =====================================================
       PRIVATE: Destroy Chart and Restore Canvas
       ===================================================== */
    function _resetChart(canvasId) {
        if (_chartInstances[canvasId]) {
            _chartInstances[canvasId].destroy();
            delete _chartInstances[canvasId];
        }

        /* Remove fallback tables */
        var canvas = document.getElementById(canvasId);
        if (canvas) {
            canvas.style.display = '';
            var container = canvas.parentElement;
            if (container) {
                var tables = container.querySelectorAll('table');
                for (var i = 0; i < tables.length; i++) {
                    if (tables[i].parentElement === container) {
                        container.removeChild(tables[i]);
                    }
                }
            }
        }
    }

    /* =====================================================
       PRIVATE: Populate Report Member Selects
       ===================================================== */
    function _populateReportMemberSelect(selectId, includeAll) {
        var el = document.getElementById(selectId);
        if (!el) return;

        var groupId = Storage.getActiveGroupId();
        var members = Storage.getMembers(groupId);

        var html = '';
        if (includeAll !== false) {
            html += '<option value="">-- All Members --</option>';
        }

        for (var i = 0; i < members.length; i++) {
            html += '<option value="' + members[i].id + '">' + AppUtils.escapeHtml(members[i].name) + '</option>';
        }

        el.innerHTML = html;
    }

    /* =====================================================
       PRIVATE: Set Default Dates
       ===================================================== */
    function _setReportDefaultDates() {
        var now = new Date();
        var firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        var fromStr = firstOfMonth.toISOString().split('T')[0];
        var toStr = now.toISOString().split('T')[0];

        _setVal('report-loan-from', fromStr);
        _setVal('report-loan-to', toStr);
        _setVal('report-cashbook-from', fromStr);
        _setVal('report-cashbook-to', toStr);
        _setVal('report-custom-from', fromStr);
        _setVal('report-custom-to', toStr);
    }

    function _setVal(id, value) {
        var el = document.getElementById(id);
        if (el) el.value = value || '';
    }

    function _getVal(id) {
        var el = document.getElementById(id);
        return el ? el.value : '';
    }

    /* =====================================================
       PRIVATE: Enable/Disable Export Buttons
       ===================================================== */
    function _setExportButtonsEnabled(containerId, enabled) {
        var container = document.getElementById(containerId);
        if (!container) return;

        var btns = container.querySelectorAll('.report-export-btn');
        for (var i = 0; i < btns.length; i++) {
            btns[i].disabled = !enabled;
        }
    }

    /* =====================================================
       PRIVATE: Export - Print
       ===================================================== */
    function _printReport(containerId, title) {
        var container = document.getElementById(containerId);
        if (!container) return;

        var printWindow = window.open('', '_blank', 'width=900,height=700');
        printWindow.document.write(
            '<!DOCTYPE html><html><head>' +
            '<title>' + AppUtils.escapeHtml(title || 'Report') + '</title>' +
            '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">' +
            '<style>' +
            'body{font-family:"Poppins",sans-serif;padding:20px;color:#222;font-size:13px;}' +
            'h2{text-align:center;margin-bottom:5px;font-size:18px;}' +
            '.print-sub{text-align:center;color:#666;margin-bottom:20px;font-size:12px;}' +
            '.card{border:1px solid #ddd;border-radius:8px;margin-bottom:16px;overflow:hidden;}' +
            '.card-header{background:#f8f9fa;padding:10px 16px;font-weight:600;font-size:13px;border-bottom:1px solid #ddd;}' +
            '.card-body{padding:0;}' +
            '.report-summary-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;}' +
            '.report-summary-card{border:1px solid #ddd;border-radius:8px;padding:12px;text-align:center;}' +
            '.report-summary-card p{font-size:11px;color:#888;margin:0 0 4px 0;text-transform:uppercase;}' +
            '.report-summary-card h3{font-size:16px;margin:0;color:#222;}' +
            'table{width:100%;border-collapse:collapse;font-size:12px;}' +
            'th{background:#f0f0f0;padding:8px 10px;text-align:left;font-weight:600;border-bottom:2px solid #ddd;}' +
            'td{padding:7px 10px;border-bottom:1px solid #eee;}' +
            'tr:last-child td{border-bottom:none;}' +
            '.text-success{color:#059669;}' +
            '.text-danger{color:#DC2626;}' +
            '.text-primary{color:#0D9488;}' +
            '.status-badge{padding:2px 8px;border-radius:12px;font-size:11px;font-weight:500;display:inline-block;}' +
            '.status-badge.active{background:#ECFDF5;color:#059669;}' +
            '.status-badge.approved{background:#ECFDF5;color:#059669;}' +
            '.status-badge.pending{background:#FFFBEB;color:#D97706;}' +
            '.status-badge.rejected{background:#FEF2F2;color:#DC2626;}' +
            '.status-badge.closed{background:#FEF2F2;color:#DC2626;}' +
            '.chart-card{border:1px solid #ddd;border-radius:8px;margin-bottom:16px;overflow:hidden;}' +
            '.chart-card-header{background:#f8f9fa;padding:10px 16px;font-weight:600;font-size:13px;border-bottom:1px solid #ddd;}' +
            '.chart-card-body{padding:12px;}' +
            '.print-footer{margin-top:20px;text-align:center;font-size:11px;color:#999;border-top:1px solid #eee;padding-top:10px;}' +
            '</style></head><body>'
        );

        /* Clone content */
        var clone = container.cloneNode(true);

        /* Remove canvas elements in print */
        var canvases = clone.querySelectorAll('canvas');
        for (var i = 0; i < canvases.length; i++) {
            try {
                var imgData = canvases[i].toDataURL('image/png');
                var img = document.createElement('img');
                img.src = imgData;
                img.style.maxWidth = '100%';
                img.style.height = 'auto';
                canvases[i].parentNode.replaceChild(img, canvases[i]);
            } catch (e) {
                /* Canvas tainted or empty */
                canvases[i].style.display = 'none';
            }
        }

        printWindow.document.body.appendChild(clone);

        printWindow.document.write(
            '<div class="print-footer">' +
            'Generated by BachatGatPro on ' + Storage.formatDateTime(Storage.nowISO()) +
            '</div></body></html>'
        );

        printWindow.document.close();
        printWindow.focus();
        setTimeout(function () {
            printWindow.print();
        }, 300);
    }

    /* =====================================================
       PRIVATE: Export - CSV (Excel Compatible)
       ===================================================== */
    function _exportCSV(containerId, filename) {
        var container = document.getElementById(containerId);
        if (!container) return;

        var tables = container.querySelectorAll('table');
        if (tables.length === 0) {
            Toast.warning('No data to export.', 'Export');
            return;
        }

        var csvContent = '';

        for (var t = 0; t < tables.length; t++) {
            var rows = tables[t].querySelectorAll('tr');
            for (var r = 0; r < rows.length; r++) {
                var cells = rows[r].querySelectorAll('th, td');
                var rowData = [];
                for (var c = 0; c < cells.length; c++) {
                    rowData.push('"' + cells[c].textContent.replace(/"/g, '""').trim() + '"');
                }
                csvContent += rowData.join(',') + '\n';
            }
            if (t < tables.length - 1) csvContent += '\n\n';
        }

        /* BOM for Excel UTF-8 */
        var blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = (filename || 'report') + '.csv';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        Toast.success('CSV exported successfully.', 'Export Complete');
    }

    /* =====================================================
       PRIVATE: Export - PDF (via print dialog, PDF name)
       ===================================================== */
    function _exportPDF(containerId, title, filename) {
        var container = document.getElementById(containerId);
        if (!container) return;

        var printWindow = window.open('', '_blank', 'width=900,height=700');
        printWindow.document.write(
            '<!DOCTYPE html><html><head>' +
            '<title>' + AppUtils.escapeHtml(filename || title || 'Report') + '</title>' +
            '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">' +
            '<style>' +
            '@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}' +
            'body{font-family:"Poppins",sans-serif;padding:20px;color:#222;font-size:13px;}' +
            'h2{text-align:center;margin-bottom:5px;font-size:18px;}' +
            '.print-sub{text-align:center;color:#666;margin-bottom:20px;font-size:12px;}' +
            '.card{border:1px solid #ddd;border-radius:8px;margin-bottom:16px;overflow:hidden;break-inside:avoid;}' +
            '.card-header{background:#f8f9fa;padding:10px 16px;font-weight:600;font-size:13px;border-bottom:1px solid #ddd;}' +
            '.card-body{padding:0;}' +
            '.report-summary-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;}' +
            '.report-summary-card{border:1px solid #ddd;border-radius:8px;padding:12px;text-align:center;break-inside:avoid;}' +
            '.report-summary-card p{font-size:11px;color:#888;margin:0 0 4px 0;text-transform:uppercase;}' +
            '.report-summary-card h3{font-size:16px;margin:0;color:#222;}' +
            'table{width:100%;border-collapse:collapse;font-size:12px;}' +
            'th{background:#f0f0f0;padding:8px 10px;text-align:left;font-weight:600;border-bottom:2px solid #ddd;}' +
            'td{padding:7px 10px;border-bottom:1px solid #eee;}' +
            'tr:last-child td{border-bottom:none;}' +
            '.text-success{color:#059669;}' +
            '.text-danger{color:#DC2626;}' +
            '.text-primary{color:#0D9488;}' +
            '.text-warning{color:#D97706;}' +
            '.status-badge{padding:2px 8px;border-radius:12px;font-size:11px;font-weight:500;display:inline-block;}' +
            '.status-badge.active,.status-badge.approved{background:#ECFDF5;color:#059669;}' +
            '.status-badge.pending{background:#FFFBEB;color:#D97706;}' +
            '.status-badge.rejected,.status-badge.closed{background:#FEF2F2;color:#DC2626;}' +
            '.chart-card{border:1px solid #ddd;border-radius:8px;margin-bottom:16px;break-inside:avoid;}' +
            '.chart-card-header{background:#f8f9fa;padding:10px 16px;font-weight:600;font-size:13px;border-bottom:1px solid #ddd;}' +
            '.chart-card-body{padding:12px;text-align:center;}' +
            '.print-footer{margin-top:20px;text-align:center;font-size:11px;color:#999;border-top:1px solid #eee;padding-top:10px;}' +
            '</style></head><body>'
        );

        var clone = container.cloneNode(true);

        var canvases = clone.querySelectorAll('canvas');
        for (var i = 0; i < canvases.length; i++) {
            try {
                var imgData = canvases[i].toDataURL('image/png');
                var img = document.createElement('img');
                img.src = imgData;
                img.style.maxWidth = '100%';
                img.style.height = 'auto';
                canvases[i].parentNode.replaceChild(img, canvases[i]);
            } catch (e) {
                canvases[i].style.display = 'none';
            }
        }

        printWindow.document.body.appendChild(clone);

        printWindow.document.write(
            '<div class="print-footer">' +
            'Generated by BachatGatPro on ' + Storage.formatDateTime(Storage.nowISO()) +
            '</div></body></html>'
        );

        printWindow.document.close();
        printWindow.focus();
        setTimeout(function () {
            printWindow.print();
        }, 300);

        Toast.info('Use Save as PDF in print dialog.', 'Export PDF');
    }

    /* =====================================================
       MEMBER REPORT
       ===================================================== */
    function _initMemberReport() {
        _populateReportMemberSelect('report-member-select');
        _bindReportBtn('report-member-generate', _generateMemberReport);
        _bindExportBtns('page-report-member', 'member');
    }

    function _generateMemberReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var memberId = _getVal('report-member-select');
        var members = Storage.getMembers(groupId);
        if (memberId) {
            members = members.filter(function (m) { return m.id === memberId; });
        }

        if (members.length === 0) {
            _renderEmptyReportTable('report-member-tbody', 'report-member-result');
            return;
        }

        var html = '';
        for (var i = 0; i < members.length; i++) {
            var m = members[i];
            var totalSavings = Storage.getMemberSavingsTotal(m.id);
            var totalFines = Storage.getMemberFineTotal(m.id);
            var loans = Storage.getLoansByMember(m.id);
            var approvedLoans = loans.filter(function (l) { return l.status === 'approved'; });
            var outstanding = 0;
            var totalBorrowed = 0;

            for (var j = 0; j < approvedLoans.length; j++) {
                outstanding += (parseFloat(approvedLoans[j].totalRepayment) || 0) - (parseFloat(approvedLoans[j].amountPaid) || 0);
                totalBorrowed += parseFloat(approvedLoans[j].amount) || 0;
            }

            html +=
                '<tr>' +
                '<td><strong>' + AppUtils.escapeHtml(m.name) + '</strong></td>' +
                '<td>' + AppUtils.escapeHtml(m.mobile) + '</td>' +
                '<td>' + Storage.formatDate(m.joiningDate) + '</td>' +
                '<td class="text-primary" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(totalSavings) + '</td>' +
                '<td class="text-danger">' + Storage.formatCurrency(totalFines) + '</td>' +
                '<td>' + Storage.formatCurrency(totalBorrowed) + '</td>' +
                '<td class="text-warning" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(outstanding) + '</td>' +
                '<td><span class="status-badge ' + m.status + '">' + _capitalizeFirst(m.status) + '</span></td>' +
                '</tr>';
        }

        var tbody = document.getElementById('report-member-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-member-result');
        if (resultEl) resultEl.classList.remove('hidden');

        _setExportButtonsEnabled('page-report-member', true);
        Toast.success('Member report generated.', 'Report');
    }

    /* =====================================================
       SAVINGS REPORT
       ===================================================== */
    function _initSavingsReport() {
        _populateReportMemberSelect('report-savings-member');
        var monthEl = document.getElementById('report-savings-month');
        if (monthEl && !monthEl.value) {
            monthEl.value = Storage.currentMonthString();
        }
        _bindReportBtn('report-savings-generate', _generateSavingsReport);
        _bindExportBtns('page-report-savings', 'savings');
    }

    function _generateSavingsReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var memberId = _getVal('report-savings-member');
        var monthStr = _getVal('report-savings-month');

        if (!monthStr) {
            Toast.error('Please select a month.', 'Validation Error');
            return;
        }

        var allSavings = Storage.getSavings(groupId);
        var filtered = allSavings;

        if (memberId) {
            filtered = filtered.filter(function (s) { return s.memberId === memberId; });
        }
        if (monthStr) {
            filtered = filtered.filter(function (s) { return s.date && s.date.startsWith(monthStr); });
        }

        /* Aggregate by member */
        var memberMap = {};
        for (var i = 0; i < filtered.length; i++) {
            var s = filtered[i];
            if (!memberMap[s.memberId]) {
                var mem = Storage.getMemberById(s.memberId);
                memberMap[s.memberId] = {
                    name: mem ? mem.name : 'Unknown',
                    monthly: 0,
                    daily: 0,
                    extra: 0,
                    fine: 0,
                    total: 0
                };
            }
            memberMap[s.memberId][s.type] += parseFloat(s.amount) || 0;
            memberMap[s.memberId].total += parseFloat(s.amount) || 0;
        }

        var entries = Object.keys(memberMap).map(function (id) {
            return { id: id, name: memberMap[id].name, monthly: memberMap[id].monthly, daily: memberMap[id].daily, extra: memberMap[id].extra, fine: memberMap[id].fine, total: memberMap[id].total };
        });

        entries.sort(function (a, b) { return b.total - a.total; });

        /* Render table */
        var html = '';
        var grandMonthly = 0, grandDaily = 0, grandExtra = 0, grandFine = 0, grandTotal = 0;

        for (var j = 0; j < entries.length; j++) {
            var e = entries[j];
            grandMonthly += e.monthly;
            grandDaily += e.daily;
            grandExtra += e.extra;
            grandFine += e.fine;
            grandTotal += e.total;

            html +=
                '<tr>' +
                '<td><strong>' + AppUtils.escapeHtml(e.name) + '</strong></td>' +
                '<td>' + Storage.formatCurrency(e.monthly) + '</td>' +
                '<td>' + Storage.formatCurrency(e.daily) + '</td>' +
                '<td>' + Storage.formatCurrency(e.extra) + '</td>' +
                '<td class="text-danger">' + Storage.formatCurrency(e.fine) + '</td>' +
                '<td class="text-primary" style="font-weight:var(--font-weight-bold);">' + Storage.formatCurrency(e.total) + '</td>' +
                '</tr>';
        }

        /* Totals row */
        html +=
            '<tr style="font-weight:var(--font-weight-bold);background:var(--bg-surface-alt);">' +
            '<td>TOTAL</td>' +
            '<td>' + Storage.formatCurrency(grandMonthly) + '</td>' +
            '<td>' + Storage.formatCurrency(grandDaily) + '</td>' +
            '<td>' + Storage.formatCurrency(grandExtra) + '</td>' +
            '<td class="text-danger">' + Storage.formatCurrency(grandFine) + '</td>' +
            '<td class="text-primary">' + Storage.formatCurrency(grandTotal) + '</td>' +
            '</tr>';

        var tbody = document.getElementById('report-savings-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-savings-result');
        if (resultEl) resultEl.classList.remove('hidden');

        /* Render chart */
        _renderSavingsChart(entries);

        _setExportButtonsEnabled('page-report-savings', true);
        Toast.success('Savings report generated.', 'Report');
    }

    function _renderSavingsChart(data) {
        _resetChart('chart-report-savings-bar');

        _ensureChartJs().then(function (loaded) {
            if (!loaded) {
                _renderTableFallback('chart-report-savings-bar', data, { label1: 'Member', value: 'Total' });
                return;
            }

            var colors = _getChartColors();
            var labels = data.map(function (d) { return d.name; });
            var monthlyData = data.map(function (d) { return d.monthly; });
            var extraData = data.map(function (d) { return d.extra; });
            var fineData = data.map(function (d) { return d.fine; });

            _createChart('chart-report-savings-bar', {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Monthly Savings',
                            data: monthlyData,
                            backgroundColor: colors.primaryBg,
                            borderColor: colors.primary,
                            borderWidth: 1,
                            borderRadius: 4
                        },
                        {
                            label: 'Extra Savings',
                            data: extraData,
                            backgroundColor: colors.infoBg,
                            borderColor: colors.info,
                            borderWidth: 1,
                            borderRadius: 4
                        },
                        {
                            label: 'Fines',
                            data: fineData,
                            backgroundColor: colors.dangerBg,
                            borderColor: colors.danger,
                            borderWidth: 1,
                            borderRadius: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: colors.text, font: { family: 'Poppins', size: 11 }, boxWidth: 12, padding: 12 }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 }, maxRotation: 45 },
                            grid: { color: colors.gridColor }
                        },
                        y: {
                            beginAtZero: true,
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 }, callback: function(v) { return Storage.formatCurrency(v); } },
                            grid: { color: colors.gridColor }
                        }
                    }
                }
            });
        });
    }

    /* =====================================================
       LOAN REPORT
       ===================================================== */
    function _initLoanReport() {
        _setReportDefaultDates();
        var statusEl = document.getElementById('report-loan-status');
        if (statusEl && !statusEl.value) statusEl.value = 'all';
        _bindReportBtn('report-loan-generate', _generateLoanReport);
        _bindExportBtns('page-report-loan', 'loan');
    }

    function _generateLoanReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var statusFilter = _getVal('report-loan-status');
        var fromDate = _getVal('report-loan-from');
        var toDate = _getVal('report-loan-to');

        var loans = Storage.getLoans(groupId);
        var filtered = loans;

        if (statusFilter !== 'all') {
            filtered = filtered.filter(function (l) { return l.status === statusFilter; });
        }
        if (fromDate) {
            filtered = filtered.filter(function (l) { return l.appliedDate >= fromDate; });
        }
        if (toDate) {
            filtered = filtered.filter(function (l) { return l.appliedDate <= toDate; });
        }

        /* Summary cards */
        var totalDisbursed = 0, totalCollected = 0, totalOutstanding = 0, totalInterestEarned = 0;

        for (var i = 0; i < filtered.length; i++) {
            var l = filtered[i];
            if (l.status === 'approved' || l.status === 'closed') {
                totalDisbursed += parseFloat(l.amount) || 0;
                totalCollected += parseFloat(l.amountPaid) || 0;
                totalOutstanding += (parseFloat(l.totalRepayment) || 0) - (parseFloat(l.amountPaid) || 0);
                totalInterestEarned += parseFloat(l.totalInterest) || 0;
            }
        }

        _setTextContent('report-loan-disbursed', Storage.formatCurrency(totalDisbursed));
        _setTextContent('report-loan-collected', Storage.formatCurrency(totalCollected));
        _setTextContent('report-loan-outstanding', Storage.formatCurrency(totalOutstanding));
        _setTextContent('report-loan-interest-earned', Storage.formatCurrency(totalInterestEarned));

        /* Table */
        var html = '';
        for (var j = 0; j < filtered.length; j++) {
            var ln = filtered[j];
            var member = Storage.getMemberById(ln.memberId);
            var memberName = member ? member.name : 'Unknown';
            var outstanding = (parseFloat(ln.totalRepayment) || 0) - (parseFloat(ln.amountPaid) || 0);

            html +=
                '<tr>' +
                '<td><strong>' + AppUtils.escapeHtml(memberName) + '</strong></td>' +
                '<td>' + Storage.formatCurrency(ln.amount) + '</td>' +
                '<td>' + ln.interestRate + '% ' + (ln.interestType === 'reducing' ? 'Red.' : 'Sim.') + '</td>' +
                '<td>' + Storage.formatCurrency(ln.emiAmount) + '</td>' +
                '<td class="text-primary">' + Storage.formatCurrency(ln.amountPaid || 0) + '</td>' +
                '<td class="text-warning" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(Math.max(0, outstanding)) + '</td>' +
                '<td><span class="status-badge ' + ln.status + '">' + _capitalizeFirst(ln.status) + '</span></td>' +
                '</tr>';
        }

        if (filtered.length === 0) {
            html = _emptyRow(8);
        }

        var tbody = document.getElementById('report-loan-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-loan-result');
        if (resultEl) resultEl.classList.remove('hidden');

        _setExportButtonsEnabled('page-report-loan', true);
        Toast.success('Loan report generated.', 'Report');
    }

    /* =====================================================
       FINE REPORT
       ===================================================== */
    function _initFineReport() {
        var monthEl = document.getElementById('report-fine-month');
        if (monthEl && !monthEl.value) {
            monthEl.value = Storage.currentMonthString();
        }
        _bindReportBtn('report-fine-generate', _generateFineReport);
        _bindExportBtns('page-report-fine', 'fine');
    }

    function _generateFineReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var monthStr = _getVal('report-fine-month');
        if (!monthStr) { Toast.error('Please select a month.', 'Validation Error'); return; }

        var allSavings = Storage.getSavings(groupId);
        var fines = allSavings.filter(function (s) {
            return s.type === 'fine' && s.date && s.date.startsWith(monthStr);
        });

        fines.sort(function (a, b) { return b.date.localeCompare(a.date); });

        var totalFines = 0;
        var html = '';

        for (var i = 0; i < fines.length; i++) {
            var f = fines[i];
            var member = Storage.getMemberById(f.memberId);
            totalFines += parseFloat(f.amount) || 0;

            html +=
                '<tr>' +
                '<td><strong>' + AppUtils.escapeHtml(member ? member.name : 'Unknown') + '</strong></td>' +
                '<td>' + Storage.formatDate(f.date) + '</td>' +
                '<td>' + AppUtils.escapeHtml(f.remark || f.type) + '</td>' +
                '<td class="text-danger" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(f.amount) + '</td>' +
                '</tr>';
        }

        if (fines.length === 0) {
            html = _emptyRow(4);
        }

        /* Add total row */
        if (fines.length > 0) {
            html +=
                '<tr style="font-weight:var(--font-weight-bold);background:var(--bg-surface-alt);">' +
                '<td colspan="3" style="text-align:right;">TOTAL</td>' +
                '<td class="text-danger">' + Storage.formatCurrency(totalFines) + '</td>' +
                '</tr>';
        }

        var tbody = document.getElementById('report-fine-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-fine-result');
        if (resultEl) resultEl.classList.remove('hidden');

        _setExportButtonsEnabled('page-report-fine', true);
        Toast.success('Fine report generated. Total fines: ' + Storage.formatCurrency(totalFines), 'Report');
    }

    /* =====================================================
       CASHBOOK REPORT
       ===================================================== */
    function _initCashbookReport() {
        _setReportDefaultDates();
        _bindReportBtn('report-cashbook-generate', _generateCashbookReport);
        _bindExportBtns('page-report-cashbook', 'cashbook');
    }

    function _generateCashbookReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var fromDate = _getVal('report-cashbook-from');
        var toDate = _getVal('report-cashbook-to');

        var entries = Storage.getCashbookByDateRange(groupId, fromDate, toDate);

        entries.sort(function (a, b) { return a.date.localeCompare(b.date); });

        var totalIncome = 0, totalExpense = 0;

        for (var i = 0; i < entries.length; i++) {
            if (entries[i].type === 'income') {
                totalIncome += parseFloat(entries[i].amount) || 0;
            } else {
                totalExpense += parseFloat(entries[i].amount) || 0;
            }
        }

        /* Table */
        var html = '';
        for (var j = 0; j < entries.length; j++) {
            var e = entries[j];
            var isIncome = e.type === 'income';

            html +=
                '<tr>' +
                '<td>' + Storage.formatDate(e.date) + '</td>' +
                '<td><span class="transaction-type-badge ' + (isIncome ? 'income' : 'expense') + '">' + _capitalizeFirst(e.type) + '</span></td>' +
                '<td>' + AppUtils.escapeHtml(e.category || '-') + '</td>' +
                '<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + AppUtils.escapeHtml(e.description || '') + '">' + AppUtils.escapeHtml(e.description || '-') + '</td>' +
                '<td>' + (isIncome ? '<span class="amount-credit">' + Storage.formatCurrency(e.amount) + '</span>' : '-') + '</td>' +
                '<td>' + (!isIncome ? '<span class="amount-debit">' + Storage.formatCurrency(e.amount) + '</span>' : '-') + '</td>' +
                '</tr>';
        }

        if (entries.length === 0) {
            html = _emptyRow(7);
        }

        var tbody = document.getElementById('report-cashbook-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-cashbook-result');
        if (resultEl) resultEl.classList.remove('hidden');

        /* Chart */
        _renderCashbookChart(entries, fromDate, toDate);

        _setExportButtonsEnabled('page-report-cashbook', true);
        Toast.success('Cashbook report generated.', 'Report');
    }

    function _renderCashbookChart(entries, fromDate, toDate) {
        _resetChart('chart-report-cashbook');

        _ensureChartJs().then(function (loaded) {
            if (!loaded) return;

            /* Aggregate by date */
            var dateMap = {};
            for (var i = 0; i < entries.length; i++) {
                if (!dateMap[entries[i].date]) {
                    dateMap[entries[i].date] = { income: 0, expense: 0 };
                }
                if (entries[i].type === 'income') {
                    dateMap[entries[i].date].income += parseFloat(entries[i].amount) || 0;
                } else {
                    dateMap[entries[i].date].expense += parseFloat(entries[i].amount) || 0;
                }
            }

            var dates = Object.keys(dateMap).sort();
            var incomeData = dates.map(function (d) { return dateMap[d].income; });
            var expenseData = dates.map(function (d) { return dateMap[d].expense; });
            var displayDates = dates.map(function (d) {
                var dt = new Date(d);
                return dt.getDate() + ' ' + dt.toLocaleDateString('en-IN', { month: 'short' });
            });

            var colors = _getChartColors();

            _createChart('chart-report-cashbook', {
                type: 'bar',
                data: {
                    labels: displayDates,
                    datasets: [
                        {
                            label: 'Income',
                            data: incomeData,
                            backgroundColor: colors.successBg,
                            borderColor: colors.success,
                            borderWidth: 1,
                            borderRadius: 4
                        },
                        {
                            label: 'Expense',
                            data: expenseData,
                            backgroundColor: colors.dangerBg,
                            borderColor: colors.danger,
                            borderWidth: 1,
                            borderRadius: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: colors.text, font: { family: 'Poppins', size: 11 }, boxWidth: 12, padding: 12 }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 }, maxRotation: 45 },
                            grid: { color: colors.gridColor }
                        },
                        y: {
                            beginAtZero: true,
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 }, callback: function (v) { return Storage.formatCurrency(v); } },
                            grid: { color: colors.gridColor }
                        }
                    }
                }
            });
        });
    }

    /* =====================================================
       MONTHLY REPORT
       ===================================================== */
    function _initMonthlyReport() {
        var monthEl = document.getElementById('report-monthly-month');
        if (monthEl && !monthEl.value) {
            monthEl.value = Storage.currentMonthString();
        }
        _bindReportBtn('report-monthly-generate', _generateMonthlyReport);
        _bindExportBtns('page-report-monthly', 'monthly');
    }

    function _generateMonthlyReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var monthStr = _getVal('report-monthly-month');
        if (!monthStr) { Toast.error('Please select a month.', 'Error'); return; }

        var group = Storage.getGroupById(groupId);
        var groupName = group ? group.name : 'Unknown';

        /* Calculate all figures */
        var savingsThisMonth = Storage.getMonthSavingsTotal(groupId, monthStr);
        var loans = Storage.getLoans(groupId);
        var disbursedThisMonth = 0, collectedThisMonth = 0;
        var expenseThisMonth = 0;
        var incomeThisMonth = 0;

        for (var i = 0; i < loans.length; i++) {
            var l = loans[i];
            if (l.approvedDate && l.approvedDate.startsWith(monthStr) && (l.status === 'approved' || l.status === 'closed')) {
                disbursedThisMonth += parseFloat(l.amount) || 0;
            }
        }

        /* Installments this month */
        var allInstallments = Storage.getInstallments();
        for (var j = 0; j < allInstallments.length; j++) {
            if (allInstallments[j].groupId === groupId && allInstallments[j].date && allInstallments[j].date.startsWith(monthStr)) {
                collectedThisMonth += parseFloat(allInstallments[j].amount) || 0;
            }
        }

        /* Cashbook this month */
        var cashEntries = Storage.getCashbookByDateRange(groupId, monthStr + '-01', monthStr + '-31');
        for (var k = 0; k < cashEntries.length; k++) {
            if (cashEntries[k].type === 'income') {
                incomeThisMonth += parseFloat(cashEntries[k].amount) || 0;
            } else {
                expenseThisMonth += parseFloat(cashEntries[k].amount) || 0;
            }
        }

        /* Previous month balance (approximate) */
        var prevMonthDate = _getPrevMonth(monthStr);
        var openingBalance = 0;

        /* Sum all savings up to previous month */
        var allSavings = Storage.getSavings(groupId);
        for (var s = 0; s < allSavings.length; s++) {
            if (allSavings[s].type !== 'fine' && allSavings[s].date && allSavings[s].date < monthStr + '-01') {
                openingBalance += parseFloat(allSavings[s].amount) || 0;
            }
        }

        /* Subtract loans disbursed up to previous month */
        for (var l2 = 0; l2 < loans.length; l2++) {
            if ((loans[l2].status === 'approved' || loans[l2].status === 'closed') && loans[l2].approvedDate && loans[l2].approvedDate < monthStr + '-01') {
                openingBalance -= parseFloat(loans[l2].amount) || 0;
            }
        }

        /* Add cashbook up to previous month */
        var prevCashEntries = Storage.getCashbookByDateRange(groupId, '2000-01-01', prevMonthDate);
        for (var c = 0; c < prevCashEntries.length; c++) {
            if (prevCashEntries[c].type === 'income') {
                openingBalance += parseFloat(prevCashEntries[c].amount) || 0;
            } else {
                openingBalance -= parseFloat(prevCashEntries[c].amount) || 0;
            }
        }

        var closingBalance = openingBalance + savingsThisMonth - disbursedThisMonth + collectedThisMonth + incomeThisMonth - expenseThisMonth;

        /* Summary cards */
        _setTextContent('report-monthly-opening', Storage.formatCurrency(openingBalance));
        _setTextContent('report-monthly-savings', Storage.formatCurrency(savingsThisMonth));
        _setTextContent('report-monthly-disbursed', Storage.formatCurrency(disbursedThisMonth));
        _setTextContent('report-monthly-emi', Storage.formatCurrency(collectedThisMonth));
        _setTextContent('report-monthly-expenses', Storage.formatCurrency(expenseThisMonth));
        _setTextContent('report-closing', Storage.formatCurrency(closingBalance));

        /* Detailed table */
        var tableData = [
            { label: 'Opening Balance', amount: openingBalance },
            { label: 'Add: Savings Collected', amount: savingsThisMonth },
            { label: 'Less: Loans Disbursed', amount: -disbursedThisMonth },
            { label: 'Add: EMI Collected', amount: collectedThisMonth },
            { label: 'Add: Other Income', amount: incomeThisMonth },
            { label: 'Less: Expenses', amount: -expenseThisMonth },
            { label: 'Closing Balance', amount: closingBalance }
        ];

        var html = '';
        for (var t = 0; t < tableData.length; t++) {
            var row = tableData[t];
            var isDeduction = row.amount < 0;
            html +=
                '<tr>' +
                '<td><strong>' + row.label + '</strong></td>' +
                '<td class="' + (isDeduction ? 'text-danger' : 'text-success') + '" style="font-weight:var(--font-weight-' + (isDeduction ? 'bold' : 'semibold') + ';">' + (isDeduction ? '-' : '') + Storage.formatCurrency(Math.abs(row.amount)) + '</td>' +
                '</tr>';
        }

        var tbody = document.getElementById('report-monthly-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-monthly-result');
        if (resultEl) resultEl.classList.remove('hidden');

        _setExportButtonsEnabled('page-report-monthly', true);
        Toast.success('Monthly report for ' + _formatMonthLabel(monthStr) + ' generated.', 'Report');
    }

    /* =====================================================
       YEARLY REPORT
       ===================================================== */
    function _initYearlyReport() {
        var yearEl = document.getElementById('report-yearly-year');
        if (yearEl && !yearEl.value) {
            yearEl.value = new Date().getFullYear().toString();
        }
        _bindReportBtn('report-yearly-generate', _generateYearlyReport);
        _bindExportBtns('page-reportly', 'yearly');
    }

    function _generateYearlyReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var year = parseInt(_getVal('report-yearly-year')) || new Date().getFullYear();
        var yearStr = year.toString();

        var months = [];
        for (var m = 0; m < 12; m++) {
            var monthStr = yearStr + '-' + String(m + 1).padStart(2, '0');
            var monthLabel = new Date(year, m, 1).toLocaleDateString('en-IN', { month: 'short' });

            var savings = Storage.getMonthSavingsTotal(groupId, monthStr);
            var disbursed = 0, emiCollected = 0, expenses = 0;

            var loans = Storage.getLoans(groupId);
            for (var i = 0; i < loans.length; i++) {
                if (loans[i].approvedDate && loans[i].approvedDate.startsWith(monthStr)) {
                    disbursed += parseFloat(loans[i].amount) || 0;
                }
            }

            var allInstallments = Storage.getInstallments();
            for (var j = 0; j < allInstallments.length; j++) {
                if (allInstallments[j].groupId === groupId && allInstallments[j].date && allInstallments[j].date.startsWith(monthStr)) {
                    emiCollected += parseFloat(allInstallments[j].amount) || 0;
                }
            }

            var cashEntries = Storage.getCashbookByDateRange(groupId, monthStr + '-01', monthStr + '-31');
            for (var c = 0; c < cashEntries.length; c++) {
                if (cashEntries[c].type === 'expense') {
                    expenses += parseFloat(cashEntries[c].amount) || 0;
                }
            }

            var net = savings - disbursed + emiCollected - expenses;

            months.push({
                month: monthLabel,
                savings: savings,
                disbursed: disbursed,
                emiCollected: emiCollected,
                expenses: expenses,
                net: net
            });
        }

        /* Table */
        var html = '';
        var totals = { savings: 0, disbursed: 0, emiCollected: 0, expenses: 0, net: 0 };

        for (var k = 0; k < months.length; k++) {
            var m = months[k];
            totals.savings += m.savings;
            totals.disbursed += m.disbursed;
            totals.emiCollected += m.emiCollected;
            totals.expenses += m.expenses;
            totals.net += m.net;

            html +=
                '<tr>' +
                '<td>' + m.month + '</td>' +
                '<td class="text-primary" style="font-weight:var(--font-weight-semibold);">' + Storage.formatCurrency(m.savings) + '</td>' +
                '<td>' + Storage.formatCurrency(m.disbursed) + '</td>' +
                '<td class="text-success">' + Storage.formatCurrency(m.emiCollected) + '</td>' +
                '<td class="text-danger">' + Storage.formatCurrency(m.expenses) + '</td>' +
                '<td style="font-weight:var(--font-weight-bold); color:' + (m.net >= 0 ? 'var(--color-success)' : 'var(--color-danger)') + ';">' + Storage.formatCurrency(m.net) + '</td>' +
                '</tr>';
        }

        /* Totals row */
        html +=
            '<tr style="font-weight:var(--font-weight-bold);background:var(--bg-surface-alt);">' +
            '<td>TOTAL</td>' +
            '<td>' + Storage.formatCurrency(totals.savings) + '</td>' +
            '<td>' + Storage.formatCurrency(totals.disbursed) + '</td>' +
            '<td>' + Storage.formatCurrency(totals.emiCollected) + '</td>' +
            '<td>' + Storage.formatCurrency(totals.expenses) + '</td>' +
            '<td style="color:' + (totals.net >= 0 ? 'var(--color-success)' : 'var(--color-danger)') + '; font-weight:var(--font-weight-bold);">' + Storage.formatCurrency(totals.net) + '</td>' +
            '</tr>';

        var tbody = document.getElementById('report-yearly-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-yearly-result');
        if (resultEl) resultEl.classList.remove('hidden');

        /* Chart */
        _renderYearlyChart(months);

        _setExportButtonsEnabled('page-yearly', true);
        Toast.success('Yearly report for ' + year + ' generated.', 'Report');
    }

    function _renderYearlyChart(months) {
        _resetChart('chart-report-yearly');

        _ensureChartJs().then(function (loaded) {
            if (!loaded) {
                var fallbackData = months.map(function (m) { return { label: m.month, value: m.savings }; });
                _renderTableFallback('chart-report-yearly', fallbackData, { label1: 'Month', value: 'Savings' });
                return;
            }

            var colors = _getChartColors();
            var labels = months.map(function (m) { return m.month; });
            var savingsData = months.map(function (m) { return m.savings; });
            var disbursedData = months.map(function (m) { return m.disbursed; });
            var netData = months.map(function (m) { return m.net; });

            _createChart('chart-report-yearly', {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Savings',
                            data: savingsData,
                            backgroundColor: colors.primaryBg,
                            borderColor: colors.primary,
                            borderWidth: 1,
                            borderRadius: 4
                        },
                        {
                            label: 'Loans Given',
                            data: disbursedData,
                            backgroundColor: colors.warningBg,
                            borderColor: colors.warning,
                            borderWidth: 1,
                            borderRadius: 4
                        },
                        {
                            label: 'Net',
                            data: netData,
                            type: 'line',
                            borderColor: colors.primary,
                            backgroundColor: 'transparent',
                            borderWidth: 2,
                            pointBackgroundColor: colors.primary,
                            pointRadius: 4,
                            tension: 0.3
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: colors.text, font: { family: 'Poppins', size: 11 }, boxWidth: 12, padding: 12 }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 } },
                            grid: { color: colors.gridColor }
                        },
                        y: {
                            beginAtZero: true,
                            ticks: { color: colors.textMuted, font: { family: 'Poppins', size: 10 }, callback: function (v) { return Storage.formatCurrency(v); } },
                            grid: { color: colors.gridColor }
                        }
                    }
                }
            });
        });
    }

    /* =====================================================
       CUSTOM DATE REPORT
       ===================================================== */
    function _initCustomReport() {
        _setReportDefaultDates();
        var typeEl = document.getElementById('report-custom-type');
        if (typeEl && !typeEl.value) typeEl.value = 'all';
        _bindReportBtn('report-custom-generate', _generateCustomReport);
        _bindExportBtns('page-report-custom', 'custom');
    }

    function _generateCustomReport() {
        var groupId = Storage.getActiveGroupId();
        if (!groupId) { Toast.warning('Please select a group.', 'No Group'); return; }

        var fromDate = _getVal('report-custom-from');
        var toDate = _getVal('report-custom-to');
        var reportType = _getVal('report-custom-type');

        if (!fromDate || !toDate) {
            Toast.error('Please select date range.', 'Error');
            return;
        }

        if (fromDate > toDate) {
            Toast.error('From date cannot be after to date.', 'Error');
            return;
        }

        var entries = [];

        switch (reportType) {
            case 'savings':
                entries = _getSavingsForDateRange(groupId, fromDate, toDate);
                break;
            case 'loans':
                entries = _getLoansForDateRange(groupId, fromDate, toDate);
                break;
            case 'income-expense':
                entries = _getCashbookForDateRange(groupId, fromDate, toDate);
                break;
            default:
                entries = _getAllForDateRange(groupId, fromDate, toDate);
                break;
        }

        /* Sort by date descending */
        entries.sort(function (a, b) { return b.date.localeCompare(a.date); });

        /* Table */
        var html = '';
        for (var i = 0; i < entries.length; i++) {
            var e = entries[i];
            html +=
                '<tr>' +
                '<td>' + Storage.formatDate(e.date) + '</td>' +
                '<td><span class="transaction-type-badge ' + (e.badgeClass || 'info') + '">' + AppUtils.escapeHtml(e.typeLabel || e.type) + '</span></td>' +
                '<td>' + AppUtils.escapeHtml(e.member) + '</td>' +
                '<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + AppUtils.escapeHtml(e.description || '') + '">' + AppUtils.escapeHtml(e.description || '-') + '</td>' +
                '<td>' + (e.debit > 0 ? '<span class="amount-debit">' + Storage.formatCurrency(e.debit) + '</span>' : '-') + '</td>' +
                '<td>' + (e.credit > 0 ? '<span class="amount-credit">' + Storage.formatCurrency(e.credit) + '</span>' : '-') + '</td>' +
                '</tr>';
        }

        if (entries.length === 0) {
            html = _emptyRow(6);
        }

        var tbody = document.getElementById('report-custom-tbody');
        if (tbody) tbody.innerHTML = html;

        var resultEl = document.getElementById('report-custom-result');
        if (resultEl) resultEl.classList.remove('hidden');

        _setExportButtonsEnabled('page-report-custom', true);
        Toast.success('Custom report generated: ' + entries.length + ' entries found.', 'Report');
    }

    /* =====================================================
       PRIVATE: Data Aggregation Helpers for Reports
       ===================================================== */
    function _getSavingsForDateRange(groupId, fromDate, toDate) {
        var allSavings = Storage.getSavings(groupId);
        var result = [];

        for (var i = 0; i < allSavings.length; i++) {
            var s = allSavings[i];
            if (s.date < fromDate || s.date > toDate) continue;

            var member = Storage.getMemberById(s.memberId);
            var isFine = s.type === 'fine';
            var typeLabel = s.type.charAt(0).toUpperCase() + s.type.slice(1);

            result.push({
                date: s.date,
                type: typeLabel,
                member: member ? member.name : 'Unknown',
                description: (isFine ? 'Fine: ' : 'Savings: ') + (s.remark || s.type),
                debit: isFine ? (parseFloat(s.amount) || 0) : 0,
                credit: isFine ? 0 : (parseFloat(s.amount) || 0),
                badgeClass: isFine ? 'fine' : (s.type === 'monthly' ? 'savings' : s.type),
                raw: s
            });
        }
        return result;
    }

    function _getLoansForDateRange(groupId, fromDate, toDate) {
        var allLoans = Storage.getLoans(groupId);
        var result = [];

        for (var i = 0; i < allLoans.length; i++) {
            var l = allLoans[i];
            var dateToCheck = l.status === 'pending' ? l.appliedDate : (l.approvedDate || l.appliedDate);
            if (dateToCheck < fromDate || dateToCheck > toDate) continue;

            var member = Storage.getMemberById(l.memberId);
            var memberName = member ? member.name : 'Unknown';

            if (l.status === 'pending') {
                result.push({
                    date: l.appliedDate,
                    type: 'Application',
                    member: memberName,
                    description: 'Loan Applied - ' + l.purpose,
                    debit: 0,
                    credit: parseFloat(l.amount) || 0,
                    badgeClass: 'pending',
                    raw: l
                });
            } else {
                result.push({
                    date: l.approvedDate || l.appliedDate,
                    type: 'Disbursement',
                    member: memberName,
                    description: l.purpose,
                    debit: parseFloat(l.amount) || 0,
                    credit: 0,
                    badgeClass: 'loan-disburse',
                    raw: l
                });
            }

            /* Installments */
            var installments = Storage.getInstallments(l.id) || [];
            for (var j = 0; j < installments.length; j++) {
                var inst = installments[j];
                if (inst.date < fromDate || inst.date > toDate) continue;

                result.push({
                    date: inst.date,
                    type: 'EMI Payment',
                    member: memberName,
                    description: (inst.remark || 'EMI Payment'),
                    debit: 0,
                    credit: parseFloat(inst.amount) || 0,
                    badgeClass: 'emi',
                    raw: inst
                });
            }
        }

        return result.sort(function (a, b) { return b.date.localeCompare(a.date); });
    }

    function _getCashbookForDateRange(groupId, fromDate, toDate) {
        var entries = Storage.getCashbookByDateRange(groupId, fromDate, toDate);
        var result = [];

        for (var i = 0; i < entries.length; i++) {
            var e = entries[i];
            var isIncome = e.type === 'income';
            var typeLabel = isIncome ? 'Income' : 'Expense';

            result.push({
                date: e.date,
                type: typeLabel,
                member: '-',
                description: (e.category || '') + (e.description ? ' - ' + e.description : ''),
                debit: isIncome ? 0 : (parseFloat(e.amount) || 0),
                credit: isIncome ? (parseFloat(e.amount) || 0) : 0,
                badgeClass: isIncome ? 'income' : 'expense',
                raw: e
            });
        }

        return result.sort(function (a, b) { return a.date.localeCompare(b.date); });
    }

    function _getAllForDateRange(groupId, fromDate, toDate) {
        var savingsEntries = _getSavingsForDateRange(groupId, fromDate, toDate);
        var loanEntries = _getLoansForDateRange(groupId, fromDate, toDate);
        var cashbookEntries = _getCashbookForDateRange(groupId, fromDate, toDate);

        var combined = savingsEntries.concat(loanEntries).concat(cashbookEntries);
        combined.sort(function (a, b) { return b.date.localeCompare(a.date); });
        return combined;
    }

    /* =====================================================
       PRIVATE: Export Button Binding (Event Delegation)
       ===================================================== */
    function _bindExportBtns(containerId, reportName) {
        var container = document.getElementById(containerId);
        if (!container) return;

        container.removeEventListener('click', _handleExportClick);
        container.addEventListener('click', _handleExportClick);
    }

    function _handleExportClick(e) {
        var btn = e.target.closest('.report-export-btn');
        if (!btn || btn.disabled) return;

        var report = btn.getAttribute('data-report');
        var format = btn.getAttribute('data-format');
        var containerId = 'report-' + report + '-result';

        switch (format) {
            case 'print':
                var title = _getReportTitle(report);
                _printReport(containerId, title);
                break;
            case 'pdf':
                var title2 = _getReportTitle(report);
                var filename = report.charAt(0).toUpperCase() + report.slice(1);
                _exportPDF(containerId, title2, filename);
                break;
            case 'excel':
                var filename2 = report.charAt(0).toUpperCase() + report.slice(1);
                _exportCSV(containerId, filename2);
                break;
        }
    }

    function _getReportTitle(reportName) {
        var titles = {
            'member': 'Member Report - BachatGatPro',
            'savings': 'Savings Report - BachatGatPro',
            'loan': 'Loan Report - BachatGatPro',
            'fine': 'Fine Report - BachatGatPro',
            'cashbook': 'Cashbook Report - BachatGatPro',
            'monthly': 'Monthly Report - BachatPro',
            'yearly': 'Yearly Report - BachatGatPro',
            'custom': 'Custom Report - BachatGatPro'
        };
        return titles[reportName] || 'Report - BachatGatPro';
    }

    /* =====================================================
       PRIVATE: Utility - Text Content
       ===================================================== */
    function _setTextContent(id, text) {
        var el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function _emptyRow(cols) {
        return '<tr class="table-empty-row"><td colspan="' + (cols || 6) + '">' +
            '<div class="table-empty-state">' +
            '<i class="fas fa-chart-pie"></i>' +
            '<p>No data found for the selected criteria</p>' +
            '</div></td></tr>';
    }

    function _formatMonthLabel(monthStr) {
        if (!monthStr) return '';
        var parts = monthStr.split('-');
        var date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, 1);
        return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }

    function _capitalizeFirst(str) {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    function _getPrevMonth(monthStr) {
        if (!monthStr) return '';
        var parts = monthStr.split('-');
        var y = parseInt(parts[0]);
        var m = parseInt(parts[1]) - 1;
        if (m < 0) { y--; m = 11; }
        return y + '-' + String(m + 1).padStart(2, '0');
    }

    /* =====================================================
       PRIVATE: Bind Report Generate Buttons
       ===================================================== */
    function _bindReportBtn(btnId, handler) {
        var btn = document.getElementById(btnId);
        if (!btn) return;

        btn.addEventListener('click', function (e) {
            e.preventDefault();
            handler();
        });
    }

    /* =====================================================
       PRIVATE: Listen to Route Changes
       ===================================================== */
    function _initRouteListeners() {
        document.addEventListener('route:change', function (e) {
            switch (e.detail.page) {
                case 'report-member': _initMemberReport(); break;
                case 'report-savings': _initSavingsReport(); break;
                case 'report-loan': _initLoanReport(); break;
                case 'report-fine': _initFineReport(); break;
                case 'report-cashbook': _initCashbookReport(); break;
                case 'report-monthly': _initMonthlyReport(); break;
                case 'report-yearly': _initYearlyReport(); break;
                case 'report-custom': _initCustomReport(); break;
            }
        });
    }

    /* =====================================================
       PUBLIC: Initialize Reports Module
       ===================================================== */
    function init() {
        _initRouteListeners();

        /* If a report page is already visible, initialize it */
        if (typeof Router !== 'undefined') {
            if (Router.isPage('report-member')) _initMemberReport();
            if (Router.isPage('report-savings')) _initSavingsReport();
            if (Router.isPage('report-loan')) _initLoanReport();
            if (Router.isPage('report-fine')) _initFineReport();
            if (Router.isPage('report-cashbook')) _initCashbookReport();
            if (Router.isPage('report-monthly')) _initMonthlyReport();
            if (Router.isPage('report-yearly')) _initYearlyReport();
            if (Router.isPage('report-custom')) _initCustomReport();
        }
    }

    /* =====================================================
       PUBLIC: Refresh member select dropdowns on group change
       ===================================================== */
    function refreshMemberSelects() {
        var ids = [
            'report-member-select',
            'report-savings-member'
        ];

        for (var i = 0; i < ids.length; i++) {
            _populateReportMemberSelect(ids[i]);
        }
    }

    /* =====================================================
       PUBLIC: Refresh date defaults on month/year change
       ===================================================== */
    function refreshDateDefaults() {
        var monthEl = document.getElementById('report-savings-month');
        if (monthEl && !monthEl.value) monthEl.value = Storage.currentMonthString();

        var fineMonthEl = document.getElementById('report-fine-month');
        if (fineMonthEl && !fineMonthEl.value) fineMonthEl.value = Storage.currentMonthString();

        var monthlyMonthEl = document.getElementById('report-monthly-month');
        if (monthlyMonthEl && !monthlyMonthEl.value) monthlyMonthEl.value = Storage.currentMonthString();

        var yearEl = document.getElementById('report-yearly-year');
        if (yearEl && !yearEl.value) yearEl.value = new Date().getFullYear().toString();

        /* Reset date ranges */
        _setReportDefaultDates();
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */
    return {
        init: init,
        refreshMemberSelects: refreshMemberSelects,
        refreshDateDefaults: refreshDateDefaults
    };

})();