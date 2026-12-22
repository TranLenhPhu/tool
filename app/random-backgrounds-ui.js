(() => {
    'use strict';
    const el = id => document.getElementById(id);
    let assets = [], pending = [], candidates = [], preparedData = null, version = 0, assetVersion = 0, appliedKey = '';
    const base = () => processedData || projectData;
    function status(text, error = false) {
        el('bgFeatureStatus').textContent = text;
        el('bgFeatureStatus').classList.toggle('random-frames-error', error);
    }
    function updateButtons() {
        const selected = [...el('bgCandidateList').querySelectorAll('input:checked')];
        const checked = selected.length;
        const clean = candidates.filter(c => !c.warnings.length);
        el('bgConfirmAll').checked = clean.length > 0 && clean.every(c => selected.some(input => input.dataset.id === c.id));
        el('applyRandomBackgrounds').disabled = (!assets.length && !el('bgUseExisting').checked) || !checked;
        el('bgSave').disabled = !preparedData || preparedData !== processedData || appliedKey !== selectionKey();
        el('bgSelectedCount').textContent = `Đã chọn ${checked}/${candidates.length} clip.`;
    }
    function selectionKey() {
        const ids = [...el('bgCandidateList').querySelectorAll('input:checked')].map(c => c.dataset.id).sort();
        const existing = el('bgUseExisting').checked;
        return JSON.stringify([el('bgTargetTrack').value, existing, existing ? 0 : assetVersion, ids]);
    }
    function renderCandidates(report) {
        candidates = report.candidates;
        const list = el('bgCandidateList');
        list.replaceChildren();
        for (const c of candidates) {
            const row = document.createElement('div');
            row.className = 'bg-candidate';
            const label = document.createElement('label');
            const check = document.createElement('input');
            check.type = 'checkbox'; check.dataset.id = c.id;
            check.addEventListener('change', updateButtons);
            const text = document.createElement('span');
            check.checked = !c.warnings.length;
            text.textContent = `${(c.start / 1e6).toFixed(2)}s · ${(c.duration / 1e6).toFixed(2)}s · ${c.name}`;
            label.append(check, text);
            const details = document.createElement('div');
            details.className = 'bg-candidate-details';
            if (c.warnings.length) {
                const warning = document.createElement('span');
                warning.className = 'bg-candidate-warning';
                warning.textContent = 'Cần kiểm tra hình video · ' + c.warnings.join(' · ') + '. Chỉ chọn nếu chữ/logo trong hình đã được che.';
                details.append(warning);
            }
            const previewBox = document.createElement('div');
            previewBox.className = 'bg-review-preview';
            const preview = document.createElement('button');
            preview.type = 'button'; preview.className = 'btn-outline'; preview.textContent = 'Xem mẫu';
            preview.addEventListener('click', () => previewClip(c, previewBox));
            const open = document.createElement('button');
            open.type = 'button'; open.className = 'btn-outline'; open.textContent = 'Mở video gốc';
            open.addEventListener('click', async () => {
                try {
                    const result = await window.electronAPI.openBackgroundSource({ projectPath: el('projectSelect').value, sourcePath: c.sourcePath });
                    if (result.error) status(result.error, true);
                } catch (error) { status(error.message, true); }
            });
            row.append(label, preview, open, details, previewBox); list.append(row);
        }
        const reasons = new Map();
        for (const s of report.skipped) reasons.set(s.reason, (reasons.get(s.reason) || 0) + 1);
        el('bgScanSummary').textContent = `Có ${candidates.length} clip Scale 100% để xem xét, ${candidates.filter(c => c.warnings.length).length} clip có cảnh báo. Đã loại ${report.skipped.length} mục` +
            (reasons.size ? ' · ' + [...reasons].map(([reason, n]) => `${reason}: ${n}`).join(' · ') : '') + '.';
        el('bgConfirmAll').disabled = !candidates.some(c => !c.warnings.length);
        updateButtons();
    }
    async function previewClip(c, box) {
        const v = version;
        box.textContent = 'Đang đọc ảnh mẫu…';
        try {
            const result = await window.electronAPI.previewBackgroundSource({ projectPath: el('projectSelect').value, ...c });
            if (v !== version) return;
            if (result.error) throw new Error(result.error);
            box.replaceChildren();
            for (const url of result.images) {
                const img = document.createElement('img'); img.src = url; img.alt = 'Ảnh mẫu clip'; box.append(img);
            }
            const note = document.createElement('span');
            note.textContent = 'Mẫu chỉ từ video gốc ở 10%, 50%, 90%. Kiểm tra cả đoạn và các lớp chồng trong CapCut.';
            box.append(note);
        } catch (error) { if (v === version) box.textContent = error.message; }
    }
    function scan() {
        version++;
        el('bgSave').disabled = true;
        try {
            const id = el('bgTargetTrack').value;
            if (!base() || !id) { renderCandidates({ candidates: [], skipped: [] }); return; }
            renderCandidates(RandomBackgrounds.inspect(base(), id));
            status('Đã tự chọn clip 100% không có cảnh báo từ tên nguồn. Bỏ chọn clip có chữ/logo trong hình chưa che. Phụ đề riêng không ảnh hưởng.');
        } catch (error) { renderCandidates({ candidates: [], skipped: [] }); status(error.message, true); }
    }
    window.refreshRandomBackgroundTracks = function () {
        version++;
        assets = []; pending = []; preparedData = null; appliedKey = '';
        const select = el('bgTargetTrack');
        if (!select) return;
        const previous = select.value;
        select.replaceChildren(new Option('Chọn track video', ''));
        for (const track of (base()?.tracks || [])) {
            if (track.type !== 'video' || !track.id || track[RandomBackgrounds.MARK] || track[RandomBackgrounds.FOREGROUND] ||
                track.name === RandomBackgrounds.NAME || track.name === RandomBackgrounds.FOREGROUND_NAME || track.name?.startsWith('Random Photo Frames')) continue;
            select.add(new Option(track.name || 'Video ' + (select.options.length), track.id));
        }
        if ([...select.options].some(o => o.value === previous)) select.value = previous;
        if (!select.value && select.options.length > 1) select.selectedIndex = 1;
        el('bgChooseVideos').disabled = !projectData;
        el('bgUseExisting').checked = false;
        el('bgSave').disabled = true;
        el('bgSelectedVideos').textContent = 'Chưa chọn video nền.';
        scan();
    };
    async function chooseVideos() {
        const projectPath = el('projectSelect').value, v = version;
        if (!projectPath) return status('Chọn dự án trước.', true);
        el('bgChooseVideos').disabled = true;
        status('Đang đọc video nền…');
        try {
            const result = await window.electronAPI.selectBackgroundVideos({ projectPath });
            if (v !== version || projectPath !== el('projectSelect').value) return;
            if (result.canceled) { status('Đã hủy chọn video.'); return; }
            if (result.error) throw new Error(result.error);
            assets = result.assets;
            assetVersion++;
            el('bgSelectedVideos').textContent = assets.map(a => a.name).join(' · ');
            status('Đã chọn video nền. Nhấn Thêm nền tự động để xử lý các clip đang chọn. Nền ngắn sẽ được lặp đủ thời lượng.');
        } catch (error) { status(error.message, true); }
        finally { el('bgChooseVideos').disabled = !projectData || el('bgUseExisting').checked; updateButtons(); }
    }
    async function apply() {
        try {
            const ids = [...el('bgCandidateList').querySelectorAll('input:checked')].map(c => c.dataset.id);
            // Warned clips can only be checked individually after reviewing the composition.
            const reviewed = ids.filter(id => candidates.find(c => c.id === id)?.warnings.length);
            const useExistingBackground = el('bgUseExisting').checked;
            const output = RandomBackgrounds.apply(base(), el('bgTargetTrack').value, ids, assets, generateUUID, Math.random, reviewed, { useExistingBackground });
            processedData = output.data; preparedData = output.data;
            appliedKey = selectionKey();
            if (!useExistingBackground) pending = [...pending, ...assets].filter((a, i, all) => all.findLastIndex(b => b.materialPath === a.materialPath) === i);
            updateButtons();
            status(useExistingBackground ? `Đã thu ${output.count} clip xuống 75%. Kiểm tra vùng nền bên dưới rồi lưu.` :
                `Đã chuẩn bị ${output.count} clip, Scale 75%. Đang yêu cầu lưu vào CapCut. Bỏ qua ${output.skippedShort} clip không có nền hợp lệ.`);
            log('Random Video Background: added ' + output.count + ' clips.', 'success');
            await saveProject(false);
        } catch (error) { status(error.message, true); }
    }
    window.hasPreparedBackgrounds = () => !!preparedData && preparedData === processedData;
    window.setBackgroundSaveStatus = (message, error = false) => {
        if (window.hasPreparedBackgrounds()) status(message, error);
    };
    window.verifyPreparedBackgrounds = saved => {
        if (!window.hasPreparedBackgrounds()) return true;
        const expected = preparedData.tracks.find(t => t[RandomBackgrounds.FOREGROUND]);
        if (!expected) {
            const scaled = preparedData.tracks.flatMap(t => t.segments || [])
                .filter(s => s._capcut_automation_background_scaled);
            const actual = new Map((saved?.tracks || []).flatMap(t => t.segments || []).map(s => [s.id, s]));
            return scaled.length > 0 && scaled.every(s => {
                const a = actual.get(s.id);
                return a && Math.abs((a.clip?.scale?.x ?? 0) - .75) < .0001 &&
                    Math.abs((a.clip?.scale?.y ?? 0) - .75) < .0001;
            });
        }
        const actual = (saved?.tracks || []).find(t => t.id === expected.id && t.type === 'video');
        if (!actual || actual.segments.length !== expected.segments.length) return false;
        if (!expected.segments.every(s => {
            const a = actual.segments.find(x => x.id === s.id);
            return a && a.track_render_index === s.track_render_index &&
                Math.abs((a.clip?.scale?.x ?? 0) - .75) < .0001 &&
                Math.abs((a.clip?.scale?.y ?? 0) - .75) < .0001;
        })) return false;
        const replacements = preparedData.tracks.flatMap(t => t.segments || [])
            .filter(s => s._capcut_automation_bg_target_id);
        const savedSegments = new Map((saved.tracks || []).flatMap(t => t.segments || []).map(s => [s.id, s]));
        return replacements.length > 0 && replacements.every(s => {
            const a = savedSegments.get(s.id);
            return a && a.material_id === s.material_id &&
                a.target_timerange?.start === s.target_timerange.start &&
                a.target_timerange?.duration === s.target_timerange.duration;
        });
    };
    window.getPendingBackgroundAssets = data => {
        const paths = new Set((data?.materials?.videos || []).map(m => m.path));
        return pending.filter(a => paths.has(a.materialPath));
    };
    window.markBackgroundsSaved = () => {
        if (!preparedData || preparedData !== processedData) return;
        pending = []; preparedData = null; el('bgSave').disabled = true; status('Đã lưu video nền vào dự án.');
    };
    document.addEventListener('DOMContentLoaded', () => {
        el('bgTargetTrack').addEventListener('change', scan);
        el('bgRescan').addEventListener('click', scan);
        el('bgChooseVideos').addEventListener('click', chooseVideos);
        el('bgUseExisting').addEventListener('change', () => {
            const existing = el('bgUseExisting').checked;
            el('bgChooseVideos').disabled = !projectData || existing;
            el('bgSelectedVideos').textContent = existing ? 'Dùng nền có sẵn bên dưới.' : assets.length ? assets.map(a => a.name).join(' · ') : 'Chưa chọn video nền.';
            updateButtons();
        });
        el('bgConfirmAll').addEventListener('change', event => {
            for (const check of el('bgCandidateList').querySelectorAll('input')) {
                const candidate = candidates.find(c => c.id === check.dataset.id);
                if (!candidate?.warnings.length) check.checked = event.target.checked;
            }
            updateButtons();
        });
        el('bgClearSelection').addEventListener('click', () => {
            for (const check of el('bgCandidateList').querySelectorAll('input')) check.checked = false;
            el('bgConfirmAll').checked = false;
            updateButtons();
        });
        el('applyRandomBackgrounds').addEventListener('click', apply);
        el('bgSave').addEventListener('click', () => {
            if (!preparedData || preparedData !== processedData || appliedKey !== selectionKey()) {
                updateButtons(); status('Lựa chọn đã thay đổi. Nhấn Thêm nền tự động để áp dụng lại.', true); return;
            }
            saveProject(false);
        });
        window.refreshRandomBackgroundTracks();
    });
})();
