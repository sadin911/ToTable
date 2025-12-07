// content.js

(function () {
    'use strict';

    // --- Constants & Config ---
    const EXPORT_BTN_CLASS = 'gemini-csv-export-btn';
    const CONTAINER_WRAPPER_CLASS = 'gemini-table-container-wrapper';

    // --- Main Logic ---

    function init() {
        // Initial check for existing tables
        document.querySelectorAll('table').forEach(attachExportButton);

        // Watch for new tables
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === Node.ELEMENT_NODE) {
                            // Direct table match
                            if (node.tagName === 'TABLE') {
                                attachExportButton(node);
                            }
                            // Nested table match
                            else {
                                node.querySelectorAll('table').forEach(attachExportButton);
                            }
                        }
                    });
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    // --- UI Injection ---

    function attachExportButton(table) {
        // Check if we already attached a button to this table (or its wrapper)
        // We'll wrap the table in a div to position the button above it nicely, 
        // or insert the button before the table if wrapping is too invasive.
        // Given Gemini's complex structure, inserting BEFORE the table is safer than wrapping 
        // if we want to avoid breaking layout, but position absolute might require a relative parent.
        // Let's try inserting a wrapper div *around* the table if it's not already wrapped by us.

        if (table.closest('.' + CONTAINER_WRAPPER_CLASS)) {
            return; // Already processed
        }

        // Safety check: ignore tiny layout tables if any (Gemini usually uses divs for layout, but good to be safe)
        // Heuristic: Must have at least one tr and td/th
        if (!table.querySelector('tr') || !table.querySelector('td, th')) {
            return;
        }

        // Create wrapper and button
        const wrapper = document.createElement('div');
        wrapper.className = CONTAINER_WRAPPER_CLASS;

        const btn = document.createElement('button');
        btn.className = EXPORT_BTN_CLASS;
        btn.textContent = 'Export CSV';
        btn.title = 'Export this table to CSV';
        btn.addEventListener('click', () => {
            exportTableToCSV(table);
        });

        // Insertion logic:
        // 1. Insert wrapper before table
        // 2. Move table inside wrapper
        // 3. Insert button at top of wrapper

        const parent = table.parentNode;
        if (parent) {
            parent.insertBefore(wrapper, table);
            wrapper.appendChild(btn);
            wrapper.appendChild(table);
        }
    }

    // --- Export Logic ---

    function exportTableToCSV(table) {
        const matrix = parseTableToMatrix(table);
        const csvContent = convertMatrixToCSV(matrix);
        downloadCSV(csvContent, 'gemini-table-export.csv');
    }

    function parseTableToMatrix(table) {
        const rows = Array.from(table.querySelectorAll('tr'));
        if (rows.length === 0) return [];

        // First, determine dimensions to initialize our grid
        // We can't easily know width upfront due to colspans, so we'll expand dynamically
        // But we know height = rows.length.

        let grid = []; // 2D array: grid[row][col]

        // We need to track occupied cells (from rowspan/colspan)
        // A simple map or just checking grid[r][c] is efficient enough.

        for (let r = 0; r < rows.length; r++) {
            const row = rows[r];
            const cells = Array.from(row.querySelectorAll('td, th'));

            if (!grid[r]) grid[r] = [];

            let currentMapCol = 0; // The current logical column index we are filling

            for (const cell of cells) {
                // Find the next available slot in this row (skipping spots taken by rowspans from above)
                while (grid[r][currentMapCol] !== undefined) {
                    currentMapCol++;
                }

                const cleanText = cleanCellText(cell.innerText); // Gemini might have markdown or icons

                const colspan = parseInt(cell.getAttribute('colspan') || '1', 10);
                const rowspan = parseInt(cell.getAttribute('rowspan') || '1', 10);

                // Fill the grid based on span
                for (let i = 0; i < rowspan; i++) {
                    for (let j = 0; j < colspan; j++) {
                        const targetRow = r + i;
                        const targetCol = currentMapCol + j;

                        // Expand grid rows if needed (though we loop rows, map might go deeper via rowspan)
                        if (!grid[targetRow]) grid[targetRow] = [];

                        grid[targetRow][targetCol] = cleanText;
                    }
                }

                currentMapCol += colspan; // Move cursor forward by width of this cell
            }
        }

        return grid;
    }

    function cleanCellText(text) {
        if (!text) return '';
        return text.trim().replace(/\s+/g, ' '); // Collapse whitespace
    }

    function convertMatrixToCSV(matrix) {
        return matrix.map(row => {
            // Ensure row is an array (might be sparse/undefined at end if jagged, though our logic fills it)
            // We need to find max width to pad if necessary, or just filter undefined.
            // Usually CSV parses fine with varying lengths, but better to be consistent.
            if (!row) return "";

            return row.map(cell => {
                let val = cell || ''; // Handle potential undefined if gap
                // Escape quotes
                if (val.includes('"')) {
                    val = val.replace(/"/g, '""');
                }
                // Wrap in quotes if contains comma, quote, or newline
                if (val.includes(',') || val.includes('"') || val.includes('\n')) {
                    val = `"${val}"`;
                }
                return val;
            }).join(',');
        }).join('\n');
    }

    function downloadCSV(content, filename) {
        // Add BOM (Byte Order Mark) for Excel to recognize UTF-8
        const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    // --- Bootstrap ---
    init();

})();
