// State Management
let complaintsData = [];
let filteredData = [];
let metaData = {
    districts: {},
    offices: {},
    policeStations: {}
};

const CONFIG = {
    pageSize: 50,
    currentPage: 1
};

// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
    showLoader('Loading Data Architecture...');
    try {
        await loadMetadata();
        await loadComplaints();
        initCharts();
        renderDashboard();
        initEventListeners();
    } catch (err) {
        console.error(err);
        showError('Failed to load data. Please ensure CSV files are in the same directory.');
    } finally {
        hideLoader();
    }
});

// Load Metadata from Bundled JS
async function loadMetadata() {
    const districts = parseCSVString(DISTRICTS_CSV_DATA);
    const offices = parseCSVString(OFFICES_CSV_DATA);
    const ps = parseCSVString(PS_CSV_DATA);

    districts.forEach(d => metaData.districts[d.id] = d.name);
    offices.forEach(o => metaData.offices[o.id] = o.name);
    ps.forEach(p => metaData.policeStations[p.id] = p.name);

    populateFilters();
}

// Load Complaints from Bundled JS
async function loadComplaints() {
    showLoader('Parsing 85,000+ Complaints...');
    return new Promise((resolve, reject) => {
        Papa.parse(COMPLAINTS_APRIL_2026_CSV_DATA, {
            header: true,
            skipEmptyLines: true,
            worker: false,
            complete: (results) => {
                complaintsData = results.data;
                filteredData = [...complaintsData];
                resolve();
            },
            error: (err) => reject(err)
        });
    });
}

// Utility to parse CSV string
function parseCSVString(csvString) {
    const results = Papa.parse(csvString, {
        header: true,
        skipEmptyLines: true
    });
    return results.data;
}

// Populate Filter Dropdowns
function populateFilters() {
    const districtFilter = document.getElementById('filter-district');
    const districts = Object.entries(metaData.districts).sort((a, b) => a[1].localeCompare(b[1]));
    
    districts.forEach(([id, name]) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = name;
        districtFilter.appendChild(opt);
    });
}

// Dashboard Rendering
function renderDashboard() {
    // Stats
    const total = filteredData.length;
    const pending = filteredData.filter(c => c.statusGroup?.toLowerCase() === 'pending').length;
    const disposed = filteredData.filter(c => c.statusGroup?.toLowerCase() === 'disposed').length;
    const other = total - pending - disposed;

    document.getElementById('stat-total').textContent = total.toLocaleString();
    document.getElementById('stat-pending').textContent = pending.toLocaleString();
    document.getElementById('stat-disposed').textContent = disposed.toLocaleString();
    document.getElementById('stat-other').textContent = other.toLocaleString();

    renderTable();
    updateCharts();
}

// Table Rendering (Paginated)
function renderTable() {
    const tbody = document.getElementById('complaints-tbody');
    tbody.innerHTML = '';

    const start = (CONFIG.currentPage - 1) * CONFIG.pageSize;
    const end = start + CONFIG.pageSize;
    const pageData = filteredData.slice(start, end);

    pageData.forEach(c => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${c.complRegNum || 'N/A'}</td>
            <td>${formatDate(c.complRegDt)}</td>
            <td>${c.districtName || metaData.districts[c.districtMasterId] || 'Unknown'}</td>
            <td><span class="badge badge-${getStatusClass(c.statusGroup)}">${c.statusGroup || 'Other'}</span></td>
            <td><div class="hindi-text" style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${c.complDesc || ''}</div></td>
            <td><button class="btn btn-sm" onclick="viewDetails('${c.complRegNum}')">View</button></td>
        `;
        tbody.appendChild(tr);
    });

    document.getElementById('page-info').textContent = `Page ${CONFIG.currentPage} of ${Math.ceil(filteredData.length / CONFIG.pageSize)}`;
}

// Filter Logic
function applyFilters() {
    const search = document.getElementById('search-input').value.toLowerCase();
    const district = document.getElementById('filter-district').value;
    const status = document.getElementById('filter-status').value;

    filteredData = complaintsData.filter(c => {
        const matchesSearch = !search || 
            c.complRegNum?.toLowerCase().includes(search) || 
            c.firstName?.toLowerCase().includes(search) ||
            c.complDesc?.toLowerCase().includes(search);
        
        const matchesDistrict = !district || c.districtMasterId === district;
        const matchesStatus = !status || c.statusGroup?.toLowerCase() === status;

        return matchesSearch && matchesDistrict && matchesStatus;
    });

    CONFIG.currentPage = 1;
    renderDashboard();
}

// Chart Logic
let districtChart, statusChart;

function initCharts() {
    const ctx1 = document.getElementById('district-chart').getContext('2d');
    districtChart = new Chart(ctx1, {
        type: 'bar',
        data: { labels: [], datasets: [{ label: 'Complaints by District', data: [], backgroundColor: 'rgba(54, 162, 235, 0.6)' }] },
        options: { responsive: true, maintainAspectRatio: false }
    });

    const ctx2 = document.getElementById('status-chart').getContext('2d');
    statusChart = new Chart(ctx2, {
        type: 'doughnut',
        data: { labels: ['Pending', 'Disposed', 'Other'], datasets: [{ data: [], backgroundColor: ['#fef3c7', '#dcfce7', '#f3f4f6'] }] },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function updateCharts() {
    // District aggregation
    const distCounts = {};
    filteredData.forEach(c => {
        const d = c.districtName || metaData.districts[c.districtMasterId] || 'Unknown';
        distCounts[d] = (distCounts[d] || 0) + 1;
    });

    const sortedDistricts = Object.entries(distCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    districtChart.data.labels = sortedDistricts.map(d => d[0]);
    districtChart.data.datasets[0].data = sortedDistricts.map(d => d[1]);
    districtChart.update();

    // Status aggregation
    const pending = filteredData.filter(c => c.statusGroup?.toLowerCase() === 'pending').length;
    const disposed = filteredData.filter(c => c.statusGroup?.toLowerCase() === 'disposed').length;
    const other = filteredData.length - pending - disposed;

    statusChart.data.datasets[0].data = [pending, disposed, other];
    statusChart.update();
}

// Helper Functions
function formatDate(dateStr) {
    if (!dateStr) return 'N/A';
    try {
        const d = new Date(dateStr);
        return d.toLocaleDateString();
    } catch { return dateStr; }
}

function getStatusClass(status) {
    if (!status) return 'other';
    status = status.toLowerCase();
    if (status === 'pending') return 'pending';
    if (status === 'disposed') return 'disposed';
    return 'other';
}

function showLoader(msg) {
    document.getElementById('loader-text').textContent = msg;
    document.getElementById('loader').style.display = 'flex';
}

function hideLoader() {
    document.getElementById('loader').style.display = 'none';
}

function viewDetails(regNum) {
    const complaint = complaintsData.find(c => c.complRegNum === regNum);
    if (!complaint) return;

    const modal = document.getElementById('detail-modal');
    const content = document.getElementById('detail-content');

    content.innerHTML = `
        <div class="detail-grid">
            <div><strong>Registration Num:</strong> ${complaint.complRegNum}</div>
            <div><strong>Date:</strong> ${formatDate(complaint.complRegDt)}</div>
            <div><strong>Name:</strong> ${complaint.firstName} ${complaint.lastName || ''}</div>
            <div><strong>Mobile:</strong> ${complaint.mobile}</div>
            <div><strong>District:</strong> ${complaint.districtName || metaData.districts[complaint.districtMasterId] || 'N/A'}</div>
            <div><strong>Status:</strong> ${complaint.statusOfComplaint}</div>
            <div style="grid-column: span 2; margin-top: 1rem;">
                <strong>Description:</strong>
                <p class="hindi-text" style="margin-top: 0.5rem; background: var(--muted); padding: 1rem; border-radius: 4px;">
                    ${complaint.complDesc}
                </p>
            </div>
        </div>
    `;
    modal.style.display = 'flex';
}

function initEventListeners() {
    document.getElementById('search-input').addEventListener('input', debounce(applyFilters, 500));
    document.getElementById('filter-district').addEventListener('change', applyFilters);
    document.getElementById('filter-status').addEventListener('change', applyFilters);

    document.getElementById('prev-page').addEventListener('click', () => {
        if (CONFIG.currentPage > 1) {
            CONFIG.currentPage--;
            renderTable();
        }
    });

    document.getElementById('next-page').addEventListener('click', () => {
        if (CONFIG.currentPage < Math.ceil(filteredData.length / CONFIG.pageSize)) {
            CONFIG.currentPage++;
            renderTable();
        }
    });

    document.getElementById('theme-toggle').addEventListener('click', () => {
        const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', theme);
    });

    window.onclick = (event) => {
        const modal = document.getElementById('detail-modal');
        if (event.target == modal) modal.style.display = "none";
    }
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}
