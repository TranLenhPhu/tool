/**
 * CapCut Automation Pro - Premium UI Renderer
 * Modern, responsive, and professional JavaScript
 */

let projectData = null;
let currentFilePath = '';
let srtData = [];
let processedData = null;
let activeNotifications = [];
let activePollInterval = null;

// ============================================
// UTILITY: HTML Escaping (XSS Prevention)
// ============================================

function escapeHtml(str) {
    if (typeof str !== 'string') return str;
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ============================================
// UI INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    loadProjects();
    document.getElementById('projectSelect').addEventListener('change', loadSelectedProject);

    // Initialize API Key from secure storage
    initApiKey();

    // Initialize Lock UI
    updateLockIcons();

    // Setup SRT file input
    document.getElementById('srtFile').addEventListener('change', handleSRTFile);

    // Setup drag & drop for SRT
    setupDragAndDrop();

    // Setup Enter key for modals
    setupModalKeyboard();

    // Show version in header
    initVersionBadge();

    // Setup download progress listener
    setupUpdateListener();

    // Stock Layer SRT live status update
    const stockSRTTextarea = document.getElementById('stockLayerSRT');
    if (stockSRTTextarea) {
        stockSRTTextarea.addEventListener('input', updateStockLayerStatus);
    }

    // Add loading animation to log
    log('CapCut Automation Pro initialized', 'info');
    log('Ready to process. Select a project to begin.', 'info');
});

// Cleanup on window unload
window.addEventListener('beforeunload', () => {
    if (activePollInterval) {
        clearInterval(activePollInterval);
        activePollInterval = null;
    }
});

// ============================================
// DRAG & DROP FOR SRT FILES
// ============================================

function setupDragAndDrop() {
    const dropzone = document.querySelector('.file-dropzone');
    if (!dropzone) return;

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('drag-over');
    });

    dropzone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('drag-over');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('drag-over');

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            const file = files[0];
            if (file.name.endsWith('.srt')) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    parseSRT(event.target.result);
                };
                reader.readAsText(file);
            } else {
                showNotification('Please drop an .srt file', 'warning');
            }
        }
    });
}

// ============================================
// KEYBOARD SHORTCUTS FOR MODALS
// ============================================

function setupModalKeyboard() {
    const passwordInput = document.getElementById('featurePassword');
    if (passwordInput) {
        passwordInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') unlockFeature();
        });
    }

    const apiKeyInput = document.getElementById('apiKeyInput');
    if (apiKeyInput) {
        apiKeyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') saveApiKeyFromModal();
        });
    }
}

// ============================================
// TAB SWITCHING
// ============================================

function switchTab(tab) {
    document.querySelectorAll('.srt-tab-btn').forEach(t => {
        t.classList.remove('active');
        const btnText = t.textContent.toLowerCase();
        if ((tab === 'upload' && btnText.includes('upload')) ||
            (tab === 'paste' && btnText.includes('paste'))) {
            t.classList.add('active');
        }
    });

    const contents = ['uploadTab', 'pasteTab'];
    contents.forEach(contentId => {
        const content = document.getElementById(contentId);
        if (content) {
            if (contentId === tab + 'Tab') {
                content.style.display = 'block';
                content.classList.add('active');
                content.style.animation = 'fadeIn 0.3s ease-out';
            } else {
                content.style.display = 'none';
                content.classList.remove('active');
            }
        }
    });
}

function switchAiTab(tabName) {
    if (tabName === 'tts') {
        activeUnlockedFeature = null;
        updateLockIcons();
    }

    document.querySelectorAll('.feature-tab-content').forEach(el => {
        el.classList.remove('active');
    });

    const selectedTab = document.getElementById(tabName + 'Tab');
    if (selectedTab) {
        selectedTab.classList.add('active');
    }

    document.querySelectorAll('.ai-tool-btn').forEach(btn => {
        btn.classList.remove('active');
        const statusSpan = btn.querySelector('.tool-status');
        if (statusSpan) {
            statusSpan.textContent = '';
            statusSpan.style.display = 'none';
        }

        const onclick = btn.getAttribute('onclick') || '';
        if (onclick.includes("'" + tabName + "'") || onclick.includes('"' + tabName + '"')) {
            btn.classList.add('active');
            if (statusSpan) {
                statusSpan.textContent = 'Active';
                statusSpan.style.display = 'block';
            }
        }
    });

    if (tabName === 'changer') {
        const changerSelect = document.getElementById('changerVoiceSelect');
        if (changerSelect && changerSelect.options.length <= 1) {
            loadVoices();
        }
    }
}

// ============================================
// FEATURE TOGGLES
// ============================================

function toggleFeature(feature) {
    const toggle = document.getElementById(feature + 'Toggle');
    const isActive = toggle.checked;

    const panel = document.getElementById(feature + 'Panel');
    const disabled = document.getElementById(feature + 'Disabled');

    if (isActive) {
        if (panel) {
            panel.style.display = 'block';
            panel.style.animation = 'slideDown 0.3s ease-out';
        }
        if (disabled) {
            disabled.style.display = 'none';
        }

        if (feature === 'transition' && projectData) {
            populateAudioTracks();
        } else if (feature === 'sound' && projectData) {
            populateAudioTracks();
        } else if (feature === 'text' && projectData) {
            populateRefTexts();
        } else if (feature === 'stockLayer' && projectData) {
            populateStockLayerTracks();
        } else if (feature === 'bgRandomizer' && projectData) {
            populateBGTracks();
        }

        log(getFeatureName(feature) + ' enabled', 'success');
    } else {
        if (panel) {
            panel.style.display = 'none';
        }
        if (disabled) {
            disabled.style.display = 'flex';
        }

        log(getFeatureName(feature) + ' disabled', 'info');
    }
}

function getFeatureName(feature) {
    const names = {
        'aiTools': 'AI Voice Tools',
        'cinematic': 'Cinematic Animations',
        'transition': 'Transition Automation',
        'sound': 'Sound Effects',
        'text': 'Text Cloning',
        'stockLayer': 'Stock Layer Sync',
        'bgRandomizer': 'BG Layer Randomizer'
    };
    return names[feature] || feature;
}

function toggleTransitionSound() {
    const enable = document.getElementById('addTransitionSound').checked;
    const options = document.getElementById('transitionSoundOptions');

    if (enable) {
        options.style.display = 'block';
        options.style.animation = 'slideDown 0.3s ease-out';
        if (projectData) populateAudioTracks();
    } else {
        options.style.display = 'none';
    }
}

// ============================================
// PROJECT MANAGEMENT
// ============================================

async function loadProjects() {
    const projectSelect = document.getElementById('projectSelect');
    projectSelect.innerHTML = '<option value="">Loading projects...</option>';
    projectSelect.disabled = true;

    try {
        const result = await window.electronAPI.getProjects();

        if (result.projects && result.projects.length > 0) {
            updateProjectDropdown(result.projects);
            log('Found ' + result.projects.length + ' projects', 'success');
        } else {
            projectSelect.innerHTML = '<option value="">No projects found. Click "Browse Projects"...</option>';
            projectSelect.disabled = false;
        }
    } catch (e) {
        log('Error loading projects: ' + e.message, 'warning');
        projectSelect.innerHTML = '<option value="">Error loading. Try manual browse.</option>';
        projectSelect.disabled = false;
    }
}

async function manualSelectFolder() {
    try {
        const result = await window.electronAPI.selectProjectsFolder();
        if (result.canceled) return;

        if (result.projects && result.projects.length > 0) {
            updateProjectDropdown(result.projects);
            log('Loaded ' + result.projects.length + ' projects from selected folder', 'success');
        } else {
            showNotification('No valid CapCut projects found. Select the parent "Projects" folder.', 'warning');
        }
    } catch (e) {
        showNotification('Error selecting folder: ' + e.message, 'error');
    }
}

function updateProjectDropdown(projects) {
    const projectSelect = document.getElementById('projectSelect');
    projectSelect.innerHTML = '<option value="">-- Select CapCut Project --</option>';
    projectSelect.disabled = false;

    projects.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.path;
        opt.textContent = p.name;
        projectSelect.appendChild(opt);
    });
}

async function loadSelectedProject() {
    const projectPath = document.getElementById('projectSelect').value;

    if (!projectPath) {
        resetProjectPreview();
        return;
    }

    log('Loading project...', 'info');

    try {
        const result = await window.electronAPI.readProject(projectPath);
        if (result.error) {
            showNotification('Error reading project: ' + result.error, 'error');
            return;
        }

        projectData = result.data;
        currentFilePath = result.filePath;
        processedData = null; // Clear old processed data on project change

        // Log which file was loaded and what's inside
        const fileName = currentFilePath.split('/').pop().split('\\').pop();
        const trackCount = (projectData.tracks || []).length;
        const videoSegs = (projectData.tracks || []).filter(t => t.type === 'video').reduce((s, t) => s + (t.segments?.length || 0), 0);
        log('Loaded: ' + fileName + ' (' + trackCount + ' tracks, ' + videoSegs + ' video clips)', 'success');

        if (trackCount === 0 || videoSegs === 0) {
            log('WARNING: No video tracks found in this file!', 'warning');
            log('This may be a metadata file (draft_info.json) instead of the project file (draft_content.json)', 'warning');
            showNotification('No video tracks found! Make sure the correct project file is loaded.', 'warning');
        }

        populateMainVideoTracks();
        showProjectPreview();
        if (typeof refreshAudioHighlightSourceInfo === 'function') refreshAudioHighlightSourceInfo();

        if (document.getElementById('transitionToggle')?.checked) populateAudioTracks();
        if (document.getElementById('soundToggle')?.checked) populateAudioTracks();
        if (document.getElementById('textToggle')?.checked) populateRefTexts();
        if (document.getElementById('stockLayerToggle')?.checked) populateStockLayerTracks();
        if (document.getElementById('bgRandomizerToggle')?.checked) populateBGTracks();

    } catch (e) {
        log('Error: ' + e.message, 'error');
    }
}

function resetProjectPreview() {
    projectData = null;
    currentFilePath = null;
    processedData = null; // Clear processed data on reset
    if (window.refreshRandomFrameTracks) window.refreshRandomFrameTracks();
    if (window.refreshRandomBackgroundTracks) window.refreshRandomBackgroundTracks();

    const info = document.getElementById('projectInfo');
    const emptyState = document.getElementById('noProjectState');

    if (info) {
        info.style.display = 'none';
    }
    if (emptyState) {
        emptyState.style.display = 'flex';
        emptyState.style.flexDirection = 'column';
    }

    hideCountStatus();
}

// ============================================
// CLEAR CACHE & RELOAD - Fix stale data issues
// ============================================

async function clearCacheAndReload() {
    log('Clearing all cached data...', 'info');

    // 1. Clear all global state
    const savedFilePath = currentFilePath;
    projectData = null;
    processedData = null;
    srtData = [];

    // 2. Clear UI state
    const resultsPanel = document.getElementById('resultsPanel');
    if (resultsPanel) resultsPanel.style.display = 'none';

    const progressBar = document.getElementById('processProgressBar');
    if (progressBar) progressBar.style.width = '0%';
    const progressText = document.getElementById('processProgressText');
    if (progressText) progressText.textContent = '0/0 clips';

    // 3. Reset smart mapper toggle
    const smartMapper = document.getElementById('srtSmartMapperToggle');
    if (smartMapper) smartMapper.checked = false;
    const smartMapperSection = document.getElementById('smartMapperSection');
    if (smartMapperSection) smartMapperSection.style.display = 'none';

    // 4. Hide count status
    hideCountStatus();

    // 5. Clear SRT input (FIX: correct ID is 'srtTextarea', not 'srtContent')
    const srtTextarea = document.getElementById('srtTextarea');
    if (srtTextarea) srtTextarea.value = '';
    const srtStatus = document.getElementById('srtStatus');
    if (srtStatus) srtStatus.innerHTML = '';

    // 6. Reset process button state
    const processBtn = document.getElementById('processBtn');
    if (processBtn) processBtn.disabled = false;
    const processBtnSubtitle = document.getElementById('processBtnSubtitle');
    if (processBtnSubtitle) processBtnSubtitle.textContent = 'Start automation';

    // 7. Clear activity log
    const logContainer = document.getElementById('logEntries');
    if (logContainer) logContainer.innerHTML = '';

    log('Cache cleared successfully', 'success');

    // 8. Re-read project fresh from disk if a project was loaded
    if (savedFilePath) {
        log('Reloading project fresh from disk...', 'info');
        try {
            const result = await window.electronAPI.readProject(savedFilePath);
            if (result.error) {
                showNotification('Error reloading project: ' + result.error, 'error');
                log('Failed to reload: ' + result.error, 'error');
                return;
            }
            projectData = result.data;
            currentFilePath = result.filePath;
            processedData = null;

            const fileName = currentFilePath.split('/').pop().split('\\').pop();
            const trackCount = (projectData.tracks || []).length;
            const videoSegs = (projectData.tracks || []).filter(t => t.type === 'video').reduce((s, t) => s + (t.segments?.length || 0), 0);
            log('Reloaded: ' + fileName + ' (' + trackCount + ' tracks, ' + videoSegs + ' video clips)', 'success');

            populateMainVideoTracks();
            showProjectPreview();

            if (document.getElementById('transitionToggle')?.checked) populateAudioTracks();
            if (document.getElementById('soundToggle')?.checked) populateAudioTracks();
            if (document.getElementById('textToggle')?.checked) populateRefTexts();
            if (document.getElementById('stockLayerToggle')?.checked) populateStockLayerTracks();
            if (document.getElementById('bgRandomizerToggle')?.checked) populateBGTracks();

            showNotification('Cache cleared & project reloaded fresh from disk', 'success');
        } catch (e) {
            log('Reload error: ' + e.message, 'error');
            showNotification('Error reloading: ' + e.message, 'error');
        }
    } else {
        showNotification('Cache cleared. Select a project to continue.', 'success');
    }
}

function showProjectPreview() {
    if (!projectData) return;

    try {
        const tracks = projectData.tracks || [];
        const videoTracks = tracks.filter(t => t.type === 'video');
        const audioTracks = tracks.filter(t => t.type === 'audio');
        const textTracks = tracks.filter(t => t.type === 'text');

        const videoCount = videoTracks.reduce((sum, t) => sum + (t.segments?.length || 0), 0);

        const info = document.getElementById('projectInfo');
        const emptyState = document.getElementById('noProjectState');

        document.getElementById('videoTrackCount').textContent = videoTracks.length;
        document.getElementById('audioTrackCount').textContent = audioTracks.length;
        document.getElementById('textTrackCount').textContent = textTracks.length;
        document.getElementById('totalClips').textContent = videoCount;

        if (info) {
            info.style.display = 'flex';
            info.style.flexDirection = 'column';
            info.style.animation = 'slideDown 0.4s ease-out';
        }
        if (emptyState) {
            emptyState.style.display = 'none';
        }

        checkCountMatch();
    } catch (e) {
        log('Error reading project structure: ' + e.message, 'error');
        showNotification('Project file may be corrupt or in unexpected format', 'warning');
    }
}

function populateAudioTracks() {
    const select = document.getElementById('audioTrackSelect');
    const transitionSelect = document.getElementById('transitionSoundTrackSelect');

    const optionsHTML = '<option value="">-- Select Track --</option>';

    if (select) select.innerHTML = optionsHTML;
    if (transitionSelect) transitionSelect.innerHTML = optionsHTML;

    if (!projectData || !projectData.tracks) return;

    projectData.tracks.forEach((track, index) => {
        if (track.type === 'audio' && track.segments && track.segments.length > 0) {
            const option = document.createElement('option');
            option.value = index;
            option.textContent = 'Track ' + (index + 1) + ': ' + track.segments.length + ' sounds';

            if (select) select.appendChild(option.cloneNode(true));
            if (transitionSelect) transitionSelect.appendChild(option.cloneNode(true));
        }
    });
}

// ============================================
// MAIN VIDEO LAYER SELECTION
// ============================================
// CapCut stores tracks in an arbitrary order and a project can hold several
// video layers (main images, overlays, stock B-roll). Everything used to grab
// tracks.find(t => t.type === 'video') — the FIRST one in the array — which
// silently targeted the wrong layer whenever the main clips sat above or below
// it. The user picks the layer once here and every feature follows that pick.

function getMainVideoTrackIndex(data) {
    if (!data || !Array.isArray(data.tracks)) return -1;

    const raw = document.getElementById('mainVideoTrackSelect')?.value;
    if (raw !== '' && raw !== null && raw !== undefined) {
        const idx = parseInt(raw);
        if (!isNaN(idx) && data.tracks[idx] && data.tracks[idx].type === 'video') return idx;
    }

    // No pick (or the pick no longer resolves) — fall back to the old behaviour.
    return data.tracks.findIndex(t => t.type === 'video');
}

function getMainVideoTrack(data) {
    const idx = getMainVideoTrackIndex(data);
    return idx >= 0 ? data.tracks[idx] : null;
}

function populateMainVideoTracks() {
    if (window.refreshRandomFrameTracks) window.refreshRandomFrameTracks();
    if (window.refreshRandomBackgroundTracks) window.refreshRandomBackgroundTracks();
    const select = document.getElementById('mainVideoTrackSelect');
    if (!select) return;

    const previous = select.value;
    select.innerHTML = '<option value="">Auto (first video track)</option>';

    if (!projectData || !Array.isArray(projectData.tracks)) return;

    projectData.tracks.forEach((track, index) => {
        if (track.type !== 'video') return;
        const segCount = track.segments ? track.segments.length : 0;
        const opt = document.createElement('option');
        opt.value = index;
        opt.textContent = 'Track ' + (index + 1) + ' — ' + segCount + ' clips';
        select.appendChild(opt);
    });

    // Keep the user's pick across project re-reads if that track still exists.
    if (previous && Array.from(select.options).some(o => o.value === previous)) {
        select.value = previous;
    }
}

function onMainVideoTrackChange() {
    const idx = getMainVideoTrackIndex(projectData);
    const track = idx >= 0 ? projectData.tracks[idx] : null;
    const count = track && track.segments ? track.segments.length : 0;
    const isAuto = !document.getElementById('mainVideoTrackSelect')?.value;

    log('Main video layer: ' + (isAuto ? 'Auto — ' : '') + 'Track ' + (idx + 1) + ' (' + count + ' clips)', 'info');
    checkCountMatch();
}

function populateRefTexts() {
    const select = document.getElementById('refTextSelect');
    if (!select) return;

    select.innerHTML = '<option value="">-- Select Text --</option>';

    if (!projectData || !projectData.tracks) return;

    const textTrack = projectData.tracks.find(t => t.type === 'text');
    if (!textTrack || !textTrack.segments) return;

    textTrack.segments.forEach((segment, index) => {
        const material = projectData.materials?.texts?.find(t => t.id === segment.material_id);
        if (material) {
            const option = document.createElement('option');
            option.value = index;
            // Use textContent to avoid XSS
            option.textContent = 'Text ' + (index + 1) + ': "' + (material.content || 'Empty') + '"';
            select.appendChild(option);
        }
    });
}

// ============================================
// SRT PARSING
// ============================================

function handleSRTFile(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
        parseSRT(event.target.result);
    };
    reader.readAsText(file);
}

function parsePastedSRT() {
    const text = document.getElementById('srtTextarea').value;
    if (!text.trim()) {
        showNotification('Please paste SRT content first!', 'warning');
        return;
    }
    parseSRT(text);
}

function parseSRT(content) {
    srtData = [];
    // Anchor parsing on the "-->" timing line, the ONE reliable marker present in
    // every SRT/transcript. The old parser required a pure-number line before each
    // entry; real-world files without index numbers (or with numeric subtitle text,
    // or a UTF-8 BOM) parsed to ZERO entries, so nothing ever synced. Anchoring on
    // the timing line tolerates all of those.
    let text = content || '';
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // strip UTF-8 BOM
    const lines = text.split(/\r?\n/);
    const timeRe = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;

    for (let i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('-->') === -1) continue;
        const m = lines[i].match(timeRe);
        if (!m) continue;
        const start = srtTimeToMicroseconds(m[1]);
        const end = srtTimeToMicroseconds(m[2]);
        if (end > start) { // skip zero/negative ranges so no clip ends up 0-length
            srtData.push({ index: srtData.length + 1, start: start, end: end });
        }
    }

    if (srtData.length === 0) {
        log('No valid timing lines (HH:MM:SS,mmm --> HH:MM:SS,mmm) found in this SRT.', 'warning');
    }

    const statusDiv = document.getElementById('srtStatus');
    if (statusDiv) {
        statusDiv.innerHTML = '';
        const badge = document.createElement('div');
        badge.className = 'status-badge success';
        badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        const span = document.createElement('span');
        span.textContent = srtData.length + ' entries parsed';
        badge.appendChild(span);
        statusDiv.appendChild(badge);
    }

    log('SRT parsed: ' + srtData.length + ' entries', 'success');
    checkCountMatch();
    updateSrtGapButton();
}

// ============================================
// SRT GAP FIX
// ============================================
// Closes the little gaps between subtitles by snapping each line's END onto the
// NEXT line's START (the last line keeps its own end). Works on the raw text in
// the textarea so the index numbers and subtitle text are preserved untouched —
// only the end timestamps change. The button stays disabled/blurred unless the
// SRT actually has gaps, so it is a purely optional one-click cleanup.

const SRT_TIME_RE = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;

function getSrtTimingEntries(text) {
    let t = text || '';
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1); // strip UTF-8 BOM
    const lines = t.split(/\r?\n/);
    const entries = [];
    for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(SRT_TIME_RE);
        if (!m) continue;
        entries.push({
            line: i,
            startStr: m[1],
            endStr: m[2],
            startUs: srtTimeToMicroseconds(m[1]),
            endUs: srtTimeToMicroseconds(m[2])
        });
    }
    return { lines, entries };
}

// A "mismatch" is any line whose end does not equal the next line's start —
// that covers both gaps (end < next start) and overlaps (end > next start).
function countSrtGaps(text) {
    const { entries } = getSrtTimingEntries(text);
    let gaps = 0;
    for (let i = 0; i < entries.length - 1; i++) {
        if (entries[i].endUs !== entries[i + 1].startUs) gaps++;
    }
    return { gaps, total: entries.length };
}

// Gap info from whatever SRT is actually loaded. Parsed entries (srtData) are
// the source of truth — they exist no matter how the SRT arrived (file upload
// OR pasted text). Only fall back to the raw textarea when nothing is parsed
// yet (e.g. user is mid-typing in the Paste tab before clicking Parse).
function getSrtGapInfo() {
    if (Array.isArray(srtData) && srtData.length >= 2) {
        let gaps = 0;
        for (let i = 0; i < srtData.length - 1; i++) {
            if (srtData[i].end !== srtData[i + 1].start) gaps++;
        }
        return { gaps, total: srtData.length, source: 'parsed' };
    }
    const text = document.getElementById('srtTextarea')?.value || '';
    const { gaps, total } = countSrtGaps(text);
    return { gaps, total, source: 'text' };
}

function updateSrtGapButton() {
    const btn = document.getElementById('srtGapFixBtn');
    const hint = document.getElementById('srtGapHint');
    if (!btn) return;

    const { gaps, total } = getSrtGapInfo();

    if (total < 2) {
        btn.disabled = true;
        btn.classList.remove('has-gaps');
        btn.title = 'Load or paste an SRT with at least 2 lines first';
        if (hint) { hint.textContent = ''; hint.className = 'srt-gap-hint'; }
        return;
    }

    if (gaps > 0) {
        btn.disabled = false;
        btn.classList.add('has-gaps');
        btn.title = 'Snap each line\'s end onto the next line\'s start';
        if (hint) {
            hint.textContent = gaps + (gaps === 1 ? ' gap' : ' gaps') + ' between lines — click to close';
            hint.className = 'srt-gap-hint warn';
        }
    } else {
        btn.disabled = true;
        btn.classList.remove('has-gaps');
        btn.title = 'No gaps to fix';
        if (hint) {
            hint.textContent = 'No gaps — lines are already back-to-back';
            hint.className = 'srt-gap-hint ok';
        }
    }
}

// Rewrites the raw textarea timing lines (only when it holds a matching SRT) so
// the paste box visually agrees with the corrected data. Never the source of
// truth — that's srtData. Returns how many lines it touched.
function syncTextareaGaps() {
    const textarea = document.getElementById('srtTextarea');
    if (!textarea || !textarea.value.trim()) return 0;

    const { lines, entries } = getSrtTimingEntries(textarea.value);
    if (entries.length < 2) return 0;

    let fixed = 0;
    for (let i = 0; i < entries.length - 1; i++) {
        const cur = entries[i];
        const next = entries[i + 1];
        if (cur.endUs !== next.startUs) {
            lines[cur.line] = cur.startStr + ' --> ' + next.startStr;
            fixed++;
        }
    }
    if (fixed > 0) textarea.value = lines.join('\n');
    return fixed;
}

function fixSrtGaps() {
    // Work on the PARSED entries so this works whether the SRT was uploaded as a
    // file or pasted — that is what processing actually consumes.
    if (Array.isArray(srtData) && srtData.length >= 2) {
        let fixed = 0;
        for (let i = 0; i < srtData.length - 1; i++) {
            if (srtData[i].end !== srtData[i + 1].start) {
                srtData[i].end = srtData[i + 1].start; // snap end onto next start
                fixed++;
            }
        }

        if (fixed === 0) {
            showNotification('No gaps found — nothing to fix', 'info');
            updateSrtGapButton();
            return;
        }

        // Keep the paste box in step if it happens to hold the same SRT.
        syncTextareaGaps();

        log('SRT gaps closed: adjusted ' + fixed + ' entr' + (fixed === 1 ? 'y' : 'ies') + ' so each ends where the next begins', 'success');
        showNotification('Closed ' + fixed + ' gap' + (fixed === 1 ? '' : 's') + ' in the SRT', 'success');
        checkCountMatch();
        updateSrtGapButton();
        return;
    }

    // Nothing parsed yet — fall back to fixing the pasted text, then parse it.
    const textarea = document.getElementById('srtTextarea');
    if (!textarea || getSrtTimingEntries(textarea.value).entries.length < 2) {
        showNotification('Load or paste an SRT with at least 2 lines first', 'warning');
        return;
    }
    const fixed = syncTextareaGaps();
    if (fixed === 0) {
        showNotification('No gaps found — nothing to fix', 'info');
        updateSrtGapButton();
        return;
    }
    log('SRT gaps closed: adjusted ' + fixed + ' line' + (fixed === 1 ? '' : 's'), 'success');
    showNotification('Closed ' + fixed + ' gap' + (fixed === 1 ? '' : 's') + ' in the SRT', 'success');
    parseSRT(textarea.value);
}

function srtTimeToMicroseconds(timeStr) {
    // Support both comma (00:00:01,000) and dot (00:00:01.000) separators
    const [time, ms] = timeStr.split(/[,\.]/);
    const [h, m, s] = time.split(':').map(Number);
    // FIX: Guard against NaN from malformed timestamps
    const msVal = parseInt(ms || '0') || 0;
    const hours = isNaN(h) ? 0 : h;
    const mins = isNaN(m) ? 0 : m;
    const secs = isNaN(s) ? 0 : s;
    return ((hours * 3600 + mins * 60 + secs) * 1000 + msVal) * 1000;
}

// CapCut har cut ko project FPS ke frame grid par rakhta hai. SRT times
// millisecond precision par hote hain (frame grid par nahi), isliye seedha
// likhne par har boundary sub-frame misaligned reh jaati hai — CapCut me clip
// ko haath lagate hi wo sab kuch apne grid par re-align karta hai aur timeline
// ajeeb behave karti hai. Isliye har boundary ko pehle hi frame par snap karo.
function snapUsToFrame(us, fps) {
    const f = fps > 0 ? fps : 30;
    const frame = Math.round(us * f / 1000000);
    return Math.round(frame * 1000000 / f);
}

function snapEntriesToFrameGrid(entries, fps) {
    const f = fps > 0 ? fps : 30;
    const oneFrame = Math.round(1000000 / f);
    return entries.map(e => {
        const start = snapUsToFrame(e.start, f);
        let end = snapUsToFrame(e.end, f);
        if (end <= start) end = start + oneFrame; // kam se kam 1 frame
        return Object.assign({}, e, { start: start, end: end });
    });
}

function checkCountMatch() {
    if (!projectData || srtData.length === 0) {
        hideCountStatus();
        return;
    }

    const videoTrack = getMainVideoTrack(projectData);
    if (!videoTrack) {
        hideCountStatus();
        return;
    }

    const clipCount = videoTrack.segments ? videoTrack.segments.length : 0;
    const srtCount = srtData.length;

    updateCountStatus(clipCount, srtCount);
}

function updateCountStatus(clipCount, srtCount) {
    const card = document.getElementById('countStatusCard');
    const clipCountEl = document.getElementById('clipCount');
    const srtCountEl = document.getElementById('srtCount');
    const statusResult = document.getElementById('statusResult');

    if (!card || !clipCountEl || !srtCountEl || !statusResult) return;

    clipCountEl.textContent = clipCount;
    srtCountEl.textContent = srtCount;

    const difference = Math.abs(clipCount - srtCount);

    card.style.display = 'block';

    const smartMapperSection = document.getElementById('smartMapperSection');
    const smartMapperDesc = document.getElementById('smartMapperDesc');

    if (clipCount === srtCount) {
        statusResult.className = 'status-result success';
        statusResult.innerHTML = '';
        const text = document.createElement('span');
        text.textContent = 'Perfect Match!';
        const small = document.createElement('small');
        small.textContent = 'Ready to process';
        statusResult.appendChild(text);
        statusResult.appendChild(small);
        // Hide smart mapper when counts match
        if (smartMapperSection) smartMapperSection.style.display = 'none';
        log('Count match: ' + clipCount + ' clips = ' + srtCount + ' SRT entries', 'success');
    } else if (srtCount > clipCount) {
        statusResult.className = 'status-result warning';
        statusResult.innerHTML = '';
        const text = document.createElement('span');
        text.textContent = 'Mismatch: ' + difference + ' extra entries';
        const small = document.createElement('small');
        small.textContent = 'SRT has ' + difference + ' MORE than clips';
        statusResult.appendChild(text);
        statusResult.appendChild(small);
        // Show smart mapper with merge description
        if (smartMapperSection) smartMapperSection.style.display = 'block';
        if (smartMapperDesc) smartMapperDesc.textContent = 'Will evenly distribute ' + srtCount + ' SRT entries across all ' + clipCount + ' clips';
        log('Count mismatch: ' + clipCount + ' clips vs ' + srtCount + ' SRT entries (' + difference + ' extra)', 'warning');
    } else {
        statusResult.className = 'status-result warning';
        statusResult.innerHTML = '';
        const text = document.createElement('span');
        text.textContent = 'Mismatch: ' + difference + ' missing';
        const small = document.createElement('small');
        small.textContent = 'SRT has ' + difference + ' LESS than clips';
        statusResult.appendChild(text);
        statusResult.appendChild(small);
        // Show smart mapper with split description
        if (smartMapperSection) smartMapperSection.style.display = 'block';
        if (smartMapperDesc) smartMapperDesc.textContent = 'Will split SRT entries to fill all ' + clipCount + ' clips';
        log('Count mismatch: ' + clipCount + ' clips vs ' + srtCount + ' SRT entries (' + difference + ' missing)', 'warning');
    }
}

function hideCountStatus() {
    const card = document.getElementById('countStatusCard');
    if (card) {
        card.style.display = 'none';
    }
}

// ============================================
// SRT SMART MAPPER - Autofix clip/SRT mismatch
// ============================================

function onSmartMapperToggle() {
    const toggle = document.getElementById('srtSmartMapperToggle');
    if (toggle && toggle.checked) {
        log('SRT Smart Mapper enabled - mismatch will be auto-fixed during processing', 'success');
    } else {
        log('SRT Smart Mapper disabled', 'info');
    }
}

function smartMapSRT(clipCount, originalSrtData) {
    const srtCount = originalSrtData.length;
    if (srtCount === clipCount || clipCount === 0 || srtCount === 0) {
        return originalSrtData.slice(); // no fix needed
    }

    let mapped = originalSrtData.map(e => ({ index: e.index, start: e.start, end: e.end }));

    if (srtCount > clipCount) {
        // Too many SRT entries -> evenly distribute across all clips
        // Divide SRT entries into equal sequential groups, one group per clip
        log('Smart Mapper: Distributing ' + srtCount + ' SRT entries evenly across ' + clipCount + ' clips...', 'info');
        const result = [];
        const baseSize = Math.floor(srtCount / clipCount);
        let remainder = srtCount % clipCount;
        let idx = 0;

        for (let c = 0; c < clipCount; c++) {
            // Each clip gets baseSize entries, first 'remainder' clips get 1 extra
            const groupSize = baseSize + (remainder > 0 ? 1 : 0);
            if (remainder > 0) remainder--;

            // Merge this group: take earliest start, latest end
            const groupStart = mapped[idx].start;
            const groupEnd = mapped[idx + groupSize - 1].end;
            result.push({
                index: c + 1,
                start: groupStart,
                end: groupEnd
            });
            log('  Clip ' + (c + 1) + ': SRT ' + (idx + 1) + '-' + (idx + groupSize) + ' merged', 'info');
            idx += groupSize;
        }
        mapped = result;
        log('Smart Mapper: Distributed to ' + mapped.length + ' entries (all clips covered)', 'success');
    } else {
        // Too few SRT entries -> split longest entries until count matches
        log('Smart Mapper: Splitting ' + (clipCount - srtCount) + ' SRT entries to fill gaps...', 'info');
        while (mapped.length < clipCount) {
            // Find the longest entry to split
            let longestIdx = 0;
            let longestDur = 0;
            for (let j = 0; j < mapped.length; j++) {
                const dur = mapped[j].end - mapped[j].start;
                if (dur > longestDur) {
                    longestDur = dur;
                    longestIdx = j;
                }
            }
            // Split it into two equal halves
            const entry = mapped[longestIdx];
            const mid = entry.start + Math.floor((entry.end - entry.start) / 2);
            const firstHalf = { index: entry.index, start: entry.start, end: mid };
            const secondHalf = { index: entry.index, start: mid, end: entry.end };
            mapped.splice(longestIdx, 1, firstHalf, secondHalf);
        }
        log('Smart Mapper: Split up to ' + mapped.length + ' entries', 'success');
    }

    // Re-index entries
    for (let k = 0; k < mapped.length; k++) {
        mapped[k].index = k + 1;
    }

    return mapped;
}

// ============================================
// LOGGING SYSTEM (XSS-safe)
// ============================================

function log(message, type = 'info') {
    const logDiv = document.getElementById('progressLog');
    if (!logDiv) return;

    const entry = document.createElement('div');
    entry.className = 'log-entry ' + type;

    const time = new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = time;

    const msgSpan = document.createElement('span');
    msgSpan.className = 'log-message';
    msgSpan.textContent = message; // textContent prevents XSS

    entry.appendChild(timeSpan);
    entry.appendChild(msgSpan);

    logDiv.appendChild(entry);
    logDiv.scrollTop = logDiv.scrollHeight;
}

function clearLog() {
    const logDiv = document.getElementById('progressLog');
    if (logDiv) {
        logDiv.innerHTML = '';
        log('Log cleared', 'info');
    }
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = 'notification notification-' + type;

    const span = document.createElement('span');
    span.textContent = message; // textContent prevents XSS
    notification.appendChild(span);

    // Calculate vertical offset based on existing notifications
    const offset = activeNotifications.reduce((sum, n) => {
        return sum + n.offsetHeight + 8;
    }, 0);

    notification.style.cssText = `
    position: fixed;
    top: ${80 + offset}px;
    right: 20px;
    padding: 12px 20px;
    background: var(--surface-primary);
    backdrop-filter: blur(20px);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    color: var(--text-primary);
    font-size: 0.875rem;
    font-weight: 500;
    z-index: 1001;
    animation: slideInRight 0.3s ease-out;
    box-shadow: var(--shadow-lg);
  `;

    if (type === 'success') {
        notification.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        notification.style.background = 'rgba(16, 185, 129, 0.1)';
    } else if (type === 'warning') {
        notification.style.borderColor = 'rgba(245, 158, 11, 0.3)';
        notification.style.background = 'rgba(245, 158, 11, 0.1)';
    } else if (type === 'error') {
        notification.style.borderColor = 'rgba(239, 68, 68, 0.3)';
        notification.style.background = 'rgba(239, 68, 68, 0.1)';
    }

    document.body.appendChild(notification);
    activeNotifications.push(notification);

    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease-out';
        setTimeout(() => {
            const idx = activeNotifications.indexOf(notification);
            if (idx > -1) activeNotifications.splice(idx, 1);
            notification.remove();
            repositionNotifications();
        }, 300);
    }, 3000);
}

function repositionNotifications() {
    let offset = 0;
    activeNotifications.forEach(n => {
        n.style.top = (80 + offset) + 'px';
        offset += n.offsetHeight + 8;
    });
}

// ============================================
// PROCESSING FUNCTIONS
// ============================================

function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16).toUpperCase();
    });
}

function randomInRange(min, max) {
    return min + Math.random() * (max - min);
}

function randomElement(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function getRandomEasingCurve() {
    const curves = ['ease_in_out', 'ease_in', 'ease_out', 'Line'];
    return randomElement(curves);
}

// FIX: Scale now starts from 1.0 (original size) to prevent resolution corruption.
// When CapCut recalculates after clip deletion, 1.0 base ensures no zoom artifacts.
// ============================================
// CLIP TIMING / SOURCE TRIMMING
// ============================================
// materials.videos holds BOTH real videos and still photos — the `type` field
// tells them apart. For a photo the source window is meaningless, so mirroring
// the target duration is fine. For a real video the window MUST stay inside the
// media: CapCut validates source_timerange against the material on load and,
// when it is out of bounds or disagrees with `speed`, it throws our value away
// and resets the clip to the material's full length. That is exactly why video
// clips looked like they ignored the SRT timing while images worked fine.
//
// CapCut's invariant:  target.duration = source.duration / speed
//   speed  = 1  -> straight trim
//   speed  < 1  -> slow motion (stretches short footage to fill the slot)

function buildTimingContext(data) {
    const videoMaterials = new Map();
    for (const m of (data.materials?.videos || [])) {
        if (m && m.id) videoMaterials.set(m.id, m);
    }

    // Speed materials are frequently SHARED between clips. Count the references
    // once so we can copy-on-write instead of slowing a clip's siblings too.
    const speedRefCounts = new Map();
    for (const track of (data.tracks || [])) {
        for (const seg of (track.segments || [])) {
            for (const ref of (seg.extra_material_refs || [])) {
                speedRefCounts.set(ref, (speedRefCounts.get(ref) || 0) + 1);
            }
        }
    }

    return { data, videoMaterials, speedRefCounts };
}

function setSegmentSpeed(ctx, segment, speed) {
    segment.speed = speed;

    const data = ctx.data;
    if (!data.materials) data.materials = {};
    if (!Array.isArray(data.materials.speeds)) data.materials.speeds = [];

    const speeds = data.materials.speeds;
    const refs = segment.extra_material_refs || [];
    const refIndex = refs.findIndex(ref => speeds.some(s => s && s.id === ref));

    // Segment has no speed material yet — only bother creating one if we
    // actually need a non-default speed.
    if (refIndex === -1) {
        if (speed === 1) return;
        const created = { curve_speed: null, id: generateUUID(), mode: 0, speed: speed, type: 'speed' };
        speeds.push(created);
        segment.extra_material_refs = refs.concat(created.id);
        ctx.speedRefCounts.set(created.id, 1);
        return;
    }

    const refId = refs[refIndex];
    const material = speeds.find(s => s && s.id === refId);

    // Speed 1 chahiye aur material pehle se default (speed 1) hai -> kuch mat
    // chhedo. CapCut ke apne banaye speed materials ko bina zaroorat rewrite
    // karna hi purane version aur naye version ke output ka farq tha.
    if (speed === 1 && material && material.speed === 1) return;

    // Shared material + a non-default speed -> give this clip its own copy.
    if (speed !== 1 && (ctx.speedRefCounts.get(refId) || 1) > 1) {
        const clone = JSON.parse(JSON.stringify(material));
        clone.id = generateUUID();
        clone.speed = speed;
        clone.mode = 0;
        clone.curve_speed = null;
        speeds.push(clone);

        segment.extra_material_refs = refs.slice();
        segment.extra_material_refs[refIndex] = clone.id;

        ctx.speedRefCounts.set(refId, ctx.speedRefCounts.get(refId) - 1);
        ctx.speedRefCounts.set(clone.id, 1);
        return;
    }

    material.speed = speed;
    material.mode = 0;
    material.curve_speed = null;
}

// Places a clip at `startUs` for exactly `targetDuration`, trimming the source
// media to fit. With `speedToFit` the whole clip is kept and its speed changed
// instead — nothing gets cropped. Returns 'image' | 'trimmed' | 'slowed' |
// 'speed-fitted' for the run summary.
function applyClipTiming(ctx, segment, startUs, targetDuration, speedToFit) {
    segment.target_timerange = { start: startUs, duration: targetDuration };

    const material = ctx.videoMaterials.get(segment.material_id);
    const mediaDuration = material && material.duration > 0 ? material.duration : 0;
    const isPhoto = !material || material.type === 'photo' || material.type === 'image';

    if (isPhoto || !mediaDuration) {
        // Stills have no real source window to respect.
        segment.source_timerange = {
            start: segment.source_timerange?.start || 0,
            duration: targetDuration
        };
        setSegmentSpeed(ctx, segment, 1);
        return 'image';
    }

    if (speedToFit) {
        // Speed to Fit: keep the ENTIRE clip and change its playback speed so
        // it fills the SRT slot exactly (CapCut: target.duration = source.duration / speed).
        //   media longer than slot  -> speed > 1 (sped up)
        //   media shorter than slot -> speed < 1 (slowed down)
        segment.source_timerange = { start: 0, duration: mediaDuration };
        setSegmentSpeed(ctx, segment, mediaDuration / targetDuration);
        return 'speed-fitted';
    }

    let srcStart = segment.source_timerange?.start || 0;
    if (srcStart < 0 || srcStart >= mediaDuration) srcStart = 0; // stale/invalid in-point

    if (mediaDuration - srcStart >= targetDuration) {
        // Enough footage left from the existing in-point — clean trim.
        segment.source_timerange = { start: srcStart, duration: targetDuration };
        setSegmentSpeed(ctx, segment, 1);
        return 'trimmed';
    }

    if (mediaDuration >= targetDuration) {
        // Not enough from here, but the media is long enough overall —
        // slide the window back so it ends on the last frame.
        segment.source_timerange = { start: mediaDuration - targetDuration, duration: targetDuration };
        setSegmentSpeed(ctx, segment, 1);
        return 'trimmed';
    }

    // Media genuinely shorter than the slot — slow it down to fill it so the
    // timeline stays in sync and no gap appears.
    segment.source_timerange = { start: 0, duration: mediaDuration };
    setSegmentSpeed(ctx, segment, mediaDuration / targetDuration);
    return 'slowed';
}

function getScaleValuesForType(animType, intensity, duration) {
    const intensityMap = {
        'subtle': { amount: 0.08 },
        'moderate': { amount: 0.12 },
        'strong': { amount: 0.18 },
        'dramatic': { amount: 0.25 }
    };

    const range = intensityMap[intensity] || intensityMap['moderate'];
    const durationSec = duration / 1000000;

    // Scale down for longer clips to keep motion natural
    let amount = range.amount;
    if (durationSec > 5) amount *= 0.7;
    else if (durationSec > 3) amount *= 0.85;

    // Add micro-variation for organic feel
    const variation = randomInRange(-0.02, 0.02);
    amount = Math.max(0.03, amount + variation);

    switch (animType) {
        // ====== ANIME PRESET — fixed scale values per user spec ======
        // For 9:16 source on 16:9 canvas, scale 1.0 fills only ~31.6%
        // of canvas width. The user spec asks for the image to fill 40%
        // or 80% of canvas width at the keyframe endpoints:
        //   • 40% width → scale ≈ 1.27
        //   • 80% width → scale ≈ 2.53
        //   • 50% zoom  → scale 1.5 (for scroll variants)
        // Intensity is ignored on purpose — these are deliberate fixed
        // shots, not scaled by the intensity dropdown.
        case 'anime-zoom-in':
            return { start: 1.27, end: 2.53 };

        case 'anime-zoom-out':
            return { start: 2.53, end: 1.27 };

        case 'anime-scroll-down':
        case 'anime-scroll-up':
            // Constant scale; the actual motion is on KFTypePositionY
            // and gets added downstream where pan/position keyframes
            // are written.
            return { start: 1.5, end: 1.5 };

        case 'slow-zoom-in':
            // 1.0 -> 1.0 + amount (zoom in from original)
            return { start: 1.0, end: 1.0 + amount };

        case 'slow-zoom-out':
            // Visible zoom-out: starts noticeably zoomed, pulls back to original
            // Uses 1.5x the amount so the zoom-out motion is clearly visible
            return { start: 1.0 + (amount * 1.5), end: 1.0 };

        case 'zoom-out-wide':
            // Wide zoom-out: starts very zoomed in, reveals full image
            // Most dramatic zoom-out effect
            return { start: 1.0 + (amount * 2.0), end: 1.0 };

        case 'ken-burns':
            // Randomly pick zoom direction (50/50 zoom-in vs zoom-out)
            if (Math.random() > 0.5) {
                return { start: 1.0, end: 1.0 + amount };
            } else {
                return { start: 1.0 + (amount * 1.5), end: 1.0 };
            }

        case 'drift':
            // Gentle zoom with slight variation + pan
            const driftAmount = amount * 0.6;
            // 50% chance drift zooms in, 50% zooms out
            if (Math.random() > 0.5) {
                return { start: 1.0, end: 1.0 + driftAmount };
            } else {
                return { start: 1.0 + driftAmount, end: 1.0 };
            }

        case 'breathe':
            // Slight pulse - zoom in then back (3 keyframes handled separately)
            return { start: 1.0, mid: 1.0 + amount * 0.5, end: 1.0 };

        case 'push':
            // Stronger zoom-in push
            return { start: 1.0, end: 1.0 + amount * 1.3 };

        case 'pull':
            // Reverse of push - starts zoomed in, pulls back with impact
            return { start: 1.0 + amount * 1.3, end: 1.0 };

        case 'pan-only':
            // STATIC 80% scale — image deliberately smaller than the
            // canvas. This gives the "polaroid sliding through frame"
            // look: the viewer SEES the image as a clearly bounded
            // rectangle moving across the canvas, with the surrounding
            // area (black, or the previous clip if a fade is layered)
            // showing the motion clearly.
            //
            // Why 0.80 not 1.05:
            //   1.05 hides edge bars but the viewer can't tell the
            //   image is moving — it just looks like the camera nudges
            //   slightly. 0.80 makes the movement OBVIOUS because the
            //   image is visibly a smaller object inside a larger
            //   frame.
            //
            // Both keyframes return the SAME value (0.80) → CapCut
            // emits a flat scale curve → no zoom motion visible.
            return { start: 0.80, end: 0.80 };

        case 'slide-in-out':
            // 0.80 STATIC scale — user explicitly asked for 80%-scale
            // even on the slide-in-out path so the image sits as a
            // clearly bounded card during the hold (visible margin
            // around it) rather than filling the whole canvas. This
            // also gives the in/out slide more contrast: the smaller
            // image moving against the larger frame reads as motion
            // much more clearly.
            return { start: 0.80, end: 0.80 };

        default:
            return { start: 1.0, end: 1.0 + amount };
    }
}

// FIX: Pan values kept small and relative to 0,0 center
function getRandomPanValues(intensity) {
    const panAmount = intensity === 'subtle' ? 0.02 :
        intensity === 'strong' ? 0.06 :
        intensity === 'dramatic' ? 0.08 : 0.04;

    const directions = [
        // Left to right
        { x: [-panAmount, panAmount], y: [0, 0] },
        // Right to left
        { x: [panAmount, -panAmount], y: [0, 0] },
        // Top to bottom
        { x: [0, 0], y: [-panAmount, panAmount] },
        // Bottom to top
        { x: [0, 0], y: [panAmount, -panAmount] },
        // Diagonal movements
        { x: [-panAmount * 0.7, panAmount * 0.7], y: [-panAmount * 0.5, panAmount * 0.5] },
        { x: [panAmount * 0.7, -panAmount * 0.7], y: [panAmount * 0.5, -panAmount * 0.5] },
        // Subtle corner drift
        { x: [-panAmount * 0.5, panAmount * 0.3], y: [-panAmount * 0.3, panAmount * 0.5] },
        { x: [panAmount * 0.3, -panAmount * 0.5], y: [panAmount * 0.5, -panAmount * 0.3] }
    ];
    return randomElement(directions);
}

function updateProgressBar(current, total) {
    const bar = document.getElementById('processProgressBar');
    const text = document.getElementById('processProgressText');
    const container = document.getElementById('processProgress');
    if (!bar || !container) return;

    container.style.display = 'block';
    const pct = Math.round((current / total) * 100);
    bar.style.width = pct + '%';
    if (text) text.textContent = current + '/' + total + ' clips';
}

function hideProgressBar() {
    const container = document.getElementById('processProgress');
    if (container) container.style.display = 'none';
}

function processTransitions() {
    const toggle = document.getElementById('transitionToggle');
    if (!toggle || !toggle.checked) return 0;

    const sourceCount = parseInt(document.getElementById('transitionSourceCount')?.value) || 5;
    const coverageRaw = parseInt(document.getElementById('transitionCoverage')?.value);
    const coverage = (!isNaN(coverageRaw) ? coverageRaw : 70) / 100;

    const videoTrack = getMainVideoTrack(processedData);
    if (!videoTrack || !Array.isArray(videoTrack.segments)) {
        log('Transition Automation: main video track is unavailable.', 'warning');
        return 0;
    }
    if (videoTrack.segments.length <= sourceCount) {
        log('Transition Automation: found ' + videoTrack.segments.length +
            ' clips, but Source Clips Count is ' + sourceCount +
            '. Reduce Source Clips Count so later clips remain to receive transitions.', 'warning');
        return 0;
    }

    const addSound = document.getElementById('addTransitionSound')?.checked;
    const soundTrackIndex = document.getElementById('transitionSoundTrackSelect')?.value;
    let transitionSoundSource = null;
    let targetAudioTrack = null;

    if (addSound && soundTrackIndex) {
        targetAudioTrack = processedData.tracks[parseInt(soundTrackIndex)];
        if (targetAudioTrack && targetAudioTrack.segments.length > 0) {
            transitionSoundSource = targetAudioTrack.segments[0];
            log('Transition Sound: Using first clip from Track ' + (parseInt(soundTrackIndex) + 1), 'info');
        }
    }

    log('Processing transitions...', 'info');

    const sourceTransitions = [];
    const transitionMaterials = processedData.materials?.transitions;
    if (!Array.isArray(transitionMaterials)) {
        log('Transition Automation: project has no materials.transitions collection.', 'warning');
        return 0;
    }

    for (let i = 0; i < sourceCount && i < videoTrack.segments.length; i++) {
        const segment = videoTrack.segments[i];
        if (segment.extra_material_refs && segment.extra_material_refs.length > 0) {
            segment.extra_material_refs.forEach(ref => {
                const transition = transitionMaterials.find(t => t.id === ref);
                if (transition) {
                    sourceTransitions.push(JSON.parse(JSON.stringify(transition)));
                }
            });
        }
    }

    if (sourceTransitions.length === 0) {
        log('No transitions found in first clips', 'warning');
        return 0;
    }

    let appliedCount = 0;
    let soundAddedCount = 0;
    let eligibleCount = videoTrack.segments.length - sourceCount;

    log('Transition Automation: ' + sourceTransitions.length +
        ' source transition(s) collected from the first ' + sourceCount +
        ' clips; ' + eligibleCount + ' later clip(s) are eligible.', 'info');

    for (let i = sourceCount; i < videoTrack.segments.length; i++) {
        if (coverage >= 1.0 || Math.random() < coverage) {
            const transition = randomElement(sourceTransitions);
            const newTransition = JSON.parse(JSON.stringify(transition));
            newTransition.id = generateUUID();

            processedData.materials.transitions.push(newTransition);

            const segment = videoTrack.segments[i];
            if (!segment.extra_material_refs) segment.extra_material_refs = [];
            segment.extra_material_refs.push(newTransition.id);

            if (transitionSoundSource) {
                const cutTime = segment.target_timerange.start;
                const soundDuration = transitionSoundSource.target_timerange.duration;
                let soundStart = cutTime - (soundDuration / 2);
                if (soundStart < 0) soundStart = 0;

                const newSound = JSON.parse(JSON.stringify(transitionSoundSource));
                newSound.id = generateUUID();
                newSound.target_timerange.start = soundStart;
                newSound.target_timerange.duration = soundDuration;

                targetAudioTrack.segments.push(newSound);
                soundAddedCount++;
            }

            appliedCount++;
        }
    }

    if (appliedCount > 0) {
        log('Applied ' + appliedCount + ' transitions across ' + eligibleCount +
            ' eligible clips (' + Math.round(coverage * 100) + '% requested coverage).', 'success');
    } else {
        log('Transition Automation: no destination clips were selected by Random Coverage.', 'warning');
    }
    if (soundAddedCount > 0) log('Added ' + soundAddedCount + ' transition sounds', 'success');

    return appliedCount;
}

function processSoundEffects() {
    const toggle = document.getElementById('soundToggle');
    if (!toggle || !toggle.checked) return 0;

    const trackIndex = document.getElementById('audioTrackSelect')?.value;
    if (!trackIndex) return 0;

    const timestamps = document.getElementById('soundTimestamps')?.value.trim();
    if (!timestamps) return 0;

    const timestampLines = timestamps.split(/\r?\n/).filter(l => l.trim());
    const audioTrack = processedData.tracks[parseInt(trackIndex)];

    // FIX: Null safety - validate audio track exists
    if (!audioTrack || !audioTrack.segments || audioTrack.segments.length === 0) {
        log('Invalid audio track selected or track has no segments', 'error');
        return 0;
    }

    log('Processing sound effects with duration...', 'info');

    const count = Math.min(audioTrack.segments.length, timestampLines.length);
    let appliedCount = 0;

    for (let i = 0; i < count; i++) {
        const line = timestampLines[i].trim();
        // Support both comma and dot separators
        const match = line.match(/^(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})$/);

        if (match) {
            const [, startStr, endStr] = match;
            const startTime = srtTimeToMicroseconds(startStr);
            const endTime = srtTimeToMicroseconds(endStr);
            const duration = endTime - startTime;

            // FIX: Validate duration is positive
            if (duration <= 0) {
                log('Sound ' + (i + 1) + ': Skipped - end time is before start time', 'warning');
                continue;
            }

            const segment = audioTrack.segments[i];
            segment.target_timerange = { start: startTime, duration: duration };
            segment.source_timerange = { start: 0, duration: duration };
            appliedCount++;

            log('Sound ' + (i + 1) + ': ' + startStr + ' -> ' + endStr + ' (' + (duration / 1000000).toFixed(2) + 's)', 'info');
        } else {
            log('Sound ' + (i + 1) + ': Skipped - invalid timestamp format', 'warning');
        }
    }

    log('Repositioned ' + appliedCount + ' sound effects', 'success');
    return appliedCount;
}

function processRefText() {
    const toggle = document.getElementById('textToggle');
    if (!toggle || !toggle.checked) return 0;

    const refIndex = document.getElementById('refTextSelect')?.value;
    if (!refIndex) return 0;

    const bulkText = document.getElementById('refTextBulk')?.value.trim();
    if (!bulkText) return 0;

    const textTrack = processedData.tracks.find(t => t.type === 'text');
    if (!textTrack) return 0;

    const refSegment = textTrack.segments[parseInt(refIndex)];

    // FIX: Null safety - validate reference segment exists
    if (!refSegment) {
        log('Invalid text reference selected (index ' + refIndex + ' not found)', 'error');
        return 0;
    }

    // FIX: Null safety - validate materials.texts exists and find material
    if (!processedData.materials?.texts) {
        log('No text materials found in project', 'error');
        return 0;
    }

    const refMaterial = processedData.materials.texts.find(t => t.id === refSegment.material_id);
    if (!refMaterial) {
        log('Reference text material not found (material_id: ' + refSegment.material_id + ')', 'error');
        return 0;
    }

    log('Processing reference text cloning...', 'info');
    log('Reference: "' + (refMaterial.content || '') + '"', 'info');

    const lines = bulkText.split(/\r?\n/).filter(l => l.trim());
    let clonedCount = 0;

    for (const line of lines) {
        // Support both comma and dot separators
        const match = line.match(/^(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,\.]\d{3})\s*\|\s*(.+)$/);
        if (!match) continue;

        const [, startStr, endStr, content] = match;
        const textFps = processedData.fps || 30;
        const startTime = snapUsToFrame(srtTimeToMicroseconds(startStr), textFps);
        let endTime = snapUsToFrame(srtTimeToMicroseconds(endStr), textFps);
        if (endTime <= startTime) endTime = startTime + Math.round(1000000 / textFps);
        const duration = endTime - startTime;

        const newMaterialId = generateUUID();
        const newMaterial = JSON.parse(JSON.stringify(refMaterial));
        newMaterial.id = newMaterialId;
        newMaterial.content = content;

        processedData.materials.texts.push(newMaterial);

        const newSegment = JSON.parse(JSON.stringify(refSegment));
        newSegment.id = generateUUID();
        newSegment.material_id = newMaterialId;
        newSegment.target_timerange = { start: startTime, duration: duration };
        newSegment.source_timerange = { start: 0, duration: duration };

        if (newSegment.common_keyframes) {
            newSegment.common_keyframes.forEach(kf => {
                kf.id = generateUUID();
            });
        }

        textTrack.segments.push(newSegment);

        clonedCount++;
        log('"' + content + '" @ ' + startStr + ' -> ' + endStr, 'info');
    }

    log('Cloned ' + clonedCount + ' text layers', 'success');
    return clonedCount;
}


// ======================================================
// CINEMATIC MOTION LIBRARY — 25 EFFECTS / SMART MIX (C)
// ======================================================
const CINEMATIC_MOTION_GROUPS = {
    zoom: [
        'gentle-zoom-in', 'gentle-zoom-out', 'micro-zoom', 'slow-push-pull'
    ],
    pan: [
        'horizontal-glide', 'vertical-rise', 'diagonal-drift', 'reverse-glide'
    ],
    cinematic: [
        'cinematic-drift', 'floating-camera', 'gentle-tilt', 'smooth-reveal'
    ],
    emotional: [
        'breathe-pulse', 'slow-heartbeat', 'emotional-push', 'gentle-retreat', 'soft-sway'
    ],
    advanced: [
        'diagonal-zoom', 'corner-to-center', 'center-to-corner', 'slow-arc',
        'focus-drift', 'zoom-tilt', 'pan-breathe', 'cinematic-flow'
    ]
};

const CINEMATIC_MOTION_LABELS = {
    'gentle-zoom-in':'Gentle Zoom In',
    'gentle-zoom-out':'Gentle Zoom Out',
    'micro-zoom':'Micro Zoom',
    'slow-push-pull':'Slow Push Pull',
    'horizontal-glide':'Horizontal Glide',
    'vertical-rise':'Vertical Rise',
    'diagonal-drift':'Diagonal Drift',
    'reverse-glide':'Reverse Glide',
    'cinematic-drift':'Cinematic Drift',
    'floating-camera':'Floating Camera',
    'gentle-tilt':'Gentle Tilt',
    'smooth-reveal':'Smooth Reveal',
    'breathe-pulse':'Breathe Pulse',
    'slow-heartbeat':'Slow Heartbeat',
    'emotional-push':'Emotional Push',
    'gentle-retreat':'Gentle Retreat',
    'soft-sway':'Soft Sway',
    'diagonal-zoom':'Diagonal Zoom',
    'corner-to-center':'Corner to Center',
    'center-to-corner':'Center to Corner',
    'slow-arc':'Slow Arc',
    'focus-drift':'Focus Drift',
    'zoom-tilt':'Zoom + Tilt',
    'pan-breathe':'Pan + Breathe',
    'cinematic-flow':'Cinematic Flow'
};

function getCustomMixSelection() {
    return Array.from(document.querySelectorAll('.cinematic-mix-effect:checked')).map(el => el.value);
}

function toggleCustomAnimationMix() {
    const panel = document.getElementById('cinematicMixPanel');
    if (panel) panel.style.display = document.getElementById('animationType')?.value === 'custom-mix' ? 'block' : 'none';
}

function shuffleCustomEffects(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function getCustomMixEffectsForClip(selected, clipIndex, usageCounts, recentSignatures) {
    const autoMix = (document.getElementById('autoMixRandom')?.value || 'smart') !== 'manual';
    if (!autoMix) return selected.slice();

    const countMode = document.getElementById('customMixEffectCount')?.value || 'random';
    const desiredCount = countMode === '3' ? 3 : countMode === '4' ? 4 : (Math.random() < 0.5 ? 3 : 4);
    const availableGroups = Object.entries(CINEMATIC_MOTION_GROUPS)
        .map(([name, effects]) => ({ name, effects: effects.filter(effect => selected.includes(effect)) }))
        .filter(group => group.effects.length > 0);

    if (!availableGroups.length) {
        throw new Error('Please enable at least one motion effect in the library.');
    }

    // Smart Mix C: always include one Camera Zoom family effect, then select
    // 2–3 additional distinct groups. This spreads motion styles across the video.
    const zoomGroup = availableGroups.find(group => group.name === 'zoom');
    const otherGroups = availableGroups.filter(group => group.name !== 'zoom');
    const targetGroupCount = Math.min(desiredCount, availableGroups.length);
    const buildCandidate = () => {
        const chosenGroups = [];
        if (zoomGroup) chosenGroups.push(zoomGroup);
        const needed = Math.max(0, targetGroupCount - chosenGroups.length);
        const rankedGroups = shuffleCustomEffects(otherGroups).sort((a, b) => {
            const aUse = a.effects.reduce((sum, effect) => sum + (usageCounts[effect] || 0), 0);
            const bUse = b.effects.reduce((sum, effect) => sum + (usageCounts[effect] || 0), 0);
            return aUse - bUse;
        });
        chosenGroups.push(...rankedGroups.slice(0, needed));

        return chosenGroups.map(group => {
            const rankedEffects = shuffleCustomEffects(group.effects).sort(
                (a, b) => (usageCounts[a] || 0) - (usageCounts[b] || 0)
            );
            return rankedEffects[0];
        });
    };

    let chosen = buildCandidate();
    for (let attempt = 0; attempt < 20; attempt++) {
        const signature = chosen.slice().sort().join('|');
        if (!recentSignatures.includes(signature)) break;
        chosen = buildCandidate();
    }

    chosen.forEach(effect => usageCounts[effect] = (usageCounts[effect] || 0) + 1);
    recentSignatures.push(chosen.slice().sort().join('|'));
    while (recentSignatures.length > 3) recentSignatures.shift();
    return chosen;
}

// Build keyframes using the complete structure CapCut writes itself.
// Incomplete keyframe objects can be reinterpreted when a clip is moved to
// another track; in particular, CapCut may collapse their times/values.
function makeCapCutKeyframe(propertyType, time, value, curveType = 'Line') {
    return {
        id: '',
        curveType: curveType || 'Line',
        time_offset: Math.max(0, Math.round(time)),
        left_control: { x: 0.0, y: 0.0 },
        right_control: { x: 0.0, y: 0.0 },
        values: [Number(value)],
        string_value: '',
        graphID: ''
    };
}

function makeCapCutKeyframeChannel(propertyType, keyframes) {
    return {
        id: generateUUID(),
        material_id: '',
        property_type: propertyType,
        keyframe_list: keyframes
    };
}

function addCustomMixKeyframe(segment, propertyType, points, duration) {
    if (!points || points.length < 2) return;
    const sorted = points.map(point => ({
        time: Math.max(0, Math.min(Math.round(Number(point.time) || 0), duration)),
        value: Number(point.value),
        curve: point.curve || 'Line'
    })).filter(point => Number.isFinite(point.value))
      .sort((a, b) => a.time - b.time);

    // CapCut expects strictly increasing offsets. Merge duplicate timestamps
    // deterministically instead of writing several values at one instant.
    const unique = [];
    for (const point of sorted) {
        if (unique.length && point.time <= unique[unique.length - 1].time) {
            unique[unique.length - 1] = point;
        } else {
            unique.push(point);
        }
    }
    if (unique.length < 2) return;

    segment.common_keyframes = Array.isArray(segment.common_keyframes) ? segment.common_keyframes : [];
    segment.common_keyframes.push(makeCapCutKeyframeChannel(propertyType, unique.map(point =>
        makeCapCutKeyframe(propertyType, point.time, point.value, point.curve)
    )));
}

// Final compatibility pass for every animation path (standard presets and
// Custom Mix). It fills CapCut's native keyframe fields without changing the
// intended values/timing, and rejects malformed channels before disk write.
function prepareCapCutKeyframes(project) {
    const problems = [];
    for (const track of (project?.tracks || [])) {
        if (!Array.isArray(track.segments)) continue;
        for (const segment of track.segments) {
            if (!Array.isArray(segment.common_keyframes)) continue;
            const duration = Number(segment.target_timerange?.duration || segment.source_timerange?.duration || 0);
            for (const channel of segment.common_keyframes) {
                if (!Array.isArray(channel.keyframe_list)) continue;
                channel.id = channel.id || generateUUID();
                if (channel.material_id === undefined) channel.material_id = '';
                const points = channel.keyframe_list.map(kf => ({
                    ...kf,
                    time_offset: Math.max(0, Math.round(Number(kf.time_offset) || 0)),
                    values: Array.isArray(kf.values) ? kf.values.map(Number) : []
                })).sort((a, b) => a.time_offset - b.time_offset);

                const deduped = [];
                for (const point of points) {
                    if (!point.values.length || !point.values.every(Number.isFinite)) {
                        problems.push(`${segment.id || 'clip'} / ${channel.property_type}: invalid keyframe value`);
                        continue;
                    }
                    if (duration > 0 && point.time_offset > duration) point.time_offset = duration;
                    point.id = point.id ?? '';
                    point.curveType = point.curveType || 'Line';
                    point.left_control = point.left_control || { x: 0.0, y: 0.0 };
                    point.right_control = point.right_control || { x: 0.0, y: 0.0 };
                    point.string_value = point.string_value ?? '';
                    point.graphID = point.graphID ?? '';
                    if (deduped.length && point.time_offset <= deduped[deduped.length - 1].time_offset) {
                        deduped[deduped.length - 1] = point;
                    } else deduped.push(point);
                }
                channel.keyframe_list = deduped;

                // Repair only already-corrupted Scale channels. CapCut projects
                // can contain legacy zero-valued Scale keyframes (often created
                // when a clip is moved between tracks). Blocking the entire save
                // makes those projects impossible to process. If EVERY point in
                // a Scale channel is non-positive, remove that broken channel so
                // the clip falls back to its native clip.scale value. If only a
                // few points are invalid, replace those points with the nearest
                // valid positive Scale value. Valid keyframes are left untouched.
                if (/^KFTypeScale[XY]$/.test(channel.property_type || '') &&
                    deduped.some(kf => kf.values[0] <= 0)) {
                    const valid = deduped.filter(kf => Number.isFinite(kf.values[0]) && kf.values[0] > 0);
                    if (valid.length === 0) {
                        channel.__removeCorruptScaleChannel = true;
                    } else {
                        for (const point of deduped) {
                            if (point.values[0] <= 0) {
                                let nearest = valid[0];
                                let nearestDistance = Math.abs(nearest.time_offset - point.time_offset);
                                for (const candidate of valid.slice(1)) {
                                    const distance = Math.abs(candidate.time_offset - point.time_offset);
                                    if (distance < nearestDistance) { nearest = candidate; nearestDistance = distance; }
                                }
                                point.values[0] = nearest.values[0];
                            }
                        }
                    }
                }
            }
            segment.common_keyframes = segment.common_keyframes.filter(channel => !channel.__removeCorruptScaleChannel);
            for (const channel of segment.common_keyframes) delete channel.__removeCorruptScaleChannel;
        }
    }
    if (problems.length) {
        throw new Error('Keyframe validation failed. Project was NOT saved. ' + problems.slice(0, 5).join('; '));
    }
    return project;
}

/**
 * Compose all chosen motions into one ScaleX, one ScaleY, one PositionX,
 * one PositionY and (when needed) one Rotation channel. This is important:
 * CapCut must not receive multiple competing keyframe tracks for the same property.
 */
function applyCustomAnimationMix(segment, duration, intensity, selected, clipIndex) {
    if (!Array.isArray(selected) || selected.length === 0) {
        throw new Error('Select at least one effect in the Cinematic Motion Library.');
    }
    if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error('Image clip has an invalid timeline duration.');
    }

    const strength = ({ subtle: 1.0, moderate: 1.25, strong: 1.55, dramatic: 1.8 })[intensity] || 1.0;
    const direction = clipIndex % 2 === 0 ? 1 : -1;
    const end = duration;
    const times = [0, 0.25, 0.5, 0.75, 1];
    const motion = times.map(() => ({ scale: 0, x: 0, y: 0, rotation: 0 }));

    const add = (effect, fn) => {
        times.forEach((t, index) => {
            const v = fn(t);
            motion[index].scale += v.scale || 0;
            motion[index].x += v.x || 0;
            motion[index].y += v.y || 0;
            motion[index].rotation += v.rotation || 0;
        });
    };

    const linear = (a, b, t) => a + (b - a) * t;
    const smooth = t => t * t * (3 - 2 * t);
    const sine = t => Math.sin(t * Math.PI * 2);

    selected.forEach(effect => {
        switch (effect) {
            // GROUP 1 — CAMERA ZOOM
            case 'gentle-zoom-in':
                add(effect, t => ({ scale: 0.045 * smooth(t) }));
                break;
            case 'gentle-zoom-out':
                add(effect, t => ({ scale: 0.045 * (1 - smooth(t)) }));
                break;
            case 'micro-zoom':
                add(effect, t => ({ scale: 0.022 * smooth(t) }));
                break;
            case 'slow-push-pull':
                add(effect, t => ({ scale: 0.032 * Math.sin(Math.PI * t) + 0.008 * t }));
                break;

            // GROUP 2 — CAMERA PAN
            case 'horizontal-glide':
                add(effect, t => ({ x: direction * linear(-0.018, 0.018, t) }));
                break;
            case 'vertical-rise':
                add(effect, t => ({ y: linear(0.016, -0.016, t) }));
                break;
            case 'diagonal-drift':
                add(effect, t => ({ x: direction * linear(-0.013, 0.013, t), y: linear(0.010, -0.010, t) }));
                break;
            case 'reverse-glide':
                add(effect, t => ({ x: direction * linear(0.018, -0.018, t) }));
                break;

            // GROUP 3 — CINEMATIC CAMERA
            case 'cinematic-drift':
                add(effect, t => ({ scale: 0.012 * smooth(t), x: direction * linear(-0.010, 0.010, t), y: linear(0.008, -0.008, t) }));
                break;
            case 'floating-camera':
                add(effect, t => ({ x: direction * 0.009 * Math.sin(Math.PI * t), y: 0.008 * Math.sin(Math.PI * t * 1.5) }));
                break;
            case 'gentle-tilt':
                add(effect, t => ({ rotation: direction * 0.38 * smooth(t) }));
                break;
            case 'smooth-reveal':
                add(effect, t => ({ scale: 0.018 * (1 - smooth(t)), x: direction * 0.012 * (1 - smooth(t)), y: -0.008 * (1 - smooth(t)) }));
                break;

            // GROUP 4 — EMOTIONAL MOVEMENT
            case 'breathe-pulse':
                add(effect, t => ({ scale: 0.014 * Math.sin(Math.PI * t) }));
                break;
            case 'slow-heartbeat':
                add(effect, t => ({ scale: 0.010 * Math.exp(-Math.pow((t - 0.34) / 0.12, 2)) + 0.007 * Math.exp(-Math.pow((t - 0.53) / 0.15, 2)) }));
                break;
            case 'emotional-push':
                add(effect, t => ({ scale: 0.050 * smooth(t) }));
                break;
            case 'gentle-retreat':
                add(effect, t => ({ scale: 0.042 * (1 - smooth(t)) }));
                break;
            case 'soft-sway':
                add(effect, t => ({ x: direction * 0.012 * Math.sin(Math.PI * 2 * t) }));
                break;

            // GROUP 5 — ADVANCED MOVEMENT
            case 'diagonal-zoom':
                add(effect, t => ({ scale: 0.035 * smooth(t), x: direction * linear(-0.012, 0.012, t), y: linear(0.010, -0.010, t) }));
                break;
            case 'corner-to-center':
                add(effect, t => ({ x: direction * 0.018 * (1 - smooth(t)), y: 0.014 * (1 - smooth(t)) }));
                break;
            case 'center-to-corner':
                add(effect, t => ({ x: direction * 0.018 * smooth(t), y: -0.014 * smooth(t) }));
                break;
            case 'slow-arc':
                add(effect, t => ({ x: direction * 0.018 * Math.sin(Math.PI * t), y: 0.012 * (1 - Math.cos(Math.PI * t)) / 2 }));
                break;
            case 'focus-drift':
                add(effect, t => ({ scale: 0.010 * smooth(t), x: direction * 0.008 * Math.sin(Math.PI * t), y: 0.007 * Math.sin(Math.PI * t * 1.2) }));
                break;
            case 'zoom-tilt':
                add(effect, t => ({ scale: 0.032 * smooth(t), rotation: direction * 0.32 * smooth(t) }));
                break;
            case 'pan-breathe':
                add(effect, t => ({ scale: 0.012 * Math.sin(Math.PI * t), x: direction * linear(-0.010, 0.010, t), y: 0.006 * Math.sin(Math.PI * t) }));
                break;
            case 'cinematic-flow':
                add(effect, t => ({ scale: 0.026 * smooth(t), x: direction * 0.012 * Math.sin(Math.PI * t), y: linear(0.008, -0.008, t), rotation: direction * 0.16 * Math.sin(Math.PI * t) }));
                break;
        }
    });

    // Scale/position/rotation are clamped to restrained values so combinations
    // remain gentle even when 4 motion families are blended together.
    const scalePoints = motion.map((m, i) => ({
        time: Math.round(times[i] * end),
        value: Math.max(1.0, Math.min(1.105, 1.0 + m.scale * strength))
    }));
    const xPoints = motion.map((m, i) => ({
        time: Math.round(times[i] * end),
        value: Math.max(-0.045, Math.min(0.045, m.x * strength))
    }));
    const yPoints = motion.map((m, i) => ({
        time: Math.round(times[i] * end),
        value: Math.max(-0.045, Math.min(0.045, m.y * strength))
    }));
    const rotationPoints = motion.map((m, i) => ({
        time: Math.round(times[i] * end),
        value: Math.max(-0.8, Math.min(0.8, m.rotation * strength))
    }));

    // Only write a property channel when one of the selected effects uses it.
    const usesScale = motion.some(m => Math.abs(m.scale) > 0.0001);
    const usesX = motion.some(m => Math.abs(m.x) > 0.0001);
    const usesY = motion.some(m => Math.abs(m.y) > 0.0001);
    const usesRotation = motion.some(m => Math.abs(m.rotation) > 0.0001);

    if (usesScale) {
        addCustomMixKeyframe(segment, 'KFTypeScaleX', scalePoints, end);
        addCustomMixKeyframe(segment, 'KFTypeScaleY', scalePoints, end);
    }
    if (usesX) addCustomMixKeyframe(segment, 'KFTypePositionX', xPoints, end);
    if (usesY) addCustomMixKeyframe(segment, 'KFTypePositionY', yPoints, end);
    if (usesRotation) addCustomMixKeyframe(segment, 'KFTypeRotation', rotationPoints, end);

    return { usesRotation, effects: selected.slice() };
}

async function processProject() {
    if (!projectData) {
        showNotification('Please select a project first!', 'warning');
        return;
    }

    // Custom Mix never reads or parses SRT, even if an old SRT remains in the input.
    const animationEnabled = !!document.getElementById('cinematicToggle')?.checked;
    const customMixRequested = animationEnabled && document.getElementById('animationType')?.value === 'custom-mix';
    if (!customMixRequested && srtData.length === 0) {
        const pasted = document.getElementById('srtTextarea')?.value;
        if (pasted && pasted.trim()) {
            log('Auto-parsing pasted SRT (you did not click "Parse SRT")...', 'info');
            parseSRT(pasted);
        }
    }

    // if (srtData.length === 0) {
        // showNotification('Please upload or paste SRT data!', 'warning');
        // return;
    // } sửa ở đây
    const transitionToggle = document.getElementById('transitionToggle');
    const noSrtMode = srtData.length === 0;
    const transitionEnabled = !!transitionToggle?.checked;
    const otherFeaturesEnabled = ['soundToggle', 'textToggle', 'stockLayerToggle', 'bgRandomizerToggle']
        .some(id => document.getElementById(id)?.checked);
    const transitionOnly = noSrtMode && !animationEnabled && transitionEnabled && !otherFeaturesEnabled;
    const animationOnly = animationEnabled && (customMixRequested || noSrtMode);
    const preserveTiming = noSrtMode || customMixRequested;
    if (noSrtMode && !animationEnabled && !transitionEnabled && !otherFeaturesEnabled) {
        showNotification('Enable a feature or provide SRT data before processing.', 'warning');
        return;
    }

    if (transitionOnly) {
        log('No SRT detected. Transition-only mode enabled.', 'success');
    } else if (animationOnly) {
        log('Cinematic Animation-only mode enabled — existing timeline timing will be preserved; image clips only.', 'success');
    }

    // Early heads-up: warn (don't block) if CapCut is open. Processing itself
    // is in-memory and harmless, but the user must close CapCut before saving
    // or CapCut will overwrite the result. Telling them now avoids wasted work.
    try {
        const capcut = await window.electronAPI.checkCapCutRunning();
        if (capcut && capcut.running) {
            showNotification('Heads up: CapCut is open. Close it before you Save, or changes will be lost.', 'warning');
            log('NOTE: CapCut is currently running. You can process now, but CLOSE CapCut completely before saving — otherwise CapCut will overwrite the sync.', 'warning');
        }
    } catch (e) {
        // Non-fatal: detection is best-effort.
    }

    const processBtn = document.getElementById('processBtn');
    const processBtnSubtitle = document.getElementById('processBtnSubtitle');
    if (processBtn) processBtn.disabled = true;
    if (processBtnSubtitle) processBtnSubtitle.textContent = 'Reloading project...';

    // FIX: Always re-read the project file from disk before processing.
    // This prevents stale data issues where:
    // 1. User processes + saves
    // 2. CapCut modifies the file
    // 3. User processes again with OLD in-memory data
    // 4. Save overwrites CapCut's changes with stale data
    const projectPath = document.getElementById('projectSelect').value;
    if (projectPath) {
        try {
            const freshResult = await window.electronAPI.readProject(projectPath);
            if (freshResult.error) {
                log('Warning: Could not re-read project file: ' + freshResult.error, 'warning');
                log('Using cached project data instead', 'info');
            } else {
                projectData = freshResult.data;
                currentFilePath = freshResult.filePath;
                const fn = currentFilePath.split('/').pop().split('\\').pop();
                const tc = (projectData.tracks || []).length;
                const vc = (projectData.tracks || []).filter(t => t.type === 'video').reduce((s, t) => s + (t.segments?.length || 0), 0);
                log('Re-read: ' + fn + ' (' + tc + ' tracks, ' + vc + ' video clips)', 'success');

                if (tc === 0 || vc === 0) {
                    log('ERROR: No video tracks in project file! Wrong file may be loaded.', 'error');
                    showNotification('No video tracks found! Cannot process this file.', 'error');
                    if (processBtn) processBtn.disabled = false;
                    if (processBtnSubtitle) processBtnSubtitle.textContent = 'Start automation';
                    return;
                }
            }
        } catch (e) {
            log('Warning: Re-read failed, using cached data: ' + e.message, 'warning');
        }
    }
		 if (transitionOnly) {
		log('Starting Transition-only processing...', 'info');

		if (processBtnSubtitle) {
			processBtnSubtitle.textContent = 'Processing transitions...';
		}

		try {
			// Work on a copy of the freshly loaded project.
			processedData = JSON.parse(JSON.stringify(projectData));

			if (!processedData.materials) {
				processedData.materials = {};
			}

			if (!Array.isArray(processedData.materials.transitions)) {
				processedData.materials.transitions = [];
			}

			const videoTrack = getMainVideoTrack(processedData);

			if (!videoTrack || !Array.isArray(videoTrack.segments)) {
				throw new Error('No valid video track found!');
			}

			log(
				'Transition-only mode: ' +
				videoTrack.segments.length +
				' video clips found.',
				'success'
			);

			// Apply transitions only.
			const transitionCount = processTransitions();

			if (transitionCount <= 0) {
				processedData = null;

				log(
					'No transitions were applied. Check source clips and transition materials.',
					'warning'
				);

				showNotification(
					'No transitions were applied. Check source clips.',
					'warning'
				);

				return;
			}

			log(
				'Transition-only completed: ' +
				transitionCount +
				' transitions applied.',
				'success'
			);

			// Save using the existing backup and verification mechanism.
			log('Saving transition-only result...', 'info');
			await saveProject(true);

		} catch (error) {
			processedData = null;

			log(
				'Transition-only processing failed: ' + error.message,
				'error'
			);

			showNotification(
				'Transition processing failed: ' + error.message,
				'error'
			);

		} finally {
			if (processBtn) {
				processBtn.disabled = false;
			}

			if (processBtnSubtitle) {
				processBtnSubtitle.textContent = 'Start automation';
			}
		}

        return;
    }

    if (processBtnSubtitle) processBtnSubtitle.textContent = 'Processing...';

    log('Starting processing...', 'info');

    const resultsPanel = document.getElementById('resultsPanel');
    if (resultsPanel) resultsPanel.style.display = 'none';

    // Deep-copy from FRESH projectData
    processedData = JSON.parse(JSON.stringify(projectData));

    const animationType = animationEnabled ? (document.getElementById('animationType')?.value || 'mixed-ultra') : 'none';
    const animationIntensity = document.getElementById('animationIntensity')?.value || 'moderate';
    const staticPercentRaw = document.getElementById('staticClipsPercent')?.value;
    const staticPercent = staticPercentRaw !== null && staticPercentRaw !== undefined && staticPercentRaw !== '' ? parseInt(staticPercentRaw) : 10;
    const rotationChanceRaw = document.getElementById('rotationChance')?.value;
    const rotationChance = rotationChanceRaw !== null && rotationChanceRaw !== undefined && rotationChanceRaw !== '' ? parseInt(rotationChanceRaw) : 20;
    const speedToFit = animationEnabled && !!document.getElementById('speedToFitToggle')?.checked;

    const videoTrack = getMainVideoTrack(processedData);
    if (!videoTrack) {
        showNotification('No video track found!', 'error');
        if (processBtn) processBtn.disabled = false;
        if (processBtnSubtitle) processBtnSubtitle.textContent = 'Start automation';
        return;
    }

    log('Found ' + videoTrack.segments.length + ' video segments', 'success');

    if (!processedData.materials) processedData.materials = {};
    if (!processedData.materials.transitions) processedData.materials.transitions = [];
    if (!processedData.materials.texts) processedData.materials.texts = [];

    let animationCount = 0;
    let staticCount = 0;
    let rotationCount = 0;
    let trimmedCount = 0;
    let slowedCount = 0;
    let speedFittedCount = 0;

    if (speedToFit) {
        log('Speed to Fit ON — clips will be sped up/slowed down to match SRT timing (no cropping)', 'info');
    }

    // Built once: material lookup + shared-speed reference counts.
    const timingCtx = buildTimingContext(processedData);

    // With no SRT, derive duration from each clip's existing timeline range.
    // These synthetic entries are used only to time keyframes; clip timing is
    // never rewritten in animation-only mode.
    let activeSrtData;
    if (preserveTiming) {
        activeSrtData = videoTrack.segments.map((segment, index) => {
            const range = segment.target_timerange || {};
            const start = Number(range.start) || 0;
            const duration = Number(range.duration) || 0;
            return { index: index + 1, start, end: start + duration };
        });
        log('Using existing timeline durations for ' + activeSrtData.length + ' clips. No clip timing will be changed.', 'success');
    } else {
        activeSrtData = srtData;
        if (videoTrack.segments.length !== srtData.length) {
            activeSrtData = smartMapSRT(videoTrack.segments.length, srtData);
            log('Auto-mapped SRT: ' + srtData.length + ' entries fitted to ' + activeSrtData.length + ' clips (all images covered)', 'success');
        }
        activeSrtData = snapEntriesToFrameGrid(activeSrtData, processedData.fps || 30);
    }

    const processCount = Math.min(videoTrack.segments.length, activeSrtData.length);

    log('Processing ' + processCount + ' clips...', 'info');
    if (animationType === 'custom-mix') {
        log('Cinematic Motion Library: Smart Mix across 5 groups; 3–4 effects per image.', 'info');
        log('Enabled motion effects: ' + getCustomMixSelection().length + '/25', 'info');
    }
    if (staticPercent === 0) {
        log('Static clips: 0% - ALL clips will be animated', 'info');
    } else {
        log('Static clips: ' + staticPercent + '% chance per clip', 'info');
    }

    let i = 0;
    const batchSize = 10;
    const customMixUsage = Object.create(null);
    const recentCustomMixSignatures = [];

    function processBatch() {
        const end = Math.min(i + batchSize, processCount);

        for (; i < end; i++) {
            const segment = videoTrack.segments[i];
            const srtEntry = activeSrtData[i];
            const duration = srtEntry.end - srtEntry.start;

            // In no-SRT mode this feature is deliberately image-only.
            // Skip video materials and preserve every timeline/source/speed field.
            if (preserveTiming) {
                if (animationOnly) {
                    const material = timingCtx.videoMaterials.get(segment.material_id);
                    const materialType = String(material?.type || material?.material_type || '').toLowerCase();
                    const isImage = ['photo', 'image', 'picture', 'still'].includes(materialType);
                    if (!isImage) {
                        log('Skipped clip ' + (i + 1) + ': media type is not confirmed as an image.', 'info');
                        continue;
                    }
                    if (!Number.isFinite(duration) || duration <= 0) {
                        log('Skipped image clip ' + (i + 1) + ': invalid existing timeline duration.', 'warning');
                        continue;
                    }
                }
            } else {
                // SRT mode retains the original timing/sync behavior.
                const timingMode = applyClipTiming(timingCtx, segment, srtEntry.start, duration, speedToFit);
                if (timingMode === 'trimmed') trimmedCount++;
                else if (timingMode === 'slowed') slowedCount++;
                else if (timingMode === 'speed-fitted') speedFittedCount++;
            }

            // Disabled cinematic processing leaves existing keyframes intact.
            if (!animationEnabled) continue;

            // 'none' animation type = all clips static (only timing applied)
            const isStatic = animationType === 'none' || (animationType !== 'custom-mix' && (Math.random() * 100 < staticPercent));

            if (isStatic) {
                // FIX: For static clips, explicitly CLEAR any existing keyframes
                // and reset to neutral state to prevent leftover animation data
                segment.common_keyframes = [];
                staticCount++;
            } else {
                // FIX: REPLACE existing keyframes instead of appending
                // This prevents double keyframes on re-processing or pre-existing animations
                segment.common_keyframes = [];

                // Custom Mix: combine selected effects into shared Scale/Position/Rotation channels.
                // In no-SRT mode this branch is reached only for image clips; timeline fields remain untouched.
                if (animationType === 'custom-mix') {
                    const availableEffects = getCustomMixSelection();
                    const selectedEffects = getCustomMixEffectsForClip(
                        availableEffects, i, customMixUsage, recentCustomMixSignatures
                    );
                    const composedMotion = applyCustomAnimationMix(segment, duration, animationIntensity, selectedEffects, i);
                    if (composedMotion.usesRotation) rotationCount++;
                    animationCount++;
                    log('Image ' + (i + 1) + ': ' + selectedEffects.map(effect => CINEMATIC_MOTION_LABELS[effect] || effect).join(' + '), 'info');
                    continue;
                }

                let currentAnimType = animationType;
                if (animationType === 'mixed-ultra') {
                    const types = [
                        'ken-burns', 'ken-burns',       // 2x weight - classic cinematic
                        'slow-zoom-in', 'slow-zoom-in', // 2x weight - common effect
                        'slow-zoom-out',                 // visible pull-back
                        'zoom-out-wide',                 // dramatic reveal
                        'drift', 'drift',                // 2x weight - subtle & natural
                        'push',                          // dramatic zoom-in
                        'pull',                          // dramatic zoom-out
                        'breathe'                        // pulse effect
                    ];
                    currentAnimType = randomElement(types);
                } else if (animationType === 'anime') {
                    // ANIME preset — cycle through the 4 sub-types in
                    // order so scroll directions naturally alternate
                    // (down → up → down → up) and zoom variants
                    // alternate too. ``i`` is the clip index in the loop.
                    const animeCycle = [
                        'anime-zoom-in',
                        'anime-scroll-down',
                        'anime-zoom-out',
                        'anime-scroll-up'
                    ];
                    currentAnimType = animeCycle[i % animeCycle.length];
                }

                const curveType = getRandomEasingCurve();
                // FIX: Scale values now start from 1.0 (original resolution)
                const scaleValues = getScaleValuesForType(currentAnimType, animationIntensity, duration);

                // FIX: Animation covers FULL clip duration
                // Previously speedMultiplier (0.7-1.0) left the last 0-30% undefined,
                // causing CapCut to jump to default values at clip end
                const animDuration = duration;

                // Handle "breathe" animation (3 keyframes: start -> mid -> end)
                if (currentAnimType === 'breathe' && scaleValues.mid !== undefined) {
                    const midPoint = Math.round(duration * 0.5);
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypeScaleX",
                        keyframe_list: [
                            { curveType: 'ease_in_out', time_offset: 0, values: [scaleValues.start] },
                            { curveType: 'ease_in_out', time_offset: midPoint, values: [scaleValues.mid] },
                            { curveType: 'ease_in_out', time_offset: animDuration, values: [scaleValues.end] }
                        ]
                    });
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypeScaleY",
                        keyframe_list: [
                            { curveType: 'ease_in_out', time_offset: 0, values: [scaleValues.start] },
                            { curveType: 'ease_in_out', time_offset: midPoint, values: [scaleValues.mid] },
                            { curveType: 'ease_in_out', time_offset: animDuration, values: [scaleValues.end] }
                        ]
                    });
                } else {
                    // Standard 2-keyframe scale animation
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypeScaleX",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [scaleValues.start] },
                            { curveType: curveType, time_offset: animDuration, values: [scaleValues.end] }
                        ]
                    });

                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypeScaleY",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [scaleValues.start] },
                            { curveType: curveType, time_offset: animDuration, values: [scaleValues.end] }
                        ]
                    });
                }

                // Pan/position animations for ken-burns, drift, and push types
                if (currentAnimType === 'ken-burns' || currentAnimType === 'drift' || currentAnimType === 'push') {
                    const panValues = getRandomPanValues(animationIntensity);

                    if (panValues.x[0] !== panValues.x[1]) {
                        segment.common_keyframes.push({
                            id: generateUUID(),
                            property_type: "KFTypePositionX",
                            keyframe_list: [
                                { curveType: curveType, time_offset: 0, values: [panValues.x[0]] },
                                { curveType: curveType, time_offset: animDuration, values: [panValues.x[1]] }
                            ]
                        });
                    }

                    if (panValues.y[0] !== panValues.y[1]) {
                        segment.common_keyframes.push({
                            id: generateUUID(),
                            property_type: "KFTypePositionY",
                            keyframe_list: [
                                { curveType: curveType, time_offset: 0, values: [panValues.y[0]] },
                                { curveType: curveType, time_offset: animDuration, values: [panValues.y[1]] }
                            ]
                        });
                    }
                }

                // PAN-ONLY (no zoom, 8 directions, fast entry + slow drift,
                // uniform speed across clips, deterministic per-clip cycling).
                //
                // Three quality fixes vs the previous version:
                //
                //  1. **Per-clip direction cycling** (was: random).
                //     getRandomPanValues was returning a random direction
                //     each call. With the random distribution, consecutive
                //     clips occasionally picked the same direction —
                //     making it FEEL like the previous clip was
                //     "continuing" into the next. Now we cycle 0..7
                //     deterministically by clip index i, so every
                //     consecutive clip has a DIFFERENT direction. The cut
                //     between clips is instantly visible.
                //
                //  2. **Uniform travel speed** (was: same travel distance
                //     regardless of clip duration). With a fixed travel
                //     of ±panAmount, a 6-second clip would crawl while a
                //     1.5-second clip would zip — inconsistent feel.
                //     We now define travel = speed_per_sec × duration,
                //     clamped to ±0.10 (safe bounds for 80%-scale image).
                //     Every clip drifts at the SAME on-screen rate; long
                //     clips just travel further within the safe area.
                //
                //  3. **80% scale instead of 105%** (set in
                //     getScaleValuesForType). Smaller image, big visible
                //     frame around it → the slide motion is obvious. The
                //     105% setting made the image look almost full-frame
                //     and the motion got swallowed by viewer's eye not
                //     having a reference point.
                if (currentAnimType === 'pan-only') {
                    // Position units per second of clip time. Calibrated
                    // so that a "moderate" 3-second clip uses ~80% of the
                    // ±0.10 safe area (travel 0.18). Other intensities
                    // scale this rate up or down proportionally.
                    const speedPerSec =
                        animationIntensity === 'subtle'   ? 0.040 :
                        animationIntensity === 'strong'   ? 0.080 :
                        animationIntensity === 'dramatic' ? 0.100 :
                                                            0.060;
                    // Safe travel half-range. The 80% scaled image's
                    // center can sit anywhere in [-0.10, +0.10] from
                    // canvas center without the image edge exiting the
                    // canvas edge. Half-range = 0.10 means total travel
                    // up to 0.20.
                    const SAFE_HALF = 0.10;
                    const durationSec = animDuration / 1_000_000;
                    const requestedTravel = speedPerSec * durationSec;
                    const travel = Math.min(requestedTravel, SAFE_HALF * 2);
                    const half = travel / 2;
                    const diag = half * 0.7; // diagonal component (×1/√2)

                    // Deterministic cycle — i is the clip index. Every
                    // consecutive clip uses the next pattern, so direction
                    // variety is guaranteed across the whole timeline.
                    const patterns = [
                        { x: [0,        0       ], y: [-half,  +half ] }, // 0: Top    → Bottom
                        { x: [-half,   +half    ], y: [0,       0    ] }, // 1: Left   → Right
                        { x: [0,        0       ], y: [+half, -half  ] }, // 2: Bottom → Top
                        { x: [+half,   -half    ], y: [0,       0    ] }, // 3: Right  → Left
                        { x: [-diag,   +diag    ], y: [-diag,  +diag ] }, // 4: TL → BR
                        { x: [+diag,   -diag    ], y: [-diag,  +diag ] }, // 5: TR → BL
                        { x: [-diag,   +diag    ], y: [+diag,  -diag ] }, // 6: BL → TR
                        { x: [+diag,   -diag    ], y: [+diag,  -diag ] }, // 7: BR → TL
                    ];
                    const panValues = patterns[i % patterns.length];

                    // Entry duration: ~200ms fast snap, clamped so very
                    // short clips don't spend more than 20% of their time
                    // in entry.
                    const entryDuration = Math.min(200_000, Math.floor(animDuration * 0.2));
                    // Entry covers 15% of the travel — the remaining 85%
                    // drifts linearly for the rest of the clip.
                    const entryProgress = 0.15;

                    if (panValues.x[0] !== panValues.x[1]) {
                        const xMid = panValues.x[0] + (panValues.x[1] - panValues.x[0]) * entryProgress;
                        segment.common_keyframes.push({
                            id: generateUUID(),
                            property_type: "KFTypePositionX",
                            keyframe_list: [
                                { curveType: 'ease_out', time_offset: 0,             values: [panValues.x[0]] },
                                { curveType: 'linear',   time_offset: entryDuration, values: [xMid          ] },
                                { curveType: 'linear',   time_offset: animDuration,  values: [panValues.x[1]] }
                            ]
                        });
                    }

                    if (panValues.y[0] !== panValues.y[1]) {
                        const yMid = panValues.y[0] + (panValues.y[1] - panValues.y[0]) * entryProgress;
                        segment.common_keyframes.push({
                            id: generateUUID(),
                            property_type: "KFTypePositionY",
                            keyframe_list: [
                                { curveType: 'ease_out', time_offset: 0,             values: [panValues.y[0]] },
                                { curveType: 'linear',   time_offset: entryDuration, values: [yMid          ] },
                                { curveType: 'linear',   time_offset: animDuration,  values: [panValues.y[1]] }
                            ]
                        });
                    }
                }

                // SLIDE-IN + OUT (VERTICAL ONLY) — image drifts in
                // from above or below, holds at centre, then drifts
                // out the opposite way. Two-pattern cycle (T→B, B→T)
                // alternating per clip so consecutive clips always
                // visually distinct.
                //
                // Three behaviour changes vs the previous slide-in-out:
                //
                //  1. **Vertical-only patterns** (user: "charo trf se
                //     na aye sirf upar se niche aur niche se upar").
                //     Cut the horizontal + diagonal combos. Only 2
                //     patterns cycled per i % 2.
                //
                //  2. **0.80 scale** (was 1.0). User requested smaller
                //     image so the slide motion has a visible frame
                //     reference around it. Off-canvas distance is
                //     adjusted to 0.95 to suit the smaller image
                //     (image bottom edge at 5% past canvas edge —
                //     fully off-canvas with a small visual margin).
                //
                //  3. **Smoother curves + longer durations**. User
                //     said the previous version "fas rhe hai smooth
                //     nhi hai" — felt stuck / abrupt. Two fixes:
                //       a) curveType: ease_in_out on both entry and
                //          exit (was ease_out + ease_in). Gives a
                //          gentle drift-in / drift-out feel instead
                //          of a sharp snap-stop.
                //       b) in/out durations ~2-3x longer:
                //            subtle    500ms (was 200)
                //            moderate  700ms (was 300)   ← default
                //            strong    900ms (was 400)
                //            dramatic 1200ms (was 500)
                //          More wall-clock motion = perceived as
                //          smoother.
                if (currentAnimType === 'slide-in-out') {
                    // Off-canvas Y position for 0.80-scale image.
                    //   Image extends ±0.40 around its centre on Y.
                    //   Canvas Y range: -0.50 .. +0.50.
                    //   For image fully above canvas: centre_y ≤ -0.90.
                    //   We use 0.95 to leave a small fly-off margin so
                    //   the image is clearly "fully gone" at the start
                    //   and end keyframes.
                    const SLIDE_Y = 0.95;

                    // Longer in/out durations. Hold gets the remainder
                    // and is clamped to at least 20% of the clip even
                    // on very short clips (so the user can still see
                    // the image at centre).
                    const inOutMsByIntensity =
                        animationIntensity === 'subtle'   ?   500_000 :
                        animationIntensity === 'strong'   ?   900_000 :
                        animationIntensity === 'dramatic' ? 1_200_000 :
                                                              700_000;
                    const maxInOut = Math.floor(animDuration * 0.40);
                    const inDuration = Math.min(inOutMsByIntensity, maxInOut);
                    const outDuration = inDuration;
                    const holdStart = inDuration;
                    const holdEnd = animDuration - outDuration;

                    // Two vertical patterns only. Cycle by i so
                    // consecutive clips alternate direction.
                    const patterns = [
                        // 0: Top → Bottom
                        { startY: -SLIDE_Y, endY:  SLIDE_Y },
                        // 1: Bottom → Top
                        { startY:  SLIDE_Y, endY: -SLIDE_Y },
                    ];
                    const pat = patterns[i % patterns.length];

                    // Y-axis keyframes only — image stays horizontally
                    // centred throughout the entire animation. Curve
                    // 'ease_in_out' on the motion segments gives the
                    // gentle drift-in / drift-out feel; 'linear' on the
                    // hold keeps the centre period dead-flat (no
                    // micro-motion that would feel jittery).
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypePositionY",
                        keyframe_list: [
                            { curveType: 'ease_in_out', time_offset: 0,            values: [pat.startY] },
                            { curveType: 'linear',      time_offset: holdStart,    values: [0]          },
                            { curveType: 'linear',      time_offset: holdEnd,      values: [0]          },
                            { curveType: 'ease_in_out', time_offset: animDuration, values: [pat.endY]   }
                        ]
                    });
                    // No KFTypePositionX — image stays horizontally centred.
                }

                // ANIME scroll variants — at scale 1.5 the image overshoots
                // the canvas vertically by ~25% on each side. We pan from
                // -0.20 to +0.20 (or vice versa) so the image stays in
                // view the entire time and never reveals black bars.
                if (currentAnimType === 'anime-scroll-down') {
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypePositionY",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [-0.20] },
                            { curveType: curveType, time_offset: animDuration, values: [0.20] }
                        ]
                    });
                } else if (currentAnimType === 'anime-scroll-up') {
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypePositionY",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [0.20] },
                            { curveType: curveType, time_offset: animDuration, values: [-0.20] }
                        ]
                    });
                }

                // Rotation (reduced range for subtlety, always returns to 0)
                const addRotation = Math.random() * 100 < rotationChance;
                if (addRotation) {
                    const rotationAmount = randomInRange(-1.5, 1.5);
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypeRotation",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [0] },
                            { curveType: curveType, time_offset: animDuration, values: [rotationAmount] }
                        ]
                    });
                    rotationCount++;
                }

                animationCount++;
            }
        }

        // Update progress bar
        updateProgressBar(i, processCount);

        if (i < processCount) {
            setTimeout(processBatch, 10);
        } else {
            if (trimmedCount > 0) log('Trimmed ' + trimmedCount + ' video clips to their SRT slots', 'success');
            if (slowedCount > 0) log(slowedCount + ' clips were shorter than their SRT slot — slowed down to fill (no gaps)', 'warning');
            if (speedFittedCount > 0) log('Speed to Fit: ' + speedFittedCount + ' clips speed-adjusted to their SRT slots (full clip kept, no cropping)', 'success');
            finishProcessing(animationCount, staticCount, rotationCount, animationOnly);
        }
    }

    processBatch();
}

// ============================================
// STOCK LAYER SYNC
// ============================================

function populateStockLayerTracks() {
    const select = document.getElementById('stockLayerTrackSelect');
    if (!select) return;

    const data = processedData || projectData;
    if (!data || !data.tracks) {
        select.innerHTML = '<option value="">Load a project first</option>';
        return;
    }

    select.innerHTML = '<option value="">Select a track...</option>';

    data.tracks.forEach((track, index) => {
        // Show all tracks except the first video track (that's the main one)
        const segCount = track.segments ? track.segments.length : 0;
        if (segCount === 0) return; // skip empty tracks

        const trackType = track.type || 'unknown';
        const label = 'Track ' + (index + 1) + ' - ' + trackType + ' (' + segCount + ' clips)';

        const opt = document.createElement('option');
        opt.value = index;
        opt.textContent = label;
        select.appendChild(opt);
    });

    // Listen for track selection to show clip count
    select.onchange = function() {
        const infoDiv = document.getElementById('stockLayerInfo');
        const countEl = document.getElementById('stockLayerClipCount');
        if (this.value && data.tracks[parseInt(this.value)]) {
            const track = data.tracks[parseInt(this.value)];
            const count = track.segments ? track.segments.length : 0;
            if (infoDiv) infoDiv.style.display = 'flex';
            if (countEl) countEl.textContent = count + ' clips on this track';
            updateStockLayerStatus();
        } else {
            if (infoDiv) infoDiv.style.display = 'none';
        }
    };

    log('Stock Layer: Found ' + (select.options.length - 1) + ' available tracks', 'info');
}

function parseStockLayerSRT() {
    const textarea = document.getElementById('stockLayerSRT');
    if (!textarea) return [];

    const content = textarea.value.trim();
    if (!content) return [];

    const entries = [];
    const lines = content.split(/\r?\n/);
    let currentEntry = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (/^\d+$/.test(line)) {
            if (currentEntry) entries.push(currentEntry);
            currentEntry = { index: parseInt(line), start: 0, end: 0 };
        } else if (line.includes('-->') && currentEntry) {
            const times = line.split('-->').map(t => t.trim());
            currentEntry.start = srtTimeToMicroseconds(times[0]);
            currentEntry.end = srtTimeToMicroseconds(times[1]);
        }
    }
    if (currentEntry) entries.push(currentEntry);

    return entries;
}

function updateStockLayerStatus() {
    const statusDiv = document.getElementById('stockLayerStatus');
    if (!statusDiv) return;

    const trackIndex = document.getElementById('stockLayerTrackSelect')?.value;
    const srtEntries = parseStockLayerSRT();
    const data = processedData || projectData;

    if (!trackIndex || !data) {
        statusDiv.innerHTML = '';
        return;
    }

    const track = data.tracks[parseInt(trackIndex)];
    const clipCount = track ? (track.segments?.length || 0) : 0;
    const srtCount = srtEntries.length;

    if (srtCount === 0) {
        statusDiv.innerHTML = '<small style="color:var(--text-tertiary);">Paste SRT timing above</small>';
        return;
    }

    const match = clipCount === srtCount;
    const icon = match ? '&#10003;' : '&#9888;';
    const color = match ? 'var(--success)' : 'var(--warning, #f59e0b)';
    const text = match
        ? 'Perfect match: ' + clipCount + ' clips = ' + srtCount + ' SRT entries'
        : 'Mismatch: ' + clipCount + ' clips vs ' + srtCount + ' SRT entries (will process ' + Math.min(clipCount, srtCount) + ')';

    statusDiv.innerHTML = '<small style="color:' + color + ';">' + icon + ' ' + text + '</small>';
}

function processStockLayer() {
    const toggle = document.getElementById('stockLayerToggle');
    if (!toggle || !toggle.checked) return 0;

    const trackIndex = document.getElementById('stockLayerTrackSelect')?.value;
    if (trackIndex === '' || trackIndex === null || trackIndex === undefined) return 0;

    const stockSrtData = parseStockLayerSRT();
    if (stockSrtData.length === 0) return 0;

    const track = processedData.tracks[parseInt(trackIndex)];
    if (!track || !track.segments || track.segments.length === 0) {
        log('Stock Layer: Selected track has no clips', 'warning');
        return 0;
    }

    const animationType = document.getElementById('stockLayerAnimType')?.value || 'none';
    const animationIntensity = document.getElementById('stockLayerIntensity')?.value || 'moderate';

    const processCount = Math.min(track.segments.length, stockSrtData.length);
    log('Stock Layer: Syncing ' + processCount + ' clips on Track ' + (parseInt(trackIndex) + 1) + '...', 'info');

    let animCount = 0;
    let stockTrimmed = 0;
    let stockSlowed = 0;
    const timingCtx = buildTimingContext(processedData);

    for (let i = 0; i < processCount; i++) {
        const segment = track.segments[i];
        const srtEntry = stockSrtData[i];
        const duration = srtEntry.end - srtEntry.start;

        if (duration <= 0) {
            log('Stock Layer: Skipped clip ' + (i + 1) + ' - invalid duration', 'warning');
            continue;
        }

        // Same source-trimming rules as the main track — stock footage is
        // usually real video, so the source window must stay inside the media.
        const timingMode = applyClipTiming(timingCtx, segment, srtEntry.start, duration);
        if (timingMode === 'trimmed') stockTrimmed++;
        else if (timingMode === 'slowed') stockSlowed++;

        // Apply animation if not 'none'
        if (animationType !== 'none') {
            segment.common_keyframes = [];

            let currentAnimType = animationType;
            if (animationType === 'mixed-ultra') {
                const types = ['ken-burns', 'slow-zoom-in', 'slow-zoom-out', 'drift', 'breathe'];
                currentAnimType = types[Math.floor(Math.random() * types.length)];
            } else if (animationType === 'anime') {
                // ANIME preset — cycle through 4 sub-types so scroll
                // directions alternate (down → up → down → up).
                const animeCycle = [
                    'anime-zoom-in',
                    'anime-scroll-down',
                    'anime-zoom-out',
                    'anime-scroll-up'
                ];
                currentAnimType = animeCycle[i % animeCycle.length];
            }

            const curveType = getRandomEasingCurve();
            const scaleValues = getScaleValuesForType(currentAnimType, animationIntensity, duration);
            const animDuration = duration;

            if (currentAnimType === 'breathe' && scaleValues.mid !== undefined) {
                const midPoint = Math.round(duration * 0.5);
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypeScaleX",
                    keyframe_list: [
                        { curveType: 'ease_in_out', time_offset: 0, values: [scaleValues.start] },
                        { curveType: 'ease_in_out', time_offset: midPoint, values: [scaleValues.mid] },
                        { curveType: 'ease_in_out', time_offset: animDuration, values: [scaleValues.end] }
                    ]
                });
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypeScaleY",
                    keyframe_list: [
                        { curveType: 'ease_in_out', time_offset: 0, values: [scaleValues.start] },
                        { curveType: 'ease_in_out', time_offset: midPoint, values: [scaleValues.mid] },
                        { curveType: 'ease_in_out', time_offset: animDuration, values: [scaleValues.end] }
                    ]
                });
            } else {
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypeScaleX",
                    keyframe_list: [
                        { curveType: curveType, time_offset: 0, values: [scaleValues.start] },
                        { curveType: curveType, time_offset: animDuration, values: [scaleValues.end] }
                    ]
                });
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypeScaleY",
                    keyframe_list: [
                        { curveType: curveType, time_offset: 0, values: [scaleValues.start] },
                        { curveType: curveType, time_offset: animDuration, values: [scaleValues.end] }
                    ]
                });
            }

            // Add pan for ken-burns and drift
            if (currentAnimType === 'ken-burns' || currentAnimType === 'drift') {
                const panValues = getRandomPanValues(animationIntensity);
                if (panValues.x[0] !== panValues.x[1]) {
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypePositionX",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [panValues.x[0]] },
                            { curveType: curveType, time_offset: animDuration, values: [panValues.x[1]] }
                        ]
                    });
                }
                if (panValues.y[0] !== panValues.y[1]) {
                    segment.common_keyframes.push({
                        id: generateUUID(),
                        property_type: "KFTypePositionY",
                        keyframe_list: [
                            { curveType: curveType, time_offset: 0, values: [panValues.y[0]] },
                            { curveType: curveType, time_offset: animDuration, values: [panValues.y[1]] }
                        ]
                    });
                }
            }

            // ANIME scroll variants — pan Y from -0.20 to +0.20 (or
            // reverse) at scale 1.5 so the image scrolls vertically
            // while staying fully on-screen.
            if (currentAnimType === 'anime-scroll-down') {
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypePositionY",
                    keyframe_list: [
                        { curveType: curveType, time_offset: 0, values: [-0.20] },
                        { curveType: curveType, time_offset: animDuration, values: [0.20] }
                    ]
                });
            } else if (currentAnimType === 'anime-scroll-up') {
                segment.common_keyframes.push({
                    id: generateUUID(),
                    property_type: "KFTypePositionY",
                    keyframe_list: [
                        { curveType: curveType, time_offset: 0, values: [0.20] },
                        { curveType: curveType, time_offset: animDuration, values: [-0.20] }
                    ]
                });
            }

            animCount++;
        } else {
            segment.common_keyframes = [];
        }

        log('Stock clip ' + (i + 1) + ': ' + (srtEntry.start / 1000000).toFixed(2) + 's - ' + (srtEntry.end / 1000000).toFixed(2) + 's' + (animationType !== 'none' ? ' + animation' : ''), 'info');
    }

    log('Stock Layer: Synced ' + processCount + ' clips' + (animCount > 0 ? ' (' + animCount + ' animated)' : ''), 'success');
    if (stockTrimmed > 0) log('Stock Layer: Trimmed ' + stockTrimmed + ' video clips to their SRT slots', 'info');
    if (stockSlowed > 0) log('Stock Layer: ' + stockSlowed + ' clips were shorter than their slot — slowed to fill', 'warning');
    return processCount;
}

// ============================================
// SRT EXPORT FROM TEXT LAYERS
// ============================================

function openExportSrtModal() {
    if (!projectData || !projectData.tracks) {
        showNotification('Please load a project first', 'warning');
        return;
    }

    const modal = document.getElementById('exportSrtModal');
    if (!modal) return;

    // Populate text track dropdown
    const select = document.getElementById('exportSrtTrackSelect');
    if (select) {
        select.innerHTML = '<option value="">Select a text track...</option>';

        const textTracks = projectData.tracks
            .map((t, idx) => ({ track: t, index: idx }))
            .filter(({ track }) => track.type === 'text' && track.segments && track.segments.length > 0);

        if (textTracks.length === 0) {
            select.innerHTML = '<option value="">No text tracks found in this project</option>';
            showNotification('No text layers found in this project', 'warning');
        } else {
            textTracks.forEach(({ track, index }) => {
                const opt = document.createElement('option');
                opt.value = index;
                opt.textContent = 'Track ' + (index + 1) + ' - ' + track.segments.length + ' text segments';
                select.appendChild(opt);
            });
        }
    }

    // Clear preview
    const preview = document.getElementById('exportSrtPreview');
    if (preview) preview.value = '';
    const info = document.getElementById('exportSrtTrackInfo');
    if (info) info.textContent = '';

    modal.style.display = 'flex';
    modal.style.animation = 'fadeIn 0.2s ease-out';
}

function closeExportSrtModal() {
    const modal = document.getElementById('exportSrtModal');
    if (modal) modal.style.display = 'none';
}

function microsecondsToSrtTime(us) {
    let totalMs = Math.round(us / 1000);
    const ms = totalMs % 1000;
    let totalSec = Math.floor(totalMs / 1000);
    const s = totalSec % 60;
    totalSec = Math.floor(totalSec / 60);
    const m = totalSec % 60;
    const h = Math.floor(totalSec / 60);
    const pad = (n, w) => String(n).padStart(w, '0');
    return pad(h, 2) + ':' + pad(m, 2) + ':' + pad(s, 2) + ',' + pad(ms, 3);
}

function generateSrtFromTextTrack(trackIndex) {
    if (!projectData || !projectData.tracks) return '';

    const track = projectData.tracks[parseInt(trackIndex)];
    if (!track || !track.segments) return '';

    // Sort segments by start time
    const segments = track.segments.slice().sort((a, b) => {
        const aStart = a.target_timerange?.start || 0;
        const bStart = b.target_timerange?.start || 0;
        return aStart - bStart;
    });

    let srt = '';
    let counter = 1;

    for (const seg of segments) {
        const start = seg.target_timerange?.start || 0;
        const duration = seg.target_timerange?.duration || 0;
        const end = start + duration;

        // Find text content from materials
        const material = projectData.materials?.texts?.find(t => t.id === seg.material_id);
        if (!material) continue;

        // Extract clean text content (CapCut sometimes stores as JSON or with styling tags)
        let content = material.content || '';

        // Try to parse JSON-formatted text content
        try {
            const parsed = JSON.parse(content);
            if (parsed && typeof parsed === 'object') {
                content = parsed.text || parsed.content || content;
            }
        } catch (e) {
            // Not JSON, use as-is
        }

        // Strip HTML/style tags if present
        content = content.replace(/<[^>]+>/g, '').trim();

        if (!content) continue;

        srt += counter + '\n';
        srt += microsecondsToSrtTime(start) + ' --> ' + microsecondsToSrtTime(end) + '\n';
        srt += content + '\n\n';
        counter++;
    }

    return srt.trim();
}

function previewExportSrt() {
    const trackIndex = document.getElementById('exportSrtTrackSelect')?.value;
    const preview = document.getElementById('exportSrtPreview');
    const info = document.getElementById('exportSrtTrackInfo');

    if (!preview) return;

    if (!trackIndex) {
        preview.value = '';
        if (info) info.textContent = '';
        return;
    }

    const srt = generateSrtFromTextTrack(trackIndex);
    preview.value = srt || '(No valid text content found in this track)';

    if (info && srt) {
        const lines = srt.split('\n\n').filter(b => b.trim()).length;
        info.textContent = lines + ' SRT entries generated';
    }
}

function copyExportSrtToClipboard() {
    const preview = document.getElementById('exportSrtPreview');
    if (!preview || !preview.value) {
        showNotification('No SRT to copy. Select a track first.', 'warning');
        return;
    }

    navigator.clipboard.writeText(preview.value).then(() => {
        showNotification('SRT copied to clipboard!', 'success');
        log('SRT copied to clipboard', 'success');
    }).catch(err => {
        // Fallback for older browsers
        preview.select();
        document.execCommand('copy');
        showNotification('SRT copied to clipboard!', 'success');
    });
}

function downloadExportSrt() {
    const preview = document.getElementById('exportSrtPreview');
    if (!preview || !preview.value) {
        showNotification('No SRT to download. Select a track first.', 'warning');
        return;
    }

    const srt = preview.value;
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    // Generate filename from project name
    const projName = currentFilePath ? currentFilePath.split('/').pop().split('\\').pop().replace(/\.[^.]+$/, '') : 'subtitles';
    const trackIndex = document.getElementById('exportSrtTrackSelect')?.value;
    const filename = projName + '_track' + (parseInt(trackIndex) + 1) + '.srt';

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showNotification('Downloaded: ' + filename, 'success');
    log('SRT exported: ' + filename, 'success');
}

// ============================================
// BG LAYER RANDOMIZER
// ============================================

function populateBGTracks() {
    const select = document.getElementById('bgSourceTrackSelect');
    if (!select) return;

    const data = processedData || projectData;
    if (!data || !data.tracks) {
        select.innerHTML = '<option value="">Load a project first</option>';
        return;
    }

    select.innerHTML = '<option value="">Select BG source track...</option>';

    data.tracks.forEach((track, index) => {
        const segCount = track.segments ? track.segments.length : 0;
        if (segCount === 0) return;

        const trackType = track.type || 'unknown';
        const label = 'Track ' + (index + 1) + ' - ' + trackType + ' (' + segCount + ' clips)';

        const opt = document.createElement('option');
        opt.value = index;
        opt.textContent = label;
        select.appendChild(opt);
    });

    // Show source clip count on selection
    select.onchange = function() {
        const infoDiv = document.getElementById('bgSourceInfo');
        const countEl = document.getElementById('bgSourceClipCount');
        if (this.value && data.tracks[parseInt(this.value)]) {
            const track = data.tracks[parseInt(this.value)];
            const count = track.segments ? track.segments.length : 0;
            if (infoDiv) infoDiv.style.display = 'flex';
            if (countEl) countEl.textContent = count + ' source BG clips (will randomly pick from these)';
            updateBGPreview();
        } else {
            if (infoDiv) infoDiv.style.display = 'none';
        }
    };

    log('BG Randomizer: Found ' + (select.options.length - 1) + ' available tracks', 'info');
}

function onBGSRTSourceChange() {
    const source = document.getElementById('bgSRTSource')?.value;
    const customSection = document.getElementById('bgCustomSRTSection');
    if (customSection) {
        customSection.style.display = source === 'custom' ? 'block' : 'none';
        if (source === 'custom') customSection.style.animation = 'slideDown 0.3s ease-out';
    }
    updateBGPreview();
}

function getBGTargetSRT() {
    const source = document.getElementById('bgSRTSource')?.value || 'stockLayer';

    if (source === 'stockLayer') {
        // Use stock layer SRT
        return parseStockLayerSRT();
    } else if (source === 'mainSRT') {
        // Use main SRT data
        return srtData.slice();
    } else if (source === 'custom') {
        // Parse custom SRT textarea
        const textarea = document.getElementById('bgCustomSRT');
        if (!textarea || !textarea.value.trim()) return [];
        const entries = [];
        const lines = textarea.value.trim().split(/\r?\n/);
        let currentEntry = null;
        for (const line of lines) {
            const trimmed = line.trim();
            if (/^\d+$/.test(trimmed)) {
                if (currentEntry) entries.push(currentEntry);
                currentEntry = { index: parseInt(trimmed), start: 0, end: 0 };
            } else if (trimmed.includes('-->') && currentEntry) {
                const times = trimmed.split('-->').map(t => t.trim());
                currentEntry.start = srtTimeToMicroseconds(times[0]);
                currentEntry.end = srtTimeToMicroseconds(times[1]);
            }
        }
        if (currentEntry) entries.push(currentEntry);
        return entries;
    }
    return [];
}

function updateBGPreview() {
    const previewDiv = document.getElementById('bgPreview');
    if (!previewDiv) return;

    const trackIndex = document.getElementById('bgSourceTrackSelect')?.value;
    const targetSRT = getBGTargetSRT();
    const data = processedData || projectData;

    if (!trackIndex || !data || targetSRT.length === 0) {
        previewDiv.innerHTML = '';
        return;
    }

    const track = data.tracks[parseInt(trackIndex)];
    const sourceCount = track ? (track.segments?.length || 0) : 0;

    previewDiv.innerHTML = '<small style="color:var(--primary-400);">' +
        sourceCount + ' BG clips &rarr; randomly filling ' + targetSRT.length + ' timestamps' +
        ' (each gets 1 random BG)</small>';
}

function processBGRandomizer() {
    const toggle = document.getElementById('bgRandomizerToggle');
    if (!toggle || !toggle.checked) return 0;

    const sourceTrackIndex = document.getElementById('bgSourceTrackSelect')?.value;
    if (sourceTrackIndex === '' || sourceTrackIndex === null || sourceTrackIndex === undefined) return 0;

    const sourceTrack = processedData.tracks[parseInt(sourceTrackIndex)];
    if (!sourceTrack || !sourceTrack.segments || sourceTrack.segments.length === 0) {
        log('BG Randomizer: Source track has no clips', 'warning');
        return 0;
    }

    const targetSRT = getBGTargetSRT();
    if (targetSRT.length === 0) {
        log('BG Randomizer: No target SRT timestamps', 'warning');
        return 0;
    }

    const sourceClips = sourceTrack.segments.map(s => JSON.parse(JSON.stringify(s)));
    log('BG Randomizer: ' + sourceClips.length + ' source BGs -> ' + targetSRT.length + ' positions...', 'info');

    // Clear existing segments and replace with randomized clones
    sourceTrack.segments = [];

    for (let i = 0; i < targetSRT.length; i++) {
        const srtEntry = targetSRT[i];
        const duration = srtEntry.end - srtEntry.start;

        if (duration <= 0) {
            log('BG Randomizer: Skipped position ' + (i + 1) + ' - invalid duration', 'warning');
            continue;
        }

        // Randomly pick a source BG clip
        const randomSource = sourceClips[Math.floor(Math.random() * sourceClips.length)];
        const newSegment = JSON.parse(JSON.stringify(randomSource));

        // Give unique ID
        newSegment.id = generateUUID();

        // Set timing from SRT
        newSegment.target_timerange = {
            start: srtEntry.start,
            duration: duration
        };

        // Preserve source start for video trimming, adjust duration
        const existingSourceStart = newSegment.source_timerange?.start || 0;
        newSegment.source_timerange = {
            start: existingSourceStart,
            duration: duration
        };

        // Clear keyframes (BG clips usually don't need animation)
        newSegment.common_keyframes = [];

        sourceTrack.segments.push(newSegment);

        const bgName = 'BG' + ((sourceClips.indexOf(randomSource) % sourceClips.length) + 1);
        log('  Position ' + (i + 1) + ': ' + bgName + ' @ ' + (srtEntry.start / 1000000).toFixed(2) + 's - ' + (srtEntry.end / 1000000).toFixed(2) + 's', 'info');
    }

    log('BG Randomizer: Placed ' + sourceTrack.segments.length + ' BG clips from ' + sourceClips.length + ' sources', 'success');
    return sourceTrack.segments.length;
}

function finishProcessing(animationCount, staticCount, rotationCount, animationOnly = false) {
    // Transitions are an independent user-enabled feature. In no-SRT Cinematic
    // Motion mode, keep image animation isolated from timing/SFX/text/stock tools,
    // but DO still run Transition Automation when its own toggle is enabled.
    // processTransitions() checks transitionToggle itself and safely returns 0
    // when the feature is disabled.
    const transitionCount = processTransitions();
    const soundCount = animationOnly ? 0 : processSoundEffects();
    const refTextCount = animationOnly ? 0 : processRefText();
    const stockLayerCount = animationOnly ? 0 : processStockLayer();
    const bgRandomizerCount = animationOnly ? 0 : processBGRandomizer();

    hideProgressBar();
    log('Processing Complete!', 'success');

    const videoTrack = getMainVideoTrack(processedData);
    const clipCount = videoTrack ? videoTrack.segments.length : 0;

    const resultsPanel = document.getElementById('resultsPanel');
    if (resultsPanel) {
        resultsPanel.style.display = 'block';
        resultsPanel.classList.add('fade-in');
    }

    try {
        document.getElementById('resultClips').textContent = clipCount;
        document.getElementById('resultAnimations').textContent = animationCount;
        document.getElementById('resultTransitions').textContent = transitionCount;
        document.getElementById('resultSound').textContent = soundCount;
    } catch (err) {
        // Silently handle missing elements
    }

    log('Clips processed: ' + clipCount, 'success');
    log('Animations added: ' + animationCount, 'success');
    log('Static clips: ' + staticCount, 'info');
    log('Rotations added: ' + rotationCount, 'info');
    if (transitionCount > 0) log('Transitions applied: ' + transitionCount, 'success');
    if (soundCount > 0) log('Sound effects: ' + soundCount, 'success');
    if (refTextCount > 0) log('Reference texts: ' + refTextCount, 'success');
    if (stockLayerCount > 0) log('Stock layer clips synced: ' + stockLayerCount, 'success');
    if (bgRandomizerCount > 0) log('BG clips randomized: ' + bgRandomizerCount, 'success');

    const processBtn = document.getElementById('processBtn');
    const processBtnSubtitle = document.getElementById('processBtnSubtitle');
    if (processBtn) {
        processBtn.disabled = false;
        if (processBtnSubtitle) {
            processBtnSubtitle.textContent = 'Process again';
        }
    }

    showNotification(animationOnly ? 'Cinematic animations applied without changing the timeline!' : 'Project processing complete!', 'success');

    // Auto-save the synced result immediately so a single "Process" click writes it
    // to CapCut — there is no separate "Save" step to forget. Uses the data we just
    // processed; guarded against CapCut being open and verified after the write.
    log(animationOnly ? 'Auto-saving animation keyframes only...' : 'Auto-saving to CapCut...', 'info');
    saveProject(true);
}

async function saveProject(auto = false) {
    if (!processedData) {
        if (!auto) showNotification('No data to save! Process the project first.', 'warning');
        return;
    }

    // FIX: Always re-detect the ACTUAL file path from the project folder
    // This prevents saving to a stale/orphaned path after CapCut reorganizes files
    const projectPath = document.getElementById('projectSelect').value;
    if (!projectPath && !currentFilePath) {
        showNotification('No project selected!', 'warning');
        return;
    }

    let actualFilePath = currentFilePath;
    if (projectPath) {
        try {
            const freshDetect = await window.electronAPI.readProject(projectPath);
            if (!freshDetect.error && freshDetect.filePath) {
                if (actualFilePath && freshDetect.filePath !== actualFilePath) {
                    log('Path changed: ' + actualFilePath.split('/').pop().split('\\').pop() + ' -> ' + freshDetect.filePath.split('/').pop().split('\\').pop(), 'warning');
                    log('Using fresh detected path for save', 'info');
                }
                actualFilePath = freshDetect.filePath;
                currentFilePath = freshDetect.filePath; // Update cached path too
            }
        } catch (detectErr) {
            log('Path re-detection failed, using cached path: ' + detectErr.message, 'warning');
        }
    }

    if (!actualFilePath) {
        showNotification('Cannot determine project file path!', 'error');
        return;
    }

    // CRITICAL GUARD: If CapCut is still running, it will overwrite this save
    // on its next autosave/close — wiping the sync we just applied. This is the
    // #1 reason "images don't sync / nothing changes in CapCut". Block the save.
    try {
        const capcut = await window.electronAPI.checkCapCutRunning();
        if (capcut && capcut.running) {
            window.setBackgroundSaveStatus?.('Chưa lưu. Hãy đóng hoàn toàn CapCut rồi nhấn Lưu vào CapCut.', true);
            showNotification('CapCut is still OPEN! Close it completely before saving.', 'error');
            log('BLOCKED: CapCut is running. Close CapCut COMPLETELY (also check the system tray / hidden icons), then click Save again. Otherwise CapCut will erase the sync.', 'error');
            alert('⚠️ CapCut is still running!\n\nClose CapCut COMPLETELY first:\n  • Quit CapCut entirely (not just close the project)\n  • Check the system tray / hidden icons and quit it there too\n\nThen click Save again.\n\nIf you save while CapCut is open, CapCut will overwrite your synced timings and nothing will change in the project.');
            return;
        }
    } catch (e) {
        // Detection failed — don't hard-block; fall through to the warning below.
        log('Could not verify CapCut is closed: ' + e.message + ' (continuing with caution)', 'warning');
    }

    // Auto-save (called right after Process) skips this confirm — the CapCut-closed
    // guard above + automatic backup + post-write verification already protect the file.
    if (!auto && !confirm('This will overwrite your CapCut project file. A backup will be created automatically.\n\nIMPORTANT: Close CapCut before saving, otherwise CapCut may overwrite your changes.\n\nSaving to: ' + actualFilePath.split('/').pop().split('\\').pop() + '\n\nContinue?')) {
        window.setBackgroundSaveStatus?.('Đã hủy lưu. Nền mới chỉ được chuẩn bị trong app.');
        return;
    }

    const saveBtn = document.getElementById('saveBtn');
    const originalContent = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<svg class="icon animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"></path></svg><span>Saving...</span>';

    try {
        log('Saving to: ' + actualFilePath, 'info');

        // Normalize keyframe objects to CapCut's native schema before writing.
        // This keeps generated animation channels portable when clips are moved
        // between V1/V2/other video tracks inside CapCut.
        prepareCapCutKeyframes(processedData);

        const result = await window.electronAPI.writeProject({
            filePath: actualFilePath,
            data: processedData,
            randomFrameAssets: window.getPendingRandomFrameAssets ? window.getPendingRandomFrameAssets(processedData) : [],
            backgroundAssets: window.getPendingBackgroundAssets ? window.getPendingBackgroundAssets(processedData) : []
        });

        if (result.error) {
            window.setBackgroundSaveStatus?.('Lưu thất bại: ' + result.error, true);
            showNotification('Save FAILED: ' + result.error, 'error');
            log('Save FAILED: ' + result.error, 'error');
            saveBtn.disabled = false;
            saveBtn.innerHTML = originalContent;
            return;
        }

        // Check for write warnings (size mismatch = file may be locked)
        if (result.warning) {
            window.setBackgroundSaveStatus?.('Cần kiểm tra tệp đã lưu: ' + result.warning, true);
            showNotification('Save WARNING: ' + result.warning, 'warning');
            log('Save WARNING: ' + result.warning, 'warning');
            log('File may not have been saved correctly. Close CapCut and try again.', 'error');
            saveBtn.disabled = false;
            saveBtn.innerHTML = originalContent;
            return;
        }

        // Newer CapCut keeps the real timeline under Timelines/<id>/ and treats
        // the project-root file as a mirror. If we only wrote the mirror, CapCut
        // restores the stale copy on its next open and the sync silently vanishes.
        if (result.wroteTimelineCopy) {
            log('Wrote ' + result.copies + ' copies (project root + Timelines/ master)', 'success');
        } else {
            log('Wrote 1 copy (this project has no Timelines/ folder — root file is the master)', 'info');
        }
        if (result.timelineEnd) {
            log('Project duration updated to ' + (result.timelineEnd / 60000000).toFixed(1) + ' min', 'info');
        }

        // Update cached projectData to match what we saved
        projectData = JSON.parse(JSON.stringify(processedData));

        // Verify write by reading back and comparing clip count
        let verified = false;
        try {
            const verifyResult = await window.electronAPI.readProject(projectPath || actualFilePath);
            if (window.hasPreparedBackgrounds?.() &&
                (verifyResult.error || !verifyResult.data || !window.verifyPreparedBackgrounds(verifyResult.data))) {
                window.setBackgroundSaveStatus?.('File dự án chưa chứa đúng track nền. Đóng CapCut và thử lưu lại.', true);
                showNotification('Không xác minh được track nền đã lưu.', 'error');
                saveBtn.disabled = false;
                saveBtn.innerHTML = originalContent;
                return;
            }
            if (!verifyResult.error && verifyResult.data) {
                const savedTracks = verifyResult.data.tracks || [];

                // Compare the SAME track index on both sides — the user may have
                // targeted a layer other than the first video track.
                const mainIdx = getMainVideoTrackIndex(processedData);
                const savedVideoTrack = mainIdx >= 0 ? savedTracks[mainIdx] : null;
                const savedClipCount = savedVideoTrack && savedVideoTrack.segments ? savedVideoTrack.segments.length : 0;

                const ourVideoTrack = mainIdx >= 0 ? (processedData.tracks || [])[mainIdx] : null;
                const ourClipCount = ourVideoTrack && ourVideoTrack.segments ? ourVideoTrack.segments.length : 0;

                if (savedClipCount === ourClipCount) {
                    // Clip count matches — now confirm the TIMING actually persisted.
                    // If the total duration on disk differs from what we wrote, CapCut
                    // (still open) overwrote our save with its in-memory copy. This is
                    // the #1 silent failure ("nothing synced"), so call it out clearly.
                    const sumDur = (track) => ((track && track.segments) ? track.segments : [])
                        .reduce((s, seg) => s + ((seg.target_timerange && seg.target_timerange.duration) || 0), 0);
                    const ourSum = sumDur(ourVideoTrack);
                    const savedSum = sumDur(savedVideoTrack);

                    if (Math.abs(ourSum - savedSum) > 1000) { // >1ms total drift = not our data
                        log('VERIFICATION FAILED: Clip timings on disk do NOT match what we saved. CapCut is almost certainly still open and overwrote the file.', 'error');
                        showNotification('CapCut overwrote the save! Close CapCut COMPLETELY, then Save again.', 'error');
                        alert('⚠️ Your synced timings did NOT stick.\n\nCapCut is still running and overwrote the file the instant we saved it.\n\nFIX:\n  1. Close CapCut COMPLETELY (also quit it from the system tray / hidden icons).\n  2. Click Save again.\n  3. Only THEN re-open CapCut to see the synced result.');
                        saveBtn.disabled = false;
                        saveBtn.innerHTML = originalContent;
                        return;
                    }

                    log('Save VERIFIED: ' + savedClipCount + ' clips + timings confirmed on disk', 'success');
                    verified = true;
                } else {
                    log('VERIFICATION FAILED: Expected ' + ourClipCount + ' clips but found ' + savedClipCount + ' on disk!', 'error');
                    showNotification('Save verification failed! File on disk does not match. Try Clear Cache & Reload.', 'error');
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = originalContent;
                    return;
                }
            }
        } catch (verifyErr) {
            log('Could not verify save: ' + verifyErr.message, 'warning');
        }

        if (window.hasPreparedBackgrounds?.() && !verified) {
            window.setBackgroundSaveStatus?.('Không đọc lại được file để xác minh track nền. Hãy thử lưu lại.', true);
            saveBtn.disabled = false;
            saveBtn.innerHTML = originalContent;
            return;
        }

        if (window.markRandomFramesSaved) window.markRandomFramesSaved();
        if (window.markBackgroundsSaved) window.markBackgroundsSaved();
        showNotification('Project saved successfully!' + (verified ? ' (Verified)' : ''), 'success');
        log('Project saved to: ' + actualFilePath, 'success');

        saveBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Saved ' + (verified ? '& Verified!' : 'Successfully!') + '</span>';

        setTimeout(() => {
            saveBtn.disabled = false;
            saveBtn.innerHTML = originalContent;
        }, 2000);
    } catch (e) {
        showNotification('Save ERROR: ' + e.message, 'error');
        window.setBackgroundSaveStatus?.('Lỗi lưu nền: ' + e.message, true);
        log('Save ERROR: ' + e.message, 'error');
        saveBtn.disabled = false;
        saveBtn.innerHTML = originalContent;
    }
}

// ============================================
// API KEY MANAGEMENT (Secure Storage)
// ============================================

let localApiKey = '';
let voicesCache = [];
const API_BASE = 'https://api.ai33.pro';

async function initApiKey() {
    try {
        const result = await window.electronAPI.getApiKey();
        if (result.key) {
            localApiKey = result.key;
            checkApiKey();
            loadAvailableVoices();
            loadFavorites();
            loadModels();
        } else {
            checkApiKey();
        }
    } catch (e) {
        checkApiKey();
    }
}

function promptApiKey() {
    const modal = document.getElementById('apiKeyModal');
    const input = document.getElementById('apiKeyInput');

    input.value = localApiKey || '';
    modal.style.display = 'flex';
}

function closeApiKeyModal() {
    document.getElementById('apiKeyModal').style.display = 'none';
}

async function saveApiKeyFromModal() {
    const input = document.getElementById('apiKeyInput');
    const key = input.value.trim();

    if (!key) {
        showNotification('Please enter a valid key.', 'warning');
        return;
    }

    const btn = document.querySelector('#apiKeyModal .btn-gradient');
    const originalText = btn.innerHTML;
    btn.innerHTML = 'Verifying...';
    btn.disabled = true;

    try {
        await callAI33API('/v2/voices?page_size=1', 'GET', null, false, key);

        localApiKey = key;
        // Store securely via main process
        await window.electronAPI.storeApiKey(key);
        checkApiKey();
        loadAvailableVoices();
        loadModels();
        closeApiKeyModal();
        showNotification('API Key Verified & Saved!', 'success');

    } catch (e) {
        showNotification('Invalid API Key. Please check and try again.', 'error');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

function checkApiKey() {
    const statusDiv = document.getElementById('apiKeyStatus');
    if (!statusDiv) return false;

    if (!localApiKey) {
        statusDiv.style.display = 'flex';
        return false;
    } else {
        statusDiv.style.display = 'none';
        return true;
    }
}

// ============================================
// FEATURE LOCKING SYSTEM (Secure - hashed via IPC)
// ============================================

const LOCKED_FEATURES = ['dubbing', 'stt', 'sfx', 'changer', 'isolate'];
let pendingFeatureUnlock = null;
let activeUnlockedFeature = null;

function trySwitchTab(feature) {
    if (activeUnlockedFeature === feature) {
        switchAiTab(feature);
        return;
    }

    if (LOCKED_FEATURES.includes(feature)) {
        pendingFeatureUnlock = feature;
        document.getElementById('passwordModal').style.display = 'flex';
        const input = document.getElementById('featurePassword');
        input.value = '';
        input.focus();
    } else {
        switchAiTab(feature);
    }
}

function closePasswordModal() {
    document.getElementById('passwordModal').style.display = 'none';
    pendingFeatureUnlock = null;
}

async function unlockFeature() {
    const password = document.getElementById('featurePassword').value;

    // Verify password via main process (hashed comparison)
    const isValid = await window.electronAPI.verifyPassword(password);

    if (isValid) {
        if (pendingFeatureUnlock) {
            activeUnlockedFeature = pendingFeatureUnlock;
            closePasswordModal();
            updateLockIcons();
            switchAiTab(pendingFeatureUnlock);
            showNotification('Access Granted: ' + pendingFeatureUnlock.toUpperCase(), 'success');
        }
    } else {
        showNotification('Incorrect Password!', 'error');
    }
}

function updateLockIcons() {
    LOCKED_FEATURES.forEach(feature => {
        const btn = document.getElementById('tab-' + feature);
        if (btn) {
            const lockBadge = btn.querySelector('.lock-badge');

            if (activeUnlockedFeature === feature) {
                btn.classList.remove('locked');
                if (lockBadge) {
                    lockBadge.style.display = 'none';
                }
            } else {
                btn.classList.add('locked');
                if (lockBadge) {
                    lockBadge.style.display = 'flex';
                }
            }
        }
    });
}

// ============================================
// API CALLS
// ============================================

async function callAI33API(endpoint, method = 'GET', body = null, isFormData = false, overrideKey = null, suppressLogs = false) {
    const keyToUse = overrideKey || localApiKey;

    if (!keyToUse) {
        if (!overrideKey) {
            showNotification('Please set your API Key first.', 'warning');
        }
        throw new Error('No API Key');
    }

    const headers = {
        'xi-api-key': keyToUse
    };

    if (!isFormData) {
        headers['Content-Type'] = 'application/json';
    }

    const options = {
        method,
        headers,
    };

    if (body) {
        options.body = body;
    }

    try {
        if (!suppressLogs) log('API Call: ' + method + ' ' + endpoint, 'info');
        const response = await fetch(API_BASE + endpoint, options);

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(response.status + ' ' + errText);
        }

        return await response.json();
    } catch (e) {
        if (!suppressLogs) log('API Fail: ' + e.message, 'error');
        throw e;
    }
}

async function pollTask(taskId, type) {
    // Clear any existing poll
    if (activePollInterval) {
        clearInterval(activePollInterval);
        activePollInterval = null;
    }

    const resultDiv = document.getElementById('aiResultContent');
    const resultsArea = document.getElementById('aiResultsArea');

    if (resultsArea) {
        resultsArea.style.display = 'block';
        resultsArea.style.animation = 'slideUp 0.4s ease-out';
    }

    // Build progress UI
    let progressBar = null;
    let progressText = null;
    let progressPercent = null;
    let elapsedText = null;
    const startTime = Date.now();

    if (resultDiv) {
        resultDiv.innerHTML = '';

        const progressContainer = document.createElement('div');
        progressContainer.className = 'ai-progress-container';
        progressContainer.id = 'aiProgressContainer';

        // Spinner + title row
        const headerRow = document.createElement('div');
        headerRow.className = 'ai-progress-header';
        headerRow.innerHTML = '<div class="spinner"></div>';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'ai-progress-title';
        titleSpan.textContent = 'Processing ' + type + '...';
        headerRow.appendChild(titleSpan);
        progressContainer.appendChild(headerRow);

        // Progress bar
        const barTrack = document.createElement('div');
        barTrack.className = 'ai-progress-track';
        progressBar = document.createElement('div');
        progressBar.className = 'ai-progress-fill';
        progressBar.style.width = '0%';
        barTrack.appendChild(progressBar);
        progressContainer.appendChild(barTrack);

        // Stats row: percentage + elapsed time
        const statsRow = document.createElement('div');
        statsRow.className = 'ai-progress-stats';

        progressPercent = document.createElement('span');
        progressPercent.className = 'ai-progress-percent';
        progressPercent.textContent = '0%';

        progressText = document.createElement('span');
        progressText.className = 'ai-progress-status';
        progressText.textContent = 'Waiting for server...';

        elapsedText = document.createElement('span');
        elapsedText.className = 'ai-progress-elapsed';
        elapsedText.textContent = '0s';

        statsRow.appendChild(progressPercent);
        statsRow.appendChild(progressText);
        statsRow.appendChild(elapsedText);
        progressContainer.appendChild(statsRow);

        // Task ID (small)
        const taskInfo = document.createElement('div');
        taskInfo.className = 'ai-progress-taskid';
        taskInfo.textContent = 'Task: ' + taskId;
        progressContainer.appendChild(taskInfo);

        resultDiv.appendChild(progressContainer);
    }

    const maxRetries = 150;
    let retries = 0;
    const primaryEndpoint = '/v1/task?task_id=' + taskId;
    const fallbackEndpoint = '/v1/task/' + taskId;
    let useFallback = false;

    activePollInterval = setInterval(async () => {
        try {
            const endpoint = useFallback ? fallbackEndpoint : primaryEndpoint;
            let data = null;

            try {
                const response = await fetch(API_BASE + endpoint, {
                    headers: { 'xi-api-key': localApiKey }
                });

                if (response.status === 404 || response.status === 400) {
                    useFallback = !useFallback;
                    retries++;
                    return;
                }

                if (!response.ok) {
                    throw new Error('HTTP ' + response.status);
                }

                data = await response.json();

            } catch (err) {
                // FIX: Log polling errors instead of silently swallowing
                log('Poll retry ' + (retries + 1) + '/' + maxRetries + ': ' + err.message, 'warning');
            }

            if (!data) {
                retries++;
                if (retries > maxRetries) {
                    clearInterval(activePollInterval);
                    activePollInterval = null;
                    if (resultDiv) {
                        resultDiv.innerHTML = '';
                        const errDiv = document.createElement('div');
                        errDiv.className = 'error-state';
                        errDiv.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
                        const errText = document.createElement('span');
                        errText.textContent = 'Timeout. Could not find task status.';
                        errDiv.appendChild(errText);
                        resultDiv.appendChild(errDiv);
                    }
                    log('Task timeout: ' + taskId, 'warning');
                }
                return;
            }

            // Update progress bar from API response
            const progress = data.progress || 0;
            const elapsed = Math.round((Date.now() - startTime) / 1000);
            const elapsedStr = elapsed >= 60 ? Math.floor(elapsed / 60) + 'm ' + (elapsed % 60) + 's' : elapsed + 's';

            if (progressBar) progressBar.style.width = progress + '%';
            if (progressPercent) progressPercent.textContent = progress + '%';
            if (elapsedText) elapsedText.textContent = elapsedStr;

            if (data.status === 'processing' || data.status === 'pending' || data.status === 'running') {
                const statusLabel = data.status === 'pending' ? 'Queued...' : 'Processing...';
                if (progressText) progressText.textContent = statusLabel;
            }

            if (data.status === 'done' || data.status === 'completed' || data.success === true) {
                // Fill progress to 100% before showing result
                if (progressBar) progressBar.style.width = '100%';
                if (progressPercent) progressPercent.textContent = '100%';
                if (progressText) progressText.textContent = 'Complete!';

                clearInterval(activePollInterval);
                activePollInterval = null;
                displayResult(data);
                log('Task ' + type + ' completed!', 'success');
                // Show credit cost if available
                if (data.credit_cost) {
                    log('Credits used: ' + data.credit_cost, 'info');
                }
                if (data.ec_remain_credits !== undefined) {
                    log('Credits remaining: ' + data.ec_remain_credits, 'info');
                }
            } else if (data.status === 'failed' || data.status === 'error') {
                clearInterval(activePollInterval);
                activePollInterval = null;

                // Build detailed error message
                const errorMsg = data.error_message || data.error || 'Unknown error';
                const errorType = data.type ? ' (' + data.type + ')' : '';

                if (resultDiv) {
                    resultDiv.innerHTML = '';
                    const errDiv = document.createElement('div');
                    errDiv.className = 'error-state';
                    errDiv.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';

                    const errTitle = document.createElement('span');
                    errTitle.style.fontWeight = '600';
                    errTitle.textContent = 'Task Failed' + errorType;
                    errDiv.appendChild(errTitle);

                    const errDetail = document.createElement('small');
                    errDetail.style.display = 'block';
                    errDetail.style.marginTop = '0.25rem';
                    errDetail.style.opacity = '0.8';
                    errDetail.textContent = errorMsg;
                    errDiv.appendChild(errDetail);

                    resultDiv.appendChild(errDiv);
                }
                log('Task failed' + errorType + ': ' + errorMsg, 'error');
                showNotification('Task Failed: ' + errorMsg, 'error');
            }

        } catch (e) {
            clearInterval(activePollInterval);
            activePollInterval = null;
            if (resultDiv) {
                resultDiv.innerHTML = '';
                const errDiv = document.createElement('div');
                errDiv.className = 'error-state';
                errDiv.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
                const errText = document.createElement('span');
                errText.textContent = 'App Error: ' + e.message;
                errDiv.appendChild(errText);
                resultDiv.appendChild(errDiv);
            }
        }
    }, 2000);
}

function displayResult(data) {
    const container = document.getElementById('aiResultContent');
    if (!container) return;

    container.innerHTML = '';

    const url = data.metadata?.audio_url || data.metadata?.output_uri;

    if (url) {
        const audioDiv = document.createElement('div');
        audioDiv.className = 'result-audio';
        const label = document.createElement('label');
        label.textContent = 'Audio Output:';
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = url;
        audioDiv.appendChild(label);
        audioDiv.appendChild(audio);
        container.appendChild(audioDiv);

        const dlBtn = document.createElement('button');
        dlBtn.className = 'btn-gradient btn-sm';
        dlBtn.innerHTML = '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
        const dlSpan = document.createElement('span');
        dlSpan.textContent = ' Save Audio';
        dlBtn.appendChild(dlSpan);
        dlBtn.addEventListener('click', () => downloadFile(url));
        container.appendChild(dlBtn);
    }

    if (data.metadata?.srt_url) {
        const srtBtn = document.createElement('button');
        srtBtn.className = 'btn-outline btn-sm';
        srtBtn.style.marginTop = '0.5rem';
        srtBtn.textContent = 'Save SRT';
        srtBtn.addEventListener('click', () => downloadFile(data.metadata.srt_url));
        container.appendChild(srtBtn);
    }

    if (data.metadata?.json_url) {
        const jsonBtn = document.createElement('button');
        jsonBtn.className = 'btn-outline btn-sm';
        jsonBtn.style.marginTop = '0.5rem';
        jsonBtn.textContent = 'Save JSON';
        jsonBtn.addEventListener('click', () => downloadFile(data.metadata.json_url));
        container.appendChild(jsonBtn);
    }

    // Show credits info if available
    if (data.credit_cost || data.ec_remain_credits !== undefined) {
        const creditDiv = document.createElement('div');
        creditDiv.style.cssText = 'font-size:0.75rem;color:var(--text-tertiary);margin-top:0.5rem;';
        let creditText = '';
        if (data.credit_cost) creditText += 'Cost: ' + data.credit_cost + ' credits';
        if (data.ec_remain_credits !== undefined) creditText += (creditText ? ' | ' : '') + 'Remaining: ' + data.ec_remain_credits;
        creditDiv.textContent = creditText;
        container.appendChild(creditDiv);
    }

    if (data.output_uri && !url) {
        const audioDiv = document.createElement('div');
        audioDiv.className = 'result-audio';
        const label = document.createElement('label');
        label.textContent = 'Output:';
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = data.output_uri;
        audioDiv.appendChild(label);
        audioDiv.appendChild(audio);
        container.appendChild(audioDiv);

        const dlBtn = document.createElement('button');
        dlBtn.className = 'btn-gradient btn-sm';
        dlBtn.textContent = 'Save Output';
        dlBtn.addEventListener('click', () => downloadFile(data.output_uri));
        container.appendChild(dlBtn);
    }
}

async function downloadFile(url) {
    try {
        log('Downloading file...', 'info');
        const result = await window.electronAPI.downloadUrl(url);
        if (result.success) {
            log('File saved to: ' + result.filePath, 'success');
            showNotification('File saved successfully!', 'success');
        } else if (result.error) {
            showNotification('Download failed: ' + result.error, 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

// ============================================
// VOICE MANAGEMENT
// ============================================

async function loadAvailableVoices() {
    try {
        loadModels();

        const response = await callAI33API('/v2/voices');

        if (!response || !response.voices || !Array.isArray(response.voices)) {
            throw new Error("Invalid API response");
        }

        voicesCache = response.voices;
        log('Loaded ' + voicesCache.length + ' voices from API', 'success');

        // Populate TTS voice dropdown
        const voiceSelect = document.getElementById('ttsVoiceSelect');
        if (voiceSelect) {
            voiceSelect.innerHTML = '<option value="">Select a voice...</option>';
            voicesCache.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.voice_id;
                opt.textContent = v.name + (v.labels?.accent ? ' (' + v.labels.accent + ')' : '');
                voiceSelect.appendChild(opt);
            });
        }

        // Also populate Voice Changer dropdown
        const changerSelect = document.getElementById('changerVoiceSelect');
        if (changerSelect) {
            changerSelect.innerHTML = '<option value="">Select target voice...</option>';
            voicesCache.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.voice_id;
                opt.textContent = v.name + (v.labels?.accent ? ' (' + v.labels.accent + ')' : '');
                changerSelect.appendChild(opt);
            });
        }

    } catch (e) {
        log('Voice Load Error: ' + e.message, 'error');
    }
}

// TTS Voice Dropdown selection -> auto-fill manual voice ID
function onTTSVoiceSelect() {
    const select = document.getElementById('ttsVoiceSelect');
    const manualInput = document.getElementById('manualVoiceId');
    if (select && manualInput && select.value) {
        manualInput.value = select.value;
        const voice = voicesCache.find(v => v.voice_id === select.value);
        if (voice) {
            const nameInput = document.getElementById('customVoiceName');
            if (nameInput && !nameInput.value) {
                nameInput.value = voice.name || '';
            }
            log('Selected voice: ' + voice.name + ' (' + select.value + ')', 'info');
        }
    }
}

async function loadModels() {
    try {
        const modelSelect = document.getElementById('ttsModelSelect');
        if (!modelSelect) return;

        const data = await callAI33API('/v1/models');

        if (data) {
            const models = Array.isArray(data) ? data : (data.models || []);

            modelSelect.innerHTML = '';
            let defaultSelected = false;

            models.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.model_id;
                opt.textContent = m.name || m.model_id;

                if (m.model_id === 'eleven_turbo_v2_5') {
                    opt.selected = true;
                    defaultSelected = true;
                }

                modelSelect.appendChild(opt);
            });

            if (!defaultSelected && models.length > 0) {
                const multiV2 = models.find(m => m.model_id === 'eleven_multilingual_v2');
                if (multiV2) {
                    modelSelect.value = 'eleven_multilingual_v2';
                }
            }

            log('Loaded ' + models.length + ' models', 'success');
        }
    } catch (e) {
        const modelSelect = document.getElementById('ttsModelSelect');
        if (modelSelect && modelSelect.options.length <= 1) {
            modelSelect.innerHTML = '<option value="eleven_turbo_v2_5">Eleven Turbo v2.5</option><option value="eleven_multilingual_v2">Eleven Multilingual v2</option>';
        }
        log('Model Load Error: ' + e.message, 'error');
    }
}

function checkManualVoice() {
    const input = document.getElementById('manualVoiceId');
    if (!input) return;

    const id = input.value.trim();
    if (!id) {
        showNotification('Please enter a voice ID first.', 'warning');
        return;
    }

    if (voicesCache && voicesCache.length > 0) {
        const found = voicesCache.find(v => v.voice_id === id);
        if (found) {
            showNotification('Valid! Found: ' + found.name, 'success');
        } else {
            showNotification('Voice ID not in library, but will attempt to use it.', 'info');
        }
    } else {
        showNotification('Library not loaded yet. Will attempt to use this ID.', 'info');
    }
}

// ============================================
// FAVORITES SYSTEM
// ============================================

function loadFavorites() {
    renderFavorites();
}

function saveFavoriteVoice() {
    const idInput = document.getElementById('manualVoiceId');
    const nameInput = document.getElementById('customVoiceName');

    if (!idInput || !nameInput) return;

    const voiceId = idInput.value.trim();
    const customName = nameInput.value.trim();

    if (!voiceId || !customName) {
        showNotification('Please enter both Voice ID and Custom Name.', 'warning');
        return;
    }

    const favorites = JSON.parse(localStorage.getItem('voiceFavorites') || '[]');

    if (favorites.some(f => f.voiceId === voiceId)) {
        if (!confirm('This Voice ID is already in favorites. Overwrite?')) return;
        const idx = favorites.findIndex(f => f.voiceId === voiceId);
        if (idx > -1) favorites.splice(idx, 1);
    }

    favorites.push({
        voiceId: voiceId,
        customName: customName,
        dateAdded: Date.now()
    });

    localStorage.setItem('voiceFavorites', JSON.stringify(favorites));

    showNotification('Saved to Favorites!', 'success');
    nameInput.value = '';
    renderFavorites();

    const list = document.getElementById('favoritesList');
    if (list && list.style.display === 'none') {
        toggleFavorites();
    }
}

function toggleFavorites() {
    const list = document.getElementById('favoritesList');
    if (list) {
        const isHidden = list.style.display === 'none';
        list.style.display = isHidden ? 'block' : 'none';
        if (isHidden) {
            list.style.animation = 'slideDown 0.3s ease-out';
            renderFavorites();
        }
    }
}

function renderFavorites() {
    const list = document.getElementById('favoritesList');
    const badge = document.getElementById('favCountBadge');
    if (!list) return;

    const favorites = JSON.parse(localStorage.getItem('voiceFavorites') || '[]');
    if (badge) badge.innerText = favorites.length;

    list.innerHTML = '';

    if (favorites.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'empty-state minimal';
        const emptySpan = document.createElement('span');
        emptySpan.textContent = 'No favorites saved yet.';
        emptyDiv.appendChild(emptySpan);
        list.appendChild(emptyDiv);
        return;
    }

    favorites.sort((a, b) => b.dateAdded - a.dateAdded);

    favorites.forEach(fav => {
        const item = document.createElement('div');
        item.className = 'favorite-item';

        const infoDiv = document.createElement('div');
        infoDiv.className = 'favorite-info';

        const nameDiv = document.createElement('div');
        nameDiv.className = 'favorite-name';
        nameDiv.textContent = fav.customName; // XSS-safe: textContent

        const idDiv = document.createElement('div');
        idDiv.className = 'favorite-id';
        idDiv.textContent = fav.voiceId;

        infoDiv.appendChild(nameDiv);
        infoDiv.appendChild(idDiv);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'favorite-actions';

        const useBtn = document.createElement('button');
        useBtn.className = 'btn-icon-sm';
        useBtn.title = 'Use';
        useBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        useBtn.addEventListener('click', () => useFavoriteVoice(fav.voiceId));

        const delBtn = document.createElement('button');
        delBtn.className = 'btn-icon-sm danger';
        delBtn.title = 'Delete';
        delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
        delBtn.addEventListener('click', () => deleteFavorite(fav.voiceId));

        actionsDiv.appendChild(useBtn);
        actionsDiv.appendChild(delBtn);

        item.appendChild(infoDiv);
        item.appendChild(actionsDiv);

        list.appendChild(item);
    });
}

function useFavoriteVoice(voiceId) {
    const input = document.getElementById('manualVoiceId');
    if (input) {
        input.value = voiceId;
        input.style.borderColor = 'var(--accent-green)';
        setTimeout(() => input.style.borderColor = '', 500);
    }
}

function deleteFavorite(voiceId) {
    if (!confirm('Remove this favorite?')) return;

    let favorites = JSON.parse(localStorage.getItem('voiceFavorites') || '[]');
    favorites = favorites.filter(f => f.voiceId !== voiceId);
    localStorage.setItem('voiceFavorites', JSON.stringify(favorites));
    renderFavorites();
}

// ============================================
// AI FEATURE FUNCTIONS
// ============================================

async function runTTS() {
    const text = document.getElementById('ttsText')?.value.trim();
    const manualId = document.getElementById('manualVoiceId')?.value.trim();
    const voiceId = manualId;

    const modelEl = document.getElementById('ttsModelSelect');
    const modelId = modelEl?.value || 'eleven_multilingual_v2';

    if (!text || !voiceId) {
        showNotification('Please enter text and select a voice.', 'warning');
        return;
    }

    try {
        const body = JSON.stringify({
            text: text,
            model_id: modelId,
            with_transcript: false
        });

        log('Generating Audio...', 'info');
        const data = await callAI33API('/v1/text-to-speech/' + voiceId + '?output_format=mp3_44100_128', 'POST', body);

        if (data.success && data.task_id) {
            log('TTS Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'TTS');
        } else {
            showNotification('Failed to start task', 'error');
        }

    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function runDubbing() {
    const fileInput = document.getElementById('dubbingFile');
    const targetLang = document.getElementById('dubbingLang')?.value;

    if (!fileInput?.files[0]) {
        showNotification('Please select an audio file.', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);
    formData.append('target_lang', targetLang);
    formData.append('num_speakers', '0');
    formData.append('disable_voice_cloning', 'true');
    formData.append('source_lang', 'auto');

    try {
        const data = await callAI33API('/v1/task/dubbing', 'POST', formData, true);
        if (data.success && data.task_id) {
            log('Dubbing Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'Dubbing');
        } else {
            showNotification('Dubbing start failed', 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function runSTT() {
    const fileInput = document.getElementById('sttFile');
    if (!fileInput?.files[0]) {
        showNotification('Please select an audio file.', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);

    try {
        const data = await callAI33API('/v1/task/speech-to-text', 'POST', formData, true);
        if (data.success && data.task_id) {
            log('STT Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'Speech-to-Text');
        } else {
            showNotification('STT Start Failed', 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function runSFX() {
    const text = document.getElementById('sfxPrompt')?.value.trim();
    if (!text) {
        showNotification('Please enter a sound prompt.', 'warning');
        return;
    }

    const durationInput = document.getElementById('sfxDuration')?.value;
    const duration = durationInput ? parseFloat(durationInput) : null;
    // FIX: parseFloat(0) || 0.3 treats 0 as falsy, use proper check
    const influenceRaw = document.getElementById('sfxInfluence')?.value;
    const influence = influenceRaw !== null && influenceRaw !== undefined && influenceRaw !== '' ? parseFloat(influenceRaw) : 0.3;

    try {
        const body = JSON.stringify({
            text: text,
            duration_seconds: duration,
            prompt_influence: influence,
            model_id: "eleven_text_to_sound_v2"
        });

        const data = await callAI33API('/v1/task/sound-effect', 'POST', body);

        if (data.success && data.task_id) {
            log('SFX Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'Sound Generation');
        } else {
            showNotification('SFX Start Failed', 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function runVoiceChanger() {
    const fileInput = document.getElementById('changerFile');
    const voiceId = document.getElementById('changerVoiceSelect')?.value;

    if (!fileInput?.files[0] || !voiceId) {
        showNotification('Please select input file and target voice.', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);
    formData.append('voice_id', voiceId);
    formData.append('model_id', 'eleven_multilingual_sts_v2');

    // Read voice settings from sliders (with safe defaults)
    const stability = parseFloat(document.getElementById('changerStability')?.value) || 0.5;
    const similarity = parseFloat(document.getElementById('changerSimilarity')?.value) || 0.75;
    const style = parseFloat(document.getElementById('changerStyle')?.value) || 0.2;
    const speakerBoost = document.getElementById('changerSpeakerBoost')?.checked !== false;

    const voiceSettings = JSON.stringify({
        stability: stability,
        similarity_boost: similarity,
        style: style,
        use_speaker_boost: speakerBoost
    });
    formData.append('voice_settings', voiceSettings);
    log('Voice settings: stability=' + stability + ', similarity=' + similarity + ', style=' + style + ', boost=' + speakerBoost, 'info');

    if (document.getElementById('changerRemoveNoise')?.checked) {
        formData.append('remove_background_noise', 'true');
    }

    try {
        const data = await callAI33API('/v1/task/voice-changer', 'POST', formData, true);
        if (data.success && data.task_id) {
            log('Voice Changer Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'Voice Changer');
        } else {
            showNotification('Voice Changer Start Failed', 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function runVoiceIsolate() {
    const fileInput = document.getElementById('isolateFile');
    if (!fileInput?.files[0]) {
        showNotification('Please select an audio file.', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);

    try {
        const data = await callAI33API('/v1/task/voice-isolate', 'POST', formData, true);
        if (data.success && data.task_id) {
            log('Voice Isolate Task Started: ' + data.task_id, 'info');
            pollTask(data.task_id, 'Isolation');
        } else {
            showNotification('Voice Isolate Start Failed', 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

// ============================================
// AUTO-UPDATE SYSTEM
// ============================================

let pendingUpdateAsset = null;
let downloadedFilePath = null;

async function initVersionBadge() {
    try {
        const version = await window.electronAPI.getAppVersion();
        const badge = document.getElementById('versionBadge');
        if (badge) badge.textContent = 'v' + version;
    } catch (e) {
        // Ignore
    }
}

function setupUpdateListener() {
    window.electronAPI.onDownloadProgress((data) => {
        const bar = document.getElementById('updateProgressBar');
        const text = document.getElementById('updateProgressText');
        if (bar) bar.style.width = data.percent + '%';
        if (text) {
            const mb = (data.downloaded / 1024 / 1024).toFixed(1);
            const totalMb = (data.total / 1024 / 1024).toFixed(1);
            text.textContent = mb + ' MB / ' + totalMb + ' MB (' + data.percent + '%)';
        }
    });
}

async function checkForUpdate() {
    const btn = document.getElementById('updateBtn');
    if (btn) btn.disabled = true;

    log('Checking for updates...', 'info');

    try {
        const result = await window.electronAPI.checkForUpdate();

        if (result.error) {
            showNotification('Update check failed: ' + result.error, 'error');
            log('Update check failed: ' + result.error, 'error');
            if (btn) btn.disabled = false;
            return;
        }

        if (!result.updateAvailable) {
            showNotification('You are on the latest version (v' + result.currentVersion + ')', 'success');
            log('No updates available. Current: v' + result.currentVersion, 'info');
            if (btn) btn.disabled = false;
            return;
        }

        // Update available - show modal
        pendingUpdateAsset = result.downloadAsset;
        downloadedFilePath = null;

        document.getElementById('updateCurrentVersion').textContent = 'v' + result.currentVersion;
        document.getElementById('updateLatestVersion').textContent = 'v' + result.latestVersion;
        document.getElementById('updateModalTitle').textContent = 'Update Available!';
        document.getElementById('updateModalSubtitle').textContent = result.releaseName || ('v' + result.latestVersion);

        // Show release notes if available
        const notesDiv = document.getElementById('updateNotes');
        const notesContent = document.getElementById('updateNotesContent');
        if (result.releaseNotes && notesContent) {
            notesContent.textContent = result.releaseNotes;
            notesDiv.style.display = 'block';
        } else {
            notesDiv.style.display = 'none';
        }

        // Reset progress
        document.getElementById('updateProgress').style.display = 'none';
        document.getElementById('updateProgressBar').style.width = '0%';

        // Set action button
        const actionBtn = document.getElementById('updateActionBtn');
        if (pendingUpdateAsset) {
            actionBtn.onclick = startUpdateDownload;
            actionBtn.innerHTML = '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> Download & Install (' + (pendingUpdateAsset.size / 1024 / 1024).toFixed(1) + ' MB)';
            actionBtn.disabled = false;
        } else {
            // No platform-specific asset, link to releases page
            actionBtn.onclick = function () { window.open(result.htmlUrl); };
            actionBtn.innerHTML = 'Open Release Page';
            actionBtn.disabled = false;
        }

        document.getElementById('updateModal').style.display = 'flex';
        log('Update available: v' + result.latestVersion, 'success');

    } catch (e) {
        showNotification('Error checking updates: ' + e.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function startUpdateDownload() {
    if (!pendingUpdateAsset) return;

    const actionBtn = document.getElementById('updateActionBtn');
    actionBtn.disabled = true;
    actionBtn.innerHTML = 'Downloading...';

    document.getElementById('updateProgress').style.display = 'block';

    log('Downloading update: ' + pendingUpdateAsset.name, 'info');

    try {
        const result = await window.electronAPI.downloadUpdate(pendingUpdateAsset.url, pendingUpdateAsset.name);

        if (result.error) {
            showNotification('Download failed: ' + result.error, 'error');
            log('Download failed: ' + result.error, 'error');
            actionBtn.disabled = false;
            actionBtn.innerHTML = 'Retry Download';
            actionBtn.onclick = startUpdateDownload;
            return;
        }

        downloadedFilePath = result.filePath;

        // Download complete - show "Open Installer" button
        document.getElementById('updateProgressText').textContent = 'Download complete!';
        actionBtn.disabled = false;
        actionBtn.innerHTML = '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Open Installer & Restart';
        actionBtn.onclick = openInstallerAndQuit;

        log('Download complete: ' + pendingUpdateAsset.name, 'success');
        showNotification('Update downloaded! Click "Open Installer" to install.', 'success');

    } catch (e) {
        showNotification('Download error: ' + e.message, 'error');
        actionBtn.disabled = false;
        actionBtn.innerHTML = 'Retry Download';
    }
}

async function openInstallerAndQuit() {
    if (!downloadedFilePath) return;

    log('Opening installer and quitting...', 'info');
    try {
        await window.electronAPI.openUpdateFile(downloadedFilePath);
    } catch (e) {
        showNotification('Could not open installer: ' + e.message, 'error');
    }
}

function closeUpdateModal() {
    document.getElementById('updateModal').style.display = 'none';
}

async function restartApp() {
    if (!confirm('Restart the app now?')) return;
    log('Restarting app...', 'info');
    try {
        await window.electronAPI.restartApp();
    } catch (e) {
        showNotification('Restart failed: ' + e.message, 'error');
    }
}

// ============================================
// SHARED VOICES BROWSER
// ============================================

let sharedVoicesVisible = false;

function toggleSharedVoices() {
    const panel = document.getElementById('sharedVoicesPanel');
    if (!panel) return;
    sharedVoicesVisible = !sharedVoicesVisible;
    panel.style.display = sharedVoicesVisible ? 'block' : 'none';
    if (sharedVoicesVisible) {
        panel.style.animation = 'slideDown 0.3s ease-out';
        const searchInput = document.getElementById('sharedVoicesSearch');
        if (searchInput) searchInput.focus();
    }
}

async function searchSharedVoices() {
    const searchInput = document.getElementById('sharedVoicesSearch');
    const listDiv = document.getElementById('sharedVoicesList');
    if (!searchInput || !listDiv) return;

    const query = searchInput.value.trim();
    if (!query) {
        showNotification('Enter a search term to find voices', 'warning');
        return;
    }

    listDiv.innerHTML = '<div class="empty-state minimal"><span>Searching...</span></div>';
    log('Searching shared voices: "' + query + '"', 'info');

    try {
        const data = await callAI33API('/v1/shared-voices?page_size=20&search=' + encodeURIComponent(query));

        const voices = data.voices || data || [];
        if (!Array.isArray(voices) || voices.length === 0) {
            listDiv.innerHTML = '<div class="empty-state minimal"><span>No voices found for "' + query + '"</span></div>';
            return;
        }

        listDiv.innerHTML = '';
        voices.forEach(v => {
            const item = document.createElement('div');
            item.className = 'shared-voice-item';

            const info = document.createElement('div');
            info.className = 'shared-voice-info';

            const name = document.createElement('div');
            name.className = 'shared-voice-name';
            name.textContent = v.name || 'Unknown';

            const meta = document.createElement('div');
            meta.className = 'shared-voice-meta';
            const accent = v.labels?.accent || v.accent || '';
            const gender = v.labels?.gender || v.gender || '';
            const useCase = v.labels?.use_case || v.use_case || '';
            meta.textContent = [gender, accent, useCase].filter(Boolean).join(' | ');

            info.appendChild(name);
            info.appendChild(meta);

            const useBtn = document.createElement('button');
            useBtn.className = 'btn-outline btn-sm';
            useBtn.textContent = 'Use';
            useBtn.addEventListener('click', () => {
                const manualInput = document.getElementById('manualVoiceId');
                const nameInput = document.getElementById('customVoiceName');
                if (manualInput) manualInput.value = v.voice_id;
                if (nameInput && !nameInput.value) nameInput.value = v.name || '';

                // Also select in TTS dropdown if present
                const ttsSelect = document.getElementById('ttsVoiceSelect');
                if (ttsSelect) {
                    // Add this voice to dropdown if not already there
                    let found = false;
                    for (const opt of ttsSelect.options) {
                        if (opt.value === v.voice_id) { found = true; ttsSelect.value = v.voice_id; break; }
                    }
                    if (!found) {
                        const opt = document.createElement('option');
                        opt.value = v.voice_id;
                        opt.textContent = v.name + ' (shared)';
                        ttsSelect.appendChild(opt);
                        ttsSelect.value = v.voice_id;
                    }
                }

                showNotification('Voice selected: ' + (v.name || v.voice_id), 'success');
                log('Shared voice selected: ' + v.name + ' (' + v.voice_id + ')', 'info');
            });

            item.appendChild(info);
            item.appendChild(useBtn);
            listDiv.appendChild(item);
        });

        log('Found ' + voices.length + ' shared voices', 'success');
    } catch (e) {
        listDiv.innerHTML = '<div class="empty-state minimal"><span>Error: ' + e.message + '</span></div>';
        log('Shared voices search failed: ' + e.message, 'error');
    }
}


// ============================================
// ENGLISH SUBTITLE HIGHLIGHTS — copy existing subtitle text and timing directly
// ============================================
let audioHighlightResults = [];
let audioHighlightSourceTrackId = null;

function refreshAudioHighlightSourceInfo() {
    const el = document.getElementById('audioHighlightSourceInfo');
    const btn = document.getElementById('analyzeAudioHighlightsBtn');
    if (!el || !btn) return;
    if (!projectData) {
        el.textContent = 'Select a CapCut project to read its existing English subtitles.';
        btn.disabled = true;
        return;
    }
    const tracks = projectData.tracks || [];
    const text = tracks.filter(t => t.type === 'text' && t.name !== 'AI Highlights' && (t.segments || []).length);
    const subtitleClips = text.reduce((n,t) => n + t.segments.length, 0);
    el.textContent = `Detected ${text.length} text track(s) / ${subtitleClips} subtitle clips. Scans English subtitles for explicit times and locations; shows at most one marker every 2 minutes.`;
    btn.disabled = text.length < 1;
}

async function analyzeAudioHighlights() {
    const btn = document.getElementById('analyzeAudioHighlightsBtn');
    const logEl = document.getElementById('audioHighlightLog');
    const projectPath = document.getElementById('projectSelect')?.value;
    if (!projectPath) { showNotification('Select a CapCut project first.', 'warning'); return; }
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Reading English subtitles…';
    logEl.className = 'audio-highlight-log';
    logEl.textContent = 'Scanning English subtitles for explicit dates, years, ages, and locations. No main-idea phrases will be shown.';
    document.getElementById('audioHighlightReview').style.display = 'none';
    try {
        const result = await window.electronAPI.analyzeAudioHighlights(projectPath);
        if (result.error) throw new Error(result.error);
        audioHighlightResults = result.highlights || [];
        audioHighlightSourceTrackId = result.subtitleTrackId || null;
        renderAudioHighlightReview(result);
        logEl.textContent = `Found ${result.subtitles.english} time or location marker(s), at most one per 2-minute interval. Review them before applying.`;
        log('Subtitle Highlights: found ' + audioHighlightResults.length + ' time/location markers.', 'success');
    } catch (e) {
        logEl.className = 'audio-highlight-log error';
        logEl.textContent = e.message;
        showNotification('AI Audio Highlight: ' + e.message, 'error');
        log('AI Audio Highlight failed: ' + e.message, 'error');
    } finally {
        btn.textContent = old;
        refreshAudioHighlightSourceInfo();
    }
}

function formatHighlightTime(seconds) {
    const ms = Math.max(0, Math.round(seconds * 1000));
    const mm = Math.floor(ms / 60000);
    const ss = Math.floor((ms % 60000) / 1000);
    const mmm = ms % 1000;
    return `${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}.${String(mmm).padStart(3,'0')}`;
}

function renderAudioHighlightReview(result) {
    const panel = document.getElementById('audioHighlightReview');
    const list = document.getElementById('audioHighlightList');
    const meta = document.getElementById('audioHighlightReviewMeta');
    const count = document.getElementById('audioHighlightCount');
    list.innerHTML = '';
    meta.textContent = `${result.subtitles.english} time/location markers · At most one every 2 minutes`;
    count.textContent = `${audioHighlightResults.length} items`;
    audioHighlightResults.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'audio-highlight-item';
        const main = document.createElement('div');
        main.className = 'audio-highlight-item-main';
        const top = document.createElement('div');
        top.className = 'audio-highlight-item-top';
        const type = document.createElement('span');
        type.className = 'audio-highlight-type';
        type.textContent = item.type;
        const time = document.createElement('span');
        time.className = 'audio-highlight-time';
        time.textContent = `${formatHighlightTime(item.start_sec)} – ${formatHighlightTime(item.end_sec)}`;
        top.append(type, time);
        const title = document.createElement('div');
        title.className = 'audio-highlight-text';
        title.textContent = item.text;
        title.classList.add('highlight-form-' + (index % 6));
        const formLabel = document.createElement('span');
        formLabel.className = 'audio-highlight-form-label';
        formLabel.textContent = ['IMPACT CINEMA', 'GOLD SERIF', 'EDITORIAL BLUE', 'DRAMATIC CORAL', 'CLASSIC STORY', 'MODERN CLEAN'][index % 6];
        const reason = document.createElement('div');
        reason.className = 'audio-highlight-reason';
        reason.textContent = item.reason || '';
        main.append(top, formLabel, title, reason);
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = true;
        check.className = 'audio-highlight-include';
        check.dataset.index = String(index);
        check.setAttribute('aria-label', 'Include this highlight');
        row.append(main, check);
        list.appendChild(row);
    });
    panel.style.display = 'block';
}

function discardAudioHighlights() {
    audioHighlightResults = [];
    document.getElementById('audioHighlightReview').style.display = 'none';
    document.getElementById('audioHighlightLog').textContent = 'Review results discarded. The CapCut project was not changed.';
}

function applyAudioHighlights() {
    if (!projectData || !audioHighlightResults.length) {
        showNotification('Analyze the project and review the results first.', 'warning');
        return;
    }
    const selected = [...document.querySelectorAll('.audio-highlight-include:checked')]
        .map(el => audioHighlightResults[Number(el.dataset.index)])
        .filter(Boolean);
    if (!selected.length) {
        showNotification('Select at least one highlight to apply.', 'warning');
        return;
    }

    const baseData = JSON.parse(JSON.stringify(processedData || projectData));
    const tracks = baseData.tracks || [];
    const textTracks = tracks.filter(t => t.type === 'text' && t.name !== 'AI Highlights' && (t.segments || []).length);
    if (!textTracks.length) {
        showNotification('No existing subtitle text track is available to use as a style reference.', 'error');
        return;
    }

    // Identify the English subtitle track by the lowest count of Vietnamese diacritics.
    const materialList = baseData.materials?.texts || [];
    const candidates = textTracks.map(track => {
        const first = track.segments[0];
        const material = materialList.find(m => m.id === first.material_id);
        let text = '';
        try {
            const c = typeof material?.content === 'string' ? JSON.parse(material.content) : material?.content;
            text = c?.text || material?.recognize_text || '';
        } catch { text = material?.recognize_text || ''; }
        const vi = (text.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/gi) || []).length;
        return { track, first, material, vi };
    }).filter(x => x.material);
    candidates.sort((a,b) => a.vi - b.vi);
    const reference = candidates.find(x => x.track.id === audioHighlightSourceTrackId) || candidates[0];
    if (!reference) {
        showNotification('Could not identify an English subtitle style reference.', 'error');
        return;
    }

    // Replace only the previously generated AI Highlights track; keep all original tracks untouched.
    const oldTrack = tracks.find(t => t.type === 'text' && t.name === 'AI Highlights');
    if (oldTrack) {
        const oldIds = new Set((oldTrack.segments || []).map(seg => seg.material_id));
        baseData.tracks = tracks.filter(t => t !== oldTrack);
        baseData.materials.texts = materialList.filter(m => !oldIds.has(m.id));
    }
    const sourceTrack = JSON.parse(JSON.stringify(reference.track));
    sourceTrack.id = generateUUID();
    sourceTrack.name = 'AI Highlights';
    sourceTrack.is_default_name = false;
    sourceTrack.segments = [];

    const fps = Number(baseData.fps) || 30;
    const frameUs = Math.round(1000000 / fps);
    let applied = 0;
    for (const item of selected) {
        let start = Math.max(0, Math.round(Number(item.start_sec) * 1000000));
        let end = Math.max(start + frameUs, Math.round(Number(item.end_sec) * 1000000));
        start = Math.round(start / frameUs) * frameUs;
        end = Math.round(end / frameUs) * frameUs;
        const duration = Math.max(frameUs, end - start);

        const newMaterial = JSON.parse(JSON.stringify(reference.material));
        newMaterial.id = generateUUID();
        newMaterial.name = 'AI Highlight - ' + item.type;
        newMaterial.recognize_text = item.text;
        if (typeof newMaterial.content === 'string') {
            try {
                const content = JSON.parse(newMaterial.content);
                content.text = item.text;
                if (Array.isArray(content.styles)) {
                    const forms = [
                        { color: [1, 1, 1], size: 9.0, font: 'C:/Windows/Fonts/impact.ttf' },
                        { color: [1, 0.78, 0.35], size: 8.6, font: 'C:/Windows/Fonts/georgiab.ttf' },
                        { color: [0.55, 0.88, 1], size: 8.5, font: 'C:/Windows/Fonts/seguisb.ttf' },
                        { color: [1, 0.62, 0.58], size: 9.0, font: 'C:/Windows/Fonts/arialbd.ttf' },
                        { color: [0.96, 0.94, 0.86], size: 8.8, font: 'C:/Windows/Fonts/timesbd.ttf' },
                        { color: [0.78, 0.91, 0.78], size: 8.5, font: 'C:/Windows/Fonts/bahnschrift.ttf' }
                    ];
                    const form = forms[applied % forms.length];
                    content.styles = content.styles.map(style => ({
                        ...style,
                        range: [0, item.text.length],
                        size: form.size,
                        font: { ...(style.font || {}), path: form.font },
                        fill: { ...(style.fill || {}), content: { render_type: 'solid', solid: { color: form.color } } }
                    }));
                }
                newMaterial.content = JSON.stringify(content);
            } catch {
                newMaterial.content = JSON.stringify({ text: item.text, styles: [] });
            }
        } else {
            newMaterial.content = JSON.stringify({ text: item.text, styles: [] });
        }
        // Enable native CapCut text shadow at the material level.
        // These fields are part of the CapCut text-material schema; the shadow
        // is attached only to the newly generated AI Highlight material.
        const shadowPresets = [
            { alpha: 0.92, angle: -45, color: '#000000FF', distance: 7, smoothing: 0.72 },
            { alpha: 0.88, angle: -45, color: '#1A1208FF', distance: 6, smoothing: 0.82 },
            { alpha: 0.90, angle: -45, color: '#00131CFF', distance: 7, smoothing: 0.78 },
            { alpha: 0.94, angle: -45, color: '#160605FF', distance: 8, smoothing: 0.68 },
            { alpha: 0.86, angle: -45, color: '#15120AFF', distance: 6, smoothing: 0.86 },
            { alpha: 0.88, angle: -45, color: '#071207FF', distance: 6, smoothing: 0.82 }
        ];
        const shadow = shadowPresets[applied % shadowPresets.length];
        newMaterial.has_shadow = true;
        newMaterial.shadow_alpha = shadow.alpha;
        newMaterial.shadow_angle = shadow.angle;
        newMaterial.shadow_color = shadow.color;
        newMaterial.shadow_distance = shadow.distance;
        newMaterial.shadow_smoothing = shadow.smoothing;
        if (Number.isFinite(Number(newMaterial.check_flag))) {
            newMaterial.check_flag = Number(newMaterial.check_flag) | 32;
        } else {
            newMaterial.check_flag = 39;
        }
        newMaterial.words = { start_time: [], end_time: [], text: [] };
        newMaterial.current_words = { start_time: [], end_time: [], text: [] };
        baseData.materials.texts.push(newMaterial);

        const segment = JSON.parse(JSON.stringify(reference.first));
        segment.id = generateUUID();
        segment.material_id = newMaterial.id;
        segment.target_timerange = { start, duration };
        // Preserve CapCut subtitle source_timerange conventions from the reference clip.
        if (segment.source_timerange) segment.source_timerange = { start: 0, duration };
        // Rotate through distinct, restrained motion-graphics entrances.
        // Only established CapCut transform keyframe properties are used here.
        // All keyframes belong exclusively to the newly generated highlight segment.
        const entranceUs = Math.min(520000, Math.max(260000, Math.round(duration * 0.18)));
        const exitUs = Math.max(entranceUs + 100000, duration - Math.min(280000, Math.round(duration * 0.12)));
        const motionPresets = [
            { name: 'Scale Pop', sx: 0.72, sy: 0.72, x: 0, y: 0.018, curve: 'ease_out' },
            { name: 'Rise In', sx: 0.94, sy: 0.94, x: 0, y: 0.095, curve: 'ease_out' },
            { name: 'Slide From Left', sx: 0.98, sy: 0.98, x: -0.16, y: 0, curve: 'ease_out' },
            { name: 'Slide From Right', sx: 0.98, sy: 0.98, x: 0.16, y: 0, curve: 'ease_out' },
            { name: 'Soft Zoom', sx: 0.86, sy: 0.86, x: 0, y: 0, curve: 'ease_in_out' },
            { name: 'Drop Settle', sx: 1.12, sy: 1.12, x: 0, y: -0.075, curve: 'ease_out' },
            { name: 'Gentle Drift', sx: 0.96, sy: 0.96, x: -0.045, y: 0.035, curve: 'ease_in_out' },
            { name: 'Punch In', sx: 0.62, sy: 0.62, x: 0, y: 0, curve: 'ease_out' },
            { name: 'Side Rise', sx: 0.90, sy: 0.90, x: 0.075, y: 0.065, curve: 'ease_out' },
            { name: 'Wide Reveal', sx: 1.18, sy: 0.82, x: 0, y: 0.025, curve: 'ease_out' }
        ];
        const motion = motionPresets[applied % motionPresets.length];
        const kf = (property, values) => ({
            id: generateUUID(), property_type: property,
            keyframe_list: values.map(([time_offset, value, curveType]) => ({
                curveType: curveType || motion.curve,
                time_offset,
                values: [value]
            }))
        });
        segment.common_keyframes = [
            kf('KFTypeScaleX', [[0, motion.sx], [entranceUs, 1.0], [exitUs, 1.0]]),
            kf('KFTypeScaleY', [[0, motion.sy], [entranceUs, 1.0], [exitUs, 1.0]]),
            kf('KFTypePositionX', [[0, motion.x], [entranceUs, 0.0], [exitUs, 0.0]]),
            kf('KFTypePositionY', [[0, motion.y], [entranceUs, 0.0], [exitUs, 0.0]])
        ];
        sourceTrack.segments.push(segment);
        applied++;
    }
    sourceTrack.segments.sort((a,b) => (a.target_timerange?.start || 0) - (b.target_timerange?.start || 0));
    baseData.tracks.push(sourceTrack);
    processedData = baseData;

    document.getElementById('audioHighlightLog').textContent = `Prepared ${applied} English subtitle(s) on a separate AI Highlights text track with their original text and timing. Saving through the existing CapCut backup and timeline-write process…`;
    log('AI Audio Highlight: added ' + applied + ' clips to a new AI Highlights track. Original subtitle tracks were retained.', 'success');
    saveProject(false);
}

document.addEventListener('DOMContentLoaded', () => {
    const analyzeBtn = document.getElementById('analyzeAudioHighlightsBtn');
    const discardBtn = document.getElementById('discardAudioHighlightsBtn');
    const applyBtn = document.getElementById('applyAudioHighlightsBtn');
    if (analyzeBtn) analyzeBtn.addEventListener('click', analyzeAudioHighlights);
    if (discardBtn) discardBtn.addEventListener('click', discardAudioHighlights);
    if (applyBtn) applyBtn.addEventListener('click', applyAudioHighlights);
    refreshAudioHighlightSourceInfo();
});


// ============================================
// GLOBAL EXPORTS
// ============================================

window.manualSelectFolder = manualSelectFolder;
window.onMainVideoTrackChange = onMainVideoTrackChange;
window.promptApiKey = promptApiKey;
window.closeApiKeyModal = closeApiKeyModal;
window.saveApiKeyFromModal = saveApiKeyFromModal;
window.switchTab = switchTab;
window.switchAiTab = switchAiTab;
window.toggleFeature = toggleFeature;
window.toggleTransitionSound = toggleTransitionSound;
window.parsePastedSRT = parsePastedSRT;
window.fixSrtGaps = fixSrtGaps;
window.updateSrtGapButton = updateSrtGapButton;
window.clearLog = clearLog;
window.processProject = processProject;
window.saveProject = saveProject;
window.trySwitchTab = trySwitchTab;
window.closePasswordModal = closePasswordModal;
window.unlockFeature = unlockFeature;
window.checkManualVoice = checkManualVoice;
window.saveFavoriteVoice = saveFavoriteVoice;
window.toggleFavorites = toggleFavorites;
window.useFavoriteVoice = useFavoriteVoice;
window.deleteFavorite = deleteFavorite;
window.loadVoices = loadAvailableVoices;
window.onTTSVoiceSelect = onTTSVoiceSelect;
window.toggleSharedVoices = toggleSharedVoices;
window.searchSharedVoices = searchSharedVoices;
window.runTTS = runTTS;
window.runDubbing = runDubbing;
window.runSTT = runSTT;
window.runSFX = runSFX;
window.runVoiceChanger = runVoiceChanger;
window.runVoiceIsolate = runVoiceIsolate;
window.downloadFile = downloadFile;
window.populateStockLayerTracks = populateStockLayerTracks;
window.populateBGTracks = populateBGTracks;
window.onBGSRTSourceChange = onBGSRTSourceChange;
window.openExportSrtModal = openExportSrtModal;
window.closeExportSrtModal = closeExportSrtModal;
window.previewExportSrt = previewExportSrt;
window.copyExportSrtToClipboard = copyExportSrtToClipboard;
window.downloadExportSrt = downloadExportSrt;
window.checkForUpdate = checkForUpdate;
window.startUpdateDownload = startUpdateDownload;
window.closeUpdateModal = closeUpdateModal;
window.restartApp = restartApp;
