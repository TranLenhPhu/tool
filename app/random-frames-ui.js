(() => {
    'use strict';
    let pendingAssets = [];
    let plannedAssets = [];
    let preparedData = null;
    let appliedRate = null;
    let rateInvalid = false;
    let selectionVersion = 0;
    const el = id => document.getElementById(id);

    function setStatus(message, error = false) {
        const status = el('randomFramesStatus');
        status.textContent = message;
        status.classList.toggle('random-frames-error', error);
    }
    function rate() {
        const text = el('randomFramesRateInput').value.trim();
        if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return NaN;
        const value = Number(text.replace(',', '.'));
        return value >= 0 && value <= 100 ? value : NaN;
    }
    function showRate() {
        const value = rate();
        const input = el('randomFramesRateInput');
        const valid = Number.isFinite(value);
        input.setAttribute('aria-invalid', String(!valid));
        el('randomFramesRateValue').textContent = valid ? value + '%' : '—';
        if (valid) el('randomFramesRate').value = String(value);
        if (!valid || (preparedData && value !== appliedRate)) el('saveRandomFrames').disabled = true;
        if (!valid) setStatus('Nhập tỷ lệ hợp lệ từ 0 đến 100%.', true);
        else if (rateInvalid) setStatus('Tỷ lệ hợp lệ. Nhấn Enter hoặc rời ô để áp dụng.');
        rateInvalid = !valid;
    }
    function commitRate() {
        if (!Number.isFinite(rate())) return;
        if (projectData && plannedAssets.length && rate() !== appliedRate) {
            try { applyFrames(plannedAssets); }
            catch (error) { setStatus(error.message, true); }
        } else if (preparedData && preparedData === processedData) {
            el('saveRandomFrames').disabled = false;
        }
    }

    window.refreshRandomFrameTracks = function () {
        selectionVersion++;
        pendingAssets = [];
        plannedAssets = [];
        preparedData = null;
        appliedRate = null;
        if (!el('randomFramesStatus')) return;
        el('randomFramesFiles').replaceChildren();
        el('randomFramesPreview').hidden = true;
        el('saveRandomFrames').disabled = true;
        el('chooseRandomFrames').disabled = !projectData;
        showRate();
        setStatus(projectData ? 'Chọn tỷ lệ và nhiều khung PNG để tự động gán vào clip video.' : 'Chọn dự án CapCut trước.');
    };

    function showResult(output, assets) {
        const files = el('randomFramesFiles');
        files.replaceChildren();
        for (const asset of assets) {
            const row = document.createElement('span');
            row.textContent = `${asset.name} · ${asset.width} × ${asset.height}`;
            files.append(row);
        }
        const list = el('randomFramesPlacements');
        list.replaceChildren();
        for (const placement of output.placements.slice(0, 200)) {
            const row = document.createElement('span');
            row.textContent = `${(placement.start / 1000000).toFixed(2)}s · ${(placement.duration / 1000000).toFixed(2)}s · ${placement.name}`;
            list.append(row);
        }
        if (output.count > 200) {
            const row = document.createElement('span');
            row.textContent = `Còn ${output.count - 200} vị trí khác.`;
            list.append(row);
        }
        el('randomFramesPreview').hidden = output.count === 0;
        el('saveRandomFrames').disabled = false;
        const unknown = output.skippedUnknown ? ` Bỏ qua ${output.skippedUnknown} mục chưa xác định hoặc lỗi thời gian.` : '';
        setStatus(`Đã gán ${output.count}/${output.eligibleCount} clip video. Bỏ qua ${output.skippedPhotos} ảnh tĩnh.${unknown} Đóng CapCut rồi lưu.`);
    }

    function applyFrames(assets) {
        const output = RandomFrames.apply(processedData || projectData, assets, generateUUID, Math.random, rate());
        processedData = output.data;
        preparedData = output.data;
        appliedRate = rate();
        plannedAssets = assets;
        pendingAssets = [...pendingAssets, ...assets].filter((a, i, all) => all.findLastIndex(b => b.materialPath === a.materialPath) === i);
        showResult(output, assets);
        log('Random Photo Frames: mapped ' + output.count + '/' + output.eligibleCount + ' video clips.', 'success');
    }

    async function chooseFrames() {
        const projectPath = el('projectSelect').value;
        if (!projectPath || !projectData) return setStatus('Chọn dự án CapCut trước.', true);
        if (!Number.isFinite(rate())) return setStatus('Nhập tỷ lệ hợp lệ từ 0 đến 100%.', true);
        const version = selectionVersion;
        const button = el('chooseRandomFrames');
        button.disabled = true;
        el('randomFramesRate').disabled = true;
        el('randomFramesRateInput').disabled = true;
        try {
            const selected = await window.electronAPI.selectRandomFrames();
            if (selected.canceled) return;
            if (selected.error) throw new Error(selected.error);
            const plan = await window.electronAPI.planRandomFrames({ projectPath, selected: selected.assets });
            if (plan.error) throw new Error(plan.error);
            if (version !== selectionVersion || projectPath !== el('projectSelect').value) return;
            applyFrames(plan.assets);
        } catch (error) { setStatus(error.message, true); }
        finally {
            button.disabled = !projectData;
            el('randomFramesRate').disabled = false;
            el('randomFramesRateInput').disabled = false;
        }
    }

    window.getPendingRandomFrameAssets = function (data) {
        const paths = new Set((data?.materials?.videos || []).map(m => m.path));
        return pendingAssets.filter(a => paths.has(a.materialPath));
    };
    window.markRandomFramesSaved = function () {
        if (!preparedData || preparedData !== processedData) return;
        pendingAssets = [];
        preparedData = null;
        el('saveRandomFrames').disabled = true;
        setStatus('Đã lưu kết quả rải khung vào dự án CapCut.');
    };

    document.addEventListener('DOMContentLoaded', () => {
        el('chooseRandomFrames').addEventListener('click', chooseFrames);
        el('saveRandomFrames').addEventListener('click', () => {
            if (Number.isFinite(rate())) saveProject(false);
        });
        el('randomFramesRate').addEventListener('input', () => {
            el('randomFramesRateInput').value = el('randomFramesRate').value;
            showRate();
        });
        el('randomFramesRate').addEventListener('change', commitRate);
        el('randomFramesRateInput').addEventListener('input', showRate);
        el('randomFramesRateInput').addEventListener('change', commitRate);
        el('randomFramesRateInput').addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); commitRate(); }
        });
        window.refreshRandomFrameTracks();
    });
})();
