const test = require('node:test');
const assert = require('node:assert/strict');
const bg = require('./random-backgrounds');
let n = 0;
const id = () => 'new' + (++n);
const asset = { name: 'bg.mp4', materialPath: 'C:/project/Resources/RandomBackgrounds/a.mp4', width: 1920, height: 1080, duration: 20000000, fps: 30 };
function clip(id, start, duration, material_id = 'v', scale = 1) {
    return { id, material_id, target_timerange: { start, duration }, source_timerange: { start: 0, duration },
        clip: { scale: { x: scale, y: scale }, rotation: 0, transform: { x: 0, y: 0 } }, render_index: 0 };
}
function fixture() {
    return { fps: 30, canvas_config: { width: 1920, height: 1080 }, materials: { videos: [
        { id: 'v', type: 'video', path: 'source.mp4' }, { id: 'p', type: 'photo', path: 'photo.png' },
        { id: 'logo', type: 'video', path: 'logo.mp4' }
    ] }, tracks: [
        { id: 'main', type: 'video', segments: [clip('a', 0, 2000000), clip('b', 3000000, 2000000),
            clip('c', 6000000, 2000000, 'v', .8), clip('p', 9000000, 1000000, 'p'), clip('d', 11000000, 2000000)] },
        { id: 'text', type: 'text', segments: [{ id: 't', target_timerange: { start: 3500000, duration: 1000000 } }] }
    ] };
}

test('ignores separate timeline tracks when selecting source videos', () => {
    const p = fixture();
    p.tracks.push({ id: 'logo-track', type: 'video', segments: [clip('l', 11500000, 500000, 'logo')] });
    p.tracks.push({ id: 'stickers', type: 'sticker', segments: [{ id: 's', target_timerange: { start: 0, duration: 2000000 } }] });
    const report = bg.inspect(p, 'main');
    assert.deepEqual(report.candidates.map(c => c.id), ['a', 'b', 'd']);
    assert.equal(report.skipped.length, 2);
    assert.equal(report.candidates[0].warnings.length, 0);
    assert.deepEqual(report.candidates[1].warnings, []);
    assert.deepEqual(report.candidates[1].warnings, []);
    assert.deepEqual(report.candidates[2].warnings, []);
});

test('adds only approved clips, matching timing, scaling to 75%, and preserving source project', () => {
    const p = fixture();
    const result = bg.apply(p, 'main', ['a', 'c', 'd'], [asset], id, () => 0.5);
    assert.equal(result.count, 2);
    assert.equal(p.tracks[0].segments[0].clip.scale.x, 1);
    const foreground = result.data.tracks[1];
    assert.equal(foreground.name, bg.FOREGROUND_NAME);
    assert.equal(foreground.segments[0].id, 'a');
    assert.equal(foreground.segments[0].clip.scale.x, .75);
    assert.equal(result.data.tracks[0].segments[1].clip.scale.x, 1);
    const replacements = result.data.tracks[0].segments.filter(s => s._capcut_automation_bg_target_id);
    assert.deepEqual(replacements.map(s => s.target_timerange), [{ start: 0, duration: 2000000 }, { start: 11000000, duration: 2000000 }]);
    assert.ok(replacements.every(s => s.render_index === 0 && s.source_timerange.duration === 2000000));
    assert.ok(foreground.segments.every(s => s.render_index === 1));
});

test('reapplying replaces only generated background and does not compound scale or layer offsets', () => {
    const first = bg.apply(fixture(), 'main', ['a'], [asset], id, () => 0);
    const second = bg.apply(first.data, 'main', ['a', 'd'], [asset], id, () => 0);
    const foreground = second.data.tracks.find(t => t[bg.FOREGROUND]);
    assert.equal(second.data.tracks.filter(t => t[bg.FOREGROUND]).length, 1);
    assert.deepEqual(foreground.segments.map(s => s.id), ['a', 'd']);
    assert.ok(foreground.segments.every(s => s.clip.scale.x === .75));
    assert.equal(second.data.tracks[0].segments[0].render_index, first.data.tracks[0].segments[0].render_index);
    assert.equal(second.data.materials.speeds.length, 1);
    assert.equal(first.data.tracks.find(t => t.type === 'text').segments[0].render_index, 2);
});

test('frame mapping does not treat generated background footage as a source clip', () => {
    const frames = require('./random-frames');
    const prepared = bg.apply(fixture(), 'main', ['a'], [asset], id, () => 0);
    const result = frames.apply(prepared.data, [{ name: 'frame.png', materialPath: 'C:/project/Resources/RandomFrames/f.png', width: 1920, height: 1080 }], id, () => 0);
    assert.equal(result.count, 4);
});

test('loops a short background to cover the exact clip duration', () => {
    const first = bg.apply(fixture(), 'main', ['a'], [{ ...asset, duration: 750000 }], id, () => 0);
    const parts = first.data.tracks[0].segments.filter(s => s._capcut_automation_bg_target_id === 'a');
    assert.deepEqual(parts.map(s => s.target_timerange), [
        {start: 0, duration: 750000}, {start: 750000, duration: 750000}, {start: 1500000, duration: 500000}
    ]);
    assert.equal(first.count, 1);
    const serialized = JSON.parse(JSON.stringify(first.data, (k,v) => k.startsWith('_capcut_automation_') ? undefined : v));
    const second = bg.apply(serialized, 'main', ['a'], [asset], id, () => 0);
    assert.equal(second.count, 1);
    assert.equal(second.data.tracks.find(t => t[bg.FOREGROUND]).segments[0].clip.scale.x, .75);
});

test('rejects unusable backgrounds and empty selections', () => {
    assert.throws(() => bg.apply(fixture(), 'main', ['a'], [{ ...asset, duration: 0 }], id));
    assert.throws(() => bg.apply(fixture(), 'main', [], [asset], id));
});

test('requires explicit review for a source named logo', () => {
    const p = fixture();
    p.tracks[0].segments[1].material_id = 'logo';
    assert.throws(() => bg.apply(p, 'main', ['b'], [asset], id), /xác nhận riêng/);
    const result = bg.apply(p, 'main', ['b'], [asset], id, () => 0, ['b']);
    assert.equal(result.count, 1);
    assert.equal(result.data.tracks.find(t => t[bg.FOREGROUND]).segments[0].clip.scale.x, .75);
});

test('subtitle names and parent folder names do not flag the source', () => {
    const p = fixture();
    p.materials.videos[0].path = 'C:/logo/subtitle.mp4';
    const report = bg.inspect(p, 'main');
    assert.deepEqual(report.candidates[0].warnings, []);
});

test('can shrink selected clean clips over an existing background without adding media', () => {
    const p = fixture();
    const result = bg.apply(p, 'main', ['a'], [], id, () => 0, [], { useExistingBackground: true });
    assert.equal(result.count, 1);
    assert.equal(result.data.tracks.length, p.tracks.length);
    assert.equal(result.data.tracks[0].segments[0].clip.scale.x, .75);
    assert.equal(result.data.tracks[0].segments[1].clip.scale.x, 1);
    const revised = bg.apply(result.data, 'main', ['d'], [], id, () => 0, [], { useExistingBackground: true });
    assert.equal(revised.data.tracks[0].segments[0].clip.scale.x, 1);
    assert.equal(revised.data.tracks[0].segments[4].clip.scale.x, .75);
});

test('existing-background mode preserves an already generated background', () => {
    const first = bg.apply(fixture(), 'main', ['a'], [asset], id, () => 0);
    const second = bg.apply(first.data, 'main', ['a'], [], id, () => 0, [], { useExistingBackground: true });
    assert.equal(second.data.tracks.filter(t => t[bg.MARK]).length, 1);
    assert.equal(second.data.tracks[0].segments[0].clip.scale.x, .75);
});

test('reconstructs the source track after CapCut drops custom metadata', () => {
    const first = bg.apply(fixture(), 'main', ['a', 'd'], [asset], id, () => 0);
    const serialized = JSON.parse(JSON.stringify(first.data, (key, value) => key.startsWith('_capcut_automation_') ? undefined : value));
    const report = bg.inspect(serialized, 'main');
    assert.ok(report.candidates.some(c => c.id === 'a'));
    const second = bg.apply(serialized, 'main', ['a'], [asset], id, () => 0);
    assert.equal(second.data.tracks.filter(t => t.name === bg.FOREGROUND_NAME).length, 1);
    assert.deepEqual(second.data.tracks[1].segments.map(s => s.id), ['a']);
    assert.ok(second.data.tracks[0].segments.some(s => s.id === 'd' && s.clip.scale.x === 1));
});

test('keeps the original audio and puts the replacement at the original track and time', () => {
    const p = fixture();
    p.tracks[0].segments[0].volume = 0.7;
    const out = bg.apply(p, 'main', ['a'], [asset], id, () => 0);
    const replacement = out.data.tracks[0].segments[0];
    const original = out.data.tracks[1].segments[0];
    assert.deepEqual(replacement.target_timerange, original.target_timerange);
    assert.notEqual(replacement.material_id, original.material_id);
    assert.equal(replacement.volume, 0);
    assert.equal(original.volume, 0.7);
    assert.equal(original.id, 'a');
});

test('assigns distinct track rows and restores them on reapply', () => {
    const p = fixture();
    p.tracks.forEach((t, i) => t.segments.forEach(s => { s.track_render_index = i; }));
    p.tracks.push({id:'audio', type:'audio', segments:[{id:'sound', track_render_index:2}]});
    const first = bg.apply(p, 'main', ['a'], [asset], id, () => 0);
    assert.equal(first.data.tracks[0].segments[0].track_render_index, 0);
    assert.equal(first.data.tracks[1].segments[0].track_render_index, 1);
    assert.equal(first.data.tracks[2].segments[0].track_render_index, 2);
    assert.equal(first.data.tracks[3].segments[0].track_render_index, 3);
    const second = bg.apply(first.data, 'main', ['b'], [asset], id, () => 0);
    assert.equal(second.data.tracks[1].segments[0].track_render_index, 1);
    assert.equal(second.data.tracks[2].segments[0].track_render_index, 2);
    assert.equal(second.data.tracks[3].segments[0].track_render_index, 3);
});

test('avoids moving clips connected by transitions', () => {
    const p = fixture();
    p.materials.transitions = [{ id: 'transition' }];
    p.tracks[0].segments[0].extra_material_refs = ['transition'];
    p.tracks[0].segments.push(clip('next', 2000000, 500000));
    const report = bg.inspect(p, 'main');
    assert.ok(report.skipped.some(c => c.id === 'a' && c.reason.includes('chuyển cảnh')));
    assert.ok(report.skipped.some(c => c.id === 'next' && c.reason.includes('chuyển cảnh')));
});
