(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.RandomFrames = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    const TRACK_NAME = 'Random Photo Frames';
    const MARKER = '_capcut_automation_random_frames';
    const imageExtension = /\.(png|jpe?g|webp|bmp|gif|tiff?|heic|heif|avif|svg)(?:[?#].*)?$/i;
    const videoExtension = /\.(mp4|mov|m4v|webm|mkv|avi|mts|m2ts|mpg|mpeg|ts|flv|wmv|3gp|mxf)(?:[?#].*)?$/i;

    function mediaKind(material) {
        if (!material) return 'unknown';
        const type = String(material.type || '').toLowerCase();
        const filename = String(material.path || material.material_name || '');
        if (['photo', 'image', 'still', 'picture'].includes(type) || imageExtension.test(filename)) return 'photo';
        if (type === 'video' || videoExtension.test(filename)) return 'video';
        return 'unknown';
    }

    function isGeneratedTrack(track, materials) {
        if (track[MARKER] === true) return true;
        return track.type === 'video' && /^Random Photo Frames(?: \(\d+\))?$/.test(track.name || '') &&
            (track.segments || []).length > 0 && (track.segments || []).every(segment => {
                const material = materials.get(segment.material_id);
                return /[\\/]Resources[\\/]RandomFrames[\\/]/i.test(material?.path || '');
            });
    }

    function apply(project, assets, makeId, random = Math.random, rate = 100) {
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('Tỷ lệ rải phải từ 0 đến 100%.');
        if (!Array.isArray(assets) || !assets.length || assets.some(a => !a.materialPath || !a.width || !a.height)) {
            throw new Error('Hãy chọn ít nhất một khung PNG hợp lệ.');
        }
        const data = JSON.parse(JSON.stringify(project));
        data.materials = data.materials || {};
        data.materials.videos = Array.isArray(data.materials.videos) ? data.materials.videos : [];
        data.tracks = Array.isArray(data.tracks) ? data.tracks : [];
        const materials = new Map(data.materials.videos.map(m => [m.id, m]));
        const oldTracks = data.tracks.filter(t => isGeneratedTrack(t, materials));
        const sourceTracks = data.tracks.filter(t => !oldTracks.includes(t));
        const clips = [];
        let skippedPhotos = 0, skippedUnknown = 0;
        for (const track of sourceTracks) {
            if (track.type !== 'video') continue;
            if (track._capcut_automation_random_background || track.name === 'Random Video Background') continue;
            for (const segment of (track.segments || [])) {
                const material = materials.get(segment.material_id);
                if (/[\\/]Resources[\\/]RandomBackgrounds[\\/]/i.test(material?.path || '')) continue;
                const kind = mediaKind(material);
                if (kind === 'photo') { skippedPhotos++; continue; }
                if (kind !== 'video') { skippedUnknown++; continue; }
                const start = Number(segment.target_timerange?.start);
                const duration = Number(segment.target_timerange?.duration);
                if (!Number.isSafeInteger(start) || !Number.isSafeInteger(duration) || start < 0 || duration <= 0) {
                    skippedUnknown++; continue;
                }
                clips.push({ start, duration, segmentId: segment.id, trackId: track.id });
            }
        }
        if (!clips.length) throw new Error('Không tìm thấy clip video hợp lệ. Ảnh tĩnh được bỏ qua.');
        clips.sort((a, b) => a.start - b.start || a.duration - b.duration);
        const count = Math.round(clips.length * rate / 100);
        let selectedClips = clips;
        if (count === 0) selectedClips = [];
        else if (count < clips.length) {
            // Sample without replacement so the chosen clips are spread randomly across the timeline.
            const shuffled = clips.slice();
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.min(i, Math.floor(random() * (i + 1)));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            selectedClips = shuffled.slice(0, count).sort((a, b) => a.start - b.start || a.duration - b.duration);
        }

        // Replace only this feature's earlier tracks and remove unreferenced materials.
        const oldIds = new Set(oldTracks.flatMap(t => (t.segments || []).map(s => s.material_id)));
        const oldRefs = new Set(oldTracks.flatMap(t => (t.segments || []).flatMap(s => s.extra_material_refs || [])));
        const usedIds = new Set(sourceTracks.flatMap(t => (t.segments || []).map(s => s.material_id)));
        const usedRefs = new Set(sourceTracks.flatMap(t => (t.segments || []).flatMap(s => s.extra_material_refs || [])));
        data.tracks = sourceTracks;
        data.materials.videos = data.materials.videos.filter(m => !oldIds.has(m.id) || usedIds.has(m.id));
        if (Array.isArray(data.materials.speeds)) data.materials.speeds = data.materials.speeds.filter(m => !oldRefs.has(m.id) || usedRefs.has(m.id));
        if (!selectedClips.length) return { data, count: 0, eligibleCount: clips.length, skippedVideos: clips.length, skippedPhotos, skippedUnknown, placements: [] };

        let topIndex = 0;
        for (const track of sourceTracks.filter(t => t.type === 'video')) for (const seg of (track.segments || [])) {
            topIndex = Math.max(topIndex, (Number(seg.render_index) || 0) + (Number(seg.track_render_index) || 0));
        }
        data.materials.speeds = Array.isArray(data.materials.speeds) ? data.materials.speeds : [];
        const speedId = makeId();
        data.materials.speeds.push({ id: speedId, type: 'speed', speed: 1, mode: 0, curve_speed: null });
        const materialIds = new Map();
        function materialFor(asset) {
            if (materialIds.has(asset.materialPath)) return materialIds.get(asset.materialPath);
            const id = makeId();
            data.materials.videos.push({ id, material_id: id, type: 'photo', path: asset.materialPath,
                material_name: asset.name, width: asset.width, height: asset.height,
                duration: 10800000000, has_audio: false, local_material_id: '',
                media_path: '', category_id: '', category_name: 'local', check_flag: 63487,
                crop: { upper_left_x: 0, upper_left_y: 0, upper_right_x: 1, upper_right_y: 0,
                    lower_left_x: 0, lower_left_y: 1, lower_right_x: 1, lower_right_y: 1 },
                crop_ratio: 'free', crop_scale: 1 });
            materialIds.set(asset.materialPath, id);
            return id;
        }
        const lanes = [], placements = [];
        for (const clip of selectedClips) {
            // Overlapping source clips need separate overlay tracks to retain their exact durations.
            let lane = lanes.findIndex(item => item.end <= clip.start);
            if (lane < 0) {
                lane = lanes.length;
                const name = lane === 0 ? TRACK_NAME : `${TRACK_NAME} (${lane + 1})`;
                const track = { id: makeId(), type: 'video', name, is_default_name: false,
                    attribute: 0, flag: 0, [MARKER]: true, segments: [] };
                lanes.push({ track, end: 0 });
            }
            const asset = assets[Math.min(assets.length - 1, Math.floor(random() * assets.length))];
            const range = { start: clip.start, duration: clip.duration };
            lanes[lane].track.segments.push({ id: makeId(), material_id: materialFor(asset),
                target_timerange: range, source_timerange: { start: 0, duration: clip.duration },
                speed: 1, volume: 0, visible: true, render_index: topIndex + lane + 1, track_render_index: 0,
                track_attribute: 0, uniform_scale: { on: true, value: 1 },
                clip: { alpha: 1, rotation: 0, scale: { x: 1, y: 1 },
                    transform: { x: 0, y: 0 }, flip: { horizontal: false, vertical: false } },
                common_keyframes: [], extra_material_refs: [speedId], keyframe_refs: [] });
            lanes[lane].end = clip.start + clip.duration;
            placements.push({ ...range, name: asset.name, segmentId: clip.segmentId });
        }
        data.tracks.push(...lanes.map(lane => lane.track));
        return { data, count: selectedClips.length, eligibleCount: clips.length, skippedVideos: clips.length - selectedClips.length, skippedPhotos, skippedUnknown, placements };
    }
    return { apply, mediaKind, TRACK_NAME, MARKER };
});
