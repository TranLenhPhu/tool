(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.RandomBackgrounds = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    const NAME = 'Random Video Background';
    const MARK = '_capcut_automation_random_background';
    const SCALED = '_capcut_automation_background_scaled';
    const FOREGROUND = '_capcut_automation_background_foreground';
    const FOREGROUND_NAME = 'Random Background Foreground';
    const SOURCE_TRACK = '_capcut_automation_bg_source_track_id';
    const REPLACEMENT = '_capcut_automation_bg_replacement';
    const SHIFTED = '_capcut_automation_bg_layer_shift';
    const TRACK_SHIFTED = '_capcut_automation_bg_track_previous';
    const SCALE = 0.75;
    const copy = x => JSON.parse(JSON.stringify(x));
    const near = (a, b) => Math.abs(Number(a) - b) < 0.0001;
    const rangeOf = s => ({ start: Number(s.target_timerange?.start), duration: Number(s.target_timerange?.duration) });
    const overlaps = (a, b) => a.start < b.start + b.duration && b.start < a.start + a.duration;
    const validRange = r => Number.isSafeInteger(r.start) && Number.isSafeInteger(r.duration) && r.start >= 0 && r.duration > 0;

    function isBackground(track, materials) {
        if (track[MARK] === true) return true;
        return track.type === 'video' && track.name === NAME && (track.segments || []).length > 0 &&
            track.segments.every(s => /[\\/]Resources[\\/]RandomBackgrounds[\\/]/i.test(materials.get(s.material_id)?.path || ''));
    }
    function restoreTrackLayout(data, keepBackgrounds) {
        const materials = new Map((data.materials.videos || []).map(m => [m.id, m]));
        const foregrounds = data.tracks.filter(t => t[FOREGROUND] || (t.type === 'video' && t.name === FOREGROUND_NAME));
        for (const fg of foregrounds) {
            const originals = fg.segments || [];
            if (!originals.length) { data.tracks = data.tracks.filter(t => t !== fg); continue; }
            const fgIndex = data.tracks.indexOf(fg);
            // Restore track indices even if CapCut removed our custom metadata.
            for (const [index, t] of data.tracks.entries()) {
                if (index <= fgIndex) continue;
                for (const s of (t.segments || [])) {
                    if (Object.prototype.hasOwnProperty.call(s, TRACK_SHIFTED)) {
                        const previous = s[TRACK_SHIFTED];
                        if (previous === null) delete s.track_render_index;
                        else s.track_render_index = previous;
                        delete s[TRACK_SHIFTED];
                    } else if (s.track_render_index === index) {
                        s.track_render_index = index - 1;
                    }
                }
            }
            const matches = (replacement, original) => {
                const a = rangeOf(replacement), b = rangeOf(original);
                const generated = replacement[REPLACEMENT] || /[\\/]Resources[\\/]RandomBackgrounds[\\/]/i.test(materials.get(replacement.material_id)?.path || '');
                return generated && validRange(a) && a.start >= b.start && a.start + a.duration <= b.start + b.duration &&
                    (!replacement._capcut_automation_bg_target_id || replacement._capcut_automation_bg_target_id === original.id);
            };
            const groupFor = (track, original) => {
                const group = (track.segments || []).filter(r => matches(r, original)).sort((a,b) => rangeOf(a).start - rangeOf(b).start);
                const bounds = rangeOf(original);
                let cursor = bounds.start;
                for (const part of group) {
                    const r = rangeOf(part);
                    if (r.start !== cursor) return [];
                    cursor += r.duration;
                }
                return cursor === bounds.start + bounds.duration ? group : [];
            };
            const possible = data.tracks.filter(t => t !== fg && t.type === 'video' && !foregrounds.includes(t) &&
                originals.length && originals.every(s => groupFor(t, s).length > 0));
            const source = possible.find(t => t.id === fg[SOURCE_TRACK]) || (possible.length === 1 ? possible[0] : null);
            if (!source) throw new Error('Không xác định được track gốc của clip đã chuyển. Hãy kiểm tra timeline trước khi chạy lại.');
            const replacements = [];
            for (const original of originals) {
                const group = groupFor(source, original);
                const replacement = group[0];
                replacements.push(...group);
                original.render_index = replacement.render_index || 0;
                original.track_render_index = replacement.track_render_index || 0;
                original[SCALED] = true;
            }
            source.segments = source.segments.filter(s => !replacements.includes(s)).concat(originals)
                .sort((a,b) => rangeOf(a).start - rangeOf(b).start);
            // Convert the moved layout to the older separate-background form for normalization.
            fg.name = NAME; fg[MARK] = true; delete fg[FOREGROUND]; delete fg[SOURCE_TRACK];
            fg.segments = replacements.map(s => ({ ...s, render_index: 0, track_render_index: 0 }));
        }
        for (const track of data.tracks) for (const s of (track.segments || [])) {
            if (s[SHIFTED]) { s.render_index = (Number(s.render_index) || 0) - (Number(s[SHIFTED]) || 1); delete s[SHIFTED]; }
        }
        if (keepBackgrounds && foregrounds.length) {
            const backgrounds = data.tracks.filter(t => isBackground(t, materials));
            const visual = data.tracks.filter(t => t.type !== 'audio' && !backgrounds.includes(t)).flatMap(t => t.segments || []);
            const min = visual.reduce((n, s) => Math.min(n, (Number(s.render_index) || 0) + (Number(s.track_render_index) || 0)), Infinity);
            if (min < 1) for (const s of visual) s.render_index = (Number(s.render_index) || 0) + 1 - min;
        }
    }
    function normalize(project, keepBackgrounds = false) {
        const data = copy(project);
        data.tracks = Array.isArray(data.tracks) ? data.tracks : [];
        data.materials = data.materials || {};
        restoreTrackLayout(data, keepBackgrounds);
        const videos = Array.isArray(data.materials.videos) ? data.materials.videos : [];
        const materials = new Map(videos.map(m => [m.id, m]));
        const old = data.tracks.filter(t => isBackground(t, materials));
        const oldSegments = old.flatMap(t => t.segments || []);
        const targetIds = new Set(oldSegments.map(s => s._capcut_automation_bg_target_id).filter(Boolean));
        const ranges = oldSegments.map(rangeOf).filter(validRange);
        if (!keepBackgrounds) data.tracks = data.tracks.filter(t => !old.includes(t));
        for (const t of data.tracks.filter(t => t.type === 'video' && !old.includes(t))) for (const s of (t.segments || [])) {
            const scale = s.clip?.scale;
            const r = rangeOf(s);
            const matched = targetIds.has(s.id) || (!targetIds.size && ranges.some(x => x.start === r.start && x.duration === r.duration));
            if (((old.length && matched) || s[SCALED] === true) && scale && near(scale.x, SCALE) && near(scale.y, SCALE)) {
                s.clip.scale = { ...scale, x: 1, y: 1 };
                delete s[SCALED];
                if (s.uniform_scale?.on) s.uniform_scale.value = 1;
            }
        }
        if (keepBackgrounds) return data;
        const oldIds = new Set(oldSegments.map(s => s.material_id));
        const oldRefs = new Set(oldSegments.flatMap(s => s.extra_material_refs || []));
        const usedIds = new Set(data.tracks.flatMap(t => (t.segments || []).map(s => s.material_id)));
        const usedRefs = new Set(data.tracks.flatMap(t => (t.segments || []).flatMap(s => s.extra_material_refs || [])));
        data.materials.videos = videos.filter(m => !oldIds.has(m.id) || usedIds.has(m.id));
        if (Array.isArray(data.materials.speeds)) data.materials.speeds = data.materials.speeds.filter(m => !oldRefs.has(m.id) || usedRefs.has(m.id));
        return data;
    }
    function inspect(project, trackId) {
        const data = normalize(project);
        const track = data.tracks.find(t => t.type === 'video' && t.id === trackId);
        if (!track) throw new Error('Không tìm thấy track video đích.');
        const materials = new Map((data.materials.videos || []).map(m => [m.id, m]));
        const transitions = new Set((data.materials.transitions || []).map(m => m.id));
        const hasTransition = s => (s.extra_material_refs || []).some(id => transitions.has(id));
        const frameUs = Math.ceil(1000000 / (Number(data.fps) > 0 ? Number(data.fps) : 30));
        const candidates = [], skipped = [];
        for (const s of (track.segments || [])) {
            const r = rangeOf(s), mat = materials.get(s.material_id), scale = s.clip?.scale;
            const filename = String(mat?.material_name || mat?.path || '');
            let reason = '';
            const warnings = [];
            const photo = ['photo','image','still','picture'].includes(String(mat?.type || '').toLowerCase()) || /\.(png|jpe?g|webp|bmp|gif|tiff?|heic|avif|svg)$/i.test(mat?.path || filename);
            const video = !photo && (String(mat?.type || '').toLowerCase() === 'video' || /\.(mp4|mov|m4v|webm|mkv|avi|mts|m2ts|mpg|mpeg|ts|flv|wmv|3gp|mxf)$/i.test(mat?.path || filename));
            if (!s.id || !validRange(r) || !video || !mat?.path) reason = 'Không phải clip video cục bộ hợp lệ';
            else if (s.visible === false || track.visible === false) reason = 'Clip hoặc track đang ẩn';
            else if (!scale || !near(scale.x, 1) || !near(scale.y, 1)) reason = 'Scale khác 100%';
            else if (Math.abs(Number(s.clip?.rotation || 0)) > 0.001 || Math.abs(Number(s.clip?.transform?.x || 0)) > 0.001 || Math.abs(Number(s.clip?.transform?.y || 0)) > 0.001 || (s.common_keyframes || []).length || (s.keyframe_refs || []).length) reason = 'Có biến đổi hoặc keyframe';
            else if ((track.segments || []).some(other => other !== s && validRange(rangeOf(other)) && overlaps(r, rangeOf(other)))) reason = 'Clip chồng thời gian trên cùng track';
            else if (hasTransition(s) || (track.segments || []).some(other => {
                if (other === s || !hasTransition(other)) return false;
                const o = rangeOf(other);
                return validRange(o) && (Math.abs(o.start + o.duration - r.start) <= frameUs || Math.abs(r.start + r.duration - o.start) <= frameUs);
            })) reason = 'Có chuyển cảnh gắn với clip';
            // Only source-name hints trigger review. Separate timeline tracks do not
            // indicate text or a logo embedded in the source video.
            const sourceName = filename.split(/[\\/]/).pop();
            if (/logo|watermark|(?:^|[\W_])text(?:[\W_]|$)|chữ/i.test(sourceName)) warnings.push('Tên video có dấu hiệu chữ/logo');
            const source = s.source_timerange || {};
            const item = { id: s.id, name: filename || s.id || 'Clip', ...r, warnings, sourcePath: mat?.path || '',
                sourceStart: Math.max(0, Number(source.start) || 0), sourceDuration: Number(source.duration) || r.duration };
            if (reason) skipped.push({ ...item, reason });
            else candidates.push(item);
        }
        candidates.sort((a,b) => a.start - b.start);
        return { candidates, skipped };
    }
    function apply(project, trackId, approvedIds, assets, makeId, random = Math.random, reviewedWarningIds = [], options = {}) {
        const useExisting = options.useExistingBackground === true;
        const data = normalize(project, useExisting);
        const report = inspect(data, trackId);
        const approved = new Set(approvedIds);
        if (!approved.size) throw new Error('Hãy xác nhận ít nhất một clip không lộ logo/chữ.');
        const reviewed = new Set(reviewedWarningIds);
        if (report.candidates.some(c => approved.has(c.id) && c.warnings.length && !reviewed.has(c.id))) {
            throw new Error('Hãy xác nhận riêng các clip có cảnh báo đã được che hoặc ẩn logo/chữ.');
        }
        if (!useExisting && (!Array.isArray(assets) || !assets.length)) throw new Error('Hãy chọn video nền.');
        if (useExisting) {
            const track = data.tracks.find(t => t.id === trackId);
            let count = 0;
            for (const target of track.segments || []) {
                if (!approved.has(target.id) || !report.candidates.some(c => c.id === target.id)) continue;
                target.clip.scale = { ...target.clip.scale, x: SCALE, y: SCALE };
                target[SCALED] = true;
                if (target.uniform_scale?.on) target.uniform_scale.value = SCALE;
                count++;
            }
            if (!count) throw new Error('Không có clip đã xác nhận đủ điều kiện.');
            return { data, count, skippedShort: 0, candidates: report.candidates.length };
        }
        const width = Number(data.canvas_config?.width), height = Number(data.canvas_config?.height);
        if (!(width > 0 && height > 0)) throw new Error('Thiếu kích thước khung hình dự án.');
        const track = data.tracks.find(t => t.id === trackId);
        const byId = new Map((track.segments || []).map(s => [s.id, s]));
        const segments = [], moved = [], usedAssets = new Map();
        data.materials.videos = data.materials.videos || [];
        data.materials.speeds = Array.isArray(data.materials.speeds) ? data.materials.speeds : [];
        const speedId = makeId();
        let skippedShort = 0;
        function materialFor(asset) {
            if (usedAssets.has(asset.materialPath)) return usedAssets.get(asset.materialPath);
            const id = makeId();
            data.materials.videos.push({ id, material_id: id, type: 'video', path: asset.materialPath, material_name: asset.name,
                width: asset.width, height: asset.height, duration: asset.duration, has_audio: Boolean(asset.hasAudio),
                local_material_id: '', media_path: '', category_id: '', category_name: 'local', check_flag: 63487,
                crop: { upper_left_x: 0, upper_left_y: 0, upper_right_x: 1, upper_right_y: 0, lower_left_x: 0, lower_left_y: 1, lower_right_x: 1, lower_right_y: 1 }, crop_ratio: 'free', crop_scale: 1 });
            usedAssets.set(asset.materialPath, id);
            return id;
        }
        for (const c of report.candidates.filter(c => approved.has(c.id))) {
            const usable = assets.filter(a => a.materialPath && a.width > 0 && a.height > 0 &&
                Number.isSafeInteger(a.duration) && a.duration > 0 && Math.ceil(c.duration / a.duration) <= 500);
            const longEnough = usable.filter(a => a.duration >= c.duration);
            const choices = longEnough.length ? longEnough : usable;
            if (!choices.length) { skippedShort++; continue; }
            const asset = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
            const maxStart = Math.max(0, Math.floor(asset.duration - c.duration));
            const fps = Number(asset.fps) > 0 ? Number(asset.fps) : 30;
            const maxFrame = Math.floor(maxStart * fps / 1000000);
            const sourceStart = Math.min(maxStart, Math.round(Math.min(maxFrame, Math.floor(random() * (maxFrame + 1))) * 1000000 / fps));
            const fill = Math.max((width / height) / (asset.width / asset.height), (asset.width / asset.height) / (width / height));
            const target = byId.get(c.id);
            // Repeat short background videos until the entire foreground is covered.
            for (let offset = 0; offset < c.duration;) {
                const partDuration = Math.min(asset.duration, c.duration - offset);
                segments.push({ id: makeId(), material_id: materialFor(asset), _capcut_automation_bg_target_id: c.id, [REPLACEMENT]: true,
                target_timerange: { start: c.start + offset, duration: partDuration }, source_timerange: { start: sourceStart, duration: partDuration },
                speed: 1, volume: 0, visible: true, render_index: Number(target.render_index) || 0,
                track_render_index: Number(target.track_render_index) || 0, track_attribute: 0,
                uniform_scale: { on: true, value: fill }, clip: { alpha: 1, rotation: 0, scale: { x: fill, y: fill },
                    transform: { x: 0, y: 0 }, flip: { horizontal: false, vertical: false } },
                common_keyframes: [], extra_material_refs: [speedId], keyframe_refs: [] });
                offset += partDuration;
            }
            target.clip.scale = { ...target.clip.scale, x: SCALE, y: SCALE };
            target[SCALED] = true;
            if (target.uniform_scale?.on) target.uniform_scale.value = SCALE;
            moved.push(target);
        }
        if (!segments.length) throw new Error('Không có video nền đủ dài cho các clip đã xác nhận.');
        const layerOf = s => (Number(s.render_index) || 0) + (Number(s.track_render_index) || 0);
        const baseLayer = layerOf(moved[0]);
        if (moved.some(s => layerOf(s) !== baseLayer)) throw new Error('Các clip đích có thứ tự lớp khác nhau. Hãy chọn clip trên cùng một lớp render.');
        const trackIndex = data.tracks.indexOf(track);
        const movedSet = new Set(moved);
        // Open one layer directly above the target, preserving the relative order of higher layers.
        data.tracks.forEach((t, index) => {
            if (t.type === 'audio') return;
            for (const s of (t.segments || [])) {
                if (movedSet.has(s)) continue;
                const layer = layerOf(s);
                if (layer > baseLayer || (layer === baseLayer && index > trackIndex)) {
                    const shift = layer === baseLayer ? 2 : 1;
                    s.render_index = (Number(s.render_index) || 0) + shift;
                    s[SHIFTED] = shift;
                }
            }
        });
        // CapCut uses track_render_index to associate segments with timeline rows.
        // Reserve a distinct row for the foreground and shift the following rows.
        for (const t of data.tracks.slice(trackIndex + 1)) for (const s of (t.segments || [])) {
            s[TRACK_SHIFTED] = s.track_render_index ?? null;
            s.track_render_index = (Number(s.track_render_index) || 0) + 1;
        }
        for (const s of moved) {
            s.render_index = (Number(s.render_index) || 0) + 1;
            s.track_render_index = (Number(s.track_render_index) || 0) + 1;
        }
        track.segments = (track.segments || []).filter(s => !movedSet.has(s)).concat(segments)
            .sort((a,b) => rangeOf(a).start - rangeOf(b).start);
        const foreground = { id: makeId(), type: 'video', name: FOREGROUND_NAME, is_default_name: false,
            attribute: 0, flag: 0, [FOREGROUND]: true, [SOURCE_TRACK]: track.id,
            segments: moved.sort((a,b) => rangeOf(a).start - rangeOf(b).start) };
        data.tracks.splice(trackIndex + 1, 0, foreground);
        data.materials.speeds.push({ id: speedId, type: 'speed', speed: 1, mode: 0, curve_speed: null });
        return { data, count: moved.length, skippedShort, candidates: report.candidates.length };
    }
    return { inspect, apply, NAME, MARK, FOREGROUND, FOREGROUND_NAME };
});
